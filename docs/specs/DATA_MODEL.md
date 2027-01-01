# Database design and module ownership

5 December 2026: the owner selected PostgreSQL for PROD. [ADR 0019](../adr/0019-production-postgresql.md) supersedes the 4 December production storage choice. The prepared compatibility schema/runtime is documented in [POSTGRES_RUNTIME](POSTGRES_RUNTIME.md); committed SQL is authoritative for its 38 app tables plus migration/deployment metadata across eight namespaces. Provisioning/cutover and the full original dictionary/RLS/outbox acceptance remain pending. DEV/TEST and legacy PROD data/keys are preserved. [Setup](POSTGRES_PRODUCTION_SETUP.md).

4 December storage update: [ADR 0018](../adr/0018-environment-promotion-and-recovery.md) retains the implemented relational SQLite Durable Object adapter for this bounded release. DEV keeps its exact namespace/object/key; TEST and PROD have independent namespaces. PROD uses an externally escrowed field key, encrypted private R2 snapshots and an isolated restore verifier; intake is guarded by setup/recovery checks. The PostgreSQL dictionary below remains a future design contract, not an installed schema or completed #63–65 acceptance. [Production setup](PRODUCTION_SETUP.md); [recovery/limits](BACKUP_RECOVERY.md).

15 November DEV hardening: migration 008 adds nullable `host_sessions.authenticated_at`; prior sessions keep ordinary access but require confirmation through their sign-in method for sensitive retrieval/mutation (ADR 0025). Tokens, accepted content, billing records and encryption keys are preserved. The adapter repairs existing gift-first event locks idempotently, prunes only unreferenced expired studio sessions, exposes bounded workspace pages, and uses authenticated five-minute export continuation. This is not installation of the PostgreSQL schema or the production export/retention contracts below. [ADR 0015](../adr/0015-security-remediation.md) records the exact compatibility boundary.

**Version:** 13 October 2026. **Decision:** [ADR 0005](../adr/0005-database-design.md).

Use one managed PostgreSQL database per environment and private object storage for photos and exports. Evaluate Supabase first because it already appears in the financial reference; the provider, PostgreSQL version, identity integration and connection adapter must pass the deployment spike in [ADR 0001](../adr/0001-production-stack.md). This is a production design contract, not an installed database. Implementation belongs to DCB-E18 and the existing domain stories; the current UI and backend have evolved beyond the original planning baseline.

## Scope and conventions

A **customer** is a registered host or separately authorized operator. Do not create parallel users/hosts/customers copies. An **event guest** is an anonymous identity scoped to one event, independent of their expiring session; no account or email is required. Names are not identity keys. Becoming a customer does not automatically link private contributions across events.

October **gift records** represent intended gifts, exact reviewed destination versions, handoff issuance and optional host receipt confirmation. TheDigitalCardBox cannot observe the external transfer. Later **product purchase transactions** and **integrated gift transactions** have separate tables and approval gates; no generic transactions table mixes clicks, orders, transfers and payouts. Gift principal is never product revenue.

Entity IDs are opaque server-generated UUIDs. Mutable entities have `created_at`, `updated_at` and an incrementing `row_version`; immutable history has `created_at` and ordered sequence where needed. Instants use `timestamptz`; event calendar dates use `date` plus an IANA timezone. Money uses nonnegative `bigint` minor units and uppercase ISO currency, never floating point. Optional external intended amounts are positive when supplied and are not receipt amounts. Columns below are required unless marked `?`; PK/FK/UQ mean primary key/foreign key/unique constraint. Apply bounded text, JSON shape and enum checks. JSONB stores bounded style options or allowlisted metadata, not whole domain objects.

Module schemas are `identity`, `events`, `cards`, `ai`, `gifts`, `book`, plus infrastructure `platform`. Migrations may enforce reviewed FKs to another module's stable public ID. Runtime modules still use public application interfaces and their own repositories; FKs do not authorize private-table reads or ORM traversal. A composition-layer unit of work lets public module adapters share a transaction. See [ADR 0002](../adr/0002-modular-backend.md).

## October table dictionary

These 23 tables include four infrastructure tables. Migration-runner bookkeeping is tool-owned, not another application schema catalog.

### Identity: customers and event-scoped guests

| Table | Columns beyond shared fields | Keys and purpose |
| --- | --- | --- |
| `identity.customers` | `id`, `auth_issuer`, `auth_subject`, `email`, `email_verified_at?`, `display_name`, `account_role`, `disabled_at?` | PK id; UQ (auth_issuer, auth_subject). Role host or separately provisioned operator; provider-synchronized email is for notifications, not an ownership key. No passwords/MFA secrets. |
| `identity.event_guests` | `id`, `event_id`, `display_name?`, `erased_at?` | PK id; FK event; UQ (event_id, id). The only guest profile; no global guest list or matching by email/name. Separate browsers may be separate anonymous guests; this is not a verified person count. |
| `identity.guest_sessions` | `id`, `event_id`, `guest_id`, `share_link_id`, `token_hash`, `expires_at`, `revoked_at?` | PK id; UQ token_hash; same-event composite FKs to guest and share link. Store only token hash; bearer secret stays in a secure cookie. Index expiry. Durable content references guest, so deleting sessions cannot erase accepted data. |

Managed identity owns host sessions and fresh-authentication evidence. Do not duplicate its password/session tables. If the selected adapter needs a backend session store, record that in ADR 0001 before adding it. Event ownership is events.owner_customer_id; co-host membership is outside current scope. Operators never gain blanket private-content access from their role.

### Events: ownership, dates and share links

