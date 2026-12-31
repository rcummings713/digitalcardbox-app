import test from "node:test";
import assert from "node:assert/strict";
import { setup } from "./helpers.mjs";
import { base } from "./cart-fixture.mjs";
import { createPromotion, listPromotions } from "../promotions.mjs";
import {
  unusedChecks,
  makeCart,
  paymentChecks,
} from "./cart-payment-fixture.mjs";

for (const provider of ["stripe", "paypal"]) {
  test("cart payment, replay, partial and full refunds via " + provider, (t) =>
    paymentChecks(t, setup, provider),
  );
  test(
    "cart cancellation closes " + provider + " before editing",
    async (t) => {
      const f = await makeCart(t, setup, 2);
      const first = await f.checkout({ provider });
      const cancel = await f.host.call(base + "/checkout/cancel", "POST", {});
      assert.equal(
        cancel.data.status,
        "open",
        JSON.stringify(cancel.data).slice(0, 130),
      );
      if (provider === "stripe") assert.throws(() => f.stripe.pay(), /expired/);
      else {
        [...f.paypal.sessions.values()][0].status = "APPROVED";
        assert.equal(
          (
            await f.host.call(
              base + "-orders/" + first.id + "/capture",
              "POST",
              {},
            )
          ).status,
          409,
        );
      }
      const edit = await f.host.call(
        base + "/recipients/" + f.cart.lines[0].recipients[0].id,
        "DELETE",
      );
      const next = await f.checkout({
        provider,
        revision: edit.data.revision,
        expectedTotalMinor: 299,
      });
      assert.equal(next.amountMinor, 299);
      assert.notEqual(next.id, first.id);
    },
  );
}
test("cart 60 texts plus 40 emails, capacity warnings, separate consent, one receipt", async (t) => {
  const f = await makeCart(t, setup, 100, 60);
  const q = await f.host.call(base + "/quote", "POST", {});
  assert.ok(q.data.capacity.smsToday < 60);
  assert.equal(q.data.warnings[0].code, "delayed");
  for (const key of ["confirmed", "terms", "smsConsent"]) {
    assert.equal(
      (
        await f.host.call(base + "/checkout", "POST", {
          ...f.input,
          [key]: false,
        })
      ).status,
      422,
    );
  }
  assert.equal(f.stripe.sessions.size, 0);
  await f.checkout();
  const paid = f.stripe.pay();
  for (let i = 0; i < 2; i++)
    assert.equal(
      (await f.stripe.webhook(f.base, "checkout.session.completed", paid))
        .status,
      200,
    );
  assert.equal(
    f.repo.one(
      "SELECT count(*) n FROM direct_sms_outbox WHERE kind='recipient'",
    ).n,
    60,
  );
  assert.equal(
    f.repo.one(
      "SELECT count(*) n FROM direct_email_outbox WHERE kind='recipient'",
    ).n,
    40,
  );
  assert.equal(
    f.repo.one(
      "SELECT count(*) n FROM direct_email_outbox WHERE kind='receipt'",
    ).n,
    1,
  );
});
test("cart promotion is per person and opt-outs override authorization", async (t) => {
  const f = await makeCart(t, setup, 12);
  const owner = f.repo.one("SELECT id FROM hosts LIMIT 1");
  createPromotion(f.repo, owner.id, {
    name: "Card sale",
    code: "SAVE",
    kind: "percent",
    value: 10,
    product: "premium-card",
    audience: "public",
    startsAt: "2026-01-01",
    endsAt: "2030-01-01",
    maxUses: 12,
  });
  const changed = await f.host.call(base + "/checkout", "POST", {
    ...f.input,
    promotionCode: "SAVE",
  });
  assert.equal(changed.data.error.code, "price_changed");
  assert.equal(changed.data.quote.totalMinor, 3228);
  const o = await f.checkout({
    promotionCode: "SAVE",
    expectedTotalMinor: 3228,
  });
  assert.equal(listPromotions(f.repo)[0].reserved, 12);
  f.repo.run(
    "INSERT INTO direct_email_suppressions SELECT recipient_email_hash,? FROM direct_cards LIMIT 1",
    f.repo.now(),
  );
  const v = f.stripe.pay();
  assert.equal(
    (await f.stripe.webhook(f.base, "checkout.session.completed", v)).status,
    200,
  );
  assert.equal(
    f.repo.one(
      "SELECT count(*) n FROM billing_cart_order_items WHERE state='not_sent' AND refund_due=1",
    ).n,
    1,
  );
  assert.equal(
    f.repo.one(
      "SELECT count(*) n FROM direct_email_outbox WHERE kind='recipient'",
    ).n,
    11,
  );
  assert.equal(listPromotions(f.repo)[0].completed, 12);
  f.stripe.disputes.set("dp_cart_test", {
    id: "dp_cart_test",
    payment_intent: v.payment_intent,
    currency: "usd",
    livemode: false,
    amount: o.amountMinor,
  });
  assert.equal(
    (
      await f.stripe.webhook(f.base, "charge.dispute.created", {
        id: "dp_cart_test",
      })
    ).status,
    200,
  );
  assert.equal(
    (await f.host.call(base + "-orders/" + o.id)).data.order.entitled,
    false,
  );
});

