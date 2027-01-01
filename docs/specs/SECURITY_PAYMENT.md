# Authentication and external gift rules

12 December 2026 account-verification correction: Google and Apple customers confirm sensitive actions through their sign-in provider, without creating an app password. The same-account, session/CSRF-bound provider flow preserves the pending form and fifteen-minute security window. Ordinary login callbacks and token refresh do not extend it. See [ADR 0025](../adr/0025-provider-account-verification.md).


## Owner free-tier verification stage — 9 December 2026

The owner explicitly chose Supabase Free while verifying PROD, deferring paid
upgrades until the app works and real users arrive. [ADR 0023](../adr/0023-free-tier-production-recovery.md)
supersedes the paid managed-backup prerequisite for this stage. A separate
`free_pilot` mode requires an authenticated recent application-database restore
receipt bound to the PROD project, field key and migration manifest; it never
fills full `recovery_verified_at`. The actual 41-table PROD export/isolated local
PostgreSQL 17.12 restore passed. Default managed recovery requirements remain
unchanged. Auth/media/deletion-aware full recovery and scheduled independent
exports remain unverified. Preserve keys, data, authorization, fixed live
prices, signed callbacks, explicit Send and the owner's deployment approval.
Real inbox/purchase/refund/device acceptance remains separate. No paid upgrade,
Twilio activation or real charge occurred. See [free recovery commands](BACKUP_RECOVERY.md#free-tier-application-recovery).


5 December 2026 production persistence update: private PostgreSQL module schemas, a non-DDL restricted runtime role, stable external field keys, uncacheable private reads and encrypted R2 artwork replace the planned SQLite production adapter. Browser roles have no schema access; existing server tenant/link checks remain mandatory. Full actor RLS, immutable destination history, operator MFA and erasure/recovery acceptance remain open. See [ADR 0019](../adr/0019-production-postgresql.md) and [recovery](BACKUP_RECOVERY.md). Gift transfers remain with external providers.

4 December guarded release: [ADR 0018](../adr/0018-environment-promotion-and-recovery.md) adds isolated TEST/PROD storage, externally held production field/backup keys, encrypted R2 backups and a native-runtime restore rehearsal. PROD disables review sessions/seeded operator APIs. Explicit live Stripe mode is accepted only in PROD and validates live price/session/event/refund mode in addition to existing signature/scope/amount checks. Real identity/provider acceptance, MFA/step-up, durable destination alerts, erasure/tombstone recovery and public-launch gates remain open. [Production setup](PRODUCTION_SETUP.md) distinguishes deployment from public intake.

15 November remediation: [ADR 0015](../adr/0015-security-remediation.md) implements fifteen-minute server-enforced authentication freshness for publishing, all destination saves/disables and private export retrieval in the existing review adapters. Password confirmation is same-subject and session/CSRF-bound; refresh/SSO never renews freshness. Inactive invitation responses minimize personal data, private drafts clear on sign-out/account changes, and complete audited export pages reject stale/tampered continuation. Static/Worker security headers and CI dependency/secret checks apply. These fixes do not satisfy production PostgreSQL, external-key, operator-MFA, durable-alert or recovery gates; see the [remediation record](../security/SECURITY_REMEDIATION_2026-11-15.md).

The October MVP handles **gift directions**, not gift money. Cash App, Venmo, Zelle or PayPal handle transfers outside TheDigitalCardBox. A host supplied handle, email or phone can still be personal information and must be protected. Neither a disclaimer nor a private repository makes a wrong destination harmless.

## Authentication and authorization

- Use a managed identity provider with verified host email; prefer passkeys or MFA where available. Do not create a password database.
- Store host session secrets server-side or in secure, HttpOnly, SameSite cookies. Use strict Origin or CSRF checks on cookie-authenticated mutations.
- Derive the actor, role and owned event from the verified session and database; never accept browser-supplied owner IDs or roles as authority.
- Require recent authentication for publishing, editing or disabling a gift destination and for a private export. Alert the host on destination changes. Operators have separate accounts and MFA.
- Guests may access only the event-scoped, time-bounded actions visible for that event. Links do not grant host access. Check authorization again for files, exports, jobs and writes.

## Destination setup

- Allowlist the supported service names (Cash App, Venmo, Zelle and the 5 November PayPal DEV extension) and validate a structured identifier for each. Do not accept arbitrary outbound URLs.
- Require double-entry, an exact recipient display, host review in the actual payment service and explicit confirmation. Version each active route and retain an audit trail.
- Any edit pauses only that service; an old destination version cannot be used for a new handoff. A disabled service disappears immediately.
- A guest chooses one route and sees the full host-supplied identifier and service. The acknowledgment resets on a route switch or version change. The guest must confirm the recipient again **inside the external service** before sending.
- TheDigitalCardBox cannot independently verify ownership of a host supplied external account or the success, reversal or recovery of an external transfer. Host confirmation is labeled as such; never display “paid” based on a redirect or a guest click.
- Have counsel review terms and adjacent on-screen copy before opening a public pilot. Language may describe responsibility but must not promise immunity for a bug in this app.

## Data and operations

Unsent guest composition can be reopened from another tab on the same browser for up to seven days. The event-scoped backup stores the name, note, consent and the basic card layout. It excludes photos, gift details, payment state, receipts and guest session identifiers. Sign-out, submission and a closed card window clear the applicable backup.

[DATA_MODEL.md](DATA_MODEL.md) defines storage/access/deletion. Keep one provider-linked customer identity and event-scoped guests; no guest email or financial credentials required to identify a contribution. Expiring token hashes are separate from accepted content. Server scope and composite FKs prevent cross-event guest/media/route references.

Application-encrypt destinations and recoverable share secrets with external keys. Separate migration/runtime roles and test policies with actual runtime credentials and transaction-scoped actor context. Atomically revalidate event, guest/link revocation, route/version, acknowledgment and switches at handoff; cached reads are insufficient. Handoff issuance is unconfirmed activity, never a settled transaction. Audit/outbox/idempotency contain minimal IDs/revisions, no raw secrets or private text. Retention, object deletion and restoration of deletion tombstones are MVP recovery requirements.

Keep AI keys and any vendor secret on the server, never in `VITE_*` or client bundles. Do not collect card numbers, bank details, wallet credentials, payment passwords or screenshots as proof. Encrypt stored destination identifiers, restrict reads, redact logs, use least privilege, rate limits, media caps, malware scanning or safe media handling, backups and a restore drill. Record minimal audit events for destination edits and exports. Test cross-event reads, expired sessions, deadline boundaries, stale route versions, service switching and failure states before live users.

Integrated guest-gift checkout is a separate phase requiring written provider approval of custody, underwriting, payout, fees, disputes and liability. Only then use provider-hosted data collection, signed webhooks, idempotent ledger transitions and reconciliation. A browser return still does not verify payment.

## Deployment credentials

DEV, TEST and PROD use distinct Cloudflare account-owned API tokens restricted to their existing individual Worker with the Editor role, held as GitHub environment secrets. Keep the account ID as a non-secret environment variable. The current static UI needs no whole-account, domain-route, Pages, KV, R2, Containers or Workers CI policy. Do not use a broad template token as if it were project-isolated. Never expose deployment credentials in browser bundles, source files, command arguments or logs. Existing Cloudflare Git-connected builds must be disconnected before the GitHub production approval is treated as the sole automatic production path. New Workers, custom domains and future storage bindings require separately reviewed scopes under ADR 0006.


5 November DEV: PayPal accepts a structured PayPal.Me handle and only a fixed HTTPS profile route; it uses all existing ownership/version/window/CSRF and acknowledgment checks. Current and snapshotted routing identifiers are application-encrypted using the existing key, with an idempotent upgrade of legacy plaintext. This is not full-database encryption or a production KMS/identity rollout. See STATIONERY_EDITOR.md and ADR 0011 for scope and rollback compatibility.


## DEV product purchases, separate from guest gifts

ADR 0012 permits sandbox hosted product checkout; [ADR 0016](../adr/0016-payment-methods.md) explicitly extends it with direct PayPal sandbox purchases and requested Stripe wallet methods. The browser never receives private keys or supplies an authoritative price, buyer, paid status or redirect. Raw-body timestamped HMAC verification, fresh Stripe session/price retrieval, exact order/attempt/amount/currency/item matching and durable event deduplication precede access grants. Buyer authorization is scoped to the host or original same-event guest. Full successful refunds and disputes revoke only the paid upgrade; partial refunds retain it. New-checkout pause does not suppress settlement. Strict return-origin/provider allowlists, CSRF and quotas apply. Stripe metadata and return URLs contain opaque order/attempt IDs, never private text, payment handles or invitation tokens. No verified gift receipt or live payment claim follows from a product purchase. See PRODUCT_CHECKOUT.md for private setup and limitations.


11 November owner-directed DEV extension: see ADR 0013 and ACCOUNT_AND_AI_SETUP.md. Supabase owns passwords and verified provider identities; additive migration 007 stores only issuer/subject links, encrypted session tokens and expiring S256 PKCE flows. Cards-owned premium drafts stay outside host/book views until an authorized Send after verified sandbox payment. Existing accepted records/keys remain intact; production PostgreSQL/identity/recovery gates remain open.


## 3 December 2026 standalone cards and text delivery

Owner-directed DCB-E21 #108–114 adds account-free, eventless cards, separate
recipient/receipt capabilities, verified sender mobile and encrypted customer
contact snapshots. A dedicated delivery aggregate preserves one authoritative
note plus native design. An additive local/DEV migration extends the existing
database/key; it does not create a hidden card box, host/customer account or
parallel registered identity. Guest premium purchases reuse Billing's verified
Stripe sandbox state machine, fixed $4.99 Price ID, signed-event deduplication
and original-method refunds; gift money remains external and unconfirmed.
SMS uses a scoped DEV outbox or configured/approved Twilio service, durable
per-message work, signed carrier callbacks, opt-out and quotas. Recipient reads
exclude sender contact/payment/support data. Account creation is offered after
completion. See [ADR 0017](../adr/0017-standalone-cards-sms.md) and
[setup/operations](DIRECT_CARD_SMS_SETUP.md). Provider setup and production
acceptance remain separate; the owner reviews and closes stories manually.

## Requested wallet methods — 3 December 2026

Credit cards and compatible Apple Pay/Google Pay use the existing Stripe-hosted card route; Amazon Pay requires an explicit server flag after provider activation. PayPal product purchases use a fixed sandbox API origin and approval URL, server-only OAuth credentials and a configured seller merchant ID. Revalidate the same buyer, event/target, CSRF, switches and fixed price before explicit capture. No capture occurs on GET or from a return parameter. Verify PayPal signatures through its sandbox verification endpoint and registered webhook ID; retrieve authoritative order/refund/dispute state before entitlement changes. Match the full order/attempt/seller/amount/currency tuple. Ambiguous retries preserve idempotency identity, and an active attempt cannot silently switch processors. Never request a live PayPal API origin or forward credentials to redirects. Event receipts retain minimal references/digests and are deduplicated per provider. Full refunds/reversals/disputes revoke the paid upgrade without changing free content or external gift status. See [ADR 0016](../adr/0016-payment-methods.md) and [provider setup](PAYMENT_PROVIDER_SETUP.md).


## 7 December 2026 production payment preparation

ADR 0020 prepares PROD-only live adapters with HTTPS and fixed per-mode provider origins, exact seller/order/attempt/amount/currency checks, durable retry identities, explicit authorized PayPal capture and verified refund/dispute handling. DCB_LIVE_PAYMENTS_ENABLED independently defaults closed; callbacks continue to reconcile during purchase pauses. PostgreSQL atomic keyed-hash quotas persist across requests and clients close on all request paths. Remaining ADR 0019 identity/MFA, destination history/outbox, deletion/recovery and operational gates remain open; credentials alone cannot activate a safe launch. See [ADR 0020](../adr/0020-payment-production-readiness.md) and [Supabase setup](SUPABASE_UAT_PROD_SETUP.md).


## 7 December 2026 customer production origin

The owner selected `https://thedigitalcardbox.com` for customer PROD. Supabase Site URL/app redirects, checkout returns and SMS URLs use that origin; the actual PROD Supabase Project URL remains its own `https://<prod-ref>.supabase.co`. DNS/custom-domain/HTTPS and coordinated identity/provider acceptance remain required before activation. DEV/UAT isolation, stored records/keys and closed launch switches remain intact. See [domain setup](PRODUCTION_DOMAIN_SETUP.md) and ADR 0006.


## 8 December 2026 requested methods across all environments

[ADR 0021](../adr/0021-payment-environments-and-standalone.md) completes standalone PayPal purchases/refunds and PayPal.Me gifts alongside the existing event methods, and propagates opt-in Amazon Pay to standalone Stripe checkout. Separate buyer/order/refund records, fixed amounts, verified notifications, explicit authorized capture/Send, private contact snapshots and terminal refund/dispute behavior remain. SQLite 011 and PostgreSQL 005 preserve retained Stripe history/ciphertext/keys. DEV/UAT remain sandbox-only; PROD retains explicit live/intake/recovery gates. Actual provider account configuration, device acceptance and deployment are not established by local fixtures.


## 9 December 2026 Stripe live-launch scope

The owner deferred PayPal product checkout and requested real customer purchases through Stripe credit cards, eligible Apple Pay/Google Pay and Amazon Pay on PROD. DEV/UAT retain their sandbox accounts; PayPal app registration/credentials are not a launch prerequisite. Existing live-mode, fixed-price, signed settlement/refund, explicit Send, private data/key, runtime/domain/identity and recovery requirements remain. Verify each wallet's live eligibility and device behavior; a configured method label is not a completed purchase. Do not represent a sandbox checkout, separate payment link or disabled customer API as working website sales. The owner will enter actual payment credentials only on the payment provider's hosted page.


9 December live preparation update: actual live Stripe access/charges/payouts and all four account-owned methods are verified; the owner approved one-time tax-exclusive live prices, which are created and installed alongside the private PROD Supabase connection. Source prepares Stripe live mode/Amazon only, retaining closed purchase/intake gates and sandbox isolation. Build and nine production-mode/deployment/configuration checks pass. Private live API key/database setup, R2/Hyperdrive/runtime/domain, identity/SMS/recovery and actual real payment/refund/device acceptance remain. PayPal is deferred. See STRIPE_ENVIRONMENT_STATUS.md for exact evidence; configuration is not a completed live purchase.


## 14 December 2026 account payment management

[ADR 0026](../adr/0026-account-billing-and-profile-menu.md) adds session-owned,
CSRF-protected, rate-limited Stripe portal access with recent authentication.
The server fixes the return URL and allowlists the provider address. Explicit
saved-card reads require fresh authentication and expose only brand/last4/expiry.
Persist only host/mode/provider references and durable setup retry identity.
Do not match accounts by email or import anonymous receipts implicitly. No raw
card credentials, off-session charges or externally verified gift transactions
are introduced. Preserve unresolved setup reservations beyond the retry window
for operator reconciliation rather than resetting their idempotency identity.

## Website audit preview checkout

[ADR 0028](../adr/0028-dev-website-audit-and-keepsake-pricing.md) requires a
verified active keepsake entitlement for every page of private export under
`DCB_PAY_TO_KEEP`, in addition to host ownership, recent authentication, feature
switches and the event cutoff. Host-only cards remain excluded from the book.
Guest checkout and external gift handoff are independent.

Guest relationship is optional and may be retained in the same browser’s event draft. Opening, favouriting and thanking are private host actions subject to the existing host ownership and CSRF checks. A paid offline archive must recheck the current purchase entitlement and the existing export eligibility rules, including host hiding and guest consent when applicable. It contains card content and permitted artwork only and must omit contact, gift and payment details.

The December 15 website-audit DEV policy makes new cards eligible for the private keepsake after delivery. Authorization stays scoped to the host, prior exclusions persist, and the host's hide control excludes a card from the same protected book and slideshow. The updated guest notice describes what the hosts may do with the card they receive. Sharing to a public URL is outside this release.

Round 12 DEV composition endpoints require a verified account and a CSRF token
for writes. The service encrypts draft designs and scopes reads and changes to
the verified owner. Anonymous browser drafts carry the design only. Signed-in
designs stay out of the anonymous browser cache. See [ADR 0030](../adr/0030-private-composition-drafts.md).

## Designer Studio access · 27 December 2026

Require verified managed subjects and authenticator verification for Designer Studio. Only the owner may grant access, assign, recover, return listings or publish. Enforce active grants, selected collections and assignee on the server. Bulk assignment exposes the project’s source and rights notes to the assigned artist. Confirm a fresh preview before writing, skip other artists’ work, archived and in-review projects, and audit each assignment. In DEV only, a managed developer grant also permits creating and copying templates in all collections with MFA. Existing assignments from the owner require a separate artist grant. Production developer permissions remain unchanged.

Hide and Delete require independent, explicit permissions for assigned work. Both default off. Reject forged capabilities, expired grants, stale revisions and pending reviews. Project history requires current MFA and visibility. Only the owner sees contributor emails and trashed projects. Exclude hidden listings from new design selection and creation, while preserving previously saved records and historical editions.

Host cover photos use the private upload controls in [ADR 0029](../adr/0029-blank-design-controls-and-private-uploads.md).
Check session ownership and purpose when claiming a photo and current event
visibility on each guest read. Serve private bytes with `no-store`. A cover
change must revoke the previous photo without affecting invitation artwork.

## Template import controls · 28 December 2026

Apply Studio account, MFA, CSRF and collection gates to imports. Restrict recognition and its model to local assets. Only dedicated encoding and recognition workers may compile WebAssembly. Validate every poster, photo and frame sheet with the still-image policy. Treat file fingerprints and source notes as private. Check ownership before linking assets, and customer photo references against the matching public edition on every save. A hidden layer never releases an otherwise private asset. Public photos remain public after an individual removes one from their copy.

## Daily session limits for test environments

Per IP address, DEV and UAT allow 50 new review hosts and 300 new personal-card sessions per UTC day, plus 200 new Studio sessions per Eastern day. The defaults remain 5, 30 and 20 respectively. Production disables review hosts. Requests that reuse an existing session do not consume another slot. Upload, verification, message, AI, storage and short-term request limits remain unchanged.

## DEV collection controls

On shared DEV, the owner and one temporary Studio administrator may stage and publish their own reviewed collections with MFA and CSRF protection. Bind the test role to the managed issuer and the unique linked account ID in deployment configuration. Check the fixed 30-day window, stable origin and verified session on every request and recheck privileges inside each transaction. Exclude previews, UAT and production. Never authorize by email or browser metadata.

The test role permits publication and reversible hiding of the tester’s own projects. Only the confirmed gallery operation can hide built-in originals. Preserve the owner’s exclusive control of roles, assignments and Trash. Do not release another contributor’s private media. Apply existing WebP upload limits and blueprint checks. Publish only reviewed imports bound to the current preview. Preserve individual project history and block the operation in TEST and production.

An intact rendition is public artwork. Require explicit review of every word, photo and frame before including it. Keep raw movie files and audio out of the gallery. Recheck access to every referenced image, including optional posters and sheets. DEV corrections bind the preview to the operator, prior editions, revisions and corrected drafts. Restrict them to the operator’s own published imports with unchanged source, collection, credit and rights. Groups of up to ten images share the existing single request byte limit and upload throttle.

## DEV sent history

Bind new sends to the current registered session with host and sender CSRF
checks. Recover earlier sends only with the verified account email and the
original unrestricted session or a matching private sender receipt. The latter
authorizes one card. Accept receipt secrets only in the POST body. Do not
expose contacts, receipt tokens, recipient links, gifts or purchases in history.
Scope each sent-card read to its owner and current sent status. See ADR 0017.

## Personal Card email and promotion access — 29 December 2026

Verify the exact sender address for email delivery. Keep sender receipts,
verification codes and recipient links separate. Hosted DEV limits sender
verification and email recipients to `.test` and scopes the outbox to the
sender. An opt-out suppresses future recipient messages on that channel.
Production email requires explicit configuration and a matching HTTPS origin.

The owner manages codes after multi-factor authentication. Billing checks the
eligible account at quote and checkout. Internal discounts require verified
TOTP and a current owner or developer grant. Studio access alone grants no
promotion or checkout administration rights. See [ADR 0036](../adr/0036-promotions-and-managed-access.md).

## Recipient imports and delivery · TASK-03a

Keep imported phone numbers out of the API. A provider 429 may be retried after its deadline. Treat a network error or 5xx as uncertain. No automatic retry follows an uncertain result.

## Email safety · TASK-03b

Verify the raw body of POST /api/email/status using RESEND_WEBHOOK_SECRET. Store the event reference once and match only a known provider message. Hard bounces and complaints suppress the address for cards and invitations. The one-click link has a keyed signature. GET only displays the choice. POST applies it. Only the MFA-verified owner can clear a delivery pause. Clearing a pause never removes a recipient opt-out.

Before live bulk delivery set a separate verified sending domain, DCB_BUSINESS_ADDRESS, DCB_OWNER_ALERT_EMAIL and an HTTPS origin. Verify authentication headers, Postmaster and Resend coverage separately. Never use a production recipient for automated checks. DEV uses synthetic fixtures and an outbox.

## Invitation review · TASK-03d

An authenticated host with current CSRF and recent authentication can check and send only a selected, published, in-window event. Both routes accept at most 256 KiB. Confirm the guest relationship and Terms, plus explicit permission when texting. Store the versioned permission text on the batch at its creation time. Apply the event time zone when a guest zone is unknown.

## Private cart · TASK-04

Cart reads use the direct session. Mutations require the existing request header, origin and CSRF checks. The server derives prices, validates US delivery and protects contact data with encryption and keyed hashes. A changed gift or recipient invalidates the gift review.

## Cart checkout · TASK-05

See ADR 0041. Require exact provider amount, quantity and price. Keep authorization and consent separate from settlement. Verify PayPal capture explicitly and expire Stripe checkout before allowing changes. Refund the selected items at their original paid amount.

## Bulk discounts · TASK-12

Only the owner with an active authenticator can enable or disable quantity pricing. Verify role and factor before the write and recheck the role in the transaction. Create a new schedule for every edit. Round to cents per card before multiplication. Reserve a code only when it beats the quantity price. A minimum total of 50 cents applies to a paid checkout.

## Card screens · TASK-06

The recipient editor replaces a reviewed list atomically with a PATCH to the line recipients route. Reject stale revisions before removing any previous recipients. Lock edits after checkout starts. Keep access to payment status and cancellation for outstanding orders when new cart creation is paused.

## Private orders · TASK-07

The private order link grants a 30-minute HttpOnly, SameSite=Strict session, scoped to one order and independent of the sender cart. Corrections require CSRF protection, current entitlement and a confirmed failure. Replace the card secret before queueing a corrected delivery. Never resend an uncertain message. Operator lookup and selected refunds require recent authentication.

## One-time Google Contacts import · TASK-10

A dedicated Google project, session-bound state and PKCE protect the one-time import. Production is disabled. See ADR 0043.

## Invitations in the cart · TASK-11

Both host and sender CSRF proofs are required to add or authorize a cart batch. Payment callbacks can release only the previously approved snapshot. Free guest counts never determine a payment or price break.

## Private guest details · TASK-13

The guest link exposes only the event title, host display name and optional permission prompt. It expires when the event closes, can be revoked or rotated, and cannot read answers. Guest texts require recorded event-specific permission and are limited to three per event and number. Recheck saved guest consent before provider dispatch. Suppressions, quiet hours, event state and the approved sender configuration still apply.

## Temporary administration on stable DEV, 30 December 2026

This owner-approved exception to the Studio restriction in #72 requires both the original verified issuer and account grant and a separate private DCB_DEV_ADMIN_GRANT on the stable DEV Worker. The second value contains the original expiry in whole Unix seconds, a colon and the exact server-issued account ID from Profile. Never commit either value. A mismatch, renewed expiry, missing setting or different origin prevents elevation. The original millisecond expiry remains authoritative. Remove the second setting to return to Studio access immediately.

Recheck current identity, MFA, grant and expiry for protected actions. Record the actual administrator as the actor. Temporary administrators cannot grant access to themselves, alter the owner identity or issue developer or artist access beyond their term. The owner keeps independent access. Preview, TEST and PROD ignore this grant.

## Personal and group invitations, 30 December 2026

A personal invitation or save-the-date to one distinct email address can go out without a postal line. It still needs a working sender, a signed delivery webhook, a private alert inbox and an HTTPS origin. Include TheDigitalCardBox, the host and the unsubscribe link. Never print the alert inbox in the footer.

For live group email, require a configured business address before accepting the send. Apply the same distinction to saved batches, counting all email destinations including those already delivered. Keep any waiting group messages queued while the address is missing. Leave SMS, personal cards, test outboxes, consent, suppressions and limits unchanged.

## Production activation, 30 December 2026

The owner confirmed Twilio coverage for event invitations and save-the-dates and requested group card delivery. Each recipient gets a private message. Imported phone numbers remain excluded. Keep separate text consent, US number validation, STOP suppression, signed callbacks, quiet hours for events and segment limits. The confirmation does not cover reminders or marketing.

Only a verified account may open its sent cards. Linking prior sends requires matching sender proof under ADR 0017. Never link by email alone. PostgreSQL migration 021 adds no historical ownership assignments.

## Quantity-first card purchase · December 30, 2026

See [ADR 0046](../adr/0046-quantity-first.md). New card gallery orders can reserve a quantity before personalization. Verify that payment alone sends nothing and that only the current buyer session can authorize the complete allocation once. After verifying the checkout email, a buyer can move an unfinished order to a new session. An operator can refund the full unused purchase before delivery authorization. Existing mixed carts retain their reviewed checkout.

### Company checkout and privacy · ADR 0047

Compute price at checkout on the server. Apply the existing promotion comparison, payment confirmation and explicit delivery authorization checks. Keep the Team rate and inquiry inbox behind verified administrator access and MFA. Restrict the logo to a bounded inline PNG. Keep contact lists, quotes, and cost centers out of recipient views. Require the card action token for voluntary acknowledgment. Omit scheduled links from order details and deny recipient access before release. Escape report fields for spreadsheets. Company names and logos are supplied by the buyer and imply no domain verification.

Only the owning buyer session may edit the name on an unsent, paid company order. Reject stale updates and pending refunds. Preserve the original buyer and invalidate prior reviews on every change.

The company signup link carries a random secret in the URL fragment. Store only its digest. Require session verification of the joining address and explicit consent. Lock the paid cart before inserting a unique recipient, update its revision, and withhold all buyer and directory details. Reject rotated links, closed or full lists, and refunded orders. A verified buyer can replace or close the link. Sending remains a separate buyer action. Enforce sender and provider limits at dispatch.

The UAT fixture action requires the TEST environment, sandbox payments, pay-to-keep, host ownership, recent authentication, CSRF protection, matching revision and exact title confirmation. Only an open, published “UAT ” box with an exportable card qualifies. It updates the event date and revision and records an audit entry. The ordinary date lock, other events, payment confirmation, export authorization and production remain unchanged.
