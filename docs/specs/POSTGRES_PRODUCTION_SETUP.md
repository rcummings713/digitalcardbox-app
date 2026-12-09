# Production PostgreSQL setup

<!-- dcb-prod-hosted-progress-2026-12-09 -->
## Current hosted progress — 9 December 2026

Customer domain **thedigitalcardbox.com** is Active on Cloudflare with a valid HTTPS certificate. The assigned nameservers are installed at the registrar. HTTPS returned 200; the www-only 301 preserved the tested path/query. All 18 retained mail/service/verification records matched on both authoritative Cloudflare nameservers (36 answers), preserving Microsoft 365 and DEV sender DNS.

PR #124 is merged to DEV (`6e6b97d14c3101b513750d3c2e77ab976a06ff3d`), and #125 is merged to UAT (`eecf671d81a1416a74fc970f1517eb32db596ed0`). Both full release/deploy pipelines and public API checks passed. PROD promotion #126 passed full CI and is merged to master (`5bc7ac03d2369bd10d5b6436efc98321fd5f8572`); its checked deployment workflow retains owner-only PROD approval. Existing namespaces/keys and closed intake/live-purchase switches remain.

The owner confirmed PROD Supabase Site URL/redirects are saved. Production authentication sender **auth.thedigitalcardbox.com** is verified in Resend (US East, sending enabled, receiving/click/open tracking disabled). Four additive sender records are verified; no existing root/DEV mail records changed. The domain-restricted sending-only key is saved outside Git in an owner-only file; verified TLS SMTP authentication passed (235), with no email sent. The owner confirmed PROD Supabase custom SMTP is saved; the [private SMTP instructions](../email-templates/supabase-prod-smtp-instructions.txt) remain available for reference. The current plan allows three domains (two used), 100 emails/day and 3,000/month; no plan upgrade was made.

PROD application deployment/actual Hyperdrive Worker spike, password-policy/template/inbox acceptance, managed/independent scheduled backup and complete recovery, SMS, live webhook/runtime-key validation and real purchase/refund/device acceptance remain pending. No recovery timestamp was fabricated, real charge made or manual PROD code deployment performed. PostgreSQL remains the Supabase database; R2 holds encrypted files/backups.
<!-- /dcb-prod-hosted-progress-2026-12-09 -->

5 December 2026 · [ADR 0019](../adr/0019-production-postgresql.md).

This prepares the production database. It does not enable customer intake,
replace DEV/TEST, delete the old Cloudflare store, or finish the other production
acceptance gates. Never send passwords, API secrets or credential-bearing URLs
through chat, issues, commits or screenshots.


## Hosted preparation status — 7 December 2026

`TheDigitalCardBox PROD` now exists at `https://zkvccrybafxvnyxuocja.supabase.co` in `us-east-1`, healthy on PostgreSQL 17.12.0.002. The existing DEV project is unchanged. Supabase quoted $0/month for creation on the Free plan; managed production recovery/availability acceptance remains pending.

The four repository migrations were installed through Supabase MCP into the initially empty application database. The application ledger contains the exact original file SHA-256 digests; Supabase's own migration journal additionally records the invocation envelopes and repeatable helper-function hardening. Eight private schemas, 41 tables and 51 FKs are verified; browser roles have no schema access and no customers were seeded. Applied baseline files remain immutable.

The artwork helper's fixed `pg_catalog` search path is repeated by `provisionRuntime` and verified against inline/object-reference byte counts. The final security advisor has no findings. Informational missing-FK-index/load work remains under #64; no indexes were dropped from the new database.

**9 December update:** private `postgres.json` is configured and the restricted runtime role and deployment identity are installed. All five immutable migration digests were verified. An actual `dcb_runtime` connection passed with TLS certificate/hostname verification using the official Supabase CA. It can read migration history but cannot change migrations, forge recovery metadata, delete audit history or update provider-event history. Browser roles retain zero private-schema access; the security advisor reports no findings. Existing encryption/recovery keys were preserved. Do not rerun `configure` over this file, reset passwords or manufacture a recovery receipt.

**9 December Cloudflare update:** Hyperdrive `digitalcardbox-prod-postgres` (`81941ebdc42b4161848181964247e181`) now connects to this Supabase PostgreSQL origin as `dcb_runtime`. Its trusted CA is `90deed5a-8a11-4f2b-9b5d-ecb79bcf16c1`, TLS is `verify-full`, query caching is disabled and the origin connection limit is five. The PROD-only binding is prepared in `wrangler.jsonc`; the actual deployed Worker connection still requires the reviewed release. The owner activated R2; private `digitalcardbox-prod-media` and `digitalcardbox-prod-backups` exist with public domains disabled and no stored-object deletion lifecycle rule. R2 is file/object storage, not a replacement database. PostgreSQL remains hosted by Supabase.

Auth URL/email/OAuth configuration, complete recovery and approved cutover remain pending. See [the current Supabase setup record](SUPABASE_UAT_PROD_SETUP.md).

