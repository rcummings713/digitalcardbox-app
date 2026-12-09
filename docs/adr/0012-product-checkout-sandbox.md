# ADR 0012: isolated DEV product checkout with Stripe sandbox

Date: 6 November 2026. Status: accepted for DEV; live release deferred.

The owner requested optional premium card and book payments with exact provider setup instructions. This advances DCB-E10-S01–S05 into an isolated test implementation; S06 margins remains future work. Existing basic participation remains free and guest-to-host external gift routes remain unverified handoffs. ADR 0003 and integrated gift processing boundaries are unchanged.

Use Stripe-hosted full-page Checkout for a $4.99 signature finish and $15/$30/$79 digital book tiers. The original implementation needed no second processor; [ADR 0016](0016-payment-methods.md) now explicitly adds direct PayPal sandbox purchases and the requested Stripe wallet options. No frontend secret is needed. Accept sandbox API keys and signed sandbox events only, use fixed server Price IDs/currency, retrieve provider session state and validate the whole order/session/attempt/line-item tuple before entitlement. Checkout return parameters are never proof. No PAN/CVV or financial account number enters the app.

The existing isolated SQLite adapter adds Billing-owned orders/items/attempts/events/refunds/entitlements and Book-owned frozen membership snapshots. Use existing Cards/Events/Application public authorization and book-selection contracts. Membership uses same-event foreign keys, original notes are not copied, current consent/moderation is rechecked at disclosure, and additive migration preserves storage identity/key. Production still follows ADR 0001/0005 rather than treating DEV SQLite as an accepted production finance stack.

Allow clearly labeled provisional book purchases before closure only when a DEV flag is set. Final book purchase follows contribution closure; no physical printing/shipping is offered. Every existing template and basic export remains free. Signature finish is a visible gold frame/seal, with no unbounded AI entitlement. Both digital album styles include full notes and retained media with bounded export size.

Signed events are deduplicated durably. Successful partial refunds retain access; full refunds and disputes revoke only the paid entitlement, preserving content and order history. Refund issuance and unresolved disputes are handled in Stripe Dashboard. Late payment events cannot regrant fully refunded/disputed orders. Operator pause affects new checkouts, not settlement or existing paid access.

Provider calls occur outside database transactions; attempt IDs become provider idempotency keys. Ambiguous create failures keep the attempt for retry and stop before 24-hour key expiry. Event receipts contain identifiers/type/digest/time rather than full webhook bodies. Private invitation tokens remain local to the browser's return context and never travel to Stripe.

No live transactions, TEST/PROD deployment, verified gift receipt, physical fulfillment or fully reconciled profit reporting is authorized by this extension. Operator totals are explicitly sandbox gross/refund values. Account-specific secrets and Price IDs must be configured by the owner using [PRODUCT_CHECKOUT.md](../specs/PRODUCT_CHECKOUT.md); missing setup fails closed.


11 November: the owner authorizes stable DEV deployment. Use the main `digitalcardbox-app-dev` Worker URL for sandbox webhooks/returns and install secrets on that main Worker. `dev` drives verified releases to it. Original preview records and secrets stay isolated and intact; no order migration is claimed. ADR 0006 records this deployment extension. Sandbox-only verification/refund/access rules remain unchanged.


Owner configuration verification: operator-only read-only Stripe price and webhook-endpoint inspection now distinguishes configuration, received signed events and completed purchases. Presence flags alone never claim a successful Stripe transaction. DEV stores owner-managed Price IDs as secret bindings to preserve them during releases without widening the CI token’s dashboard-metadata permissions; API/signing keys remain server-side. No financial state transition or schema change is introduced by inspection.

Runtime compatibility verification (11 November): use `redirect: manual` and reject all 3xx responses so credentials cannot leave Stripe; Worker Request does not implement `error`. Endive uses `allowed_payment_method_types` for the existing card-only filter. A native workerd regression constructs real Requests, and the Stripe fixture rejects the removed request field. Only the protected operator inspection exposes short redacted provider hints; public errors remain generic. No payment is submitted by setup inspection.

The owner sandbox has Managed Payments enabled by default. Explicitly disable it per sandbox Checkout session so this accepted fixed-USD-total implementation does not inherit tax/currency/merchant-of-record behavior beyond its scope. The account default is untouched; adopting Managed Payments for live use needs a separate decision. Retain old attempt identities across request changes; never bypass idempotency protection to make a test pass.


3 December 2026 owner extension: [ADR 0016](0016-payment-methods.md) supersedes this ADR's Stripe-only processor choice for isolated DEV. Cards and compatible Apple Pay/Google Pay use Stripe-hosted Checkout; Amazon Pay requires explicit account activation and an application flag. Direct PayPal sandbox Orders/capture and verified adjustments reuse Billing records under additive migration 009. Gift handoffs, product prices, free participation and live-release gates remain unchanged. Exact account setup: [PAYMENT_PROVIDER_SETUP.md](../specs/PAYMENT_PROVIDER_SETUP.md).
