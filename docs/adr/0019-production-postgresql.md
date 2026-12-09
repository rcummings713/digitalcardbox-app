# ADR 0019 — Managed PostgreSQL for production application records

**Date:** 5 December 2026. **Status:** Owner decision accepted; implementation
prepared and locally verified; hosted PROD project/schema provisioned on 7 December, runtime/recovery/cutover pending.

## Decision

The owner explicitly chose the original managed PostgreSQL direction over
launching on the implemented SQLite Durable Object store. Use a separate
business-owned Supabase PROD project with PostgreSQL 17+, connected to the
Cloudflare Worker through Hyperdrive using a restricted application role.
Disable Hyperdrive caching. Keep media encrypted in private object storage.
This supersedes ADR 0018's production storage choice; its isolated environments,
key escrow, preservation and owner-controlled production deployment remain.

DEV/TEST retain their existing SQLite namespaces and records. The previous
waiting SQLite production workflow was canceled. Do not rename/delete the old
PROD namespace or replace encryption keys. Missing PostgreSQL configuration
fails closed; there is no runtime fallback or automatic DEV-data copy.

## Implementation and limits

Versioned PostgreSQL SQL maps implemented tables into eight private module
schemas. A deterministic TypeScript AST build transforms the canonical shared
server modules into awaited asynchronous PostgreSQL modules, avoiding a second
hand-maintained set of business rules. Generated files are ignored and rebuilt
for release/tests. Parameterized SQL translation, pinned transaction clients and
short advisory mutation locks preserve the current read/check/write contracts.
Only serialization/deadlock failures are retried; unknown commits are not.

This compatibility stage retains text IDs, numeric boolean checks, some legacy
text/JSON fields and one application DML role. It is not completion of every
typed dictionary, per-module privilege/RLS, domain-event/outbox, erasure,
operator MFA or scaling acceptance criterion in #54/#56/#62–65. Keep them open.
Global short mutation serialization needs load verification and later narrower
aggregate locks. Private schemas are inaccessible to browser roles; mandatory
server ownership/link checks remain in force.

Tests cover real PostgreSQL migrations/privileges, hosted identity, scoped cards,
concurrency/rollback, standalone delivery, verified billing/refunds, encrypted
private artwork, native dump/restore and the native Cloudflare Hyperdrive client.
Local PostgreSQL 14 is used only for disposable compatibility tests; CI uses 17
and the production setup tool requires 17+. No external PROD database is claimed
provisioned by these local tests.

Managed backups, protected independent exports, media/identity recovery,
deletion-aware rehearsal, monitoring and actual provider acceptance remain
launch gates. Recovery has a defined window and possible data-loss interval;
there is no promise of indefinite retention or zero loss.

See [setup](../specs/POSTGRES_PRODUCTION_SETUP.md),
[runtime/schema contracts](../specs/POSTGRES_RUNTIME.md), and
[recovery](../specs/BACKUP_RECOVERY.md).


## 7 December 2026 hosted preparation evidence

Owner requested PROD setup in the existing organization, with a shared TheDigitalCardBox organization name and separate DEV/PROD projects. The plugin created `TheDigitalCardBox PROD` (`zkvccrybafxvnyxuocja`) in `us-east-1` on PostgreSQL 17.12.0.002 after a $0/month quote. Existing DEV remains unchanged. Organization/DEV display-name edits are pending because the plugin has no rename actions.

The initially empty hosted database now has application migrations 1–4 with matching immutable SHA-256 digests, eight private schemas, 41 tables and 51 foreign keys. No customers were seeded; browser roles have no schema usage. Repeatable provisioning pins the artwork helper's search path to `pg_catalog`; actual hosted byte-count queries pass and security advisor checks complete with no findings. Missing FK indexes/load acceptance remain #64 work.

This is Supabase MCP/database preparation, not the completed Cloudflare Hyperdrive/runtime spike or customer release. Runtime credentials and deployment identity, hosted Auth/email/OAuth settings, media, backups/complete recovery, domain connection, owner/provider acceptance and other documented gates remain pending. No existing keys were replaced, intake opened or live payment enabled.


## Hosted Cloudflare progress — 9 December 2026

9 December 2026 Cloudflare PROD preparation: Supabase PostgreSQL remains the application database. Hyperdrive 81941ebdc42b4161848181964247e181 connects as the restricted runtime role with trusted CA, verify-full TLS, query caching disabled and five origin connections; its PROD-only binding awaits reviewed deployment. Owner-activated R2 has private artwork and backup buckets with public access disabled. PostgreSQL 17 tools created an encrypted application-schema export and private R2 ciphertext read-back checksum passed; full managed/media/identity/tombstone recovery and scheduled exports remain open. The Free customer DNS zone now preserves all 19 registrar-export records, including Microsoft 365 and DEV sender DNS. Apex Worker routing and a path/query-preserving www redirect are prepared; assigned nameservers are ashton.ns.cloudflare.com and tegan.ns.cloudflare.com. Registrar change, HTTPS/mail verification, identity/SMS, signed live webhook and real purchase/refund/device acceptance remain pending. Build, PROD types/dry run and nine guard checks pass. Intake/live-payment gates remain closed; no manual PROD deployment or real charge occurred. See STRIPE_ENVIRONMENT_STATUS.md and PRODUCTION_DOMAIN_SETUP.md for exact evidence and remaining acceptance.


## Domain and PROD authentication progress — 9 December 2026

9 December 2026 deployment/authentication progress: DEV and UAT releases passed full CI/deployment and public API checks. PRs 124/125/126 are merged through master 5bc7ac03d2369bd10d5b6436efc98321fd5f8572; PROD deployment retains separate owner approval. The customer zone and TLS certificate are Active, HTTPS returned 200 and the www-only 301 preserved path/query. All 36 retained mail/service DNS answers matched the owner export across both authoritative nameservers. PROD authentication sender auth.thedigitalcardbox.com is verified with sending-only domain-restricted SMTP credentials saved privately; TLS login passed (235), no email sent. The owner confirmed Supabase URL/SMTP saves; password policy/templates and actual inbox/session checks remain separate. Current Resend plan has three domain slots (two used) and 100/day, 3000/month sending limits; no paid upgrade occurred. Application records remain Supabase PostgreSQL, files/backups private R2. Actual deployed Worker/Stripe checks, SMS/full recovery, live webhook and real purchase/refund/device acceptance remain pending; launch switches stay closed. See current setup guides and supabase-prod-smtp-instructions.txt.


## Owner free-tier recovery decision — 9 December 2026

[ADR 0023](0023-free-tier-production-recovery.md) supersedes the paid managed-backup prerequisite for initial PROD verification. The owner declined paid upgrades. Actual guarded PROD deployment/Hyperdrive, four live prices and eight-event webhook settings now verify; hosted Auth URLs/SMTP/templates/password policy are owner-confirmed. A fresh encrypted 41-table PROD export restored on isolated local PostgreSQL 17.12 with matching migrations/identity/key and cleanup; only the separate authenticated free-pilot receipt is recorded, never full recovery approval. Prepare intake/live switches behind that explicit recovery mode for a new reviewed deployment. Real inbox/session/purchase/refund/device acceptance and full Auth/media/erasure/operations coverage remain separate. Twilio is absent; the current predefined-content trial cannot send custom card links. No plan upgrade or real charge occurred.