| Table | Columns beyond shared fields | Keys and purpose |
| --- | --- | --- |
| `events.events` | `id`, `owner_customer_id`, `title`, `recipient_display_name`, `occasion_type`, `lifecycle_kind`, `event_date?`, `timezone`, `opens_at`, `contributions_close_at`, `gifts_close_at`, `published_at?`, `revoked_at?`, `window_locked_at?`, `policy_version` | PK id; FK customer; index (owner_customer_id, created_at, id). Kind wedding/dated_other/undated; occasion labels do not grant wedding extensions. Check ordered windows and date/kind consistency. Events alone derives deadlines. |
| `events.share_links` | `id`, `event_id`, `generation`, `token_hash`, `token_ciphertext`, `encryption_key_version`, `revoked_at?` | PK id; UQ token_hash, (event_id, generation), (event_id, id); partial UQ one unrevoked link per event. Encrypt recoverable secret for repeated host copy/QR; resolve URLs by hash. Rotation revokes old links and their guest sessions. |

At each server write, after taking the event lock, use a fresh authoritative clock and `opens_at <= now < applicable_close_at`, subject to publication/revocation. Derive calendar boundaries in the event timezone, including DST/month-end tests; lifecycle stories must specify their exact conversion. Do not store a scheduled/active/closed flag that goes stale with time. Dated events open no earlier than six calendar months before the date; contributions close at day 90, and only weddings keep gifts through month 12. Undated pages close within 90 days of publication.

The first accepted contribution or created gift intent locks date/closing-window edits in the same transaction. Revocation can close earlier. Expired/revoked URLs can render a safe closed page without granting writes or host access. Ordinary closure never deletes private host records.

### Cards: unified content with explicit consent and moderation

| Table | Columns beyond shared fields | Keys and purpose |
| --- | --- | --- |
| `cards.submissions` | `id`, `event_id`, `guest_id`, `kind`, `text`, `template_key?`, `template_version?`, `style_json?`, `submitted_at?`, `content_state`, `removed_at?` | PK id; same-event guest FK; UQ (event_id, id). Kind note/card; state draft/submitted/hidden/removed. Template/version required for styled card. One submission is one book entry; no required gift reference. Index (event_id, submitted_at, id). |
| `cards.media_assets` | `id`, `event_id`, `guest_id`, `submission_id?`, `object_key`, `mime_type`, `byte_size`, `width`, `height`, `scan_state`, `deleted_at?` | PK id; UQ object_key; same-event guest/submission FKs. Partial UQ submission_id when attached and not deleted enforces one photo. Positive bounded size/dimensions, allowlisted type, clean guest-owned attachment only. Private keys, not file bytes or signed URLs. |
| `cards.consent_events` | `id`, `event_id`, `submission_id`, `sequence`, `guest_id?`, `choice`, `wording_version`, `recorded_at` | PK id; UQ (submission_id, sequence); same-event submission/actor FKs. Choice private/book_allowed/withdrawn. Latest ordered event is authoritative; explicit choice required, missing consent denies book inclusion. No duplicate consent booleans in each source table. |
| `cards.moderation_actions` | `id`, `event_id`, `submission_id`, `sequence`, `actor_customer_id`, `action`, `reason_code?`, `recorded_at` | PK id; UQ (submission_id, sequence); scoped submission FK, customer FK. Append hide/restore/remove evidence while atomically changing submissions.content_state as indexed current state. No private text in reason codes. |

Final submission, consent, clean attachment ownership, event window lock and outbox message commit together. Submitted text/style are immutable in October; every later consent/moderation change increments the submission's public source revision and publishes it atomically. Browser drafts are not persisted unless a domain story adds server draft saving. Consent/moderation still apply after intake closes. Removal/withdrawal invalidates existing export objects; already downloaded copies cannot be recalled. Orphan/quarantined uploads expire. Static templates are versioned code assets, not another database catalog in October.

### AI: request metadata and atomic quotas

| Table | Columns beyond shared fields | Keys and purpose |
| --- | --- | --- |
| `ai.requests` | `id`, `event_id`, `guest_id`, `request_key`, `kind`, `prompt_version`, `model`, `status`, `input_tokens`, `output_tokens`, `image_count`, `estimated_cost_micro_units?`, `cost_currency?`, `completed_at?`, `error_code?` | PK id; same-event guest FK; UQ (event_id, guest_id, request_key). Minimal usage/outcome metadata; optional spend estimate uses millionths of currency units to retain sub-cent precision. No durable private prompt/suggestion copies; guest-approved text belongs to Cards. Art extends this only after its gate. |
| `ai.usage_buckets` | `scope_type`, `scope_id`, `period_start`, `request_count`, `reserved_units`, `used_units`, `expires_at` | PK (scope_type, scope_id, period_start). Guest/event/application budget scopes; atomic reservation before spend. Settle/release reservations on success/failure with bounded crash recovery. Counters are derived quota state, not a billing ledger. |

Check guest/event before provider calls. Feature switches are trusted server configuration, disabled when missing; no speculative flag table. AI failure cannot roll back accepted manual content.

### Gifts: encrypted versions and external activity

