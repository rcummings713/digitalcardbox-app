CREATE TABLE direct_carts (
 id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES direct_sessions(id),
 status TEXT NOT NULL CHECK(status IN ('open','checkout','ordered','abandoned')),
 revision INTEGER NOT NULL DEFAULT 1, sender_ciphertext TEXT,
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL
) STRICT;
CREATE UNIQUE INDEX direct_cart_active ON direct_carts(session_id) WHERE status IN ('open','checkout');

CREATE TABLE direct_cart_lines (
 id TEXT PRIMARY KEY, cart_id TEXT NOT NULL REFERENCES direct_carts(id), request_key TEXT NOT NULL,
 kind TEXT NOT NULL DEFAULT 'card' CHECK(kind IN ('card','invitation','save-the-date')),
 request_digest TEXT NOT NULL, design_ciphertext TEXT NOT NULL, note_ciphertext TEXT NOT NULL, fallback TEXT NOT NULL DEFAULT 'friend',
 gift_ciphertext TEXT, gift_revision INTEGER NOT NULL DEFAULT 1, gift_reviewed_at TEXT,
 event_id TEXT REFERENCES events(id), stationery_design_id TEXT, stationery_revision INTEGER,
 position INTEGER NOT NULL, revision INTEGER NOT NULL DEFAULT 1,
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE(cart_id,request_key)
) STRICT;

CREATE TABLE direct_cart_recipients (
 id TEXT PRIMARY KEY, line_id TEXT NOT NULL REFERENCES direct_cart_lines(id),
 contact_ciphertext TEXT NOT NULL,            -- {name,firstName,nameOnCard,email,phone}
 channel TEXT NOT NULL CHECK(channel IN ('email','sms')),
 source TEXT NOT NULL CHECK(source IN ('typed','pasted','file','device','google','contacts','opted_in')),
 phone_origin TEXT CHECK(phone_origin IN ('typed','pasted','opted_in')),   -- how the number was entered
 address_hash TEXT NOT NULL,
 note_ciphertext TEXT,                        -- only when this person has a different note
 position INTEGER NOT NULL, created_at TEXT NOT NULL,
 UNIQUE(line_id,address_hash),
 CHECK(channel='email' OR (phone_origin IS NOT NULL AND source IN ('typed','pasted','contacts','opted_in')))               -- DECISION-9: no texts to imported numbers
) STRICT;

CREATE TABLE billing_bulk_discounts (          -- section 7.9. Rows are never edited, only replaced.
 id TEXT PRIMARY KEY, label TEXT NOT NULL CHECK(length(label) BETWEEN 1 AND 40),
 starts_at TEXT NOT NULL, ends_at TEXT, enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
 created_by TEXT NOT NULL REFERENCES hosts(id), created_at TEXT NOT NULL, disabled_at TEXT,
 CHECK(ends_at IS NULL OR ends_at>starts_at)
) STRICT;
CREATE UNIQUE INDEX billing_bulk_discount_live ON billing_bulk_discounts(enabled) WHERE enabled=1;

CREATE TABLE billing_bulk_discount_steps (
 discount_id TEXT NOT NULL REFERENCES billing_bulk_discounts(id),
 min_quantity INTEGER NOT NULL CHECK(min_quantity BETWEEN 2 AND 100),
 kind TEXT NOT NULL CHECK(kind IN ('percent','amount','price')),
 value INTEGER NOT NULL CHECK(value>0), CHECK(kind<>'percent' OR value<=90),
 PRIMARY KEY(discount_id,min_quantity)
) STRICT;

CREATE TABLE billing_cart_orders (
 id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES direct_sessions(id),
 cart_id TEXT NOT NULL REFERENCES direct_carts(id), cart_revision INTEGER NOT NULL,
 product TEXT NOT NULL DEFAULT 'premium-card' CHECK(product='premium-card'),
 quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 100),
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
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
 CHECK(amount_minor=0 OR amount_minor>=50), CHECK((discount_source='none')=(discount_minor=0)),
 CHECK((discount_source='bulk')=(bulk_discount_id IS NOT NULL))
) STRICT;

CREATE TABLE billing_cart_order_items (
 id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES billing_cart_orders(id),
 card_id TEXT NOT NULL UNIQUE REFERENCES direct_cards(id), line_id TEXT NOT NULL, recipient_id TEXT NOT NULL, refund_due INTEGER NOT NULL DEFAULT 0,
 paid_minor INTEGER NOT NULL CHECK(paid_minor>=0),   -- after discount. Items add up to amount_minor.
 state TEXT NOT NULL CHECK(state IN ('waiting','sent','not_sent','refunded')),
 resend_count INTEGER NOT NULL DEFAULT 0 CHECK(resend_count BETWEEN 0 AND 2)
) STRICT;
CREATE INDEX billing_cart_items_order ON billing_cart_order_items(order_id);

-- billing_cart_attempts and billing_cart_refunds: copy the columns of billing_direct_attempts and
-- billing_direct_refunds, point them at the new parents, and use CHECK(amount_minor>0) on refunds.
-- Keep the partial unique index that allows one open attempt per order.

