-- Add direct PayPal without rewriting deployed application migrations 001–004.
ALTER TABLE billing.direct_attempts DROP CONSTRAINT direct_attempts_provider_check;
ALTER TABLE billing.direct_attempts ADD CONSTRAINT direct_attempts_provider_check
 CHECK(provider IN ('stripe','paypal'));
