# Stripe environment setup status

Verified 8 December 2026 using the connected **Stripe** plugin connection selected by the owner. This is an account-configuration record; it is not payment/device acceptance or a deployment record.

## Environment access

| Environment | Connected account | Verified setup | Remaining work |
| --- | --- | --- | --- |
| DEV | TheDigitalCardBox sandbox · `acct_1UZj9hKv3LwCqCu4` · sandbox only | Existing four one-time USD prices; enabled eight-event webhook; account-owned cards/Apple Pay/Amazon Pay on | Turn on Google Pay; release prepared code/configuration; actual sandbox/device acceptance |
| UAT / TEST | Dedicated `TheDigitalCardBox UAT` sandbox selected by owner; creation/connection pending | No resources created | Create the new general sandbox, connect it, then provision its own products/prices/webhook/credentials |
| PROD | Live account not exposed by the selected connection | None claimed | Complete business-owner onboarding inside Stripe; add the live account to the plugin; configure its own live resources after endpoint/release readiness |

The owner confirmed the Dashboard’s two existing sandbox entries: **TheDigitalCardBox sandbox** (`acct_1UZj9hKv3LwCqCu4`) is DEV, and **Test mode** (`acct_1UZwDn34ZfXpgY0v`) is the default test-mode environment. The API labels that second context **TheDigitalCardBox**, which caused the earlier ambiguity. It has no active USD prices or webhook endpoints; its account-owned cards/Apple Pay/Amazon Pay are on and Google Pay is off. The owner explicitly chose to create a separate general **TheDigitalCardBox UAT** sandbox instead of using default Test mode for UAT. Neither existing environment is PROD. No `livemode=true` context is exposed.

The connected Stripe tools cannot create a general business-owned sandbox. The owner must complete the Dashboard creation/connection step below; an anonymous CLI sandbox or Stripe Connect seller account is not a substitute. DEV, default Test mode and their existing data/settings remain unchanged. The connection named **Primary** remains uninspected. Test-mode capability/onboarding flags do not establish live readiness. [Stripe’s sandbox guidance](https://docs.stripe.com/sandboxes) recommends separate general sandboxes for new integration environments.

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

After verifying Amazon Pay’s account-owned activation, `wrangler.dev.jsonc` now prepares `vars.STRIPE_AMAZON_PAY_ENABLED="true"` for the next stable DEV release. The preview flag stays false until that preview’s own account/settings are verified. UAT and PROD flags remain unchanged. A tracked flag is not a deployed flag, and method availability in a customer’s checkout still depends on Stripe/device/account eligibility. Test Apple Pay, Google Pay and Amazon Pay separately after the release; opening a checkout does not prove payment.

## Complete UAT and PROD access

1. On the **Sandboxes** page already open in Stripe, click **Create**. Enter **TheDigitalCardBox UAT** as the name. Leave **Copy live account to sandbox** enabled to copy the starting country/settings/capabilities without ongoing synchronization; this does not copy live purchases or establish completed UAT acceptance. Click **Create sandbox**. [Creation steps](https://docs.stripe.com/sandboxes/dashboard/manage#create-a-sandbox), [copy behavior](https://docs.stripe.com/sandboxes/dashboard/sandbox-settings).
2. Open the new UAT sandbox and confirm its sandbox banner and unique account ID. In the Stripe plugin’s **Manage account access** flow, add this newly named sandbox while retaining DEV. Do not substitute the existing **Test mode** entry or paste API keys into chat.
3. Tell the agent when the new sandbox connection is saved. The agent will refresh the available contexts and verify the sandbox name/ID/mode before writing, then create/reuse the four exact USD prices and required UAT webhook when its handler/secrets are ready. Actual wallet/device and payment/refund acceptance remain separate.
4. For PROD, exit Sandboxes to the business’s live account, complete business-owner onboarding inside Stripe, and grant that account’s actual live-mode context separately. The agent must announce any switch to live mode before its operations. No live context is currently exposed.
5. Keep PROD customer intake/live purchases closed until merchant onboarding, endpoint/identity/recovery readiness, provider acceptance and owner release gates pass. The customer PROD URL remains `https://thedigitalcardbox.com`.

Exact registration and callback instructions: [DEV](PAYMENT_PROVIDER_SETUP_DEV.md), [UAT](PAYMENT_PROVIDER_SETUP_UAT.md), [PROD](PAYMENT_PROVIDER_SETUP_PROD.md). Separate PayPal Business REST apps remain required for PayPal purchases; this Stripe account does not provision them or handle external gift transfers.
