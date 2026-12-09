-- Add provider scope without rewriting the applied baseline or Stripe history.
ALTER TABLE billing.payment_attempts ADD COLUMN provider TEXT NOT NULL DEFAULT 'stripe'
 CHECK(provider IN ('stripe','paypal'));
ALTER TABLE billing.provider_events DROP CONSTRAINT provider_events_provider_check;
ALTER TABLE billing.provider_events ADD CONSTRAINT provider_events_provider_check
 CHECK(provider IN ('stripe','paypal'));
