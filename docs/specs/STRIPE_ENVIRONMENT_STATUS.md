# Stripe environment setup status

Verified 8 December 2026 using the connected **Stripe** plugin connection selected by the owner. This is an account-configuration record; it is not payment/device acceptance or a deployment record.

## Environment access

| Environment | Connected account | Verified setup | Remaining work |
| --- | --- | --- | --- |
| DEV | TheDigitalCardBox sandbox · `acct_1UZj9hKv3LwCqCu4` · sandbox only | Existing four one-time USD prices; enabled eight-event webhook; account-owned cards/Apple Pay/Amazon Pay on | Turn on Google Pay; release prepared code/configuration; actual sandbox/device acceptance |
| UAT / TEST | TheDigitalCardBox UAT · `acct_1UkbKi3TfVCV41dt` · sandbox only | Four exact prices, private API key and signing secret installed; eight-event UAT webhook registered; website-created unpaid checkout and signature/replay/mode probes pass | Enable Google Pay; release prepared Amazon/PayPal code/configuration; verify actual Stripe delivery and completed payment/refund/device acceptance |
| PROD | Live account not exposed by the selected connection | None claimed | Complete business-owner onboarding inside Stripe; add the live account to the plugin; configure its own live resources after endpoint/release readiness |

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

After verifying Amazon Pay’s account-owned activation, `wrangler.dev.jsonc` now prepares `vars.STRIPE_AMAZON_PAY_ENABLED="true"` for the next stable DEV release. The preview flag stays false until that preview’s own account/settings are verified. Stable UAT’s flag is separately prepared as true after its own verification below; UAT previews and PROD remain off/default-off. A tracked flag is not a deployed flag, and method availability in a customer’s checkout still depends on Stripe/device/account eligibility. Test Apple Pay, Google Pay and Amazon Pay separately after the release; opening a checkout does not prove payment.

## UAT resources created and verified — 8 December 2026

| Application setting | UAT Price ID | Product ID | USD amount |
| --- | --- | --- | --- |
| `STRIPE_PRICE_PREMIUM_CARD` | `price_1UkbOH3TfVCV41dtQHRVssh7` | `prod_dcb_uat_premium_card_v1` | $4.99 |
| `STRIPE_PRICE_BOOK_SMALL` | `price_1UkbOV3TfVCV41dtpt2q2IL0` | `prod_dcb_uat_book_small_v1` | $15.00 |
| `STRIPE_PRICE_BOOK_MEDIUM` | `price_1UkbOZ3TfVCV41dt7Khn7BMP` | `prod_dcb_uat_book_medium_v1` | $30.00 |
| `STRIPE_PRICE_BOOK_LARGE` | `price_1UkbOc3TfVCV41dt0N40fQZj` | `prod_dcb_uat_book_large_v1` | $79.00 |

The sandbox initially had no products, prices or webhook endpoints. All four created prices are active, per-unit, one-time USD sandbox prices with exact fixed amounts and no recurrence/quantity transforms. Stable product IDs, unique `dcb_uat_*_usd_v1` lookup keys and UAT metadata support reconciliation before any retry. Tax behavior matches the existing DEV price configuration (`exclusive`); no tax rates, automatic tax, subscriptions, real charges or customer records were created. This is test configuration, not a production tax decision.

All four Price IDs are installed as bindings on the existing **digitalcardbox-app-test** Worker. The owner privately installed its API key, and the agent registered the required UAT webhook and installed its signing secret through Wrangler’s masked prompt. `/api/config` now reports connected sandbox billing configured/enabled, with premium cards and books enabled. GET `/api/billing/stripe/webhook` returns the expected 405 handler response. Actual Stripe-delivered notifications, completed sandbox payments/refunds and wallet/device acceptance remain separate from the checks below. A command accidentally created an unused `digitalcardbox-app-test-test` Worker; it was deleted and the correct Worker’s four bindings were verified. With `--env test`, use the configured environment name and omit a `--name` override to avoid a second `-test` suffix.

