-- Allow the fixed collection price and bounded promotions. Existing orders
-- retain their original amount, provider reference and entitlement.
ALTER TABLE billing.direct_orders
  DROP CONSTRAINT direct_orders_amount_minor_check,
  ADD CONSTRAINT direct_orders_amount_minor_check CHECK (amount_minor BETWEEN 1 AND 499);

ALTER TABLE billing.order_items
  DROP CONSTRAINT order_items_amount_minor_check,
  DROP CONSTRAINT order_items_check,
  ADD CONSTRAINT order_items_product_scope_check CHECK (
    (product = 'premium-card' AND card_id IS NOT NULL AND card_id = target_id
      AND snapshot_id IS NULL AND amount_minor BETWEEN 1 AND 499)
    OR
    (product = 'event-book' AND card_id IS NULL AND snapshot_id IS NOT NULL
      AND target_id = event_id AND amount_minor IN (1500, 3000, 7900))
  );
