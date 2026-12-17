import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setup, invitation, Agent } from "./helpers.mjs";
import { stripeFixture } from "./billing-fixture.mjs";
import { StripeProvider } from "../stripe-provider.mjs";

async function fixture(t) {
  const stripe = stripeFixture(),
    customers = new Map(),
    calls = [];
  let poison = "",
    unavailable = false;
  const fetcher = async (url, init = {}) => {
    const u = new URL(url);
    const params = new URLSearchParams(init.body);
    calls.push({
      path: u.pathname,
      params,
      key: init.headers?.["Idempotency-Key"],
    });
    if (u.pathname === "/v1/customers") {
      const key = init.headers["Idempotency-Key"];
      if (!customers.has(key))
        customers.set(key, "cus_fixture" + customers.size);
      if (unavailable) throw new Error("ambiguous network failure");
      return Response.json({ id: customers.get(key), livemode: false });
    }
    if (u.pathname === "/v1/billing_portal/sessions")
      return Response.json({
        customer: params.get("customer"),
        livemode: poison === "mode",
        url:
          poison === "url"
            ? "https://evil.invalid/"
            : "https://billing.stripe.com/p/session/test_private",
      });
    if (u.pathname === "/v1/payment_methods")
      return Response.json({
        has_more: false,
        data: [
          {
            type: "card",
            customer:
              poison === "owner"
                ? "cus_someone_else"
                : u.searchParams.get("customer"),
            livemode: false,
            card: {
              brand: "visa",
              last4: "4242",
              exp_month: 12,
              exp_year: 2030,
              fingerprint: "PRIVATE",
              number: "NEVER_RETURN",
            },
            billing_details: { email: "PRIVATE" },
          },
        ],
      });
    return stripe.fetcher(url, init);
  };
  const f = await setup(t, { billingOptions: { ...stripe.options, fetcher } });
  const inv = await invitation(f);
  return {
    ...f,
    ...inv,
    stripe,
    customers,
    calls,
    poison: (value) => (poison = value),
    unavailable: (value) => (unavailable = value),
  };
}
test("account billing requires host scope, CSRF and recent authentication; card data stays minimal and portal redirects are fixed", async (t) => {
  const f = await fixture(t);
  assert.equal((await f.other.call("/api/billing/account")).status, 401);
  assert.equal((await f.guest.call(f.path + "/billing/account")).status, 404);
  assert.equal(
    (
      await f.host.call("/api/billing/account/portal", "POST", {
        customer: "cus_attacker",
      })
    ).status,
    422,
  );
  assert.equal(
    (
      await f.host.call(
        "/api/billing/account/portal",
        "POST",
        {},
        { "x-csrf-token": "wrong" },
      )
    ).status,
    403,
  );
  const empty = await f.host.call("/api/billing/account/payment-methods");
  assert.deepEqual(empty.data.cards, []);
  assert.equal(f.customers.size, 0);
  const first = await f.host.call("/api/billing/account/portal", "POST", {});
  assert.equal(first.status, 200, JSON.stringify(first.data));
  assert.equal(new URL(first.data.url).hostname, "billing.stripe.com");
  assert.equal(
    (await f.host.call("/api/billing/account/portal", "POST", {})).status,
    200,
  );
  assert.equal(f.customers.size, 1);
  const portalCall = f.calls.find((c) =>
    c.path.endsWith("billing_portal/sessions"),
  );
  assert.equal(
    portalCall.params.get("return_url"),
    "http://localhost:4175/workspace/account",
  );
  assert.equal(
    portalCall.params.get("flow_data[type]"),
    "payment_method_update",
  );
  const saved = await f.host.call("/api/billing/account/payment-methods");
  assert.deepEqual(saved.data.cards, [
    { brand: "visa", last4: "4242", expMonth: 12, expYear: 2030 },
  ]);
  assert(!JSON.stringify(saved.data).includes("PRIVATE"));
  for (const value of ["url", "mode"]) {
    f.poison(value);
    assert.equal(
      (await f.host.call("/api/billing/account/portal", "POST", {})).status,
      502,
    );
  }
  f.poison("owner");
  assert.equal(
    (await f.host.call("/api/billing/account/payment-methods")).status,
    502,
  );
  await f.other.login("other@digitalcardbox.test");
  assert.deepEqual(
    (await f.other.call("/api/billing/account/payment-methods")).data.cards,
    [],
  );
  f.repo.run(
    "UPDATE host_sessions SET authenticated_at='2000-01-01T00:00:00Z'",
  );
  for (const [path, method] of [
    ["payment-methods", "GET"],
    ["portal", "POST"],
  ]) {
    const response = await f.host.call(
      "/api/billing/account/" + path,
      method,
      method === "POST" ? {} : undefined,
    );
    assert.equal(response.status, 401);
    assert.equal(response.data.error.code, "reauthentication_required");
  }
});
test("account history is paginated by owned purchases and does not include guests or another host", async (t) => {
  const f = await fixture(t);
  const hostId = (await f.host.call("/api/session")).data.account.id;
  const actor = { hostId };
  for (let n = 0; n < 27; n++) {
    const order = f.billing.records.create(
      actor,
      {
        eventId: f.event.id,
        product: "event-book",
        targetId: f.event.id,
        snapshotId: f.billing.records.snapshot(f.event.id, [], true).id,
        amount: 1500,
        priceId: "price_small_test",
      },
      randomUUID(),
      "fixture",
    );
    f.repo.run(
      "UPDATE billing_orders SET status=? WHERE id=?",
      n === 0 ? "refunded" : n === 1 ? "paid" : "pending",
      order.id,
    );
  }
  const first = await f.host.call("/api/billing/account");
  assert.equal(first.status, 200);
  assert.equal(first.data.transactions.length, 25);
  assert(first.data.nextCursor);
  const second = await f.host.call(
    "/api/billing/account?cursor=" + first.data.nextCursor,
  );
  assert.equal(second.data.transactions.length, 2);
  assert.equal(second.data.nextCursor, null);
  const all = [...first.data.transactions, ...second.data.transactions];
  assert.equal(new Set(all.map((r) => r.id)).size, 27);
  assert(all.some((r) => r.status === "refunded"));
  assert(all.some((r) => r.status === "paid"));
  assert(!JSON.stringify(first.data).includes("buyer_host_id"));
  await f.other.login("other@digitalcardbox.test");
  assert.deepEqual(
    (await f.other.call("/api/billing/account")).data.transactions,
    [],
  );
  assert.equal(
    (await f.other.call("/api/billing/account?cursor=" + first.data.nextCursor))
      .status,
    404,
  );
});
test("ambiguous customer creation retries with the same reservation and stale reservations require review", async (t) => {
  const f = await fixture(t);
  f.unavailable(true);
  assert.equal(
    (await f.host.call("/api/billing/account/portal", "POST", {})).status,
    503,
  );
  f.unavailable(false);
  assert.equal(
    (await f.host.call("/api/billing/account/portal", "POST", {})).status,
    200,
  );
  const creates = f.calls.filter((c) => c.path === "/v1/customers");
  assert.equal(creates[0].key, creates[1].key);
  assert.equal(f.customers.size, 1);
  f.repo.run(
    "UPDATE billing_customers SET customer_id=NULL,created_at='2000-01-01T00:00:00Z'",
  );
  assert.equal(
    (await f.host.call("/api/billing/account/portal", "POST", {})).status,
    409,
  );
  assert.equal(f.calls.filter((c) => c.path === "/v1/customers").length, 2);
});
test("host Checkout reuses a mapped customer and offers explicit opt-in card saving", async () => {
  const stripe = stripeFixture(),
    provider = new StripeProvider({
      ...stripe.options,
      fetcher: stripe.fetcher,
    });
  await provider.create(
    {
      id: randomUUID(),
      price_id: "price_card_test",
      amount_minor: 499,
      hostCustomerId: "cus_fixture123",
    },
    { id: randomUUID() },
  );
  const params = new URLSearchParams(
    stripe.calls.find((c) => c.method === "POST").body,
  );
  assert.equal(params.get("customer"), "cus_fixture123");
  assert.equal(
    params.get("saved_payment_method_options[payment_method_save]"),
    "enabled",
  );
  assert.equal(params.get("payment_intent_data[setup_future_usage]"), null);
});

