CREATE TABLE identity.admin_access_grants (
 host_id TEXT PRIMARY KEY REFERENCES identity.customers(id), issuer TEXT NOT NULL, subject TEXT NOT NULL,
 granted_by TEXT NOT NULL REFERENCES identity.customers(id), granted_at TIMESTAMPTZ NOT NULL, expires_at TIMESTAMPTZ NOT NULL,
 revoked_at TIMESTAMPTZ, UNIQUE(issuer,subject)
);
CREATE TABLE billing.promotions (
 code TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('price','amount','percent')),
 value BIGINT NOT NULL CHECK(value>=0), product TEXT NOT NULL CHECK(product IN ('premium-card','event-book','all')),
 audience TEXT NOT NULL CHECK(audience IN ('public','customer','internal')),
 target_host_id TEXT REFERENCES identity.customers(id), starts_at TIMESTAMPTZ NOT NULL, ends_at TIMESTAMPTZ NOT NULL,
 max_uses BIGINT NOT NULL CHECK(max_uses>0), enabled BIGINT NOT NULL CHECK(enabled IN (0,1)),
 created_by TEXT NOT NULL REFERENCES identity.customers(id), created_at TIMESTAMPTZ NOT NULL,
 CHECK((audience='customer')=(target_host_id IS NOT NULL))
);
CREATE TABLE billing.promotion_redemptions (
 id TEXT PRIMARY KEY, code TEXT NOT NULL REFERENCES billing.promotions(code),
 event_order_id TEXT UNIQUE REFERENCES billing.orders(id),
 direct_order_id TEXT UNIQUE REFERENCES billing.direct_orders(id),
 amount_minor BIGINT NOT NULL CHECK(amount_minor>=0), base_amount_minor BIGINT NOT NULL CHECK(base_amount_minor>amount_minor),
 authorized_host_id TEXT REFERENCES identity.customers(id), audience TEXT NOT NULL CHECK(audience IN ('public','customer','internal')),
 created_at TIMESTAMPTZ NOT NULL, CHECK((event_order_id IS NULL)<>(direct_order_id IS NULL))
);
CREATE INDEX billing_promotion_uses ON billing.promotion_redemptions(code);