| Table | Columns beyond shared fields | Keys and purpose |
| --- | --- | --- |
| `gifts.routes` | `id`, `event_id`, `service`, `current_version`, `enabled` | PK id; UQ (event_id, service), (event_id, id, service), (event_id, id). Service allowlist Cash App/Venmo/Zelle. Deferred composite FK (event_id, id, current_version) to destination_versions, added after both tables exist. One stable slot per service; no plaintext identifier copy. |
| `gifts.destination_versions` | `route_id`, `event_id`, `version`, `recipient_display_name`, `identifier_kind`, `identifier_ciphertext`, `encryption_key_version`, `created_by_customer_id`, `host_confirmed_by_customer_id?`, `host_confirmed_at?`, `confirmation_wording_version?` | PK (route_id, version); UQ (event_id, route_id, version); same-event route FK and actor FKs. Incrementing version; identifier kind valid for route's service. Identifier/name immutable; confirmation set once after authorized double-entry/service review. No stored second entry or arbitrary URL. |
| `gifts.gift_intents` | `id`, `event_id`, `guest_id`, `selected_service`, `destination_id`, `destination_version`, `review_revision`, `acknowledged_revision?`, `acknowledged_at?`, `acknowledgment_wording_version?`, `intended_amount_minor?`, `currency?`, `request_key`, `cancelled_at?` | PK id; UQ (event_id, guest_id, request_key), (event_id, id). destination_id is route ID; composite FKs to same-event guest, (event_id, destination_id, selected_service) route and (event_id, destination_id, destination_version) version. Amount/currency both absent or both valid. No mandatory card ID. |
| `gifts.gift_events` | `id`, `event_id`, `gift_intent_id`, `sequence`, `type`, `destination_id`, `destination_version`, `review_revision`, `actor_guest_id?`, `actor_customer_id?`, `request_key`, `recorded_at` | PK id; UQ (gift_intent_id, sequence), (gift_intent_id, request_key); scoped intent/version/actor FKs. Append handoff_issued, guest_reported, host_confirmed, host_confirmation_revoked, cancelled. Public use cases enforce actor rules; only owning host confirms/revokes receipt. Preserve historical reviewed tuple. |

Switching service/version increments review_revision and clears acknowledgment atomically. Acknowledgment must match current revision and route tuple. Editing creates a new unconfirmed current version, pausing only that service; usable routes are enabled with host-confirmed current versions. Edit/disable and handoff lock the same route row. Re-enable requires fresh host review in the destination story. Retain old versions for history, never a new handoff.

An intent's selected tuple is editable only before its first handoff. Switching after handoff creates a new intent so a subsequent choice cannot relabel an earlier gift or host receipt. Domain unique request keys protect the durable business resource after short-lived platform idempotency records expire; the latter coordinate in-flight requests and detect conflicting request bodies, rather than storing another business history.

Handoff issuance locks event, relevant link/session, route and intent through public repositories in one transaction; recheck fresh time, revocation, switches, confirmation and exact acknowledgment tuple, then append handoff_issued before returning an allowlisted server-generated URL or service instructions. No cached authorization/route reads. Later edits block future app handoffs; a URL already delivered to a browser cannot be recalled. The durable fact is handoff issuance, displayed **unconfirmed**; neither clicks, returns nor guest reports prove payment. Only the latest valid host receipt confirmation permits **host confirmed** wording. Corrections append a revocation; never silently rewrite history. Prior host reconciliation continues after closure.

### Book: rebuildable metadata and private artifacts

| Table | Columns beyond shared fields | Keys and purpose |
| --- | --- | --- |
| `book.entry_projection` | `event_id`, `submission_id`, `source_revision`, `eligible`, `submitted_at`, `sort_key` | PK (event_id, submission_id); scoped submission FK. Rebuild from Cards public events/query; no duplicate text, photo, guest profile or gift amounts. Index (event_id, eligible, sort_key, submission_id). |
| `book.snapshots` | `id`, `event_id`, `revision`, `cutoff_at`, `included_count`, `finalized_at` | PK id; UQ (event_id, revision), (event_id, id). Nonnegative count derives from entries in same transaction. No new entries after contribution close; correction revisions may remove entries without admitting late gifts. |
| `book.snapshot_entries` | `event_id`, `snapshot_id`, `submission_id`, `position`, `source_revision` | PK (snapshot_id, submission_id); UQ (snapshot_id, position); same-event snapshot/submission FKs. Frozen membership/order, not another content store. |
| `book.exports` | `id`, `event_id`, `snapshot_id`, `requested_by_customer_id`, `request_key`, `status`, `object_key?`, `expires_at`, `invalidated_at?`, `completed_at?` | PK id; UQ (event_id, requested_by_customer_id, request_key); scoped snapshot/customer FKs. Private object, newly issued short-lived signed URL, audited access. Worker/download reauthorize ownership and current consent/moderation; stale projection cannot authorize disclosure. |

CardVault queries Cards' public contract for owner's submissions, including private entries where authorized; no duplicate cardvault table. Consented book/export includes only permitted unhidden entries and remains free at basic level. Catch up source changes through cutoff before snapshot finalization, then recheck current exclusions before rendering/serving. One submission plus photo counts once; sessions, gifts and opens never count. Wedding book can finalize at contribution close while gifts remain open.

### Platform: audit and reliable execution

