# Payment-provider setup by environment

Updated 7 December 2026. The business's payment-processing country is **United States**; product prices use USD. “Apply Pay” means **Apple Pay**. Each environment guide now contains its own steps for all five purchase methods and all four external gift services.

Choose the environment below. **UAT uses the existing TEST deployment**; its GitHub name remains `TEST` and its Wrangler name remains `test`. This documentation split does not create or rename an environment, deploy code, configure accounts or enable live payments.

| Environment | Open its instructions | Current repository capability | What needs to happen |
| --- | --- | --- | --- |
| **DEV** | [DEV setup and checklist](PAYMENT_PROVIDER_SETUP_DEV.md) | Connected UI/API and sandbox checkout configuration | Deploy the payment changes to DEV, verify/install its provider settings and exercise the requested methods in sandbox |
| **UAT / TEST** | [UAT setup and checklist](PAYMENT_PROVIDER_SETUP_UAT.md) | Connected backend prepared; UAT deployment/account acceptance pending | Developer deploys the isolated acceptance backend; owner prepares separate sandbox accounts/settings and then signs off acceptance |
| **PROD** | [PROD preparation and release checklist](PAYMENT_PROVIDER_SETUP_PROD.md) | Guarded PostgreSQL/live-mode code prepared; activation pending | Complete hosted provisioning, remaining security/operations gates, prepare verified merchant accounts and approve the release |

## Implementation and deployed readiness — 8 December 2026

The prepared release now supports the requested methods across event cards/books **and standalone cards**: credit cards, eligible Apple Pay/Google Pay, opt-in Amazon Pay, and separate PayPal purchases; external gifts support PayPal/Venmo/Cash App/Zelle. See [ADR 0021](../adr/0021-payment-environments-and-standalone.md). Standalone PayPal still requires explicit authorized capture and then explicit Send. These are code capabilities, not completed provider activation.

| Environment | Observed deployed API | Remaining provider/release work |
| --- | --- | --- |
| DEV | Connected; existing Stripe sandbox enabled; deployed API does not yet expose the new method list | Existing Stripe prices/webhook and cards/Apple Pay/Amazon verified; enable Google Pay, release the prepared DEV Amazon flag/code and configure its PayPal app |
| UAT / TEST | Connected sandbox Stripe billing configured/enabled; signed endpoint and website-created unpaid checkout checked | Enable Google Pay; release prepared Amazon/PayPal code/configuration; complete actual Stripe delivery, payment/refund/device acceptance and PayPal setup |
| PROD | Customer `https://thedigitalcardbox.com/api/config` returned 404 | Complete domain/runtime/identity/recovery gates, live merchant setup, reviewed release and approved live acceptance; keep intake/live-purchase switches closed |

PROD database migration 005 is applied and verified; provider accounts and deployment remain pending.

The owner selected the **Stripe** connection, which now exposes the existing DEV sandbox. Its four correct prices and eight-event webhook are verified; account-owned cards/Apple Pay/Amazon Pay are on, and Google Pay still needs its Dashboard switch. The owner confirmed that account ending `XpgY0v` is the default **Test mode** environment and explicitly chose a new general **TheDigitalCardBox UAT** sandbox instead. The new **TheDigitalCardBox UAT** sandbox (`acct_1UkbKi3TfVCV41dt`) is now connected; its four products/prices are created and the Price IDs are installed on the UAT Worker. The owner’s private API key and the new UAT signing secret are installed; its eight-event webhook is registered, and website-created unpaid checkout/signature checks pass. Actual Stripe-delivered events, paid/refunded/device acceptance and the reviewed feature release remain pending. No live-mode context is exposed yet. See [the verified Stripe account record and exact remaining steps](STRIPE_ENVIRONMENT_STATUS.md). The API key was installed privately by the owner; the new UAT signing secret was installed directly through Wrangler’s masked prompt without printing it. The UAT resources and configuration bindings are recorded; no application code release or live charge was performed. Separate PayPal REST apps remain required.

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

Create the missing [UAT and PROD Supabase projects](SUPABASE_UAT_PROD_SETUP.md), using one PROD project for both Auth and PostgreSQL.

1. Finish or verify [DEV setup](PAYMENT_PROVIDER_SETUP_DEV.md).
2. Prepare the isolated [UAT / TEST environment](PAYMENT_PROVIDER_SETUP_UAT.md) and record owner acceptance.
3. Complete the [PROD prerequisites and release approval](PAYMENT_PROVIDER_SETUP_PROD.md) before real sales.

[Product checkout details](PRODUCT_CHECKOUT.md) · [Payment architecture](../adr/0016-payment-methods.md) · [Release acceptance](MVP_ACCEPTANCE.md)

## DEV/UAT release authorized — 8 December 2026

The owner asked to proceed with the remaining payment items. The checked package is being promoted through DEV and UAT under [ADR 0022](../adr/0022-dev-uat-payment-release.md), including the guarded PostgreSQL build dependency. Google Pay provider activation, private PayPal app configuration, actual completed provider/device acceptance and PROD launch remain separately pending. The deployment-job fix regenerates backend modules from the tested commit; it does not change data/key identities or open production gates.
