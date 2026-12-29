# DEV payment-provider setup

**21 December 2026 pricing decision.** New digital keepsake quotes use a single $14.99 one-time USD Stripe Price per environment in `STRIPE_PRICE_BOOK_1499`. Retain earlier prices for existing orders. Older provisioning records below describe the previous catalog. Verify the matching Price, schema and recovery status before release. See [ADR 0037](../adr/0037-flat-keepsake.md).

**Current release scope — 9 December 2026:** the owner deferred PayPal product checkout. Deliver Stripe credit cards, Apple Pay, Google Pay and Amazon Pay in DEV/UAT sandbox mode and real live mode on customer PROD. PayPal account/app registration is not a prerequisite for this Stripe release. PayPal purchases remain disabled without credentials. Live Stripe access and account method activation are verified; backend/domain configuration and verified live purchase acceptance remain pending.

[Environment overview](PAYMENT_PROVIDER_SETUP.md) · [UAT](PAYMENT_PROVIDER_SETUP_UAT.md) · [PROD](PAYMENT_PROVIDER_SETUP_PROD.md)

Reorganized 5 December 2026; individual method instructions expanded 7 December 2026. This guide applies to the stable DEV Worker only. Every requested purchase and gift method has its own instructions below.

Checked against provider documentation on 3 December 2026. “Apply Pay” in the owner's request means **Apple Pay**. Gifts and product purchases use different flows and accounts. The application currently implements product purchases in **sandbox only**; these instructions connect test accounts and do not enable live sales.

The owner confirmed **United States** as the business's payment-processing country. Use US merchant accounts and USD prices for this setup: Stripe for credit cards/Apple Pay/Google Pay/Amazon Pay, and direct PayPal for PayPal purchases.

| Use | Method | Required account/registration |
| --- | --- | --- |
| Send an external gift | PayPal, Venmo, Cash App, Zelle | Each host's existing service profile or bank enrollment; no developer API |
| Buy a premium card/book | Credit card | Business owner's Stripe account/sandbox, secret key, two Prices and webhook |
| Buy a premium card/book | Apple Pay | Same Stripe setup; no separate Apple developer registration for hosted Checkout |
| Buy a premium card/book | Google Pay | Same Stripe setup; enable Google Pay in its payment-method settings |
| Buy a premium card/book | Amazon Pay | Same Stripe setup; enable Amazon Pay and the application flag after checking eligibility |
| Buy a premium card/book | PayPal | PayPal developer REST app, sandbox Business seller, Personal test buyer and registered webhook |

Enter provider passwords, identity documents, bank information and card details only inside that provider's website/app. Keep API secrets in server secret bindings, outside chat, screenshots, Git and `VITE_*` values. A readiness flag only checks configuration; a completed sandbox purchase is separate evidence.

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

## DEV target and work checklist

| Item | DEV value |
| --- | --- |
| Purpose | Development and sandbox integration testing |
| Stable site | `https://digitalcardbox-app-dev.rcummings71300.workers.dev` |
| Release branch / GitHub environment | `dev` / `DEV` |
| Worker / config | `digitalcardbox-app-dev` / `wrangler.dev.jsonc` |
| Purchase mode | Stripe sandbox and PayPal sandbox only |
| Gift testing | Fictional recipient previews by default; external consumer services still use real accounts |

The checkout source includes the requested methods. Its presence in this checkout does not confirm deployment or activation on the owner's provider accounts. Reuse and verify any existing DEV Stripe setup; do not recreate existing prices, replace the encryption key or reset purchase records just to complete this list.

**Owner — complete or verify:**

- [x] DEV Stripe sandbox, four fixed USD prices and eight-event webhook verified; retain existing resources.
- [ ] Enable/check Apple Pay and Google Pay; activate Amazon Pay where eligible before requesting the application flag.
- [ ] Create or verify the DEV PayPal sandbox app, US Business seller, separate Personal buyer and eight-event webhook in section 4.
- [ ] Install the four Stripe and four PayPal values privately on the main DEV Worker using the commands below and in the linked Stripe guide; confirm the correct Worker before each prompt.
- [ ] Complete an app-created sandbox purchase/refund for each available method and record device/provider results. A missing wallet button is not a successful test.

**Developer — complete or verify:**

