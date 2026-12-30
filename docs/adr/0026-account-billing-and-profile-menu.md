# ADR 0026 Account billing and profile navigation

**Date:** 14 December 2026. **Status:** Accepted for the existing DEV preview.

The owner requests a named profile menu in place of the fixed host toolbar,
plus payment methods and transaction history in Account & settings. This extends
DCB-E10 #103 under #100. No existing story explicitly specifies a saved-card
screen; this owner request supplies that scope without closing those stories.

The header retains the original logo. A keyboard-accessible avatar/name button
opens Profile, Sent Cards for verified DEV accounts, Account & settings,
Help, Feedback, Refresh and Sign out. My Card Boxes remains visible in
the main navigation beside Send a Digital Card and Invitations. See ADR 0017
for the boundary between Sent Cards and billing history.
Outside interaction, focus leaving the menu, navigation and Escape close it.
Escape restores focus. The card editor's own tools remain separate.

In DEV, My Card Boxes leads to one private workspace. All boxes and Inbox
share creation and navigation. Previous private organizer links select Inbox.
Both views use the same authorized event and card data. The public sample
and cards opened by private link remain separate.

Billing owns the new account API. Session-derived host scope, CSRF on mutations,
quotas and recent authentication protect provider management. A Stripe-hosted
portal with the payment_method_update flow collects/updates card credentials.
A fixed return origin and billing.stripe.com allowlist protect redirects. An
explicit View saved cards action returns only brand, last four and expiry after
recent authentication. No full number, security code, billing address or provider
customer identifier is returned to the browser or stored as a card record.

SQLite 013 / PostgreSQL 006 add a Billing-owned host/mode-to-provider reference,
not another registered identity. A durable operation key precedes provider
creation and survives ambiguous failures. Repeated creation uses the same Stripe
idempotency key. An unresolved reservation older than 23 hours requires operator
reconciliation before another creation request. Provider calls stay outside DB
transactions. Existing orders and keys are preserved. Mapped host Checkout
sessions offer Stripe's explicit opt-in save choice and reuse the same customer;
there is no off-session charging agreement. Existing buyers are not matched by
email/name and historical anonymous purchases are not silently linked.

History reads existing Billing orders/items under buyer_host_id with a bounded,
owned continuation cursor. Pending, failed, refunded and disputed purchases keep
their actual recorded status. Receipt links retain existing buyer authorization.
Gift app activity is excluded. Anonymous standalone receipts remain capability-
protected and are reached through their original private receipt links.

DEV remains sandbox-only. Provider-hosted management requires configured private
Stripe credentials and a Customer Portal configuration with payment method
updates enabled in that same sandbox. UI and fixture acceptance do not establish
actual provider-account acceptance. No live keys, charges or PROD deployment are
part of this decision. PostgreSQL migration is prepared/tested, not applied to
managed PROD; a later promotion must refresh the migration-bound recovery receipt.
