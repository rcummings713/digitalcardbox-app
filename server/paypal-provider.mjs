import { createHash } from "node:crypto";
import { fail } from "./domain/events.mjs";

const API_ORIGIN = "https://api-m.sandbox.paypal.com";
const MAX_RESPONSE = 262144;
const PROVIDER_ID = /^[A-Za-z0-9]{5,64}$/;
const APP_ID = /^[A-Za-z0-9_-]{8,100}$/;
const requestId = (action, id) =>
  createHash("sha256").update(action + ":" + appId(id)).digest("hex").slice(0, 32);

export function paypalCheckoutUrl(value, liveMode = false) {
  try {
    const url = new URL(value);
    if (
      typeof value === "string" &&
      (liveMode ? /^https:\/\/www\.paypal\.com\/checkoutnow\?token=[A-Za-z0-9]{5,64}$/ : /^https:\/\/www\.sandbox\.paypal\.com\/checkoutnow\?token=[A-Za-z0-9]{5,64}$/).test(value) &&
      url.origin === (liveMode ? "https://www.paypal.com" : "https://www.sandbox.paypal.com") &&
      !url.username &&
      !url.password &&
      !url.hash
    )
      return value;
  } catch {}
  fail(502, "PayPal did not return a valid checkout for this environment.");
}

function providerId(value) {
  if (typeof value !== "string" || !PROVIDER_ID.test(value))
    fail(422, "Invalid PayPal reference.");
  return value;
}

function appId(value) {
  if (typeof value !== "string" || !APP_ID.test(value))
    fail(422, "Invalid purchase reference.");
  return value;
}

function signatureHeader(headers, name) {
  let value;
  if (typeof headers?.get === "function") value = headers.get(name);
  else if (headers && typeof headers === "object") {
    const entry = Object.entries(headers).find(
      ([key]) => key.toLowerCase() === name,
    );
    value = entry?.[1];
  }
  return typeof value === "string" ? value : "";
}

function certificateUrl(value) {
  try {
    const url = new URL(value);
    return (
      value.length <= 500 &&
      /^https:\/\/(?:api\.paypal\.com|api\.sandbox\.paypal\.com)\/v1\/notifications\/certs\/[A-Za-z0-9_-]+$/.test(value) &&
      url.protocol === "https:" &&
      !url.port &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash
    );
  } catch {
    return false;
  }
}

export class PayPalProvider {
  #token = "";
  #tokenExpires = 0;
  #tokenPending;

  constructor({
    environment = "",
    liveMode = false,
    clientId = "",
    clientSecret = "",
    webhookId = "",
    merchantId = "",
    returnOrigin = "",
    fetcher = (...args) => globalThis.fetch(...args),
  } = {}) {
    this.environment = environment;
    this.liveMode = liveMode === true;
    this.clientId = clientId;
    this.clientSecret = clientSecret;
    this.webhookId = webhookId;
    this.merchantId = merchantId;
    this.fetcher = fetcher;
    try {
      const url = new URL(returnOrigin);
      if (
        url.origin === returnOrigin &&
        !url.username &&
        !url.password &&
        (url.protocol === "https:" ||
          (url.protocol === "http:" &&
            ["localhost", "127.0.0.1"].includes(url.hostname)))
      )
        this.origin = url.origin;
    } catch {}
  }

  get configured() {
    return (
      (this.liveMode ? this.environment === "live" && this.origin?.startsWith("https://") : this.environment === "sandbox") &&
      typeof this.clientId === "string" &&
      /^[A-Za-z0-9._-]{8,512}$/.test(this.clientId) &&
      typeof this.clientSecret === "string" &&
      /^[A-Za-z0-9._-]{8,512}$/.test(this.clientSecret) &&
      typeof this.webhookId === "string" &&
      /^[A-Za-z0-9]{5,50}$/.test(this.webhookId) &&
      typeof this.merchantId === "string" &&
      PROVIDER_ID.test(this.merchantId) &&
      !!this.origin
    );
  }

  requireConfiguration() {
    if (!this.configured)
      fail(
        503,
        "PayPal checkout needs its private server configuration.",
        "billing_unavailable",
      );
  }

