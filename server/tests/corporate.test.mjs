import test from "node:test";
import assert from "node:assert/strict";
import { setup } from "./helpers.mjs";
import { authFixture } from "./auth-fixture.mjs";
import { estimate, csvCell } from "../../src/modules/billing/corporate.ts";
import { parseCampaign } from "../../src/modules/contacts/csv.ts";
import { corporateJourney } from "./corporate-fixture.mjs";
import { base } from "./cart-fixture.mjs";

test("corporate estimates, annual rounding, import and report boundaries", () => {
  for (const [n, rate] of [
    [1, 299],
    [24, 299],
    [25, 219],
    [99, 219],
    [100, 219],
    [101, 219],
    [249, 219],
    [250, 169],
    [999, 169],
    [1000, 119],
    [1250, 119],
    [5000, 119],
  ]) {
    assert.equal(estimate(n).total, n * rate);
    assert.equal(estimate(n, true).total, n * Math.round(rate * 0.9));
  }
  for (const n of [0, 1.1, 5001, NaN]) assert.throws(() => estimate(n));
  const csv =
    "name,email\n" +
    Array.from(
      { length: 5000 },
      (_, i) => "Alex,alex" + i + "@example.test",
    ).join("\n");
  assert.equal(parseCampaign(csv).people.length, 5000);
  assert.throws(() => parseCampaign(csv + "\nTest,test@example.test"));
  assert.equal(
    parseCampaign("Name,Email\nTest,user@example.test\nSam,USER@example.test")
      .duplicates,
    1,
  );
  assert.equal(csvCell("=SUM(1,2)"), '"\'=SUM(1,2)"');
});

test("corporate quote request is private, repeat-safe and requires MFA for administration", async (t) => {
  const auth = authFixture({ mfa: true });
  const f = await setup(t, {
    authOptions: auth.options,
    ownerSubject: auth.initial.id,
  });
  const path = "/api/admin/corporate";
  await f.host.call("/api/direct/session");
  const data = {
    company: "Clover",
    email: "demo@example.test",
    quantity: 1250,
    annual: true,
    date: "2027-01-02",
    requestKey: crypto.randomUUID(),
    services: ["Annual credits"],
    consent: true,
  };
  const send = (x) => f.host.call(base + "/inquiry", "POST", { ...data, ...x });
  assert.equal((await send({ consent: false })).status, 422);
  const r = await send({});
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal((await send({})).data.id, r.data.id);
  assert.equal((await send({ quantity: 2000 })).status, 409);
  assert.ok(
    !f.repo
      .one("SELECT details_ciphertext FROM corporate_requests")
      .details_ciphertext.includes(data.email),
  );
  assert.equal((await f.operator.call(path)).status, 401);
  await f.operator.call("/api/auth/login", "POST", {
    email: auth.initial.email,
    password: auth.initial.password,
  });
  assert.equal((await f.operator.call(path)).status, 403);
  const mfa = "/api/admin/mfa";
  const { factorId } = (
    await f.operator.call(mfa, "POST", { action: "enroll" })
  ).data;
  await f.operator.call(mfa, "POST", {
    action: "verify",
    factorId,
    code: "123456",
  });
  assert.equal(
    (await f.operator.call(path)).data.requests[0].email,
    data.email,
  );
  assert.equal(
    (await f.operator.call(path, "PATCH", { id: r.data.id, state: "closed" }))
      .data.requests.length,
    0,
  );
  assert.equal(
    (await f.operator.call(path, "POST", { active: true })).data.active,
    true,
  );
  assert.equal((await f.host.call(base + "/corporate")).data.team, true);
  assert.equal(
    (await f.operator.call(path, "POST", { active: false })).data.active,
    false,
  );
});

test("corporate checkout, private scheduling and voluntary receipts", (t) =>
  corporateJourney(t, setup));

import { makeCart } from "./cart-payment-fixture.mjs";
import { directPayload } from "./direct-payment-fixture.mjs";
import { manageCorporate } from "../corporate.mjs";