Account-owned configuration `pmc_1UkbKu3TfVCV41dtFFNWh68j` has cards/Apple Pay/Amazon Pay available and on; Google Pay is off. Enable Google Pay in the **UAT** sandbox’s Settings → Payment methods. Stable UAT `env.test.vars.STRIPE_AMAZON_PAY_ENABLED` is now prepared as true after this verification; UAT previews stay false and PROD is unchanged. The flag still needs the reviewed code release; it does not change the already deployed Worker by itself.

### Install the UAT API key privately

In **TheDigitalCardBox UAT → Developers → API keys**, choose **Create restricted key**. If Stripe asks whether the key is for your own integration or another website, choose your own integration. Name it **TheDigitalCardBox UAT website** and set Prices Read, Checkout Sessions Write, Customers Write, Payment Intents Read, Refunds Write and Disputes Read. Leave other resources at None, then create/save the restricted **test** key (`rk_test_…`). Write permissions include the corresponding read operations. These permissions follow the application’s actual API operations; [Stripe’s restricted-key reference](https://docs.stripe.com/keys/restricted-api-keys) explains the Read/Write/None permission model. Keep all other permissions off unless a verified application call needs them. Standalone operator refunds require Refunds Write; the earlier event-only Refunds Read instruction is insufficient for that route.

From Terminal, use the reviewed preparation checkout while it is present:

```sh
cd /private/tmp/dcb-production-readiness
nvm use 22
npx wrangler secret put STRIPE_SECRET_KEY --config wrangler.jsonc --env test
```

Paste the new **UAT** key only into Wrangler’s private prompt; never into chat or Git. **Completed by owner:** the key is installed and its Prices/Customers/Checkout access was validated through the website-created unpaid sandbox checkout below. The agent subsequently registered the UAT webhook and privately installed its signing secret. Actual Stripe delivery, completed payments/refunds, device acceptance and the reviewed release remain pending. Existing DEV and live keys are not reused.

## Complete UAT and PROD access

1. **Completed by owner:** on the Sandboxes page, create **TheDigitalCardBox UAT**. Leave **Copy live account to sandbox** enabled to copy the starting country/settings/capabilities without ongoing synchronization; this does not copy live purchases or establish completed UAT acceptance. Click **Create sandbox**. [Creation steps](https://docs.stripe.com/sandboxes/dashboard/manage#create-a-sandbox), [copy behavior](https://docs.stripe.com/sandboxes/dashboard/sandbox-settings).
2. **Completed and verified:** UAT is connected as `acct_1UkbKi3TfVCV41dt` through **Primary**, in sandbox mode. Retain the existing DEV connection. Do not substitute the existing **Test mode** entry or paste API keys into chat.
3. **UAT base Stripe configuration completed:** four prices, private key and webhook signing secret are installed; the eight-event endpoint is registered and the application/synthetic signature probes below pass. Complete actual Stripe delivery/payment/refund/device acceptance and the reviewed feature release.
4. For PROD, exit Sandboxes to the business’s live account, complete business-owner onboarding inside Stripe, and grant that account’s actual live-mode context separately. The agent must announce any switch to live mode before its operations. No live context is currently exposed.
5. Keep PROD customer intake/live purchases closed until merchant onboarding, endpoint/identity/recovery readiness, provider acceptance and owner release gates pass. The customer PROD URL remains `https://thedigitalcardbox.com`.

Exact registration and callback instructions: [DEV](PAYMENT_PROVIDER_SETUP_DEV.md), [UAT](PAYMENT_PROVIDER_SETUP_UAT.md), [PROD](PAYMENT_PROVIDER_SETUP_PROD.md). Separate PayPal Business REST apps remain required for PayPal purchases; this Stripe account does not provision them or handle external gift transfers.

## UAT webhook and installed-key verification — 8 December 2026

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

The already deployed checkout returned `payment_method_types=["card"]`. Apple Pay remains subject to device eligibility under card checkout, Google Pay is still off in DEV/UAT, and account-level Amazon Pay activation does not change that old deployed session configuration. The prepared stable DEV/UAT Amazon flags and separate PayPal flows still require the reviewed application release and UAT acceptance. No PROD live-mode context is exposed, and the customer PROD API/webhook URLs still return 404. No actual payment, refund, live traffic or application code release was performed during this verification.