| Table | Columns beyond shared fields | Keys and purpose |
| --- | --- | --- |
| `platform.audit_events` | `id`, `event_id?`, `actor_kind`, `actor_id?`, `module`, `action`, `entity_id`, `entity_revision?`, `request_id`, `outcome`, `recorded_at` | PK id; append-only to runtime; index (event_id, recorded_at, id). Sensitive actions/destination edits/exports contain IDs and versions, no clear identifiers, tokens, card text or request payload. |
| `platform.idempotency_keys` | `actor_scope`, `operation`, `request_key`, `request_digest`, `resource_id?`, `status`, `expires_at` | PK (actor_scope, operation, request_key); server-derived scope includes event. Same key/body resolves previous resource, different body conflicts. No cached secret URL/decrypted destination. Handoff retry still rechecks validity; deduplication cannot bypass closure/revocation. |
| `platform.outbox_messages` | `id`, `event_id?`, `module`, `entity_id`, `entity_revision`, `type`, `payload_json`, `available_at`, `attempts`, `lease_until?`, `processed_at?` | PK id; UQ (module, entity_id, entity_revision, type); pending-work index. Mutation/public event commit together; bounded leases/backoff/retries preserve failures for review. Payload contains minimal IDs/revisions, no private text/identifier. |
| `platform.consumer_receipts` | `consumer`, `message_id`, `processed_at` | PK (consumer, message_id); FK retained outbox ID. Projection update and receipt commit together; source revisions prevent duplicate/out-of-order changes. Keep receipts as long as messages can replay. |

Outbox delivers work; AI/export records own their outcomes, so no second generic jobs table. Email is not atomic with the database: use outbox and provider deduplication where available. Audit/history/outbox serve distinct purposes; audit references business records without duplicating their payload.

## Core relationships

```mermaid
erDiagram
    CUSTOMERS ||--o{ EVENTS : owns
    EVENTS ||--o{ SHARE_LINKS : publishes
    EVENTS ||--o{ EVENT_GUESTS : scopes
    EVENT_GUESTS ||--o{ GUEST_SESSIONS : authenticates
    EVENT_GUESTS ||--o{ SUBMISSIONS : writes
    SUBMISSIONS ||--o| MEDIA_ASSETS : attaches
    SUBMISSIONS ||--o{ CONSENT_EVENTS : records
    SUBMISSIONS ||--o{ MODERATION_ACTIONS : reviews
    EVENTS ||--o{ ROUTES : enables
    ROUTES ||--|{ DESTINATION_VERSIONS : versions
    DESTINATION_VERSIONS ||--o{ GIFT_INTENTS : reviewed_for
    EVENT_GUESTS ||--o{ GIFT_INTENTS : initiates
    GIFT_INTENTS ||--o{ GIFT_EVENTS : records
    EVENT_GUESTS ||--o{ AI_REQUESTS : requests
    EVENTS ||--o{ SNAPSHOTS : finalizes
    SNAPSHOTS ||--o{ SNAPSHOT_ENTRIES : includes
    SUBMISSIONS ||--o{ SNAPSHOT_ENTRIES : referenced_by
    SNAPSHOTS ||--o{ EXPORTS : renders
```

## Transactions and indexes

Lock consistently: event, relevant link/session, route, intent/submission, supporting rows. Retry deadlock/serialization failures with bounded idempotent operations. No network calls inside a transaction. FKs prove relationships, not current time/ownership/confirmation; authorized use cases enforce those under locks. Avoid `CHECK (now() < closes_at)` or cross-table CHECK expressions.

| Mutation | Atomic effects / existing owner |
| --- | --- |
| Date edit / first card or intent | Event lock prevents window reset; DCB-E03-S08. |
| Final submission | Event/guest validation, content/consent/clean attachment, window lock, outbox; DCB-E04-S01/S04/S05. |
| Route edit/confirmation/disable | Event/route locks, new version/enabled state, audit, queued alert; DCB-E06-S02/S03, DCB-E02-S05. |
| Acknowledgment/handoff | Exact reviewed tuple, fresh event/link/session/route/config checks, durable intent/event; DCB-E06-S05/S07/S10. |
| Host receipt correction | Owning-host authorization, append actor/time evidence; DCB-E06-S09. |
| AI quota reservation | Guest/event authorization and atomic guest/event/application limits; DCB-E05-S03/S07. |
| Book finalization/removal/export | Revisioned events, deduplication, allowed snapshot membership, artifact invalidation; DCB-E07-S02/S03/S04, DCB-E04-S06. |

Index FK/authorization predicates: PostgreSQL does not automatically index referencing FK columns. Add event/guest lookups, latest history (intent_id or submission_id, sequence), expiry cleanup and pending work indexes. Use keyset pagination and EXPLAIN with synthetic event sizes before adding overlapping indexes; PK/UQ indexes already cover leading keys. No sharding or analytics warehouse for the pilot.

## Access, retention and recovery

Browser has no SQL credentials/direct table writes. Migration and runtime roles are separate; runtime cannot alter schema or rewrite history. Allowlisted DTOs expose only authorized fields; gift amounts/history stay private. Application-encrypt sensitive identifiers and recoverable share secrets with external keys/versions. Database encryption at rest alone does not implement field access control.

Use RLS or equivalently narrow database interfaces as defense in depth behind mandatory server authorization. Test actual non-owner/non-BYPASSRLS runtime credentials. Set verified actor/event context within each transaction so pooling cannot leak it; an administrative Supabase service key does not prove RLS enforcement. Disable proxy query caching for authorization, deadlines, routes and private disclosure decisions.

| Record class | October policy |
| --- | --- |
| Sessions/orphan uploads/exports/idempotency | Bounded TTLs in trusted configuration, documented/tested by DCB-E08-S05. Cleanup cannot erase durable content or needed replay evidence. |
| Accepted cards/photos/guest names | Private access continues after closure under published CardVault retention. No automatic day-90 deletion or indefinite-storage promise. Manual deletion runbook is an MVP gate; automation remains DCB-E17-S02. |
| Destinations/external gifts/consent/moderation/audit | Retain minimally for event history and documented incident needs; define periods before live users. Do not invent statutory financial retention for unverified external intents. Controlled privacy redaction/purge is separate from ordinary history editing. |
| Later purchase/ledger records | Separately approved retention once that phase exists; remove personal content without altering required accounting entries. No legal retention period assumed here. |

