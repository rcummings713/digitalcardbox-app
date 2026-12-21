import test from "node:test";
import assert from "node:assert/strict";
import { setup, invitation, card, Agent } from "./helpers.mjs";
import { paypalFixture } from "./paypal-fixture.mjs";
import { stripeFixture } from "./billing-fixture.mjs";

async function ready(t, { both = false, paypalOptions = {} } = {}) {
  const paypal = paypalFixture(), stripe = stripeFixture();
  const f = await setup(t, { billingOptions: {
    ...(both ? { ...stripe.options, fetcher: stripe.fetcher } : {}),
    enabled: true, allowEarlyBooks: true, paypal: { ...paypal.options, ...paypalOptions },
  } });
  const inv = await invitation(f);
  const sent = await f.guest.call(inv.path + "/cards", "POST", card());
  assert.equal(sent.status, 201);
  return { ...f, ...inv, paypal, stripe, cardId: sent.data.entry.id, billingPath: inv.path + "/billing" };
}
async function quote(f) {
  const result = await f.guest.call(f.billingPath + "/quotes", "POST", { product: "premium-card", cardId: f.cardId, requestKey: "paypal-purchase-0001" });
  assert.equal(result.status, 201, JSON.stringify(result.data));
  return result.data.order;
}
async function checkout(f, order, provider = "paypal") {
  const result = await f.guest.call(f.billingPath + "/orders/" + order.id + "/checkout", "POST", { provider });
  assert.equal(result.status, 200, JSON.stringify(result.data));
  return result;
}
async function status(f, order) {
  const result = await f.guest.call(f.billingPath + "/orders/" + order.id);
  assert.equal(result.status, 200, JSON.stringify(result.data));
  return result.data.order;
}
async function capture(f, order, input = {}, overrides) {
  return f.guest.call(f.billingPath + "/orders/" + order.id + "/capture", "POST", input, overrides);
}
async function paid(t, options) {
  const f = await ready(t, options), order = await quote(f);
  await checkout(f, order);
  const value = f.paypal.pay();
  assert.equal((await f.paypal.webhook(f.base, "PAYMENT.CAPTURE.COMPLETED", f.paypal.captureResource(value.id))).status, 200);
  assert.equal((await status(f, order)).entitled, true);
  return { ...f, order, value };
}

test("PayPal-only setup quotes fixed products without Stripe keys/prices and exposes safe method readiness", async (t) => {
  const f = await ready(t);
  const config = (await f.guest.call("/api/config")).data.billing;
  assert.equal(config.configured, true);
  assert.equal(config.premiumCards, true);
  assert.equal(config.eventBooks, true);
  assert.deepEqual(config.checkoutProviders, { stripe: false, paypal: true });
  assert.doesNotMatch(JSON.stringify(config), /sandbox_fixture_client|1JE42910BW873542C|7YDX3PZ7F9EXQ/);
  const order = await quote(f);
  assert.equal(order.amountMinor, 499);
  assert.equal(order.currency, "usd");
  const a = await checkout(f, order), b = await checkout(f, order);
  assert.equal(a.data.url, b.data.url);
  assert.equal(f.paypal.sessions.size, 1);
  const body = f.paypal.calls.find((call) => call.path === "/v2/checkout/orders").json;
  assert.equal(body.purchase_units[0].custom_id, order.id);
  assert.equal(body.purchase_units[0].invoice_id, f.billing.records.attempt(order.id).id);
  assert.deepEqual(body.purchase_units[0].amount, { currency_code: "USD", value: "4.99" });
  assert.equal(body.purchase_units[0].payee.merchant_id, f.paypal.options.merchantId);
  assert.doesNotMatch(JSON.stringify(body), new RegExp(card().note.replaceAll(".", "\\.")));
  assert.ok(!JSON.stringify(body).includes(f.event.token));
  assert.equal(f.stripe.calls.length, 0);
  assert.equal((await f.guest.call(f.billingPath + "/orders/" + order.id + "/checkout", "POST", { provider: "stripe" })).status, 503);
});