test("self-service company orders freeze the volume tier and invite only verified addresses", async (t) => {
  const f = await makeCart(t, setup, 1);
  const { host, repo, stripe, other } = f;
  manageCorporate(repo, repo.one("SELECT id FROM hosts LIMIT 1").id, "POST", {
    active: true,
  });
  const call = (path, body) => host.call(base + path, "POST", body);
  await host.call(base + "/lines/" + f.cart.lines[0].id, "DELETE");
  const create = (quantity) =>
    call("/campaign", {
      requestKey: crypto.randomUUID(),
      design: directPayload().design,
      campaign: { company: "Acorn", quantity },
      workEmail: "alex@example.test",
    });
  assert.equal((await create(5001)).status, 409);
  for (const [n, cents] of [
    [1000, 119],
    [2500, 119],
    [5000, 119],
    [249, 219],
    [999, 169],
    [250, 169],
  ]) {
    const created = await create(n);
    assert.equal(created.status, 200, JSON.stringify(created.data));
    const price = await call("/quote", { purchaseQuantity: n });
    assert.equal(price.data.totalMinor, n * cents);
    if (n !== 250)
      await host.call(base + "/lines/" + created.data.id, "DELETE");
  }
  const current = async () => (await host.call(base)).data;
  const before = await current();
  assert.equal(
    (await call("/signup-link", { orderId: "unknown" })).status,
    409,
  );
  const order = await f.checkout({
    purchaseQuantity: 250,
    revision: before.revision,
    expectedTotalMinor: 42250,
  });
  assert.equal(
    (await stripe.webhook(f.base, "checkout.session.completed", stripe.pay()))
      .status,
    200,
  );
  assert.equal((await current()).prepaid.amount, 42250);
  assert.equal(
    repo.one(
      "SELECT count(*) n FROM direct_email_outbox WHERE kind='company_purchase'",
    ).n,
    1,
  );
  assert.equal(
    repo.one(
      "SELECT count(*) n FROM direct_email_outbox WHERE kind='recipient'",
    ).n,
    0,
  );
  const invite = async () =>
    (await call("/signup-link", { orderId: order.id })).data.token;
  const token = await invite();
  assert.equal(token.length, 43);
  await other.call("/api/direct/session");
  const join = (key) =>
    other.call(base + "/join", "POST", {
      token: key,
      name: "Maya",
      consent: true,
    });
  assert.equal((await join(token)).status, 403);
  const challenge = await other.call("/api/direct/email/verification", "POST", {
    email: "maya@example.test",
    emailConsent: true,
  });
  const code = (await other.call("/api/direct/email/outbox")).data.messages
    .find((m) => m.kind === "verification")
    .body.match(/code: (\d{6})/)[1];
  await other.call("/api/direct/email/verification/confirm", "POST", {
    challengeId: challenge.data.challengeId,
    code,
  });
  const key = await invite();
  assert.equal((await join(token)).status, 409);
  assert.deepEqual((await join(key)).data, { joined: true });
  assert.deepEqual((await join(key)).data, { joined: true });
  assert.equal((await current()).quantity, 1);
  assert.equal((await other.call(base)).data.quantity, 0);
  const list = Array.from({ length: 249 }, (_, i) => ({
    name: "Colleague " + i,
    email: "colleague" + i + "@example.test",
  }));
  const add = await call("/lines/" + before.lines[0].id + "/recipients", {
    requestKey: crypto.randomUUID(),
    recipients: list,
  });
  assert.equal(add.data.added, 249, JSON.stringify(add.data).slice(0, 180));
  const ready = await current();
  assert.equal(ready.quantity, 250);
  const sent = await call("/send-purchased", {
    orderId: order.id,
    revision: ready.revision,
    terms: true,
    confirmed: true,
    consentVersion: 1,
    scheduledAt: new Date(Date.parse(repo.now()) + 3600000).toISOString(),
  });
  assert.equal(sent.status, 200, JSON.stringify(sent.data).slice(0, 150));
  assert.equal((await join(key)).status, 409);
  assert.equal(
    repo.one(
      "SELECT sum(paid_minor) n FROM billing_cart_order_items WHERE order_id=?",
      order.id,
    ).n,
    42250,
  );
  assert.equal(
    repo.one(
      "SELECT count(*) n FROM direct_email_outbox WHERE kind='recipient' AND state='pending'",
    ).n,
    250,
  );
  assert.deepEqual(repo.all("PRAGMA foreign_key_check"), []);
});
