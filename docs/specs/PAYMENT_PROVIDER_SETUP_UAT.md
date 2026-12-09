# UAT payment-provider setup

[Environment overview](PAYMENT_PROVIDER_SETUP.md) · [DEV](PAYMENT_PROVIDER_SETUP_DEV.md) · [PROD](PAYMENT_PROVIDER_SETUP_PROD.md)

Updated 7 December 2026. **UAT means the repository's existing TEST environment.** Keep the GitHub name `TEST`, Wrangler name `test` and current Worker name when following this guide. Every requested purchase and gift method has its own instructions below.

## Implementation and deployed readiness — 8 December 2026

The prepared release now supports the requested methods across event cards/books **and standalone cards**: credit cards, eligible Apple Pay/Google Pay, opt-in Amazon Pay, and separate PayPal purchases; external gifts support PayPal/Venmo/Cash App/Zelle. See [ADR 0021](../adr/0021-payment-environments-and-standalone.md). Standalone PayPal still requires explicit authorized capture and then explicit Send. These are code capabilities, not completed provider activation.

| Environment | Observed deployed API | Remaining provider/release work |
| --- | --- | --- |
| DEV | Connected; existing Stripe sandbox enabled; deployed API does not yet expose the new method list | Existing Stripe prices/webhook and cards/Apple Pay/Amazon verified; enable Google Pay, release the prepared DEV Amazon flag/code and configure its PayPal app |
| UAT / TEST | Connected sandbox Stripe billing configured/enabled; signed endpoint and website-created unpaid checkout checked | Enable Google Pay; release prepared Amazon/PayPal code/configuration; complete actual Stripe delivery, payment/refund/device acceptance and PayPal setup |
| PROD | Customer `https://thedigitalcardbox.com/api/config` returned 404 | Complete domain/runtime/identity/recovery gates, live merchant setup, reviewed release and approved live acceptance; keep intake/live-purchase switches closed |

PROD database migration 005 is applied and verified; provider accounts and deployment remain pending.

The owner selected the **Stripe** connection, which now exposes the existing DEV sandbox. Its four correct prices and eight-event webhook are verified; account-owned cards/Apple Pay/Amazon Pay are on, and Google Pay still needs its Dashboard switch. The owner confirmed that account ending `XpgY0v` is the default **Test mode** environment and explicitly chose a new general **TheDigitalCardBox UAT** sandbox instead. The new **TheDigitalCardBox UAT** sandbox (`acct_1UkbKi3TfVCV41dt`) is now connected; its four products/prices are created and the Price IDs are installed on the UAT Worker. The owner’s private API key and the new UAT signing secret are installed; its eight-event webhook is registered, and website-created unpaid checkout/signature checks pass. Actual Stripe-delivered events, paid/refunded/device acceptance and the reviewed feature release remain pending. No live-mode context is exposed yet. See [the verified Stripe account record and exact remaining steps](STRIPE_ENVIRONMENT_STATUS.md). The API key was installed privately by the owner; the new UAT signing secret was installed directly through Wrangler’s masked prompt without printing it. The UAT resources and configuration bindings are recorded; no application code release or live charge was performed. Separate PayPal REST apps remain required.

## Current status and target

**Connected UAT code is prepared in this release branch; deployment and provider acceptance remain pending.** TEST keeps an isolated SQLite namespace, a separate Supabase Auth project and separate Stripe/PayPal sandbox credentials. Follow [Create Supabase projects for UAT and PROD](SUPABASE_UAT_PROD_SETUP.md) first. Code in a branch does not establish a successful deployment or provider transaction.

| Item | UAT / TEST value |
| --- | --- |
| Purpose | Business-owner acceptance of a release candidate, using sandbox purchases |
| Stable site | `https://digitalcardbox-app-test.rcummings71300.workers.dev` |
| Branch / GitHub environment | `develop` / `TEST` |
| Candidate previews | `release/*` branches; separate preview URLs |
| Worker / configuration | `digitalcardbox-app-test` / `wrangler.jsonc`, `env.test` |
| Purchase mode after backend setup | Separate Stripe sandbox and PayPal sandbox; no real charges |
| Gift testing | Fictional recipient previews; host-controlled real profiles only for an intentional navigation check |

The targets above come from [the environment runbook](../../planning/ENVIRONMENTS.md); they do not establish that a connected UAT release has been deployed.

## 1. Developer — make UAT ready for payment acceptance