Deletion removes private objects, invalidates exports/projections and leaves minimal tombstones so replay cannot resurrect erased data. Default FK deletion RESTRICT; explicit workflows order deletion and preserve needed history. No cascading customer/event delete that silently destroys gift/audit/future financial records. Recovery restores database/object references with separately retained encryption keys and reapplies deletion tombstones before serving data. DCB-E08-S05 owns restore evidence and documented recovery-point/time objectives; no duplicate backup story.

## Future tables: design extension, not October migrations

Billing owns platform sales; Gifts owns approved gift funds. Amounts/currencies are server calculated. Assign these to existing later stories, not another database epic.

| Tables | Relationships/invariants | Existing owner |
| --- | --- | --- |
| `billing.orders`, `billing.order_items` | Buyer customer or same-event guest; item references card or frozen book snapshot. Server quote fixes item price and currency. Membership count belongs to the snapshot. No book_orders copy. | DCB-E10-S02/S03 |
| `billing.payment_attempts`, `billing.provider_events` | Attempts FK order; unique provider references/request keys. Event UQ (provider, provider_event_id), verified signature, allowlisted fields/digest. Multiple attempts per order; return URL cannot mark paid. | DCB-E10-S03/S04 |
| `billing.entitlements`, `billing.refunds` | Entitlement FK paid item with unique target grant; refund FK attempt and unique provider refund ID. Grant/revoke once from verified state; preserve history and partial/full refunds. | DCB-E10-S04/S05 |
| `gifts.recipient_accounts` | FK customer, unique provider account ID/readiness; provider collects identity/bank data. | DCB-E11-S02 |
| `gifts.integrated_payments`, `gifts.payment_attempts`, `gifts.provider_events` | Payment FK event/guest/recipient and optional card; separate from external intents. Attempts FK payment; signed events/unique provider IDs, approved state machine. | DCB-E11-S03/S04 |
| `gifts.ledger_accounts`, `gifts.ledger_journals`, `gifts.ledger_entries` | Approved double-entry: journal FK payment/provider event; entries FK journal/account with positive minor units and debit/credit side; currency per account. Balanced journals commit atomically; corrections compensate. Never derive money from external clicks. | DCB-E11-S05/S06 |
| `gifts.payouts`, `gifts.payout_allocations`, `gifts.refunds`, `gifts.disputes` | Unique provider IDs; allocations link payout to settled payments/journals; refund/dispute FK payment and compensating journal. Distinguish settlement/availability/payout. | DCB-E11-S05/S06 |
| `gifts.reconciliation_runs`, `gifts.reconciliation_items` | Run provider/time range; items link unmatched payment/payout/journal and resolution evidence. Daily amount/currency/state matching. | DCB-E11-S07 |

Integrated money requires a new approved ADR/provider contract before physical ledger migrations. Licensed media, reminders, referrals, video and analytics get tables only when their existing later stories are scoped; do not prebuild speculative customer/content copies.

## Delivery and redundancy audit

[DATABASE_BACKLOG_AUDIT.md](../../planning/DATABASE_BACKLOG_AUDIT.md) maps live issues, dependencies and exclusions. DCB-E18 supplies connection/migration foundations, constrained schema installation and reusable transaction/delivery infrastructure. Existing domain stories own behavior. Release evidence includes empty/repeated migration, failed-migration recovery, cross-event FK rejection, concurrent route/handoff and window-lock tests, repeated submission/consumer delivery, private-media authorization and backup restoration.


## 30 October 2026 design studio

30 October DEV-only extension (ADR 0010): the SQLite review adapter adds events.invitation_json and cards.design_json plus private studio_sessions/studio_jobs in migration 004. The shared bounded document keeps exact personal text separate from generated artwork and rejects arbitrary URL/CSS/HTML inputs. Claimed studio artwork has an event FK and optional same-event guest FK. Anonymous studio identity is not a customer/event guest and creates no event; accepted content remains independent of its expiring studio session. These review tables do not install or replace the production PostgreSQL contract above. See INVITATION_STUDIO.md; production provisioning/policies/retention/backups remain open.


## 5 November 2026 stationery update

5 November DEV extension: optional `events.save_the_date_json` is separate from the formal invitation; both use bounded versioned invitation documents, the save-the-date carrying its explicit variant. Cards retain a single note and independent style metadata. Local/hosted DEV migration 005 admits PayPal without changing existing route versions or accepted records; application code seals legacy/current destination and intent identifiers with the existing key. This does not install the production PostgreSQL design. See STATIONERY_EDITOR.md and ADR 0011.


## Isolated DEV billing adapter — 6 November 2026

Migration 006 adds SQLite `billing_orders`, `billing_order_items`, `billing_payment_attempts`, `billing_provider_events`, `billing_entitlements`, `billing_refunds`, `book_snapshots` and `book_snapshot_entries`. They adapt the separate Billing/Book contracts above without copying note bodies or creating a parallel gift transaction ledger. Composite foreign keys enforce event/card/snapshot scope and entitlement/item/product/target consistency. Request references, active attempts, provider sessions/intents, event receipts and refunds are unique. Snapshot membership/count/price stay frozen; current consent/moderation is rechecked when delivering the album. The current policy retains access on partial successful refund and revokes on full successful refund or dispute. No hard deletion of accepted content or DB/key replacement accompanies the migration. This is sandbox persistence in the existing DEV Durable Object/local SQLite store, not delivery of production PostgreSQL financial operations. See ADR 0012 and PRODUCT_CHECKOUT.md.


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

