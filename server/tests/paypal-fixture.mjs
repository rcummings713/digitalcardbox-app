import { createHmac } from "node:crypto";

// This fixture returns PayPal API shapes. Its mock verification service uses a
// local HMAC solely to distinguish genuine fixture deliveries from forgeries.
export function paypalFixture({ liveMode = false } = {}) {
  const sessions = new Map(), refunds = new Map(), disputes = new Map();
  const calls = [], creates = new Map(), captures = new Map(), issuedRefunds = new Map();
  const merchantId = "7YDX3PZ7F9EXQ", secret = "fixture-only-signature-secret";
  let serial = 0, eventSerial = 0;
  const hooks = {};
  const signature = (body) => createHmac("sha256", secret).update(body).digest("base64");
  function pay(id = [...sessions.keys()][0]) {
    const session = sessions.get(id), unit = session.purchase_units[0];
    session.status = "COMPLETED";
    unit.payments = { captures: [{
      id: "CAPTURE" + id.slice(7), status: "COMPLETED", final_capture: true,
      amount: { ...unit.amount },
    }] };
    return session;
  }
  function captureResource(id = [...sessions.keys()][0]) {
    const session = sessions.get(id), unit = session.purchase_units[0];
    return {
      ...unit.payments.captures[0], invoice_id: unit.invoice_id, custom_id: unit.custom_id,
      supplementary_data: { related_ids: { order_id: id } },
    };
  }
  const fetcher = async (url, init = {}) => {
    const path = new URL(url).pathname;
    const body = init.headers?.["Content-Type"] === "application/json" ? JSON.parse(init.body) : undefined;
    calls.push({ url, path, ...init, json: body });
    if (path === "/v1/oauth2/token")
      return Response.json({ access_token: "fixture_sandbox_access_token", token_type: "Bearer", expires_in: 32400 });
    if (path === "/v1/notifications/verify-webhook-signature")
      return Response.json({ verification_status: body.webhook_id === options.webhookId && body.transmission_sig === signature(JSON.stringify(body.webhook_event)) ? "SUCCESS" : "FAILURE" });
    if (path === "/v2/checkout/orders" && init.method === "POST") {
      const key = init.headers["PayPal-Request-Id"];
      if (!creates.has(key)) {
        const id = "ORDERXX" + String(++serial).padStart(10, "0");
        const value = {
          id, intent: body.intent, status: "PAYER_ACTION_REQUIRED",
          purchase_units: structuredClone(body.purchase_units),
          links: [{ href: (liveMode ? "https://www.paypal.com/checkoutnow?token=" : "https://www.sandbox.paypal.com/checkoutnow?token=") + id, rel: "payer-action", method: "GET" }],
        };
        sessions.set(id, value);
        creates.set(key, id);
      }
      return Response.json(sessions.get(creates.get(key)));
    }
    const order = path.match(/^\/v2\/checkout\/orders\/([A-Z0-9]+)(\/capture)?$/);
    if (order && sessions.has(order[1])) {
      if (order[2] && init.method === "POST") {
        const key = init.headers["PayPal-Request-Id"];
        if (!captures.has(key)) {
          if (sessions.get(order[1]).status !== "APPROVED") return Response.json({ name: "ORDER_NOT_APPROVED" }, { status: 422 });
          captures.set(key, order[1]);
          pay(order[1]);
        }
      }
      if (init.method === "GET") await hooks.beforeOrderRead?.(sessions.get(order[1]));
      return Response.json(sessions.get(order[1]));
    }
    const issue = path.match(/^\/v2\/payments\/captures\/([A-Z0-9]+)\/refund$/);
    if (issue && init.method === "POST") {
      const key = init.headers["PayPal-Request-Id"];
      if (!issuedRefunds.has(key)) {
        const id = "ISSUEDREFUND" + String(issuedRefunds.size + 1).padStart(5, "0");
        const result = {id, status: "COMPLETED", amount: body.amount,
          links: [{rel:"up",href:(liveMode ? "https://api.paypal.com" : "https://api.sandbox.paypal.com") + "/v2/payments/captures/" + issue[1]}]};
        issuedRefunds.set(key, result); refunds.set(id, result);
      }
      return Response.json(issuedRefunds.get(key));
    }
    const refund = path.match(/^\/v2\/payments\/refunds\/([A-Z0-9]+)$/);
    if (refund && refunds.has(refund[1])) return Response.json(refunds.get(refund[1]));
    const capture = path.match(/^\/v2\/payments\/captures\/([A-Z0-9]+)$/);
    if (capture) {
      const session = [...sessions.values()].find((item) => item.purchase_units[0].payments?.captures?.[0]?.id === capture[1]);
      if (session) return Response.json(captureResource(session.id));
    }
    const dispute = path.match(/^\/v1\/customer\/disputes\/([A-Za-z0-9-]+)$/);
    if (dispute && disputes.has(dispute[1])) return Response.json(disputes.get(dispute[1]));
    return Response.json({ name: "RESOURCE_NOT_FOUND" }, { status: 404 });
  };
  const options = {
    environment: liveMode ? "live" : "sandbox", liveMode, clientId: "sandbox_fixture_client_id", clientSecret: "sandbox_fixture_client_secret",
    webhookId: "1JE42910BW873542C", merchantId,
    returnOrigin: liveMode ? "https://digitalcardbox.production.example" : "http://localhost:4175", fetcher,
  };
  async function webhook(base, eventType, resource, { id = "WH-FIXTURE-" + ++eventSerial, forged = false, live = liveMode } = {}) {
    const event = { id, event_type: eventType, resource, ...(live ? { livemode: true } : {}) };
    const raw = JSON.stringify(event);
    const response = await fetch(base + "/api/billing/paypal/webhook", {
      method: "POST", headers: {
        "content-type": "application/json",
        "paypal-auth-algo": "SHA256withRSA",
        "paypal-cert-url": liveMode ? "https://api.paypal.com/v1/notifications/certs/CERT-FIXTURE" : "https://api.sandbox.paypal.com/v1/notifications/certs/CERT-FIXTURE",
        "paypal-transmission-id": "69cd13f0-d67a-11e5-baa3-778b53f4ae55",
        "paypal-transmission-time": new Date().toISOString(),
        "paypal-transmission-sig": forged ? "A".repeat(44) : signature(raw),
      }, body: raw,
    });
    return { status: response.status, data: await response.json() };
  }
  return { hooks, sessions, refunds, disputes, calls, creates, captures, issuedRefunds, pay, captureResource, webhook, options };
}