test("missing or live PayPal configuration keeps purchases unavailable", async (t) => {
  for (const paypalOptions of [{ clientSecret: "" }, { merchantId: "" }, { environment: "live" }]) {
    const f = await ready(t, { paypalOptions });
    assert.equal((await f.guest.call(f.billingPath + "/quotes", "POST", { product: "premium-card", cardId: f.cardId, requestKey: "unconfigured-paypal" })).status, 503);
    assert.equal(f.paypal.calls.length, 0);
  }
});

test("approved provider GET does not capture or grant; explicit authorized POST settles once", async (t) => {
  const f = await ready(t), order = await quote(f);
  await checkout(f, order);
  const value = [...f.paypal.sessions.values()][0];
  value.status = "APPROVED";
  const pending = await status(f, order);
  assert.equal(pending.status, "pending");
  assert.equal(pending.entitled, false);
  assert.equal(pending.canCapture, true);
  assert.equal(f.paypal.captures.size, 0);
  const path = f.billingPath + "/orders/" + order.id + "/capture";
  assert.equal((await f.host.call("/api/billing/orders/" + order.id + "/capture", "POST", {})).status, 404);
  const stranger = new Agent(f.base);
  await stranger.call(f.path);
  assert.equal((await stranger.call(path, "POST", {})).status, 404);
  assert.equal((await capture(f, order, {}, { "x-csrf-token": "forged" })).status, 403);
  assert.equal((await capture(f, order, {}, { origin: "https://evil.invalid" })).status, 403);
  assert.equal((await capture(f, order, { token: value.id, paid: true, amount: 1 })).status, 422);
  assert.equal((await f.guest.call(path)).status, 404);
  assert.equal(f.paypal.captures.size, 0);
  assert.equal((await capture(f, order)).status, 200);
  assert.equal((await status(f, order)).entitled, true);
  assert.equal((await capture(f, order)).status, 200);
  assert.equal(f.paypal.captures.size, 1);
});

test("a closed invitation prevents a new capture after provider approval", async (t) => {
  const f = await ready(t), order = await quote(f);
  await checkout(f, order);
  [...f.paypal.sessions.values()][0].status = "APPROVED";
  f.repo.run("UPDATE events SET date='2025-01-01' WHERE id=?", f.event.id);
  const result = await capture(f, order);
  assert.ok([404, 409, 410].includes(result.status), JSON.stringify(result.data));
  assert.equal(f.paypal.captures.size, 0);
  assert.equal(f.billing.records.entitlement("premium-card", f.cardId), undefined);
});

test("uncertain PayPal creation retries one attempt and one provider order", async (t) => {
  const f = await ready(t), order = await quote(f);
  const actual = f.billing.paypal.fetcher;
  let lose = true;
  f.billing.paypal.fetcher = async (url, init) => {
    const response = await actual(url, init);
    if (url.endsWith("/v2/checkout/orders") && lose) { lose = false; throw new Error("response lost after creation"); }
    return response;
  };
  assert.equal((await f.guest.call(f.billingPath + "/orders/" + order.id + "/checkout", "POST", { provider: "paypal" })).status, 503);
  await checkout(f, order);
  assert.equal(f.paypal.sessions.size, 1);
  assert.equal(f.repo.one("SELECT count(*) AS n FROM billing_payment_attempts").n, 1);
  const calls = f.paypal.calls.filter((call) => call.path === "/v2/checkout/orders");
  assert.equal(calls[0].headers["PayPal-Request-Id"], calls[1].headers["PayPal-Request-Id"]);
});

test("forged/live PayPal notifications fail; signed delivery and duplicate replay grant exactly once", async (t) => {
  const f = await ready(t), order = await quote(f);
  await checkout(f, order);
  const value = f.paypal.pay(), resource = f.paypal.captureResource(value.id);
  assert.equal((await f.paypal.webhook(f.base, "PAYMENT.CAPTURE.COMPLETED", resource, { forged: true })).status, 400);
  assert.equal((await f.paypal.webhook(f.base, "PAYMENT.CAPTURE.COMPLETED", resource, { live: true })).status, 400);
  assert.equal(f.billing.records.entitlement("premium-card", f.cardId), undefined);
  const id = "WH-SIGNED-REPLAY-0001";
  assert.equal((await f.paypal.webhook(f.base, "PAYMENT.CAPTURE.COMPLETED", resource, { id })).status, 200);
  const repeated = await f.paypal.webhook(f.base, "PAYMENT.CAPTURE.COMPLETED", resource, { id });
  assert.equal(repeated.status, 200);
  assert.equal(repeated.data.repeated, true);
  assert.equal(f.repo.one("SELECT count(*) AS n FROM billing_entitlements WHERE active=1").n, 1);
  assert.equal(f.repo.one("SELECT count(*) AS n FROM billing_provider_events WHERE provider='paypal'").n, 1);
  assert.equal((await status(f, order)).entitled, true);
});

