# PostgreSQL compatibility runtime and schema

5 December 2026 · [ADR 0019](../adr/0019-production-postgresql.md).

`server/postgres/migrations` is the installed schema authority for the prepared
PostgreSQL runtime. `tables.mjs` maps 38 implemented logical tables into private
schemas: `identity` (customer/auth/session records), `events` (events/share
links), `cards` (submissions, drafts, studio and standalone cards), `ai` (requests
and usage), `gifts` (external routes/intents), `book` (snapshots/entries),
`billing` (orders/attempts/refunds/provider events) and `platform` (flags, audit,
feedback, delivery outbox and migration/deployment metadata). There are **eight**
schema namespaces; the application dump includes all eight. The SQL and mapping
list individual columns, checks, indexes and foreign keys. No runtime DDL or
production seed accounts/events are permitted.

The baseline is generated once from an empty synthetic current SQLite schema,
then reviewed and committed. Never regenerate/edit a migration after deployment:
the ledger and runtime manifest verify SHA-256 digests. Add a new SQL migration
instead. The independent PostgreSQL version series does not renumber deployed
SQLite migrations or consume the other session's reserved SQLite migration 009.

Compatibility differences from the aspirational dictionary in DATA_MODEL:
identifiers remain TEXT for existing references; boolean columns use BIGINT
with 0/1 checks; money uses integral minor units; standard timestamps are
TIMESTAMPTZ, but event date remains legacy text so undated events are representable.
Existing encrypted text/JSON payloads remain compatible. A generated identity
`rowid` preserves ordering and positional inserts. Email uniqueness has a
case-folded unique index. Native dump/restore verifies records, FK rejection and
sequence continuation. These are deliberate transitional contracts, not claims
that the complete original normalized model has shipped.

`build-postgres-runtime.mjs` uses TypeScript syntax trees and a dependency graph
to await SQL-dependent methods, getters and array callbacks in the canonical
services/HTTP/repository modules. Relative static/dynamic imports are relocated;
constructors cannot run SQLite DDL or seed data. Generated output lives in ignored
`server/postgres-runtime/`. Build/tests regenerate it. Business-rule edits belong
in the canonical modules and need both SQLite and PostgreSQL regression checks.
Every canonical schema change, including the separate payment session's reserved
SQLite migration 009, needs a companion PostgreSQL migration and workflow checks.
A real-database contract test rejects missing table/column counterparts.

`PostgresDatabase` binds nested transactions to one client with AsyncLocalStorage.
A short transaction-scoped advisory lock serializes current read/check/write
mutations. Serialization/deadlock errors get at most three attempts; network or
ambiguous-commit failures do not. Vendor calls and artwork uploads happen outside
SQL transactions. SQL parameters remain bound; only fixed table identifiers are
rewritten. BIGINT/integral NUMERIC results reject unsafe JavaScript integer values.
Private reads use a real stable timestamp expression, and Hyperdrive caching must
also be disabled. One request owns one pg client; Hyperdrive supplies pooling and
cleans request-scoped connections.

The application role has no superuser, database/role creation, schema creation,
inherited membership or RLS-bypass rights. Runtime writes to migration/deployment
metadata and audit/provider-event rewrites are revoked. Browser `anon` and
`authenticated` roles cannot access private schemas. Current tenant isolation is
enforced by the shared server authorization code; actor RLS and fully separated
per-module DML roles are still acceptance work. External keys, project identity,
migration digests and runtime role are checked before service. Production review
accounts are disabled. Quarantined restores cannot serve customer requests.

Private WebP artwork is AES-GCM encrypted in R2, with environment/path AAD,
hash/size checks and a domain-separated key derived from the field key. PostgreSQL
keeps a short reference and original byte count so existing quotas remain valid.
Legacy inline images are refused until a verified migration. Failed database
claims can leave encrypted orphan objects; retention-aware cleanup is future
work and must not delete accepted artwork. Media objects and managed Auth need
their own backup/recovery verification.
