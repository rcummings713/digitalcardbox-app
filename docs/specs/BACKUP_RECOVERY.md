# Production persistence and recovery

**Deployment policy — 12 December 2026:** at the owner's explicit request,
checked `master` builds now deploy to PROD automatically, with no required
reviewer step. [ADR 0006](../adr/0006-deployment-environments.md) supersedes older
per-deployment approval references. Master PR/Build checks, the master-only
PROD environment rule, separate credentials/data, and feature/provider/recovery
acceptance remain required. Restore deployment reviewers only on a later owner
request.


5 December 2026 · [ADR 0019](../adr/0019-production-postgresql.md). Stories
#54/#56/#62–65 remain open; the owner reviews/closes them.

## Free-tier application recovery

9 December owner decision: keep Supabase **Free**, with no paid backup/PITR
upgrade or extra hosted drill project. [ADR 0023](../adr/0023-free-tier-production-recovery.md)
supersedes the managed-plan prerequisite below for the initial verification
stage. The existing default `managed` profile is unchanged. This does not claim
the full identity/media/erasure acceptance or indefinite Free availability.

Use a private directory outside Git (0700) and existing external keys/config
(0600). PostgreSQL tools/server must match the hosted patch release or be newer;
the first 17.11 rehearsal rejected PROD 17.12's `pg_attver` metadata. Updating
the free local tools to **17.12** resolved it without stripping SQL or weakening
restore errors. The server is temporary, socket-only and never started as a
login/background service. From the reviewed checkout with Node 22:

```sh
node scripts/postgres-admin.mjs backup --pg-bin /opt/homebrew/opt/postgresql@17/bin
node scripts/postgres-admin.mjs local-drill --archive /absolute/private/export.dcbpg --manifest /absolute/private/export.dcbpg.manifest.json --pg-bin /opt/homebrew/opt/postgresql@17/bin --record-pilot true
```

Use the exact archive and manifest paths printed by `backup` in the second
command. Both files are private and immutable at publication. The export and
all-table counts use the same repeatable-read PostgreSQL snapshot; existing
backup paths are refused and never deleted on a failed retry. The manifest
contains counts/identity/digests, not customer content. A rehearsal accepts only
a fresh manifest (24 hours), authenticates the entire AES-GCM archive before
executing SQL, restores into its own disposable empty local PG17 cluster, checks
all counts/migrations/project/key metadata, quarantines the copy, then stops and
removes only that cluster. Native errors may create an owner-only diagnostic
file beside the private config; never publish that file. No DEV/UAT/PROD data is
restored, erased or paused.

Only after success does `--record-pilot true` record a receipt by schema manifest
in `platform.deployment_metadata` through the private admin connection. The
existing `pilot_recovery_receipt` entry can continue serving the previous Worker
during cutover. Its separate HMAC binds scope, timestamp, project URL, key fingerprint,
migration manifest and archive/count digests using the existing independent
backup key. The restricted Worker cannot forge/update deployment metadata.
`DCB_RECOVERY_PROFILE=free_pilot` requires that proof within 31 days and rejects
unknown profiles, wrong projects/keys/migrations, tampering and future/stale
timestamps. Full `recovery_verified_at` is untouched. Other intake/live switches
and normal owner-reviewed release controls still apply. Callbacks retain their
signature/mode verification during a recovery pause.

Before advancing an existing production schema, run the local drill with
`--rehearse-upgrade true` from the candidate checkout and pass the current
encrypted archive and manifest. It accepts an exact prefix of the candidate's
immutable migrations, applies the remaining migrations in the disposable
restore and verifies the old application table counts. The rehearsal produces
no pilot receipt. After an actual migration, take a fresh archive and run the
standard drill against that schema to record its receipt before deployment.

**Actual evidence:** encrypted export `postgres-2026-12-09T16-05-45.290Z.dcbpg`
restored on local PostgreSQL 17.12; all **41** application table counts, five
immutable migrations and source identity/key matched. The local cluster was
removed and a private authenticated receipt recorded. The encrypted archive was
uploaded to the existing private R2 backup bucket; downloaded ciphertext
SHA-256 matched the local export. Nonempty application
record/constraint/sequence restore is independently covered by native fixture
tests; the fresh PROD data set is not represented as a populated customer test.

Keep encrypted exports locally and in the existing private R2 backup bucket;
download and compare ciphertext SHA-256 after upload. Escrow keys separately.
Take exports before/after each controlled PROD session, migration and first real
payment/refund acceptance. This cadence is **manual**, not a scheduled monitored
service; recovery point equals the last successful export and no measured full
RTO is claimed. Auth accounts/sessions, artwork bytes, external provider history
and post-export erasure replay require separate recovery work before any real
disaster cutover. Do not reopen a historical copy without those checks. The
original #51/#56/#62–65 acceptance remains open for owner review. Paid upgrades
and backup automation are deferred decisions, not purchased by this change.

