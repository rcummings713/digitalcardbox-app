# ADR 0016: requested gift services and sandbox purchase methods

Date: 3 December 2026. Status: accepted for isolated DEV implementation; live sales remain deferred.

The later [ADR 0020](0020-payment-production-readiness.md) prepares explicit PROD live adapters on ADR 0019. The sandbox-only statements below describe the original DEV decision; customer activation remains gated.

## Context

The business owner requests PayPal, Venmo, Cash App and Zelle for sending gifts, and Apple Pay, credit cards, Google Pay, Amazon Pay and PayPal for card purchases. The four gift services already use reviewed external handoffs. Product checkout under ADR 0012 currently filters Stripe-hosted sandbox Checkout to cards.

The owner confirmed that the business's payment-processing account is registered in the **United States**. Stripe's PayPal method is limited to supported European merchant locations, so this business uses a direct PayPal integration for that purchase method. This decision explicitly extends ADR 0012's single-processor choice for product purchases; it does not approve integrated gift processing or a live-payment rollout. Provider account eligibility and activation still require verification during setup. See [Stripe PayPal eligibility](https://docs.stripe.com/payments/paypal).

## Decision

Keep the existing four Gifts routes and their destination/version/acknowledgment rules. No provider API registration is required for these external recipient profiles. A handoff remains unconfirmed, and Zelle remains guidance to use the guest's participating bank.

Keep full-page Stripe-hosted Checkout for credit cards and compatible Apple Pay/Google Pay wallets. Add Amazon Pay to the server allowlist only when `STRIPE_AMAZON_PAY_ENABLED=true`, after the owner enables it in the matching Stripe sandbox. Account configuration and device eligibility determine the methods shown by Stripe; server readiness is not a completed wallet transaction.

Add a second, sandbox-only product processor using PayPal Orders v2. Use fixed sandbox API/approval origins, server OAuth credentials, one fixed-USD purchase unit and the configured seller merchant ID. Store opaque order/attempt references; do not send invitation tokens, gift identifiers or private card text. The same authorized buyer explicitly captures an approved order with a CSRF-protected POST. Returning from PayPal or reading a receipt never captures money or grants access.

Verify PayPal event signatures using its sandbox verification API and the registered webhook ID. Retrieve authoritative order/refund/dispute state and match the seller, amount, currency, order and attempt before granting or revoking an entitlement. Capture/create retries retain their provider idempotency identity. Existing full-refund/dispute revocation and partial-refund policies continue. Provider calls stay outside database transactions.

Migration `009-product-wallets.sql` adds a provider discriminator to existing Billing attempts, defaults retained attempts to Stripe, and broadens the provider-event constraint while preserving receipts. Reuse the existing orders/items/refunds/entitlements and frozen Book snapshots. No parallel financial ledger, new database, key rotation or record reset is introduced. Production PostgreSQL foundations remain DCB-E18; checkout behavior remains DCB-E10 #100/#103–105.

## Operations and acceptance

The owner configures the matching accounts and private values using [PAYMENT_PROVIDER_SETUP.md](../specs/PAYMENT_PROVIDER_SETUP.md). Missing or incomplete setup disables that processor. Stripe still rejects live keys/events; PayPal has no configurable live API origin. Keep the existing sandbox prices and free participation.

Test both processor choices, wrong buyer/CSRF, unavailable methods, fixed prices/seller, unsafe redirects, provider switching during an active attempt, create/capture retry ambiguity, pending/forged/replayed events, refunds/reversals/disputes and preserved Stripe history. Recheck external gift authorization, event windows, destination versions, switches and unconfirmed wording. Real account/device sandbox exercises are separate from fixtures. Live sales, fees/margin reconciliation and production identity/storage/recovery gates remain separate release work.

References: [Stripe Apple Pay](https://docs.stripe.com/apple-pay?platform=web), [Google Pay](https://docs.stripe.com/google-pay?platform=web), [Amazon Pay](https://docs.stripe.com/payments/amazon-pay), [PayPal REST setup](https://developer.paypal.com/api/rest/), [PayPal webhooks](https://developer.paypal.com/api/rest/webhooks/rest/).
