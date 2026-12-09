# PROD payment-provider preparation and release

<!-- dcb-prod-hosted-progress-2026-12-09 -->
## Current hosted progress — 9 December 2026

Customer domain **thedigitalcardbox.com** is Active on Cloudflare with a valid HTTPS certificate. The assigned nameservers are installed at the registrar. HTTPS returned 200; the www-only 301 preserved the tested path/query. All 18 retained mail/service/verification records matched on both authoritative Cloudflare nameservers (36 answers), preserving Microsoft 365 and DEV sender DNS.

PR #124 is merged to DEV (`6e6b97d14c3101b513750d3c2e77ab976a06ff3d`), and #125 is merged to UAT (`eecf671d81a1416a74fc970f1517eb32db596ed0`). Both full release/deploy pipelines and public API checks passed. PROD promotion #126 passed full CI and is merged to master (`5bc7ac03d2369bd10d5b6436efc98321fd5f8572`); its checked deployment workflow retains owner-only PROD approval. Existing namespaces/keys and closed intake/live-purchase switches remain.

The owner confirmed PROD Supabase Site URL/redirects are saved. Production authentication sender **auth.thedigitalcardbox.com** is verified in Resend (US East, sending enabled, receiving/click/open tracking disabled). Four additive sender records are verified; no existing root/DEV mail records changed. The domain-restricted sending-only key is saved outside Git in an owner-only file; verified TLS SMTP authentication passed (235), with no email sent. The owner confirmed PROD Supabase custom SMTP is saved; the [private SMTP instructions](../email-templates/supabase-prod-smtp-instructions.txt) remain available for reference. The current plan allows three domains (two used), 100 emails/day and 3,000/month; no plan upgrade was made.

PROD application deployment/actual Hyperdrive Worker spike, password-policy/template/inbox acceptance, managed/independent scheduled backup and complete recovery, SMS, live webhook/runtime-key validation and real purchase/refund/device acceptance remain pending. No recovery timestamp was fabricated, real charge made or manual PROD code deployment performed. PostgreSQL remains the Supabase database; R2 holds encrypted files/backups.
<!-- /dcb-prod-hosted-progress-2026-12-09 -->

**Current release scope — 9 December 2026:** the owner deferred PayPal product checkout. Deliver Stripe credit cards, Apple Pay, Google Pay and Amazon Pay in DEV/UAT sandbox mode and real live mode on customer PROD. PayPal account/app registration is not a prerequisite for this Stripe release. PayPal purchases remain disabled without credentials. Live Stripe access and account method activation are verified; backend/domain configuration and verified live purchase acceptance remain pending.

[Environment overview](PAYMENT_PROVIDER_SETUP.md) · [DEV](PAYMENT_PROVIDER_SETUP_DEV.md) · [UAT](PAYMENT_PROVIDER_SETUP_UAT.md)

Updated 7 December 2026. This is the business owner's **United States / USD** production checklist. Every requested purchase and gift method has its own instructions below.

## Implementation and deployed readiness — 9 December 2026

The current launch uses Stripe **credit cards, Apple Pay, Google Pay and Amazon Pay**. PayPal product checkout is deferred and is not a launch prerequisite. DEV/UAT remain sandbox-only; PROD is being prepared for legitimate live purchases.

| Environment | Verified setup and release | Remaining work |
| --- | --- | --- |
| DEV | Payment/refund release deployed; all four Stripe methods available/on; actual card payment and partial/full refund passed | Individual wallet/device and remaining product acceptance |
| UAT / TEST | Payment release deployed; all four Stripe methods available/on; retained-order payment/refund, explicit outbox Send/privacy and fresh browser return passed | Individual wallet/device, remaining product and owner acceptance |
| PROD | Live US Stripe account connected, charges/payouts enabled; all four methods available/on; approved live prices and private Stripe key binding installed; Supabase PostgreSQL/runtime login and Hyperdrive verified; private R2 buckets created; customer DNS imported and routes prepared | Reviewed backend deployment and Stripe runtime key validation; nameserver/HTTPS checks; signed webhook, recovery/identity/SMS and live purchase/refund/device acceptance |

The owner enabled Google Pay in all three matching accounts, and the agent read back each account-owned configuration: cards/Apple Pay/Google Pay/Amazon Pay are available and on. Each wallet still requires its own eligible-device payment/refund check; an application method label or account switch is not a completed purchase.

The owner explicitly approved the four **one-time, tax-exclusive USD prices** ($4.99/$15/$30/$79) while backend setup continues. They are created in the live account and their IDs are installed on the existing PROD Worker. This records price tax behavior; no automatic tax calculation or real charge was enabled. Source prepares PROD Stripe live mode and its Amazon flag after verified activation, with customer-intake/live-purchase switches still closed. PayPal stays disabled.

