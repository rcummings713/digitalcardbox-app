import assert from "node:assert/strict";
import { stripeFixture } from "./billing-fixture.mjs";
import { paypalFixture } from "./paypal-fixture.mjs";
import { base, addLine } from "./cart-fixture.mjs";
export async function makeCart(t, setup, n = 12, texts = 0) {
  const stripe = stripeFixture({ cardPriceMinor: 299 }),
    paypal = paypalFixture();
  const f = await setup(t, {
    smsOptions: { mode: "outbox", dailySegments: 50 },
    billingOptions: {
      ...stripe.options,
      fetcher: stripe.fetcher,
      cardPriceMinor: 299,
      paypal: paypal.options,
    },
  });
  const { host } = f;
  await host.call("/api/direct/session");
  const email = "alex@example.test";
  const challenge = await host.call("/api/direct/email/verification", "POST", {
    email,
    emailConsent: true,
  });
  const out = await host.call("/api/direct/email/outbox");
  const code = out.data.messages
    .find((m) => m.kind === "verification")
    .body.match(/code: (\d{6})/)[1];
  assert.equal(
    (
      await host.call("/api/direct/email/verification/confirm", "POST", {
        challengeId: challenge.data.challengeId,
        code,
      })
    ).status,
    200,
  );
  const id = await addLine(host);
  const recipients = Array.from({ length: n }, (_, i) => ({
    name: "Friend " + i,
    ...(i === 0 ? { firstName: "Maya" } : {}),
    ...(i < texts
      ? { phone: "+120255501" + String(i).padStart(2, "0") }
      : { email: "friend" + i + "@example.test" }),
  }));
  const added = await host.call(base + "/lines/" + id + "/recipients", "POST", {
    requestKey: crypto.randomUUID(),
    recipients,
  });
  assert.equal(added.data.added, n, JSON.stringify(added.data).slice(0, 180));
  const cart = (
    await host.call(base + "/sender", "PUT", { name: "Alex", email })
  ).data;
  const input = {
    revision: cart.revision,
    confirmed: true,
    terms: true,
    smsConsent: true,
    consentVersion: 1,
    provider: "stripe",
    expectedTotalMinor: 299 * n,
  };
  const checkout = async (extra = {}) => {
    const r = await host.call(base + "/checkout", "POST", {
      ...input,
      ...extra,
    });
    assert.equal(r.status, 200, JSON.stringify(r.data).slice(0, 220));
    return r.data.order;
  };
  return { ...f, cart, input, checkout, stripe, paypal };
}
export async function paymentChecks(t, setup, provider) {
  const f = await makeCart(t, setup);
  const { stripe, paypal, host, other, repo } = f;
  const order = await f.checkout({ provider });
  assert.equal(order.amountMinor, 3588);
  assert.equal((await f.checkout({ provider })).id, order.id);
  const path = base + "-orders/" + order.id;
  await other.call("/api/direct/session");
  assert.equal((await other.call(path)).status, 404);
  assert.equal(
    (
      await host.call(base + "/sender", "PUT", {
        name: "Eve",
        email: "eve@example.test",
      })
    ).status,
    409,
  );
  const item = await repo.one(
    "SELECT * FROM billing_cart_order_items WHERE order_id=? LIMIT 1",
    order.id,
  );
  assert.equal(
    (
      await host.call("/api/direct/cards/" + item.card_id + "/send", "POST", {
        confirmed: true,
      })
    ).status,
    404,
  );
  if (provider === "stripe") {
    assert.equal(stripe.sessions.size, 1);
    const v = stripe.pay();
    assert.equal(v.line_items.data.length, 1);
    assert.equal(v.line_items.data[0].quantity, 12);
    const notify = () =>
      stripe.webhook(f.base, "checkout.session.completed", v, {
        id: "evt_cart_001",
      });
    for (const [obj, prop] of [
      [v, "amount_total"],
      [v.line_items.data[0], "quantity"],
      [v.line_items.data[0].price, "unit_amount"],
      [v.total_details, "amount_discount"],
    ]) {
      obj[prop]++;
      assert.equal((await notify()).data.error?.code, "payment_mismatch");
      obj[prop]--;
    }
    const ok = await notify();
    assert.equal(ok.status, 200, JSON.stringify(ok.data));
    assert.equal((await notify()).data.repeated, true);
  } else {
    const v = [...paypal.sessions.values()][0];
    assert.equal(v.purchase_units[0].amount.value, "35.88");
    v.status = "APPROVED";
    assert.equal((await host.call(path)).data.order.canCapture, true);
    for (let i = 0; i < 2; i++) {
      const capture = await host.call(path + "/capture", "POST", {});
      assert.equal(
        capture.data.order?.status,
        "paid",
        JSON.stringify(capture.data).slice(0, 150),
      );
    }
  }
  const count = async (kind) =>
    (
      await repo.one(
        "SELECT count(*) n FROM direct_email_outbox WHERE kind=?",
        kind,
      )
    ).n;
  assert.equal(await count("recipient"), 12);
  assert.equal(await count("receipt"), 1);
  const mail = (await host.call("/api/direct/email/outbox")).data.messages;
  for (const [index, greeting] of ["Maya", "Friend"].entries()) {
    const message = mail.find(
      (m) => m.to === "friend" + index + "@example.test",
    );
    assert.ok(message.body.startsWith("Hi " + greeting + ",\n\n"));
  }
  assert.equal((await host.call(path)).data.order.entitled, true);
  const ids = (
    await repo.all(
      "SELECT id FROM billing_cart_order_items WHERE order_id=?",
      order.id,
    )
  ).map((x) => x.id);
  await f.operator.login("operator@digitalcardbox.test");
  const refund = (itemIds, headers) =>
    f.operator.call(
      "/api/admin/direct-cards/cart-orders/" + order.id + "/refund",
      "POST",
      { itemIds },
      headers,
    );
  assert.equal((await refund(ids, { "x-csrf-token": "wrong" })).status, 403);
  for (let i = 0; i < 2; i++) {
    const r = await refund(ids.slice(0, 2));
    assert.equal(
      r.data.order?.refundedMinor,
      598,
      JSON.stringify(r.data).slice(0, 150),
    );
  }
  assert.equal((await host.call(path)).data.order.status, "partially_refunded");
  assert.equal(
    (await repo.one("SELECT count(*) n FROM direct_cards WHERE status='sent'"))
      .n,
    10,
  );
  assert.equal(await count("recipient"), 12);
  assert.equal((await refund(ids.slice(2))).data.order?.status, "refunded");
  assert.equal(
    (await repo.one("SELECT count(*) n FROM direct_cards WHERE status='sent'"))
      .n,
    0,
  );
}