test("authoritative PayPal session mismatches fail without granting access", async (t) => {
  for (const mutate of [
    (unit) => { unit.custom_id = "wrong-order"; },
    (unit) => { unit.invoice_id = "wrong-attempt"; },
    (unit) => { unit.payee.merchant_id = "WRONGMERCHANT"; },
    (unit) => { unit.amount.value = "0.01"; },
    (unit) => { unit.amount.currency_code = "EUR"; },
  ]) {
    const f = await ready(t), order = await quote(f);
    await checkout(f, order);
    const value = f.paypal.pay();
    mutate(value.purchase_units[0]);
    assert.equal((await f.guest.call(f.billingPath + "/orders/" + order.id)).status, 409);
    assert.equal(f.billing.records.entitlement("premium-card", f.cardId), undefined);
  }
});

test("partial refunds retain access; full refunds revoke and late completion cannot restore it", async (t) => {
  const f = await paid(t), captureId = f.value.purchase_units[0].payments.captures[0].id;
  for (const [id, amount, expected, entitled] of [["REFUND00000000001", "1.00", "partially_refunded", true], ["REFUND00000000002", "3.99", "refunded", false]]) {
    const resource = {
      id, status: "COMPLETED", amount: { value: amount, currency_code: "USD" },
      supplementary_data: { related_ids: { order_id: f.value.id, capture_id: captureId } },
      links: [{ rel: "up", href: "https://api.sandbox.paypal.com/v2/payments/captures/" + captureId }],
    };
    f.paypal.refunds.set(id, resource);
    const result = await f.paypal.webhook(f.base, "PAYMENT.CAPTURE.REFUNDED", resource);
    assert.equal(result.status, 200, JSON.stringify(result.data));
    const state = await status(f, f.order);
    assert.equal(state.status, expected);
    assert.equal(state.entitled, entitled);
  }
  assert.equal((await f.paypal.webhook(f.base, "PAYMENT.CAPTURE.COMPLETED", f.paypal.captureResource(f.value.id))).status, 200);
  const state = await status(f, f.order);
  assert.equal(state.refundedMinor, 499);
  assert.equal(state.status, "refunded");
  assert.equal(state.entitled, false);
});

test("provider-fetched dispute revokes paid access and late completion stays disputed", async (t) => {
  const f = await paid(t), captureId = f.value.purchase_units[0].payments.captures[0].id;
  const dispute = { dispute_id: "PP-R-FIXTURE-00001", dispute_amount: { currency_code: "USD", value: "4.99" }, disputed_transactions: [{ seller_transaction_id: captureId }] };
  f.paypal.disputes.set(dispute.dispute_id, dispute);
  assert.equal((await f.paypal.webhook(f.base, "CUSTOMER.DISPUTE.CREATED", dispute)).status, 200);
  assert.equal((await status(f, f.order)).status, "disputed");
  assert.equal((await status(f, f.order)).entitled, false);
  assert.equal((await f.paypal.webhook(f.base, "PAYMENT.CAPTURE.COMPLETED", f.paypal.captureResource(f.value.id))).status, 200);
  assert.equal((await status(f, f.order)).status, "disputed");
  assert.equal((await status(f, f.order)).entitled, false);
});

