CREATE TABLE admin_access_grants (
 host_id TEXT PRIMARY KEY REFERENCES hosts(id), issuer TEXT NOT NULL, subject TEXT NOT NULL,
 granted_by TEXT NOT NULL REFERENCES hosts(id), granted_at TEXT NOT NULL, expires_at TEXT NOT NULL,
 revoked_at TEXT, UNIQUE(issuer,subject)
) STRICT;
CREATE TABLE billing_promotions (
 code TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('price','amount','percent')),
 value INTEGER NOT NULL CHECK(value>=0), product TEXT NOT NULL CHECK(product IN ('premium-card','event-book','all')),
 audience TEXT NOT NULL CHECK(audience IN ('public','customer','internal')),
 target_host_id TEXT REFERENCES hosts(id), starts_at TEXT NOT NULL, ends_at TEXT NOT NULL,
 max_uses INTEGER NOT NULL CHECK(max_uses>0), enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
 created_by TEXT NOT NULL REFERENCES hosts(id), created_at TEXT NOT NULL,
 CHECK((audience='customer')=(target_host_id IS NOT NULL))
) STRICT;
CREATE TABLE billing_promotion_redemptions (
 id TEXT PRIMARY KEY, code TEXT NOT NULL REFERENCES billing_promotions(code),
 event_order_id TEXT UNIQUE REFERENCES billing_orders(id),
 direct_order_id TEXT UNIQUE REFERENCES billing_direct_orders(id),
 amount_minor INTEGER NOT NULL CHECK(amount_minor>=0), base_amount_minor INTEGER NOT NULL CHECK(base_amount_minor>amount_minor),
 authorized_host_id TEXT REFERENCES hosts(id), audience TEXT NOT NULL CHECK(audience IN ('public','customer','internal')),
 created_at TEXT NOT NULL, CHECK((event_order_id IS NULL)<>(direct_order_id IS NULL))
) STRICT;
CREATE INDEX billing_promotion_uses ON billing_promotion_redemptions(code);
INSERT INTO review_schema_versions VALUES(18,strftime('%Y-%m-%dT%H:%M:%fZ','now'));