- [ ] Deploy and verify the prepared isolated UAT backend and storage configuration under the existing architecture/release process. Preserve DEV and PROD stores and keys.
- [ ] Configure UAT identity, private sessions, ownership, CSRF, event windows and migration/recovery behavior.
- [ ] Verify the prepared workflow builds the UAT release with connected data mode (`VITE_DATA_MODE=server`). Record the deployed commit and API checks; a branch build alone is not deployment evidence.
- [ ] Verify the prepared runtime uses `DCB_ENV=test` and its isolated `REVIEW` binding on the UAT deployment. The release code supports DEV/TEST/PROD guards; do not copy a DEV environment label or storage binding into UAT.
- [ ] Add UAT-scoped billing settings and server secrets to the selected UAT runtime. Verify its real API responses before the owner registers provider callbacks; a static HTML response is not a working webhook.
- [ ] Set the purchase return origin to the stable TEST origin, use sandbox PayPal, and normally disable the early/provisional book option for release acceptance. Cover any separate provisional-book exercise explicitly in the test plan.
- [ ] Publish the reviewed candidate through the existing TEST route and record its commit, stable URL and sandbox-only mode.

Once these tasks pass, complete the owner setup below against that UAT deployment. From the reviewed checkout, install each UAT value using an interactive prompt, for example:

```sh
npx wrangler secret put SUPABASE_URL --config wrangler.jsonc --env test
npx wrangler secret put SUPABASE_PUBLISHABLE_KEY --config wrangler.jsonc --env test
npx wrangler secret put STRIPE_SECRET_KEY --config wrangler.jsonc --env test
npx wrangler secret put PAYPAL_CLIENT_SECRET --config wrangler.jsonc --env test
```

Repeat for the matching sandbox Client ID, Merchant ID, Webhook ID, Stripe webhook signing secret and four Price IDs. Enter values only at the prompt. The tracked UAT PayPal environment is `sandbox`; the stable UAT Amazon Pay flag is now prepared as true after account activation was verified; previews remain off. Release/acceptance is still pending. No live credentials or service-role API key belong here.

## 2. Owner — prepare separate Stripe UAT settings

Account preparation can happen now. Register webhook delivery and install credentials after step 1 supplies a working UAT endpoint.

