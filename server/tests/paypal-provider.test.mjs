import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { PayPalProvider, paypalCheckoutUrl } from "../paypal-provider.mjs";

const options = {
  environment: "sandbox",
  clientId: "sandbox-client-id",
  clientSecret: "sandbox-client-secret",
  webhookId: "1JE42910BW873542C",
  merchantId: "7YDX3PZ7F9EXQ",
  returnOrigin: "https://digitalcardbox.example",
};
const orderId = "3a284d59-a6ae-4c7b-9128-23d8cab41120";
const attemptId = "97923e7c-fd7e-4c7d-a5c5-920184c886e2";
const providerOrderId = "5O190127TN364715T";
const checkoutUrl = "https://www.sandbox.paypal.com/checkoutnow?token=" + providerOrderId;
const order = { id: orderId, amount_minor: 499, currency: "usd" };
const attempt = { id: attemptId };

function fixture(override) {
  const calls = [];
  const fetcher = async (url, init) => {
    const call = {
      url,
      ...init,
      json: init.headers["Content-Type"] === "application/json" ? JSON.parse(init.body) : undefined,
    };
    calls.push(call);
    const custom = await override?.(call);
    if (custom) return custom;
    if (url.endsWith("/v1/oauth2/token"))
      return Response.json({ access_token: "sandbox_access_token_123456789", token_type: "Bearer", expires_in: 32400 });
    if (url.endsWith("/v1/notifications/verify-webhook-signature"))
      return Response.json({ verification_status: "SUCCESS" });
    if (url.endsWith("/capture"))
      return Response.json({ id: providerOrderId, status: "COMPLETED" });
    return Response.json({
      id: providerOrderId,
      status: "PAYER_ACTION_REQUIRED",
      links: [
        { href: "https://api-m.sandbox.paypal.com/v2/checkout/orders/" + providerOrderId, rel: "self", method: "GET" },
        { href: checkoutUrl, rel: "payer-action", method: "GET" },
      ],
    });
  };
  return { calls, provider: new PayPalProvider({ ...options, fetcher }) };
}

function webhook(now = Date.now()) {
  const event = {
    id: "WH-9AF77751SC2557325-5UF62052BG748322G",
    event_type: "PAYMENT.CAPTURE.COMPLETED",
    resource: { id: "3C679366HH908993F", status: "COMPLETED" },
  };
  return {
    event,
    raw: Buffer.from(JSON.stringify(event)),
    headers: {
      "paypal-auth-algo": "SHA256withRSA",
      "paypal-cert-url": "https://api.sandbox.paypal.com/v1/notifications/certs/CERT-12345678",
      "paypal-transmission-id": "69cd13f0-d67a-11e5-baa3-778b53f4ae55",
      "paypal-transmission-sig": "A".repeat(342) + "==",
      "paypal-transmission-time": new Date(now).toISOString(),
    },
  };
}

test("PayPal checkout requires complete sandbox configuration and a safe return origin", async () => {
  assert.equal(new PayPalProvider(options).configured, true);
  assert.equal(new PayPalProvider({ ...options, returnOrigin: "http://localhost:5173" }).configured, true);
  for (const override of [
    { environment: "live" }, { environment: "" }, { clientId: "" },
    { clientSecret: "" }, { webhookId: "" }, { merchantId: "" },
    { returnOrigin: "http://example.com" },
    { returnOrigin: "https://example.com/path" },
    { returnOrigin: "https://user:password@example.com" },
    { returnOrigin: "https://example.com?redirect=https://evil.invalid" },
  ]) {
    let called = false;
    const provider = new PayPalProvider({ ...options, ...override, fetcher: async () => { called = true; } });
    assert.equal(provider.configured, false);
    await assert.rejects(provider.create(order, attempt), { status: 503, code: "billing_unavailable" });
    assert.equal(called, false);
  }
});