## Current production choice

PROD application records use a separately provisioned managed PostgreSQL project
through Hyperdrive; private artwork is encrypted in R2. DEV/TEST retain SQLite.
The prepared code is locally verified, not evidence that an external PROD
project, backup plan or full disaster procedure is already configured.

Normal deployments, logout and browser clearing do not delete saved server
records. Drafts stored only in a browser are temporary. Event closure does not
purge cards. Retention, explicit erasure, provider failure, compromised credentials
and operator mistakes still require policies and recovery controls. There is no
promise of indefinite retention, zero downtime or zero data loss.

## Full recovery layers (managed profile)

- For the later managed profile, use a production managed-backup/PITR plan. Record its actual retention, restore
  window, recovery point objective and recovery time objective; verify provider
  restore access and alerting. Do not rely on a paused/free project or assume
  backups include object files. [Supabase backups](https://supabase.com/docs/guides/platform/backups).
- Run protected independent native exports of all eight private app schemas.
  `scripts/postgres-admin.mjs backup` streams a custom pg_dump through AES-GCM
  using an independent escrowed backup key. Keep exports outside Git and outside
  the only production account; monitor scheduled completion/failures. The tool
  does not schedule itself or automatically upload an independent copy.
- Back up private R2 objects and verify references, hashes and decryption with the
  matching stable data key. Object versioning/retention policies need deliberate
  configuration. The database archive contains references, not image bytes.
- Recover Supabase-managed Auth separately using the provider's supported backup
  process. The app export excludes managed auth/system schemas. Restoring into a
  different project is quarantined; do not link customers by matching email or
  point a live Worker at it before identity/session verification.
- Reconcile Stripe/Twilio provider history after a recovery point, preserve event
  IDs/idempotency, and resolve queued/ambiguous sends before resuming delivery.
- Approve retention and replay deletion tombstones before reopening recovered
  data. This workflow is still acceptance work; do not claim an erasure-aware
  production recovery drill has passed from the database-only drill.

## Database drill and launch acceptance

Follow [exact commands and private setup](POSTGRES_PRODUCTION_SETUP.md). The
native drill refuses the source/nonempty targets, authenticates the entire
archive before restore, checks identity/field-key fingerprints and counts,
quarantines the copy and removes only restored application schemas afterward.
Its private receipt explicitly leaves media and erasure acceptance incomplete.
It is not an automatic live restore. Test wrong keys and corrupted archives;
never use unverified decrypted SQL. Maintenance requires separately held private
administrator access; the Worker cannot run DDL or rewrite deployment metadata.

A complete approved drill includes managed identity, private media, deletion
replay, provider reconciliation and an observed redeploy/private retrieval.
Only afterward may a trusted maintainer record `recovery_verified_at` in
`platform.deployment_metadata` through the private admin connection. The Worker
requires it within 31 days for customer API access; monitor and repeat acceptance
before expiry. The database-only tool deliberately does not set it. Managed and
independent backup monitoring remains an operational requirement, not a guarantee
provided by this timestamp. Pausing customer intake preserves verified callbacks.

Never delete legacy namespaces/classes, snapshots, encryption keys or R2 objects
as part of cutover. If production already holds accepted records, a verified
migration is required before switching storage. Code rollback cannot restore
records written to another database. Record inventory and reconciliation before
changing any binding.

## Preserved SQLite recovery implementation

The following describes the prior ADR 0018 implementation retained in source and
old namespaces for recovery/DEV/TEST compatibility. It is **not** the PostgreSQL
PROD backup service or evidence that DEV/TEST R2 backup bindings are configured.
PROD Worker backup/drill endpoints are replaced by the native PostgreSQL tool.

Cloudflare documents [30-day PITR](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/)
for SQLite Durable Objects. The application additionally writes authenticated,
encrypted full SQL snapshots to private R2, independently of the live namespace.
PITR does not replace a copy outside that namespace/account or key escrow. No
database/cloud provider can guarantee that data will never be lost.

## Routine backup and monitoring

- PROD's cron at minute 7 each hour captures application schema, indexes, rows,
  binary artwork, consent, customer/contact snapshots and purchase/SMS history in
  one consistent SQL transaction. Runtime-internal metadata is excluded.
- AES-256-GCM uses a separate 256-bit backup secret and environment-bound
  authentication. R2 is private and receives encrypted bytes only. The app exposes
  no public backup download/list/delete route. Snapshot names are immutable UUIDs.
- The initial full snapshot is limited to **24 MiB plaintext**. Monitor before
  **16 MiB** encrypted size; extend/chunk the adapter or move retained media before
  expansion. A limit/storage failure does not truncate/delete customer records;
  it records failure and pauses new production mutations.
- Monitor `storage-operations.mjs prod status` and Cloudflare scheduled events.
  A backup older than 75 minutes, any backup failure, or missing initial recovery
  rehearsal blocks new mutations. Existing reads and signed provider settlement/
  delivery callbacks remain available while backup-related mutations are paused.
- Run `backup`, `drill`, `status` after deployment, before migration, and monthly.
  A drill decrypts the last backup into an isolated `RecoveryProbe`, checks schema,
  FK/unique constraints, exact row counts and external field-key fingerprint,
  then clears its temporary data. It never switches customer traffic or dispatches
  billing/SMS work. Record the backup key, row/table counts, commit and date.
- Configure provider monitoring/usage alerts and test notification delivery. A
  cron definition alone does not prove that an alert exists or reaches an owner.

Initial recovery objectives: Cloudflare PITR for recent damage, plus hourly R2
snapshots (up to about one hour of changes at risk if the namespace is lost).
Target a four-hour supervised recovery during the pilot, subject to a measured
real-provider disaster exercise; this is an objective, not an achieved SLA.

## Independent copies and key preservation

Store the field key, backup key and operations token in the business's password
manager and an independently protected recovery location. The initial Mac file
is in `~/Library/Application Support/TheDigitalCardBox/production-recovery/keys.env`
with mode 600. Do not rely on a temporary directory or a single laptop. Never
overwrite either encryption key as a routine rotation; versioned re-encryption
and backward-readable backups need a reviewed migration first.

At least weekly, download encrypted `.dcb` backup objects to independently
protected storage using the owner's MFA-controlled Cloudflare account. For one
known object, from a private directory:

```bash
npx wrangler r2 object get digitalcardbox-prod-backups/prod/<exact-backup-name>.dcb --remote --file ./production-backup.dcb
```

Use the exact key from the private `status` result. Do not publish/unprotect the
bucket. R2's account is not independent of a Cloudflare-wide account incident.
Escrow keys separately from backup files. There is no automatic off-account
replication in this initial implementation.

## Disaster procedure — supervised, not a public restore button

1. Pause new intake (`DCB_PRODUCTION_DATA_ENABLED=false`) while retaining data,
   namespaces, encryption keys and signed callback configuration. Preserve the
   damaged store and take a current backup if possible. Record time/commit,
   latest successful backup/bookmark and incident scope without private payloads.
2. Determine whether code rollback alone fixes the issue. Roll back code through
   the checked master/CI deployment path without deleting or renaming storage. Do not apply
   destructive down migrations to customer records.
3. For data damage, select a pre-incident Cloudflare PITR bookmark within its
   recovery window or a verified encrypted snapshot. The ordinary `drill` tests
   only the latest R2 snapshot; a selected historical in-place recovery needs a
   reviewed incident-specific tool/change. No public endpoint can rewind PROD.
4. Restore into an isolated candidate first, using the matching external keys.
   Verify migration versions, relational constraints, retained note/artwork and
   consent/moderation; compare expected counts and specific owner-authorized
   samples. Block billing, emails, texts and customer traffic in the candidate.
5. **Reapply all post-backup erasure/revocation/moderation evidence before access**.
   The initial release does not yet implement a complete deletion-tombstone
   registry/replay. #56 owns that prerequisite and the approved erasure runbook.
   A successful generic snapshot drill is not evidence of deletion-aware recovery.
6. Reconcile Stripe paid/refunded/disputed outcomes after the recovery point and
   ensure no entitlement is re-granted incorrectly. Quarantine restored pending/
   sending SMS work; compare provider records before retrying to avoid duplicate
   texts. Restoring a database does not reverse real payments or recall messages.
7. Only after those checks, a reviewed operator change may restore the stable
   production identity/traffic. Take a fresh backup, run the isolated drill, test
   host/guest/cross-account access, then re-enable intake and monitor callbacks.
   Record the actual recovery point/time and follow-up work in #56.

Never reset/reseed the active store, rotate a key to bypass a decryption error,
or delete a namespace to fix a deployment. Escalate capacity/restore failures
without erasing the original data.

## Retention and deletion

No automatic accepted-card/event deletion or R2 lifecycle deletion is introduced.
Session/studio cleanup may remove expired, unreferenced temporary records but
must retain accepted artwork and content. Owner-approved retention periods and
privacy-erasure/tombstone procedures remain release gates; indefinite marketing
claims are not a retention policy. Before public intake, define how erased content
ages out of backups and how restorations reapply those decisions while preserving
the minimal financial records the business actually needs. Do not invent a legal
retention period for external unverified gifts.
