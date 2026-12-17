import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { randomBytes, createHmac } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { fixture } from "./helpers.mjs";
import { migrationManifest } from "../migrate.mjs";
import { keyFingerprint, manifestDigest, signPilotReceipt } from "../recovery.mjs";
test(
  "Cloudflare runtime reaches PostgreSQL through Hyperdrive binding with a restricted role and refuses unauthenticated private reads",
  { timeout: 90000 },
  async (t) => {
    const f = await fixture(t),
      project = "https://productionfixture.supabase.co",
      token = randomBytes(32).toString("hex"),
      backupKey = randomBytes(32).toString("hex");
    await f.admin.query(
      "UPDATE platform.deployment_metadata SET value='prod' WHERE key='environment'",
    );
    await f.admin.query(
      "INSERT INTO platform.deployment_metadata(key,value) VALUES('auth_issuer',$1)",
      [project],
    );
    // Explicit fixture evidence, never a real PROD recovery attestation.
    const receipt = signPilotReceipt({ version: 1, environment: "prod", scope: "application-postgresql-local-restore", projectUrl: project, completedAt: new Date().toISOString(), keyFingerprint: keyFingerprint(f.key.toString("hex")), manifestDigest: manifestDigest(migrationManifest()), archiveSha256: "ab".repeat(32), rowCountsDigest: "cd".repeat(32), postgresMajor: 17, tableCount: 42 }, backupKey);
    await f.admin.query("INSERT INTO platform.deployment_metadata(key,value) VALUES('pilot_recovery_receipt',$1)", [JSON.stringify(receipt)]);
    const directory = await mkdtemp(join(tmpdir(), "dcb-pg-worker-"));
    const listener = createServer();
    await new Promise((r) => listener.listen(0, "127.0.0.1", r));
    const port = listener.address().port;
    await new Promise((r) => listener.close(r));
    const source = JSON.parse(
      (await readFile("wrangler.jsonc", "utf8")).replace(/,(\s*[}\]])/g, "$1"),
    );
    const config = {
      ...source,
      ...source.env.prod,
      name: "dcb-postgres-local-probe",
      main: resolve("worker/index.mjs"),
      assets: { ...source.env.prod.assets, directory: resolve("dist") },
      vars: {
        ...source.env.prod.vars,
        DCB_LOCAL_TEST: "true",
        DCB_DATA_ENCRYPTION_KEY: f.key.toString("hex"),
        DCB_BACKUP_ENCRYPTION_KEY: backupKey,
        DCB_RECOVERY_PROFILE: "free_pilot",
        STRIPE_SECRET_KEY: "rk_live_native_fixture_only",
        STRIPE_WEBHOOK_SECRET: "whsec_native_fixture_only",
        DCB_STORAGE_OPERATIONS_TOKEN: token,
        DCB_PRODUCTION_DATA_ENABLED: "true",
        SUPABASE_URL: project,
        SUPABASE_PUBLISHABLE_KEY: "sb_publishable_native_fixture_only",
      },
      hyperdrive: [
        {
          binding: "HYPERDRIVE",
          id: "0".repeat(32),
          localConnectionString:
            "postgresql://dcb_runtime:" +
            f.config.runtimePassword +
            "@127.0.0.1:" +
            f.config.admin.port +
            "/" +
            f.name,
        },
      ],
    };
    delete config.env;
    delete config.$schema;
    const path = join(directory, "wrangler.jsonc");
    await writeFile(path, JSON.stringify(config), { mode: 0o600 });
    const child = spawn(
      process.execPath,
      [
        "node_modules/wrangler/bin/wrangler.js",
        "dev",
        "--config",
        path,
        "--port",
        String(port),
        "--ip",
        "127.0.0.1",
        "--persist-to",
        join(directory, "state"),
      ],
      {
        env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    let logs = "";
    for (const stream of [child.stdout, child.stderr])
      stream.on("data", (chunk) => {
        logs = (logs + chunk).slice(-5000);
      });
    t.after(async () => {
      if (child.exitCode === null) {
        child.kill("SIGTERM");
        await Promise.race([
          new Promise((r) => child.once("exit", r)),
          delay(3000),
        ]);
        if (child.exitCode === null) child.kill("SIGKILL");
      }
      await rm(directory, { recursive: true, force: true });
    });
    const base = "http://127.0.0.1:" + port,
      headers = { Authorization: "Bearer " + token };
    let response;
    const deadline = Date.now() + 30000;
    while (Date.now() < deadline) {
      if (child.exitCode !== null) break;
      try {
        response = await fetch(base + "/api/operations/storage/status", {
          headers,
          signal: AbortSignal.timeout(2000),
        });
        if (response.ok) break;
      } catch {}
      await delay(150);
    }
    if (!response?.ok) {
      logs = logs
        .replaceAll(token, "[redacted]")
        .replaceAll(f.key.toString("hex"), "[redacted]")
        .replaceAll(backupKey, "[redacted]")
        .replaceAll(f.config.runtimePassword, "[redacted]")
        .replace(
          /(DCB_(?:DATA_ENCRYPTION_KEY|STORAGE_OPERATIONS_TOKEN)\s*\(")[^"]+/g,
          "$1[redacted]",
        );
      assert.fail("Native PostgreSQL connection failed: " + logs);
    }
    const status = await response.json();
    assert.equal(status.driver, "postgres");
    assert.equal(status.schemaVersion, migrationManifest().at(-1).version);
    assert.equal(status.recoveryProfile, "free_pilot");
    assert.equal(status.recoveryReady, true);
    assert.equal(status.intakeEnabled, true);
    assert.equal(status.recoveryVerifiedAt, null);
    assert.equal(
      (await fetch(base + "/api/operations/storage/status")).status,
      404,
    );
    assert.equal((await fetch(base + "/api/host/workspace")).status, 401);
    const health = await (await fetch(base + "/api/health")).json();
    assert.equal(health.mode, "production");
    assert.equal((await f.admin.query("SELECT count(*) n FROM platform.request_limits")).rows[0].n, "1", "requests share one persisted address quota");
    assert.equal((await f.admin.query("SELECT count(*) n FROM pg_stat_activity WHERE datname=current_database() AND application_name='digitalcardbox-worker'")).rows[0].n, "0", "each Worker request closes its Hyperdrive client");
    receipt.mac = "00".repeat(32);
    await f.admin.query("UPDATE platform.deployment_metadata SET value=$1 WHERE key='pilot_recovery_receipt'", [JSON.stringify(receipt)]);
    const paused = await (await fetch(base + "/api/operations/storage/status", { headers })).json();
    assert.equal(paused.recoveryReady, false);
    assert.equal(paused.intakeEnabled, false);
    assert.equal((await fetch(base + "/api/host/workspace")).status, 503);
    assert.equal((await fetch(base + "/api/billing/stripe/webhook", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })).status, 400, "callbacks reach signature validation while recovery pauses intake");
    const body = JSON.stringify({ id: "evt_native_recovery_fixture", livemode: true, type: "configuration.fixture", data: { object: {} } });
    const time = Math.floor(Date.now() / 1000);
    const signature = createHmac("sha256", "whsec_native_fixture_only").update(time + "." + body).digest("hex");
    assert.equal((await fetch(base + "/api/billing/stripe/webhook", { method: "POST", headers: { "content-type": "application/json", "stripe-signature": "t=" + time + ",v1=" + signature }, body })).status, 200, "valid nonfinancial fixture callback remains accepted during recovery pause");
  },
);
