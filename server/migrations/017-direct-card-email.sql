-- Independent email verification and delivery. Retained SMS records keep their existing columns and queues.
ALTER TABLE direct_sessions ADD COLUMN email_hash TEXT;
ALTER TABLE direct_sessions ADD COLUMN email_ciphertext TEXT;
ALTER TABLE direct_sessions ADD COLUMN email_verified_at TEXT;
ALTER TABLE direct_cards ADD COLUMN delivery_channel TEXT NOT NULL DEFAULT 'sms' CHECK(delivery_channel IN ('sms','email'));
ALTER TABLE direct_cards ADD COLUMN recipient_email_hash TEXT CHECK (
 (delivery_channel='sms' AND recipient_email_hash IS NULL) OR
 (delivery_channel='email' AND recipient_email_hash IS NOT NULL AND sender_phone_hash='' AND recipient_phone_hash='')
);
CREATE INDEX direct_recipient_email ON direct_cards(recipient_email_hash) WHERE delivery_channel='email';
CREATE TABLE direct_email_verifications (
 id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES direct_sessions(id),
 email_hash TEXT NOT NULL, email_ciphertext TEXT NOT NULL, code_hash TEXT NOT NULL, code_ciphertext TEXT NOT NULL,
 expires_at TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5),
 consent_at TEXT NOT NULL, used_at TEXT, created_at TEXT NOT NULL, UNIQUE(session_id,id)
) STRICT;
CREATE INDEX direct_email_verification_session ON direct_email_verifications(session_id,created_at);
CREATE TABLE direct_email_outbox (
 id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES direct_sessions(id), card_id TEXT REFERENCES direct_cards(id),
 verification_id TEXT REFERENCES direct_email_verifications(id), kind TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('pending','sending','accepted','delivered','failed','uncertain','suppressed')),
 provider_id TEXT UNIQUE, error_code TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
 CHECK((card_id IS NULL)<>(verification_id IS NULL)),
 FOREIGN KEY(session_id,card_id) REFERENCES direct_cards(session_id,id),
 FOREIGN KEY(session_id,verification_id) REFERENCES direct_email_verifications(session_id,id)
) STRICT;
CREATE UNIQUE INDEX direct_email_card_once ON direct_email_outbox(card_id,kind) WHERE card_id IS NOT NULL;
CREATE UNIQUE INDEX direct_email_code_once ON direct_email_outbox(verification_id) WHERE verification_id IS NOT NULL;
CREATE INDEX direct_email_pending ON direct_email_outbox(state,created_at,id);
CREATE TABLE direct_email_suppressions (email_hash TEXT PRIMARY KEY, created_at TEXT NOT NULL) STRICT;
INSERT INTO review_schema_versions VALUES(17,strftime('%Y-%m-%dT%H:%M:%fZ','now'));