PROD Supabase is healthy at migration 5. The private configuration, restricted runtime login and environment/key/auth-issuer metadata are installed and verified with actual runtime credentials over verified TLS. Browser private-schema access remains zero and the security advisor reports no findings. Recovery acceptance is still absent. Cloudflare MCP is connected, the trusted CA and Hyperdrive are configured (`verify-full`, caching disabled), and both private R2 buckets exist. PostgreSQL remains on Supabase; R2 stores encrypted files/backups. The PROD-only Hyperdrive binding requires the reviewed backend deployment. The customer zone, apex Worker domain and path/query-preserving `www` redirect are prepared; all 19 exported DNS records are verified, with mail/authentication records kept DNS-only. Registrar nameserver change and HTTPS checks remain pending. Register the live webhook after the correct backend endpoint is ready.

**Owner inputs pending:** change registrar nameservers to `ashton.ns.cloudflare.com` and `tegan.ns.cloudflare.com`, using the prepared zone recorded in [domain setup](PRODUCTION_DOMAIN_SETUP.md); approve the checked PROD deployment when its workflow is ready. Cloudflare connection, R2 activation, the live Stripe key binding and private database setup are complete. Runtime Stripe API validation awaits backend readiness. Do not send credentials or billing details in chat. Complete identity/SMS/recovery and actual purchase acceptance before opening live purchases. See [the live Stripe record and identifiers](STRIPE_ENVIRONMENT_STATUS.md#live-stripe-preparation-verified--9-december-2026), [database setup](POSTGRES_PRODUCTION_SETUP.md) and [release decision](../adr/0022-dev-uat-payment-release.md).

DEV/UAT acceptance exposed and fixed the actual Stripe Refund shape (`livemode` is absent). Repeated payment/refund receipts delivered with zero pending webhooks, notes and private scopes were preserved, and explicit Send remained enforced. All successful diagnostic charges were fully refunded and cards revoked; no real money or SMS was used. Historical initial DEV failed test notifications retried successfully; both show zero pending deliveries on 9 December. Full evidence remains in the Stripe record.

## Current status and target

**Production preparation is implemented in this release branch; deployment and customer activation remain pending.** The branch builds connected DEV/TEST/PROD, prepares guarded PostgreSQL/private media and managed sign-in, and supports explicitly selected PROD-only Stripe and PayPal live modes for event and standalone purchases. No live transaction or hosted Supabase acceptance is claimed. Keep customer intake and new live purchases disabled until the remaining gates below pass. See [ADR 0020](../adr/0020-payment-production-readiness.md).

**Owner action now:** follow [Create Supabase projects for UAT and PROD](SUPABASE_UAT_PROD_SETUP.md). PROD is now created at `https://zkvccrybafxvnyxuocja.supabase.co`; keep that same project for both Auth and PostgreSQL. UAT creation and the remaining Auth/runtime/recovery steps are separate.

| Item | PROD value |
| --- | --- |
| Purpose | Customer use and real product sales, after approval |
| Canonical customer origin (DNS connection pending) | `https://thedigitalcardbox.com` |
| Branch / GitHub environment | `master` / `PROD` |
| Worker / configuration | `digitalcardbox-app` / `wrangler.jsonc`, `env.prod` |
| Release approval | Owner approves the GitHub PROD deployment after required checks |
| Merchant accounts | Activated US Stripe live account and verified US PayPal Business account/live REST app |

The owner selected **https://thedigitalcardbox.com** for customer PROD. Use it consistently in application returns, Supabase Site URL/redirects and new provider webhooks. [Connect the production domain](PRODUCTION_DOMAIN_SETUP.md) before live acceptance; editing a Supabase URL does not attach DNS or deploy the Worker.

## 1. Owner — account preparation you can do now

### Stripe live account

1. Sign in to the business's [Stripe Dashboard](https://dashboard.stripe.com/). Use the account picker to leave the sandbox and select the business's **live account**. Complete its account onboarding and any business/representative verification requested for live processing. Enter bank and identity information only in Stripe. [Official account setup](https://docs.stripe.com/get-started/account/set-up).
2. Verify the business country is **United States** and confirm public business name, customer-support details, website and statement descriptor.
3. Complete the individual credit-card, Apple Pay, Google Pay and Amazon Pay steps below in the **live account**. DEV/UAT sandbox settings do not activate a live method.
4. Under **Product catalogue**, create or verify the four **live**, one-time USD prices: Signature card **$4.99**, small book **$15**, medium **$30**, large **$79**. Retain their new live `price_…` IDs. Keep the approved fixed-total product settings; any tax/pricing change must be handled in the live checkout design before launch.
5. Keep account access limited to the required people and protect the account with MFA. Retain live API credentials only in approved private storage; installation follows the reviewed live-mode release in step 3.

### Credit card

1. In the **live Stripe account**, open **Settings → Payment methods** and confirm **Cards** is enabled/available after business onboarding.
2. Have the developer connect the approved production Stripe API credential, four **live** Price IDs and production webhook signing secret during the live-mode release. No additional card-processor signup is needed beyond Stripe.
3. After the approved release, verify card payment and refund using the agreed live exercise. Enter card details only on Stripe's hosted page. Record the server-confirmed order and delivery result. [Stripe Checkout](https://docs.stripe.com/payments/checkout).

### Apple Pay

1. Keep **Cards** available in the **live Stripe account**. This full-page hosted Checkout flow supports Apple Pay without separate Apple Developer enrollment, merchant certificates or an Apple API key. [Hosted Apple Pay setup](https://docs.stripe.com/apple-pay?platform=web).
2. After release approval, use a compatible device/browser with Apple Wallet configured; open a new app purchase and choose Apple Pay on Stripe's page.
3. Record payment/refund results separately from card entry. Visibility depends on wallet eligibility. Domain registration must be revisited if buttons move onto our own embedded page.

### Google Pay

1. In the **live Stripe account**, open **Settings → Payment methods → Google Pay** and turn it on. Stripe-hosted Checkout needs no separate Google developer account or Google API key. [Google Pay setup](https://docs.stripe.com/google-pay?platform=web).
2. After release approval, open a new hosted purchase with an eligible browser, Google account and saved wallet card; choose Google Pay and record the result.
3. Verify payment/refund and delivery separately. Register domains if Google Pay buttons are later embedded on our own pages.

### Amazon Pay

1. In the **live Stripe account**, open **Settings → Payment methods → Amazon Pay**, turn it on and complete Stripe's activation prompts. Confirm it is available for this US business and USD prices. This Stripe route does not require Amazon API credentials in the app. [Amazon Pay setup](https://docs.stripe.com/payments/amazon-pay).
2. After activation, have the developer enable `STRIPE_AMAZON_PAY_ENABLED=true` in the **approved production configuration** and include `amazon_pay` in new hosted sessions. The live-mode code is prepared; deployment, account activation and release acceptance are still required.
3. After release approval, start a new app purchase, choose Amazon Pay and sign in to the customer's Amazon account. Record the verified purchase, refund and delivery results; sandbox activation or a displayed method name does not establish live acceptance.

### PayPal purchases

Deferred for the current release. Do not require this account/app setup before the Stripe card/wallet launch.

PayPal purchases use the separate PayPal REST integration. Stripe's PayPal method does not support this US merchant location. [Stripe PayPal eligibility](https://docs.stripe.com/payments/paypal).

1. Create or verify the business's **US PayPal Business account** and complete the provider's requested business/identity/account checks. This is separate from each event host's personal PayPal.Me gift destination. [PayPal REST requirements](https://developer.paypal.com/api/rest/).
2. Sign in to [PayPal Developer Dashboard](https://developer.paypal.com/dashboard/) with the business owner's account. Open **Apps & Credentials**, select **Live**, then create or select the production REST app, for example `TheDigitalCardBox PROD`.
3. Retain the app's **live Client ID** and **live Secret** privately. In the matching Business account, find **Account Settings → Business information → PayPal Merchant ID** and retain the production seller's ID.
4. Complete any provider activation/review steps applicable to the business. Sandbox Business/Personal test accounts and sandbox app credentials do not become live credentials. [Live REST app management](https://developer.paypal.com/api/rest/production/).

These are account-preparation tasks. Live payment requests wait for the developer and release tasks below.

## 2. Developer — implementation and remaining acceptance

“Prepared” means code and local verification in this branch. It does not mean deployed or approved for customers.

| Requirement | Prepared in code | Remaining before customer activation |
| --- | --- | --- |
| Runtime/storage/identity | Connected builds; guarded Worker; PostgreSQL migrations and restricted role; private encrypted R2 media; environment-specific Supabase Auth | PROD Supabase project/migrations verified; provision restricted runtime credentials, Hyperdrive and media; finish UAT identity setup, keys/SMTP and hosted recovery/identity acceptance |
| Live payment adapters | PROD-only Stripe live mode; fixed live PayPal API/approval origins for event and standalone premium cards and books; exact seller/mode/price/order/attempt checks; durable retry and refund/dispute handling | Activate merchant accounts; register each environment's callbacks; test actual provider transactions/refunds after approval |
| Security checks | Account/CSRF/window/route/switch/redirect/replay/privacy tests; atomic PostgreSQL request limits; per-request database-client cleanup | Production sensitive-action/operator MFA and immutable destination-history/outbox acceptance remain open under ADR 0019 |
| Recovery/operations | Encrypted native PostgreSQL export/isolated restore tooling and runbooks | Hosted recovery rehearsal, managed identity/media recovery, approved deletion/tombstone policy, monitoring/on-call, fees/reconciliation and support ownership |
| Prices/free gifts | Fixed $4.99/$15/$30/$79 USD products; free participation; external gifts remain unverified | Owner review of actual prices, refund/support terms and method eligibility |
| Environment configuration | Explicit modes and separate bindings; new-purchase switch defaults closed | Privately install credentials and prove separation; confirm final HTTPS origin |
| Release acceptance | Automated fixtures/build checks | Actual UAT device/account acceptance, owner approval and controlled PROD purchase/refund evidence |

Follow [production setup](PRODUCTION_SETUP.md), [PostgreSQL setup](POSTGRES_PRODUCTION_SETUP.md) and [recovery](BACKUP_RECOVERY.md). The limitations in ADR 0019 remain launch gates; adding API keys does not close them. Standalone SMS-card checkout now uses the same Stripe/PayPal method set under ADR 0021, with separate private purchase records and explicit Send. Actual account activation and acceptance remain required.

Keep `DCB_PRODUCTION_DATA_ENABLED` and **`DCB_LIVE_PAYMENTS_ENABLED` unset or false**. The first gates customer intake; the second gates new live purchases even when merchant credentials exist. Retain credentials during a pause so existing signed notifications and already approved captures can settle. Do not disable event verification to unblock a checkout.

## 3. Owner and developer — register production callbacks after step 2

Register live webhooks after the reviewed handler is deployed and can verify them. These are the **target** URLs using the recorded Worker origin; substitute the confirmed final customer origin if it differs:

| Provider | Planned PROD webhook |
| --- | --- |
| Stripe | `https://thedigitalcardbox.com/api/billing/stripe/webhook` |
| PayPal | `https://thedigitalcardbox.com/api/billing/paypal/webhook` |

**Stripe:** In the **live account**, open **Workbench → Webhooks → Create event destination**. Select the account, payload type, API version and event set verified by the live implementation. The prepared integration handles these events in its selected environment; confirm the deployed version before registration:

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

Privately retain the production endpoint's own `whsec_…` signing secret. It is distinct from API credentials and all sandbox signing secrets. See [Stripe webhook registration](https://docs.stripe.com/webhooks).

**PayPal:** In **Apps & Credentials → Live → TheDigitalCardBox PROD → Webhooks → Add webhook**, register the verified production URL and events handled by the reviewed live release. The prepared event set is:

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

Privately retain this live app's production **Webhook ID**. It is not a Stripe signing secret. See [PayPal webhook registration](https://developer.paypal.com/api/rest/webhooks/rest/).

The production configuration record must identify these values without placing the secrets in this document:

| Value | PROD source |
| --- | --- |
| Stripe API credential | Approved live account key with the permissions required by the live implementation |
| Four Stripe Price IDs | Live card/small/medium/large prices from step 1 |
| Stripe webhook signing secret | Verified PROD endpoint in the live account |
| PayPal Client ID and Secret | Production **Live** REST app |
| PayPal Merchant ID | Verified production Business seller |
| PayPal Webhook ID | Listener registered on that same Live app |
| Return origin, processor mode and Amazon Pay flag | Reviewed production runtime configuration |

### Exact binding names and private installation

The prepared Worker uses these names with **PROD-specific** values:

```text
STRIPE_MODE=live
STRIPE_SECRET_KEY=<live secret or restricted key>
STRIPE_WEBHOOK_SECRET=<this PROD destination signing secret>
STRIPE_PRICE_PREMIUM_CARD=<live $4.99 price>
STRIPE_PRICE_BOOK_SMALL=<live $15 price>
STRIPE_PRICE_BOOK_MEDIUM=<live $30 price>
STRIPE_PRICE_BOOK_LARGE=<live $79 price>
PAYPAL_ENVIRONMENT=live
PAYPAL_CLIENT_ID=<live app Client ID>
PAYPAL_CLIENT_SECRET=<live app Secret>
PAYPAL_MERCHANT_ID=<live business Merchant ID>
PAYPAL_WEBHOOK_ID=<live app Webhook ID>
```

Use an interactive secret prompt for each name; for example, from the reviewed checkout:

```sh
npx wrangler secret put STRIPE_SECRET_KEY --config wrangler.jsonc --env prod
npx wrangler secret put PAYPAL_CLIENT_SECRET --config wrangler.jsonc --env prod
```

Repeat with each required binding name. Paste values at the hidden prompt, never in command arguments, chat or Git. The prepared `BILLING_RETURN_ORIGIN` is `https://thedigitalcardbox.com`; deploy it only with the reviewed domain cutover. Activate Amazon Pay in the matching Stripe account before installing `STRIPE_AMAZON_PAY_ENABLED=true` as a PROD secret. `BILLING_ENABLED` is already true in the tracked runtime; **`DCB_LIVE_PAYMENTS_ENABLED` stays unset** during preparation. Only after all launch gates and owner approval, install that switch with value `true` using the same prompt. Keep identity/storage intake approval separate.

Inspect configured billing with `node scripts/storage-operations.mjs prod billing --secrets-file "<private-keys.env>"`. The protected diagnostic reports Stripe verification and PayPal configuration/verified receipt count; PayPal webhook registration still requires a dashboard check. Labels, credential presence and fixture success are not live acceptance.

## 4. Event hosts — configure real external gift destinations

Each host supplies their own receiving account. These gift destinations are separate from the website business's Stripe/PayPal product-sales accounts and require no developer API keys.

### PayPal gifts

1. The host signs in or creates an account at [PayPal.Me](https://www.paypal.com/paypalme/) and creates/reviews their receiving link.
2. Enter its letters/numbers handle, up to 20 characters, in the event's PayPal settings. The app constructs the approved `paypal.me` URL; enter no arbitrary redirect or REST API credentials.
3. Verify the recipient in PayPal, complete the common host-confirmation steps below and review the guest handoff. A PayPal.Me gift link does not activate PayPal product purchases.

### Venmo

1. The host creates/signs into Venmo and completes its phone/email and any requested account checks inside Venmo.
2. Find the username under **Me → Settings → Account → Profile**, then enter it twice in the event's Venmo settings.
3. Confirm the actual recipient and the guest's exact `venmo.com/u/…` profile route. No Venmo merchant API registration is needed for this external gift handoff. [Venmo registration](https://help.venmo.com/cs/articles/how-to-sign-up-for-a-personal-venmo-account-vhel211).

### Cash App

1. The host creates/signs into Cash App and completes the provider's account/identity steps there.
2. Copy the receiving `$cashtag` into the event's Cash App settings twice and check the recipient in Cash App.
3. Complete host confirmation and review the exact `cash.app/$…` guest route. No Cash App API key is required. [Cash App setup](https://cash.app/learn/getting-started/what-is-cash-app-and-how-does-it-work).

### Zelle

1. The host enrolls through a participating bank's app/online banking with an email or US mobile number. Receiving-bank information stays inside the bank.
2. Enter the enrolled email/mobile twice in the event's Zelle settings and confirm it against the bank's Zelle profile.
3. Review the guest's displayed recipient and bank guidance. There is no Zelle developer registration or automatic transfer in this app. [Zelle enrollment](https://enroll.zellepay.com/).

Before a host publishes a real gift route, enter its identifier twice, review the exact recipient inside that service, explicitly confirm it, and turn **Preview only** off for the intended live route. A later edit pauses that service until reconfirmed. Check each published route on the guest view. Zelle uses bank guidance; the app never initiates a Zelle transfer. Gift handoffs remain **unconfirmed** until the host records their own receipt check.

## 5. Owner — approve and verify the live release

- [ ] Confirm account activation, UAT acceptance, production safeguards and the exact release commit.
- [ ] Merge the checked release through the existing PR process, then approve its GitHub **PROD** deployment. [Deployment workflow](../../planning/ENVIRONMENTS.md).
- [ ] With the developer, verify the deployed production origin, expected modes and private webhook delivery, using an explicitly agreed live verification/refund exercise. Real charges belong only in this approved stage.
- [ ] Confirm each requested method's actual device/account availability; record failures instead of treating a method label as acceptance.
- [ ] Confirm receipts, premium card Send, purchased book retrieval, refunds, alerts and accounting/reconciliation ownership.
- [ ] Record the deployed version, monitoring owner and rollback plan. Preserve purchase/content history and keys during recovery.

Until these tasks are complete, keep real product sales disabled. Product checkout status must never be used as proof that an external gift was received.