## Requested purchase methods — 3 December 2026

DEV migration `009-product-wallets.sql` adds an allowlisted provider discriminator to `billing_payment_attempts`, defaulting retained rows to Stripe. It broadens `billing_provider_events` from Stripe-only to Stripe/PayPal while copying all existing receipts. PayPal orders/captures use the existing attempt references; provider-scoped refund identifiers prevent collision. Existing orders/items/refunds/entitlements and Book snapshots remain the sole purchase records. The same request/active-attempt constraints, frozen price/membership and current-consent rules continue. No gift ledger, copied card content, namespace/key replacement or production PostgreSQL installation is introduced. See ADR 0016 and PAYMENT_PROVIDER_SETUP.md; DCB-E10 owns method behavior and DCB-E18 retains production foundations.


## 7 December 2026 production payment preparation

ADR 0020 adds PostgreSQL 003 provider scoping alongside retained baseline migrations and 004 platform.request_limits with an atomic hashed-scope/window counter and expiry index. No raw IP/email/actor ID is stored in quota rows. SQLite 009 preserves existing Stripe purchase/receipt records beside the separately versioned 010 standalone migration. External gifts are still not verified financial transactions. ADR 0019 schema/privilege/history/outbox limitations remain open. See [ADR 0020](../adr/0020-payment-production-readiness.md) and [Supabase setup](SUPABASE_UAT_PROD_SETUP.md).


## 7 December 2026 hosted PROD schema initialization

The new PROD project `zkvccrybafxvnyxuocja` has application migrations 1–4 with their original digests, eight private schemas, 41 total application/metadata/quota tables and 51 FKs. Browser roles have no schema usage; no customers were seeded. The existing DEV project remains unchanged. Repeatable provisioning fixes the artwork helper search path to `pg_catalog`. Runtime credentials/deployment identity, hosted Auth, recovery, canonical typed schema/privilege/history work and FK index/load acceptance remain pending under ADR 0019. See SUPABASE_UAT_PROD_SETUP.md and POSTGRES_PRODUCTION_SETUP.md.


## 8 December 2026 requested methods across all environments

[ADR 0021](../adr/0021-payment-environments-and-standalone.md) completes standalone PayPal purchases/refunds and PayPal.Me gifts alongside the existing event methods, and propagates opt-in Amazon Pay to standalone Stripe checkout. Separate buyer/order/refund records, fixed amounts, verified notifications, explicit authorized capture/Send, private contact snapshots and terminal refund/dispute behavior remain. SQLite 011 and PostgreSQL 005 preserve retained Stripe history/ciphertext/keys. DEV/UAT remain sandbox-only; PROD retains explicit live/intake/recovery gates. Actual provider account configuration, device acceptance and deployment are not established by local fixtures.


12 December 2026 provider verification (ADR 0025): the encrypted auth-session token envelope now retains the server-selected authentication method across refresh. Existing bridges infer their method from the verified provider-owned app metadata. The existing encrypted PKCE verifier column may contain a version-compatible JSON envelope binding verification to the current session hash and provider subject; raw legacy verifiers remain readable. No table/column, migration digest, accepted content, key or recovery-manifest change is required. Only the explicit same-account provider-confirmation callback renews freshness; ordinary OAuth and refresh do not.

14 December DEV migration 012 preserves existing billing records and widens card-order amount constraints to positive cent amounts through 499 for the $2.99 collection and bounded promotions. Quotes retain authoritative amount and price IDs. Existing entitlements, ciphertext, refund references and keys are copied unchanged. Production PostgreSQL requires its corresponding migration before this feature is promoted.


## 14 December 2026 Billing account references

SQLite 013 / PostgreSQL 006 add `billing_customers` / `billing.customers`:
`host_id` references the existing Identity customer, `mode` is test/live,
`operation_key` is unique, `customer_id` is nullable/unique during creation,
`created_at` bounds provider retries. Primary key `(host_id, mode)` prevents a
second provider mapping per environment mode. These are Billing references,
not a second identity or financial-credential store. History uses existing
orders/items plus `(buyer_host_id, created_at, id)` index; no duplicated ledger.
See [ADR 0026](../adr/0026-account-billing-and-profile-menu.md). Existing account
retention/access policy applies; production erasure/recovery gates remain open.

## Event stationery delivery

SQLite 014 and PostgreSQL 007 store saved designs by event and type, a selected
design revision per event/type, an immutable design snapshot per batch, and one
encrypted contact/payload per destination and channel. Composite foreign keys
prevent cross-event references. Batch request keys and destination hashes
deduplicate retries. The same migrations retain the host Stripe customer used
for each new checkout attempt. See [ADR 0027](../adr/0027-event-stationery-delivery-and-saved-cards.md).

## DEV blank-design photo storage

The preview upload in [ADR 0029](../adr/0029-blank-design-controls-and-private-uploads.md)
reuses existing `studio_jobs` ownership and image storage. Optional design fields
store image layout and allowlisted sources, with one private artwork ID per
design. No schema migration or parallel media store is introduced. Uploaded
bytes are bounded, and claims into existing event, guest and direct-card
records retain those records' access checks.

### Folded card document

Card design JSON accepts versions 1 and 2 through the shared validator. The
folded viewer derives four panels for legacy documents on read. Version 2 adds
bounded panel decoration and envelope settings to the existing JSON document.
The inside-right message mirrors the existing message layer in the rendered
document. Both text copies are cleared from stored layout JSON. The canonical
note field restores them on read. Existing media authorization and storage
references apply. The fold adds no table or migration.

