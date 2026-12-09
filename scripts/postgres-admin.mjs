import pg from "pg";
import {
  readFile,
  writeFile,
  stat,
  mkdir,
  mkdtemp,
  rm,
} from "node:fs/promises";
import { createHash, randomBytes } from "node:crypto";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { migrate, provisionRuntime } from "../server/postgres/migrate.mjs";
import { schemas } from "../server/postgres/tables.mjs";
import { encryptArchive, decryptArchive } from "../server/postgres/archive.mjs";
import { needsDatabasePassword, fillDatabasePassword } from "./postgres-connection.mjs";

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
  return {
    ...process.env,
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
  const run = child(
    "pg_dump",
    [
      "--format=custom",
      "--no-owner",
      "--no-acl",
      ...schemas.flatMap((schema) => ["--schema", schema]),
    ],
    config,
  );
  try {
    await Promise.all([
      encryptArchive(
        run.process.stdout,
        destination,
        privateKeys.DCB_BACKUP_ENCRYPTION_KEY,
        config.projectUrl,
      ),
      run.done,
    ]);
  } catch (error) {
    run.process.kill("SIGTERM");
    await rm(destination, { force: true });
    throw error;
  }
  console.log(
    "Encrypted application database export saved. Keep private media and matching recovery keys separately backed up.",
  );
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
    else if (action === "drill") await drill(config, privateKeys);
    else if (["migrate", "status"].includes(action)) {
      const client = await connect(config);
      try {
        if (action === "migrate") {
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
