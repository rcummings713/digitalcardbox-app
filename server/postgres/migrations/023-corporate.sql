ALTER TABLE cards.direct_carts ADD COLUMN campaign_ciphertext TEXT;
ALTER TABLE billing.billing_cart_order_items ADD COLUMN acknowledged_at TEXT;
ALTER TABLE billing.billing_bulk_discounts ADD COLUMN team_rate INTEGER NOT NULL DEFAULT 0 CHECK(team_rate IN (0,1,2));
CREATE UNIQUE INDEX corporate_active_rate ON billing.billing_bulk_discounts(team_rate) WHERE team_rate=1;
CREATE TABLE platform.corporate_requests (
 id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES cards.direct_sessions(id),
 request_key TEXT NOT NULL, details_ciphertext TEXT NOT NULL, created_at TEXT NOT NULL,
 state TEXT NOT NULL DEFAULT 'new' CHECK(state IN ('new','reviewed','closed')),
 UNIQUE(session_id,request_key)
);
