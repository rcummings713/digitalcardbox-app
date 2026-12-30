import test from "node:test";
import assert from "node:assert/strict";
import { setup } from "./helpers.mjs";
import { makeCart } from "./cart-payment-fixture.mjs";
import { changeDiscount, discountHistory } from "../bulk-discounts.mjs";
import { createPromotion, listPromotions } from "../promotions.mjs";
import { base } from "./cart-fixture.mjs";

const offer = {
  label: "Friends and family",
  startsAt: "2026-01-01",
  steps: [{ minQuantity: 10, kind: "percent", value: 10 }],
};
for (const provider of ["stripe", "paypal"])
  for (const [n, total] of [
    [9, 2691],
    [10, 2690],
    [12, 3228],
  ]) {
    test(
      "bulk discount " +
        provider +
        " on " +
        n +
        " cards, including frozen refunds",
      async (t) => {
        const f = await makeCart(t, setup, n);
        const owner = f.repo.one("SELECT id FROM hosts LIMIT 1").id;
        const before = (await f.host.call("/api/config")).data;
        assert.equal(before.bulkDiscount, null);
        f.repo.transaction(() =>
          changeDiscount(f.repo, owner, 299, offer, "POST"),
        );
        const config = (await f.host.call("/api/config")).data;
        assert.deepEqual(config.bulkDiscount, {
          label: offer.label,
          steps: offer.steps,
        });
        const quote = (await f.host.call(base + "/quote", "POST", {})).data;
        assert.equal(quote.totalMinor, total);
        const order = await f.checkout({ provider, expectedTotalMinor: total });
        const path = base + "-orders/" + order.id;
        assert.equal(
          f.repo.one("SELECT amount_minor FROM billing_cart_orders")
            .amount_minor,
          total,
        );
        f.repo.transaction(() =>
          changeDiscount(
            f.repo,
            owner,
            299,
            {
              ...offer,
              steps: [{ minQuantity: 8, kind: "price", value: 199 }],
            },
            "POST",
          ),
        );
        if (provider === "stripe") {
          const v = f.stripe.pay();
          assert.equal(v.amount_total, total);
          if (n >= 10)
            assert.equal(
              new URLSearchParams(
                f.stripe.calls.find((c) => c.url.endsWith("/coupons")).body,
              ).get("name"),
              offer.label,
            );
          assert.equal(
            (await f.stripe.webhook(f.base, "checkout.session.completed", v))
              .status,
            200,
          );
        } else {
          const v = [...f.paypal.sessions.values()][0];
          assert.equal(
            v.purchase_units[0].amount.value,
            (total / 100).toFixed(2),
          );
          if (n >= 10)
            assert.equal(
              v.purchase_units[0].amount.breakdown.discount.value,
              (n * 0.3).toFixed(2),
            );
          v.status = "APPROVED";
          assert.equal(
            (await f.host.call(path + "/capture", "POST", {})).status,
            200,
          );
        }
        const receipt = (
          await f.host.call("/api/direct/email/outbox")
        ).data.messages.find((m) => m.kind === "receipt");
        assert.equal(receipt.body.includes(offer.label), n >= 10);
        const original = discountHistory(f.repo, 299).discounts.find(
          (d) => !d.enabled,
        );
        assert.equal(original.savings, n * 299 - total);
        if (n === 12) {
          const item = f.repo.one(
            "SELECT id FROM billing_cart_order_items LIMIT 1",
          );
          await f.operator.login("operator@digitalcardbox.test");
          const refund = await f.operator.call(
            "/api/admin/direct-cards/cart-orders/" + order.id + "/refund",
            "POST",
            { itemIds: [item.id] },
          );
          assert.equal(refund.data.order.refundedMinor, 269);
          assert.equal(
            f.repo.one(
              "SELECT count(*) n FROM billing_cart_order_items WHERE paid_minor=269 AND state='sent'",
            ).n,
            11,
          );
        }
      },
    );
  }
test("bulk discount wins without consuming weaker promotion, optional tiers must reduce price", async (t) => {
  const f = await makeCart(t, setup, 10);
  const owner = f.repo.one("SELECT id FROM hosts LIMIT 1").id;
  assert.throws(
    () =>
      changeDiscount(
        f.repo,
        owner,
        299,
        {
          ...offer,
          steps: [
            ...offer.steps,
            { minQuantity: 20, kind: "amount", value: 20 },
          ],
        },
        "POST",
      ),
    /reduce/,
  );
  changeDiscount(f.repo, owner, 299, offer, "POST");
  for (const [code, value] of [
    ["SMALL", 20],
    ["LARGE", 50],
  ])
    createPromotion(f.repo, owner, {
      code,
      value,
      kind: "amount",
      product: "premium-card",
      audience: "public",
      startsAt: "2026-01-01",
      endsAt: "2030-01-01",
      name: code,
      maxUses: 10,
    });
  const quote = async (promotionCode) =>
    (await f.host.call(base + "/quote", "POST", { promotionCode })).data;
  assert.equal((await quote("LARGE")).totalMinor, 2490);
  assert.equal((await quote("SMALL")).unusedCode, true);
  assert.equal(
    (await f.host.call(base + "/checkout", "POST", f.input)).data.error.code,
    "price_changed",
  );
  await f.checkout({ expectedTotalMinor: 2690, promotionCode: "SMALL" });
  assert.ok(listPromotions(f.repo).every((p) => !p.reserved));
});