test("purchase first: payment never sends, allocation and consent release exactly once", async (t) => {
  const f = await makeCart(t, setup, 1);
  const { host, other, stripe, repo, cart, input } = f;
  const post = (path, data) => host.call(base + path, "POST", data);
  const line = cart.lines[0];
  await host.call(base + "/recipients/" + line.recipients[0].id, "DELETE");
  const current = async () => (await host.call(base)).data;
  const buy = {
    ...input,
    confirmed: false,
    revision: (await current()).revision,
    purchaseQuantity: 2,
    expectedTotalMinor: 598,
  };
  for (const purchaseQuantity of [0, 101, -1, 1.5, "2"])
    assert.equal((await post("/quote", { purchaseQuantity })).status, 422);
  assert.equal(
    (await post("/checkout", { ...buy, expectedTotalMinor: 0 })).status,
    409,
  );
  const r = await post("/checkout", buy);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const orderId = r.data.order.id;
  const value = stripe.pay();
  const webhook = () =>
    stripe.webhook(f.base, "checkout.session.completed", value, {
      id: "evt_purchasefirst",
    });
  assert.equal((await webhook()).status, 200);
  assert.equal((await webhook()).data.repeated, true);
  const count = () =>
    repo.one(
      "SELECT count(*) n FROM direct_email_outbox WHERE kind='recipient'",
    ).n;
  assert.equal(count(), 0);
  assert.equal((await current()).prepaid.quantity, 2);
  assert.equal(
    (await host.call(base + "-orders/" + orderId)).data.order.awaitingDesign,
    true,
  );
  assert.equal(
    (await post("/checkout", { ...buy, revision: (await current()).revision }))
      .status,
    409,
  );
  const send = {
    revision: (await current()).revision,
    orderId,
    confirmed: true,
    terms: true,
    consentVersion: 1,
  };
  await other.call("/api/direct/session");
  assert.equal(
    (await other.call(base + "/send-purchased", "POST", send)).status,
    404,
  );
  assert.equal((await post("/send-purchased", send)).status, 422);
  const people = await post("/lines/" + line.id + "/recipients", {
    requestKey: crypto.randomUUID(),
    recipients: [
      { email: "one@example.test", name: "First" },
      { email: "two@example.test", name: "Second" },
    ],
  });
  assert.equal(people.data.added, 2);
  assert.equal((await post("/send-purchased", send)).status, 409);
  send.revision = (await current()).revision;
  assert.equal(
    (await post("/send-purchased", { ...send, confirmed: false })).status,
    422,
  );
  assert.equal(count(), 0);
  const sent = await post("/send-purchased", send);
  assert.equal(sent.status, 200, JSON.stringify(sent.data));
  assert.equal(count(), 2);
  assert.equal((await post("/send-purchased", send)).status, 409);
  assert.equal(count(), 2);
  assert.equal((await current()).id, null);
  assert.equal(stripe.sessions.size, 1);
});

