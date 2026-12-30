import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { Webhook } from "standardwebhooks";
import { setup } from "./helpers.mjs";
import { DirectService } from "../direct-service.mjs";
import {
  bulkOptions,
  reserveEmail,
  finishEmail,
  recordStatus,
  emailCapacity,
  allowance,
  unsubscribeMail,
} from "../send-limits.mjs";
const options = bulkOptions({
  RESEND_WEBHOOK_SECRET: "whsec_" + Buffer.alloc(32, 123).toString("base64"),
});
function dispatch(repo, index, batch = "a", sender = "sender", bulk = options) {
  const row = { id: randomUUID(), address: "hash-" + index, sender, batch };
  const due = reserveEmail(repo, bulk, row);
  if (due) return due;
  finishEmail(repo, row, { state: "accepted", sid: "provider-" + index });
  return row;
}
test("the free plan preserves system mail after 80, and paid warm-up only advances after healthy utilization", async (t) => {
  const { repo, host } = await setup(t);
  for (let i = 0; i < 80; i++) assert.ok(dispatch(repo, i, "batch-" + i).id);
  assert.equal(dispatch(repo, 80, "last"), "2026-10-19T00:00:00.000Z");
  await host.call("/api/direct/session");
  const otp = await host.call("/api/direct/email/verification", "POST", {
    email: "safe@example.test",
    emailConsent: true,
  });
  assert.equal(otp.data.deliveryState, "accepted");
  assert.equal(emailCapacity(repo, options).day.system_sent, 1);
  repo.clock = () => new Date("2026-10-19T10:00:00Z");
  const paid = bulkOptions({ DCB_EMAIL_PLAN: "paid" });
  assert.equal(allowance(repo, paid).cap, 150);
  for (let i = 0; i < 50; i++)
    assert.ok(dispatch(repo, 100 + i, "paid-" + i, "sender", paid).id);
  assert.equal(
    dispatch(repo, 199, "paid-last", "sender", paid),
    "2026-10-19T11:00:00.000Z",
  );
  repo.clock = () => new Date("2026-10-20T10:00:00Z");
  assert.equal(allowance(repo, paid).cap, 150);
  repo.run("UPDATE email_send_days SET bulk_sent=105 WHERE step=1");
  assert.equal(allowance(repo, paid).cap, 250);
  repo.run("UPDATE email_send_days SET complained=1 WHERE step=1");
  assert.equal(allowance(repo, paid).cap, 150);
});
test("raw signed delivery reports reject tampering, count once and pause at five hard bounces", async (t) => {
  const { repo, base } = await setup(t, { services: { bulk: options } });
  for (let i = 0; i < 50; i++) assert.ok(dispatch(repo, i).id);
  assert.equal(dispatch(repo, 50), "2026-10-18T16:15:00.000Z");
  const report = async (i, tamper = false) => {
    const body = JSON.stringify({
      type: "email.bounced",
      data: { email_id: "provider-" + i, bounce: { type: "Permanent" } },
    });
    const id = "evt_" + i,
      now = new Date();
    const sig = new Webhook(options.secret).sign(id, now, body);
    const res = await fetch(base + "/api/email/status", {
      method: "POST",
      body: body + (tamper ? " " : ""),
      headers: {
        "Content-Type": "application/json",
        "svix-id": id,
        "svix-timestamp": String(Math.floor(+now / 1000)),
        "svix-signature": sig,
      },
    });
    return res.status;
  };
  assert.equal(await report(0, true), 400);
  assert.equal(await report(0), 200);
  for (let i = 0; i < 5; i++) assert.equal(await report(i), 200);
  assert.equal(repo.one("SELECT count(*) n FROM email_events").n, 5);
  assert.equal(
    repo.one("SELECT count(*) n FROM direct_email_suppressions").n,
    5,
  );
  repo.clock = () => new Date("2026-10-18T16:16:00Z");
  assert.equal(dispatch(repo, 50), "hold");
  assert.equal(dispatch(repo, 51, "other"), "hold");
  assert.ok(dispatch(repo, 52, "other", "different").id);
});
test("a mail scanner GET cannot opt out, one-click POST is idempotent and only accepts its own signed URL", async (t) => {
  const { repo, base } = await setup(t);
  const direct = new DirectService(repo),
    row = dispatch(repo, 1);
  const mail = unsubscribeMail(
    { ...options, origin: base },
    row.id,
    "Sam",
    direct,
  );
  const url = mail.headers["List-Unsubscribe"].slice(1, -1);
  assert.ok(mail.footer.includes(url));
  assert.equal((await fetch(url)).status, 200);
  assert.equal(direct.emailSuppressed(row.address), false);
  const post = { method: "POST", body: mail.headers["List-Unsubscribe-Post"] };
  assert.equal((await fetch(url + "x", post)).status, 403);
  for (let i = 0; i < 2; i++)
    assert.equal((await fetch(url, post)).status, 200);
  assert.equal(direct.emailSuppressed(row.address), true);
});
test("seven day warnings and automatic stops are deduplicated and exclude transactional mail", async (t) => {
  const { repo } = await setup(t);
  const direct = new DirectService(repo);
  for (let i = 0; i < 200; i++)
    repo.run(
      "INSERT INTO email_dispatches(id,sender_hash,batch_id,address_hash,provider_id,reserved_at) VALUES(?,?,?,?,?,?)",
      "msg" + i,
      "sender" + i,
      "a",
      "addr" + i,
      "provider-" + i,
      repo.now(),
    );
  repo.run(
    "INSERT INTO email_send_days(day,cap,bulk_sent) VALUES(?,?,?)",
    repo.now().slice(0, 10),
    400,
    200,
  );
  const event = (i) =>
    recordStatus(repo, direct, "evt" + i, "bounced", {
      email_id: "provider-" + i,
      bounce: { type: "Transient" },
    });
  for (let i = 0; i < 3; i++) event(i);
  assert.match(event(3), /2%/);
  assert.equal(event(4), "");
  assert.match(event(5), /site/);
  assert.equal(dispatch(repo, 210), "hold");
  assert.equal(reserveEmail(repo, { ...options, plan: "paid" }, null), null);
  assert.equal(
    repo.one("SELECT count(*) n FROM direct_email_suppressions").n,
    0,
  );
  assert.match(
    recordStatus(repo, direct, "spam", "complained", {
      email_id: "provider-7",
    }),
    /spam/,
  );
  assert.equal(direct.emailSuppressed("addr7"), true);
});

