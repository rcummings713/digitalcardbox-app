# Production data persistence and recovery

4 December 2026 · existing stories #54/#56/#62–65 remain open.

## Storage and guarantees

The application uses one private, SQLite-backed Durable Object per stable Worker.
DEV's existing namespace/object/key are preserved. TEST and PROD have different
namespaces and object names. Accepted application data is server-persisted;
ordinary deployments, sign-out, browser clearing and event closure do not purge
it. Browser design drafts remain temporary and are not a substitute for a saved
card/event. Supabase Auth is a separate identity service; app snapshots do not
back up that provider's accounts or Stripe/Twilio records.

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
   master/CI/owner approval without deleting or renaming storage. Do not apply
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
