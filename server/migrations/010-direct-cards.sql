-- Standalone deliveries have no hidden event, host account or duplicate card-box record.
CREATE TABLE direct_sessions (
 id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, csrf_token TEXT NOT NULL,
 created_at TEXT NOT NULL, expires_at TEXT NOT NULL, phone_hash TEXT, phone_ciphertext TEXT, verified_at TEXT, restricted_card_id TEXT REFERENCES direct_cards(id)
) STRICT;
CREATE TABLE direct_verifications (
 id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES direct_sessions(id),
 phone_hash TEXT NOT NULL, phone_ciphertext TEXT NOT NULL, code_hash TEXT NOT NULL, code_ciphertext TEXT NOT NULL,
 expires_at TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5),
 consent_at TEXT NOT NULL, used_at TEXT, created_at TEXT NOT NULL, consent_version TEXT NOT NULL DEFAULT 'direct-v1-2026-12-03', UNIQUE(session_id,id)
) STRICT;
CREATE INDEX direct_verification_session ON direct_verifications(session_id,created_at);
CREATE TABLE direct_cards (
 id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES direct_sessions(id),
 request_key TEXT NOT NULL, request_digest TEXT NOT NULL,
 sender_ciphertext TEXT NOT NULL, recipient_ciphertext TEXT NOT NULL, note_ciphertext TEXT NOT NULL, design_ciphertext TEXT NOT NULL,
 gift_ciphertext TEXT, gift_revision INTEGER NOT NULL DEFAULT 1, gift_reviewed_at TEXT, gift_handoff_at TEXT,
 sender_phone_hash TEXT NOT NULL, sender_email_hash TEXT NOT NULL, recipient_phone_hash TEXT NOT NULL, recipient_token_hash TEXT NOT NULL UNIQUE, recipient_token_ciphertext TEXT NOT NULL,
 receipt_token_hash TEXT NOT NULL UNIQUE, receipt_token_ciphertext TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('draft','sent','revoked')),
 created_at TEXT NOT NULL, sent_at TEXT, consent_at TEXT NOT NULL, consent_version TEXT NOT NULL DEFAULT 'direct-v1-2026-12-03',
 refund_requested_at TEXT, refund_reason_ciphertext TEXT,
 UNIQUE(session_id,request_key), UNIQUE(session_id,id)
) STRICT;
CREATE INDEX direct_sender_phone ON direct_cards(sender_phone_hash,created_at);
CREATE INDEX direct_sender_email ON direct_cards(sender_email_hash,created_at);
CREATE INDEX direct_cards_session ON direct_cards(session_id,created_at,id);
CREATE TABLE billing_direct_orders (
 id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES direct_sessions(id), card_id TEXT NOT NULL UNIQUE REFERENCES direct_cards(id),
 item_id TEXT NOT NULL UNIQUE, product TEXT NOT NULL DEFAULT 'premium-card' CHECK(product='premium-card'),
 amount_minor INTEGER NOT NULL CHECK(amount_minor=499), currency TEXT NOT NULL CHECK(currency='usd'), price_id TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('created','pending','paid','failed','expired','partially_refunded','refunded','disputed')),
 entitled INTEGER NOT NULL DEFAULT 0 CHECK(entitled IN (0,1)),
 buyer_ciphertext TEXT NOT NULL, customer_id TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
 FOREIGN KEY(session_id,card_id) REFERENCES direct_cards(session_id,id)
) STRICT;
CREATE TABLE billing_direct_attempts (
 id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES billing_direct_orders(id),
 state TEXT NOT NULL CHECK(state IN ('creating','open','paid','failed','expired')),
 provider TEXT NOT NULL DEFAULT 'stripe' CHECK(provider='stripe'),
 provider_session_id TEXT UNIQUE, payment_intent_id TEXT UNIQUE, checkout_ciphertext TEXT,
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL
) STRICT;
CREATE UNIQUE INDEX billing_direct_one_open ON billing_direct_attempts(order_id) WHERE state IN ('creating','open');
CREATE TABLE billing_direct_refunds (
 provider_refund_id TEXT PRIMARY KEY, attempt_id TEXT NOT NULL REFERENCES billing_direct_attempts(id),
 amount_minor INTEGER NOT NULL CHECK(amount_minor>0 AND amount_minor<=499), currency TEXT NOT NULL CHECK(currency='usd'),
 status TEXT NOT NULL CHECK(status IN ('pending','requires_action','succeeded','failed','canceled')), updated_at TEXT NOT NULL
) STRICT;
CREATE TABLE direct_sms_outbox (
 id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES direct_sessions(id), card_id TEXT REFERENCES direct_cards(id),
 verification_id TEXT REFERENCES direct_verifications(id), kind TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('pending','sending','accepted','delivered','failed','uncertain','suppressed')),
 attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 3), provider_sid TEXT UNIQUE,
 error_code TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
 CHECK((card_id IS NULL)<>(verification_id IS NULL)),
 FOREIGN KEY(session_id,card_id) REFERENCES direct_cards(session_id,id),
 FOREIGN KEY(session_id,verification_id) REFERENCES direct_verifications(session_id,id)
) STRICT;
CREATE UNIQUE INDEX direct_sms_card_once ON direct_sms_outbox(card_id,kind) WHERE card_id IS NOT NULL;
CREATE UNIQUE INDEX direct_sms_code_once ON direct_sms_outbox(verification_id) WHERE verification_id IS NOT NULL;
CREATE INDEX direct_sms_pending ON direct_sms_outbox(state,created_at,id);
CREATE TABLE direct_sms_suppressions (phone_hash TEXT PRIMARY KEY, created_at TEXT NOT NULL) STRICT;
ALTER TABLE studio_jobs ADD COLUMN direct_card_id TEXT REFERENCES direct_cards(id);
CREATE UNIQUE INDEX studio_direct_art ON studio_jobs(direct_card_id) WHERE direct_card_id IS NOT NULL;
INSERT INTO runtime_settings VALUES('direct_cards_enabled','1');
INSERT INTO runtime_settings VALUES('direct_sms_enabled','1');
INSERT INTO review_schema_versions VALUES(10,strftime('%Y-%m-%dT%H:%M:%fZ','now'));