test("add payment method uses account-owned Stripe setup checkout without an order or charge", async t => {
  const stripe = stripeFixture();
  let params, key, owner;
  const fetcher=async (url,init)=>{
    const path=new URL(url).pathname;
    if(path.endsWith("/customers")) return Response.json({id:"cus_setupfixture",livemode:false});
    if(path.endsWith("/checkout/sessions")) {
      params=new URLSearchParams(init.body);
      key=init.headers["Idempotency-Key"];
      return Response.json({id:"cs_test_setupfixture",customer:owner||params.get("customer"),livemode:false,mode:"setup",url:"https://checkout.stripe.com/c/pay/cs_test_setupfixture"});
    }
    return stripe.fetcher(url,init);
  };
  const f=await setup(t,{billingOptions:{...stripe.options,fetcher}});
  await f.host.login();
  const url="/api/billing/account/setup", requestKey=randomUUID();
  assert.equal((await f.other.call(url,"POST",{requestKey})).status,401);
  assert.equal((await f.host.call(url,"POST",{requestKey,customer:"cus_other"})).status,422);
  const result=await f.host.call(url,"POST",{requestKey});
  assert.equal(result.status,200,JSON.stringify(result.data));
  assert.equal(params.get("mode"),"setup");
  assert.equal(params.get("customer"),"cus_setupfixture");
  assert.equal(params.get("payment_method_data[allow_redisplay]"),"always");
  assert.equal(params.get("line_items[0][price]"),null);
  assert.match(key,/^dcb-save-card-/);
  assert.equal(f.repo.one("SELECT count(*) n FROM billing_orders").n,0);
  owner="cus_wrongcustomer";
  assert.equal((await f.host.call(url,"POST",{requestKey:randomUUID()})).status,502);
});
