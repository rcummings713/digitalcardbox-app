# Stripe environment setup status

<!-- dcb-prod-acceptance-current-2026-12-09 -->
## Actual PROD acceptance and checkout blocker — 9 December 2026

The normal owner-approved workflow deployed master
`b3b8e8b14d72040eca1f61fd71b657022ecdccb4`
([successful run](https://github.com/rcummings713/digitalcardbox-app/actions/runs/48430802788)).
PostgreSQL schema 5, private artwork storage, valid free-pilot application
recovery, intake and live-purchase switches are active. This supersedes the
older closed-switch deployment status below.

Actual owner-inbox signup/confirmation/login/reset passed; the previous session
was revoked and the new password reached the same account. Both emails reached
INBOX with SPF/DKIM/DMARC passing. A fresh unauthenticated browser cannot access
the private workspace. A normal published QA event and consented free GIF card
passed; the card is visible only to its owning host. A $4.99 live premium quote
passed, while the unpaid draft remained hidden and Send correctly returned 402.

**Live checkout is currently blocked:** the first normal website
`POST /v1/checkout/sessions` attempt received Stripe HTTP 403, surfaced as
`stripe_permission_denied` (503). No Checkout Session, charge, payment entitlement
or signed notification is claimed. Price/webhook-settings inspection alone did
not establish Checkout-create permission. The installed restricted key/account
restriction must be diagnosed from the corresponding live Workbench request
error; the plugin cannot read those logs. Owner was asked for only the error
message, excluding keys/headers/customer data. Do not create a replacement key or
change permissions speculatively. Retest the saved unpaid order after fixing the
identified restriction; preserve idempotency and real settlement checks.

Google/Apple/Facebook provider apps, Twilio and OpenAI API project/key do not
exist yet. DEV/UAT shared test Auth is owner-approved under ADR 0024, with hosted
redirect/template read-back and UAT installation pending. PROD remains separate.
See [social setup](SOCIAL_SIGNIN_SETUP.md), [Twilio](TWILIO_PROD_SETUP.md) and
[artwork](AI_ARTWORK_PROD_SETUP.md). No paid plan or real charge was made.
<!-- /dcb-prod-acceptance-current-2026-12-09 -->

<!-- dcb-prod-hosted-progress-2026-12-09 -->
## Current hosted progress — 9 December 2026

The owner approved and the normal GitHub workflow deployed master `5bc7ac03d2369bd10d5b6436efc98321fd5f8572` ([successful PROD run](https://github.com/rcummings713/digitalcardbox-app/actions/runs/48334600470)). The actual Worker reaches Supabase PostgreSQL through the restricted Hyperdrive binding, reports schema version 5 and private artwork storage, and keeps customer intake/new purchases closed. Existing DEV/UAT releases and namespaces/keys remain intact. The customer domain/TLS are Active; HTTPS and the www path/query redirect passed. All 36 retained mail/service DNS answers matched the owner export across both authoritative nameservers. A stale local resolver may still need propagation; checks used normal TLS verification with public DNS resolution.

The actual PROD restricted Stripe key verifies all four exact active one-time USD live prices. Live webhook `we_1Ukmre34ZfXpgY0vID6eHggE` is enabled at `https://thedigitalcardbox.com/api/billing/stripe/webhook`, snapshot API version `2026-10-28.endive`, with all eight required events; its private signing secret is installed. Runtime settings read back matched, and an unsigned callback is rejected (400). No live purchase/refund or actual Stripe-origin notification/device acceptance has occurred. Cards, Apple Pay, Google Pay and Amazon Pay are enabled in each matching account; displayed availability is still device/provider dependent. PayPal product checkout remains deferred.

The owner confirmed PROD Supabase Site URL/redirects, custom SMTP, confirmation/reset templates, required email confirmation and minimum password length 12 are saved. These hosted settings are owner-confirmed, not plugin inspection. The production sender `auth.thedigitalcardbox.com` is verified, its sending-only domain-restricted credential stays outside Git, and verified-TLS SMTP authentication passed (235). Actual inbox/login/reset acceptance remains. No email has been sent by these setup checks.

**Owner cost decision:** keep Supabase Free; do not require/purchase Pro or paid PITR now. [ADR 0023](../adr/0023-free-tier-production-recovery.md) defines a separate `free_pilot` recovery mode. A real fresh encrypted PROD application export restored into an isolated PostgreSQL **17.12** cluster with private Unix sockets/no TCP; all 41 table counts, migration digests, project identity and stable key fingerprint matched. Cleanup completed and only the separate authenticated pilot receipt was recorded. Full `recovery_verified_at` remains unset. This is application-database coverage, excluding managed Auth, R2 media, deletion-aware full recovery and scheduled independent backups. Export before/after controlled PROD tests; no paid project or DEV pause was needed.

The next reviewed release prepares PROD `DCB_RECOVERY_PROFILE=free_pilot` and enables intake/live-purchase switches only with a valid recent project/key/migration-bound receipt. Missing, altered or expired evidence fails closed; signed callbacks remain available during a pause. The currently deployed guarded code is unchanged. Actual signup/inbox/session, live checkout/settlement/refund and wallet/device acceptance follow the owner's approval of that new deployment. Full public-launch/operations stories remain open.

No Twilio account exists. [Exact free signup and later PROD service/sender steps](TWILIO_PROD_SETUP.md) distinguish the current 30-day predefined-content trial from real custom OTP/card-link sending. Do not buy a number, upgrade or enable PROD texts yet. DEV/UAT retain their outboxes; no fake PROD delivery is substituted. PostgreSQL remains the database; private R2 stores artwork/backups.
<!-- /dcb-prod-hosted-progress-2026-12-09 -->

Verified 8 December 2026 using the connected **Stripe** plugin connection selected by the owner. This records verified account configuration, DEV/UAT deployment and hosted sandbox card acceptance. Wallet/device and PROD acceptance remain separate.

## Environment access

| Environment | Connected account | Verified setup | Remaining work |
| --- | --- | --- | --- |
| DEV | TheDigitalCardBox sandbox · `acct_1UZj9hKv3LwCqCu4` · sandbox only | Existing four one-time USD prices; enabled eight-event webhook; account-owned cards/Apple Pay/Amazon Pay on | Payment/refund release deployed and card acceptance passed; Google Pay, PayPal and wallet/product/device acceptance remain |
| UAT / TEST | TheDigitalCardBox UAT · `acct_1UkbKi3TfVCV41dt` · sandbox only | Four exact prices, private API key and signing secret installed; eight-event UAT webhook registered; website-created unpaid checkout and signature/replay/mode probes pass | Release deployed and card payment/refund/explicit outbox acceptance passed; Google Pay, PayPal and wallet/product/device acceptance remain |
| PROD | TheDigitalCardBox · `acct_1UZwDn34ZfXpgY0v` · live mode | Charges/payouts enabled; all four Stripe methods on; approved live prices/Worker Price bindings and PROD Supabase connection installed | Private live API key/database configuration, backend/storage/domain, webhook and live/device acceptance |

The owner confirmed the Dashboard’s two existing sandbox entries: **TheDigitalCardBox sandbox** (`acct_1UZj9hKv3LwCqCu4`) is DEV, and **Test mode** (`acct_1UZwDn34ZfXpgY0v`) is the default test-mode environment. The API labels that second context **TheDigitalCardBox**, which caused the earlier ambiguity. It has no active USD prices or webhook endpoints; its account-owned cards/Apple Pay/Amazon Pay are on and Google Pay is off. The owner explicitly chose and then created/connected the separate general **TheDigitalCardBox UAT** sandbox (`acct_1UkbKi3TfVCV41dt`) instead of using default Test mode for UAT. It is exposed through the connection named **Primary**; the explicit UAT account target now identifies that connection unambiguously. Neither existing environment is PROD. No `livemode=true` context is exposed.

The connected Stripe tools cannot create a general business-owned sandbox; the owner completed that Dashboard step. An anonymous CLI sandbox or Stripe Connect seller account is not a substitute. DEV, default Test mode and their existing data/settings remain unchanged. Test-mode capability/onboarding flags do not establish live readiness. [Stripe’s sandbox guidance](https://docs.stripe.com/sandboxes) recommends separate general sandboxes for new integration environments.

## DEV resources to retain

| Application setting | Existing Price ID | Product ID | USD amount |
| --- | --- | --- | --- |
| `STRIPE_PRICE_PREMIUM_CARD` | `price_1UZwToKv3LwCqCu4mzsgDFyN` | `prod_Vb8l3UFa09uPXR` | $4.99 |
| `STRIPE_PRICE_BOOK_SMALL` | `price_1UaljzKv3LwCqCu4cR1MhwJA` | `prod_VbzjZzJ0RswcCY` | $15.00 |
| `STRIPE_PRICE_BOOK_MEDIUM` | `price_1UallpKv3LwCqCu4VbLYQYTx` | `prod_VbzlQihvRjeNa9` | $30.00 |
| `STRIPE_PRICE_BOOK_LARGE` | `price_1UalmoKv3LwCqCu4avBibdYk` | `prod_VbzmheQ0rYzzsC` | $79.00 |

All four are active, one-time, per-unit USD sandbox prices without recurrence or quantity transforms, attached to their matching active TheDigitalCardBox products. An unrelated `myproduct` CLI test product was left untouched. Do not create duplicate products or replace existing DEV IDs/secrets to repeat setup.

Webhook `we_1UaUuUKv3LwCqCu4jjkK8qUs` is enabled for:
`https://digitalcardbox-app-dev.rcummings71300.workers.dev/api/billing/stripe/webhook`.
It has all eight required events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `refund.created`, `refund.updated`, `refund.failed`, `charge.dispute.created`.
Its snapshot API version is `2026-10-28.endive`, matching the existing reviewed adapter. This account-verification step does not migrate API versions or rotate signing secrets. The existing webhook signing secret was neither fetched nor replaced.

## DEV wallets and application flag

The website uses the account-owned default configuration `pmc_1UZjAHKv3LwCqCu4zx2BBFHo` (`application=null`, `is_default=true`). App-owned/Managed Payments configurations returned by the plugin are separate; their wallet switches do not establish the website’s settings.

| Method | Account-owned setting at verification |
| --- | --- |
| Credit cards | Available; preference on; effective value on |
| Apple Pay | Available; preference on; effective value on |
| Google Pay | Unavailable; preference off; effective value off |
| Amazon Pay | Available; preference on; effective value on |

**Owner action — Google Pay:** open the existing DEV sandbox in [Stripe Dashboard](https://dashboard.stripe.com/), then **Settings → Payment methods → Google Pay → Turn on**. Use the account-owned configuration for this website. Return to the method list and verify it is enabled. The plugin exposes only read operations for payment-method configurations, so this switch could not be changed through its tools. If Stripe asks for activation information, complete it inside Stripe. No Google developer API registration is needed for this hosted Checkout integration. See [the DEV Google Pay instructions](PAYMENT_PROVIDER_SETUP_DEV.md#google-pay).

After verifying Amazon Pay’s account-owned activation, `wrangler.dev.jsonc` now prepares `vars.STRIPE_AMAZON_PAY_ENABLED="true"` for the stable DEV release (now deployed). The preview flag stays false until that preview’s own account/settings are verified. Stable UAT’s flag is separately prepared as true after its own verification below; UAT previews and PROD remain off/default-off. A tracked flag is not a deployed flag, and method availability in a customer’s checkout still depends on Stripe/device/account eligibility. Test Apple Pay, Google Pay and Amazon Pay separately after the release; opening a checkout does not prove payment.

## UAT resources created and verified — 8 December 2026

| Application setting | UAT Price ID | Product ID | USD amount |
| --- | --- | --- | --- |
| `STRIPE_PRICE_PREMIUM_CARD` | `price_1UkbOH3TfVCV41dtQHRVssh7` | `prod_dcb_uat_premium_card_v1` | $4.99 |
| `STRIPE_PRICE_BOOK_SMALL` | `price_1UkbOV3TfVCV41dtpt2q2IL0` | `prod_dcb_uat_book_small_v1` | $15.00 |
| `STRIPE_PRICE_BOOK_MEDIUM` | `price_1UkbOZ3TfVCV41dt7Khn7BMP` | `prod_dcb_uat_book_medium_v1` | $30.00 |
| `STRIPE_PRICE_BOOK_LARGE` | `price_1UkbOc3TfVCV41dt0N40fQZj` | `prod_dcb_uat_book_large_v1` | $79.00 |

The sandbox initially had no products, prices or webhook endpoints. All four created prices are active, per-unit, one-time USD sandbox prices with exact fixed amounts and no recurrence/quantity transforms. Stable product IDs, unique `dcb_uat_*_usd_v1` lookup keys and UAT metadata support reconciliation before any retry. Tax behavior matches the existing DEV price configuration (`exclusive`); no tax rates, automatic tax, subscriptions, real charges or customer records were created. This is test configuration, not a production tax decision.

All four Price IDs are installed as bindings on the existing **digitalcardbox-app-test** Worker. The owner privately installed its API key, and the agent registered the required UAT webhook and installed its signing secret through Wrangler’s masked prompt. `/api/config` now reports connected sandbox billing configured/enabled, with premium cards and books enabled. GET `/api/billing/stripe/webhook` returns the expected 405 handler response. Actual Stripe-delivered notifications, completed sandbox payments/refunds and wallet/device acceptance remain separate from the checks below. A command accidentally created an unused `digitalcardbox-app-test-test` Worker; it was deleted and the correct Worker’s four bindings were verified. With `--env test`, use the configured environment name and omit a `--name` override to avoid a second `-test` suffix.

Account-owned configuration `pmc_1UkbKu3TfVCV41dtFFNWh68j` has cards/Apple Pay/Amazon Pay available and on; Google Pay is off. Enable Google Pay in the **UAT** sandbox’s Settings → Payment methods. Stable UAT `env.test.vars.STRIPE_AMAZON_PAY_ENABLED` is now prepared as true after this verification; UAT previews stay false and PROD is unchanged. The reviewed code/flag release is now deployed; fresh UAT sessions include card/Amazon Pay. Account and device eligibility still determine display.

### Install the UAT API key privately

In **TheDigitalCardBox UAT → Developers → API keys**, choose **Create restricted key**. If Stripe asks whether the key is for your own integration or another website, choose your own integration. Name it **TheDigitalCardBox UAT website** and set Prices Read, Checkout Sessions Write, Customers Write, Payment Intents Read, Refunds Write and Disputes Read. Leave other resources at None, then create/save the restricted **test** key (`rk_test_…`). Write permissions include the corresponding read operations. These permissions follow the application’s actual API operations; [Stripe’s restricted-key reference](https://docs.stripe.com/keys/restricted-api-keys) explains the Read/Write/None permission model. Keep all other permissions off unless a verified application call needs them. Standalone operator refunds require Refunds Write; the earlier event-only Refunds Read instruction is insufficient for that route.

From Terminal, use the reviewed preparation checkout while it is present:

```sh
cd /private/tmp/dcb-production-readiness
nvm use 22
npx wrangler secret put STRIPE_SECRET_KEY --config wrangler.jsonc --env test
```

Paste the new **UAT** key only into Wrangler’s private prompt; never into chat or Git. **Completed by owner:** the key is installed and its Prices/Customers/Checkout access was validated through the website-created unpaid sandbox checkout below. The agent subsequently registered the UAT webhook and privately installed its signing secret. The reviewed release and hosted card payment/refund now pass below; wallet/device and remaining product acceptance stay pending. Existing DEV and live keys are not reused.

## Complete UAT and PROD access

1. **Completed by owner:** on the Sandboxes page, create **TheDigitalCardBox UAT**. Leave **Copy live account to sandbox** enabled to copy the starting country/settings/capabilities without ongoing synchronization; this does not copy live purchases or establish completed UAT acceptance. Click **Create sandbox**. [Creation steps](https://docs.stripe.com/sandboxes/dashboard/manage#create-a-sandbox), [copy behavior](https://docs.stripe.com/sandboxes/dashboard/sandbox-settings).
2. **Completed and verified:** UAT is connected as `acct_1UkbKi3TfVCV41dt` through **Primary**, in sandbox mode. Retain the existing DEV connection. Do not substitute the existing **Test mode** entry or paste API keys into chat.
3. **UAT base Stripe configuration completed:** four prices, private key and webhook signing secret are installed; the eight-event endpoint is registered and the application/synthetic signature probes below pass. Release and actual Stripe card delivery/payment/refund are completed below; finish remaining wallet/product/device and owner acceptance.
4. For PROD, exit Sandboxes to the business’s live account, complete business-owner onboarding inside Stripe, and grant that account’s actual live-mode context separately. The agent must announce any switch to live mode before its operations. No live context is currently exposed.
5. Keep PROD customer intake/live purchases closed until merchant onboarding, endpoint/identity/recovery readiness, provider acceptance and owner release gates pass. The customer PROD URL remains `https://thedigitalcardbox.com`.

Exact registration and callback instructions: [DEV](PAYMENT_PROVIDER_SETUP_DEV.md), [UAT](PAYMENT_PROVIDER_SETUP_UAT.md), [PROD](PAYMENT_PROVIDER_SETUP_PROD.md). Separate PayPal Business REST apps remain required for PayPal purchases; this Stripe account does not provision them or handle external gift transfers.

## Initial UAT webhook and installed-key verification — before the 8 December release

Webhook **`we_1UkbeF3TfVCV41dtdkyn4Nix`** is enabled at:
`https://digitalcardbox-app-test.rcummings71300.workers.dev/api/billing/stripe/webhook`.
It subscribes only to UAT’s own account (`@self`), with **snapshot** payloads at **`2026-10-28.endive`**, matching the reviewed adapter, and exactly the eight required events listed for DEV above. It was created through Stripe’s v2 event-destination API, then read back through the v1 webhook-endpoint API. The public endpoint ID/configuration are recorded here; its signing secret was transferred directly from the provider response into Wrangler’s masked private prompt and was not printed or stored in a repository/file. The owner’s API key was never retrieved by the agent.

Verification on the deployed UAT Worker:

| Check | Evidence and limit |
| --- | --- |
| Configuration | `/api/config`: connected, sandbox, billing configured/enabled, premium cards/books enabled |
| Installed API key | Website created one $4.99 sandbox checkout for reserved fictional sender/recipient data; authoritative Stripe retrieval matched the application order, USD 499 total and `payment_status=unpaid` |
| Unpaid boundary | No premium entitlement granted; draft revoked afterward; zero purchase/recipient texts; no payment attempted |
| Invalid signature | Explicitly synthetic nonfinancial configuration event rejected with HTTP 400 |
| Valid signature | Same benign sandbox probe accepted with HTTP 200 and `received=true` |
| Replay | Replay returned HTTP 200 with `repeated=true` |
| Wrong mode | Correctly signed synthetic live-mode payload rejected by UAT with HTTP 400 |
| Provider listener | Enabled, correct URL/version/eight events and sandbox mode read back from Stripe |

The signature probe used an unsupported, clearly labelled `dcb.configuration_probe` event, which creates no purchase/entitlement and does not count as a Stripe-generated payment event. It verifies the deployed HMAC/replay/mode boundary, **not actual Stripe-origin notification delivery or a paid/refunded transaction**. The fictional test buyer/checkout remain in sandbox history; the private card draft was revoked. Its unpaid provider Checkout Session remains open until normal expiry; no checkout capability URL is published here. A documented reserved operator login attempt was rejected, so that diagnostic was not used and authentication policy was not changed.

Before the release, the deployed checkout returned `payment_method_types=["card"]`. Apple Pay remains subject to device eligibility under card checkout, Google Pay is still off in DEV/UAT, and account-level Amazon Pay activation does not change that old deployed session configuration. The prepared stable DEV/UAT Amazon flags and separate PayPal flows still require the reviewed application release and UAT acceptance. No PROD live-mode context is exposed, and the customer PROD API/webhook URLs still return 404. That initial configuration-only verification performed no payment, refund, live traffic or code release. The later hosted release results below supersede its deployment/card-acceptance status.


## Hosted release verification — 8 December 2026

The owner authorized DEV then UAT under [ADR 0022](../adr/0022-dev-uat-payment-release.md). Master/PROD was not promoted. Existing SQLite Durable Object identities and field keys were retained; no PostgreSQL data cutover or real SMS activation occurred.

| Release | Checked source and successful deployment |
| --- | --- |
| DEV dependency/payment | [#120](https://github.com/rcummings713/digitalcardbox-app/pull/120), [#121](https://github.com/rcummings713/digitalcardbox-app/pull/121); [payment deployment 48226688105](https://github.com/rcummings713/digitalcardbox-app/actions/runs/48226688105) |
| Refund correction | [#123](https://github.com/rcummings713/digitalcardbox-app/pull/123); [full checks 48228246564](https://github.com/rcummings713/digitalcardbox-app/actions/runs/48228246564); [DEV deployment 48228952799](https://github.com/rcummings713/digitalcardbox-app/actions/runs/48228952799), commit `39c8787337bfdd6f6338d7bac5435e72b69a0563` |
| UAT promotion | [#122](https://github.com/rcummings713/digitalcardbox-app/pull/122); [promotion checks 48228961120](https://github.com/rcummings713/digitalcardbox-app/actions/runs/48228961120); [TEST deployment 48229959820](https://github.com/rcummings713/digitalcardbox-app/actions/runs/48229959820), commit `cc0818f75830fee988c5db4abd272e260aeb3a76` |

Full CI covered the build, API, PostgreSQL 17, native Worker, customer/accessibility and connected browser suites, dependency audit, secret scan and deployment planning. The focused refund regression suite passed 38 billing/standalone tests. A fresh deployment-job assembly also generated successful DEV/TEST dry-run bundles; backend generation now happens inside the deployment job.

| Hosted check | Result |
| --- | --- |
| Public DEV/UAT API | Both return HTTP 200, sandbox billing enabled and all five method labels. PayPal is disabled; Google Pay's application `configured` value is not evidence of provider activation. |
| Fresh Stripe session configuration | Both sandboxes return card/Amazon Pay in new hosted sessions; no wallet payment is inferred from that list. |
| DEV card payment | Cashless $4.99 test payment; application return held, stored entitlement granted by actual Stripe notification; draft and note preserved, zero automatic recipient messages. |
| DEV partial/full refunds | $2.00 successful refund retained entitlement; remaining $2.99 revoked it, with total $4.99. Actual refund-created/updated notifications delivered with zero pending webhooks; note preserved. |
| UAT migration preservation | The unpaid order, private session, original note and Stripe reference created before promotion survived migration and subsequently completed payment/refund. |
| UAT card/Send/privacy | Actual $4.99 payment notification granted entitlement without automatic Send. Missing confirmation was rejected; explicit confirmation queued exactly one reserved test-outbox recipient message and no real SMS. Recipient view omitted contact/order data. |
| UAT full refund | Actual $4.99 refund and both notifications passed; premium access removed while the free private card/note remained accessible. |
| Fresh UAT return | A second, fresh card/Amazon-configured checkout completed a test card payment and normal browser return, then a full refund with zero pending notifications. The earlier retained checkout showed a provider connection error before Stripe confirmed payment; the fresh retest passed. |
| Cleanup | All successful diagnostic charges fully refunded and all diagnostic cards revoked. Private capability URLs/cookies are not published. One extra method-only checkout remains unpaid until provider expiry, with its app card revoked. |
| PROD | Customer `https://thedigitalcardbox.com/api/config` still HTTP 404; no live context, live charge or production deployment claimed. |

Provider trace IDs (sandbox history only; no private checkout URL):

- DEV order `53c9d74d-5b58-47e5-8a44-5404410caab7`, payment `pi_3UkccdKv3LwCqCu42r9q16QF`, refunds `re_3UkccdKv3LwCqCu42JE76mnz` / `re_3UkccdKv3LwCqCu42Wrsd5Kh`.
- Preserved UAT order `c95f861f-2ffa-41ec-8c73-1a49dc359fdf`, payment `pi_3Ukcoj3TfVCV41dt0BCx8Yvt`, refund `re_3Ukcoj3TfVCV41dt0M7YUGG6`.
- Fresh UAT order `6e7c0670-2ac6-4774-9e64-419fc6392d52`, payment `pi_3Ukcsb3TfVCV41dt0ikfNG4I`, refund `re_3Ukcsb3TfVCV41dt03AVtjaV`.

The initial DEV diagnostic exposed a real bug: Refund API objects omit `livemode`. #123 accepts their actual shape while preserving signed-event and authoritative-session mode, amount/currency, original payment reference and terminal state checks. Dispute mode remains required and explicit conflicting fields remain rejected. Earlier fixtures incorrectly supplied this field; regression fixtures now omit it. Stripe fully refunded the initial diagnostic and its card is revoked. Its historical failed test events `evt_3UkcKZKv3LwCqCu41kkvq2q1` and `evt_3UkcKZKv3LwCqCu41mi3D2Jh` were pending during the initial diagnostic; the 9 December readback now shows both retried successfully with zero pending deliveries to the existing DEV endpoint. Repeated post-fix DEV/UAT notifications delivered successfully.

**Owner work remains:** create the separate DEV/UAT PayPal sandbox REST apps (neither exists yet), register their eight-event webhooks and install the four private values; activate/confirm Google Pay in both Stripe sandboxes; exercise Apple Pay/Google Pay/Amazon Pay on eligible devices; complete remaining product acceptance and owner sign-off. No real wallet login or transfer was attempted. PROD remains subject to its separate live onboarding, endpoint, identity, media, recovery, security and approval gates.


## Initial Stripe-only launch request — 9 December 2026

The owner deferred PayPal product checkout and requested immediate legitimate PROD card/wallet purchases. PayPal setup is removed from current launch requirements. All four plugin links were checked again: DEV, duplicate DEV, dedicated UAT and default Test mode still report livemode=false; no live account context is available. DEV/UAT account-owned cards/Apple Pay/Amazon Pay are on and Google Pay is off. The plugin still exposes only reads for payment-method configurations. Connect the actual activated live account and enable Google Pay through the matching Dashboard settings; never send private keys in chat.

PROD Supabase is ACTIVE_HEALTHY on PostgreSQL 17 and migration 5, but a fresh read confirms dcb_runtime is absent and platform.deployment_metadata has zero records (no auth issuer or recovery acceptance). The private local postgres.json is absent; existing keys.env was detected without reading or changing it. The customer API returned 404 at the last HTTP check. Production runtime, domain, identity/media/recovery, live credentials/prices/webhook and verified wallet activation remain required. Live Amazon Pay has not been verified, so its PROD flag has not been enabled. Automatic approval review failed on a usage limit; blocked changes were not executed or retried through an alternative tool. The isolated preparation docs are updated locally; publishing and the reconciled main-checkout guide sync remain pending.


## Live Stripe preparation verified — 9 December 2026

The owner added the actual live context through the **Stripe** connection: `acct_1UZwDn34ZfXpgY0v`, `livemode=true`, display name **TheDigitalCardBox**. The same account ID also has a separate default Test mode context; always select the explicit mode. DEV/UAT sandbox accounts and their keys are retained. Live account checks report United States/USD, charges/payouts enabled and details submitted, with no currently/past-due or pending-verification fields. Stripe nevertheless reports `invalid_url_website_incomplete_under_construction` for its business website, currently `http://thedigitalcardbox.com/`; completing the real customer site remains necessary.

After the owner enabled Google Pay in each account, all four methods (card, Apple Pay, Google Pay, Amazon Pay) read back available/on in these account-owned defaults:

| Environment | Account / mode | Default configuration |
| --- | --- | --- |
| DEV | `acct_1UZj9hKv3LwCqCu4` / sandbox | `pmc_1UZjAHKv3LwCqCu4zx2BBFHo` |
| UAT | `acct_1UkbKi3TfVCV41dt` / sandbox | `pmc_1UkbKu3TfVCV41dtFFNWh68j` |
| PROD | `acct_1UZwDn34ZfXpgY0v` / live | `pmc_1UZwEJ34ZfXpgY0vmQvi7AKD` |

The initial catalogue request was rejected by automatic approval review because it needed explicit approval of persistent live prices/tax behavior and the backend/domain was not ready. The owner then explicitly approved **tax-exclusive live prices matching DEV/UAT, while backend work continues**. The same configuration was submitted and successfully created, then read back verified. No live payment, subscription, tax-calculation setting or Payment Link was created.

| Setting | Live Price ID | Product ID | One-time USD |
| --- | --- | --- | --- |
| `STRIPE_PRICE_PREMIUM_CARD` | `price_1UkdJp34ZfXpgY0vpTgBiCvr` | `prod_dcb_prod_premium_card_v1` | $4.99 |
| `STRIPE_PRICE_BOOK_SMALL` | `price_1UkdJu34ZfXpgY0vExDi0vrH` | `prod_dcb_prod_book_small_v1` | $15 |
| `STRIPE_PRICE_BOOK_MEDIUM` | `price_1UkdJy34ZfXpgY0vb3oBfilv` | `prod_dcb_prod_book_medium_v1` | $30 |
| `STRIPE_PRICE_BOOK_LARGE` | `price_1UkdK134ZfXpgY0vsgTIXaOg` | `prod_dcb_prod_book_large_v1` | $79 |

All products/prices are active, live, USD, per-unit, one-time, `tax_behavior=exclusive`, with unique `dcb_prod_<product>_usd_v1` lookup keys and PROD metadata. All four IDs are installed through `wrangler secret bulk --config wrangler.jsonc --env prod` on existing **digitalcardbox-app**, omitting a name override. No existing resource was replaced. PROD `SUPABASE_URL` and its existing modern publishable key were installed through masked prompts; no key value was printed or committed, and recovery key bindings remain present.

Tracked PROD configuration now prepares `STRIPE_MODE=live` and `STRIPE_AMAZON_PAY_ENABLED=true`, after account activation was verified. DEV/UAT remain sandbox and preview flags are unchanged. `DCB_LIVE_PAYMENTS_ENABLED` / customer data gates remain closed; this source change has not been deployed to PROD. Build, nine existing production-mode/deployment tests and configuration-isolation checks pass.

### Private owner steps now pending

1. **Completed: live key binding installed.** For a future replacement, in live Stripe create restricted key **TheDigitalCardBox PROD website**: Prices Read, Checkout Sessions Write, Customers Write, Payment Intents Read, Refunds Write, Disputes Read, and Webhook Endpoints Read for diagnostics. In Mac Terminal from the preparation checkout and Node 22, run `npx wrangler secret put STRIPE_SECRET_KEY --config wrangler.jsonc --env prod`; paste the live key only into its private prompt.
2. **Completed: private PROD database configuration and restricted runtime login.** All five migration digests are verified and environment/key/auth-issuer identity is installed. Actual runtime credentials passed over verified TLS; existing encryption/recovery keys were preserved. Do not overwrite `postgres.json` or reset passwords to repeat setup. Recovery acceptance remains pending.
3. **Completed: owner activated R2.** Private `digitalcardbox-prod-backups` and `digitalcardbox-prod-media` now exist. Public access is disabled; no lifecycle rule deletes stored objects.
4. **Completed: Cloudflare MCP is authenticated.** Certificate upload and Hyperdrive creation succeeded through the connected account. The older Wrangler certificate-scope error no longer blocks setup.
5. **Pending: registrar nameserver change.** The complete owner-supplied DNS export is imported and verified, apex Worker routing and the `www` redirect are prepared. Follow PRODUCTION_DOMAIN_SETUP.md using `ashton.ns.cloudflare.com` / `tegan.ns.cloudflare.com`, then verify active DNS/HTTPS and business mail.

Cloudflare Hyperdrive listing did not contain `digitalcardbox-prod-postgres`. The current production Worker `/api/config` returns HTML/static UI; the customer domain `/api/config` returns 404. Public DNS still uses ns45/ns46.domaincontrol.com and parked A records 13.248.213.45/76.223.67.189, with Microsoft 365 MX routing. Complete the approved backend/storage/identity/recovery and domain connection, preserving mail, before activation. Register the eight-event live webhook and install its signing secret only after that endpoint is ready; none exists yet. Real live purchase/refund and individual wallet/device acceptance are still pending. PayPal remains deferred.


### Live API-key binding installed — 9 December 2026

After the owner ran the private installation command, `wrangler secret list --config wrangler.jsonc --env prod` confirms STRIPE_SECRET_KEY is present on existing digitalcardbox-app. Its value was not read or printed; actual API authentication/permissions must be verified once backend and signing-secret setup is ready. Draft PR #124 full CI passed (48237836452). Private postgres.json is still absent, and R2 still returns dashboard-activation-required code 10042. Database/storage/domain, live webhook and real purchase/refund/device acceptance remain pending; no live charge or PROD application deployment occurred.

### PROD database login verified — 9 December 2026

The owner completed private configuration using the supplied session pooler for `zkvccrybafxvnyxuocja`. The first read-only connection failed with `SELF_SIGNED_CERT_IN_CHAIN`; the official HTTPS-linked Supabase root CA was obtained and only `caFile` added to the existing 0600 configuration. Passwords, runtime password, recovery keys and all other fields were preserved. Certificate and hostname verification remain enabled.

`postgres-admin migrate` verified all five immutable migration digests and provisioned the restricted runtime role and environment/key/auth-issuer metadata. A separate connection using actual `dcb_runtime` credentials passed: migration reads allowed, migration UPDATE/recovery-metadata INSERT/audit DELETE/provider-event UPDATE denied. The role has no superuser, database/role creation, inheritance or RLS bypass. Browser private-schema usage is zero; Supabase security advisor has no findings. No customer data, recovery acceptance or deployment was created.

Cloudflare checks still show no expected Hyperdrive configuration and R2 activation-required code 10042. Certificate listing now identifies an additional concrete blocker: existing OAuth access lacks `ssl_certs:write` (API authentication error 10000); the owner has the scoped refresh command above. Hyperdrive must use the restricted login, trusted CA, `verify-full`, and disabled query caching. Customer domain/runtime, identity/SMS/recovery, signed live webhook and real purchase/refund/device checks remain pending.

### Hosted Cloudflare infrastructure prepared — 9 December 2026

Cloudflare MCP account matches existing PROD. Uploaded the officially verified Supabase root CA as `90deed5a-8a11-4f2b-9b5d-ecb79bcf16c1` and enabled it for Hyperdrive. Created `digitalcardbox-prod-postgres`, ID `81941ebdc42b4161848181964247e181`, against `db.zkvccrybafxvnyxuocja.supabase.co:5432/postgres` as `dcb_runtime`, with `verify-full`, query caching disabled and a five-connection origin limit. Creation validated the origin credentials; read-back settings match. Credentials were loaded privately and never placed in command arguments, logs or source. The PROD-only binding is prepared in `wrangler.jsonc`; the actual Worker spike awaits the reviewed deployment. DEV/UAT bindings/records/keys remain unchanged.

After owner-confirmed R2 activation, created `digitalcardbox-prod-backups` and `digitalcardbox-prod-media` in ENAM Standard storage. Both have `r2.dev` disabled, no custom domains, and only the provider's default incomplete-multipart cleanup rule; no stored-object deletion rule. R2 stores encrypted files, while Supabase PostgreSQL stores application/order/payment records. Installed PostgreSQL 17.11 client tools without starting a service; an actual encrypted application-schema export was uploaded to the private backup bucket and downloaded ciphertext matched its SHA-256. The original archive and private receipt remain outside Git. This is a database export/read-back, not complete recovery acceptance or a scheduled independent recovery service.

Created Cloudflare Free customer zone `356f5fdefee0ca6277a265a6ef62764b`. Imported and verified all 19 CNAME/MX/SRV/TXT records from the owner's registrar export, retaining Microsoft 365 and DEV sender DNS-only values/TTLs. The two exported SRV names were expanded and checked against authoritative DNS. Registrar SOA/NS and the invalid `A Parked` placeholder were excluded. Attached the apex to existing `digitalcardbox-app`; configured a `www`-only HTTP 301 with path/query preservation. The proxied `www` uses automatic TTL; all other imported records match exactly. Assigned nameservers are `ashton.ns.cloudflare.com` / `tegan.ns.cloudflare.com`; registrar change and actual HTTPS/mail acceptance remain pending.

Build, generated PROD binding types, PROD deployment dry run, nine production/deployment guard tests and PROD-only binding/closed-switch checks pass. No manual PROD application deployment, recovery approval or live charge occurred. Remaining work: checked backend promotion/deployment, DNS/HTTPS, hosted identity/email/SMS and full recovery, signed live webhook/runtime-key validation, then controlled real purchase/refund and eligible wallet/device acceptance. PayPal stays deferred.

CI on the first Hyperdrive-binding commit found two local Worker fixtures inheriting the hosted binding without a local emulator origin. The retained SQLite recovery and static-header fixtures now explicitly pin Hyperdrive to unreachable loopback; neither fixture needs a database connection and neither can reach PROD. The separate PostgreSQL Worker fixture retains its disposable restricted-role database. Full CI is rerun on the corrected commit before promotion.
