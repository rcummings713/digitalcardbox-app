import pg from "pg";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdtemp, mkdir, readFile, stat, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawn } from "node:child_process";
import { decryptArchive } from "../server/postgres/archive.mjs";
import { schemas } from "../server/postgres/tables.mjs";
import { migrate, migrationManifest } from "../server/postgres/migrate.mjs";
import { keyFingerprint, manifestDigest, signPilotReceipt } from "../server/postgres/recovery.mjs";

export async function fileDigest(path) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest("hex");
}

export async function tableCounts(client) {
  const tables = (await client.query(
    "SELECT table_schema,table_name FROM information_schema.tables WHERE table_schema=ANY($1::text[]) AND table_type='BASE TABLE' ORDER BY table_schema,table_name", [schemas],
  )).rows;
  if (!tables.length || tables.length > 256) throw new Error("unexpected_recovery_tables");
  const counts = {};
  const quote = (value) => '"' + value.replaceAll('"', '""') + '"';
  for (const { table_schema: schema, table_name: table } of tables) {
    const value = Number((await client.query("SELECT count(*) AS n FROM " + quote(schema) + "." + quote(table))).rows[0].n);
    if (!Number.isSafeInteger(value) || value < 0) throw new Error("invalid_recovery_count");
    counts[schema + "." + table] = value;
  }
  return counts;
}

