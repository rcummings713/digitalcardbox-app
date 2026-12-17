import pg from "pg";
import {
  readFile,
  writeFile,
  stat,
  mkdir,
  mkdtemp,
  rm,
  link,
} from "node:fs/promises";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { migrate, provisionRuntime, migrationManifest } from "../server/postgres/migrate.mjs";
import { schemas } from "../server/postgres/tables.mjs";
import { encryptArchive, decryptArchive } from "../server/postgres/archive.mjs";
import { needsDatabasePassword, fillDatabasePassword } from "./postgres-connection.mjs";
import { fileDigest, tableCounts, localRecovery } from "./postgres-local-recovery.mjs";
import { keyFingerprint, manifestDigest, pilotReceiptKey } from "../server/postgres/recovery.mjs";

const [action, ...args] = process.argv.slice(2),
  flags = {};
for (let i = 0; i < args.length; i += 2) {
  if (!/^--[a-z-]+$/.test(args[i]) || !args[i + 1])
    throw new Error("Invalid arguments");
  flags[args[i].slice(2)] = args[i + 1];
}
const configPath = resolve(
  flags["config-file"] ||
    join(
      homedir(),
      "Library/Application Support/TheDigitalCardBox/production-recovery/postgres.json",
    ),
);
const privateFile = async (path) => {
  if ((await stat(path)).mode & 0o077)
    throw new Error("private_file_permissions");
  return readFile(path, "utf8");
};
async function keys(path) {
  const values = Object.fromEntries(
    (await privateFile(path))
      .split(/\r?\n/)
      .filter((line) => /^[A-Z_]+=/.test(line))
      .map((line) => {
        const at = line.indexOf("=");
        return [line.slice(0, at), line.slice(at + 1)];
      }),
  );
  if (
    !/^[a-f0-9]{64}$/.test(values.DCB_DATA_ENCRYPTION_KEY || "") ||
    !/^[a-f0-9]{64}$/.test(values.DCB_BACKUP_ENCRYPTION_KEY || "")
  )
    throw new Error("invalid_recovery_keys");
  return values;
}
function validate(config) {
  const project = new URL(config.projectUrl),
    admin = new URL(config.adminUrl);
  if (
    project.origin !== config.projectUrl ||
    !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(config.projectUrl) ||
    !["dev", "test", "prod"].includes(config.environment)
  )
    throw new Error("invalid_project");
  if (
    config.environment === "prod" &&
    project.hostname === "khisehiglabbldatbmpl.supabase.co"
  )
    throw new Error("dev_project_rejected");
  const ref = project.hostname.split(".")[0];
  if (
    !["postgres:", "postgresql:"].includes(admin.protocol) ||
    !admin.password ||
    needsDatabasePassword(config.adminUrl) ||
    !admin.username ||
    !["", "5432"].includes(admin.port) ||
    !(
      admin.hostname === "db." + project.hostname ||
      /^[a-z0-9-]+\.pooler\.supabase\.com$/.test(admin.hostname)
    )
  )
    throw new Error("invalid_database_origin");
  if (
    admin.hostname.includes(".pooler.") &&
    !decodeURIComponent(admin.username).endsWith("." + ref)
  )
    throw new Error("wrong_project_pooler");
  admin.searchParams.delete("sslmode");
  admin.searchParams.delete("sslrootcert");
  return { project, admin, ref };
}
async function connect(config) {
  const { admin } = validate(config),
    ssl = { rejectUnauthorized: true };
  if (config.caFile) ssl.ca = await readFile(config.caFile, "utf8");
  const client = new pg.Client({
    connectionString: admin.href,
    ssl,
    connectionTimeoutMillis: 15000,
    application_name: "dcb-private-migration",
  });
  await client.connect();
  if (
    config.environment === "prod" &&
    Number(
      (await client.query("SHOW server_version_num")).rows[0]
        .server_version_num,
    ) < 170000
  ) {
    await client.end();
    throw new Error("production_requires_postgres_17_or_newer");
  }
  return client;
}
async function configure() {
  if (!process.stdin.isTTY)
    throw new Error("configure_requires_private_terminal");
  const projectUrl = flags["project-url"],
    environment = flags.environment || "prod";
  const output = new Writable({
    write(_chunk, _encoding, callback) {
      callback();
    },
  });
  output.isTTY = true;
  process.stdout.write(
    "Paste the project administrator database connection URL (hidden): ",
  );
  const prompt = createInterface({
    input: process.stdin,
    output,
    terminal: true,
  });
  let adminUrl;
  try {
    adminUrl = (await prompt.question("")).trim();
    if (needsDatabasePassword(adminUrl)) {
      process.stdout.write("\nEnter the database password (hidden; special characters are encoded automatically): ");
      adminUrl = fillDatabasePassword(adminUrl, await prompt.question(""));
    }
  } finally {
    prompt.close();
    process.stdout.write("\n");
  }
  const config = {
    projectUrl,
    environment,
    adminUrl,
    privateKeysFile:
      flags["keys-file"] ||
      join(
        homedir(),
        "Library/Application Support/TheDigitalCardBox/production-recovery/keys.env",
      ),
    runtimePassword: randomBytes(32).toString("hex"),
    ...(flags["ca-file"] ? { caFile: resolve(flags["ca-file"]) } : {}),
  };
  const { ref } = validate(config);
  await keys(config.privateKeysFile);
  const directory = dirname(configPath);
  await mkdir(directory, { recursive: true, mode: 0o700 });
  if ((await stat(directory)).mode & 0o077)
    throw new Error("private_directory_permissions");
  const runtime = new URL(
    "postgresql://db." + new URL(projectUrl).hostname + ":5432/postgres",
  );
  runtime.username = "dcb_runtime";
  runtime.password = config.runtimePassword;
  config.runtimeHyperdriveUrl = runtime.href;
  await writeFile(configPath, JSON.stringify(config, null, 2) + "\n", {
    flag: "wx",
    mode: 0o600,
  });
  console.log(
    "Private configuration prepared for project " +
      ref +
      ". No credentials were printed.",
  );
}
function processEnvironment(config) {
  const { admin } = validate(config);
  const inherited = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("PG")));
  return {
    ...inherited,
    PGHOST: admin.hostname,
    PGPORT: admin.port || "5432",
    PGUSER: decodeURIComponent(admin.username),
    PGPASSWORD: decodeURIComponent(admin.password),
    PGDATABASE: decodeURIComponent(admin.pathname.slice(1)),
    PGSSLMODE: "verify-full",
    ...(config.caFile ? { PGSSLROOTCERT: config.caFile } : {}),
  };
}
function child(command, args, config) {
  const process = spawn(join(flags["pg-bin"] || "", command), args, {
    env: processEnvironment(config),
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stderr = "";
  process.stderr.on("data", (chunk) => {
    stderr = (stderr + chunk).slice(-2048);
  });
  const done = new Promise((resolve, reject) => {
    process.once("error", () => reject(new Error(command + "_unavailable")));
    process.once("exit", (code) =>
      code === 0 ? resolve() : reject(new Error(command + "_failed")),
    );
  });
  return { process, done };
}
async function backup(config, privateKeys) {
  const destination = resolve(
    flags.output ||
      join(
        dirname(configPath),
        "postgres-" + new Date().toISOString().replaceAll(":", "-") + ".dcbpg",
      ),
  );
  if ((await stat(dirname(destination))).mode & 0o077)
    throw new Error("private_directory_permissions");
  const manifestFile = destination + ".manifest.json";
  for (const path of [destination, manifestFile]) {
    try { await stat(path); throw new Error("backup_destination_exists"); }
    catch (error) { if (error.code !== "ENOENT") throw error; }
  }
  const staging = destination + "." + randomUUID() + ".pending";
  const client = await connect(config);
  let run, transfers = [], archivePublished = false, manifestPublished = false;
  try {
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const migrations = await checkedIdentity(client, config, privateKeys);
    const snapshot = (await client.query("SELECT pg_export_snapshot() AS id")).rows[0].id;
    if (!/^[A-Fa-f0-9-]+$/.test(snapshot)) throw new Error("invalid_database_snapshot");
    run = child("pg_dump", [
      "--format=custom", "--no-owner", "--no-acl", "--snapshot=" + snapshot,
      ...schemas.flatMap((schema) => ["--schema", schema]),
    ], config);
    transfers = [
      encryptArchive(run.process.stdout, staging, privateKeys.DCB_BACKUP_ENCRYPTION_KEY, config.projectUrl),
      run.done,
    ];
    await Promise.all(transfers);
    const counts = await tableCounts(client);
    await client.query("ROLLBACK");
    const manifest = {
      version: 1, environment: config.environment, projectUrl: config.projectUrl,
      createdAt: new Date().toISOString(), keyFingerprint: keyFingerprint(privateKeys.DCB_DATA_ENCRYPTION_KEY),
      migrations, tableCounts: counts, archiveSha256: await fileDigest(staging),
    };
    await writeFile(staging + ".manifest.json", JSON.stringify(manifest, null, 2) + "\n", { flag: "wx", mode: 0o600 });
    // Hard links publish without replacing an existing backup, even if another
    // process created the destination after the preflight check.
    await link(staging, destination); archivePublished = true;
    await link(staging + ".manifest.json", manifestFile); manifestPublished = true;
    console.log(JSON.stringify({ archive: destination, manifest: manifestFile, applicationTables: Object.keys(counts).length, encrypted: true }));
  } catch (error) {
    run?.process.kill("SIGTERM");
    await Promise.allSettled(transfers);
    if (archivePublished) await rm(destination, { force: true });
    if (manifestPublished) await rm(manifestFile, { force: true });
    throw error;
  } finally {
    await client.query("ROLLBACK").catch(() => {});
    await client.end();
    await rm(staging, { force: true });
    await rm(staging + ".manifest.json", { force: true });
  }
}
async function checkedIdentity(client, config, privateKeys) {
  const migrations = (await client.query("SELECT version,digest FROM platform.schema_migrations ORDER BY version")).rows;
  const identity = Object.fromEntries((await client.query("SELECT key,value FROM platform.deployment_metadata WHERE key IN ('environment','auth_issuer','data_key_fingerprint')")).rows.map(row => [row.key, row.value]));
  if (manifestDigest(migrations) !== manifestDigest(migrationManifest()) ||
      identity.environment !== config.environment || identity.auth_issuer !== config.projectUrl ||
      identity.data_key_fingerprint !== keyFingerprint(privateKeys.DCB_DATA_ENCRYPTION_KEY))
    throw new Error("source_identity_or_migrations_mismatch");
  return migrations;
}
async function localDrill(config, privateKeys) {
  const rehearseUpgrade = flags["rehearse-upgrade"] === "true";
  if (rehearseUpgrade && flags["record-pilot"] === "true")
    throw new Error("rehearsed_upgrade_cannot_record_pilot");
  const receipt = await localRecovery({
    config, privateKeys, archive: flags.archive && resolve(flags.archive),
    manifestFile: flags.manifest && resolve(flags.manifest), pgBin: flags["pg-bin"], rehearseUpgrade,
  });
  if (rehearseUpgrade) {
    console.log(JSON.stringify({ ...receipt, recordedPilot: false }));
    return;
  }
  const path = join(dirname(configPath), "postgres-local-recovery-" + randomUUID() + ".json");
  await writeFile(path, JSON.stringify({ ...receipt, privateMediaVerified: false, authRestoreVerified: false, erasureReplayVerified: false }, null, 2) + "\n", { flag: "wx", mode: 0o600 });
  if (flags["record-pilot"] === "true") {
    const client = await connect(config);
    try {
      await client.query("BEGIN");
      await checkedIdentity(client, config, privateKeys);
      await client.query(
        "INSERT INTO platform.deployment_metadata(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value",
        [pilotReceiptKey(receipt.payload.manifestDigest), JSON.stringify({ payload: receipt.payload, mac: receipt.mac })],
      );
      await client.query("COMMIT");
    } catch (error) { await client.query("ROLLBACK"); throw error; }
    finally { await client.end(); }
  }
  console.log(JSON.stringify({ receipt: path, scope: receipt.payload.scope, applicationTables: receipt.payload.tableCount, recordedPilot: flags["record-pilot"] === "true", fullRecoveryApproved: false }));
}
async function drill(config, privateKeys) {
  if (!flags.archive || !flags["target-config"])
    throw new Error("drill_requires_archive_and_empty_target");
  const target = JSON.parse(await privateFile(resolve(flags["target-config"])));
  if (target.projectUrl === config.projectUrl)
    throw new Error("restore_target_must_be_a_separate_project");
  const connection = await connect(target),
    directory = await mkdtemp(join(tmpdir(), "dcb-pg-recovery-"));
  let restored = false;
  try {
    const existing = await connection.query(
      "SELECT schema_name FROM information_schema.schemata WHERE schema_name=ANY($1::text[])",
      [schemas],
    );
    if (existing.rowCount) throw new Error("restore_target_not_empty");
    const dump = join(directory, "verified.dump");
    // Authenticate the entire archive before executing any restored SQL.
    await decryptArchive(
      resolve(flags.archive),
      dump,
      privateKeys.DCB_BACKUP_ENCRYPTION_KEY,
      config.projectUrl,
    );
    restored = true;
    const run = child(
      "pg_restore",
      [
        "--dbname=" + decodeURIComponent(validate(target).admin.pathname.slice(1)),
        "--no-owner",
        "--no-acl",
        "--single-transaction",
        "--exit-on-error",
        dump,
      ],
      target,
    );
    await run.done;
    const values = Object.fromEntries(
      (
        await connection.query(
          "SELECT key,value FROM platform.deployment_metadata",
        )
      ).rows.map((row) => [row.key, row.value]),
    );
    if (
      values.data_key_fingerprint !==
        createHash("sha256")
          .update(Buffer.from(privateKeys.DCB_DATA_ENCRYPTION_KEY, "hex"))
          .digest("hex") ||
      values.auth_issuer !== config.projectUrl
    )
      throw new Error("restored_identity_mismatch");
    await connection.query(
      "INSERT INTO platform.deployment_metadata(key,value) VALUES('recovery_quarantine','true') ON CONFLICT(key) DO UPDATE SET value='true'",
    );
    const counts = (
      await connection.query(
        "SELECT (SELECT count(*) FROM cards.submissions) cards,(SELECT count(*) FROM cards.direct_cards) direct_cards,(SELECT count(*) FROM identity.customers) customers",
      )
    ).rows[0];
    const receipt = {
      completedAt: new Date().toISOString(),
      sourceProject: config.projectUrl,
      targetProject: target.projectUrl,
      counts,
      privateMediaVerified: false,
      erasureReplayVerified: false,
    };
    await writeFile(
      join(dirname(configPath), "postgres-recovery-receipt.json"),
      JSON.stringify(receipt, null, 2) + "\n",
      { mode: 0o600 },
    );
    console.log(
      "Isolated database recovery succeeded. Customer routing remains quarantined; verify private media, erasure replay and provider reconciliation before marking launch recovery complete.",
    );
  } finally {
    if (restored)
      for (const schema of [...schemas].reverse())
        await connection
          .query('DROP SCHEMA IF EXISTS "' + schema + '" CASCADE')
          .catch(() => {});
    await connection.end();
    await rm(directory, { recursive: true, force: true });
  }
}
try {
  if (action === "configure") await configure();
  else {
    const config = JSON.parse(await privateFile(configPath)),
      privateKeys = await keys(config.privateKeysFile);
    validate(config);
    if (action === "backup") await backup(config, privateKeys);
    else if (action === "local-drill") await localDrill(config, privateKeys);
    else if (action === "drill") await drill(config, privateKeys);
    else if (["migrate", "status"].includes(action)) {
      const client = await connect(config);
      try {
        if (action === "migrate") {
          await client.query("SET lock_timeout TO '5s'");
          await client.query("SET statement_timeout TO '60s'");
          await migrate(client);
          await provisionRuntime(client, {
            environment: config.environment,
            password: config.runtimePassword,
            key: privateKeys.DCB_DATA_ENCRYPTION_KEY,
            authIssuer: config.projectUrl,
          });
          console.log(
            "Migrations applied and runtime privileges installed. Administrator credentials are not deployed to the Worker.",
          );
        } else {
          const result = await client.query(
            "SELECT version,applied_at FROM platform.schema_migrations ORDER BY version",
          );
          console.log(
            JSON.stringify(
              {
                project: config.projectUrl,
                environment: config.environment,
                migrations: result.rows,
              },
              null,
              2,
            ),
          );
        }
      } finally {
        await client.end();
      }
    } else throw new Error("unknown_action");
  }
} catch (error) {
  if (error.privateDiagnostic && !((await stat(dirname(configPath))).mode & 0o077)) {
    await writeFile(join(dirname(configPath), "postgres-local-error-" + randomUUID() + ".log"), error.privateDiagnostic, { flag: "wx", mode: 0o600 });
  }
  console.error(
    "PostgreSQL setup did not complete (" +
      (error.code ||
        (/^[a-z_]+$/.test(error.message)
          ? error.message
          : "configuration_or_connection_error")) +
      "). No credentials were printed.",
  );
  process.exitCode = 1;
}
