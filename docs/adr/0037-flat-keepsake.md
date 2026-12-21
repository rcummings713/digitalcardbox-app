# ADR 0037 — One digital keepsake price per card box

21 December 2026. Owner decision. Supersedes the entry-based pricing in ADRs 0012 and 0028 for new quotes under #102 and #103.

A host pays $14.99 once per card box for both digital keepsake layouts and, under the pay-to-keep policy, private card downloads. Card count never changes the price. Opening a box and reading the private Card Vault remain free. Greeting cards, invitations, external gifts and event deadlines are unchanged.

Billing sets the base price to 1,499 USD cents. The public pages and checkout share that value. A qualifying promotion can reduce the total under ADR 0036. Stripe checks a single environment-specific, one-time USD Price against the frozen base. PayPal uses the positive payable total. Existing quotes, retries, refunds and entitlements retain their original amounts and provider references. The snapshot still freezes membership and downloads still recheck visibility, consent and entitlement.

SQLite migration 019 rebuilds only the order item and dependent entitlement tables, preserving row IDs, keys and indexes. PostgreSQL migration 013 expands the existing product constraint. Both accept the prior prices for historical records. Neither recalculates orders.

Before rollout, bind each environment's matching Stripe Price as `STRIPE_PRICE_BOOK_1499`. Retain the original prices for existing orders. Verify an encrypted backup, rehearse the PostgreSQL upgrade, apply it and refresh the recovery receipt before the production runtime change. Confirm the new catalog in the API, hosted checkout and admin diagnostics. A rollback must retain the expanded constraint and any new orders.