test("complimentary prepaid quantity requires confirmation before assignment", async (t) => {
  const f = await makeCart(t, setup, 1);
  const { host, cart, repo, stripe } = f;
  await host.call(
    base + "/recipients/" + cart.lines[0].recipients[0].id,
    "DELETE",
  );
  const current = async () => (await host.call(base)).data;
  createPromotion(repo, repo.one("SELECT id FROM hosts LIMIT 1").id, {
    code: "CARDTEST",
    name: "Card test",
    kind: "price",
    value: 0,
    product: "premium-card",
    audience: "public",
    maxUses: 2,
    startsAt: "2026-01-01",
    endsAt: "2030-01-01",
  });
  const order = await f.checkout({
    revision: (await current()).revision,
    purchaseQuantity: 2,
    expectedTotalMinor: 0,
    promotionCode: "CARDTEST",
  });
  assert.equal(order.amountMinor, 0);
  assert.equal((await current()).prepaid, null);
  assert.equal(
    (await stripe.webhook(f.base, "checkout.session.completed", stripe.pay()))
      .status,
    200,
  );
  assert.equal((await current()).prepaid.quantity, 2);
  assert.equal(listPromotions(repo)[0].completed, 2);
  assert.equal(
    repo.one("SELECT count(*) n FROM billing_cart_order_items").n,
    0,
  );
});
for (const provider of ["stripe", "paypal"])
  test("prepaid cart recovery and unused refund via " + provider, (t) =>
    unusedChecks(t, setup, provider),
  );

test("an interrupted unused refund blocks send and recovery and retries with the same provider key", async (t) => {
  const keys = [];
  const f = await makeCart(
    t,
    (t, options) => {
      const original = options.billingOptions.fetcher;
      options.billingOptions.fetcher = async (url, init) => {
        if (url.endsWith("/refunds")) {
          keys.push(init.headers["Idempotency-Key"]);
          if (keys.length === 1) throw new Error("offline");
        }
        return original(url, init);
      };
      return setup(t, options);
    },
    1,
  );
  const { cart, host, operator, stripe } = f;
  const line = cart.lines[0];
  await host.call(base + "/recipients/" + line.recipients[0].id, "DELETE");
  const current = async () => (await host.call(base)).data;
  const order = await f.checkout({
    purchaseQuantity: 1,
    revision: (await current()).revision,
  });
  await stripe.webhook(f.base, "checkout.session.completed", stripe.pay());
  await host.call(base + "/lines/" + line.id + "/recipients", "POST", {
    requestKey: crypto.randomUUID(),
    recipients: [{ name: "Sam", email: "sam@example.test" }],
  });
  const send = {
    orderId: order.id,
    revision: (await current()).revision,
    confirmed: true,
    terms: true,
    consentVersion: 1,
  };
  await operator.login("operator@digitalcardbox.test");
  const refund = () =>
    operator.call(
      "/api/admin/direct-cards/cart-orders/" + order.id + "/refund",
      "POST",
      { unused: true },
    );
  assert.equal((await refund()).status, 503);
  assert.equal((await current()).prepaid.refunding, 1);
  assert.equal(
    (await host.call(base + "/send-purchased", "POST", send)).status,
    409,
  );
  assert.deepEqual(
    (await host.call(base + "/recover", "POST", {})).data.orders,
    [],
  );
  assert.equal((await refund()).data.order.status, "refunded");
  assert.equal(keys.length, 2);
  assert.ok(keys[0]);
  assert.equal(keys[0], keys[1]);
  assert.equal((await current()).id, null);
});
