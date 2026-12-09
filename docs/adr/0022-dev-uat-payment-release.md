# ADR 0022 — Promote payment services through DEV and UAT

Date: 8 December 2026. Status: owner authorized nonproduction release; deployment verification in progress.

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
