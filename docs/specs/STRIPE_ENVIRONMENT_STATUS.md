# Stripe environment setup status

Verified 8 December 2026 using the connected **Stripe** plugin connection selected by the owner. This is an account-configuration record; it is not payment/device acceptance or a deployment record.

## Environment access

| Environment | Connected account | Verified setup | Remaining work |
| --- | --- | --- | --- |
| DEV | TheDigitalCardBox sandbox · `acct_1UZj9hKv3LwCqCu4` · sandbox only | Existing four one-time USD prices; enabled eight-event webhook; account-owned cards/Apple Pay/Amazon Pay on | Turn on Google Pay; release prepared code/configuration; actual sandbox/device acceptance |
| UAT / TEST | Not yet identified: another test-mode account is visible, but its purpose needs Dashboard confirmation | No resources created | Identify the dedicated UAT sandbox before creating its own products/prices/webhook/credentials |
| PROD | Live account not exposed by the selected connection | None claimed | Complete business-owner onboarding inside Stripe; add the live account to the plugin; configure its own live resources after endpoint/release readiness |

The owner’s additional **Stripe** connections now load. They expose two distinct test-mode account contexts: existing DEV `acct_1UZj9hKv3LwCqCu4` (also returned by one additional connection), and **TheDigitalCardBox** `acct_1UZwDn34ZfXpgY0v`. The latter has no active USD prices or webhook endpoints; its account-owned cards/Apple Pay/Amazon Pay are on and Google Pay is off. Its role is not yet confirmed: it could be a dedicated sandbox or the business account connected in test mode. There is no `livemode=true` context. The owner is checking the Dashboard account picker before any environment-specific writes. Test-mode capability/onboarding flags do not establish live readiness; copied sandbox settings/placeholder business data can look ready. The connection named **Primary** remains uninspected. Do not reuse it for UAT or change its mode to simulate live access. No Stripe sandbox-create operation is exposed in the connected API tools; create the missing UAT sandbox in Dashboard → account picker → Sandboxes → Create sandbox, named `TheDigitalCardBox UAT`, then add it through the plugin’s account-access screen. Grant the business’s existing live account separately; creating a Stripe Connect seller account is not a substitute.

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

1. Create/select `TheDigitalCardBox UAT` in Stripe Dashboard’s sandbox selector. Keep its credentials and records separate from DEV.
2. In the Stripe plugin’s **Manage account access** flow, retain DEV and add the UAT sandbox plus the business live account. Do not paste keys into chat.
3. Confirm when account access has been saved so the agent can refresh its account list. Actual switching to live mode must be announced before any live-account operations.
4. The agent can then inspect/reuse or create each environment’s four exact prices and required webhook, verify its method settings and install private values through the approved secret flow where supported. Existing DEV resources remain unchanged.
5. Keep PROD customer intake/live purchases closed until merchant onboarding, endpoint/identity/recovery readiness, provider acceptance and the owner’s release gates pass. The customer PROD URL remains `https://thedigitalcardbox.com`.

Exact registration and callback instructions: [DEV](PAYMENT_PROVIDER_SETUP_DEV.md), [UAT](PAYMENT_PROVIDER_SETUP_UAT.md), [PROD](PAYMENT_PROVIDER_SETUP_PROD.md). Separate PayPal Business REST apps remain required for PayPal purchases; this Stripe account does not provision them or handle external gift transfers.

Account identification: in Stripe Dashboard, open the account picker at the top left and determine whether **TheDigitalCardBox** (account ending `XpgY0v`) is the live business account or appears under **Sandboxes**. If it is the business account, retain it for PROD and grant its actual live context; create/select a separate named UAT sandbox. If it is a sandbox, confirm its UAT purpose before creating resources. [Stripe sandbox settings and copied capabilities](https://docs.stripe.com/sandboxes/dashboard/sandbox-settings).