export async function localRecovery({ config, privateKeys, archive, manifestFile, pgBin, rehearseUpgrade = false }) {
  if (config.environment !== "prod" || !archive || !manifestFile || !pgBin || process.platform === "win32")
    throw new Error("local_drill_requires_private_prod_archive_manifest_and_postgres_tools");
  for (const file of [archive, manifestFile])
    if ((await stat(file)).mode & 0o077) throw new Error("private_file_permissions");
  const manifest = JSON.parse(await readFile(manifestFile, "utf8"));
  const expectedMigrations = migrationManifest();
  const archivedMigrations = manifest.migrations || [];
  const restoreMigrations = rehearseUpgrade ? expectedMigrations.slice(0, archivedMigrations.length) : expectedMigrations;
  const age = Date.now() - Date.parse(manifest.createdAt);
  if (manifest.version !== 1 || manifest.environment !== "prod" || manifest.projectUrl !== config.projectUrl ||
      !Number.isFinite(age) || age < -60000 || age > 86400000 ||
      manifest.keyFingerprint !== keyFingerprint(privateKeys.DCB_DATA_ENCRYPTION_KEY) ||
      manifestDigest(archivedMigrations) !== manifestDigest(restoreMigrations) ||
      (rehearseUpgrade && (!restoreMigrations.length || restoreMigrations.length >= expectedMigrations.length)) ||
      manifest.archiveSha256 !== await fileDigest(archive)) throw new Error("recovery_manifest_mismatch");
  const directory = await mkdtemp(join(process.platform === "darwin" ? "/private/tmp" : tmpdir(), "dcb-recovery-"));
  const data = join(directory, "data"), socket = join(directory, "socket"), dump = join(directory, "authenticated.dump");
  let client, started = false;
  const env = { ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("PG"))), PGHOST: socket, PGPORT: "5432", PGUSER: "dcb_recovery_admin", PGDATABASE: "postgres" };
  async function command(tool, args) {
    const child = spawn(join(pgBin, tool), args, { env, stdio: ["ignore", "pipe", "pipe"] });
    let diagnostic = "";
    child.stdout.resume(); child.stderr.on("data", chunk => { diagnostic = (diagnostic + chunk).slice(-16384); });
    await new Promise((resolve, reject) => {
      child.once("error", () => reject(new Error(tool + "_unavailable")));
      child.once("exit", (code) => {
        if (code === 0) return resolve();
        const error = new Error(tool + "_failed");
        error.privateDiagnostic = diagnostic;
        reject(error);
      });
    });
  }
  try {
    // No restored SQL runs until the whole encrypted archive authenticates.
    await decryptArchive(archive, dump, privateKeys.DCB_BACKUP_ENCRYPTION_KEY, config.projectUrl);
    await mkdir(socket, { mode: 0o700 });
    await command("initdb", ["-D", data, "-U", "dcb_recovery_admin", "--auth-local=trust", "--auth-host=reject", "--no-locale", "--encoding=UTF8"]);
    // The generated directory has no whitespace; no user input enters options.
    if (!/^[/A-Za-z0-9_.-]+$/.test(socket)) throw new Error("unsafe_local_socket_path");
    await command("pg_ctl", ["-D", data, "-l", join(directory, "server.log"), "-o", "-h '' -k " + socket + " -p 5432", "-w", "start"]);
    started = true;
    client = new pg.Client({ host: socket, port: 5432, user: "dcb_recovery_admin", database: "postgres", connectionTimeoutMillis: 10000 });
    await client.connect();
    const major = Math.floor(Number((await client.query("SHOW server_version_num")).rows[0].server_version_num) / 10000);
    if (major < 17 || (await client.query("SHOW listen_addresses")).rows[0].listen_addresses !== "")
      throw new Error("local_recovery_requires_postgres_17_without_tcp");
    await command("pg_restore", ["--dbname=postgres", "--no-owner", "--no-acl", "--single-transaction", "--exit-on-error", dump]);
    const migrations = (await client.query("SELECT version,digest FROM platform.schema_migrations ORDER BY version")).rows;
    const identity = Object.fromEntries((await client.query("SELECT key,value FROM platform.deployment_metadata")).rows.map(r => [r.key,r.value]));
    const counts = await tableCounts(client);
    if (manifestDigest(migrations) !== manifestDigest(restoreMigrations) ||
        identity.environment !== "prod" || identity.auth_issuer !== config.projectUrl ||
        identity.data_key_fingerprint !== manifest.keyFingerprint ||
        JSON.stringify(counts) !== JSON.stringify(manifest.tableCounts)) throw new Error("restored_identity_or_counts_mismatch");
    await client.query("INSERT INTO platform.deployment_metadata(key,value) VALUES('recovery_quarantine','true') ON CONFLICT(key) DO UPDATE SET value='true'");
    if (rehearseUpgrade) {
      await migrate(client);
      const installed = (await client.query("SELECT version,digest FROM platform.schema_migrations ORDER BY version")).rows;
      const upgraded = await tableCounts(client);
      const unchanged = Object.entries(counts).every(([table, count]) =>
        ["platform.deployment_metadata", "platform.schema_migrations"].includes(table) || upgraded[table] === count,
      );
      if (manifestDigest(installed) !== manifestDigest(expectedMigrations) || !unchanged)
        throw new Error("rehearsed_upgrade_manifest_or_counts_mismatch");
      return { fromSchema: Number(migrations.at(-1).version), toSchema: Number(installed.at(-1).version), verifiedApplicationTables: Object.keys(upgraded).length };
    }
    const payload = {
      version: 1, environment: "prod", scope: "application-postgresql-local-restore",
      projectUrl: config.projectUrl, completedAt: new Date().toISOString(),
      keyFingerprint: manifest.keyFingerprint, manifestDigest: manifestDigest(migrations),
      archiveSha256: manifest.archiveSha256, postgresMajor: major, tableCount: Object.keys(counts).length,
      rowCountsDigest: createHash("sha256").update(JSON.stringify(counts)).digest("hex"),
    };
    return { ...signPilotReceipt(payload, privateKeys.DCB_BACKUP_ENCRYPTION_KEY), tableCounts: counts };
  } finally {
    await client?.end().catch(() => {});
    if (started) await command("pg_ctl", ["-D", data, "-m", "immediate", "-w", "stop"]);
    await rm(directory, { recursive: true, force: true });
  }
}