- [x] Release the payment changes through the existing `dev` pipeline, preserving DEV data, namespace and encryption key. Evidence: Stripe environment record.
- [ ] Set the Amazon Pay flag only after the owner's activation. Verify the stable return origin and `/api/config` readiness.
- [ ] Verify signed deliveries reach DEV's database and that pending/cancel/forged-return, refund, dispute and duplicate-event handling pass.
- [ ] Keep new feature previews separate: their URLs, secrets, webhook destinations and records do not automatically match stable DEV. Do not register the stable DEV webhook against a feature preview's order store.

These checkboxes are a work list, not a statement that account setup or deployed acceptance has already been completed.

## 1. Set up the four external gift services

These are the **event host's** receiving accounts. They do not collect the website's premium-card sales.

### PayPal

1. Open [PayPal.Me](https://www.paypal.com/paypalme/), choose to create your link, and sign in or create a PayPal account.
2. Pick an available letters/numbers handle of up to 20 characters and review the recipient profile before confirming. Choose carefully: PayPal normally does not let you change the link later. A Business profile is subject to PayPal's commercial-payment rules.
3. Save only that handle in the event settings; the app generates `https://paypal.me/<handle>`. This gift route needs no REST client ID, secret or webhook. See [PayPal.Me guidance](https://www.paypal.com/us/cshelp/article/paypalme-frequently-asked-questions-help432).

### Venmo

1. Install Venmo, create an account, verify your phone/email, and complete any bank/identity checks inside Venmo.
2. Open **Me → Settings → Account → Profile** and copy your username.
3. Enter that username in the event's Venmo settings. Do not enter a password, bank number or arbitrary profile URL. See [account registration](https://help.venmo.com/cs/articles/how-to-sign-up-for-a-personal-venmo-account-vhel211) and [username settings](https://help.venmo.com/cs/articles/check-or-edit-your-username-vhel208).

### Cash App

1. Install Cash App and register with a phone number/email and its confirmation code.
2. Complete the legal-name/date-of-birth and identity steps it requests; select your `$cashtag` and set your account security controls there.
3. Enter the exact `$cashtag` in the event settings. See [Cash App setup](https://cash.app/learn/getting-started/what-is-cash-app-and-how-does-it-work).

### Zelle

1. Find your bank/credit union through [Zelle enrollment](https://enroll.zellepay.com/), then open that bank's app or online banking.
2. Enroll an email address or US mobile number, verify it, and choose a receiving account **inside the bank**.
3. Enter only the enrolled email/mobile in the event's Zelle settings. Both parties need eligible US bank accounts. A standalone Zelle app is not this setup path. If your bank does not offer Zelle, consult [Zelle's current guidance](https://www.zellepay.com/faq/what-if-my-bank-or-credit-union-doesnt-offer-zelle).

For each service, open **Workspace → your event → Settings**, enter the recipient identifier twice, review its displayed recipient name, check the account in the actual service, and explicitly confirm/save it. Keep **Preview only** on for ordinary DEV tests. For an intentional, supervised profile-navigation check, use a host-controlled real recipient and turn Preview only off for that check; no external money transfer is needed. A later edit pauses that service until reconfirmed. Guests review the full selected recipient and confirm they will check it inside the service. Zelle opens bank guidance; it does not prefill or initiate a bank transfer. A click remains **unconfirmed**; only the host can record their own receipt check.

## 2. Connect Stripe for cards, Apple Pay and Google Pay

Use the business owner's [Stripe Dashboard](https://dashboard.stripe.com/). Create an account if needed, complete its requested business details in Stripe, and select a **sandbox**. Follow [PRODUCT_CHECKOUT.md, steps 1–4](PRODUCT_CHECKOUT.md#1-create-a-stripe-sandbox) exactly: create the two fixed one-time USD Prices, register the eight-event DEV webhook and privately install:

```text
STRIPE_SECRET_KEY
STRIPE_WEBHOOK_SECRET
STRIPE_PRICE_PREMIUM_CARD
STRIPE_PRICE_BOOK_1499
```

The original DEV card configuration uses $4.99 and the digital keepsake costs $14.99. Keep standard Checkout; do not enable taxes, subscriptions or Managed Payments for these sessions. The app uses a full-page redirect and needs no frontend publishable key. [Stripe keys](https://docs.stripe.com/keys).

### Credit card

1. Select the business's **DEV Stripe sandbox**, then open **Settings → Payment methods** and confirm **Cards** is enabled/available.
2. Verify the four DEV Stripe bindings listed above, including the two sandbox prices and stable DEV webhook secret. Stripe is the card processor; no separate credit-card API registration is required.
3. Start a new app-created DEV purchase. On Stripe's hosted **test** page, use `4242 4242 4242 4242`, a future expiry and any three-digit CVC. Verify payment, explicit card Send and refund; cover declined/cancelled cases separately. [Stripe testing](https://docs.stripe.com/testing).

### Apple Pay

1. Retain **Cards** in the **DEV Stripe sandbox**. Full-page hosted Checkout supports Apple Pay without extra Apple registration, certificates or API keys. [Hosted Apple Pay requirements](https://docs.stripe.com/apple-pay?platform=web).
2. Open a new DEV purchase on a compatible device/browser with Apple Wallet configured. Verify the hosted page is in test mode, then choose Apple Pay.
3. Follow [Stripe wallet testing](https://docs.stripe.com/testing?payment-method=wallets); do not add Stripe test card numbers to Apple Wallet. Record Apple Pay's own payment/refund result.

### Google Pay

1. In the **DEV Stripe sandbox**, open **Settings → Payment methods → Google Pay** and turn it on. No separate Google developer signup or Google API key is needed for hosted Checkout. [Google Pay with Stripe](https://docs.stripe.com/google-pay?platform=web).
2. Open a new DEV purchase using an eligible browser, Google account and configured wallet. Follow [Stripe wallet testing](https://docs.stripe.com/testing/wallets) and verify test mode.
3. Record the Google Pay payment/refund result separately. If its button is absent, check account/device eligibility before recording acceptance.

The current Apple Pay/Google Pay buttons are on Stripe's hosted page. If they are later embedded on our own site, register the domains showing those buttons under [Stripe's domain-registration rules](https://docs.stripe.com/payments/payment-methods/pmd-registration).

## 3. Activate Amazon Pay in Stripe

1. Stay in the same Stripe sandbox and open [Settings → Payment methods](https://dashboard.stripe.com/settings/payment_methods).
2. Find **Amazon Pay**, choose to turn it on, and complete any activation steps Stripe presents. Confirm the method is enabled. The Stripe integration does not require a separately configured Amazon client ID, API secret or Seller Central integration in this application.
3. Use the business's US Stripe account and USD prices. Stripe supports US merchants charging USD; availability still depends on the actual account and business category. If Stripe does not offer activation, keep the application flag off and resolve eligibility with Stripe. [Amazon Pay eligibility](https://docs.stripe.com/payments/amazon-pay).
4. The verified stable DEV account has Amazon Pay on, so the next stable release now prepares `STRIPE_AMAZON_PAY_ENABLED="true"` in `vars` in `wrangler.dev.jsonc`. Keep `previews.vars` off until the preview’s own Stripe account/settings are verified, then use the repository's normal DEV deployment. Local development uses `STRIPE_AMAZON_PAY_ENABLED=true` in ignored `.env.server`. The stable DEV flag is now prepared as true after account verification; preview/UAT/PROD remain off until separately verified. The flag adds `amazon_pay` to new hosted sessions only; it does not activate the Stripe account method itself.
5. Start a **new** app-created test checkout and verify Amazon Pay appears and completes with Stripe's supported test flow. Do not repurpose an ambiguous earlier attempt or infer a payment from returning to the site.

Apple Pay and Google Pay remain card wallets. Amazon Pay has its own allowed method. The website's methods list describes configured support; Stripe decides which buttons a particular customer can use.

## 4. Register PayPal product checkout

Deferred for the current release. Keep these steps as future reference; they do not block Stripe card/wallet launch.

The app uses direct PayPal for purchases, separate from any host's PayPal.Me gift profile. A US Stripe account cannot enable Stripe's European-only PayPal method. This direct integration also avoids requiring that Stripe-specific eligibility. [Stripe PayPal business locations](https://docs.stripe.com/payments/paypal).

### Create the sandbox app and seller

1. Sign in or register at the [PayPal Developer Dashboard](https://developer.paypal.com/dashboard/). A US developer account can test; a PayPal Business account is required for going live and for some non-US testing. Provider approval is separate from the application's release approval. [PayPal REST account requirements](https://developer.paypal.com/api/rest/).
2. Under **Testing Tools → Sandbox Accounts**, retain/create one **Business** seller and a separate **Personal** buyer. Choose **United States** for the Business seller. From each account's menu, open **View/Edit account** to obtain its sandbox login details. These are test identities. [Sandbox account instructions](https://developer.paypal.com/sandbox-testing/accounts).
3. Open **Apps & Credentials**, choose **Sandbox**, then **Create App**. Name it `TheDigitalCardBox DEV` and associate it with that Business seller. Open the new REST app and privately copy its **Client ID** and **Secret**. Retain the app's Sandbox context throughout setup. [REST app credentials](https://developer.paypal.com/api/rest/).
4. In a separate browser profile, sign into [PayPal Sandbox](https://www.sandbox.paypal.com/) as that Business seller. Open **Account Settings → Business information** and copy **PayPal Merchant ID**. Use this seller's ID, not the buyer's ID, client ID or email. See [where to find the merchant ID](https://www.paypal.com/us/cshelp/article/how-do-i-find-my-secure-merchant-id-on-my-paypal-account-help538) and [sandbox merchant-ID guidance](https://developer.paypal.com/docs/multiparty/seller-onboarding/build-onboarding/).

### Register the webhook on that same app

In **Apps & Credentials → Sandbox → TheDigitalCardBox DEV**, find **Webhooks**, choose **Add webhook**, and use exactly:

```text
https://digitalcardbox-app-dev.rcummings71300.workers.dev/api/billing/paypal/webhook
```

Select these eight events, save, then copy the registered **Webhook ID**:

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

The Webhook ID identifies the registered listener; it is not a `whsec_` signing secret or a transaction ID. The server verifies signatures with PayPal's API. PayPal's generic webhook simulator does not support that postback verification, so it cannot prove this integration is configured. Use a real app-created sandbox order for delivery testing. [PayPal listener registration and verification](https://developer.paypal.com/api/rest/webhooks/rest/).

### Install the four PayPal values privately

From Terminal, in this repository, run each command and paste only its requested value into the private prompt:

```sh
cd /Users/robertcummings/Projects/digitalcardbox-app
npx wrangler login
npx wrangler secret put PAYPAL_CLIENT_ID --config wrangler.dev.jsonc --name digitalcardbox-app-dev
npx wrangler secret put PAYPAL_CLIENT_SECRET --config wrangler.dev.jsonc --name digitalcardbox-app-dev
npx wrangler secret put PAYPAL_WEBHOOK_ID --config wrangler.dev.jsonc --name digitalcardbox-app-dev
npx wrangler secret put PAYPAL_MERCHANT_ID --config wrangler.dev.jsonc --name digitalcardbox-app-dev
```

Use the **main deployment** of Worker `digitalcardbox-app-dev`, not a branch preview or the customer PROD Worker. DEV's tracked configuration supplies `PAYPAL_ENVIRONMENT="sandbox"`, `BILLING_ENABLED="true"` and the stable DEV `BILLING_RETURN_ORIGIN`. Leave those settings in place. Secrets installed on one Worker/preview are not automatically installed on another. Do not change the encryption key, storage namespace or existing Stripe settings.

For local use, put the same four values in ignored `.env.server`, plus `PAYPAL_ENVIRONMENT=sandbox`, `BILLING_ENABLED=true` and `BILLING_RETURN_ORIGIN=http://localhost:5173`. Restart `npm run dev`. Hosted webhook delivery needs the HTTPS DEV endpoint; a localhost URL is not a PayPal listener. No PayPal JavaScript SDK or browser credential is required.

### Exercise a real sandbox purchase

1. Reload the connected site. Inspect `/api/config`: the PayPal processor readiness must be true before selecting it. All missing values must be fixed before a purchase is available; these flags are not proof of API authentication.
2. Open an invitation as a guest, select a Signature card, save/review its private draft, request its $4.99 quote and choose **PayPal**.
3. Continue to **PayPal test checkout**. Sign in with the separate **Personal sandbox buyer**, never your real PayPal login or the seller. Approve the test order and return to the original browser.
4. Choose **Complete PayPal test purchase** on the receipt. The server performs the authorized capture and checks provider state. An approval/return alone stays unpaid. After verified payment, return to the card review and explicitly **Send my card**. Premium payment does not deliver it automatically.
5. Check the sandbox Business seller's **Activity** for the capture and the developer app's webhook delivery. Test cancel/pending states as well as success. Exercise a partial/full refund from the seller's sandbox account and verify access remains/revokes according to policy. Disputes/reversals revoke access; automatic restoration after a resolved dispute is separate work.

The DEV server uses fixed PayPal sandbox endpoints and rejects live mode. The prepared PROD-only adapters are documented in ADR 0020; replacing DEV credentials cannot enable real sales. Live account activation, production storage/identity/recovery, fee reconciliation and an owner-approved release remain required by [ADR 0016](../adr/0016-payment-methods.md) and the [release gates](MVP_ACCEPTANCE.md).