1. Sign in to the business's [Stripe Dashboard](https://dashboard.stripe.com/). In the account picker choose **Sandboxes → Create sandbox**, naming it `TheDigitalCardBox UAT`, or select the existing dedicated UAT sandbox. Keep DEV and live settings separate. [Stripe sandbox isolation](https://docs.stripe.com/sandboxes).
2. In this UAT sandbox, open **Developers → API keys** and create a restricted test key (`rk_test_…`) with Prices Read, Checkout Sessions Write, Customers Write, Payment Intents Read, Refunds Write and Disputes Read. Keep it private; use the exact private-prompt command in [the verified UAT setup record](STRIPE_ENVIRONMENT_STATUS.md#install-the-uat-api-key-privately).
3. Open **Product catalogue → Add product** and create or verify four one-time USD prices: Signature card **$4.99**, small book **$15**, medium book **$30**, large book **$79**. Record the four UAT `price_…` IDs. Use the precise price settings and restricted-key permissions in [product checkout steps 1–2](PRODUCT_CHECKOUT.md#1-create-a-stripe-sandbox), with the **UAT sandbox selected throughout**.
4. Complete the individual credit-card, Apple Pay, Google Pay and Amazon Pay instructions below in this **UAT sandbox**.
5. After the developer verifies the UAT backend, open **Workbench → Webhooks → Create event destination**. Select **Your account**, **Snapshot** payloads and the version matching the released provider adapter (currently `2026-10-28.endive`). Choose these eight events:

```text
checkout.session.completed
checkout.session.async_payment_succeeded
checkout.session.async_payment_failed
checkout.session.expired
refund.created
refund.updated
refund.failed
charge.dispute.created
```

6. Register this **planned UAT endpoint**, only after step 1 is complete:

```text
https://digitalcardbox-app-test.rcummings71300.workers.dev/api/billing/stripe/webhook
```

7. Copy its UAT `whsec_…` signing secret privately. Give the developer these six values through the approved secret store/prompt: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_PREMIUM_CARD`, `STRIPE_PRICE_BOOK_SMALL`, `STRIPE_PRICE_BOOK_MEDIUM`, `STRIPE_PRICE_BOOK_LARGE`.
8. The stable UAT Amazon flag is now prepared as true after this sandbox’s account activation was verified; previews remain off. Publish only through the reviewed UAT release. An application flag does not activate the provider’s account setting.

### Credit card

1. In the **UAT Stripe sandbox**, open **Settings → Payment methods** and confirm **Cards** is enabled/available.
2. Connect UAT's own test API credential, four sandbox Price IDs and webhook signing secret after the developer's backend prerequisites pass. Stripe is the card processor; no extra card-processor account is needed.
3. Start a new UAT app purchase and enter test card `4242 4242 4242 4242`, a future expiry and a three-digit CVC **on Stripe's hosted test page**. Verify payment, explicit Send and refund; also record a declined/cancelled case. [Stripe test cards](https://docs.stripe.com/testing).

### Apple Pay

1. Use **Cards** in the **UAT Stripe sandbox**. Hosted Checkout supports Apple Pay without separate Apple Developer enrollment or merchant certificates. [Hosted Apple Pay setup](https://docs.stripe.com/apple-pay?platform=web).
2. After the UAT backend is ready, use a compatible device/browser and configured Apple Wallet. Start a new UAT purchase and verify Stripe test mode before approving.
3. Record Apple Pay's own payment/refund result. Stripe test card numbers cannot be added to Apple Wallet; follow [Stripe wallet testing](https://docs.stripe.com/testing/wallets).

### Google Pay

1. In the **UAT Stripe sandbox**, open **Settings → Payment methods → Google Pay** and turn it on. There is no separate Google API key for hosted Checkout. [Google Pay setup](https://docs.stripe.com/google-pay?platform=web).
2. After the backend is ready, start a UAT purchase in an eligible browser with Google Pay configured. Use [Stripe's wallet test guidance](https://docs.stripe.com/testing/wallets).
3. Verify the hosted test payment and refund and record Google Pay separately from ordinary card entry.

### Amazon Pay

1. In the **UAT Stripe sandbox**, open **Settings → Payment methods → Amazon Pay**, turn it on and complete any activation prompts for the US/USD account. No Amazon API credentials are entered in this app. [Amazon Pay setup](https://docs.stripe.com/payments/amazon-pay).
2. This UAT account’s Amazon Pay activation is now verified, and `env.test.vars.STRIPE_AMAZON_PAY_ENABLED=true` is prepared for the stable UAT release. Preview flags stay off. Retain sandbox mode and verify the reviewed deployment; DEV’s flags/settings do not activate UAT.
3. After the backend is ready, create a new UAT checkout, select Amazon Pay and complete Stripe's sandbox flow. Record provider-confirmed payment, delivery and refund; mark unavailable methods as untested.

## 3. Owner — prepare a separate PayPal UAT app

### PayPal purchases

Use direct PayPal sandbox checkout for this US business, separate from Stripe's card/wallet methods and the host's PayPal.Me gift profile. [Stripe PayPal eligibility](https://docs.stripe.com/payments/paypal).

1. In [PayPal Developer Dashboard](https://developer.paypal.com/dashboard/), open **Testing Tools → Sandbox Accounts**. Create or retain a dedicated US **Business** seller and separate **Personal** test buyer for UAT. Keep their login details within PayPal/private credential storage.
2. Open **Apps & Credentials → Sandbox → Create App**. Name the app `TheDigitalCardBox UAT` and associate it with that UAT Business seller. Retain its Client ID and Secret privately.
3. Sign into [PayPal Sandbox](https://www.sandbox.paypal.com/) as that seller, then use **Account Settings → Business information** to obtain the seller's PayPal Merchant ID. It must match this app's seller, not the DEV seller or buyer.
4. After the developer verifies the UAT backend, open this app's **Webhooks → Add webhook** and register this **planned UAT endpoint**:

```text
https://digitalcardbox-app-test.rcummings71300.workers.dev/api/billing/paypal/webhook
```

5. Select these eight events and save:

```text
PAYMENT.CAPTURE.COMPLETED
PAYMENT.CAPTURE.PENDING
PAYMENT.CAPTURE.DENIED
PAYMENT.CAPTURE.REFUNDED
PAYMENT.CAPTURE.REVERSED
PAYMENT.REFUND.PENDING
PAYMENT.REFUND.FAILED
CUSTOMER.DISPUTE.CREATED
```

6. Retain its Webhook ID and privately configure `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_WEBHOOK_ID`, `PAYPAL_MERCHANT_ID` in the UAT runtime. Its application setting must remain `PAYPAL_ENVIRONMENT=sandbox`.

After the backend is ready, start a UAT card/book purchase, choose PayPal and sign in as the **UAT Personal sandbox buyer**. Approve, return to the original browser, then choose **Complete PayPal test purchase**. Verify provider capture and explicit card Send; exercise cancel, partial/full refund and duplicate-event cases. Generic simulator events do not prove app-order payment or postback signature verification. [PayPal REST setup](https://developer.paypal.com/api/rest/).

## 4. Event hosts — external gift methods

Use fictional recipient identifiers with **Preview only** enabled for normal UAT. These consumer gift services are external to product sandbox checkout. Their handoffs need no merchant API registration. For an intentional profile-navigation check, use a host-controlled real receiving account, review it in the provider and do not include a money transfer in the test.

### PayPal gifts

1. For profile navigation, the host creates/reviews a [PayPal.Me](https://www.paypal.com/paypalme/) receiving link on their actual PayPal account; PayPal sandbox app credentials are unrelated to this gift route.
2. Enter only the letters/numbers handle in event settings, repeat it and confirm the recipient. Ordinary UAT uses a fictional preview handle.
3. Check the exact `paypal.me/…` route and unconfirmed gift status, including recipient edits and service switching.

### Venmo

1. A host who needs a real navigation check signs up/signs into Venmo, completes provider checks, and finds their username under **Me → Settings → Account → Profile**. [Venmo registration](https://help.venmo.com/cs/articles/how-to-sign-up-for-a-personal-venmo-account-vhel211).
2. Use a fictional preview username for ordinary UAT, or the host-controlled exact username for that intentional check; enter it twice and confirm the recipient.
3. Verify the `venmo.com/u/…` handoff, acknowledgment reset on switching and unconfirmed wording.

### Cash App

1. For intentional real-profile navigation, the host creates/signs into Cash App and completes the provider's steps inside its app. [Cash App setup](https://cash.app/learn/getting-started/what-is-cash-app-and-how-does-it-work).
2. Use a fictional preview `$cashtag` for normal UAT, or that host's exact receiving `$cashtag` for the supervised check; double-enter and confirm it.
3. Verify the `cash.app/$…` route, stale-version rejection and unconfirmed status.

### Zelle

1. For a real recipient review, the host enrolls an email/US mobile through a participating bank's Zelle service. Account and bank details stay in that bank. [Zelle enrollment](https://enroll.zellepay.com/).
2. Use a fictional preview email/mobile for ordinary UAT, or the host-controlled enrolled identifier for the planned review; enter it twice and confirm.
3. Verify the recipient display and bank guidance. The app does not initiate a Zelle transfer; a copied identifier or opened bank finder must not mark the gift paid.

For every service, verify host authorization, version changes, acknowledgment reset, paused/closed windows and disabled routes. Only a host's separate receipt check can produce **host confirmed** wording.

## 5. Owner and developer — accept the release

- [ ] Record the tested UAT commit, date, reviewers and device/browser for each requested method: credit card, Apple Pay, Google Pay, Amazon Pay and PayPal. Separate unavailable/untested methods from passing methods.
- [ ] Complete app-created sandbox purchases; verify paid drafts remain private until explicit Send and only the correct buyer can retrieve the purchase.
- [ ] For PayPal, verify approval/return alone stays unpaid and **Complete PayPal test purchase** performs the explicit capture. Confirm signed deliveries in the UAT provider dashboards and UAT data store.
- [ ] Verify declined/pending/cancelled payments, duplicate notifications, partial/full refunds, disputes/reversals and checkout pause behavior.
- [ ] Verify final book pricing/membership, current consent/moderation and both purchased download styles while preserving free CardVault/basic exports.
- [ ] Review PayPal/Venmo/Cash App/Zelle with fictional preview destinations. For an intentional real-profile navigation check, use an owner's controlled recipient; keep transfers outside the acceptance test. A product sandbox does not sandbox an external gift service.
- [ ] Check recipient double entry, route/version/service changes, disabled features, revocation, closed windows, host authorization and unconfirmed gift wording.
- [ ] Record owner acceptance and remaining defects before promotion. Passing UAT does not enable live sales or replace the [production release gates](MVP_ACCEPTANCE.md).

## UAT isolation checklist

All four must agree: **the browser origin, the order database, the provider sandbox/app and the registered webhook URL**. Use UAT's own values under the same binding names; a DEV signing secret or PayPal Webhook ID does not verify UAT delivery. Once connected, stable TEST and release-preview records/secrets must remain separate. Keep stable UAT webhooks on the stable UAT order store; configure previews separately if they are used for connected payment tests.
