-- Preserve legacy orders, row IDs and entitlement references while admitting the flat book price.
CREATE TABLE billing_order_items_repriced (
 id TEXT PRIMARY KEY, order_id TEXT NOT NULL UNIQUE, event_id TEXT NOT NULL,
 product TEXT NOT NULL CHECK(product IN ('premium-card','event-book')), target_id TEXT NOT NULL,
 card_id TEXT, snapshot_id TEXT, amount_minor INTEGER NOT NULL CHECK((amount_minor BETWEEN 1 AND 499 OR amount_minor IN (1499,1500,3000,7900))),
 currency TEXT NOT NULL CHECK(currency='usd'), price_id TEXT NOT NULL,
 CHECK((product='premium-card' AND card_id IS NOT NULL AND card_id=target_id AND snapshot_id IS NULL AND amount_minor BETWEEN 1 AND 499) OR
       (product='event-book' AND card_id IS NULL AND snapshot_id IS NOT NULL AND target_id=event_id AND amount_minor IN (1499,1500,3000,7900))),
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
DROP TABLE billing_entitlements;
DROP TABLE billing_order_items;
ALTER TABLE billing_order_items_repriced RENAME TO billing_order_items;
ALTER TABLE billing_entitlements_repriced RENAME TO billing_entitlements;
CREATE INDEX billing_item_target ON billing_order_items(product,target_id);
INSERT INTO review_schema_versions VALUES(19,strftime('%Y-%m-%dT%H:%M:%fZ','now'));
