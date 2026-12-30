import { createHmac, timingSafeEqual, randomUUID } from "node:crypto";
import { fail } from "./domain/events.mjs";
export const STRIPE_VERSION = "2026-10-28.endive";
export function checkoutUrl(value, liveMode = false) {
  if (typeof value !== "string" || !value)
    fail(
      502,
      "Stripe did not provide a hosted checkout address. Your order is saved.",
      "stripe_checkout_address_missing",
    );
  let url;
  try {
    url = new URL(value);
  } catch {
    fail(
      502,
      "Stripe returned an invalid checkout address. Your order is saved.",
      "stripe_checkout_address_malformed",
    );
  }
  if (
    url.protocol !== "https:" ||
    url.hostname !== "checkout.stripe.com" ||
    url.username ||
    url.password ||
    url.port
  )
    fail(
      502,
      "Stripe returned an unsupported checkout origin. Your order is saved.",
      "stripe_checkout_origin_rejected",
    );
  if (
    !(
      liveMode
        ? /^\/(?:[cg]\/)?pay\/cs_live_[A-Za-z0-9_]+$/
        : /^\/(?:[cg]\/)?pay\/cs_test_[A-Za-z0-9_]+$/
    ).test(url.pathname)
  )
    fail(
      502,
      "Stripe returned an unsupported checkout format. Your order is saved.",
      "stripe_checkout_format_rejected",
    );
  if (value.length > 8192)
    fail(
      502,
      "Stripe returned an oversized checkout address. Your order is saved.",
      "stripe_checkout_address_oversized",
    );
  return value;
}
export class StripeProvider {
  constructor({
    liveMode = false,
    secretKey = "",
    webhookSecret = "",
    returnOrigin = "",
    amazonPayEnabled = false,
    fetcher = (...args) => globalThis.fetch(...args),
  } = {}) {
    this.liveMode = liveMode === true;
    this.key = secretKey;
    this.webhookSecret = webhookSecret;
    this.fetcher = fetcher;
    this.amazonPayEnabled = amazonPayEnabled === true;
    try {
      const u = new URL(returnOrigin);
      if (
        u.origin === returnOrigin &&
        !u.username &&
        !u.password &&
        (u.protocol === "https:" ||
          (u.protocol === "http:" &&
            ["localhost", "127.0.0.1"].includes(u.hostname)))
      )
        this.origin = u.origin;
    } catch {}
  }
  get configured() {
    return (
      (this.liveMode
        ? /^(?:sk|rk)_live_[A-Za-z0-9_]{8,}$/
        : /^(?:sk|rk)_test_[A-Za-z0-9_]{8,}$/
      ).test(this.key) &&
      /^whsec_[A-Za-z0-9_]{8,}$/.test(this.webhookSecret) &&
      (!this.liveMode || this.origin?.startsWith("https://")) &&
      !!this.origin
    );
  }
  validSessionId(id) {
    return (
      typeof id === "string" &&
      (this.liveMode
        ? /^cs_live_[A-Za-z0-9_]{5,240}$/
        : /^cs_test_[A-Za-z0-9_]{5,240}$/
      ).test(id)
    );
  }
  async api(path, params, idempotencyKey) {
    if (!this.configured)
      fail(
        503,
        "Stripe checkout needs its private server configuration.",
        "billing_unavailable",
      );
    let response;
    try {
      response = await this.fetcher("https://api.stripe.com/v1/" + path, {
        method: params ? "POST" : "GET",
        redirect: "manual",
        headers: {
          Authorization: "Bearer " + this.key,
          "Stripe-Version": STRIPE_VERSION,
          ...(params
            ? {
                "Content-Type": "application/x-www-form-urlencoded",
                "Idempotency-Key": idempotencyKey,
              }
            : {}),
        },
        ...(params ? { body: new URLSearchParams(params).toString() } : {}),
        signal: AbortSignal.timeout(10000),
      });
    } catch {
      fail(
        503,
        "Stripe could not confirm this action. Your order is saved; check its status before retrying.",
        "stripe_unavailable",
      );
    }
    if (response.status >= 300 && response.status < 400) {
      await response.body?.cancel();
      fail(
        502,
        "Stripe returned an unexpected redirect.",
        "stripe_redirect_rejected",
      );
    }
    const reader = response.body.getReader();
    let total = 0;
    const chunks = [];
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        total += value.length;
        if (total > 262144) {
          await reader.cancel();
          fail(502, "Stripe returned an unexpected response.");
        }
        chunks.push(Buffer.from(value));
      }
      const value = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      if (!response.ok) {
        // Only the operator inspection exposes this short redacted hint. Public
        // errors remain fixed text; credentials and email addresses are removed.
        const hint = String(
          value.error?.message || "Stripe rejected the request.",
        )
          .replaceAll(this.key, "[redacted]")
          .replaceAll(this.webhookSecret, "[redacted]")
          .replace(
            /\b(?:sk|rk)_(?:test|live)_[^\s"'<>]+|whsec_[^\s"'<>]+/g,
            "[redacted]",
          )
          .replace(
            /[A-Za-z0-9.+_-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
            "[redacted email]",
          )
          .slice(0, 240);
        this.lastFailure = {
          at: new Date().toISOString(),
          httpStatus: response.status,
          operation: path.split("?")[0].split("/").slice(0, 2).join("/"),
          hint,
        };
        const versionRejected =
          typeof value.error?.message === "string" &&
          /invalid stripe api version/i.test(value.error.message);
        const code =
          response.status === 401
            ? "stripe_authentication_failed"
            : response.status === 403
              ? "stripe_permission_denied"
              : response.status === 404
                ? "stripe_resource_missing"
                : versionRejected
                  ? "stripe_api_version_unsupported"
                  : "stripe_unavailable";
        fail(
          503,
          "Stripe could not complete this action. Your order is saved; please check its status.",
          code,
        );
      }
      return value;
    } catch (error) {
      if (error.status) throw error;
      fail(502, "Stripe returned an unexpected response.");
    }
  }
  async expireSession(id) {
    if (!this.validSessionId(id)) fail(422, "Invalid checkout reference.");
    return this.api("checkout/sessions/" + id + "/expire", {}, "dcb-cancel-" + id);
  }
  async create(order, attempt) {
    const price = await this.api("prices/" + order.price_id);
    if (
      price.id !== order.price_id ||
      price.active !== true ||
      price.livemode !== this.liveMode ||
      price.currency !== "usd" ||
      price.unit_amount !== (order.unit_amount_minor ?? order.base_amount_minor ?? order.amount_minor) ||
      price.recurring
    )
      fail(
        503,
        "The configured Stripe price does not match this product. Ask the site owner to check setup.",
        "price_mismatch",
      );
    let customer = order.hostCustomerId;
    if (order.directContact && !customer) {
      const value = await this.api(
        "customers",
        {
          name: order.directContact.name,
          email: order.directContact.email,
          ...(order.directContact.phone ? { phone: order.directContact.phone } : {}),
          "metadata[dcb_order_id]": order.id,
        },
        "dcb-direct-customer-" + order.id,
      );
      if (
        !/^cus_[A-Za-z0-9_]{3,240}$/.test(value.id || "") ||
        value.livemode !== this.liveMode
      )
        fail(502, "Stripe did not confirm the expected customer.");
      customer = value.id;
    }
    let coupon;
    if (order.promotion_code || order.discount_minor > 0) {
      const discount = order.discount_minor ?? (order.base_amount_minor - order.amount_minor);
      if (!Number.isInteger(discount) || discount <= 0) fail(409, "Invalid purchase discount.");
      coupon = await this.api("coupons", { amount_off: String(discount), currency: "usd", duration: "once", max_redemptions: "1", name: (order.discount_label || order.promotion_code).slice(0,40) }, "dcb-promo-" + attempt.id);
      if (typeof coupon.id !== "string" || !/^[A-Za-z0-9_-]{1,200}$/.test(coupon.id) || coupon.amount_off !== discount || coupon.currency !== "usd" || coupon.livemode !== this.liveMode) fail(502, "Stripe returned an unexpected discount.");
    }
    const result = await this.api(
      "checkout/sessions",
      {
        mode: "payment",
        ...(customer ? { customer, billing_address_collection: "auto" } : {}),
        ...(order.hostCustomerId && order.amount_minor > 0
          ? { "saved_payment_method_options[payment_method_save]": "enabled" }
          : {}),
        "managed_payments[enabled]": "false",
        "allowed_payment_method_types[0]": "card",
        ...(this.amazonPayEnabled
          ? { "allowed_payment_method_types[1]": "amazon_pay" }
          : {}),
        "line_items[0][price]": order.price_id,
        "line_items[0][quantity]": String(order.quantity ?? 1),
        ...(coupon ? { "discounts[0][coupon]": coupon.id } : {}),
        client_reference_id: order.id,
        "metadata[dcb_order_id]": order.id,
        "metadata[dcb_attempt_id]": attempt.id,
        ...(order.amount_minor > 0 ? {
          "payment_intent_data[metadata][dcb_order_id]": order.id,
          "payment_intent_data[metadata][dcb_attempt_id]": attempt.id,
        } : {}),
        success_url:
          this.origin +
          (order.returnPath ?? (order.directContact ? "/send?order=" : "/checkout/return?order=")) +
          order.id,
        cancel_url:
          this.origin +
          (order.returnPath ?? (order.directContact ? "/send?order=" : "/checkout/return?order=")) +
          order.id +
          "&canceled=1",
      },
      "dcb-checkout-" + attempt.id,
    );
    if (!this.validSessionId(result.id) || result.livemode !== this.liveMode)
      fail(
        502,
        "Stripe returned a checkout from the wrong payment environment.",
      );
    checkoutUrl(result.url, this.liveMode);
    if (new URL(result.url).pathname.split("/").pop() !== result.id)
      fail(502, "Stripe returned a mismatched checkout link.");
    return result;
  }
  async accountCustomer(operationKey) {
    const value = await this.api(
      "customers",
      { "metadata[dcb_account_setup]": operationKey },
      "dcb-account-" + operationKey,
    );
    if (
      !/^cus_[A-Za-z0-9_]{3,240}$/.test(value.id || "") ||
      value.livemode !== this.liveMode
    )
      fail(502, "Stripe did not confirm the expected customer.");
    return value.id;
  }
  async accountCards(customer) {
    const value = await this.api(
      "payment_methods?" +
        new URLSearchParams({ customer, type: "card", limit: "100" }),
    );
    if (
      !Array.isArray(value.data) ||
      value.data.length > 100 ||
      typeof value.has_more !== "boolean"
    )
      fail(502, "Stripe did not confirm payment methods.");
    return value.data.map((method) => {
      const card = method.card;
      if (
        method.customer !== customer ||
        method.livemode !== this.liveMode ||
        method.type !== "card" ||
        !/^[a-z_]{2,30}$/.test(card?.brand || "") ||
        !/^\d{4}$/.test(card?.last4 || "") ||
        !Number.isInteger(card.exp_month) ||
        card.exp_month < 1 ||
        card.exp_month > 12 ||
        !Number.isInteger(card.exp_year) ||
        card.exp_year < 2000 ||
        card.exp_year > 2200
      )
        fail(502, "Stripe did not confirm the expected payment method.");
      return {
        brand: card.brand,
        last4: card.last4,
        expMonth: card.exp_month,
        expYear: card.exp_year,
      };
    });
  }
  async accountSetup(customer, requestKey) {
    const value = await this.api("checkout/sessions", {
      mode: "setup", customer, currency:"usd",
      billing_address_collection: "required",
      "payment_method_data[allow_redisplay]": "always",
      "metadata[dcb_account_payment_setup]": "1",
      "managed_payments[enabled]": "false",
      "allowed_payment_method_types[0]": "card",
      "setup_intent_data[metadata][dcb_account_setup]": requestKey,
      success_url: this.origin + "/workspace/account?payment_method=return",
      cancel_url: this.origin + "/workspace/account?payment_method=canceled",
    }, "dcb-save-card-" + customer + "-" + requestKey);
    if (value.customer !== customer || value.mode !== "setup" || value.livemode !== this.liveMode || !this.validSessionId(value.id))
      fail(502, "Stripe did not confirm the secure payment method form.");
    checkoutUrl(value.url, this.liveMode);
    if(new URL(value.url).pathname.split("/").pop() !== value.id) fail(502,"Stripe returned a mismatched setup link.");
    return value.url;
  }
  async accountPortal(customer) {
    const value = await this.api(
      "billing_portal/sessions",
      {
        customer,
        return_url: this.origin + "/workspace/account",
        "flow_data[type]": "payment_method_update",
      },
      "dcb-portal-" + randomUUID(),
    );
    let url;
    try {
      url = new URL(value.url);
    } catch {}
    if (
      value.customer !== customer ||
      value.livemode !== this.liveMode ||
      !url ||
      url.protocol !== "https:" ||
      url.hostname !== "billing.stripe.com" ||
      url.username ||
      url.password ||
      url.port ||
      url.hash ||
      !/^\/p\/session(?:\/[^/]+)?$/.test(url.pathname) ||
      value.url.length > 8192
    )
      fail(502, "Stripe did not provide a secure account management address.");
    return value.url;
  }
  session(id) {
    if (!this.validSessionId(id)) fail(422, "Invalid checkout reference.");
    return this.api("checkout/sessions/" + id + "?expand%5B%5D=line_items");
  }
  verify(raw, header, now = Date.now()) {
    if (!this.configured) fail(503, "Stripe webhook is not configured.");
    if (typeof header !== "string" || header.length > 2000)
      fail(400, "Invalid Stripe signature.");
    const fields = header.split(",").map((part) => part.trim().split("="));
    const times = fields.filter(([key]) => key === "t").map(([, v]) => v);
    const signatures = fields.filter(([key]) => key === "v1").map(([, v]) => v);
    if (
      times.length !== 1 ||
      !/^\d{10}$/.test(times[0]) ||
      Math.abs(now / 1000 - Number(times[0])) > 300 ||
      signatures.length < 1 ||
      signatures.length > 8
    )
      fail(400, "Invalid Stripe signature.");
    const digest = createHmac("sha256", this.webhookSecret)
      .update(times[0] + ".")
      .update(raw)
      .digest();
    if (
      !signatures.some(
        (s) =>
          /^[a-f0-9]{64}$/.test(s) &&
          timingSafeEqual(digest, Buffer.from(s, "hex")),
      )
    )
      fail(400, "Invalid Stripe signature.");
    let event;
    try {
      event = JSON.parse(raw.toString("utf8"));
    } catch {
      fail(400, "Invalid Stripe event.");
    }
    if (
      event.livemode !== this.liveMode ||
      !/^evt_[A-Za-z0-9_]{3,240}$/.test(event.id) ||
      typeof event.type !== "string" ||
      event.type.length > 100 ||
      !event.data?.object
    )
      fail(
        400,
        "Only valid Stripe events from this payment environment are accepted.",
      );
    return event;
  }
}
