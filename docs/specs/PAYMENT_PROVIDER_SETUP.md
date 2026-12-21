# Payment-provider setup by environment

**21 December 2026 pricing decision.** New digital keepsake quotes use a single $14.99 one-time USD Stripe Price per environment in `STRIPE_PRICE_BOOK_1499`. Retain earlier prices for existing orders. Older provisioning records below describe the previous catalog. Verify the matching Price, schema and recovery status before release. See [ADR 0037](../adr/0037-flat-keepsake.md).

**Current release scope — 9 December 2026:** the owner deferred PayPal product checkout. Deliver Stripe credit cards, Apple Pay, Google Pay and Amazon Pay in DEV/UAT sandbox mode and real live mode on customer PROD. PayPal account/app registration is not a prerequisite for this Stripe release. PayPal purchases remain disabled without credentials. Live Stripe access and account method activation are verified; backend/domain configuration and verified live purchase acceptance remain pending.

Updated 7 December 2026. The business's payment-processing country is **United States**; product prices use USD. “Apply Pay” means **Apple Pay**. Each environment guide now contains its own steps for all five purchase methods and all four external gift services.

Choose the environment below. **UAT uses the existing TEST deployment**; its GitHub name remains `TEST` and its Wrangler name remains `test`. This documentation split does not create or rename an environment, deploy code, configure accounts or enable live payments.

| Environment | Open its instructions | Current repository capability | What needs to happen |
| --- | --- | --- | --- |
| **DEV** | [DEV setup and checklist](PAYMENT_PROVIDER_SETUP_DEV.md) | Payment services deployed; Stripe card payment and partial/full refund verified | Finish Google Pay activation, PayPal setup and separate wallet/product acceptance |
| **UAT / TEST** | [UAT setup and checklist](PAYMENT_PROVIDER_SETUP_UAT.md) | Isolated connected payment backend deployed; Stripe payment/refund and explicit outbox delivery verified | Finish Google Pay activation, PayPal setup and owner/device acceptance |
| **PROD** | [PROD preparation and release checklist](PAYMENT_PROVIDER_SETUP_PROD.md) | Guarded PostgreSQL/live-mode code prepared; activation pending | Complete hosted provisioning, remaining security/operations gates, prepare verified merchant accounts and approve the release |

## Implementation and deployed readiness — 9 December 2026

The current launch uses Stripe **credit cards, Apple Pay, Google Pay and Amazon Pay**. PayPal product checkout is deferred and is not a launch prerequisite. DEV/UAT remain sandbox-only; PROD is being prepared for legitimate live purchases.

| Environment | Verified setup and release | Remaining work |
| --- | --- | --- |
| DEV | Payment/refund release deployed; all four Stripe methods available/on; actual card payment and partial/full refund passed | Individual wallet/device and remaining product acceptance |
| UAT / TEST | Payment release deployed; all four Stripe methods available/on; retained-order payment/refund, explicit outbox Send/privacy and fresh browser return passed | Individual wallet/device, remaining product and owner acceptance |
| PROD | Live US Stripe account connected, charges/payouts enabled; all four methods available/on; four approved live prices created and installed; PROD Supabase URL/publishable key installed | Private database configuration and runtime key validation; R2 activation/Hyperdrive/runtime; customer domain; verified webhook, recovery/identity/SMS and live acceptance |

The owner enabled Google Pay in all three matching accounts, and the agent read back each account-owned configuration: cards/Apple Pay/Google Pay/Amazon Pay are available and on. Each wallet still requires its own eligible-device payment/refund check; an application method label or account switch is not a completed purchase.

The owner explicitly approved the four **one-time, tax-exclusive USD prices** ($4.99/$15/$30/$79) while backend setup continues. They are created in the live account and their IDs are installed on the existing PROD Worker. This records price tax behavior; no automatic tax calculation or real charge was enabled. Source prepares PROD Stripe live mode and its Amazon flag after verified activation, with customer-intake/live-purchase switches still closed. PayPal stays disabled.

PROD Supabase is healthy at migration 5 but the restricted runtime login and deployment metadata are still absent; private `postgres.json` is required. Cloudflare reports R2 is not activated and no expected Hyperdrive configuration exists. The production Worker still serves the static UI, the customer API returns 404, and the domain remains on its registrar nameservers/parked website records. Existing Microsoft 365 mail records must be preserved during DNS cutover. The live webhook will be registered after the correct backend endpoint is ready.

