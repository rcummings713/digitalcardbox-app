import test from "node:test";
import assert from "node:assert/strict";
import { StripeProvider, checkoutUrl } from "../stripe-provider.mjs";
import { BillingService } from "../billing-service.mjs";
import { setup, invitation, card, Agent } from "./helpers.mjs";
import { stripeFixture } from "./billing-fixture.mjs";
import { SqliteReviewRepository } from "../adapters/sqlite.mjs";
import { billingOptions } from "../billing-options.mjs";

test("hosted Stripe checkout keeps card wallets and enables Amazon Pay only after explicit configuration", async () => {
  for (const enabled of [false, true]) {
    const stripe = stripeFixture();
    const provider = new StripeProvider({ ...stripe.options, fetcher: stripe.fetcher, amazonPayEnabled: enabled });
    await provider.create({ id: "test-wallet-order", price_id: stripe.options.priceIds["premium-card"], amount_minor: 499 }, { id: "test-wallet-attempt" });
    const params = new URLSearchParams(stripe.calls.find((call) => call.method === "POST").body);
    assert.equal(params.get("allowed_payment_method_types[0]"), "card");
    assert.equal(params.get("allowed_payment_method_types[1]"), enabled ? "amazon_pay" : null);
    assert.equal(params.has("allowed_payment_method_types[2]"), false);
    assert.equal(params.has("payment_method_types[0]"), false);
  }
  const options = billingOptions({ STRIPE_AMAZON_PAY_ENABLED: "true", PAYPAL_ENVIRONMENT: "sandbox", BILLING_RETURN_ORIGIN: "https://example.com" });
  assert.equal(options.amazonPayEnabled, true);
  assert.equal(options.paypal.environment, "sandbox");
  assert.equal(options.paypal.returnOrigin, "https://example.com");
});
async function ready(t, overrides = {}) {
  const stripe = stripeFixture();
  const f = await setup(t, {
    billingOptions: {
      ...stripe.options,
      fetcher: stripe.fetcher,
      ...overrides,
    },
  });
  const inv = await invitation(f);
  const sent = await f.guest.call(inv.path + "/cards", "POST", card());
  assert.equal(sent.status, 201);
  return {
    ...f,
    ...inv,
    dbPath: f.path,
    stripe,
    cardId: sent.data.entry.id,
    billingPath: inv.path + "/billing",
  };
}
async function quote(f, key = "purchase-reference-1") {
  const result = await f.guest.call(f.billingPath + "/quotes", "POST", {
    product: "premium-card",
    cardId: f.cardId,
    requestKey: key,
  });
  assert.equal(result.status, 201, JSON.stringify(result.data));
  return result.data.order;
}
async function checkout(f, order) {
  const value = await f.guest.call(
    f.billingPath + "/orders/" + order.id + "/checkout",
    "POST",
    {},
  );
  assert.equal(value.status, 200, JSON.stringify(value.data));
  return value;
}
test("test-only checkout is unavailable without private setup or with live keys; free submission still works", async (t) => {
  for (const options of [{}, { secretKey: "sk_live_not_allowed" }]) {
    const f = await ready(t, {
      ...options,
      ...(Object.keys(options).length ? {} : { secretKey: "" }),
    });
    const result = await f.guest.call(f.billingPath + "/quotes", "POST", {
      product: "premium-card",
      cardId: f.cardId,
      requestKey: "setup-unavailable-1",
    });
    assert.equal(result.status, 503);
    assert.equal(f.stripe.calls.length, 0);
    assert.ok(f.repo.one("SELECT id FROM cards WHERE id=?", f.cardId));
  }
});
test("buyer scope, CSRF, server prices, immutable references and provider-only destinations protect checkout", async (t) => {
  const f = await ready(t);
  assert.equal(
    (
      await f.guest.call(
        f.billingPath + "/quotes",
        "POST",
        {},
        { origin: "https://evil.invalid" },
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await f.guest.call(
        f.billingPath + "/quotes",
        "POST",
        {},
        { "x-csrf-token": "wrong" },
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await f.guest.call(f.billingPath + "/quotes", "POST", {
        product: "premium-card",
        cardId: f.cardId,
        requestKey: "tamper-price-1",
        amount: 1,
      })
    ).status,
    422,
  );
  const other = new Agent(f.base);
  await other.call(f.path);
  assert.equal(
    (
      await other.call(f.billingPath + "/quotes", "POST", {
        product: "premium-card",
        cardId: f.cardId,
        requestKey: "another-guest-1",
      })
    ).status,
    409,
  );
  const order = await quote(f);
  assert.equal(order.amountMinor, 499);
  assert.equal(
    (await other.call(f.billingPath + "/orders/" + order.id)).status,
    404,
  );
  assert.equal(
    (await f.host.call("/api/billing/orders/" + order.id)).status,
    404,
  );
  assert.equal(
    (
      await f.guest.call(f.billingPath + "/quotes", "POST", {
        product: "premium-card",
        cardId: "other",
        requestKey: "purchase-reference-1",
      })
    ).status,
    409,
  );
  const a = await checkout(f, order),
    b = await checkout(f, order);
  assert.equal(a.data.url, b.data.url);
  assert.equal(f.stripe.sessions.size, 1);
  const body = f.stripe.calls.find((call) => call.method === "POST").body;
  assert.ok(!body.includes(f.event.token));
  assert.ok(!body.includes(encodeURIComponent(card().note)));
  assert.equal(
    f.repo.one("SELECT count(*) AS n FROM billing_payment_attempts").n,
    1,
  );
  assert.equal(
    (await f.guest.call(f.billingPath + "/access/" + f.cardId)).data.active,
    false,
  );
});
test("return-page polling cannot claim payment; verified Stripe payment grants once and survives repository reopen", async (t) => {
  const f = await ready(t);
  const order = await quote(f);
  await checkout(f, order);
  const before = await f.guest.call(f.billingPath + "/orders/" + order.id);
  assert.equal(before.data.order.entitled, false);
  assert.equal(
    (
      await f.stripe.webhook(
        f.base,
        "checkout.session.completed",
        [...f.stripe.sessions.values()][0],
      )
    ).status,
    200,
  );
  assert.equal(
    f.repo.one("SELECT count(*) AS n FROM billing_entitlements").n,
    0,
  );
  const session = f.stripe.pay();
  assert.equal(
    (
      await f.stripe.webhook(f.base, "checkout.session.completed", session, {
        id: "evt_paid_repeat",
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await f.stripe.webhook(f.base, "checkout.session.completed", session, {
        id: "evt_paid_repeat",
      })
    ).data.repeated,
    true,
  );
  assert.equal(
    (await f.guest.call(f.billingPath + "/orders/" + order.id)).data.order
      .entitled,
    true,
  );
  assert.equal(
    (await f.guest.call(f.billingPath + "/access/" + f.cardId)).data.card
      .premium,
    true,
  );
  assert.equal(
    f.repo.one("SELECT count(*) AS n FROM billing_entitlements").n,
    1,
  );
  const repo = new SqliteReviewRepository(f.dbPath);
  const billing = new BillingService(repo);
  assert.ok(billing.records.entitlement("premium-card", f.cardId));
  repo.close();
  assert.equal(f.repo.one("SELECT count(*) AS n FROM gift_intents").n, 0);
});
test("forged/stale/live events and price mismatches cannot unlock a product", async (t) => {
  const f = await ready(t);
  const order = await quote(f);
  await checkout(f, order);
  const session = f.stripe.pay();
  assert.equal(
    (
      await f.stripe.webhook(f.base, "checkout.session.completed", session, {
        secret: "wrong",
        id: "evt_forged",
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await f.stripe.webhook(f.base, "checkout.session.completed", session, {
        stamp: 1_000_000_000,
        id: "evt_stale",
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await f.stripe.webhook(f.base, "checkout.session.completed", session, {
        live: true,
        id: "evt_live",
      })
    ).status,
    400,
  );
  session.amount_total = 1;
  assert.equal(
    (
      await f.stripe.webhook(f.base, "checkout.session.completed", session, {
        id: "evt_wrong_price",
      })
    ).status,
    409,
  );
  assert.equal(
    f.repo.one("SELECT count(*) AS n FROM billing_entitlements").n,
    0,
  );
  assert.equal(
    f.repo.one(
      "SELECT count(*) AS n FROM billing_provider_events WHERE provider_event_id='evt_wrong_price'",
    ).n,
    0,
  );
});
test("successful partial/full refunds and disputes retain history, revoke only the paid upgrade, and ignore late payment replay", async (t) => {
  const f = await ready(t);
  const order = await quote(f);
  await checkout(f, order);
  const session = f.stripe.pay();
  await f.stripe.webhook(f.base, "checkout.session.completed", session);
  const r = {
    id: "re_first",
    payment_intent: session.payment_intent,
    object: "refund",
    currency: "usd",
    amount: 200,
    status: "pending",
  };
  f.stripe.refunds.set(r.id, r);
  await f.stripe.webhook(f.base, "refund.created", r);
  assert.equal(
    (await f.guest.call(f.billingPath + "/orders/" + order.id)).data.order
      .refundedMinor,
    0,
  );
  r.status = "succeeded";
  await f.stripe.webhook(f.base, "refund.updated", r);
  assert.equal(
    (await f.guest.call(f.billingPath + "/orders/" + order.id)).data.order
      .entitled,
    true,
  );
  const full = { ...r, id: "re_rest", amount: 299 };
  f.stripe.refunds.set(full.id, full);
  await f.stripe.webhook(f.base, "refund.created", full);
  await f.stripe.webhook(f.base, "refund.updated", full);
  await f.stripe.webhook(f.base, "checkout.session.completed", session);
  const final = (await f.guest.call(f.billingPath + "/orders/" + order.id)).data
    .order;
  assert.equal(final.status, "refunded");
  assert.equal(final.entitled, false);
  assert.equal(final.refundedMinor, 499);
  assert.equal(
    f.repo.one("SELECT note FROM cards WHERE id=?", f.cardId).note,
    card().note,
  );
  assert.equal(f.repo.one("SELECT count(*) AS n FROM billing_refunds").n, 2);
});
test("books quote frozen eligible membership, never client prices; finalization, cross-event constraints and current moderation protect paid downloads", async (t) => {
  const f = await ready(t, { allowEarlyBooks: true });
  const input = {
    product: "event-book",
    eventId: f.event.id,
    requestKey: "book-order-1",
  };
  assert.equal(
    (await f.host.call("/api/billing/quotes", "POST", input)).status,
    409,
  );
  const order = (
    await f.host.call("/api/billing/quotes", "POST", {
      ...input,
      preview: true,
    })
  ).data.order;
  assert.equal(order.amountMinor, 1499);
  assert.equal(
    order.snapshot.included_count,
    f.repo.bookCards(f.event.id).length,
  );
  assert.equal(
    (await f.other.call("/api/billing/orders/" + order.id)).status,
    401,
  );
  await f.host.call(
    "/api/billing/orders/" + order.id + "/checkout",
    "POST",
    {},
  );
  await f.stripe.webhook(f.base, "checkout.session.completed", f.stripe.pay());
  const before = await f.host.call("/api/billing/orders/" + order.id + "/book");
  assert.equal(before.status, 200);
  await f.guest.call(f.path + "/cards", "POST", card("later-card-reference"));
  assert.equal(
    (await f.host.call("/api/billing/orders/" + order.id + "/book")).data
      .entries.length,
    before.data.entries.length,
  );
  await f.host.call("/api/host/cards/" + f.cardId, "PATCH", { action: "hide" });
  assert.ok(
    !(
      await f.host.call("/api/billing/orders/" + order.id + "/book")
    ).data.entries.some((entry) => entry.id === f.cardId),
  );
  assert.equal(
    f.repo.one(
      "SELECT included_count FROM book_snapshots WHERE id=(SELECT snapshot_id FROM billing_order_items WHERE order_id=?)",
      order.id,
    ).included_count,
    order.snapshot.included_count,
  );
  assert.deepEqual(f.repo.all("PRAGMA foreign_key_check"), []);
});
test("paid book exports require recent authentication without weakening buyer scope or changing entitlements", async (t) => {
  const f = await ready(t, { allowEarlyBooks: true });
  const quoted = await f.host.call("/api/billing/quotes", "POST", {
    product: "event-book",
    eventId: f.event.id,
    requestKey: "fresh-paid-book-export-1",
    preview: true,
  });
  assert.equal(quoted.status, 201);
  const order = quoted.data.order;
  assert.equal(
    (
      await f.host.call(
        "/api/billing/orders/" + order.id + "/checkout",
        "POST",
        {},
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await f.stripe.webhook(
        f.base,
        "checkout.session.completed",
        f.stripe.pay(),
      )
    ).status,
    200,
  );
  const path = "/api/billing/orders/" + order.id + "/book";
  f.repo.run(
    "UPDATE host_sessions SET authenticated_at='2000-01-01T00:00:00Z'",
  );
  const stale = await f.host.call(path);
  assert.equal(stale.status, 401);
  assert.equal(stale.data.error.code, "reauthentication_required");
  assert.ok(!("entries" in stale.data));
  assert.equal(
    (await f.host.call("/api/billing/orders/" + order.id)).data.order.entitled,
    true,
  );
  await f.other.login("other@digitalcardbox.test");
  assert.equal((await f.other.call(path)).status, 404);
  assert.equal(
    (
      await f.host.call("/api/auth/reauthenticate", "POST", {
        password: "CardBoxReview!2026",
      })
    ).status,
    200,
  );
  const restored = await f.host.call(path);
  assert.equal(restored.status, 200);
  assert.ok(restored.data.entries.some((entry) => entry.id === f.cardId));
  const audit = f.repo.all(
    "SELECT action FROM audit WHERE event_id=?",
    f.event.id,
  );
  assert.ok(
    audit.some((row) => row.action === "Private paid book export requested."),
  );
  assert.ok(!JSON.stringify(audit).includes(card().note));
});
test("operator pause blocks new provider sessions while signed payments still settle and private billing stays operator-only", async (t) => {
  const f = await ready(t);
  const order = await quote(f);
  await checkout(f, order);
  assert.equal((await f.host.call("/api/admin/billing")).status, 403);
  await f.operator.login("operator@digitalcardbox.test");
  assert.equal(
    (await f.operator.call("/api/admin/billing", "PATCH", { enabled: false }))
      .status,
    200,
  );
  assert.equal(
    (
      await f.guest.call(
        f.billingPath + "/orders/" + order.id + "/checkout",
        "POST",
        {},
      )
    ).status,
    503,
  );
  assert.equal(
    (
      await f.stripe.webhook(
        f.base,
        "checkout.session.completed",
        f.stripe.pay(),
      )
    ).status,
    200,
  );
  assert.equal(
    (await f.guest.call(f.billingPath + "/orders/" + order.id)).data.order
      .entitled,
    true,
  );
});

test("provider creation uncertainty retries one durable attempt and Stripe idempotency key without duplicate checkout", async (t) => {
  const f = await ready(t);
  const order = await quote(f);
  const actual = f.billing.provider.fetcher;
  let loseResponse = true;
  f.billing.provider.fetcher = async (url, init) => {
    const response = await actual(url, init);
    if (init.method === "POST" && loseResponse) {
      loseResponse = false;
      throw new Error("response lost after provider commit");
    }
    return response;
  };
  const failed = await f.guest.call(
    f.billingPath + "/orders/" + order.id + "/checkout",
    "POST",
    {},
  );
  assert.equal(failed.status, 503);
  assert.equal(f.stripe.sessions.size, 1);
  await checkout(f, order);
  assert.equal(f.stripe.sessions.size, 1);
  assert.equal(
    f.repo.one("SELECT count(*) AS n FROM billing_payment_attempts").n,
    1,
  );
  const ids = [...f.stripe.sessions.values()];
  assert.ok(ids[0].retryKey.startsWith("dcb-checkout-"));
});
test("server retrieval recovers a missed webhook; expired sessions retry with a new bounded attempt", async (t) => {
  const f = await ready(t);
  const order = await quote(f);
  await checkout(f, order);
  const session = [...f.stripe.sessions.values()][0];
  session.status = "expired";
  const expired = await f.guest.call(f.billingPath + "/orders/" + order.id);
  assert.equal(expired.data.order.status, "expired");
  await checkout(f, order);
  assert.equal(f.stripe.sessions.size, 2);
  await f.stripe.webhook(f.base, "checkout.session.expired", session);
  assert.equal(
    (await f.guest.call(f.billingPath + "/orders/" + order.id)).data.order
      .status,
    "pending",
  );
  const current = [...f.stripe.sessions.keys()][1];
  f.stripe.pay(current);
  const result = await f.guest.call(f.billingPath + "/orders/" + order.id);
  assert.equal(result.data.order.entitled, true);
  assert.equal(
    f.repo.one(
      "SELECT count(*) AS n FROM billing_provider_events WHERE type='checkout.session.completed'",
    ).n,
    0,
  );
});
test("refund before the paid webhook and dispute both prevent a late paid event from restoring access", async (t) => {
  for (const resource of ["refund", "dispute"]) {
    const f = await ready(t);
    const order = await quote(f);
    await checkout(f, order);
    const session = f.stripe.pay();
    const state = {
      id: resource === "refund" ? "re_early" : "dp_early",
      payment_intent: session.payment_intent,
      livemode: false,
      currency: "usd",
      amount: 499,
      status: "succeeded",
    };
    (resource === "refund" ? f.stripe.refunds : f.stripe.disputes).set(
      state.id,
      state,
    );
    assert.equal(
      (
        await f.stripe.webhook(
          f.base,
          resource === "refund" ? "refund.created" : "charge.dispute.created",
          state,
        )
      ).status,
      200,
    );
    await f.stripe.webhook(f.base, "checkout.session.completed", session);
    const final = (await f.guest.call(f.billingPath + "/orders/" + order.id))
      .data.order;
    assert.equal(final.entitled, false);
    assert.equal(final.status, resource === "refund" ? "refunded" : "disputed");
  }
});
test("book quotes use one flat price across the former thresholds and preserve membership", async (t) => {
  for (const count of [99, 100, 299, 300, 501]) {
    const f = await ready(t, { allowEarlyBooks: true });
    const initial = f.repo.bookCards(f.event.id).length;
    f.repo.transaction(() => {
      for (let i = initial; i < count; i++)
        f.repo.run(
          `INSERT INTO cards(id,event_id,guest_id,request_key,name,note,style,gif,consent,created_at)
        SELECT ?,event_id,guest_id,?,name,note,style,gif,consent,created_at FROM cards WHERE id=?`,
          "flat-card-" + i,
          "flat-reference-" + i,
          f.cardId,
        );
    });
    const result = await f.host.call("/api/billing/quotes", "POST", {
      product: "event-book",
      eventId: f.event.id,
      requestKey: "flat-test-order",
      preview: true,
    });
    assert.equal(result.status, 201);
    assert.equal(result.data.order.amountMinor, 1499);
    assert.equal(f.billing.records.order(result.data.order.id).price_id, "price_book_test");
    assert.equal(result.data.order.snapshot.included_count, count);
    const again = await f.host.call("/api/billing/quotes", "POST", {
      product: "event-book",
      eventId: f.event.id,
      requestKey: "flat-second-order",
      preview: true,
    });
    assert.equal(again.data.order.id, result.data.order.id);
  }
});
test("parallel duplicate events grant exactly once and a wrong configured provider price fails closed", async (t) => {
  const f = await ready(t);
  const order = await quote(f);
  await checkout(f, order);
  const session = f.stripe.pay();
  const responses = await Promise.all(
    Array.from({ length: 4 }, () =>
      f.stripe.webhook(f.base, "checkout.session.completed", session, {
        id: "evt_parallel_one",
      }),
    ),
  );
  assert.ok(responses.every((r) => r.status === 200));
  assert.equal(
    f.repo.one("SELECT count(*) AS n FROM billing_provider_events").n,
    1,
  );
  assert.equal(
    f.repo.one("SELECT count(*) AS n FROM billing_entitlements").n,
    1,
  );
  const other = await ready(t);
  const bad = await quote(other);
  const actual = other.billing.provider.fetcher;
  other.billing.provider.fetcher = async (url, init) =>
    url.includes("/prices/")
      ? Response.json({
          id: "price_card_test",
          active: true,
          livemode: false,
          currency: "usd",
          unit_amount: 1,
          recurring: null,
        })
      : actual(url, init);
  assert.equal(
    (
      await other.guest.call(
        other.billingPath + "/orders/" + bad.id + "/checkout",
        "POST",
        {},
      )
    ).status,
    503,
  );
  assert.equal(other.stripe.sessions.size, 0);
});

test("unmapped refund during uncertain creation retries instead of permanently acknowledging lost reconciliation", async (t) => {
  const f = await ready(t);
  const order = await quote(f);
  const actual = f.billing.provider.fetcher;
  f.billing.provider.fetcher = async (url, init) => {
    const response = await actual(url, init);
    if (init.method === "POST") throw new Error("lost response");
    return response;
  };
  assert.equal(
    (
      await f.guest.call(
        f.billingPath + "/orders/" + order.id + "/checkout",
        "POST",
        {},
      )
    ).status,
    503,
  );
  const session = f.stripe.pay();
  const refund = {
    id: "re_uncertain",
    payment_intent: session.payment_intent,
    livemode: false,
    currency: "usd",
    amount: 499,
    status: "succeeded",
  };
  f.stripe.refunds.set(refund.id, refund);
  assert.equal(
    (
      await f.stripe.webhook(f.base, "refund.created", refund, {
        id: "evt_retry_refund",
      })
    ).status,
    503,
  );
  assert.equal(
    f.repo.one("SELECT count(*) AS n FROM billing_provider_events").n,
    0,
  );
  f.billing.provider.fetcher = actual;
  await checkout(f, order);
  assert.equal(
    (
      await f.stripe.webhook(f.base, "refund.created", refund, {
        id: "evt_retry_refund",
      })
    ).status,
    200,
  );
  await f.stripe.webhook(f.base, "checkout.session.completed", session);
  assert.equal(
    (await f.guest.call(f.billingPath + "/orders/" + order.id)).data.order
      .entitled,
    false,
  );
});
test("expired contribution windows block new premium purchases and stale creating attempts require review", async (t) => {
  const f = await ready(t);
  const order = await quote(f);
  f.repo.run("UPDATE events SET date='2025-01-01' WHERE id=?", f.event.id);
  assert.equal(
    (
      await f.guest.call(
        f.billingPath + "/orders/" + order.id + "/checkout",
        "POST",
        {},
      )
    ).status,
    409,
  );
  const other = await ready(t);
  const second = await quote(other);
  other.billing.records.newAttempt(second.id);
  other.repo.run(
    "UPDATE billing_payment_attempts SET created_at='2026-10-16T00:00:00Z' WHERE order_id=?",
    second.id,
  );
  assert.equal(
    (
      await other.guest.call(
        other.billingPath + "/orders/" + second.id + "/checkout",
        "POST",
        {},
      )
    ).status,
    409,
  );
  assert.equal(other.stripe.sessions.size, 0);
});

test("operator setup inspection verifies both catalog prices and endpoint settings without creating payments or revealing keys", async (t) => {
  const f = await ready(t);
  assert.equal((await f.other.call("/api/admin/billing/check")).status, 401);
  await f.host.login();
  assert.equal((await f.host.call("/api/admin/billing/check")).status, 403);
  assert.equal(f.stripe.calls.length, 0);
  await f.operator.login("operator@digitalcardbox.test");
  const result = await f.operator.call("/api/admin/billing/check");
  assert.equal(result.status, 200);
  assert.equal(result.data.pricingVerified, true);
  assert.equal(result.data.webhook.settingsVerified, true);
  assert.equal(result.data.webhookDeliveryVerified, false);
  assert.equal(result.data.completedTestPaymentCount, 0);
  assert.deepEqual(
    result.data.prices.map((p) => p.actualMinor),
    [499, 1499],
  );
  assert.ok(f.stripe.calls.every((c) => c.method === "GET"));
  assert.equal(f.stripe.sessions.size, 0);
  assert.ok(!JSON.stringify(result.data).includes("sk_test_"));
  assert.ok(!JSON.stringify(result.data).includes("whsec_"));
});
test("setup inspection flags incorrect amount/currency/recurrence/mode and wrong endpoint selection", async (t) => {
  const f = await ready(t);
  await f.operator.login("operator@digitalcardbox.test");
  const actual = f.billing.provider.fetcher;
  for (const delta of [
    { unit_amount: 1 },
    { currency: "eur" },
    { recurring: { interval: "month" }, type: "recurring" },
    { livemode: true },
    { active: false },
  ]) {
    f.billing.provider.fetcher = async (url, init) => {
      const response = await actual(url, init);
      return url.includes("/prices/")
        ? Response.json({ ...(await response.json()), ...delta })
        : response;
    };
    const value = (await f.operator.call("/api/admin/billing/check")).data;
    assert.equal(value.pricingVerified, false);
    assert.ok(value.prices.every((p) => !p.verified));
  }
  f.billing.provider.fetcher = actual;
  f.stripe.webhooks[0].enabled_events = ["checkout.session.completed"];
  let value = (await f.operator.call("/api/admin/billing/check")).data;
  assert.equal(value.webhook.settingsVerified, false);
  assert.equal(value.webhook.missingEvents.length, 7);
  f.stripe.webhooks[0].url =
    "https://different.invalid/api/billing/stripe/webhook";
  value = (await f.operator.call("/api/admin/billing/check")).data;
  assert.equal(value.webhook.status, "missing");
  assert.equal(f.stripe.sessions.size, 0);
});
test("setup inspection keeps delivery proof separate and reports unavailable provider permissions honestly", async (t) => {
  const f = await ready(t);
  await f.operator.login("operator@digitalcardbox.test");
  const actual = f.billing.provider.fetcher;
  f.billing.provider.fetcher = async (url, init) =>
    url.includes("/webhook_endpoints")
      ? Response.json({}, { status: 403 })
      : actual(url, init);
  let value = (await f.operator.call("/api/admin/billing/check")).data;
  assert.equal(value.pricingVerified, true);
  assert.equal(value.webhook.status, "unverified");
  assert.equal(value.webhookDeliveryVerified, false);
  f.billing.provider.fetcher = actual;
  const order = await quote(f);
  await checkout(f, order);
  const event = [...f.stripe.sessions.values()][0];
  event.status = "expired";
  assert.equal(
    (await f.stripe.webhook(f.base, "checkout.session.expired", event)).status,
    200,
  );
  value = (await f.operator.call("/api/admin/billing/check")).data;
  assert.equal(value.webhookDeliveryVerified, true);
  assert.equal(value.latestVerifiedWebhook.type, "checkout.session.expired");
  assert.equal(value.completedTestPaymentCount, 0);
});

test("operator inspection reports safe Stripe access categories with redacted operator hints", async (t) => {
  const f = await ready(t);
  await f.operator.login("operator@digitalcardbox.test");
  for (const [status, message, reason] of [
    [
      401,
      "Invalid API Key provided: sk_test_PRIVATE",
      "stripe_authentication_failed",
    ],
    [403, "Not permitted sk_test_PRIVATE", "stripe_permission_denied"],
    [
      404,
      "Missing price for customer@example.invalid",
      "stripe_resource_missing",
    ],
    [
      400,
      "Invalid Stripe API version: invalid-version",
      "stripe_api_version_unsupported",
    ],
  ]) {
    f.billing.provider.fetcher = async () =>
      Response.json({ error: { message } }, { status });
    const result = await f.operator.call("/api/admin/billing/check");
    assert.equal(result.status, 200);
    assert.ok(result.data.prices.every((p) => p.reason === reason));
    assert.equal(result.data.webhook.reason, reason);
    assert.equal(result.data.lastProviderFailure.httpStatus, status);
    assert.ok(!JSON.stringify(result.data).includes("sk_test_PRIVATE"));
    assert.ok(
      !JSON.stringify(result.data).includes("customer@example.invalid"),
    );
  }
});

test("default Stripe transport preserves the runtime global fetch receiver", async (t) => {
  const original = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = original;
  });
  let called = false;
  globalThis.fetch = function (url, options) {
    assert.equal(this, globalThis, "Runtime fetch received the wrong receiver");
    called = true;
    assert.equal(url, "https://api.stripe.com/v1/prices/price_fixture");
    assert.equal(options.method, "GET");
    return Promise.resolve(Response.json({ id: "price_fixture" }));
  };
  const provider = new StripeProvider({
    secretKey: "sk_test_receiver_fixture",
    webhookSecret: "whsec_receiver_fixture",
    returnOrigin: "https://example.com",
  });
  assert.equal(
    (await provider.api("prices/price_fixture")).id,
    "price_fixture",
  );
  assert.equal(called, true);
});

test("checkout rejection hints remain operator-only and redact credentials and emails", async (t) => {
  const f = await ready(t);
  const original = f.billing.provider.fetcher;
  const privateHint =
    "Unsupported method for sk_test_PRIVATE and whsec_PRIVATE at buyer@example.invalid";
  f.billing.provider.fetcher = async (url, init) =>
    url.endsWith("/checkout/sessions")
      ? Response.json({ error: { message: privateHint } }, { status: 400 })
      : original(url, init);
  const order = await quote(f);
  const rejected = await f.guest.call(
    f.billingPath + "/orders/" + order.id + "/checkout",
    "POST",
    {},
  );
  assert.equal(rejected.status, 503);
  assert.ok(!JSON.stringify(rejected.data).includes("Unsupported method"));
  assert.equal((await f.guest.call("/api/admin/billing/check")).status, 401);
  await f.operator.login("operator@digitalcardbox.test");
  const result = await f.operator.call("/api/admin/billing/check");
  assert.equal(result.data.lastProviderFailure.operation, "checkout/sessions");
  assert.match(result.data.lastProviderFailure.hint, /Unsupported method/);
  for (const secret of [
    "sk_test_PRIVATE",
    "whsec_PRIVATE",
    "buyer@example.invalid",
  ])
    assert.ok(!JSON.stringify(result.data).includes(secret));
  assert.equal(result.data.completedTestPaymentCount, 0);
});

test("checkout-address failures identify the safe rejection category without exposing provider URLs", () => {
  for (const [value, code] of [
    [null, "stripe_checkout_address_missing"],
    ["not a URL", "stripe_checkout_address_malformed"],
    [
      "https://attacker.invalid/private-token",
      "stripe_checkout_origin_rejected",
    ],
    [
      "https://checkout.stripe.com/other/private-token",
      "stripe_checkout_format_rejected",
    ],
    [
      "https://checkout.stripe.com/c/pay/cs_test_fixture#" + "x".repeat(8192),
      "stripe_checkout_address_oversized",
    ],
  ])
    assert.throws(
      () => checkoutUrl(value),
      (error) =>
        error.status === 502 &&
        error.code === code &&
        !error.message.includes("private-token"),
    );
  assert.equal(
    checkoutUrl("https://checkout.stripe.com/c/pay/cs_test_fixture"),
    "https://checkout.stripe.com/c/pay/cs_test_fixture",
  );
});

test("Stripe hosted checkout accepts both route formats and still rejects a mismatched test session", async () => {
  const stripe = stripeFixture();
  let wrongId = false;
  const provider = new StripeProvider({
    ...stripe.options,
    fetcher: async (url, init) => {
      const r = await stripe.fetcher(url, init);
      if (
        init?.method === "POST" &&
        new URL(url).pathname === "/v1/checkout/sessions"
      ) {
        const value = await r.json();
        value.url =
          "https://checkout.stripe.com/pay/" +
          (wrongId ? "cs_test_another" : value.id);
        return Response.json(value);
      }
      return r;
    },
  });
  const order = {
    id: "order_legacy_fixture",
    price_id: "price_card_test",
    amount_minor: 499,
  };
  const r = await provider.create(order, { id: "attempt_legacy_fixture" });
  assert.equal(new URL(r.url).pathname, "/pay/" + r.id);
  wrongId = true;
  await assert.rejects(
    () => provider.create(order, { id: "attempt_mismatch_fixture" }),
    /mismatched checkout link/,
  );
  assert.equal(
    checkoutUrl("https://checkout.stripe.com/pay/cs_test_fixture#opaque"),
    "https://checkout.stripe.com/pay/cs_test_fixture#opaque",
  );
  for (const value of [
    "http://checkout.stripe.com/pay/cs_test_fixture",
    "https://checkout.stripe.com.attacker.invalid/pay/cs_test_fixture",
    "https://user:password@checkout.stripe.com/pay/cs_test_fixture",
    "https://checkout.stripe.com/pay/cs_live_fixture",
    "https://checkout.stripe.com/pay/cs_test_fixture/extra",
  ])
    assert.throws(() => checkoutUrl(value));
});

test("Stripe c/pay and g/pay routes preserve exact test-session identity", async () => {
  const stripe = stripeFixture();
  let prefix = "g";
  const provider = new StripeProvider({
    ...stripe.options,
    fetcher: async (url, init) => {
      const r = await stripe.fetcher(url, init);
      if (
        init?.method === "POST" &&
        new URL(url).pathname === "/v1/checkout/sessions"
      ) {
        const value = await r.json();
        value.url =
          "https://checkout.stripe.com/" + prefix + "/pay/" + value.id;
        return Response.json(value);
      }
      return r;
    },
  });
  for (const v of ["c", "g"]) {
    prefix = v;
    const r = await provider.create(
      {
        id: "order_version_fixture",
        price_id: "price_card_test",
        amount_minor: 499,
      },
      { id: "attempt_version_" + v },
    );
    assert.equal(new URL(r.url).pathname, "/" + v + "/pay/" + r.id);
  }
  for (const url of [
    "https://checkout.stripe.com/c1000/pay/cs_test_fixture",
    "https://checkout.stripe.com/other/pay/cs_test_fixture",
    "https://checkout.stripe.com/g/pay/cs_live_fixture",
    "https://checkout.stripe.com/g/pay/cs_test_fixture/extra",
  ])
    assert.throws(() => checkoutUrl(url));
});

test("pay to keep has a flat price regardless of exportable card count and gates export on verified payment", async (t) => {
  const f = await ready(t, { payToKeep: true, allowEarlyBooks: true });
  const path = "/api/host/events/" + f.event.id + "/export";
  const quoteBook = () => f.host.call("/api/billing/quotes", "POST", {
    product: "event-book",
    eventId: f.event.id,
    requestKey: "keepsake-unlock-order",
    preview: true,
  });
  assert.equal((await quoteBook()).data.error.code, "book_not_final");
  assert.equal((await f.host.call(path, "POST", {})).data.error.code, "book_not_final");
  const total = f.repo.exportableCardCount(f.event.id);
  f.repo.transaction(() => {
    for (let i = total; i < 100; i++) {
      f.repo.run(
        `INSERT INTO cards(id,event_id,guest_id,request_key,name,note,style,gif,consent,created_at)
         SELECT ?,event_id,guest_id,?,name,note,style,gif,0,created_at FROM cards WHERE id=?`,
        "keepsake-card-" + i, "keepsake-reference-" + i, f.cardId,
      );
    }
  });
  f.repo.run("UPDATE events SET date='2025-01-01' WHERE id=?", f.event.id);
  assert.equal((await f.host.call(path, "POST", {})).status, 402);
  const result = await quoteBook();
  assert.equal(result.status, 201, JSON.stringify(result.data));
  const order = result.data.order;
  assert.equal(order.amountMinor, 1499);
  assert.ok(order.snapshot.included_count < 100);
  assert.equal(order.snapshot.preview, 0);
  assert.equal((await f.host.call("/api/billing/orders/" + order.id + "/checkout", "POST", {})).status, 200);
  assert.equal((await f.host.call(path, "POST", {})).status, 402);
  const paid = f.stripe.pay();
  assert.equal((await f.stripe.webhook(f.base, "checkout.session.completed", paid)).status, 200);
  const exported = await f.host.call(path, "POST", {});
  assert.equal(exported.status, 200);
  assert.equal(exported.data.total, 100);
  await f.other.login("other@digitalcardbox.test");
  assert.equal((await f.other.call(path, "POST", {})).status, 404);
});

test("only the flat Stripe book binding enables new quotes and an old price fails before checkout", async t => {
  const legacy = { STRIPE_PRICE_BOOK_SMALL: "price_small_test", STRIPE_PRICE_BOOK_MEDIUM: "price_medium_test", STRIPE_PRICE_BOOK_LARGE: "price_large_test" };
  const current = billingOptions({ ...legacy, STRIPE_PRICE_BOOK_1499: "price_book_test" });
  assert.equal(current.priceIds["event-book"], "price_book_test");
  const f = await ready(t, { allowEarlyBooks: true, priceIds: billingOptions(legacy).priceIds });
  const input = { product: "event-book", eventId: f.event.id, requestKey: "book-binding-test", preview: true };
  assert.equal((await f.host.call("/api/billing/quotes", "POST", input)).status, 503);
  f.billing.priceIds["event-book"] = legacy.STRIPE_PRICE_BOOK_SMALL;
  const quote = await f.host.call("/api/billing/quotes", "POST", input);
  assert.equal(quote.data.order.amountMinor, 1499);
  const checkout = await f.host.call("/api/billing/orders/" + quote.data.order.id + "/checkout", "POST", {});
  assert.equal(checkout.data.error.code, "price_mismatch");
  assert.equal(f.stripe.sessions.size, 0);
});

test("a retained tiered book keeps its amount, reference, and entitlement through the flat-price migration", async t => {
  const f = await ready(t, { allowEarlyBooks: true });
  const input = { product: "event-book", eventId: f.event.id, requestKey: "existing-book-test", preview: true };
  const { data: { order } } = await f.host.call("/api/billing/quotes", "POST", input);
  f.repo.run("UPDATE billing_order_items SET amount_minor=7900, price_id='price_large_test' WHERE order_id=?", order.id);
  const path = "/api/billing/orders/" + order.id;
  assert.equal((await f.host.call(path + "/checkout", "POST", {})).status, 200);
  const paid = f.stripe.pay();
  assert.equal(paid.amount_total, 7900);
  assert.equal((await f.stripe.webhook(f.base, "checkout.session.completed", paid)).status, 200);
  const original = f.billing.records.order(order.id);
  const access = f.billing.records.entitlement("event-book", f.event.id);
  assert.ok(access);
  f.repo.run("DELETE FROM review_schema_versions WHERE version=19");
  const migrated = new SqliteReviewRepository(f.dbPath, { seed: false });
  try {
    const billing = new BillingService(migrated);
    assert.deepEqual(billing.records.order(order.id), original);
    assert.deepEqual(billing.records.entitlement("event-book", f.event.id), access);
    assert.deepEqual(migrated.all("PRAGMA foreign_key_check"), []);
    assert.throws(() => migrated.run("UPDATE billing_order_items SET amount_minor=1498 WHERE order_id=?", order.id), /CHECK constraint/);
  } finally {
    migrated.close();
  }
  assert.equal((await f.host.call("/api/billing/quotes", "POST", input)).data.order.amountMinor, 7900);
});

test("complimentary keepsake still requires provider confirmation and stays private", async t=>{
 const {createPromotion}=await import("../promotions.mjs");
 const f=await ready(t,{allowEarlyBooks:true});
 const owner=(await f.host.call("/api/session")).data.account.id;
 createPromotion(f.repo,owner,{code:"BOOKTEST",name:"Book test",kind:"price",value:0,product:"event-book",audience:"public",maxUses:1,startsAt:"2026-01-01",endsAt:"2030-01-01"});
 const r=await f.host.call("/api/billing/quotes","POST",{product:"event-book",eventId:f.event.id,preview:true,requestKey:"book-free-test",promotionCode:"BOOKTEST"});
 assert.equal(r.status,201,JSON.stringify(r.data));
 assert.equal(r.data.order.amountMinor,0);
 const path="/api/billing/orders/"+r.data.order.id;
 assert.notEqual((await f.host.call(path+"/book")).status,200);
 await f.host.call(path+"/checkout","POST",{});
 assert.equal((await f.stripe.webhook(f.base,"checkout.session.completed",f.stripe.pay())).status,200);
 assert.equal((await f.host.call(path+"/book")).status,200);
 assert.notEqual((await f.other.call(path+"/book")).status,200);
});

test("only TEST can backdate a confirmed, owned UAT box and export still requires payment", async t => {
  for(const environment of ["dev","test"]){
    const stripe=stripeFixture();
    const f=await setup(t,{environment,billingOptions:{...stripe.options,payToKeep:true,fetcher:stripe.fetcher}});
    const {path,event}=await invitation(f);
    await f.guest.call(path+"/cards","POST",card());
    const target="/api/host/events/"+event.id;
    const close=(a,body)=>a.call(target+"/close-test-box","POST",body);
    const {revision,title}=(await f.host.call(target)).data.event;
    assert.equal((await close(f.host,{revision,confirm:title})).status,environment==="test"?409:404);
    f.repo.run("UPDATE events SET title=? WHERE id=?","UAT Keepsake",event.id);
    const input={revision,confirm:"UAT Keepsake"};
    assert.ok((await close(f.other,input)).status>=400);
    if(environment!=="test"){assert.equal((await close(f.host,input)).status,404);continue}
    assert.equal((await close(f.host,{...input,confirm:"Wrong title"})).status,409);
    assert.equal((await close(f.host,input)).status,200);
    assert.equal((await close(f.host,input)).status,409);
    assert.equal((await f.host.call(target+"/export","POST",{})).status,402);
    const quote=await f.host.call("/api/billing/quotes","POST",{product:"event-book",eventId:event.id,requestKey:"uat-keepsake-walkthrough"});
    assert.equal(quote.status,201);
    assert.equal(quote.data.order.amountMinor,1499);
  }
});
