import test from "node:test";
import assert from "node:assert/strict";
import { setup, invitation, card } from "./helpers.mjs";
import { stripeFixture } from "./billing-fixture.mjs";
import { SqliteReviewRepository } from "../adapters/sqlite.mjs";
import { BillingService } from "../billing-service.mjs";

test("migrations 007–033 preserve version-6 cards, purchases, destinations, sessions and the existing encryption key", async (t) => {
  const stripe = stripeFixture(),
    f = await setup(t, {
      billingOptions: { ...stripe.options, fetcher: stripe.fetcher },
      environment: "dev", developerStudio: true,
    }),
    inv = await invitation(f);
  const sent = await f.guest.call(
    inv.path + "/cards",
    "POST",
    card("legacy-paid-card-reference"),
  );
  const id = sent.data.entry.id;
  const quote = await f.guest.call(inv.path + "/billing/quotes", "POST", {
    product: "premium-card",
    cardId: id,
    requestKey: "legacy-paid-order-reference",
  });
  await f.guest.call(
    inv.path + "/billing/orders/" + quote.data.order.id + "/checkout",
    "POST",
    {},
  );
  assert.equal(
    (await stripe.webhook(f.base, "checkout.session.completed", stripe.pay()))
      .status,
    200,
  );
  const before = {
    cards: f.repo.all(
      "SELECT id,event_id,guest_id,note,request_key,created_at FROM cards ORDER BY id",
    ),
    orders: f.repo.all("SELECT * FROM billing_orders ORDER BY id"),
    attempts: f.repo.all("SELECT * FROM billing_payment_attempts ORDER BY id"),
    providerEvents: f.repo.all("SELECT * FROM billing_provider_events ORDER BY provider,provider_event_id"),
    entitlements: f.repo.all("SELECT * FROM billing_entitlements ORDER BY id"),
    destinations: f.repo.all(
      "SELECT * FROM gift_destinations ORDER BY event_id,service",
    ),
    sessions: f.repo.all(
      "SELECT token_hash,host_id,csrf_token,expires_at FROM host_sessions ORDER BY token_hash",
    ),
    key: Buffer.from(f.repo.key),
  };
  f.repo.db.exec("DROP TABLE detail_submissions; DROP TABLE event_text_counts; DROP TABLE event_contacts; DROP TABLE event_detail_links;");
  f.repo.db.exec("DROP TABLE cart_invitation_holds;");
  f.repo.db.exec("DROP TABLE google_contact_imports;");
  f.repo.db.exec("DROP TABLE contact_requests; DROP TABLE contacts;");
  f.repo.db.exec("DROP INDEX cart_art; ALTER TABLE studio_jobs DROP COLUMN cart_line_id; DROP TABLE billing_promotion_redemptions; DROP TABLE billing_cart_events; DROP TABLE billing_cart_refund_items; DROP TABLE direct_cart_requests; DROP TABLE direct_cart_artwork; DROP TABLE billing_cart_refunds; DROP TABLE billing_cart_attempts; DROP TABLE direct_card_artwork; DROP TABLE billing_cart_order_items; DROP TABLE billing_cart_orders; DROP TABLE billing_bulk_discount_steps; DROP TABLE billing_bulk_discounts; DROP TABLE direct_cart_recipients; DROP TABLE direct_cart_lines; DROP TABLE direct_carts;");
  f.repo.db.exec("DROP TABLE email_dispatches; DROP TABLE sending_pauses; DROP TABLE email_events; DROP TABLE email_send_days;");
  f.repo.db.exec(
    "DROP TABLE direct_email_outbox; DROP TABLE direct_email_verifications; DROP TABLE direct_email_suppressions; DROP INDEX studio_direct_art; ALTER TABLE studio_jobs DROP COLUMN direct_card_id; DROP TABLE direct_sms_suppressions; DROP TABLE direct_sms_outbox; DROP TABLE billing_direct_refunds; DROP TABLE billing_direct_attempts; DROP TABLE billing_direct_orders; DROP TABLE direct_verifications; DROP TABLE direct_cards; DROP TABLE direct_sessions; DELETE FROM runtime_settings WHERE key IN ('direct_cards_enabled','direct_sms_enabled');",
  );
  f.repo.db.exec("DROP INDEX audit_actor_recent");
  f.repo.db.exec(
    "DROP TABLE corporate_requests; DROP TABLE template_review_files; DROP TABLE template_review_notes; DROP TABLE template_history; DROP TABLE template_assets; DROP TABLE template_editions; DROP TABLE template_projects; DROP TABLE designer_grants; DROP TABLE billing_promotions; DROP TABLE admin_access_grants; DROP TABLE composition_drafts; ALTER TABLE cards DROP COLUMN relationship; ALTER TABLE cards DROP COLUMN opened_at; ALTER TABLE cards DROP COLUMN favorite; ALTER TABLE cards DROP COLUMN thanked; DROP TABLE invitation_messages;DROP TABLE invitation_batches;DROP TABLE invitation_selections;DROP TABLE invitation_designs;ALTER TABLE billing_payment_attempts DROP COLUMN host_customer_id;DROP INDEX billing_host_history;DROP TABLE billing_customers;DROP TABLE auth_flows;DROP TABLE auth_sessions;DROP TABLE auth_subjects;DROP INDEX cards_delivery;ALTER TABLE cards DROP COLUMN premium_edition;ALTER TABLE cards DROP COLUMN delivery_state;ALTER TABLE host_sessions DROP COLUMN authenticated_at;ALTER TABLE billing_payment_attempts DROP COLUMN provider;DELETE FROM review_schema_versions WHERE version>=7;",
  );
  for (let run = 0; run < 2; run++) {
    const reopened = new SqliteReviewRepository(f.path, { seed: false, templateReview: true, sentHistory: true });
    try {
      assert.equal(
        reopened.one("SELECT max(version) AS n FROM review_schema_versions").n,
        33,
      );
      assert.deepEqual(
        reopened.all(
          "SELECT id,event_id,guest_id,note,request_key,created_at FROM cards ORDER BY id",
        ),
        before.cards,
      );
      assert.deepEqual(
        reopened.all("SELECT * FROM billing_orders ORDER BY id"),
        before.orders,
      );
      assert.deepEqual(reopened.all("SELECT * FROM billing_payment_attempts ORDER BY id"), before.attempts);
      assert.deepEqual(reopened.all("SELECT * FROM billing_provider_events ORDER BY provider,provider_event_id"), before.providerEvents);
      assert.deepEqual(
        reopened.all("SELECT * FROM billing_entitlements ORDER BY id"),
        before.entitlements,
      );
      assert.deepEqual(
        reopened.all(
          "SELECT * FROM gift_destinations ORDER BY event_id,service",
        ),
        before.destinations,
      );
      assert.deepEqual(reopened.key, before.key);
      assert.deepEqual(
        reopened.all(
          "SELECT token_hash,host_id,csrf_token,expires_at FROM host_sessions ORDER BY token_hash",
        ),
        before.sessions,
      );
      assert.ok(
        reopened
          .all("SELECT authenticated_at FROM host_sessions")
          .every((row) => row.authenticated_at === null),
      );
      assert.equal(
        reopened.one("SELECT delivery_state FROM cards WHERE id=?", id)
          .delivery_state,
        "delivered",
      );
      assert.equal(new BillingService(reopened).premiumCardStatus(id), true);
      assert.deepEqual(reopened.all("PRAGMA foreign_key_check"), []);
    } finally {
      reopened.close();
    }
  }
});
