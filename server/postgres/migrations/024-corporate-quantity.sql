-- Personal purchases remain capped at 100 by the application. The larger
-- limit is reserved for verified prepaid corporate email campaigns.
ALTER TABLE billing.billing_cart_orders
 DROP CONSTRAINT billing_cart_orders_quantity_check,
 ADD CONSTRAINT billing_cart_orders_quantity_check CHECK(quantity BETWEEN 1 AND 5000);
ALTER TABLE billing.promotion_redemptions
 DROP CONSTRAINT promotion_redemptions_quantity_check,
 ADD CONSTRAINT promotion_redemptions_quantity_check CHECK(quantity BETWEEN 1 AND 5000);
ALTER TABLE cards.direct_carts ADD COLUMN signup_hash TEXT;
CREATE UNIQUE INDEX corporate_signup ON cards.direct_carts(signup_hash) WHERE signup_hash IS NOT NULL;
ALTER TABLE platform.direct_email_outbox
 ADD COLUMN purchase_order_id TEXT UNIQUE REFERENCES billing.billing_cart_orders(id),
 DROP CONSTRAINT direct_email_outbox_check,
 ADD CONSTRAINT direct_email_outbox_reference CHECK(num_nonnulls(card_id,verification_id,purchase_order_id)=1),
 ADD CONSTRAINT direct_email_outbox_purchase CHECK(purchase_order_id IS NULL OR kind='company_purchase');