**Owner inputs pending:** the live Stripe key binding is now installed; runtime API validation awaits backend readiness. Save the PROD administrator connection through `postgres-admin.mjs configure`; activate R2 in Cloudflare after reviewing its billing terms. Do not send credentials or billing details in chat. The remaining runtime/domain/recovery work follows those prerequisites. See [the live Stripe record and identifiers](STRIPE_ENVIRONMENT_STATUS.md#live-stripe-preparation-verified--9-december-2026), [database setup](POSTGRES_PRODUCTION_SETUP.md), [domain setup](PRODUCTION_DOMAIN_SETUP.md) and [release decision](../adr/0022-dev-uat-payment-release.md).

DEV/UAT acceptance exposed and fixed the actual Stripe Refund shape (`livemode` is absent). Repeated payment/refund receipts delivered with zero pending webhooks, notes and private scopes were preserved, and explicit Send remained enforced. All successful diagnostic charges were fully refunded and cards revoked; no real money or SMS was used. Historical initial DEV failed test notifications retried successfully; both show zero pending deliveries on 9 December. Full evidence remains in the Stripe record.

## Exact environment targets

| Setting | DEV | UAT / TEST | PROD |
| --- | --- | --- | --- |
| Stable branch | `dev` | `develop` | `master` |
| GitHub environment | `DEV` | `TEST` | `PROD` |
| Worker | `digitalcardbox-app-dev` | `digitalcardbox-app-test` | `digitalcardbox-app` |
| Wrangler configuration | `wrangler.dev.jsonc` | `wrangler.jsonc`, `env.test` | `wrangler.jsonc`, `env.prod` |
| Site origin | `https://digitalcardbox-app-dev.rcummings71300.workers.dev` | `https://digitalcardbox-app-test.rcummings71300.workers.dev` | `https://thedigitalcardbox.com` |
| Purchase accounts | DEV Stripe sandbox + DEV PayPal sandbox app/seller | Separate UAT Stripe sandbox + UAT PayPal sandbox app/seller | Business's activated Stripe live account + verified PayPal Business/live REST app |
| Production deployment approval | None under current pipeline | None under current pipeline | Owner approves the GitHub PROD deployment |

`feature/*` creates isolated DEV previews; `release/*` creates TEST previews. Use stable origins for environment webhook registration, not a unique deployment URL. The owner-selected PROD customer origin is `https://thedigitalcardbox.com`; its [DNS/HTTPS connection](PRODUCTION_DOMAIN_SETUP.md) is a launch prerequisite. Use that origin for PROD identity returns and new payment callbacks. See [environment routing](../../planning/ENVIRONMENTS.md) and [ADR 0006](../adr/0006-deployment-environments.md).

## Which accounts are shared, and which settings are separate?

The business owner can manage Stripe sandboxes and the live account from the same business login. The same PayPal Developer login can manage separate sandbox and live REST apps. Three separate legal businesses or three personal merchant signups are not required by this plan.

Keep each environment's API credentials, webhook registrations/secrets, Stripe prices, PayPal seller/buyer test identities, app records and data separate. Binding names can stay the same while their values differ. DEV credentials, price IDs and webhook IDs must not be copied into UAT or PROD. Stripe documents [isolated sandboxes](https://docs.stripe.com/sandboxes); PayPal distinguishes [sandbox accounts and REST credentials](https://developer.paypal.com/api/rest/) from its live integration.

## Requested methods

| Use | Method | DEV steps | UAT / TEST steps | PROD steps |
| --- | --- | --- | --- | --- |
| Buy a card/book | Credit card | [DEV card](PAYMENT_PROVIDER_SETUP_DEV.md#credit-card) | [UAT card](PAYMENT_PROVIDER_SETUP_UAT.md#credit-card) | [PROD card](PAYMENT_PROVIDER_SETUP_PROD.md#credit-card) |
| Buy a card/book | Apple Pay | [DEV Apple Pay](PAYMENT_PROVIDER_SETUP_DEV.md#apple-pay) | [UAT Apple Pay](PAYMENT_PROVIDER_SETUP_UAT.md#apple-pay) | [PROD Apple Pay](PAYMENT_PROVIDER_SETUP_PROD.md#apple-pay) |
| Buy a card/book | Google Pay | [DEV Google Pay](PAYMENT_PROVIDER_SETUP_DEV.md#google-pay) | [UAT Google Pay](PAYMENT_PROVIDER_SETUP_UAT.md#google-pay) | [PROD Google Pay](PAYMENT_PROVIDER_SETUP_PROD.md#google-pay) |
| Buy a card/book | Amazon Pay | [DEV Amazon Pay](PAYMENT_PROVIDER_SETUP_DEV.md#3-activate-amazon-pay-in-stripe) | [UAT Amazon Pay](PAYMENT_PROVIDER_SETUP_UAT.md#amazon-pay) | [PROD Amazon Pay](PAYMENT_PROVIDER_SETUP_PROD.md#amazon-pay) |
| Buy a card/book | PayPal | [DEV PayPal purchases](PAYMENT_PROVIDER_SETUP_DEV.md#4-register-paypal-product-checkout) | [UAT PayPal purchases](PAYMENT_PROVIDER_SETUP_UAT.md#paypal-purchases) | [PROD PayPal purchases](PAYMENT_PROVIDER_SETUP_PROD.md#paypal-purchases) |
| Send a gift | PayPal | [DEV PayPal gifts](PAYMENT_PROVIDER_SETUP_DEV.md#paypal) | [UAT PayPal gifts](PAYMENT_PROVIDER_SETUP_UAT.md#paypal-gifts) | [PROD PayPal gifts](PAYMENT_PROVIDER_SETUP_PROD.md#paypal-gifts) |
| Send a gift | Venmo | [DEV Venmo](PAYMENT_PROVIDER_SETUP_DEV.md#venmo) | [UAT Venmo](PAYMENT_PROVIDER_SETUP_UAT.md#venmo) | [PROD Venmo](PAYMENT_PROVIDER_SETUP_PROD.md#venmo) |
| Send a gift | Cash App | [DEV Cash App](PAYMENT_PROVIDER_SETUP_DEV.md#cash-app) | [UAT Cash App](PAYMENT_PROVIDER_SETUP_UAT.md#cash-app) | [PROD Cash App](PAYMENT_PROVIDER_SETUP_PROD.md#cash-app) |
| Send a gift | Zelle | [DEV Zelle](PAYMENT_PROVIDER_SETUP_DEV.md#zelle) | [UAT Zelle](PAYMENT_PROVIDER_SETUP_UAT.md#zelle) | [PROD Zelle](PAYMENT_PROVIDER_SETUP_PROD.md#zelle) |

Stripe handles credit cards, Apple Pay, Google Pay and Amazon Pay; direct PayPal handles PayPal purchases. The current hosted Stripe flow needs no separate Apple Developer account, Google API key or Amazon API credentials in the application. Environment-specific activation and verification steps are in each linked section.

Gift receiving profiles belong to the event host and need no developer API registration. Use fictional previews in DEV/UAT; external consumer services can move real money regardless of product sandbox mode. Host PayPal.Me gifts and the website's PayPal product-sales account are separate.

Enter financial details and identity documents only in the provider's app/site. Store private API values as server secrets; keep them out of chat, Git and `VITE_*` variables. Configuration presence, completed sandbox tests and live readiness are distinct checks.

## Start here

The PROD Supabase project and migrations 1–5 are already verified. Complete the remaining [UAT/PROD identity, runtime and recovery setup](SUPABASE_UAT_PROD_SETUP.md); retain one PROD project for Auth and PostgreSQL. UAT payment testing currently uses its isolated TEST SQLite runtime.

1. Finish or verify [DEV setup](PAYMENT_PROVIDER_SETUP_DEV.md).
2. Prepare the isolated [UAT / TEST environment](PAYMENT_PROVIDER_SETUP_UAT.md) and record owner acceptance.
3. Complete the [PROD prerequisites and release approval](PAYMENT_PROVIDER_SETUP_PROD.md) before real sales.

[Product checkout details](PRODUCT_CHECKOUT.md) · [Payment architecture](../adr/0016-payment-methods.md) · [Release acceptance](MVP_ACCEPTANCE.md)

## DEV/UAT release authorized — 8 December 2026

The owner asked to proceed with the remaining payment items. The checked package is deployed through DEV and UAT under [ADR 0022](../adr/0022-dev-uat-payment-release.md), including the guarded PostgreSQL build dependency. Google Pay provider activation, private PayPal app configuration, remaining wallet/product/device acceptance and PROD launch remain separately pending. The deployment-job fix regenerates backend modules from the tested commit; it does not change data/key identities or open production gates.
