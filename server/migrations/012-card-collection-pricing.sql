-- Extend card prices while preserving retained orders, ciphertext, attempts and entitlements.
CREATE TABLE billing_direct_orders_repriced (
 id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES direct_sessions(id), card_id TEXT NOT NULL UNIQUE REFERENCES direct_cards(id),
 item_id TEXT NOT NULL UNIQUE, product TEXT NOT NULL DEFAULT 'premium-card' CHECK(product='premium-card'),
 amount_minor INTEGER NOT NULL CHECK(amount_minor BETWEEN 1 AND 499), currency TEXT NOT NULL CHECK(currency='usd'), price_id TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('created','pending','paid','failed','expired','partially_refunded','refunded','disputed')),
 entitled INTEGER NOT NULL DEFAULT 0 CHECK(entitled IN (0,1)),
 buyer_ciphertext TEXT NOT NULL, customer_id TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
 FOREIGN KEY(session_id,card_id) REFERENCES direct_cards(session_id,id)
) STRICT;
INSERT INTO billing_direct_orders_repriced(rowid,id,session_id,card_id,item_id,product,amount_minor,currency,price_id,status,entitled,buyer_ciphertext,customer_id,created_at,updated_at) SELECT rowid,id,session_id,card_id,item_id,product,amount_minor,currency,price_id,status,entitled,buyer_ciphertext,customer_id,created_at,updated_at FROM billing_direct_orders;
CREATE TABLE billing_direct_attempts_repriced (
 id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES billing_direct_orders_repriced(id),
 state TEXT NOT NULL CHECK(state IN ('creating','open','paid','failed','expired')),
 provider TEXT NOT NULL DEFAULT 'stripe' CHECK(provider IN ('stripe','paypal')),
 provider_session_id TEXT UNIQUE, payment_intent_id TEXT UNIQUE, checkout_ciphertext TEXT,
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL
) STRICT;
INSERT INTO billing_direct_attempts_repriced(rowid,id,order_id,state,provider,provider_session_id,payment_intent_id,checkout_ciphertext,created_at,updated_at) SELECT rowid,id,order_id,state,provider,provider_session_id,payment_intent_id,checkout_ciphertext,created_at,updated_at FROM billing_direct_attempts;
CREATE TABLE billing_direct_refunds_repriced (
 provider_refund_id TEXT PRIMARY KEY, attempt_id TEXT NOT NULL REFERENCES billing_direct_attempts_repriced(id),
 amount_minor INTEGER NOT NULL CHECK(amount_minor>0 AND amount_minor<=499), currency TEXT NOT NULL CHECK(currency='usd'),
 status TEXT NOT NULL CHECK(status IN ('pending','requires_action','succeeded','failed','canceled')), updated_at TEXT NOT NULL
) STRICT;
INSERT INTO billing_direct_refunds_repriced(rowid,provider_refund_id,attempt_id,amount_minor,currency,status,updated_at) SELECT rowid,provider_refund_id,attempt_id,amount_minor,currency,status,updated_at FROM billing_direct_refunds;
CREATE TABLE billing_order_items_repriced (
 id TEXT PRIMARY KEY, order_id TEXT NOT NULL UNIQUE, event_id TEXT NOT NULL,
 product TEXT NOT NULL CHECK(product IN ('premium-card','event-book')), target_id TEXT NOT NULL,
 card_id TEXT, snapshot_id TEXT, amount_minor INTEGER NOT NULL CHECK((amount_minor BETWEEN 1 AND 499 OR amount_minor IN (1500,3000,7900))),
 currency TEXT NOT NULL CHECK(currency='usd'), price_id TEXT NOT NULL,
 CHECK((product='premium-card' AND card_id IS NOT NULL AND card_id=target_id AND snapshot_id IS NULL AND amount_minor BETWEEN 1 AND 499) OR
       (product='event-book' AND card_id IS NULL AND snapshot_id IS NOT NULL AND target_id=event_id AND amount_minor IN (1500,3000,7900))),
 UNIQUE(id,product,target_id),
 FOREIGN KEY(event_id,order_id) REFERENCES billing_orders(event_id,id),
 FOREIGN KEY(event_id,card_id) REFERENCES cards(event_id,id),
 FOREIGN KEY(event_id,snapshot_id) REFERENCES book_snapshots(event_id,id)
) STRICT;
INSERT INTO billing_order_items_repriced(rowid,id,order_id,event_id,product,target_id,card_id,snapshot_id,amount_minor,currency,price_id) SELECT rowid,id,order_id,event_id,product,target_id,card_id,snapshot_id,amount_minor,currency,price_id FROM billing_order_items;
CREATE TABLE billing_entitlements_repriced (
 id TEXT PRIMARY KEY, item_id TEXT NOT NULL REFERENCES billing_order_items_repriced(id),
 product TEXT NOT NULL CHECK(product IN ('premium-card','event-book')), target_id TEXT NOT NULL,
 active INTEGER NOT NULL CHECK(active IN (0,1)), granted_at TEXT NOT NULL, revoked_at TEXT,
 UNIQUE(product,target_id),
 FOREIGN KEY(item_id,product,target_id) REFERENCES billing_order_items_repriced(id,product,target_id)
) STRICT;
INSERT INTO billing_entitlements_repriced(rowid,id,item_id,product,target_id,active,granted_at,revoked_at) SELECT rowid,id,item_id,product,target_id,active,granted_at,revoked_at FROM billing_entitlements;
DROP TABLE billing_direct_refunds;
DROP TABLE billing_direct_attempts;
DROP TABLE billing_direct_orders;
DROP TABLE billing_entitlements;
DROP TABLE billing_order_items;
ALTER TABLE billing_direct_orders_repriced RENAME TO billing_direct_orders;
ALTER TABLE billing_direct_attempts_repriced RENAME TO billing_direct_attempts;
ALTER TABLE billing_direct_refunds_repriced RENAME TO billing_direct_refunds;
ALTER TABLE billing_order_items_repriced RENAME TO billing_order_items;
ALTER TABLE billing_entitlements_repriced RENAME TO billing_entitlements;
CREATE UNIQUE INDEX billing_direct_one_open ON billing_direct_attempts(order_id) WHERE state IN ('creating','open');
CREATE INDEX billing_item_target ON billing_order_items(product,target_id);
INSERT INTO review_schema_versions VALUES(12,strftime('%Y-%m-%dT%H:%M:%fZ','now'));