  async request(path, init) {
    let response;
    try {
      response = await this.fetcher((this.liveMode ? "https://api-m.paypal.com" : API_ORIGIN) + path, {
        ...init,
        redirect: "manual",
        signal: AbortSignal.timeout(10000),
      });
    } catch {
      fail(
        503,
        "PayPal could not confirm this action. Your order is saved; check its status before retrying.",
        "paypal_unavailable",
      );
    }
    if (response.status >= 300 && response.status < 400) {
      await response.body?.cancel();
      fail(502, "PayPal returned an unexpected redirect.", "paypal_redirect_rejected");
    }
    try {
      if (!response.body) fail(502, "PayPal returned an unexpected response.");
      const reader = response.body.getReader();
      const chunks = [];
      let total = 0;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        total += value.length;
        if (total > MAX_RESPONSE) {
          await reader.cancel();
          fail(502, "PayPal returned an unexpected response.");
        }
        chunks.push(Buffer.from(value));
      }
      const value = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      if (!response.ok)
        fail(
          503,
          "PayPal could not complete this action. Your order is saved; check its status.",
          response.status === 401
            ? "paypal_authentication_failed"
            : response.status === 403
              ? "paypal_permission_denied"
              : "paypal_unavailable",
        );
      if (!value || typeof value !== "object" || Array.isArray(value))
        fail(502, "PayPal returned an unexpected response.");
      return value;
    } catch (error) {
      if (error.status) throw error;
      fail(502, "PayPal returned an unexpected response.");
    }
  }

  async accessToken() {
    this.requireConfiguration();
    if (this.#token && Date.now() < this.#tokenExpires) return this.#token;
    if (this.#tokenPending) return this.#tokenPending;
    this.#tokenPending = (async () => {
      const result = await this.request("/v1/oauth2/token", {
        method: "POST",
        headers: {
          Authorization:
            "Basic " + Buffer.from(this.clientId + ":" + this.clientSecret).toString("base64"),
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
        },
        body: "grant_type=client_credentials",
      });
      if (
        typeof result.access_token !== "string" ||
        !/^[A-Za-z0-9._~+/-]{16,4096}={0,2}$/.test(result.access_token) ||
        typeof result.token_type !== "string" ||
        result.token_type.toLowerCase() !== "bearer" ||
        !Number.isSafeInteger(result.expires_in) ||
        result.expires_in <= 0
      )
        fail(502, "PayPal returned an unexpected authentication response.");
      this.#token = result.access_token;
      this.#tokenExpires = Date.now() + Math.max(0, Math.min(result.expires_in, 86400) - 60) * 1000;
      return this.#token;
    })();
    try {
      return await this.#tokenPending;
    } finally {
      this.#tokenPending = undefined;
    }
  }

  async api(path, body, requestId) {
    return this.#api(path, body, requestId);
  }

  async #api(path, body, requestId, serializedBody) {
    this.requireConfiguration();
    // All paths are constructed here or by server-owned callers. Never use an
    // API or certificate URL from a webhook as a request destination.
    if (
      typeof path !== "string" ||
      !/^\/?v[12]\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/.test(path) ||
      path.length > 250 ||
      (requestId !== undefined && !/^[A-Za-z0-9_-]{1,38}$/.test(requestId)) ||
      (serializedBody !== undefined &&
        (path !== "v1/notifications/verify-webhook-signature" ||
          typeof serializedBody !== "string"))
    )
      fail(422, "Invalid PayPal request.");
    const token = await this.accessToken();
    const hasBody = body !== undefined || serializedBody !== undefined;
    return this.request("/" + path.replace(/^\//, ""), {
      method: hasBody ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + token,
        Accept: "application/json",
        ...(hasBody ? { "Content-Type": "application/json", Prefer: "return=representation" } : {}),
        ...(requestId ? { "PayPal-Request-Id": requestId } : {}),
      },
      ...(hasBody ? { body: serializedBody ?? JSON.stringify(body) } : {}),
    });
  }

  async create(order, attempt) {
    this.requireConfiguration();
    const orderId = appId(order?.id), attemptId = appId(attempt?.id);
    if (
      order.currency !== "usd" ||
      !Number.isSafeInteger(order.amount_minor) ||
      order.amount_minor <= 0 ||
      order.amount_minor > 99999999
    )
      fail(422, "Invalid purchase amount or currency.");
    const returnUrl = this.origin + (order.returnPath ?? (order.directContact ? "/send?order=" : "/checkout/return?order=")) + orderId;
    const result = await this.api("v2/checkout/orders", {
      intent: "CAPTURE",
      purchase_units: [{
        reference_id: orderId,
        custom_id: orderId,
        invoice_id: attemptId,
        payee: { merchant_id: this.merchantId },
        amount: {
          currency_code: "USD",
          value: (order.amount_minor / 100).toFixed(2),
          ...(order.discount_minor>0 ? {breakdown:{
            item_total:{currency_code:"USD",value:(order.subtotal_minor/100).toFixed(2)},
            discount:{currency_code:"USD",value:(order.discount_minor/100).toFixed(2)},
          }} : {}),
        },
      }],
      payment_source: { paypal: { experience_context: {
        return_url: returnUrl,
        cancel_url: returnUrl + "&canceled=1",
        user_action: "PAY_NOW",
        shipping_preference: "NO_SHIPPING",
      } } },
    }, requestId("create", attemptId));
    if (typeof result.id !== "string" || !PROVIDER_ID.test(result.id))
      fail(502, "PayPal returned an unexpected checkout reference.");
    if (!Array.isArray(result.links) || result.links.length > 20)
      fail(502, "PayPal returned an unexpected checkout response.");
    const links = result.links.filter((link) => ["payer-action", "approve"].includes(link?.rel));
    if (links.length !== 1 || links[0].method !== "GET")
      fail(502, "PayPal returned an unexpected checkout response.");
    const url = paypalCheckoutUrl(links[0].href, this.liveMode);
    if (new URL(url).searchParams.get("token") !== result.id)
      fail(502, "PayPal returned a mismatched checkout link.");
    return { ...result, url };
  }

  issueRefund(captureId, amountMinor, orderId) {
    if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0 || amountMinor > 99999999)
      fail(422, "Invalid refund amount.");
    return this.api("v2/payments/captures/" + providerId(captureId) + "/refund",
      {amount: {currency_code: "USD", value: (amountMinor / 100).toFixed(2)}},
      requestId("refund-" + amountMinor, orderId));
  }

  session(id) {
    return this.api("v2/checkout/orders/" + providerId(id));
  }

  capture(id, attempt) {
    return this.api("v2/checkout/orders/" + providerId(id) + "/capture", {}, requestId("capture", attempt?.id));
  }

  refund(id) {
    return this.api("v2/payments/refunds/" + providerId(id));
  }

  dispute(id) {
    if (typeof id !== "string" || !/^[A-Za-z0-9-]{5,100}$/.test(id))
      fail(422, "Invalid PayPal dispute reference.");
    return this.api("v1/customer/disputes/" + id);
  }

  async verify(raw, headers, now = Date.now()) {
    this.requireConfiguration();
    if (!(typeof raw === "string" || raw instanceof Uint8Array) || Buffer.byteLength(raw) > MAX_RESPONSE)
      fail(400, "Invalid PayPal event.");
    let event, rawText;
    try {
      rawText = typeof raw === "string" ? raw : new TextDecoder("utf-8", { fatal: true }).decode(raw);
      if (typeof raw === "string" && Buffer.from(rawText).toString("utf8") !== rawText)
        fail(400, "Invalid PayPal event.");
      event = JSON.parse(rawText);
    } catch {
      fail(400, "Invalid PayPal event.");
    }
    if (
      !event || typeof event !== "object" || Array.isArray(event) ||
      typeof event.id !== "string" || !/^[A-Za-z0-9-]{5,128}$/.test(event.id) ||
      typeof event.event_type !== "string" || !/^[A-Z][A-Z0-9_.]{2,99}$/.test(event.event_type) ||
      !event.resource || typeof event.resource !== "object" || Array.isArray(event.resource) ||
      (event.livemode !== undefined && event.livemode !== this.liveMode)
    )
      fail(400, "Only valid PayPal events for this environment are accepted.");
    const transmissionId = signatureHeader(headers, "paypal-transmission-id");
    const transmissionTime = signatureHeader(headers, "paypal-transmission-time");
    const transmissionSig = signatureHeader(headers, "paypal-transmission-sig");
    const certUrl = signatureHeader(headers, "paypal-cert-url");
    const authAlgo = signatureHeader(headers, "paypal-auth-algo");
    const stamp = Date.parse(transmissionTime);
    if (
      !/^[A-Za-z0-9_-]{5,50}$/.test(transmissionId) ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(transmissionTime) ||
      !Number.isFinite(stamp) || Math.abs(now - stamp) > 300000 ||
      !/^[A-Za-z0-9+/]{20,500}={0,2}$/.test(transmissionSig) ||
      authAlgo !== "SHA256withRSA" ||
      !certificateUrl(certUrl)
    )
      fail(400, "Invalid PayPal signature.");
    const transmission = {
      auth_algo: authAlgo,
      cert_url: certUrl,
      transmission_id: transmissionId,
      transmission_sig: transmissionSig,
      transmission_time: transmissionTime,
      webhook_id: this.webhookId,
    };
    // PayPal's postback verifier requires the original event formatting. Only
    // transmission scalars are serialized; the validated raw event is embedded
    // literally rather than parsed and reserialized into a different payload.
    const envelope = JSON.stringify(transmission).slice(0, -1) + ',"webhook_event":' + rawText + "}";
    const result = await this.#api("v1/notifications/verify-webhook-signature", undefined, undefined, envelope);
    // Verification is performed by the fixed environment API with this app's own
    // webhook ID. No caller-supplied environment or verification URL is trusted.
    if (result.verification_status !== "SUCCESS")
      fail(400, "Invalid PayPal signature.");
    return event;
  }
}