## Payment schema update — 8 December 2026

Repository migration **005** is now applied and verified on PROD, with SHA-256
`d0e9a25d44042161d38591e505c822e534a2ab84707b99b01602787a343c9bbe`.
It permits standalone Stripe/PayPal attempts without changing the four baseline
migrations or existing records. The application ledger now contains versions
1–5; the provider constraint allows only `stripe`/`paypal`, standalone orders
remain empty, browser schema grants remain zero and Supabase’s completed
security check reports no findings. No runtime credentials, account activation,
customer intake or deployments were enabled by this schema change.

## 1. Create the business-owned project

Follow [Create the PROD project](POSTGRES_PROD_PROJECT_SETUP.md). Send the
developer only its **Project URL**. The existing `khisehiglabbldatbmpl` project
is DEV and is explicitly rejected for PROD. Keep the production database
password in the business password manager. Select a production backup plan and
confirm its current recovery window with Supabase; a free project is not the
production recovery plan.

## 2. Prepare private credentials locally

Use the reviewed release checkout, Node 22+, `npm ci`, and PostgreSQL 17+
client tools. In Supabase **Connect**, choose the direct PostgreSQL connection
on port **5432**. On a network without IPv6, use the **session pooler** on 5432
for this local migration tool. Do not use the transaction pooler on 6543.
Paste the exported connection URI into the hidden prompt. You can keep
`[YOUR-DATABASE-PASSWORD]` or `[YOUR-PASSWORD]` in that URI: the script then asks
for the raw database password in a second hidden prompt and percent-encodes
special characters automatically. Do not manually encode the password for that
second prompt. A URI already containing a correctly encoded password is also
accepted. If TLS needs a project CA, download it from the project's database
settings; use `--ca-file /absolute/path/to/prod-ca.crt`. Never disable TLS
certificate verification.

The existing production encryption/recovery keys must remain unchanged. Their
owner-only file is outside Git at
`~/Library/Application Support/TheDigitalCardBox/production-recovery/keys.env`.
Keep a separately secured business recovery copy. Do not regenerate keys when
restarting setup or deploys. The tool refuses missing keys and overwriting its
private configuration.

```sh
node scripts/postgres-admin.mjs configure --project-url https://YOUR_PROJECT_REF.supabase.co --environment prod
node scripts/postgres-admin.mjs migrate
node scripts/postgres-admin.mjs status
```

The first command asks for the administrator connection URL in a **hidden
terminal prompt**, then privately asks for the password if the URI has a
placeholder or no password. Neither input is echoed, empty/unresolved passwords
are rejected and significant password characters are preserved. It writes a
0600 private `postgres.json` beside `keys.env` and refuses to overwrite an
existing file.
The migration creates private module schemas, verifies immutable migration
digests, pins the project/environment/key fingerprint and installs `dcb_runtime`
with its independently generated password. No test hosts/events are seeded.
The Worker never receives the database administrator password or Supabase
secret/service-role key. Repeat migration is safe; changing an applied migration
or reusing the database with a different field key is refused.

## 3. Connect Cloudflare Hyperdrive

