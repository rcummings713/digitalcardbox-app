import { createHmac } from "node:crypto";
export const webhookSecret = "whsec_checkout_fixture_secret";
export const priceIds = {
  "premium-card": "price_card_test",
  "event-book": "price_book_test",
};
export function stripeFixture({ liveMode = false, cardPriceMinor = 499 } = {}) {
  const sessions = new Map(),
    refunds = new Map(),
    disputes = new Map(),
    coupons = new Map(),
    calls = [];
  const amounts = {
    price_card_test: cardPriceMinor,
    price_book_test: 1499,
    price_small_test: 1500,
    price_medium_test: 3000,
    price_large_test: 7900,
  };
  const webhooks = [
    {
      id: "we_fixture",
      livemode: liveMode,
      status: "enabled",
      api_version: "2026-10-28.endive",
      url: "http://localhost:4175/api/billing/stripe/webhook",
      enabled_events: [
        "checkout.session.completed",
        "checkout.session.async_payment_succeeded",
        "checkout.session.async_payment_failed",
        "checkout.session.expired",
        "refund.created",
        "refund.updated",
        "refund.failed",
        "charge.dispute.created",
      ],
    },
  ];
  let serial = 0;
  const fetcher = async (url, init = {}) => {
    calls.push({ url, method: init.method || "GET", body: init.body });
    const path = new URL(url).pathname.replace("/v1/", "");
    let result;
    if (path.startsWith("prices/")) {
      const id = path.slice(7);
      result = {
        id,
        active: true,
        livemode: liveMode,
        currency: "usd",
        unit_amount: amounts[id],
        recurring: null,
        type: "one_time",
      };
    } else if (path === "customers" && init.method === "POST") {
      result = { id: "cus_fixture" + (++serial), livemode: liveMode };
    } else if (path === "coupons") {
      const params = new URLSearchParams(init.body);
      const id = init.headers["Idempotency-Key"];
      result = { id, amount_off: Number(params.get("amount_off")), currency: "usd", livemode: liveMode };
      coupons.set(id, result);
    } else if (path === "webhook_endpoints")
      result = { data: webhooks, has_more: false };
    else if (path === "checkout/sessions" && init.method === "POST") {
      const params = new URLSearchParams(init.body),
        key = init.headers["Idempotency-Key"];
      // Owner's sandbox defaults to Managed Payments; this fixed-total test
      // integration explicitly uses standard Checkout instead.
      if (params.get("managed_payments[enabled]") !== "false")
        return Response.json(
          {
            error: {
              message:
                "Managed Payments must be explicitly disabled for this sandbox integration",
            },
          },
          { status: 400 },
        );
      // Endive rejects the old request field (it is response-only now).
      if (params.has("payment_method_types[0]"))
        return Response.json(
          {
            error: { message: "payment_method_types is unsupported on Endive" },
          },
          { status: 400 },
        );
      if (params.get("allowed_payment_method_types[0]") !== "card")
        return Response.json(
          {
            error: {
              message:
                "The test checkout must retain its supported card method",
            },
          },
          { status: 400 },
        );
      const methods = [...params.entries()]
        .filter(([name]) => name.startsWith("allowed_payment_method_types["))
        .map(([, method]) => method);
      if (methods.some((method) => !["card", "amazon_pay"].includes(method)) ||
          methods.length > 2 || new Set(methods).size !== methods.length)
        return Response.json(
          { error: { message: "Only card wallets and optional Amazon Pay are supported" } },
          { status: 400 },
        );
      result = [...sessions.values()].find((row) => row.retryKey === key);
      if (!result) {
        const id =
            "cs_" +
            (liveMode ? "live" : "test") +
            "_review" +
            (++serial).toString().padStart(5, "0"),
          quantity = Number(params.get("line_items[0][quantity]")),
          price = params.get("line_items[0][price]"),
          discount = coupons.get(params.get("discounts[0][coupon]"))?.amount_off || 0;
        result = {
          id,
          livemode: liveMode,
          mode: "payment",
          status: "open",
          payment_status: "unpaid",
          payment_intent: null,
          payment_method_types: methods,
          amount_subtotal: quantity * amounts[price],
          amount_total: quantity * amounts[price] - discount,
          total_details: { amount_discount: discount },
          currency: "usd",
          url: "https://checkout.stripe.com/c/pay/" + id,
          client_reference_id: params.get("client_reference_id"),
          ...(params.has("customer") ? {customer: params.get("customer")} : {}),
          retryKey: key,
          metadata: {
            dcb_order_id: params.get("metadata[dcb_order_id]"),
            dcb_attempt_id: params.get("metadata[dcb_attempt_id]"),
          },
          line_items: {
            has_more: false,
            data: [
              {
                quantity,
                amount_total: quantity * amounts[price] - discount,
                price: { id: price, unit_amount: amounts[price] },
              },
            ],
          },
        };
        sessions.set(id, result);
      }
    } else if (path.endsWith("/expire")) {
      result = sessions.get(path.split("/")[2]);
      if (result.status !== "open") return Response.json({error:"closed"},{status:400});
      result.status="expired";
    } else if (path === "refunds" && init.method === "POST") {
      const q=new URLSearchParams(init.body);
      const id="re_fixture_"+(++serial);
      result={id,payment_intent:q.get("payment_intent"),amount:Number(q.get("amount")),currency:"usd",status:"succeeded"};
      refunds.set(id,result);
    } else if (path.startsWith("checkout/sessions/"))
      result = sessions.get(path.slice(18));
    else if (path.startsWith("refunds/")) result = refunds.get(path.slice(8));
    else if (path.startsWith("disputes/")) result = disputes.get(path.slice(9));
    else if (path.startsWith("payment_intents/")) {
      const row = [...sessions.values()].find(
        (s) => s.payment_intent === path.slice(16),
      );
      if (row) result = { id: row.payment_intent, metadata: row.metadata };
    }
    return Response.json(result || { error: "fixture not found" }, {
      status: result ? 200 : 404,
    });
  };
  function pay(id = [...sessions.keys()][0]) {
    const row = sessions.get(id);
    if (row.status==="expired") throw new Error("Checkout expired");
    row.payment_status = row.amount_total === 0 ? "no_payment_required" : "paid";
    row.status = "complete";
    row.payment_intent = row.amount_total === 0 ? null : "pi_" + id;
    return row;
  }
  async function webhook(
    base,
    type,
    object,
    {
      id = "evt_" + (++serial).toString().padStart(6, "0"),
      stamp = Math.floor(Date.now() / 1000),
      secret = webhookSecret,
      live = liveMode,
    } = {},
  ) {
    const raw = JSON.stringify({ id, type, livemode: live, data: { object } });
    const signature = createHmac("sha256", secret)
      .update(stamp + "." + raw)
      .digest("hex");
    const response = await fetch(base + "/api/billing/stripe/webhook", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "stripe-signature": "t=" + stamp + ",v1=" + signature,
      },
      body: raw,
    });
    return { status: response.status, data: await response.json() };
  }
  return {
    fetcher,
    webhooks,
    sessions,
    refunds,
    disputes,
    calls,
    pay,
    webhook,
    options: {
      enabled: true,
      liveMode,
      secretKey: liveMode
        ? "sk_live_checkout_fixture"
        : "sk_test_checkout_fixture",
      webhookSecret,
      returnOrigin: liveMode ? "https://digitalcardbox.production.example" : "http://localhost:4175",
      priceIds,
    },
  };
}