The private keepsake view adds an optional, bounded guest relationship and host-only opened, favourite and thanked fields on the delivered card. SQLite migration 015 and DEV PostgreSQL migration 008 preserve existing cards and consent. Missing relationship keeps the person’s card in a date-based chapter. Book inclusion and host hiding continue to use the existing independent fields.

For the December 15 website-audit DEV policy, the server records new guest deliveries as book-eligible using the existing SQLite-backed eligibility field. The incoming guest checkbox value is ignored under this policy. The field retains its prior meaning for previously delivered records, and the host can independently set or clear the existing hide flag. The private card box still returns a host's hidden cards. No schema, snapshot revision or historical records are rewritten.

The folded layout reader adapts existing card design JSON using the existing version 2 envelope and panel schema. Optional panel, visibility, lock and stacking metadata are validated at the card boundary. The legacy projection places message and signature inside and converts earlier interior or back text to editable layers. The note body is still stored once and restored into the design for authorized reads. No database backfill is needed.

### Composition drafts

SQLite 016 and PostgreSQL 009 add encrypted, host-scoped composition records
to Cards. An ID and save revision support conditional updates, with owner scope
derived from the current identity session. These compositions are separate from
checkout drafts and delivered submissions. See [ADR 0030](../adr/0030-private-composition-drafts.md).

Round 15 adds an optional `envelope.to` string to version 2 folded card design JSON. The card validator bounds the value at 40 characters, discards surrounding whitespace, and rejects control characters. Draft and delivered design records retain the value through their existing storage paths. Earlier records without the field use contextual recipient names. See [ADR 0031](../adr/0031-envelope-addressee.md).

## 26 December 2026 · Template formatting on DEV

The shared validator accepts optional text strike and uppercase flags, an
allowlisted effect, tracking from −0.1 to 0.5 em, line height from 0.5 to 3,
and rotation from −180 to 180 degrees. Text can use justified alignment. Photos can flip on either axis.
Optional brightness, contrast and saturation adjustments each range from
−100 to 100. The optional filter is one of Natural, Warm, Cool, Vivid, Soft,
Vintage, Mono or Color Pop. Older designs render without adjustments.
Text and photo opacity ranges from 0 to 1. A version 1 invitation or
save-the-date may include up to 40 graphic elements with the existing panel
element checks. Version 2 cards continue to keep elements per face. The
existing private design document, draft, ownership and retention rules apply.

## Managed studio · 27 December 2026

Reuse production SQLite migrations 018 and 020 and PostgreSQL migrations 012 and 014 unchanged. Identity owns expiring developer and artist grants keyed to managed accounts. Cards owns template projects, immutable editions, artwork references and history. Assignments reuse these records. Keep the remaining production migrations, matching keys and private media on future promotion. DEV migrations leave unrelated version numbers reserved. No production data is imported into DEV.

In DEV, moving an independent template updates the project kind and draft together in a revision-checked transaction. An approved edition keeps its own collection and remains the gallery source until a newer edition is published. Project IDs, edition IDs and artwork references support old customer designs across the move. See [ADR 0038](../adr/0038-designer-studio.md).

## Studio visibility and history · 27 December 2026

The existing grant scope array can include reserved allow:hide and allow:delete entries. The server filters collection keys separately. Legacy grants contain neither permission. A trashed project has archived set, no assignee and a trash event matching its current revision. Recovery advances the revision without removing history. Artwork creator and timestamp come from template_assets. Project events use template_history, including project-linked uploads. Preserve all grants, projects, revisions, history, editions and media together across promotion. No schema changes.

## Flat digital keepsake price

[ADR 0037](../adr/0037-flat-keepsake.md) adds 1,499 cents to the book-only amount constraint in SQLite 019 and PostgreSQL 013. Existing orders keep their original base amount, provider price ID and entitlement. Snapshot membership and count still describe the purchased edition.

## Event covers

The existing event `cover` field holds an allowlisted library key or
`photo:<UUID>`. Existing keys remain valid. The private photo service stores
the latter under the invitation kind with a server-generated `photo:cover:`
prefix on its fingerprint. Claiming binds the upload to exactly one event.
Replacement blocks and detaches the old photo for normal expiry. No migration,
image bytes in event records, new media store or guest submission is required.
See [ADR 0029](../adr/0029-blank-design-controls-and-private-uploads.md).

## Imported templates · 28 December 2026

Cards reuses the existing project, edition and artwork tables. The draft JSON may retain an exact file fingerprint for scoped duplicate warnings. The public response excludes it. Image layers may reference a bounded sequence of validated sheet IDs with frame count, duration, reveal time and optional cover placements referencing editable text block IDs. Public editions convert customer-editable photo layers to photo sources keyed by the approved asset ID. Retain every released poster, photo and sheet. No table or migration changes are required.

The optional sequence field `grid` accepts `"2x2"` for four frames per sheet. An omitted field preserves the original five columns and four rows. Both the repaired and original tracks use this grid. Each track has its own frame count and exactly enough sheets to contain those frames. Higher-resolution public display copies are packaged separately from the stored editions. See [ADR 0038](../adr/0038-designer-studio.md).

### Studio history lookups · SQLite 021

The SQLite review store indexes `template_history(project, revision DESC, action)` for current-revision Trash checks and the per-project timeline. This complements the time index used by the activity feed. Existing projects, editions, permissions, media and history rows are unchanged. See [ADR 0038](../adr/0038-designer-studio.md).

### Workspace activity · SQLite 022

The SQLite review store indexes `audit(actor_id, created_at DESC)`. A workspace refresh can return the latest 50 actions for its signed-in host without scanning or sorting all prior uploads. The audit rows, retention and host filter stay unchanged.


