import test from "node:test";
import assert from "node:assert/strict";
import { setup } from "./helpers.mjs";
import { base } from "./cart-fixture.mjs";
import { createPromotion, listPromotions } from "../promotions.mjs";
import { makeCart, paymentChecks } from "./cart-payment-fixture.mjs";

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
