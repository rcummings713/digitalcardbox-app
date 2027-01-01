# ADR 0046 · Buy a quantity before personalization

Owner direction, December 30, 2026. UAT implementation.

For new card gallery selections with bulk cart enabled, take payment for 1–100 cards before collecting recipients. Keep the existing reviewed checkout for carts with recipients or invitations. This extends ADR 0041 and changes the order of operations described in #194 and #197 for the new path only.

A purchase has a buyer, quantity, frozen price, promotion reservation and accepted terms. The purchase-only consent record carries no delivery permissions. An empty send_authorized_at means no authorization. Provider confirmation reopens the cart under its existing session and increments the revision. No recipient drafts or delivery jobs exist yet.

An explicit Send requires the current owning session, paid entitlement, original buyer, current cart revision, exact allocation and current permissions. Recheck recipients, suppression, artwork, gift review and delivery limits. A conditional update records authorization once. Insert the paid items and queue deliveries and one receipt in the same transaction. A replay cannot queue more jobs. External gifts remain separate and unverified.

The buyer sends the entire batch together. Store a keyed email digest alongside the encrypted buyer. A fresh verification of that address permits discovery and recovery of an unfinished paid order. Transfer only its cart and order, increment the revision, and preserve unrelated carts. Exclude unfinished paid purchases from draft expiration.

An operator with recent authentication can refund the full unused payment before send authorization. Reserve a provider request key on the order before contacting Stripe or PayPal. Block delivery and recovery while the refund is unresolved. Reuse the same key on retry, clear it on confirmed failure or cancellation, and close the cart on a full refund. SQLite migration 031 and PostgreSQL migration 022 add the digest, refund key and provider reference.