test("personal invitations need delivery reports but no postal line, group mail needs both", async () => {
  const { InvitationService } = await import("../invitation-service.mjs");
  const { bulkReady } = await import("../send-limits.mjs");
  const bulk = bulkOptions({
    RESEND_WEBHOOK_SECRET: options.secret,
    DCB_OWNER_ALERT_EMAIL: "private@example.test",
    DCB_AUTH_ORIGIN: "https://qa.example.test",
    DCB_BUSINESS_ADDRESS: "   ",
  });
  const ready = (settings) =>
    new InvitationService(null, {
      emailMode: "resend",
      emailKey: "re_synthetic_fixture_only",
      from: "TheDigitalCardBox <cards@example.test>",
      bulk: settings,
    }).configuration().emailReady;
  assert.equal(ready(bulk), true);
  assert.equal(bulkReady(bulk), false);
  const configured = { ...bulk, address: "PO Box 123, Example City" };
  assert.equal(bulkReady(configured), true);
  for (const key of ["secret", "owner", "origin"]) {
    const missing = { ...configured, [key]: "" };
    assert.equal(ready(missing), false);
    assert.equal(bulkReady(missing), false);
  }
  const footer = (settings) =>
    unsubscribeMail(settings, "test", "Sam", { digest: () => "signature" }).footer;
  assert.match(footer(bulk), /TheDigitalCardBox\.\nTheDigitalCardBox\nUnsubscribe/);
  assert.doesNotMatch(footer(bulk), /private@example| · /);
  assert.match(footer(configured), /TheDigitalCardBox · PO Box 123/);
});
