-- Preserve existing standalone purchases, attempts, refunds and ordering.
CREATE TABLE billing_direct_attempts_wallets (
 id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES billing_direct_orders(id),
 state TEXT NOT NULL CHECK(state IN ('creating','open','paid','failed','expired')),
 provider TEXT NOT NULL DEFAULT 'stripe' CHECK(provider IN ('stripe','paypal')),
 provider_session_id TEXT UNIQUE, payment_intent_id TEXT UNIQUE, checkout_ciphertext TEXT,
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL
) STRICT;
CREATE TABLE billing_direct_refunds_wallets (
 provider_refund_id TEXT PRIMARY KEY, attempt_id TEXT NOT NULL REFERENCES billing_direct_attempts_wallets(id),
 amount_minor INTEGER NOT NULL CHECK(amount_minor>0 AND amount_minor<=499), currency TEXT NOT NULL CHECK(currency='usd'),
 status TEXT NOT NULL CHECK(status IN ('pending','requires_action','succeeded','failed','canceled')), updated_at TEXT NOT NULL
) STRICT;
INSERT INTO billing_direct_attempts_wallets(rowid,id,order_id,state,provider,provider_session_id,payment_intent_id,checkout_ciphertext,created_at,updated_at)
 SELECT rowid,id,order_id,state,provider,provider_session_id,payment_intent_id,checkout_ciphertext,created_at,updated_at FROM billing_direct_attempts;
INSERT INTO billing_direct_refunds_wallets(rowid,provider_refund_id,attempt_id,amount_minor,currency,status,updated_at)
 SELECT rowid,provider_refund_id,attempt_id,amount_minor,currency,status,updated_at FROM billing_direct_refunds;
DROP TABLE billing_direct_refunds;
DROP TABLE billing_direct_attempts;
ALTER TABLE billing_direct_attempts_wallets RENAME TO billing_direct_attempts;
ALTER TABLE billing_direct_refunds_wallets RENAME TO billing_direct_refunds;
CREATE UNIQUE INDEX billing_direct_one_open ON billing_direct_attempts(order_id) WHERE state IN ('creating','open');
INSERT INTO review_schema_versions VALUES(11,strftime('%Y-%m-%dT%H:%M:%fZ','now'));
