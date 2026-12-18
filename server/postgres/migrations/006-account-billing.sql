-- Additive provider references. No card credentials or separate customer identity.
CREATE TABLE billing.customers (
 host_id TEXT NOT NULL REFERENCES identity.customers(id), mode TEXT NOT NULL CHECK(mode IN ('test','live')),
 operation_key TEXT NOT NULL UNIQUE, customer_id TEXT UNIQUE, created_at TIMESTAMPTZ NOT NULL,
 PRIMARY KEY(host_id,mode)
);
CREATE INDEX billing_host_history ON billing.orders(buyer_host_id,created_at,id);