test("sandbox URLs reject live hosts, credentials, noncanonical paths and extra redirect data", () => {
  assert.equal(paypalCheckoutUrl(checkoutUrl), checkoutUrl);
  for (const url of [
    "https://www.paypal.com/checkoutnow?token=" + providerOrderId,
    checkoutUrl + "&redirect_uri=https://evil.invalid",
    checkoutUrl + "&token=OTHERREFERENCE",
    checkoutUrl + "#fragment",
    "https://www.sandbox.paypal.com.evil.invalid/checkoutnow?token=" + providerOrderId,
    "https://user:pass@www.sandbox.paypal.com/checkoutnow?token=" + providerOrderId,
    "https://www.sandbox.paypal.com:443/checkoutnow?token=" + providerOrderId,
    "https://www.sandbox.paypal.com/a/../checkoutnow?token=" + providerOrderId,
    "https://www.sandbox.paypal.com/checkoutnow?token=%35O190127TN364715T",
    "https://www.sandbox.paypal.com/checkoutnow?token=bad/id",
    undefined,
  ]) assert.throws(() => paypalCheckoutUrl(url), { status: 502 });
});

test("create and capture use durable request IDs, fixed totals and opaque references only", async () => {
  const f = fixture();
  const result = await f.provider.create({
    ...order,
    note: "Private card note",
    invitationToken: "private-invitation-token",
    email: "buyer@example.com",
    url: "https://evil.invalid",
  }, attempt);
  assert.equal(result.id, providerOrderId);
  assert.equal(result.url, checkoutUrl);
  await f.provider.create(order, attempt);
  await f.provider.capture(providerOrderId, attempt);
  await f.provider.capture(providerOrderId, attempt);
  assert.equal(f.calls.filter((call) => call.url.endsWith("/v1/oauth2/token")).length, 1);
  const creates = f.calls.filter((call) => call.url.endsWith("/v2/checkout/orders"));
  assert.equal(creates.length, 2);
  assert.equal(creates[0].headers["PayPal-Request-Id"], createHash("sha256").update("create:" + attemptId).digest("hex").slice(0, 32));
  assert.equal(creates[0].headers["PayPal-Request-Id"], creates[1].headers["PayPal-Request-Id"]);
  assert.deepEqual(creates[0].json.purchase_units, [{
    reference_id: orderId, custom_id: orderId, invoice_id: attemptId,
    payee: { merchant_id: options.merchantId },
    amount: { currency_code: "USD", value: "4.99" },
  }]);
  assert.deepEqual(creates[0].json.payment_source.paypal.experience_context, {
    return_url: options.returnOrigin + "/checkout/return?order=" + orderId,
    cancel_url: options.returnOrigin + "/checkout/return?order=" + orderId + "&canceled=1",
    user_action: "PAY_NOW", shipping_preference: "NO_SHIPPING",
  });
  assert.equal(creates[0].json.intent, "CAPTURE");
  assert.equal(creates[0].headers.Prefer, "return=representation");
  assert.doesNotMatch(creates[0].body, /Private card note|private-invitation-token|buyer@example.com|evil\.invalid/);
  const captures = f.calls.filter((call) => call.url.endsWith("/capture"));
  assert.equal(captures[0].headers["PayPal-Request-Id"], createHash("sha256").update("capture:" + attemptId).digest("hex").slice(0, 32));
  assert.notEqual(creates[0].headers["PayPal-Request-Id"], captures[0].headers["PayPal-Request-Id"]);
  assert.ok(creates[0].headers["PayPal-Request-Id"].length <= 38);
  assert.ok(captures[0].headers["PayPal-Request-Id"].length <= 38);
  assert.equal(captures[0].headers["PayPal-Request-Id"], captures[1].headers["PayPal-Request-Id"]);
  for (const call of f.calls) {
    assert.equal(new URL(call.url).origin, "https://api-m.sandbox.paypal.com");
    assert.equal(call.redirect, "manual");
  }
});

test("checkout response cannot send a buyer to a different order or an injected provider URL", async () => {
  for (const href of [checkoutUrl.replace(providerOrderId, "OTHERORDERREFERENCE"), "https://evil.invalid/checkout", checkoutUrl.replace("www.sandbox", "www")]) {
    const f = fixture((call) => call.url.endsWith("/v2/checkout/orders")
      ? Response.json({ id: providerOrderId, links: [{ rel: "approve", method: "GET", href }] })
      : undefined);
    await assert.rejects(f.provider.create(order, attempt), { status: 502 });
  }
});

