# Database coverage and redundancy audit

**Reviewed:** 13 October 2026. **Repository:** `rcummings713/digitalcardbox-app`.
**Project:** [TheDigitalCardBox Development](https://github.com/users/rcummings713/projects/3).

Reviewed all six Word references, canonical specs, ADRs, repository instructions, the complete local 17-epic/101-story backlog, and all 60 existing GitHub issues (9 epics/51 stories, including comments, parent/sub-issue and blocking relationships). The project had exactly those 60 issues and no draft items. No pre-existing database foundation story or linked blocker was found. Existing issue #14's event-selection update and #5's presentation history are preserved.

## Findings and decisions

The Word system-design file already proposed PostgreSQL and a brief table list; it mixed current external gifts with future recipient accounts, provider events, music and book orders. DATA_MODEL.md only named module record groups. Database, migrations and backups were mentioned in aggregate Word estimates, but no issue installed a schema or tested the deployed connection/migration workflow. Thus the gap is explicit design and delivery ownership, not a complete absence of storage references.

[ADR 0005](../docs/adr/0005-database-design.md) selects managed PostgreSQL and [DATA_MODEL.md](../docs/specs/DATA_MODEL.md) defines 23 MVP tables. Supabase is the first spike candidate, consistent with the financial reference; provider/runtime/auth choices remain conditional on ADR 0001. No service is provisioned by this change. Word diagrams are preserved and the outdated table list is replaced, not kept as a competing design.

The MVP records external intent/activity and host receipt marks, not verified financial transactions. Existing later stories already cover platform checkout and approved gift ledgers. Their local criteria now identify separate Billing and Gifts tables; those later epics have not been imported merely to implement this database review.

Older Word text required a confirmed cash route before publishing an event. Canonical product scope makes gifts optional and notes independent: a note-only page can publish with gifts disabled, while gift actions require a confirmed enabled route. The reference wording is corrected to match that boundary. A host-only receipt mark is not provider verification.

## New infrastructure work

| Backlog item | Scope | Estimate / provisional target |
| --- | --- | --- |
| [DCB-E18 / #62 Database foundations and migrations](https://github.com/rcummings713/digitalcardbox-app/issues/62) | Parent for the three missing prerequisites; no duplicate domain implementations. | October private MVP |
| [DCB-E18-S01 / #63 Validate PostgreSQL deployment and migration workflow](https://github.com/rcummings713/digitalcardbox-app/issues/63) | Provider/connection spike, environment roles, ordered migration workflow and recovery. | 8 h / Oct 14 |
| [DCB-E18-S02 / #64 Install module tables and scoped relational constraints](https://github.com/rcummings713/digitalcardbox-app/issues/64) | Canonical tables, keys/indexes/FKs, narrow database interfaces and synthetic integrity checks. | 10 h / Oct 15; blocked by S01 |
| [DCB-E18-S03 / #65 Provide atomic units of work and durable delivery](https://github.com/rcummings713/digitalcardbox-app/issues/65) | Composition-layer transactions, reusable idempotency/outbox/consumer primitives and crash/replay evidence. | 6 h / Oct 16; blocked by S02 |

Existing persistence stories depend on S02; transactional/replay consumers depend on S03, which already depends on S02. Redundant transitive blockers are removed. Native GitHub blocker links and linked issue bodies mirror this graph. Stable backlog markers prevent reruns from creating a second epic/story.

## Existing owners retained

| Concern | Existing live issues | Added storage contract, not another story |
| --- | --- | --- |
| Customer identity, host scope, audit and guests | #7 epic; #8–12 stories | identity.customers/event_guests/guest_sessions, event owner and audit/outbox references. |
| Event configuration, link and window locking | #13 epic; #14, #15, #21 | events.events/share_links; scoped link generation; atomic first-activity window lock. QR/lifecycle stories retain their existing behavior. |
| Notes/cards/photo/consent/moderation | #22 epic; #23, #24, #26–28 | cards.submissions/media_assets/consent_events/moderation_actions. Card independence remains #25. |
| AI budgets and privacy | #29 epic; #32, #34 | ai.requests/usage_buckets, bounded metadata and atomic reservation; manual fallback remains #33. |
| External routes, acknowledgment, handoff and receipt | #35 epic; #36–38, #40, #42–45 | gifts.routes/destination_versions/gift_intents/gift_events. Guest route display remains #39/#41. |
| Host view, consented book, snapshot and export | #46 epic; #47–50 | book metadata/snapshots/entries/exports; current consent/moderation rechecked before disclosure. |
| Encryption, retention and recovery | #51 epic; #54, #56 | External versioned keys, least privilege, retention/manual deletion and database/media restore. #54 moves Oct 13 → Oct 16 after schema installation. |

## Future owners retained locally

| Existing item | Distinct responsibility |
| --- | --- |
| DCB-E08-S06 | Later provider-specific callback/retry workflows; foundational October SQL delivery is DCB-E18-S03. |
| DCB-E10-S02 through S05 | Billing order/item/attempt/verified event/entitlement/refund tables; no separate book_orders copy. |
| DCB-E11-S02 through S07 | Approved recipient/payment/event/ledger/payout/refund/dispute/reconciliation tables. A new funds-flow ADR remains required. |
| DCB-E17-S02 | Automate the MVP manual retention/deletion runbook; do not duplicate its initial recovery policy. |

## Redundancy checks

- One customer identity per issuer/subject; no duplicate users/hosts/customer profiles. Managed identity retains host sessions.
- Event-scoped guest survives session expiry; no unrequested global guest CRM/contact matching.
- Notes/cards share a submission table; CardVault is an authorized view; Book stores only rebuildable metadata and frozen membership.
- Route slot and immutable versions are separate; intents reference versions without copying clear identifiers. Only the initial repeated entry is transient.
- Gift events provide receipt history; security audit records references; outbox delivers public messages. These are distinct purposes with minimal payloads.
- Future orders and gift ledgers are separate; a generic transactions table or parallel book_orders table would duplicate those sources of truth.
- New work installs storage/primitives; existing domain stories implement behavior. No duplicate backup, encryption, guest-session, receipt or checkout story is added.
- Backlog validation checks unique markers/titles, known acyclic nonredundant blockers, dates/hours and generated Markdown synchronization. Live verification checks unique markers, parent relationships, blocker links and project membership after creation.

## Applied updates and validation

Created #62–65, added all four to the existing project in Todo, and extended 29 existing story bodies plus seven parent epics. The live project now has 64 issues (10 epics/54 stories); no unrelated future backlog was imported. All three new stories are sub-issues of #62 and share the October milestone. Prior notes in #5/#14 remain intact. No issues were closed.

`npm run build`, `npm run check:planning`, importer dry-run, readable backlog synchronization and diff whitespace checks pass. All six Word packages parse as valid OOXML; all unchanged package parts and all seven existing drawings are preserved byte for byte. These are documentation/planning validations, not SQL migration or production-behavior test results; the new issues define those outstanding implementation checks.

## Schedule and status

The baseline grows from 156 hours/51 October stories to **180 hours/54 stories**. The local complete backlog becomes **18 epics/104 stories**. First-week prerequisites produce 72/54/54 weekly hours, so capacity must be replanned before promising October 31. Historical 114–157 / 126–192 Word ranges are superseded by this detailed 180-hour October baseline and a provisional 192–215-hour broader pilot (180 + prior 12–35 follow-on allowance), pending overlap review. The fixed $500 code-work arrangement is unchanged. No issue is closed or implementation claimed by the documentation/backlog update.


## 6 November 2026 DEV product-purchase extension

DCB-E10 is now imported as #100, with S01–S05 #101–105 OPEN/In Progress and S06 #106 OPEN/Todo. Migration 006 implements isolated SQLite Billing/Book tables, unique provider/request references, composite scope, frozen membership and preserved content/key. The production PostgreSQL infrastructure/recovery work stays with DCB-E18; this does not duplicate or close those stories. Sandbox gross/refund totals do not satisfy margins/processing-fee reconciliation in S06.


## 11 November stable DEV target

Extend existing hosted DEV story #91 (DCB-E18-S05) and checkout story #103 rather than adding another database epic. The existing DEV Worker's main deployment initializes its own isolated review namespace, preserving the previous preview. `dev` provides repeatable releases and a stable Stripe sandbox endpoint. Migrations/key storage remain unchanged; this is neither a preview-record migration nor delivery of production PostgreSQL/recovery gates. Stories stay open/In Progress for owner review.


3 December: DCB-E21 #108–114 owns standalone/eventless delivery, sender contact
scopes, SMS outbox and its Billing adapter. It extends the same review database
and shared settlement verifier; DCB-E18 production PostgreSQL/KMS/recovery gates
remain unchanged. Coordinate ordered migrations with concurrent payment-method
work before promotion. Neither a hidden event nor a duplicate customer identity
is introduced; external gift handoffs are never settled financial transactions.

Standalone migration **010** reserves a different version from the concurrent
payment-wallet migration 009. Loaders accept explicit version/SQL descriptors,
check each version independently, and preserve existing keys/data. A missing
reserved 009 is not a placeholder or a reason to renumber an applied migration;
when the payment branch is combined, its 009 can apply independently of 010.


4 December guarded release: ADR 0018 records retaining the implemented relational Durable Object adapter with isolated TEST/PROD namespaces instead of a deployment-time PostgreSQL rewrite. #62–65 remain the existing foundation owners, with original PostgreSQL criteria explicitly unfulfilled. #54/#56 retain encryption/erasure/recovery ownership. External production field keys, private encrypted R2 snapshots and isolated native restore checks add evidence without closing those gates or creating a duplicate infrastructure epic.

## 3 December 2026 requested purchase methods

Extend existing DCB-E10 #100/#103–105 with requested Stripe wallets and direct PayPal sandbox purchases (ADR 0016). Migration 009 adds provider scope to attempts/receipts while preserving existing Stripe rows and reusing orders/items/refunds/entitlements/snapshots. No duplicate payment epic/database/ledger is created. Production PostgreSQL and recovery gates remain with DCB-E18. Real merchant activation, live sales and processor fee reconciliation remain separate acceptance.


## 7 December payment preparation

ADR 0020 integrates event Stripe/PayPal methods with the prepared PostgreSQL branch. Additive migrations 003/004 provide provider scoping and distributed hashed request quotas; client cleanup and local capture/refund/replay tests do not close canonical schema, RLS/module grants, immutable destination/outbox, erasure, hosted recovery or operator acceptance. #54/#56/#62–65/#100–106 remain open. Separate UAT/PROD Supabase projects are owner setup; PROD uses one project for Auth and PostgreSQL.


## 7 December hosted PROD preparation

Supabase MCP created the separate PROD project and installed the four reviewed application migrations: eight private schemas, 41 total tables, 51 FKs, no seeded customers or browser schema access. Fixed artwork helper search path verified on managed PostgreSQL 17.12.0.002; security checks complete with no findings. This does not verify the Cloudflare runtime/Hyperdrive connection, restricted login/key identity, hosted Auth/media/recovery or canonical schema completion. Advisor reports 31 informational unindexed foreign keys; review covering indexes and actual load under #64 before acceptance, retaining existing indexes. #62–65 remain open.


## 8 December standalone payment compatibility

ADR 0021 adds SQLite 011 and PostgreSQL 005 for standalone Stripe/PayPal provider scoping while preserving IDs, ciphertext, refund FKs, row ordering and keys. Billing receipts dispatch to the correct event/standalone records; external PayPal gifts remain encrypted unconfirmed handoffs, with no financial gift ledger. Foundation, indexing/load, immutable history, recovery and owner provider acceptance remain open.


## 14 December 2026 account payment information

The owner extends Billing #103/#100 with provider-hosted saved-card management
and account-owned existing purchase history. SQLite 013 / PostgreSQL 006 add only
Billing customer references/retry identity and a history index. DCB-E18 retains
foundation/recovery ownership. No duplicate identity, gift ledger, raw card data
or implicit anonymous-buyer linking. PostgreSQL compatibility is tested locally;
managed PROD migration and recovery-receipt refresh are not part of DEV deployment.
Decision: [ADR 0026](../docs/adr/0026-account-billing-and-profile-menu.md).

18 December 2026: DCB-E21 owns direct-card email verification, delivery and suppression. Additive SQLite 017 / PostgreSQL 011 extend the existing direct-card aggregate and add private email verification and outbox/suppression tables. DCB-E18 retains migration, isolation and recovery ownership. Existing purchases under DCB-E10 use the same separate PayPal/Stripe attempts; external gift activity is unconfirmed.

18 December 2026 — ADR 0036 extends #72 and #103–105/#111 with managed owner/developer grants and Billing promotions. SQLite 018 and PostgreSQL 012 add scoped grants and immutable redemption snapshots with fixed original/effective amounts. DCB-E18 retains migration and recovery acceptance. No new payment or identity epic is required.

21 December 2026. DCB-E10 #102 and #103 use SQLite 019 and PostgreSQL 013 to admit the flat $14.99 keepsake price alongside historical orders. Existing snapshot and entitlement records remain authoritative. DCB-E18 retains migration and recovery ownership. See [ADR 0037](../docs/adr/0037-flat-keepsake.md).

21 December 2026. [ADR 0038](../docs/adr/0038-designer-studio.md) adds SQLite 020 and PostgreSQL 014 for DCB-E02 #72 artist grants and DCB-E04 #24, DCB-E12 #77 and DCB-E20 #94 projects, editions, assets and audit history. DCB-E18 retains database isolation, migration and coordinated database and private artwork restore acceptance. Existing customer designs keep their original keys.

27 December 2026. #72 and #77 use the existing artist grant, project and history records for delegated removal and attribution. Include history when restoring Trash. Preserve earlier editions and media for #24 and #94. DCB-E18 retains recovery ownership. No new migration.