test("provider switching cannot create parallel checkouts and provider events cannot settle the other processor", async (t) => {
  const f = await ready(t, { both: true }), order = await quote(f);
  await checkout(f, order, "stripe");
  assert.equal((await f.guest.call(f.billingPath + "/orders/" + order.id + "/checkout", "POST", { provider: "paypal" })).status, 409);
  const attempt = f.billing.records.attempt(order.id);
  const resource = { id: "CAPTURE00000000001", invoice_id: attempt.id, supplementary_data: { related_ids: { order_id: "ORDERXX0000000001" } } };
  assert.equal((await f.paypal.webhook(f.base, "PAYMENT.CAPTURE.COMPLETED", resource)).status, 200);
  assert.equal((await status(f, order)).entitled, false);
  assert.equal((await capture(f, order)).status, 409);
  assert.equal(f.paypal.sessions.size, 0);

  const g = await ready(t, { both: true }), other = await quote(g);
  await checkout(g, other);
  assert.equal((await g.guest.call(g.billingPath + "/orders/" + other.id + "/checkout", "POST", { provider: "stripe" })).status, 409);
  assert.equal(g.stripe.sessions.size, 0);
});

test("operator checkout pause still allows an existing approved capture and webhook settlement", async (t) => {
  const f = await ready(t), order = await quote(f);
  await checkout(f, order);
  const value = [...f.paypal.sessions.values()][0];
  value.status = "APPROVED";
  await f.operator.login("operator@digitalcardbox.test");
  assert.equal((await f.operator.call("/api/admin/billing", "PATCH", { enabled: false })).status, 200);
  assert.equal((await f.guest.call(f.billingPath + "/orders/" + order.id + "/checkout", "POST", { provider: "paypal" })).status, 503);
  assert.equal((await capture(f, order)).status, 200);
  assert.equal((await f.paypal.webhook(f.base, "PAYMENT.CAPTURE.COMPLETED", f.paypal.captureResource(value.id))).status, 200);
  assert.equal((await status(f, order)).entitled, true);
});

test("a real refund shape resolves its capture link before local capture persistence", async (t) => {
  const f = await ready(t), order = await quote(f);
  await checkout(f, order);
  const value = f.paypal.pay(), captureId = value.purchase_units[0].payments.captures[0].id;
  assert.equal(f.billing.records.attempt(order.id).payment_intent_id, null);
  // Actual refund resources may omit invoice_id and supplementary_data.
  const refund = {
    id: "REFUND00000000003", status: "COMPLETED", amount: { value: "4.99", currency_code: "USD" },
    links: [{ rel: "up", href: "https://api.sandbox.paypal.com/v2/payments/captures/" + captureId, method: "GET" }],
  };
  f.paypal.refunds.set(refund.id, refund);
  const result = await f.paypal.webhook(f.base, "PAYMENT.CAPTURE.REFUNDED", refund);
  assert.equal(result.status, 200, JSON.stringify(result.data));
  const state = await status(f, order);
  assert.equal(state.status, "refunded");
  assert.equal(state.refundedMinor, 499);
  assert.equal(state.entitled, false);
  assert.ok(f.paypal.calls.some((call) => call.path === "/v2/payments/captures/" + captureId));
});

test("one asynchronous refund transitions pending to completed and replay never doubles its amount", async (t) => {
  const f = await paid(t), captureId = f.value.purchase_units[0].payments.captures[0].id;
  const refund = {
    id: "REFUND00000000004", status: "PENDING", amount: { value: "4.99", currency_code: "USD" },
    links: [{ rel: "up", href: "https://api.sandbox.paypal.com/v2/payments/captures/" + captureId, method: "GET" }],
  };
  f.paypal.refunds.set(refund.id, refund);
  assert.equal((await f.paypal.webhook(f.base, "PAYMENT.REFUND.PENDING", refund)).status, 200);
  assert.equal((await status(f, f.order)).refundedMinor, 0);
  assert.equal((await status(f, f.order)).entitled, true);
  assert.equal(f.repo.one("SELECT status FROM billing_refunds WHERE provider_refund_id=?", "paypal:" + refund.id)?.status, "pending");
  refund.status = "COMPLETED";
  assert.equal((await f.paypal.webhook(f.base, "PAYMENT.CAPTURE.REFUNDED", refund)).status, 200);
  assert.equal((await status(f, f.order)).refundedMinor, 499);
  assert.equal((await status(f, f.order)).entitled, false);
  assert.equal(f.repo.one("SELECT count(*) AS n FROM billing_refunds").n, 1);
  assert.equal((await f.paypal.webhook(f.base, "PAYMENT.CAPTURE.REFUNDED", refund)).status, 200);
  assert.equal((await status(f, f.order)).refundedMinor, 499);
});

