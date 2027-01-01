-- SQLite cannot widen a CHECK in place. Rebuild the parent and its FK graph
-- in the repository migration transaction, with foreign keys enabled.
-- Copy all columns, including existing receipt links, refunds and consent.
DROP INDEX billing_cart_items_order;
DROP INDEX billing_cart_open;
DROP INDEX cart_attempt_order;
DROP INDEX cart_refund_attempt;
DROP INDEX cart_order_owner;
DROP INDEX cart_order_cart;
DROP INDEX cart_order_expiry;
DROP INDEX cart_refunded;
DROP INDEX billing_promotion_uses;
DROP INDEX cart_invitations_order;
DROP INDEX cart_buyer_email;
ALTER TABLE billing_cart_orders RENAME TO old33_billing_cart_orders;
ALTER TABLE billing_promotion_redemptions RENAME TO old33_billing_promotion_redemptions;
ALTER TABLE billing_cart_order_items RENAME TO old33_billing_cart_order_items;
ALTER TABLE billing_cart_attempts RENAME TO old33_billing_cart_attempts;
ALTER TABLE billing_cart_events RENAME TO old33_billing_cart_events;
ALTER TABLE cart_invitation_holds RENAME TO old33_cart_invitation_holds;
ALTER TABLE billing_cart_refund_items RENAME TO old33_billing_cart_refund_items;
ALTER TABLE billing_cart_refunds RENAME TO old33_billing_cart_refunds;

CREATE TABLE billing_cart_orders (
 id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES direct_sessions(id),
 cart_id TEXT NOT NULL REFERENCES direct_carts(id), cart_revision INTEGER NOT NULL,
 product TEXT NOT NULL DEFAULT 'premium-card' CHECK(product='premium-card'),
 quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 5000),
 unit_amount_minor INTEGER NOT NULL CHECK(unit_amount_minor BETWEEN 1 AND 499),   -- standard price, 299
 subtotal_minor INTEGER NOT NULL CHECK(subtotal_minor=quantity*unit_amount_minor),
 discount_minor INTEGER NOT NULL DEFAULT 0 CHECK(discount_minor BETWEEN 0 AND subtotal_minor),
 discount_source TEXT NOT NULL DEFAULT 'none' CHECK(discount_source IN ('none','bulk','promotion')),
 discount_label TEXT, bulk_discount_id TEXT REFERENCES billing_bulk_discounts(id),
 amount_minor INTEGER NOT NULL CHECK(amount_minor=subtotal_minor-discount_minor),
 currency TEXT NOT NULL CHECK(currency='usd'), price_id TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('created','pending','paid','failed','expired','partially_refunded','refunded','disputed')),
 entitled INTEGER NOT NULL DEFAULT 0 CHECK(entitled IN (0,1)),
 send_authorized_at TEXT NOT NULL, consent_version TEXT NOT NULL,
 buyer_ciphertext TEXT NOT NULL, customer_id TEXT,
 promotion_code TEXT, paid_at TEXT, timezone TEXT, receipt_token_hash TEXT NOT NULL UNIQUE, receipt_token_ciphertext TEXT NOT NULL,
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL, buyer_email_hash TEXT, unused_refund_key TEXT, unused_refund_id TEXT,
 CHECK(amount_minor=0 OR amount_minor>=50), CHECK((discount_source='none')=(discount_minor=0)),
 CHECK((discount_source='bulk')=(bulk_discount_id IS NOT NULL))
) STRICT;
INSERT INTO billing_cart_orders SELECT * FROM old33_billing_cart_orders;

CREATE TABLE billing_promotion_redemptions (
 id TEXT PRIMARY KEY, code TEXT NOT NULL REFERENCES billing_promotions(code),
 event_order_id TEXT UNIQUE REFERENCES billing_orders(id),
 direct_order_id TEXT UNIQUE REFERENCES billing_direct_orders(id),
 amount_minor INTEGER NOT NULL CHECK(amount_minor>=0), base_amount_minor INTEGER NOT NULL CHECK(base_amount_minor>amount_minor),
 authorized_host_id TEXT REFERENCES hosts(id), audience TEXT NOT NULL CHECK(audience IN ('public','customer','internal')),
 created_at TEXT NOT NULL, cart_order_id TEXT UNIQUE REFERENCES billing_cart_orders(id),quantity INTEGER NOT NULL DEFAULT 1 CHECK(quantity BETWEEN 1 AND 5000),
 CHECK((event_order_id IS NOT NULL)+(direct_order_id IS NOT NULL)+(cart_order_id IS NOT NULL)=1)
) STRICT;
INSERT INTO billing_promotion_redemptions SELECT * FROM old33_billing_promotion_redemptions;

CREATE TABLE billing_cart_order_items (
 id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES billing_cart_orders(id),
 card_id TEXT NOT NULL UNIQUE REFERENCES direct_cards(id), line_id TEXT NOT NULL, recipient_id TEXT NOT NULL, refund_due INTEGER NOT NULL DEFAULT 0,
 paid_minor INTEGER NOT NULL CHECK(paid_minor>=0),   -- after discount. Items add up to amount_minor.
 state TEXT NOT NULL CHECK(state IN ('waiting','sent','not_sent','refunded')),
 resend_count INTEGER NOT NULL DEFAULT 0 CHECK(resend_count BETWEEN 0 AND 2)
, acknowledged_at TEXT) STRICT;
INSERT INTO billing_cart_order_items SELECT * FROM old33_billing_cart_order_items;

