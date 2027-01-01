ALTER TABLE billing.billing_cart_orders ADD COLUMN buyer_email_hash TEXT;
ALTER TABLE billing.billing_cart_orders ADD COLUMN unused_refund_key TEXT;
ALTER TABLE billing.billing_cart_orders ADD COLUMN unused_refund_id TEXT;
CREATE INDEX cart_buyer_email ON billing.billing_cart_orders(buyer_email_hash) WHERE buyer_email_hash IS NOT NULL;
