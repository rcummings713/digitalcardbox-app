import assert from "node:assert/strict";

import { makeCart } from "./cart-payment-fixture.mjs";
import { base } from "./cart-fixture.mjs";

export async function orderChecks(t, setup) {
  const f = await makeCart(t, setup, 2, 1);
  const order = await f.checkout();
  const path = base + "-orders/" + order.id;
  await f.stripe.webhook(f.base, "checkout.session.completed", f.stripe.pay());
  const opened = await f.host.call(path);
  const link = "/api/direct" + opened.data.receiptPath + "/session";
  const guest = f.other;
  const access = await guest.call(link, "POST", {});
  assert.equal(access.status, 200, JSON.stringify(access.data));
  assert.equal(access.data.id, order.id);
  assert.equal((await guest.call(base)).status, 401);
  assert.equal((await guest.call(path + "0")).status, 401);
  const receipt = await guest.call(path);
  assert.equal(
    receipt.data.items?.length,
    2,
    JSON.stringify(receipt.data).slice(0, 105),
  );
  const first = receipt.data.items.find((i) => i.channel === "email");
  const item = path + "/items/" + first.id;
  const body = { email: "fixed@example.test", channel: "email" };
  const card = await f.repo.one(
    "SELECT card_id FROM billing_cart_order_items WHERE id=?",
    first.id,
  );
  const state = async (v) =>
    await f.repo.run(
      "UPDATE direct_email_outbox SET state=? WHERE kind='recipient' AND card_id=?",
      v,
      card.card_id,
    );
  for (const value of [
    "uncertain",
    "accepted",
    "pending",
    "suppressed",
    "delivered",
  ]) {
    await state(value);
    assert.equal((await guest.call(item, "PATCH", body)).status, 409);
  }
  let old = first.path;
  for (let i = 0; i < 2; i++) {
    await state("failed");
    assert.equal(
      (await guest.call(item, "PATCH", body, { "x-csrf-token": "bad" })).status,
      403,
    );
    const result = await guest.call(item, "PATCH", {
      ...body,
      email: "fix" + i + "@example.test",
    });
    assert.equal(result.status, 200, JSON.stringify(result.data).slice(0, 150));
    const changed = result.data.items.find((row) => row.id === first.id);
    assert.notEqual(changed.path, old);
    assert.equal(
      (await guest.call("/api/direct/received/" + old.split("/").pop())).status,
      404,
    );
    assert.equal(
      (
        await guest.call(
          "/api/direct/received/" + changed.path.split("/").pop(),
        )
      ).status,
      200,
    );
    old = changed.path;
  }
  await state("failed");
  assert.equal((await guest.call(item, "PATCH", body)).status, 409);
  assert.equal(f.stripe.sessions.size, 1);
  const support = "/api/admin/direct-cards/cart-orders/";
  await f.operator.login("operator@digitalcardbox.test");
  for (const contact of [
    order.id,
    "alex@example.test",
    "fix1@example.test",
    "2025550100",
  ]) {
    const result = await f.operator.call(support + "search", "POST", {
      contact,
    });
    assert.equal(
      result.data.orders?.[0]?.id,
      order.id,
      JSON.stringify(result.data).slice(0, 110),
    );
  }
  const info = await f.operator.call(support + order.id);
  assert.equal(info.data.items.length, 2);
  assert.equal(info.data.items[0].path, undefined);
}
