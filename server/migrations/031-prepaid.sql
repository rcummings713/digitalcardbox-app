ALTER TABLE billing_cart_orders ADD COLUMN buyer_email_hash TEXT;
ALTER TABLE billing_cart_orders ADD COLUMN unused_refund_key TEXT;
ALTER TABLE billing_cart_orders ADD COLUMN unused_refund_id TEXT;
CREATE INDEX cart_buyer_email ON billing_cart_orders(buyer_email_hash) WHERE buyer_email_hash IS NOT NULL;
INSERT INTO review_schema_versions VALUES(31,strftime('%Y-%m-%dT%H:%M:%fZ','now'));
