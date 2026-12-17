import test from "node:test";
import assert from "node:assert/strict";
import { BillingService } from "../billing-service.mjs";
import { billingOptions } from "../billing-options.mjs";
import { card, invitation, setup } from "./helpers.mjs";
import { stripeFixture } from "./billing-fixture.mjs";
import { verifiedSender, directPayload } from "./direct-payment-fixture.mjs";

test("299 collection uses its own price and bounded promotions expire without changing the base price", () => {
  const env = {
    DCB_CARD_PRICE_MINOR: "299",
    STRIPE_PRICE_CARD_299: "price_collection",
  };
  assert.equal(billingOptions(env).cardPriceMinor, 299);
  assert.equal(
    billingOptions(env).priceIds["premium-card"],
    "price_collection",
  );
  const promo = {
    ...env,
    DCB_CARD_PROMOTION_PRICE_MINOR: "99",
    DCB_CARD_PROMOTION_START: "2020-01-01T00:00:00Z",
    DCB_CARD_PROMOTION_END: "2100-01-01T00:00:00Z",
    STRIPE_PRICE_CARD_PROMOTION: "price_promotion",
  };
  assert.equal(billingOptions(promo).cardPriceMinor, 99);
  assert.equal(
    billingOptions(promo).priceIds["premium-card"],
    "price_promotion",
  );
  assert.equal(
    billingOptions({ ...promo, DCB_CARD_PROMOTION_END: "2020-01-02T00:00:00Z" })
      .cardPriceMinor,
    299,
  );
  assert.equal(
    billingOptions({ ...promo, DCB_CARD_PROMOTION_PRICE_MINOR: "0" })
      .cardPriceMinor,
    299,
  );
});

test("new collection requires payment even when the browser removes its edition marker", async (t) => {
  const stripe = stripeFixture({ cardPriceMinor: 299 });
  const f = await setup(t, {
    billingOptions: {
      ...stripe.options,
      cardPriceMinor: 299,
      fetcher: stripe.fetcher,
    },
  });
  await verifiedSender(f.host);
  const input = directPayload();
  delete input.design.premiumEdition;
  const result = await f.host.call("/api/direct/cards", "POST", input);
  assert.equal(result.status, 201, JSON.stringify(result.data));
  const card = result.data.card;
  assert.equal(card.design.premiumEdition, "gilded");
  const config = await f.host.call("/api/direct/session");
  assert.equal(config.data.configuration.premiumPriceMinor, 299);
  assert.equal(config.data.configuration.paidCollection, true);
  assert.equal(
    (
      await f.host.call("/api/direct/cards/" + card.id + "/send", "POST", {
        confirmed: true,
      })
    ).status,
    402,
  );
  const quote = await f.host.call(
    "/api/direct/cards/" + card.id + "/quote",
    "POST",
    {},
  );
  assert.equal(quote.status, 200, JSON.stringify(quote.data));
  assert.equal(quote.data.order.amountMinor, 299);
});

test("a running service ends a promotion at its exclusive end time", (t) => {
  let now = Date.parse("2026-12-14T12:00:00Z");
  t.mock.method(Date, "now", () => now);
  const options = billingOptions({
    DCB_CARD_PRICE_MINOR: "299",
    STRIPE_PRICE_CARD_299: "price_collection",
    DCB_CARD_PROMOTION_PRICE_MINOR: "99",
    DCB_CARD_PROMOTION_START: "2026-12-14T00:00:00Z",
    DCB_CARD_PROMOTION_END: "2026-12-15T00:00:00Z",
    STRIPE_PRICE_CARD_PROMOTION: "price_promotion",
  });
  const service = new BillingService({}, options);
  assert.equal(service.configuration().prices["premium-card"], 99);
  now = Date.parse("2026-12-15T00:00:00Z");
  assert.equal(service.configuration().prices["premium-card"], 299);
  assert.equal(service.priceIds["premium-card"], "price_collection");
});

test("299 guest collection rejects direct delivery of a note without a design", async (t) => {
  const fixture = await setup(t, { billingOptions: { cardPriceMinor: 299 } });
  const { path } = await invitation(fixture);
  const result = await fixture.guest.call(path + "/cards", "POST", card());
  assert.equal(result.status, 402);
  assert.equal(result.data.error.code, "premium_payment_required");
});
