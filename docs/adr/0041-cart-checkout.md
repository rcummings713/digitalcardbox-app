# ADR 0041 · One checkout per cart revision

Accepted for DEV review under #194.

The server locks a cart revision, snapshots the verified buyer, exact consent wording, one draft per person and each item's final cents, then creates a provider session outside the transaction. The existing Stripe and PayPal adapters use the order total. All cart cards share a single price and Stripe quantity. Provider confirmation is required even at zero. External gift activity remains unconfirmed.

Only a waiting item may be queued. The transaction also creates one email receipt. Replays and later refunds leave sent cards alone. At release, a suppressed address or exhausted personal limit marks the item unsent for refund review. Refund requests reserve specific item IDs and reuse the same provider request key on retries. A full refund or dispute revokes the order. A PayPal capture claim excludes cancellation. Stripe cancellation requires a verified expired checkout before edits resume.

DEV Studio review and Sent Cards took SQLite 023 and 024 while the stack was open. Use 025 for delivery and 026 for carts, with PostgreSQL 015 and 016 unchanged. Apply the integrated stack to fresh previews. Earlier previews used separate stores and must not be promoted in isolation.

## Production activation, 30 December 2026

The owner authorized the production cart on 30 December 2026, superseding the initial owner purchase and refund prerequisite. Keep the live payment and refund check open as operational follow-up. No charge or refund is implied by enabling the cart.
