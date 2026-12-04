import test from "node:test";
import assert from "node:assert/strict";
import { setup, invitation, card } from "./helpers.mjs";
import { stripeFixture } from "./billing-fixture.mjs";
import { billingOptions } from "../billing-options.mjs";
import { StripeProvider, checkoutUrl } from "../stripe-provider.mjs";

test("only an explicit PROD mode enables live Stripe credentials; DEV/TEST stay sandbox-only", () => {
  for (const DCB_ENV of ["dev", "test", undefined]) {
    const options = billingOptions({
      DCB_ENV,
      STRIPE_MODE: "live",
      BILLING_ENABLED: "true",
      STRIPE_SECRET_KEY: "sk_live_fixture_only",
      STRIPE_WEBHOOK_SECRET: "whsec_fixture_only",
      BILLING_RETURN_ORIGIN: "https://checkout-owner.example",
    });
    assert.equal(options.liveMode, false);
    assert.equal(new StripeProvider(options).configured, false);
  }
  assert.equal(
    billingOptions({ DCB_ENV: "prod", BILLING_ENABLED: "true" }).enabled,
    false,
  );
  const options = billingOptions({
    DCB_ENV: "prod",
    STRIPE_MODE: "live",
    BILLING_ENABLED: "true",
    STRIPE_SECRET_KEY: "sk_live_fixture_only",
    STRIPE_WEBHOOK_SECRET: "whsec_fixture_only",
    BILLING_RETURN_ORIGIN: "https://checkout-owner.example",
  });
  assert.equal(new StripeProvider(options).configured, true);
  assert.equal(
    new StripeProvider({ ...options, secretKey: "sk_test_fixture_only" })
      .configured,
    false,
  );
  assert.equal(
    checkoutUrl(
      "https://checkout.stripe.com/g/pay/cs_live_fixture_12345",
      true,
    ),
    "https://checkout.stripe.com/g/pay/cs_live_fixture_12345",
  );
  assert.throws(() =>
    checkoutUrl(
      "https://checkout.stripe.com/g/pay/cs_test_fixture_12345",
      true,
    ),
  );
  assert.throws(() =>
    checkoutUrl("https://checkout.stripe.com/g/pay/cs_live_fixture_12345"),
  );
});

test("live-mode fixture checkout, signed settlement and refund preserve strict order matching and never accept sandbox events", async (t) => {
  const stripe = stripeFixture({ liveMode: true });
  const f = await setup(t, {
    billingOptions: { ...stripe.options, fetcher: stripe.fetcher },
  });
  const inv = await invitation(f);
  const sent = await f.guest.call(inv.path + "/cards", "POST", card());
  const prefix = inv.path + "/billing";
  const quoted = await f.guest.call(prefix + "/quotes", "POST", {
    product: "premium-card",
    cardId: sent.data.entry.id,
    requestKey: "live-fixture-purchase",
  });
  assert.equal(quoted.status, 201);
  assert.equal(quoted.data.order.testMode, false);
  const id = quoted.data.order.id;
  const created = await f.guest.call(
    prefix + "/orders/" + id + "/checkout",
    "POST",
    {},
  );
  assert.equal(created.status, 200, JSON.stringify(created.data));
  assert(created.data.url.includes("/cs_live_"));
  const paid = stripe.pay();
  assert.equal(
    (
      await stripe.webhook(f.base, "checkout.session.completed", paid, {
        live: false,
      })
    ).status,
    400,
  );
  assert.equal(
    (await stripe.webhook(f.base, "checkout.session.completed", paid)).status,
    200,
  );
  const order = await f.guest.call(prefix + "/orders/" + id);
  assert.equal(order.data.order.status, "paid");
  assert.equal(order.data.order.entitled, true);
  const refund = {
    id: "re_live_fixture_12345",
    livemode: true,
    payment_intent: paid.payment_intent,
    amount: 499,
    currency: "usd",
    status: "succeeded",
  };
  stripe.refunds.set(refund.id, refund);
  assert.equal(
    (await stripe.webhook(f.base, "refund.updated", refund)).status,
    200,
  );
  const refunded = await f.guest.call(prefix + "/orders/" + id);
  assert.equal(refunded.data.order.entitled, false);
  assert.equal(refunded.data.order.status, "refunded");
});