export async function unusedChecks(t, setup, provider) {
  const f = await makeCart(t, setup, 1);
  const { host, other, operator, stripe, paypal, cart } = f;
  await host.call(
    base + "/recipients/" + cart.lines[0].recipients[0].id,
    "DELETE",
  );
  const order = await f.checkout({
    provider,
    purchaseQuantity: 1,
    revision: (await host.call(base)).data.revision,
  });
  const path = base + "-orders/" + order.id;
  if (provider === "stripe") {
    assert.equal(
      (await stripe.webhook(f.base, "checkout.session.completed", stripe.pay()))
        .status,
      200,
    );
  } else {
    [...paypal.sessions.values()][0].status = "APPROVED";
    await host.call(path);
    assert.equal((await host.call(path + "/capture", "POST", {})).status, 200);
  }
  await other.call("/api/direct/session");
  const recover = (body = {}) => other.call(base + "/recover", "POST", body);
  assert.equal((await recover()).status, 403);
  const verify = async (email) => {
    const v = await other.call("/api/direct/email/verification", "POST", {
      email,
      emailConsent: true,
    });
    const out = await other.call("/api/direct/email/outbox");
    const code = out.data.messages
      .find((m) => m.kind === "verification" && m.to === email)
      .body.match(/code: (\d{6})/)[1];
    assert.equal(
      (
        await other.call("/api/direct/email/verification/confirm", "POST", {
          challengeId: v.data.challengeId,
          code,
        })
      ).status,
      200,
    );
  };
  await verify("different@example.test");
  assert.deepEqual((await recover()).data.orders, []);
  assert.equal((await recover({ orderId: order.id })).status, 404);
  await other.call("/api/direct/session/new", "POST", {});
  await other.call("/api/direct/session");
  await verify("alex@example.test");
  assert.equal((await recover()).data.orders[0].id, order.id);
  const restored = await recover({ orderId: order.id });
  assert.equal(
    restored.data.prepaid?.id,
    order.id,
    JSON.stringify(restored.data).slice(0, 200),
  );
  assert.equal((await host.call(path)).status, 404);
  assert.equal((await host.call(base)).data.id, null);
  await operator.login("operator@digitalcardbox.test");
  const admin = "/api/admin/direct-cards/cart-orders/";
  assert.equal(
    (
      await operator.call(admin + "search", "POST", {
        contact: "alex@example.test",
      })
    ).data.orders[0].id,
    order.id,
  );
  const refund = admin + order.id + "/refund";
  assert.equal(
    (await other.call(refund, "POST", { unused: true })).status,
    401,
  );
  for (let i = 0; i < 2; i++) {
    const r = await operator.call(refund, "POST", { unused: true });
    assert.equal(
      r.data.order?.refundedMinor,
      299,
      JSON.stringify(r.data).slice(0, 200),
    );
    assert.equal(r.data.order.status, "refunded");
  }
  assert.equal((await other.call(base)).data.id, null);
  assert.deepEqual((await recover()).data.orders, []);
  assert.equal(
    (await f.repo.one("SELECT count(*) n FROM billing_cart_refunds")).n,
    1,
  );
  assert.equal(
    (await f.repo.one("SELECT count(*) n FROM billing_cart_order_items")).n,
    0,
  );
}