test("invalid IDs, prices and API paths are rejected before provider contact", async () => {
  const f = fixture();
  for (const invalid of [
    { ...order, amount_minor: 0 }, { ...order, amount_minor: 4.99 },
    { ...order, amount_minor: 1e12 }, { ...order, currency: "eur" },
    { ...order, id: "wrong&redirect=evil" },
  ]) await assert.rejects(f.provider.create(invalid, attempt), { status: 422 });
  for (const path of ["https://evil.invalid", "//evil.invalid", "v2/checkout/orders/../other", "v2/checkout/orders/%2F", "v2/checkout/orders?url=evil"])
    await assert.rejects(f.provider.api(path), { status: 422 });
  for (const id of ["../secret", "https://evil.invalid", "ID/INJECTED"])
    assert.throws(() => f.provider.session(id), { status: 422 });
  assert.equal(f.calls.length, 0);
});

test("OAuth and resource redirects are refused without following or forwarding credentials", async () => {
  for (const phase of ["oauth", "resource"]) {
    const f = fixture((call) => (phase === "oauth" || !call.url.endsWith("/v1/oauth2/token"))
      ? new Response("", { status: 302, headers: { Location: "https://evil.invalid/capture-secrets" } })
      : undefined);
    await assert.rejects(f.provider.session(providerOrderId), { status: 502, code: "paypal_redirect_rejected" });
    assert.equal(f.calls.length, phase === "oauth" ? 1 : 2);
    assert.ok(f.calls.every((call) => call.redirect === "manual" && new URL(call.url).hostname === "api-m.sandbox.paypal.com"));
  }
});

test("provider failures and oversized responses never expose response bodies or credentials", async () => {
  for (const reply of [
    () => Response.json({ message: options.clientSecret + " buyer@example.com" }, { status: 400 }),
    () => new Response("x".repeat(262145)),
    () => new Response("not JSON"),
  ]) {
    const f = fixture(() => reply());
    await assert.rejects(f.provider.session(providerOrderId), (error) => {
      assert.ok([502, 503].includes(error.status));
      assert.doesNotMatch(error.message, /sandbox-client-secret|buyer@example.com|not JSON/);
      return true;
    });
  }
});

test("signed webhook verification uses fixed sandbox API, configured webhook ID and all transmission headers", async () => {
  const f = fixture(), hook = webhook();
  assert.deepEqual(await f.provider.verify(hook.raw, new Headers(hook.headers)), hook.event);
  const verify = f.calls.at(-1);
  assert.equal(verify.url, "https://api-m.sandbox.paypal.com/v1/notifications/verify-webhook-signature");
  assert.deepEqual(verify.json, {
    auth_algo: hook.headers["paypal-auth-algo"],
    cert_url: hook.headers["paypal-cert-url"],
    transmission_id: hook.headers["paypal-transmission-id"],
    transmission_sig: hook.headers["paypal-transmission-sig"],
    transmission_time: hook.headers["paypal-transmission-time"],
    webhook_id: options.webhookId,
    webhook_event: hook.event,
  });
  assert.equal(f.calls.length, 2);
});

test("webhook postback preserves raw JSON whitespace, escapes, property ordering and number formatting", async () => {
  const f = fixture(), hook = webhook();
  const raw = '{\n  "resource" : { "id": "3C679366HH908993F", "value":1.00, "note":"caf\\u00e9" },\n  "event_type" : "PAYMENT.CAPTURE.COMPLETED",\n  "id":"WH-FORMATTED-EVENT"\n}\n';
  assert.deepEqual(await f.provider.verify(Buffer.from(raw), hook.headers), JSON.parse(raw));
  const request = f.calls.at(-1);
  const prefix = request.body.indexOf('"webhook_event":') + '"webhook_event":'.length;
  assert.equal(request.body.slice(prefix, -1), raw);
  assert.notEqual(request.body.slice(prefix, -1), JSON.stringify(JSON.parse(raw)));
  const before = f.calls.length;
  await assert.rejects(f.provider.verify(Buffer.from([0xff, 0xfe]), hook.headers), { status: 400 });
  assert.equal(f.calls.length, before);
});