In the business Cloudflare account, open **Hyperdrive → Create configuration**.
Name it `digitalcardbox-prod-postgres`. Privately use the
`runtimeHyperdriveUrl` from `postgres.json`: direct host
`db.YOUR_PROJECT_REF.supabase.co`, port 5432, database `postgres`, username
`dcb_runtime`, and its runtime password. Configure TLS `verify-full` with the
project's downloaded CA and matching database hostname; follow
[Cloudflare certificate setup](https://developers.cloudflare.com/hyperdrive/configuration/tls-ssl-certificates-for-hyperdrive/).
Do not disable certificate verification or use the project administrator login.

**Disable query caching** in this Hyperdrive configuration. Private records,
delivery statuses and payment reconciliation require current reads; writes do
not automatically invalidate Hyperdrive's default cache. The adapter also puts a
real `CURRENT_TIMESTAMP` expression in private reads to make them uncacheable.
See [Cloudflare caching](https://developers.cloudflare.com/hyperdrive/concepts/query-caching/).

Send the developer the Hyperdrive **configuration ID only**. It is a binding ID,
not a password. Add it under `env.prod` in `wrangler.jsonc` through review:

```json
"hyperdrive": [{ "binding": "HYPERDRIVE", "id": "81941ebdc42b4161848181964247e181" }]
```

Do not add a credential-bearing `localConnectionString` to tracked configuration.
The production code requires `DCB_STORAGE_DRIVER=postgres`; missing or failed
PostgreSQL configuration cannot silently fall back to a new SQLite database.

## 4. Enable private artwork storage

Activate R2 in the business Cloudflare account, reviewing its billing terms.
Create **`digitalcardbox-prod-media`**. Keep `r2.dev` and public domains disabled;
do not add automatic deletion rules. The tracked PROD `MEDIA` binding uses this
name. Artwork is encrypted with a domain-separated key derived from the stable
field key, then stored as private objects; PostgreSQL stores a bounded reference
and byte count. Back up the objects and matching keys independently. The old
`digitalcardbox-prod-backups` bucket/DO namespaces remain recovery assets and
must not be deleted as part of this migration.

## 5. Configure production identity and providers

Follow the authentication, email, Google/Apple, live checkout, SMS and optional
AI sections of [Production setup](PRODUCTION_SETUP.md). Use this same new PROD
Supabase project for `SUPABASE_URL` and its **publishable** key. Set values as
Worker Secrets; do not put credentials in frontend build variables. Keep DEV
and TEST identities, Stripe test prices and SMS preview data separate.

## 6. Back up and rehearse recovery

Choose a private archive path outside Git. With matching PostgreSQL client tools
on PATH (or `--pg-bin /absolute/path/to/postgresql/bin`):

```sh
node scripts/postgres-admin.mjs backup --output /absolute/private/path/prod-export.dcbpg
```

This streams a custom-format `pg_dump` of the eight application schemas through
authenticated encryption. It does not load the database into Worker memory and
has no old 24 MiB snapshot cap. It does not back up Supabase-managed Auth accounts
or the contents of R2. Schedule protected exports from a controlled maintenance
runner and alert on failures; a laptop that might be asleep is insufficient.
Also configure and verify the provider's managed backups/PITR.

Create a **different empty Supabase project** for a drill. Configure its own
private file using `configure --project-url ... --environment prod --config-file
/absolute/private/drill.json`, with the same escrowed recovery keys. Then:

```sh
node scripts/postgres-admin.mjs drill --archive /absolute/private/path/prod-export.dcbpg --target-config /absolute/private/drill.json
```

The tool refuses the source project and a target containing application schemas.
It authenticates the entire archive before executing restored SQL, quarantines
the restored copy, checks record counts/key/identity metadata, writes a private
receipt, then removes only its restored application schemas. The drill project
must never have a customer Worker/Hyperdrive binding. Its cleanup does not delete
the managed Auth schema or unrelated schemas. Retain the receipt securely.

This is a **database** drill. A complete launch drill must additionally verify
private media, managed identity recovery, provider reconciliation and deletion
tombstone replay. The receipt deliberately leaves those checks incomplete; it
does not automatically approve launch. See [Recovery](BACKUP_RECOVERY.md).

## 7. Reviewed cutover

Inventory the old production namespace before choosing a fresh database. Never
copy DEV/TEST customers into PROD or delete accepted production records. If any
real legacy production records exist, stop cutover and perform a reviewed,
encrypted export/import with ID, key, identity, relationship, count and media
verification. An automatic legacy-data importer is not part of this release.

Keep `DCB_PRODUCTION_DATA_ENABLED` unset until those checks and the remaining
production gates in [Production setup](PRODUCTION_SETUP.md) pass. The runtime
also requires a `recovery_verified_at` deployment record no older than 31 days;
only the trusted maintainer records it after the complete recovery acceptance,
using the administrator connection. Do not set it merely to bypass the gate.
Signed payment/SMS callbacks remain supported during an intake pause.

Deploy through the normal master workflow and the owner's PROD approval.
Smoke-test real confirmation/login, host setup, private guest submission,
standalone text-card receipt, premium checkout settlement and refund. Verify
saved records after logout, a fresh browser and a redeploy. Keep all project
stories OPEN/In Progress for the owner's review. Existing namespaces, keys and
backups remain intact; switching to an empty old database is not a rollback.


### Current PROD session-pooler handoff

The owner supplied this valid port-5432 template for the correct PROD project:

```text
postgresql://postgres.zkvccrybafxvnyxuocja:[YOUR-DATABASE-PASSWORD]@aws-2-us-east-1.pooler.supabase.com:5432/postgres
```

After `configure`, paste that exact template at the first hidden prompt. Enter the actual PROD database password, unencoded, only at the second hidden prompt. This is the project database password; credentials stay outside chat, Git and screenshots. The optional `npx skills add supabase/agent-skills` instruction is unnecessary here because the Supabase tools/skill are already available. No database connection, role creation or migration is performed by `configure` alone.

That handoff is now complete. The initial certificate-trust error was resolved by obtaining the [official Supabase CA](https://supabase.com/docs/guides/integrations/build-a-supabase-oauth-integration/database-token-access-for-trusted-partners#step-4-connect), saving it privately beside the existing configuration, and adding only `caFile`; all other configuration fields and private permissions were preserved. TLS verification remains enabled. Cloudflare certificate upload, Hyperdrive creation and private R2 provisioning are complete. PostgreSQL 17 client tools produced an actual encrypted application-schema export; upload to the private backup bucket and downloaded ciphertext SHA-256 verification passed. The source archive and private receipt remain outside Git. This does not establish full recovery, managed Auth/media/tombstone recovery or scheduled independent exports. No customer intake, recovery approval or PROD application deployment was enabled.
