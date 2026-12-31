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