test("OAuth bearer tokens permit trailing padding and reject padding inside a token", async () => {
  const padded = fixture((call) => call.url.endsWith("/v1/oauth2/token")
    ? Response.json({ access_token: "sandbox_access_token_123456789==", token_type: "Bearer", expires_in: 32400 })
    : undefined);
  await padded.provider.session(providerOrderId);
  assert.equal(padded.calls.at(-1).headers.Authorization, "Bearer sandbox_access_token_123456789==");
  const invalid = fixture((call) => call.url.endsWith("/v1/oauth2/token")
    ? Response.json({ access_token: "sandbox_access=token_123456789", token_type: "Bearer", expires_in: 32400 })
    : undefined);
  await assert.rejects(invalid.provider.session(providerOrderId), { status: 502 });
});

test("webhooks reject forged verification, stale signatures, malformed events and unsafe certificate origins", async () => {
  const hook = webhook();
  const forged = fixture((call) => call.url.endsWith("verify-webhook-signature") ? Response.json({ verification_status: "FAILURE" }) : undefined);
  await assert.rejects(forged.provider.verify(hook.raw, hook.headers), { status: 400 });
  for (const cert of [
    "https://evil.invalid/cert", "http://api.sandbox.paypal.com/v1/notifications/certs/CERT-123",
    "https://api.sandbox.paypal.com.evil.invalid/v1/notifications/certs/CERT-123",
    "https://api.sandbox.paypal.com/v1/notifications/certs/../oauth2/token",
    "https://api.sandbox.paypal.com/v1/notifications/certs/CERT-123?redirect=evil",
    "https://user:pass@api.sandbox.paypal.com/v1/notifications/certs/CERT-123",
    "https://api.sandbox.paypal.com:443/v1/notifications/certs/CERT-123",
  ]) {
    const f = fixture();
    await assert.rejects(f.provider.verify(hook.raw, { ...hook.headers, "paypal-cert-url": cert }), { status: 400 });
    assert.equal(f.calls.length, 0);
  }
  for (const headers of [
    { ...hook.headers, "paypal-transmission-time": "2020-01-01T00:00:00Z" },
    { ...hook.headers, "paypal-transmission-time": new Date(Date.now() + 3600000).toISOString() },
    { ...hook.headers, "paypal-transmission-id": "wrong/id" },
    { ...hook.headers, "paypal-auth-algo": "none" },
    { ...hook.headers, "paypal-transmission-sig": "forged" },
    { ...hook.headers, "paypal-transmission-sig": [hook.headers["paypal-transmission-sig"]] },
  ]) {
    const f = fixture();
    await assert.rejects(f.provider.verify(hook.raw, headers), { status: 400 });
    assert.equal(f.calls.length, 0);
  }
  for (const raw of ["{", "null", "[]", "x".repeat(262145), JSON.stringify({ ...hook.event, livemode: true }), JSON.stringify({ ...hook.event, id: "bad/id" }), JSON.stringify({ ...hook.event, resource: [] })]) {
    const f = fixture();
    await assert.rejects(f.provider.verify(raw, hook.headers), { status: 400 });
    assert.equal(f.calls.length, 0);
  }
});

test("resource retrieval validates IDs and remains bound to sandbox", async () => {
  const f = fixture();
  await f.provider.session(providerOrderId);
  await f.provider.refund("8MC585209K746392H");
  await f.provider.dispute("PP-R-LHK-1208020");
  assert.deepEqual(f.calls.slice(1).map((call) => call.url), [
    "https://api-m.sandbox.paypal.com/v2/checkout/orders/" + providerOrderId,
    "https://api-m.sandbox.paypal.com/v2/payments/refunds/8MC585209K746392H",
    "https://api-m.sandbox.paypal.com/v1/customer/disputes/PP-R-LHK-1208020",
  ]);
  assert.throws(() => f.provider.dispute("PP-R-../../oauth2"), { status: 422 });
});
