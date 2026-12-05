# ADR 0018 — Connected environments and guarded production persistence

5 December 2026: **Production storage choice superseded by [ADR 0019](0019-production-postgresql.md)** at the owner’s explicit request. The waiting SQLite PROD workflow was canceled. Environment isolation, key/namespace preservation and owner-controlled deployment still apply. DEV/TEST keep their implemented SQLite stores. Historical snapshot mechanisms below are not the new PostgreSQL PROD backup service.

**Date:** 4 December 2026. **Status:** Implemented for release preparation;
production customer intake remains configuration- and acceptance-gated.

## Context

The owner requested promotion of the completed standalone-card work to DEV,
TEST and PROD, production setup instructions, and persistent customer data.
DEV already uses SQLite-backed Cloudflare Durable Objects and Supabase Auth.
TEST and PROD previously served a static browser-review build. Another session's
uncommitted payment-wallet work is excluded from this release.

ADR 0005 selected PostgreSQL before the working backend existed. For this
bounded release, retain the implemented relational Durable Object adapter rather
than rewrite its synchronous repository/transactions during deployment. This is
an engineering choice under the current deployment request, not a claim that the
owner approved a PostgreSQL migration or that #63–65's original criteria passed.
PostgreSQL remains a future migration option if capacity or access-policy needs
justify it. This supersedes ADRs 0001/0005 only for this guarded release's runtime
and storage choice; domain authorization, ownership and recovery contracts remain.

## Decision

- React/Vite assets and the API run in the existing environment-specific Workers.
  All CI builds use the connected frontend. Branch/owner approval rules in ADR
  0006 stay intact; CI and npm pin Wrangler 4.171.0.
- Keep DEV's namespace, `ReviewStore` class, migration tags, encryption key and
  **`shared-review-v1`** object identity unchanged. TEST uses its own namespace and
  `shared-test-v1`; PROD uses its own namespace and `shared-production-v1`.
  Updating code does not reset those stores. Do not delete/recreate namespaces,
  rename the class/object, or use a preview as production storage.
- Production never seeds example accounts/events or accepts review-session
  creation. Registered hosts use a separate verified-email Supabase project;
  configuring the known DEV issuer in PROD is rejected. The seeded operator API
  is disabled in PROD. Initial operations use owner-controlled, MFA-protected
  provider consoles plus a separate machine credential for recovery diagnostics.
- Production's 256-bit field key lives in a Worker Secret, not alongside records.
  Persist a key fingerprint and refuse a different key. No new random fallback
  key is generated for PROD. Version-one keys must be escrowed; replacement/key
  rotation needs a separate versioned migration, never an in-place overwrite.
- Hourly backups capture a transactionally consistent full application schema
  and rows, including private binary artwork and Billing/SMS history. AES-256-GCM
  encrypts them with a separate backup key before private R2 storage. Environment
  binding/authentication reject cross-environment and tampered files. Native
  Cloudflare PITR is an additional recovery path, not the only backup.
- A separate `RecoveryProbe` namespace restores and checks authenticated schema,
  row counts, unique/FK constraints and the field-key fingerprint. It has no
  customer endpoint, provider dispatch or alarm. It clears its temporary copy
  after verification and cannot replace the active store. Runtime metadata is
  excluded from snapshots; SQL and external-key availability are checked together.
- PROD intake stays unavailable until keys, backup binding, isolated managed
  auth and `DCB_PRODUCTION_DATA_ENABLED=true` are present. New mutations also need
  a successful recovery rehearsal and a backup less than 75 minutes old, with no
  outstanding backup failure. Reads and signed settlement/status callbacks are
  preserved during a backup-related write pause. A launch pause does not discard
  already-issued signed payment/SMS callbacks when storage keys remain available.
- A new, explicit `STRIPE_MODE=live` is honored only in PROD. Other environments
  reject live keys, prices, sessions and events. All live settlement checks match
  the selected mode in addition to existing signature/order/amount/price checks.
  Product prices remain $4.99/$15/$30/$79. External gift funds stay with their
  payment services; no gift custody or integrated transfer is introduced.

## Limits and outstanding acceptance

This initial full-snapshot implementation caps each unencrypted backup at 24 MiB
to bound Worker memory. It fails without deleting records; production pauses new
mutations on failure. Monitor at 16 MiB and extend/chunk the backup/media adapter
before growing beyond the pilot. R2 has no automatic deletion policy here.
Cloudflare account loss still requires independently retained backups and keys.
No zero-loss, unlimited-capacity or indefinite-provider-availability guarantee is
made. Restore rehearsal is isolated, not an automatic in-place disaster recovery.

The original production security gates are not silently closed. Immutable route
history/durable change alerts, approved erasure/retention and tombstone recovery,
provider-native sensitive-action step-up, production private-photo/export scope,
actual identity/provider acceptance and operational response need owner review
and their existing stories. Named in-app operators remain unavailable until an
MFA implementation replaces seeded DEV access. The setup guide lists these
separately from secrets the owner can configure. Do not enable public intake
merely because the website deployment is green.

See [production setup](../specs/PRODUCTION_SETUP.md),
[recovery](../specs/BACKUP_RECOVERY.md), and
[ADR 0006](0006-deployment-environments.md).
