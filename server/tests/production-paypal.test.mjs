import test from "node:test";
import assert from "node:assert/strict";
import { billingOptions } from "../billing-options.mjs";
import { PayPalProvider, paypalCheckoutUrl } from "../paypal-provider.mjs";
import { paypalFixture } from "./paypal-fixture.mjs";
import { setup, invitation, card } from "./helpers.mjs";

test("PayPal live routing requires PROD, HTTPS, complete private configuration and an explicit new-purchase switch", () => {
  const provider = paypalFixture({ liveMode: true });
  const env = {
    BILLING_ENABLED: "true", PAYPAL_ENVIRONMENT: "live",
    PAYPAL_CLIENT_ID: provider.options.clientId,
    PAYPAL_CLIENT_SECRET: provider.options.clientSecret,
    PAYPAL_WEBHOOK_ID: provider.options.webhookId,
    PAYPAL_MERCHANT_ID: provider.options.merchantId,
    BILLING_RETURN_ORIGIN: provider.options.returnOrigin,
  };
  for (const DCB_ENV of [undefined, "dev", "test"]) {
    const options = billingOptions({ ...env, DCB_ENV, DCB_LIVE_PAYMENTS_ENABLED: "true" });
    assert.equal(new PayPalProvider(options.paypal).configured, false);
    assert.equal(options.paypal.liveMode, false);
  }
  const paused = billingOptions({ ...env, DCB_ENV: "prod" });
  assert.equal(paused.enabled, false);
  assert.equal(new PayPalProvider(paused.paypal).configured, true, "existing signed settlements can still be verified during a pause");
  const ready = billingOptions({ ...env, DCB_ENV: "prod", DCB_LIVE_PAYMENTS_ENABLED: "true" });
  assert.equal(ready.enabled, true);
  assert.equal(new PayPalProvider(ready.paypal).configured, true);
  assert.equal(new PayPalProvider({ ...ready.paypal, returnOrigin: "http://localhost:5173" }).configured, false);
  assert.equal(new PayPalProvider(billingOptions({ ...env, DCB_ENV: "prod", PAYPAL_ENVIRONMENT: "sandbox" }).paypal).configured, false);
  assert.equal(paypalCheckoutUrl("https://www.paypal.com/checkoutnow?token=PRODUCTIONORDER123", true), "https://www.paypal.com/checkoutnow?token=PRODUCTIONORDER123");
  assert.throws(() => paypalCheckoutUrl("https://www.sandbox.paypal.com/checkoutnow?token=PRODUCTIONORDER123", true));
  assert.throws(() => paypalCheckoutUrl("https://www.paypal.com/checkoutnow?token=PRODUCTIONORDER123"));
});

test("mocked live PayPal purchase uses live origins, explicit capture and exact seller matching; full refund survives late completion", async (t) => {
  const paypal = paypalFixture({ liveMode: true });
  const f = await setup(t, { billingOptions: { enabled: true, paypal: paypal.options } });
  const inv = await invitation(f);
  const sent = await f.guest.call(inv.path + "/cards", "POST", card("live-paypal-card-reference"));
  const prefix = inv.path + "/billing";
  const quote = await f.guest.call(prefix + "/quotes", "POST", { product: "premium-card", cardId: sent.data.entry.id, requestKey: "live-paypal-order-reference" });
  assert.equal(quote.status, 201);
  const id = quote.data.order.id;
  const opened = await f.guest.call(prefix + "/orders/" + id + "/checkout", "POST", { provider: "paypal" });
  assert.equal(opened.status, 200, JSON.stringify(opened.data));
  assert.match(opened.data.url, /^https:\/\/www\.paypal\.com\/checkoutnow\?token=/);
  assert.equal(opened.data.order.testMode, false);
  const session = [...paypal.sessions.values()][0];
  session.status = "APPROVED";
  const approved = await f.guest.call(prefix + "/orders/" + id);
  assert.equal(approved.data.order.entitled, false);
  assert.equal(approved.data.order.canCapture, true);
  assert.equal(paypal.captures.size, 0);
  session.purchase_units[0].payee.merchant_id = "WRONGMERCHANT123";
  assert.equal((await f.guest.call(prefix + "/orders/" + id + "/capture", "POST", {})).status, 409);
  session.purchase_units[0].payee.merchant_id = paypal.options.merchantId;
  assert.equal((await f.guest.call(prefix + "/orders/" + id + "/capture", "POST", {})).status, 200);
  assert.equal(paypal.captures.size, 1);
  const capture = paypal.captureResource(session.id);
  assert.equal((await paypal.webhook(f.base, "PAYMENT.CAPTURE.COMPLETED", capture)).status, 200);
  const refund = { id: "LIVEREFUND12345", status: "COMPLETED", amount: { value: "4.99", currency_code: "USD" }, links: [{ rel: "up", href: "https://api.paypal.com/v2/payments/captures/" + capture.id }] };
  paypal.refunds.set(refund.id, refund);
  assert.equal((await paypal.webhook(f.base, "PAYMENT.CAPTURE.REFUNDED", refund)).status, 200);
  assert.equal((await paypal.webhook(f.base, "PAYMENT.CAPTURE.COMPLETED", capture)).status, 200);
  const result = (await f.guest.call(prefix + "/orders/" + id)).data.order;
  assert.equal(result.status, "refunded");
  assert.equal(result.entitled, false);
  assert.equal(result.testMode, false);
  for (const call of paypal.calls) assert.equal(new URL(call.url).origin, "https://api-m.paypal.com");
  assert.equal(f.repo.one("SELECT count(*) n FROM gift_intents").n, 0);
});
