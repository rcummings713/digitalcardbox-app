import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { Agent } from "../../server/tests/helpers.mjs";

test(
  "native PROD storage requires configuration, backs up and restores privately, and persists through worker restarts",
  { timeout: 90000 },
  async (t) => {
    const probe = createServer();
    await new Promise((resolve) => probe.listen(0, "127.0.0.1", resolve));
    const port = probe.address().port;
    await new Promise((resolve) => probe.close(resolve));
    const directory = await mkdtemp(join(tmpdir(), "dcb-prod-worker-"));
    const token = randomBytes(32).toString("hex"),
      dataKey = randomBytes(32).toString("hex"),
      backupKey = randomBytes(32).toString("hex");
    const base = "http://127.0.0.1:" + port;
    const headers = { Authorization: "Bearer " + token };
    let worker,
      logs = "";
    async function start(enabled) {
      const vars = {
        DCB_LOCAL_TEST: "true",
      DCB_STORAGE_DRIVER: "legacy-test",
        DCB_DATA_ENCRYPTION_KEY: dataKey,
        DCB_BACKUP_ENCRYPTION_KEY: backupKey,
        DCB_STORAGE_OPERATIONS_TOKEN: token,
        DCB_PRODUCTION_DATA_ENABLED: String(enabled),
        SUPABASE_URL: "https://production-auth-fixture.supabase.co",
        SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fixture_only",
        AI_CARDS_ENABLED: "false",
      };
      worker = spawn(
        process.execPath,
        [
          "node_modules/wrangler/bin/wrangler.js",
          "dev",
          "--env",
          "prod",
          "--ip",
          "127.0.0.1",
          "--port",
          String(port),
          "--persist-to",
          directory,
          ...Object.entries(vars).flatMap(([k, v]) => ["--var", k + ":" + v]),
        ],
        {
          env: {
            ...process.env,
            WRANGLER_SEND_METRICS: "false",
            // This retained SQLite fixture never queries Hyperdrive. Pin its
            // emulator to an unreachable loopback origin, never the hosted DB.
            CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE:
              "postgresql://unused:unused@127.0.0.1:1/unused",
          },
          stdio: ["ignore", "pipe", "pipe"],
        },
      );
      for (const stream of [worker.stdout, worker.stderr])
        stream.on("data", (chunk) => {
          logs = (logs + chunk).slice(-6000);
        });
      for (let n = 0; n < 180; n++) {
        if (worker.exitCode !== null) break;
        try {
          if (
            (await fetch(base + "/api/operations/storage/status", { headers }))
              .ok
          )
            return;
        } catch {}
        await delay(150);
      }
      for (const value of Object.values(vars))
        if (value.length > 20) logs = logs.replaceAll(value, "[redacted]");
      throw new Error("PROD fixture startup failed: " + logs);
    }
    async function stop() {
      if (worker?.exitCode === null) {
        worker.kill("SIGTERM");
        await Promise.race([
          new Promise((resolve) => worker.once("exit", resolve)),
          delay(3000),
        ]);
        if (worker.exitCode === null) worker.kill("SIGKILL");
      }
    }
    t.after(async () => {
      await stop();
      await rm(directory, { recursive: true, force: true });
    });
    async function operation(name, method = "POST") {
      const r = await fetch(base + "/api/operations/storage/" + name, {
        method,
        headers,
      });
      const value = await r.json();
      if (!r.ok) await delay(150);
      assert.equal(
        r.status,
        200,
        JSON.stringify(value) +
          " " +
          (r.ok
            ? ""
            : logs
                .replaceAll(token, "[redacted]")
                .replaceAll(dataKey, "[redacted]")
                .replaceAll(backupKey, "[redacted]")),
      );
      return value;
    }
    await start(false);
    assert.equal((await fetch(base + "/api/health")).status, 503);
    assert.equal(
      (await fetch(base + "/api/operations/storage/status")).status,
      404,
    );
    const before = await operation("backup");
    const drill = await operation("drill");
    assert.equal(drill.key, before.key);
    assert(drill.tables > 30);
    await stop();
    await start(true);
    const browser = new Agent(base);
    assert.equal(
      (await browser.call("/api/review/session", "POST", {})).status,
      404,
    );
    assert.equal((await browser.call("/api/host/workspace")).status, 401);
    assert.equal((await browser.call("/api/admin/summary")).status, 403);
    assert.equal(
      (
        await browser.call("/api/session", "POST", {
          email: "operator@digitalcardbox.test",
          password: "CardBoxReview!2026",
        })
      ).status,
      401,
    );
    const feedback = await browser.call("/api/feedback/session");
    const saved = await browser.call(
      "/api/feedback",
      "POST",
      {
        requestKey: "production-storage-probe",
        rating: 5,
        category: "Overall experience",
        message: "Production persistence recovery probe",
        email: "",
        contactConsent: false,
        website: "",
      },
      { "x-csrf-token": feedback.data.csrfToken },
    );
    assert.equal(saved.status, 201, JSON.stringify(saved.data));
    const after = await operation("backup");
    const second = await operation("drill");
    assert(second.rows > drill.rows);
    await stop();
    await start(true);
    const status = await operation("status", "GET");
    assert.equal(status.backup.key, after.key);
    assert.equal(status.recoveryDrill.rows, second.rows);
    const third = await operation("drill");
    assert.equal(third.rows, second.rows);
  },
);