test("an early capture webhook reconciles a provider order whose creation response was lost", async (t) => {
  const f = await ready(t), order = await quote(f), actual = f.billing.paypal.fetcher;
  f.billing.paypal.fetcher = async (url, init) => {
    const response = await actual(url, init);
    if (url.endsWith("/v2/checkout/orders")) throw new Error("response lost after provider commit");
    return response;
  };
  assert.equal((await f.guest.call(f.billingPath + "/orders/" + order.id + "/checkout", "POST", { provider: "paypal" })).status, 503);
  assert.equal(f.billing.records.attempt(order.id).provider_session_id, null);
  const value = f.paypal.pay();
  assert.equal((await f.paypal.webhook(f.base, "PAYMENT.CAPTURE.COMPLETED", f.paypal.captureResource(value.id))).status, 200);
  assert.equal((await status(f, order)).entitled, true);
  assert.equal(f.billing.records.attempt(order.id).provider_session_id, value.id);
});

test("an uncertain successful capture is reconciled without requesting another capture", async (t) => {
  const f = await ready(t), order = await quote(f);
  await checkout(f, order);
  [...f.paypal.sessions.values()][0].status = "APPROVED";
  const actual = f.billing.paypal.fetcher;
  f.billing.paypal.fetcher = async (url, init) => {
    const response = await actual(url, init);
    if (url.endsWith("/capture")) throw new Error("response lost after capture");
    return response;
  };
  assert.equal((await capture(f, order)).status, 503);
  assert.equal(f.paypal.captures.size, 1);
  assert.equal((await capture(f, order)).status, 200);
  assert.equal(f.paypal.captures.size, 1);
  assert.equal(f.paypal.calls.filter((call) => call.path.endsWith("/capture")).length, 1);
  assert.equal((await status(f, order)).entitled, true);
});

test("capture revalidates a host pause or link revocation after its asynchronous provider lookup", async (t) => {
  for (const change of ["pause", "revoke"]) {
    const f = await ready(t), order = await quote(f);
    await checkout(f, order);
    const value = [...f.paypal.sessions.values()][0];
    value.status = "APPROVED";
    const actual = f.billing.paypal.fetcher;
    f.billing.paypal.fetcher = async (url, init) => {
      const response = await actual(url, init);
      if (url.endsWith("/v2/checkout/orders/" + value.id) && init.method === "GET") {
        if (change === "pause") f.repo.run("UPDATE events SET status='paused' WHERE id=?", f.event.id);
        else f.repo.run("UPDATE share_links SET revoked_at=? WHERE event_id=? AND revoked_at IS NULL", f.repo.now(), f.event.id);
      }
      return response;
    };
    const result = await capture(f, order);
    assert.equal(result.status, change === "pause" ? 409 : 404, JSON.stringify(result.data));
    assert.equal(f.paypal.captures.size, 0);
    assert.equal(f.paypal.calls.filter((call) => call.path.endsWith("/capture")).length, 0);
    assert.equal(f.billing.records.entitlement("premium-card", f.cardId), undefined);
  }
});

test("PayPal quotes an empty keepsake at the flat USD amount and rejects a client price override", async t => {
  const f = await ready(t);
  f.repo.run("UPDATE cards SET consent=0 WHERE event_id=?", f.event.id);
  const input = { product: "event-book", eventId: f.event.id, requestKey: "flat-paypal-book", preview: true };
  const url = "/api/billing/quotes";
  const tampered = await f.host.call(url, "POST", { ...input, amountMinor: 1 });
  assert.equal(tampered.status, 422);
  const result = await f.host.call(url, "POST", input);
  assert.equal(result.status, 201, JSON.stringify(result.data));
  const { order } = result.data;
  assert.equal(order.snapshot.included_count, 0);
  assert.equal(order.amountMinor, 1499);
  const checkout = await f.host.call("/api/billing/orders/" + order.id + "/checkout", "POST", { provider: "paypal" });
  assert.equal(checkout.status, 200, JSON.stringify(checkout.data));
  const body = f.paypal.calls.find(call => call.path === "/v2/checkout/orders").json;
  assert.deepEqual(body.purchase_units[0].amount, { currency_code: "USD", value: "14.99" });
});