CREATE TABLE direct_card_artwork (             -- fixes BUG-6: one photo, many cards
 card_id TEXT PRIMARY KEY REFERENCES direct_cards(id), job_id TEXT NOT NULL REFERENCES studio_jobs(id)
) STRICT;
ALTER TABLE studio_jobs ADD COLUMN cart_line_id TEXT REFERENCES direct_cart_lines(id);  -- fixes BUG-7

CREATE TABLE billing_cart_attempts (
 id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES billing_cart_orders(id),
 state TEXT NOT NULL CHECK(state IN ('creating','open','paid','failed','expired')),
 provider TEXT NOT NULL DEFAULT 'stripe' CHECK(provider IN ('stripe','paypal')),
 provider_session_id TEXT UNIQUE, payment_intent_id TEXT UNIQUE, checkout_ciphertext TEXT, host_customer_id TEXT,
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL
) STRICT;
CREATE TABLE billing_cart_refunds (
 provider_refund_id TEXT PRIMARY KEY, attempt_id TEXT NOT NULL REFERENCES billing_cart_attempts(id),
 amount_minor INTEGER NOT NULL CHECK(amount_minor>0), currency TEXT NOT NULL CHECK(currency='usd'),
 status TEXT NOT NULL CHECK(status IN ('pending','requires_action','succeeded','failed','canceled')), updated_at TEXT NOT NULL
) STRICT;

CREATE UNIQUE INDEX billing_cart_open ON billing_cart_attempts(order_id) WHERE state IN ('creating','open');
CREATE INDEX cart_attempt_order ON billing_cart_attempts(order_id,created_at);
CREATE INDEX cart_refund_attempt ON billing_cart_refunds(attempt_id);
CREATE INDEX cart_order_owner ON billing_cart_orders(session_id,created_at);
CREATE INDEX cart_order_cart ON billing_cart_orders(cart_id,cart_revision);
CREATE INDEX cart_order_expiry ON billing_cart_orders(status,updated_at);
CREATE INDEX cart_expiry ON direct_carts(status,updated_at);
CREATE INDEX cart_line_list ON direct_cart_lines(cart_id,position);
CREATE INDEX cart_recipient_list ON direct_cart_recipients(line_id,position);
CREATE INDEX cart_art ON studio_jobs(cart_line_id);
CREATE INDEX card_art_job ON direct_card_artwork(job_id);
CREATE TABLE direct_cart_artwork (
 line_id TEXT PRIMARY KEY REFERENCES direct_cart_lines(id) ON DELETE CASCADE, job_id TEXT NOT NULL REFERENCES studio_jobs(id)
) STRICT;
CREATE INDEX cart_art_job ON direct_cart_artwork(job_id);
CREATE TABLE direct_cart_requests (
 line_id TEXT NOT NULL REFERENCES direct_cart_lines(id) ON DELETE CASCADE, request_key TEXT NOT NULL, digest TEXT NOT NULL,result TEXT NOT NULL, PRIMARY KEY(line_id,request_key)
) STRICT;
CREATE TABLE billing_cart_refund_items (
 item_id TEXT PRIMARY KEY REFERENCES billing_cart_order_items(id),request_key TEXT NOT NULL,provider_refund_id TEXT
) STRICT;
CREATE INDEX cart_refunded ON billing_cart_refund_items(provider_refund_id);
CREATE TABLE billing_cart_events (id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES billing_cart_orders(id),created_at TEXT NOT NULL) STRICT;
ALTER TABLE billing_promotion_redemptions RENAME TO previous_redemptions;
DROP INDEX billing_promotion_uses;
CREATE TABLE billing_promotion_redemptions (
 id TEXT PRIMARY KEY, code TEXT NOT NULL REFERENCES billing_promotions(code),
 event_order_id TEXT UNIQUE REFERENCES billing_orders(id),
 direct_order_id TEXT UNIQUE REFERENCES billing_direct_orders(id),
 amount_minor INTEGER NOT NULL CHECK(amount_minor>=0), base_amount_minor INTEGER NOT NULL CHECK(base_amount_minor>amount_minor),
 authorized_host_id TEXT REFERENCES hosts(id), audience TEXT NOT NULL CHECK(audience IN ('public','customer','internal')),
 created_at TEXT NOT NULL, cart_order_id TEXT UNIQUE REFERENCES billing_cart_orders(id),quantity INTEGER NOT NULL DEFAULT 1 CHECK(quantity BETWEEN 1 AND 100),
 CHECK((event_order_id IS NOT NULL)+(direct_order_id IS NOT NULL)+(cart_order_id IS NOT NULL)=1)
) STRICT;
CREATE INDEX billing_promotion_uses ON billing_promotion_redemptions(code);

INSERT INTO billing_promotion_redemptions SELECT *,NULL,1 FROM previous_redemptions;
DROP TABLE previous_redemptions;
INSERT INTO review_schema_versions VALUES(26,strftime('%Y-%m-%dT%H:%M:%fZ','now'));