### DEV template reviews · SQLite 023

The hosted DEV Worker and local Studio in DEV mode install this migration. The canonical SQLite and PostgreSQL application schemas keep their existing migration sets. Cards owns `template_review_notes` and `template_review_files`. Each note references a project, reviewer and reviewed revision. Attachment metadata and encrypted bytes belong to that note. A single transaction records feedback, documents and the revision update. Only the owner, the authorized assigned artist and a reviewer who can currently access the submission can read the private records. Public editions use separate artwork and blueprint records. Restore the review tables with project history and the DEV encryption key. Identity reuses the artist grant scope array with the optional `allow:review` capability. See [ADR 0038](../adr/0038-designer-studio.md#dev-review-feedback-and-delegated-publication).

### Sent cards · SQLite 024 and PostgreSQL 021

Cards owns the nullable `direct_cards.sender_account_id` reference to
`hosts.id` and a partial index by owner, descending sent time and ID.
Existing rows start unassigned. Attach only with the sender evidence in
ADR 0017. Reuse the encrypted record and its current revocation state.
PostgreSQL 021 adds the equivalent nullable foreign key from cards.direct_cards to identity.customers with the same partial index. No customer data is copied. The prior release can ignore the column.

## Personal Card email and promotion records — 29 December 2026

SQLite 017 and PostgreSQL 011 add email verification, delivery and suppression
records. Each card defaults to SMS, so an existing encrypted card, its private
links and queued texts survive the upgrade. The SQLite adapter checks each
version independently, including 017 on stores already at 022. The address
stays in the encrypted contact snapshot. Lookups and suppression use a keyed
digest. Email verification belongs to the sender session.

Billing reuses the promotion and redemption tables from SQLite 018 and
PostgreSQL 012. Each redemption records one order, base and effective amounts,
the code, audience and any required account. Existing base prices remain intact.

## Recipient imports and delivery · TASK-03a

SQLite 025 and PostgreSQL 015 add the next eligible delivery time on all three queues, invitation origin and consent fields, and bookkeeping for email dispatches, events, UTC quotas and pauses. See ADR 0039.

Email dispatches use keyed sender and address hashes. Daily totals include bulk reservations and transactional email separately. A provider refusal releases its reservation. A delivery report references the provider message and has unique event and message-kind constraints. Active pauses are unique by scope. See ADR 0039.

## Invitation review · TASK-03d

The per-host UTC quota counts guests once across email and SMS. A transaction reserves the quota and records an immutable stationery snapshot and versioned consent. Check requests make no reservation. Grouped counts include deliveries outside the recent history list.

## Private cart · TASK-04

SQLite 026 and PostgreSQL 016 add direct carts, lines, individual recipients, replay records and artwork associations, plus separate billing tables. Each line retains its own revision and a request digest. Account IDs never replace cart session ownership. See ADR 0040.

## Cart checkout · TASK-05

SQLite 025 and 026 supersede the provisional migration numbers in the handoff. Each order records a cart revision and contact snapshot. A unique item links each draft to its paid amount and delivery state. Keep item refund reservations across provider timeouts and retain verification records separately.

## Contacts · TASK-08

SQLite 027 and PostgreSQL 017 add contacts and contact_requests. Contact details are encrypted. A per-owner partial unique index on the email digest, revisions and idempotent batches of 100 keep the 2,000-person address book separate from snapshots used for delivery. Both tables cascade on account deletion.

## One-time Google Contacts import · TASK-10

SQLite 028 and PostgreSQL 018 store the single-use hashed reference, session binding, account, expiry and encrypted verifier or pending email list. The first read deletes the import. No Google access or refresh token is retained.

## Invitations in the cart · TASK-11

SQLite 029 and PostgreSQL 019 add cart_invitation_holds under Events. Checkout reserves the event batch with a unique event and request key. Release or closure clears its encrypted payload. Cancellation removes the hold and restores the host quota.

## Private guest details · TASK-13

SQLite 030 and PostgreSQL 020 add event_contacts, event_detail_links, detail_submissions and event_text_counts. An event contact is a proposed recipient. It is kept separate from an anonymous identity, personal address book and RSVP. See ADR 0045.

## Quantity-first card purchase · December 30, 2026

See [ADR 0046](../adr/0046-quantity-first.md). New card gallery orders can reserve a quantity before personalization. Verify that payment alone sends nothing and that only the current buyer session can authorize the complete allocation once. After verifying the checkout email, a buyer can move an unfinished order to a new session. An operator can refund the full unused purchase before delivery authorization. Existing mixed carts retain their reviewed checkout.

### Corporate pilot · SQLite 032 and PostgreSQL 023

The cart holds encrypted company details including an optional sender name, cost center, quantity, logo and scheduled instant. The order item holds a nullable voluntary acknowledgment time. Discount team_rate values separate personal (0), active Team (1, unique) and retired Team (2) records. Corporate requests have an opaque ID, unique direct session and request key pair, creation time, review state and encrypted inquiry details including contact consent. No directory accompanies the inquiry. Closing removes a request from the inbox and retains its record.

### Corporate orders · SQLite 033 and PostgreSQL 024

Allow up to 5,000 cards in an order or redemption. The API keeps the personal limit of 100. The SQLite migration rebuilds the affected foreign key graph inside one transaction. PostgreSQL widens the two quantity constraints. A unique signup hash on the cart enables opt-in. An optional unique purchase order reference on the email outbox allows a single buyer payment receipt before a recipient card exists. Each row has exactly one of the three references.
