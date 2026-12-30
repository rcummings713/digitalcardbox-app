import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import { Agent, card } from "../../server/tests/helpers.mjs";

for (const target of ["TEST", "DEV"]) test("native " + target + " enables private studio uploads and enforces current pricing", { timeout: 60000 }, async (t) => {
  const probe = createServer();
  await new Promise(resolve => probe.listen(0, "127.0.0.1", resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const directory = await mkdtemp(join(tmpdir(), "dcb-test-uploads-"));
  const base = `http://127.0.0.1:${port}`;
  const worker = spawn(process.execPath, [
    "node_modules/wrangler/bin/wrangler.js", "dev",
    ...(target === "DEV" ? ["--config", "wrangler.dev.jsonc"] : ["--env", "test"]),
    "--ip", "127.0.0.1", "--port", String(port), "--persist-to", directory,
    "--var", "DCB_LOCAL_TEST:true", "--var", "AI_CARDS_ENABLED:false",
  ], { env: { ...process.env, WRANGLER_SEND_METRICS: "false" }, stdio: ["ignore", "pipe", "pipe"] });
  let logs = "";
  for (const stream of [worker.stdout, worker.stderr])
    stream.on("data", chunk => { logs = (logs + chunk).slice(-6000); });
  t.after(async () => {
    if (worker.exitCode === null) {
      worker.kill("SIGTERM");
      await Promise.race([new Promise(resolve => worker.once("exit", resolve)), delay(3000)]);
      if (worker.exitCode === null) worker.kill("SIGKILL");
    }
    await rm(directory, { recursive: true, force: true });
  });
  for (let attempt = 0; attempt < 160; attempt++) {
    if (await fetch(base + "/api/health").then(result => result.ok).catch(() => false)) break;
    if (worker.exitCode !== null || attempt === 159) throw Error(target + " Worker startup failed: " + logs);
    await delay(150);
  }
  const owner = new Agent(base), other = new Agent(base);
  const config = await owner.call("/api/config");
  assert.equal(config.status, 200);
  assert.equal(config.data.studioUploads, true);
  assert.equal(config.data.canvasEditor, "all");
  assert.equal(config.data.bulkCart, true);
  assert.equal(config.data.guestDetails, true);
  assert.equal(config.data.sentHistory, true);
  assert.equal(config.data.billing.prices["premium-card"], 299);
  assert.equal(config.data.billing.prices["event-book"], 1499);
  assert.equal(config.data.billing.payToKeep, true);
  const session = (await owner.call("/api/direct/session")).data;
  assert.equal(session.configuration.paidCollection, true);
  assert.equal(session.configuration.testMode, true);
  {
    assert.equal(config.data.compositionDrafts, true);
    assert.equal(session.configuration.emailMode, "outbox");
    assert.equal(session.configuration.smsMode, "outbox");
    assert.equal(session.configuration.emailReady, true);
    const host = new Agent(base), guest = new Agent(base);
    assert.equal((await host.call("/api/review/session", "POST", {})).status, 200);
    const created = await host.call("/api/host/events", "POST", {
      title: "Current collection", hosts: "Test host", type: "Baby shower",
      date: new Date().toISOString().slice(0, 10), timezone: "America/New_York",
      location: "", welcome: "Sample event", cover: "flowers", status: "published",
    });
    assert.equal(created.status, 201);
    const invitation = "/api/invitations/" + created.data.event.token;
    assert.equal((await guest.call(invitation)).status, 200);
    const selection = card();
    if (target === "TEST") {
      const retired = await guest.call(invitation + "/cards", "POST", card(randomUUID()));
      assert.equal(retired.status, 422);
      assert.match(retired.data.error.message, /no longer available/);
      const {data} = await guest.call("/api/templates");
      const {design} = data.editions.find(e => e.kind === "card" && e.category === "Baby shower");
      design.blocks.find(block => block.id === "message").text = selection.note;
      Object.assign(selection, {style: design.template, gif: design.gif, design});
    }
    const unpaid = await guest.call(invitation + "/cards", "POST", selection);
    assert.equal(unpaid.status, 402);
    assert.equal(unpaid.data.error.code, "premium_payment_required");
    assert.equal((await host.call("/api/host/workspace")).data.entries.length, 0);
  }
  for (const visitor of [owner, other])
    assert.equal((await visitor.call("/api/studio/session")).status, 200);
  const image = await readFile(new URL("../../public/images/wedding-welcome-small.webp", import.meta.url));
  const input = { kind: "card", image: image.toString("base64"), requestKey: randomUUID() };
  assert.equal((await owner.call("/api/studio/photos", "POST", input, { "x-csrf-token": "wrong" })).status, 403);
  const uploaded = await owner.call("/api/studio/photos", "POST", input);
  assert.equal(uploaded.status, 201);
  assert.equal((await owner.call("/api/studio/photos", "POST", input)).data.artId, uploaded.data.artId);
  assert.equal((await other.call("/api/studio/art/" + uploaded.data.artId)).status, 404);
});
