# ADR 0020 — Payment production preparation and activation gates

9 December 2026: [ADR 0024](0024-social-signin-environments.md) records the
owner-approved shared DEV/UAT test Auth exception under Supabase Free and the
requested Facebook provider extension. PROD Auth remains separate; DEV/UAT app
stores, sessions, keys and Stripe sandboxes stay separate. This supersedes older
separate-UAT-Auth instructions only; original domain and release criteria remain.
Provider registrations/real sign-in and hosted read-back are still pending.

8 December: [ADR 0021](0021-payment-environments-and-standalone.md) extends the historical Stripe-only/three-gift standalone scope below to the requested Stripe/PayPal purchase methods and all four external gifts. Provider activation, explicit Send and launch gates remain.

Date: 7 December 2026. Status: owner-requested preparation implemented; hosted acceptance and customer activation pending.

## Decision and scope

The owner requested implementation of step 2 in the PROD payment-provider guide while merchant-account setup proceeds. Integrate ADR 0016's event card/book purchase methods with the existing ADR 0019 PostgreSQL production branch. Preserve its accepted architecture, existing migrations, privacy boundaries and open launch criteria. This extends the earlier sandbox-only restriction to explicitly configured PROD adapters; it does not authorize automatic deployment, real charges or opening customer intake.

Stripe hosts cards and eligible Apple Pay/Google Pay wallets. Amazon Pay is opt-in only after activation in the selected account. US PayPal product purchases use a separate PayPal REST app. DEV/TEST accept only sandbox adapters; PROD requires live mode and HTTPS returns. API and approval hosts are fixed per mode. Exact merchant, item/order/attempt, amount/currency and authoritative notification checks, provider-scoped receipts and stable retry identities remain mandatory. Returns and PayPal approval alone grant nothing; capture is an authorized buyer POST. Refund/dispute revocation cannot be undone by a late completion.

`DCB_LIVE_PAYMENTS_ENABLED=true` is an additional explicit PROD new-purchase gate, separate from customer-intake `DCB_PRODUCTION_DATA_ENABLED` and the existing billing feature switch. Both production gates default closed. Retain merchant credentials while paused so verified callbacks and already approved captures can reconcile. Never paste private provider values into frontend settings, Git or chat.

Standalone SMS-card delivery under ADR 0017 retains its existing Stripe-only checkout. Do not advertise PayPal in that flow. Extending it requires separate implementation/acceptance; this branch prevents shared event PayPal configuration from falsely enabling it. Event gifts retain all four external routes; no integrated gift processor or verified financial gift ledger is introduced.

## Persistence and runtime

SQLite migration 009 adds provider scoping alongside the separately applied 010 standalone migration. PostgreSQL migration 003 adds provider scoping without rewriting applied baselines 001/002. Migration 004 provides composition-layer request quotas in a private platform table: atomic upsert across Worker requests, keyed hashes instead of raw addresses/identifiers and scheduled expiry cleanup. The existing deterministic compiler awaits injected revalidation/limiter calls; one canonical domain implementation remains.

Close each Hyperdrive client on successful, failed and initialization paths. Production billing diagnostics use the existing protected operations endpoint, do not expose credentials/customer content and distinguish configuration from actual payment acceptance. The privileged provisioner grants the new runtime DML permissions; do not give the Worker migration/admin credentials.

## Remaining release gates

Create separate UAT and PROD Supabase projects. The single PROD project supplies Auth and PostgreSQL 17+; UAT Auth stays isolated while its existing SQLite store remains. Configure custom SMTP and identity callbacks, restricted database access/Hyperdrive/private media, protected keys, actual hosted recovery and account/device payment acceptance before activation.

ADR 0019's compatibility limitations remain explicit: canonical typed schema, narrower module privileges/RLS, immutable destination/outbox work, operator MFA/sensitive-action acceptance, deletion/tombstone policy, identity/media recovery, load acceptance and incident/reconciliation ownership are not completed by this preparation. Keep #54/#56/#62–65/#100–106 open. The owner reviews and closes stories manually. Do not call all of PROD step 2 complete or promise lossless/indefinite retention.

See [PROD checklist](../specs/PAYMENT_PROVIDER_SETUP_PROD.md), [Supabase setup](../specs/SUPABASE_UAT_PROD_SETUP.md), [production setup](../specs/PRODUCTION_SETUP.md) and [recovery](../specs/BACKUP_RECOVERY.md).

## Local validation, 7 December 2026

Node 22.22.2 build and planning validation pass. API suite: 160 passing; PostgreSQL suite: 17 passing on a disposable local PostgreSQL 14 compatibility cluster; connected browser suite: 37 passing; UI suite: 14 passing. Worker suite has 11 passing checks plus its corrected native Stripe/PayPal probe passing separately (12 total). The probe fixture was repaired after an integration omission; no provider request was made. Word packages/XML and setup-guide links validate. CI/hosted PostgreSQL 17 and actual merchant/device acceptance remain separate. No customer intake, live purchase, SMTP send or deployment was enabled by these checks.
