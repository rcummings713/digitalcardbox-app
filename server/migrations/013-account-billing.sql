-- Provider references only. Card credentials remain at Stripe.
CREATE TABLE billing_customers (
 host_id TEXT NOT NULL REFERENCES hosts(id), mode TEXT NOT NULL CHECK(mode IN ('test','live')),
 operation_key TEXT NOT NULL UNIQUE, customer_id TEXT UNIQUE, created_at TEXT NOT NULL,
 PRIMARY KEY(host_id,mode)
) STRICT;
CREATE INDEX billing_host_history ON billing_orders(buyer_host_id,created_at,id);
INSERT INTO review_schema_versions VALUES(13,strftime('%Y-%m-%dT%H:%M:%fZ','now'));
