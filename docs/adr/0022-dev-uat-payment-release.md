# ADR 0022 — Promote payment services through DEV and UAT

Date: 8 December 2026. Status: DEV/UAT released and hosted card payment/refund acceptance verified; remaining provider/device/PROD gates open.

## Decision

After the UAT Stripe key/webhook setup, the owner instructed the agent to proceed with the next items, including release of the prepared payment methods. Promote the reviewed PostgreSQL preparation dependency (#120) and payment package (#121) into DEV, then promote the checked DEV source to UAT/TEST through the existing GitHub Actions routes. This authorizes DEV/UAT integration testing; it does not open PROD customer intake or authorize live charges. Keep master and production account/data gates unchanged.

The payment branch is stacked on the PostgreSQL preparation branch. Its guarded production modules are a build dependency, while DEV/UAT continue using their existing SQLite Durable Object names/namespaces/field keys. No PostgreSQL data cutover, namespace reset, key rotation or real SMS activation accompanies this release. SQLite 009/011 retain existing purchase/receipt/ciphertext/refund references; the preservation, authorization, event-window, destination-version, switch and unconfirmed-gift checks remain required before merge.

## Deployment-job fix

The earlier PostgreSQL DEV preview failed because its separate deployment job downloaded only the frontend artifact and lacked ignored generated `server/postgres-runtime` modules. Fix the deployment job to select Node 22, install locked dependencies and run `npm run build:backend` from the same checked commit before Wrangler packages the Worker. Retain the already-tested frontend artifact and existing worker-specific credentials; no broader Cloudflare permissions are needed for this error.

A fresh tracked-file checkout with locked dependencies and regenerated backend produces successful DEV and UAT dry-run bundles. The correction is applied to the dependency PR as well as the payment package, so the intermediate DEV deployment can build before the payment merge. GitHub PostgreSQL 17, API, native Worker, browser, planning, dependency and credential checks must pass before the relevant merges. Preserve pre-release Cloudflare versions for code rollback; never down-migrate/delete records as rollback.

## Account and acceptance limits

Stripe DEV/UAT are distinct general sandboxes. Stable DEV/UAT Amazon flags are on in the prepared configuration only after each account's activation was verified; previews/PROD flags stay off/default-off. Google Pay remains off in the provider Dashboard, and the connected plugin exposes no wallet-update operation. Its manual activation and actual compatible-device acceptance remain owner steps. Separate PayPal apps/credentials are not installed; release the prepared path disabled until the correct environment's private configuration is present. No unsupported US Stripe PayPal method or integrated external-gift processing is introduced.

The UAT base Stripe key and signed eight-event endpoint work, with an authoritative unpaid $4.99 website checkout and synthetic HMAC/replay/mode tests. Those do not establish actual Stripe-origin notification delivery, completed payment/refund or wallet/device acceptance. Record post-release configuration, unpaid/explicit-Send boundaries and required method visibility separately. Use only reserved fictional recipients and outbox delivery in automated hosted checks.

PROD still lacks exposed live-mode account access, customer-domain API connectivity and the remaining identity/media/recovery/security/operations acceptance. Its merchant onboarding must be completed inside provider sites. Keep issues open for owner review and keep PROD data/live-purchase gates closed. Exact status and private setup steps remain in PAYMENT_PROVIDER_SETUP.md and STRIPE_ENVIRONMENT_STATUS.md.

## Hosted refund finding

DEV payment release #121 passed the complete pipeline and a real cashless $4.99 Stripe sandbox payment. The application return was held while the stored draft independently acquired entitlement through Stripe's completed-session webhook; explicit Send remained mandatory and no recipient text was queued. The full sandbox refund succeeded in Stripe, exposing a rejected adjustment: actual Refund API objects omit `livemode`, unlike Checkout Sessions, signed event envelopes and disputes. Earlier fixture refunds incorrectly supplied that property.

Before UAT promotion, correct both adjustment-webhook and standalone operator-refund validation to accept the provider's actual Refund shape. Retain signature/envelope mode, authenticated provider API, authoritative session mode, original payment reference, amount/currency and terminal entitlement checks. Explicit conflicting mode fields remain rejected, and disputes still require their mode field. Use provider-shaped fixtures without `livemode` for event partial/full refunds, standalone notification and operator refunds. Repeat hosted refund acceptance after the checked DEV fix, then promote DEV to UAT. This changes no pricing, processor, persistence identity or PROD gate. The owner confirmed neither DEV nor UAT PayPal REST app exists; those paths remain disabled pending separate private setup.


## Release evidence

Dependency #120, payments #121 and refund correction #123 are merged and deployed to DEV at `39c8787337bfdd6f6338d7bac5435e72b69a0563`. Promotion #122 is merged/deployed to TEST at `cc0818f75830fee988c5db4abd272e260aeb3a76`. Both full release pipelines passed. DEV actual card payment and partial/full refund notifications passed; UAT preserved the pre-release private order/note and completed actual payment, explicit outbox Send and full refund with recipient privacy/note preservation. A fresh UAT checkout also completed normal browser return and full refund. All successful diagnostic charges are fully refunded and cards revoked; no real funds/SMS. Historical initial DEV failed test notifications remain a retry item, while all post-fix receipt checks have zero pending webhooks.

Amazon flags are deployed and both fresh sandbox session configurations include card/Amazon Pay. Separate PayPal apps do not exist yet and PayPal stays disabled. Google Pay provider activation, individual wallet/device and remaining product/owner acceptance remain open; the public configuration list is not wallet acceptance. PROD's customer API remains 404 and no live context/deployment is claimed. See STRIPE_ENVIRONMENT_STATUS.md for pipeline links, provider trace IDs and precise limits.


## Owner steering — 9 December 2026

The owner now explicitly requests live PROD Stripe purchases and defers PayPal. The previous nonproduction-only authorization is superseded for the requested Stripe launch, subject to the existing production architecture and deployment controls. No PayPal app setup is required for that launch. Current checks still expose only sandbox Stripe contexts; PROD Supabase is healthy at migration 5 but has no dcb_runtime role or deployment metadata, and private postgres.json is absent. Connect the actual live Stripe account and finish the approved PostgreSQL/Hyperdrive/media/identity/domain/recovery setup before opening intake/live purchases. Google Pay remains off in both sandbox account-owned configurations; its activation needs Dashboard access because the plugin exposes read operations only. Automatic approval review also reported a usage-limit failure, so affected publishing/deployment actions cannot be bypassed. No production switch, real charge, key rotation or data reset was performed.


## Live configuration progress — 9 December 2026

Live TheDigitalCardBox access is now verified with charges/payouts enabled. Owner-enabled Google Pay and existing cards/Apple Pay/Amazon Pay read back on in all three matching account-owned configurations. After explicit owner approval, created the four one-time tax-exclusive USD live prices and installed their IDs on the existing PROD Worker. Also privately installed the PROD Supabase URL/publishable key; existing recovery keys remain. No tax calculation or real charge was enabled. Prepare PROD Stripe live mode and Amazon flag in source, retaining closed intake/live-purchase gates and all DEV/UAT isolation. This supersedes earlier missing-live-context/Google-Pay-off observations.

Private live API key/database configuration, R2 dashboard activation, Hyperdrive/runtime/domain, identity/SMS/recovery and actual live/device acceptance remain pending. R2 explicitly requires account activation; no automatic billing agreement was made. The customer API remains 404 and the underlying Worker still serves static HTML. Register the real signed live endpoint after backend readiness, not against the parked domain. Exact account/configuration/Price IDs and validation are in STRIPE_ENVIRONMENT_STATUS.md.


## PROD database progress — 9 December 2026

9 December 2026 PROD database runtime verification: private configuration is saved, all five immutable migration digests match, and the restricted dcb_runtime login plus environment/key/auth-issuer identity are installed. Actual runtime credentials passed over TLS with the official Supabase CA and hostname verification enabled. Runtime cannot change migrations, forge recovery metadata, delete audit history or update provider-event history; browser private-schema access is zero and the security advisor has no findings. Existing passwords and encryption/recovery keys were preserved. Cloudflare needs refreshed ssl_certs:write login for CA upload/Hyperdrive; R2 activation, runtime/domain, identity/SMS/recovery, live webhook and actual purchase/refund/device acceptance remain pending. Intake/live-payment gates stay closed; no PROD deployment or live charge occurred. See POSTGRES_PRODUCTION_SETUP.md and STRIPE_ENVIRONMENT_STATUS.md for connection and permission evidence.


## Hosted Cloudflare progress — 9 December 2026

9 December 2026 Cloudflare PROD preparation: Supabase PostgreSQL remains the application database. Hyperdrive 81941ebdc42b4161848181964247e181 connects as the restricted runtime role with trusted CA, verify-full TLS, query caching disabled and five origin connections; its PROD-only binding awaits reviewed deployment. Owner-activated R2 has private artwork and backup buckets with public access disabled. PostgreSQL 17 tools created an encrypted application-schema export and private R2 ciphertext read-back checksum passed; full managed/media/identity/tombstone recovery and scheduled exports remain open. The Free customer DNS zone now preserves all 19 registrar-export records, including Microsoft 365 and DEV sender DNS. Apex Worker routing and a path/query-preserving www redirect are prepared; assigned nameservers are ashton.ns.cloudflare.com and tegan.ns.cloudflare.com. Registrar change, HTTPS/mail verification, identity/SMS, signed live webhook and real purchase/refund/device acceptance remain pending. Build, PROD types/dry run and nine guard checks pass. Intake/live-payment gates remain closed; no manual PROD deployment or real charge occurred. See STRIPE_ENVIRONMENT_STATUS.md and PRODUCTION_DOMAIN_SETUP.md for exact evidence and remaining acceptance.


## Domain and PROD authentication progress — 9 December 2026

9 December 2026 deployment/authentication progress: DEV and UAT releases passed full CI/deployment and public API checks. PRs 124/125/126 are merged through master 5bc7ac03d2369bd10d5b6436efc98321fd5f8572; PROD deployment retains separate owner approval. The customer zone and TLS certificate are Active, HTTPS returned 200 and the www-only 301 preserved path/query. All 36 retained mail/service DNS answers matched the owner export across both authoritative nameservers. PROD authentication sender auth.thedigitalcardbox.com is verified with sending-only domain-restricted SMTP credentials saved privately; TLS login passed (235), no email sent. The owner confirmed Supabase URL/SMTP saves; password policy/templates and actual inbox/session checks remain separate. Current Resend plan has three domain slots (two used) and 100/day, 3000/month sending limits; no paid upgrade occurred. Application records remain Supabase PostgreSQL, files/backups private R2. Actual deployed Worker/Stripe checks, SMS/full recovery, live webhook and real purchase/refund/device acceptance remain pending; launch switches stay closed. See current setup guides and supabase-prod-smtp-instructions.txt.


## Owner free-tier recovery decision — 9 December 2026

[ADR 0023](0023-free-tier-production-recovery.md) supersedes the paid managed-backup prerequisite for initial PROD verification. The owner declined paid upgrades. Actual guarded PROD deployment/Hyperdrive, four live prices and eight-event webhook settings now verify; hosted Auth URLs/SMTP/templates/password policy are owner-confirmed. A fresh encrypted 41-table PROD export restored on isolated local PostgreSQL 17.12 with matching migrations/identity/key and cleanup; only the separate authenticated free-pilot receipt is recorded, never full recovery approval. Prepare intake/live switches behind that explicit recovery mode for a new reviewed deployment. Real inbox/session/purchase/refund/device acceptance and full Auth/media/erasure/operations coverage remain separate. Twilio is absent; the current predefined-content trial cannot send custom card links. No plan upgrade or real charge occurred.