CREATE TABLE billing_cart_attempts (
 id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES billing_cart_orders(id),
 state TEXT NOT NULL CHECK(state IN ('creating','open','paid','failed','expired')),
 provider TEXT NOT NULL DEFAULT 'stripe' CHECK(provider IN ('stripe','paypal')),
 provider_session_id TEXT UNIQUE, payment_intent_id TEXT UNIQUE, checkout_ciphertext TEXT, host_customer_id TEXT,
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL
) STRICT;
INSERT INTO billing_cart_attempts SELECT * FROM old33_billing_cart_attempts;

CREATE TABLE billing_cart_events (id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES billing_cart_orders(id),created_at TEXT NOT NULL) STRICT;
INSERT INTO billing_cart_events SELECT * FROM old33_billing_cart_events;

CREATE TABLE cart_invitation_holds (
 id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES billing_cart_orders(id),
 event_id TEXT NOT NULL REFERENCES events(id), host_id TEXT NOT NULL REFERENCES hosts(id),
 request_key TEXT NOT NULL, people INTEGER NOT NULL CHECK(people BETWEEN 1 AND 500),
 period TEXT NOT NULL, snapshot_ciphertext TEXT,
 status TEXT NOT NULL CHECK(status IN ('held','released','closed')),
 UNIQUE(event_id,request_key)
) STRICT;
INSERT INTO cart_invitation_holds SELECT * FROM old33_cart_invitation_holds;

CREATE TABLE billing_cart_refund_items (
 item_id TEXT PRIMARY KEY REFERENCES billing_cart_order_items(id),request_key TEXT NOT NULL,provider_refund_id TEXT
) STRICT;
INSERT INTO billing_cart_refund_items SELECT * FROM old33_billing_cart_refund_items;

CREATE TABLE billing_cart_refunds (
 provider_refund_id TEXT PRIMARY KEY, attempt_id TEXT NOT NULL REFERENCES billing_cart_attempts(id),
 amount_minor INTEGER NOT NULL CHECK(amount_minor>0), currency TEXT NOT NULL CHECK(currency='usd'),
 status TEXT NOT NULL CHECK(status IN ('pending','requires_action','succeeded','failed','canceled')), updated_at TEXT NOT NULL
) STRICT;
INSERT INTO billing_cart_refunds SELECT * FROM old33_billing_cart_refunds;
CREATE INDEX billing_cart_items_order ON billing_cart_order_items(order_id);
CREATE UNIQUE INDEX billing_cart_open ON billing_cart_attempts(order_id) WHERE state IN ('creating','open');
CREATE INDEX cart_attempt_order ON billing_cart_attempts(order_id,created_at);
CREATE INDEX cart_refund_attempt ON billing_cart_refunds(attempt_id);
CREATE INDEX cart_order_owner ON billing_cart_orders(session_id,created_at);
CREATE INDEX cart_order_cart ON billing_cart_orders(cart_id,cart_revision);
CREATE INDEX cart_order_expiry ON billing_cart_orders(status,updated_at);
CREATE INDEX cart_refunded ON billing_cart_refund_items(provider_refund_id);
CREATE INDEX billing_promotion_uses ON billing_promotion_redemptions(code);
CREATE INDEX cart_invitations_order ON cart_invitation_holds(order_id);
CREATE INDEX cart_buyer_email ON billing_cart_orders(buyer_email_hash) WHERE buyer_email_hash IS NOT NULL;
DROP TABLE old33_billing_cart_refunds;
DROP TABLE old33_billing_cart_refund_items;
DROP TABLE old33_cart_invitation_holds;
DROP TABLE old33_billing_cart_events;
DROP TABLE old33_billing_cart_attempts;
DROP TABLE old33_billing_cart_order_items;
DROP TABLE old33_billing_promotion_redemptions;
DROP TABLE old33_billing_cart_orders;
ALTER TABLE direct_carts ADD COLUMN signup_hash TEXT;
CREATE UNIQUE INDEX corporate_signup ON direct_carts(signup_hash) WHERE signup_hash IS NOT NULL;
-- Send a receipt after settlement, before recipients have been chosen.
ALTER TABLE direct_email_outbox RENAME TO old33_direct_email;
CREATE TABLE direct_email_outbox (
 id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES direct_sessions(id), card_id TEXT REFERENCES direct_cards(id),
 verification_id TEXT REFERENCES direct_email_verifications(id), kind TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('pending','sending','accepted','delivered','failed','uncertain','suppressed')),
 provider_id TEXT UNIQUE, error_code TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, not_before TEXT,
 purchase_order_id TEXT UNIQUE REFERENCES billing_cart_orders(id),
 CHECK((card_id IS NOT NULL)+(verification_id IS NOT NULL)+(purchase_order_id IS NOT NULL)=1),
 CHECK(purchase_order_id IS NULL OR kind='company_purchase'),
 FOREIGN KEY(session_id,card_id) REFERENCES direct_cards(session_id,id),
 FOREIGN KEY(session_id,verification_id) REFERENCES direct_email_verifications(session_id,id)
) STRICT;
INSERT INTO direct_email_outbox SELECT *,NULL FROM old33_direct_email;
DROP TABLE old33_direct_email;
CREATE UNIQUE INDEX direct_email_card_once ON direct_email_outbox(card_id,kind) WHERE card_id IS NOT NULL;
CREATE UNIQUE INDEX direct_email_code_once ON direct_email_outbox(verification_id) WHERE verification_id IS NOT NULL;
CREATE INDEX direct_email_pending ON direct_email_outbox(state,created_at,id);
CREATE INDEX direct_email_outbox_due ON direct_email_outbox(state,not_before,created_at,id);
INSERT INTO review_schema_versions VALUES(33,strftime('%Y-%m-%dT%H:%M:%fZ','now'));
