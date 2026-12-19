# TheDigitalCardBox production setup

**Deployment policy — 12 December 2026:** at the owner's explicit request,
checked `master` builds now deploy to PROD automatically, with no required
reviewer step. [ADR 0006](../adr/0006-deployment-environments.md) supersedes older
per-deployment approval references. Master PR/Build checks, the master-only
PROD environment rule, separate credentials/data, and feature/provider/recovery
acceptance remain required. Restore deployment reviewers only on a later owner
request.


9 December 2026 owner cost decision: retain **Supabase Free** while verifying
PROD. [ADR 0023](../adr/0023-free-tier-production-recovery.md) and the
[free recovery procedure](BACKUP_RECOVERY.md#free-tier-application-recovery)
replace the paid managed-backup prerequisite for this stage. A real encrypted
41-table PROD export restored on isolated local PostgreSQL 17.12 with matching
counts, migrations, identity/key and cleanup. Only the separate authenticated
pilot receipt is recorded; full recovery approval is unset. The next reviewed
release prepares intake/live purchases behind this explicit recovery mode.
The currently deployed guarded release remains closed until that deployment.
Hosted Auth URL/SMTP/templates/password policy are owner-confirmed; actual
inbox/session/purchase/refund/device acceptance remains. Keep Twilio off and
follow [free signup and later sender setup](TWILIO_PROD_SETUP.md). Do not buy a
plan, extra project or SMS number to complete initial account setup.

5 December 2026 · [PostgreSQL decision](../adr/0019-production-postgresql.md).

This guide separates deploying code from opening customer intake. DEV is the
connected integration site. This release promotes the same application to TEST
and prepares a guarded PROD backend. PROD never substitutes browser demo data,
fictional accounts, an SMS outbox, or a new random encryption key for missing
configuration. Until the requirements below are complete, the public pages work
but customer actions remain unavailable.

## 1. Use stable environment addresses

| Environment | Branch / Worker | Address |
| --- | --- | --- |
| DEV | `dev` / `digitalcardbox-app-dev` | https://digitalcardbox-app-dev.rcummings71300.workers.dev |
| TEST | `develop` / `digitalcardbox-app-test` | https://digitalcardbox-app-test.rcummings71300.workers.dev |
| PROD | `master` / `digitalcardbox-app` | https://thedigitalcardbox.com |

GitHub Actions builds/tests the release, then deploys these branches to their
matching Workers. Keep the separate existing GitHub environment deployment
tokens. Under the owner's 12 December instruction, PROD deploys automatically
after the checked `master` build, without a required-reviewer step. Retain the
master PR/Build and environment branch restrictions; use the newest master
commit. Deploy through GitHub Actions and verify the successful deployment and
live site. A push or a merged PR alone is not proof that PROD deployed.

The owner selected **https://thedigitalcardbox.com** as the customer PROD origin. The values below prepare that cutover; domain ownership alone does not connect the site. Complete [production domain setup](PRODUCTION_DOMAIN_SETUP.md), HTTPS and callback verification before activation. Preview and DEV records are not migrated into PROD.

## 2. Install PostgreSQL and private media storage

The owner selected managed PostgreSQL for PROD. Follow the complete
[PostgreSQL setup guide](POSTGRES_PRODUCTION_SETUP.md), beginning with
[Create the PROD project](POSTGRES_PROD_PROJECT_SETUP.md). It covers private
credentials, versioned migrations, the restricted application role, Hyperdrive
with caching disabled, private encrypted R2 artwork, native encrypted exports
and isolated recovery. The runtime fails closed until configured. DEV/TEST keep
their existing SQLite records; the old PROD namespace and encryption keys remain
recovery assets. The older waiting SQLite PROD workflow was canceled.

Never delete a namespace, regenerate keys, or substitute a blank database to fix
a deployment. No DEV data is copied to PROD. Inventory existing PROD records
before cutover; a reviewed importer is required if accepted real records exist.

Check configured PROD with the read-only operator command:

```sh
node scripts/storage-operations.mjs prod status --secrets-file "$HOME/Library/Application Support/TheDigitalCardBox/production-recovery/keys.env"
```

This reports driver/schema/recovery status without customer records. Production
backup/drill commands now use the private native PostgreSQL tool in the linked
guide. They no longer invoke the legacy full-snapshot Worker endpoints.

## 3. Configure the separate PROD Supabase project

Follow [Create Supabase projects for UAT and PROD](SUPABASE_UAT_PROD_SETUP.md) for exact project names, Site URLs, redirect URLs, email settings and what to share. Use **one TheDigitalCardBox PROD project for both managed Auth and PostgreSQL** under ADR 0019. Do not create a second Auth-only project or reuse DEV project `khisehiglabbldatbmpl`. Install only the publishable Auth key in `SUPABASE_PUBLISHABLE_KEY`; database access uses the separately restricted role/Hyperdrive configuration. No service-role API key or database administrator password belongs in the Worker.

### Authentication email with Resend

Create/verify a **production** sending subdomain such as
`auth.thedigitalcardbox.com` in Resend. The existing
`auth-dev.thedigitalcardbox.com` setup remains for DEV. At the domain registrar's
DNS page, add exactly the DKIM/SPF/MX records Resend shows for the new sending
subdomain. Do not replace nameservers, existing Microsoft mail MX/SPF, or root
mail records. The domain was shown under **Cheapnames.com** in the owner's
registrar account; use the actual authoritative DNS manager, not assumed GoDaddy
or Namecheap instructions. Wait for Resend's verification.

Create a sending-only Resend key restricted to the production sending domain.
In the PROD Supabase project's **Authentication → Emails → SMTP Settings**, use:

| Field | Value |
| --- | --- |
| Sender email | `no-reply@auth.thedigitalcardbox.com` after that exact domain verifies |
| Sender name | `TheDigitalCardBox` |
| Host | `smtp.resend.com` |
| Port | `465` |
| Username | `resend` |
| Password | The production domain-restricted Resend sending key |

This key belongs directly in Supabase SMTP settings; authentication email does
not need a Resend SDK/key in Cloudflare or the browser. Disable email click/open
tracking for authentication links. Set provider usage alerts and appropriate
rate limits. A successful SMTP login is not evidence that confirmation/recovery
reached a real inbox. [Resend SMTP](https://resend.com/docs/send-with-smtp),
[Supabase SMTP](https://supabase.com/docs/guides/auth/auth-smtp).

### Google and Apple

For Google, create a business-owned **Web application** OAuth client. Its
authorized redirect URI is **`<PROD_SUPABASE_URL>/auth/v1/callback`**, not the app's
callback. Put its client ID/secret in the PROD Supabase **Google** provider and
enable it. Configure the Google consent app's branding/privacy URLs and audience;
add controlled test users during testing, then complete applicable production
publishing/verification. Test a separate real Google account.
[Official instructions](https://supabase.com/docs/guides/auth/social-sign-in/auth-google).

Apple needs an active Apple Developer Program membership, a primary App ID with
Sign in with Apple, a web Services ID and a Sign in with Apple signing key.
Configure the PROD Supabase callback domain/URL in Apple, then install the
Services ID and generated client secret in Supabase's **Apple** provider. Keep
the `.p8` key private and schedule client-secret rotation before expiration.
The button stays unavailable until configured; Google/email do not require Apple
membership. [Official instructions](https://supabase.com/docs/guides/auth/social-sign-in/auth-apple).

## 4. Set up live product checkout

Only premium cards and digital keepsake editions are charged by the app. Cash
App/Venmo/Zelle/PayPal gifts remain separate transfers inside those services.
TheDigitalCardBox does not collect, hold, refund or pay out gift principal.

1. In the business's Stripe account, finish activation/business verification,
   add its payout bank account and choose its payout schedule. Review fees and
   refund/dispute responsibilities. Real product-sale proceeds accumulate in
   that Stripe balance and are paid to that bank; they do not go to the developer.
2. Switch Stripe to **live mode** and create four active, one-time USD prices:
   premium card **$4.99**, digital book **$15**, **$30**, **$79**. Copy the live
   `price_…` IDs. Sandbox IDs/keys do not work in live checkout.
3. In PROD Worker Secrets, install:

| Secret | Value |
| --- | --- |
| `STRIPE_MODE` | `live` — honored only by PROD |
| `STRIPE_SECRET_KEY` | Production `sk_live_…` or appropriately restricted live key |
| `STRIPE_PRICE_PREMIUM_CARD` | Live $4.99 Price ID |
| `STRIPE_PRICE_BOOK_SMALL` | Live $15 Price ID |
| `STRIPE_PRICE_BOOK_MEDIUM` | Live $30 Price ID |
| `STRIPE_PRICE_BOOK_LARGE` | Live $79 Price ID |

   Restricted keys need the operations used for Prices, Customers, Checkout
   Sessions, PaymentIntents, Refunds and Disputes. Read-only webhook endpoint
   access is needed only for the setup diagnostic. Never enter payment-card
   credentials into this app. DEV/TEST reject live credentials even if
   `STRIPE_MODE=live` is accidentally copied there.
4. In Stripe live **Workbench → Webhooks / Event destinations**, create a Webhook
   destination named **TheDigitalCardBox PROD**, scope **Your account**, payload
   **Snapshot**, API version **2026-10-28.endive**, URL:

```text
https://thedigitalcardbox.com/api/billing/stripe/webhook
```

   Select only these supported events:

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

5. Reveal that destination's `whsec_…` signing secret and store it as PROD
   `STRIPE_WEBHOOK_SECRET`. Each environment/destination has its own secret.
6. Run `node scripts/storage-operations.mjs prod billing --secrets-file "<private-keys.env>"`.
   Require the expected live mode and verified active USD prices. Webhook settings
   verification is distinct from delivery and successful payment verification.
7. Finish sandbox end-to-end tests in TEST first. After launch gates pass, the
   owner performs a controlled **real** $4.99 PROD purchase and original-method
   refund. Live mode cannot use `4242` test cards; actual processor fees may apply.
   Verify the signed webhook, app order, entitlement and refund in both systems.
   No real charge is performed automatically by this release.

The release now integrates Stripe-hosted cards and eligible Apple Pay/Google Pay, opt-in Amazon Pay, and direct PayPal for event premium cards/digital books. Follow each method's separate [PROD instructions](PAYMENT_PROVIDER_SETUP_PROD.md) and [ADR 0020](../adr/0020-payment-production-readiness.md). PayPal uses its own live REST app, seller ID, Webhook ID and fixed API origin; it does not run through Stripe for this US business. Standalone SMS-card checkout now supports the same Stripe/PayPal method set under ADR 0021, with separate buyer/order/refund records and explicit Send. Physical printing/shipping remains outside these digital prices.

Keep **`DCB_LIVE_PAYMENTS_ENABLED` unset** until the approved live acceptance stage. This explicit new-purchase switch is separate from `DCB_PRODUCTION_DATA_ENABLED`. A pause retains signed callback/reconciliation capability for existing purchases. Actual accounts, wallet/device eligibility and live refunds still require acceptance; no real charge is performed by automated tests.

## 5. Connect production SMS

Follow [the full Twilio instructions](DIRECT_CARD_SMS_SETUP.md#connect-actual-text-delivery-with-twilio)
using a separate production account/subaccount and Messaging Service. Obtain
provider approval for personal greeting-card links, complete applicable sender
verification/A2P registration, add a sending number, set US messaging permissions,
STOP/START handling and spending alerts. Provider number/message fees apply.
Do not declare the use case approved merely to enable the code.

Install PROD Worker Secrets:

```text
DCB_SMS_MODE=twilio
DCB_SMS_PUBLIC_ORIGIN=https://thedigitalcardbox.com
TWILIO_ACCOUNT_SID=<production AC…>
TWILIO_AUTH_TOKEN=<private production token>
TWILIO_MESSAGING_SERVICE_SID=<production MG…>
DCB_SMS_VIRAL_APPROVED=true
```

Configure incoming messaging as POST to the PROD origin's
`/api/direct/sms/inbound`. The app supplies exact signed per-message status URLs.
Keep credentials when pausing dispatch so callbacks can still be verified.
Do not put production into DEV outbox mode. The shared code limits dispatch to
200 estimated SMS segments/UTC day; review costs and capacity before raising it.
Test only with consenting controlled phones: sender OTP, free card, private
recipient link, private sender receipt, carrier delivery, STOP/START, premium
purchase/refund and a failed-send recovery. Accepted/queued is not delivered.

## 6. Optional AI artwork

Use a separate business-owned OpenAI project/key, provider budget alerts and the
existing moderation/allowlisted card-artwork controls. Install only
`OPENAI_API_KEY` in the PROD Worker. Its absence keeps generation unavailable;
free editing/templates still work. Follow [AI artwork setup](AI_ARTWORK_DEV_SETUP.md)
with PROD as the target and verify the production quota/moderation behavior.
Budgets/alerts are not an unconditional hard spending cap. No API key goes into
frontend build variables. Retained artwork belongs in private encrypted R2; the database keeps references.
Native PostgreSQL exports stream outside the Worker and have no old 24 MiB cap.
Back up media and managed identities separately.

## 7. Connect the selected production domain

Use **https://thedigitalcardbox.com** for customer PROD. Follow [the complete domain setup](PRODUCTION_DOMAIN_SETUP.md): preserve and review the existing registrar DNS/mail records, activate the Cloudflare zone and attach the domain to **digitalcardbox-app**, then verify HTTPS and the canonical `www` redirect. The business keeps its registrar account; a registrar transfer is not required.

The prepared `DCB_AUTH_ORIGIN`, `BILLING_RETURN_ORIGIN` and `DCB_SMS_PUBLIC_ORIGIN` use that origin. Coordinate Supabase Site URL/redirects, email links, Stripe/PayPal callbacks and Twilio callbacks in the same approved cutover. Existing secret overrides can supersede tracked values; inspect binding names without exposing values. Keep credentials and issued callback paths during reconciliation. Protected operations continue using the existing production Worker infrastructure address until a separately verified operations-endpoint move. CI tokens remain Worker-scoped; domain onboarding is an owner-console operation.

## 8. Customer-intake approval and remaining application work

Keep **`DCB_PRODUCTION_DATA_ENABLED` unset** until the technical checks, key escrow,
real provider acceptance, owner workflow review and existing production gates
pass. Then set it as a PROD **Secret** with value `true` so subsequent deploys
retain the setting. This does not bypass project/key/schema verification or the 31-day recovery
acceptance freshness check. Leave it unset
or set `false` for a launch pause; retain storage/provider verification keys.

These are application/release gates, **not settings the owner can fix by adding
another API key**. Existing stories remain open for review:

- **#54/#12/#36:** finish immutable destination history and durable destination-
  change alerts; review external-key rotation/escrow and production policies.
- **#56:** approve actual retention/erasure periods, deletion tombstones and a
  deletion-aware disaster drill. The isolated PostgreSQL drill does not implement a complete privacy-erasure
  workflow, recover managed Auth/media, or automatically restore PROD.
- **#8–10 / #51:** production identity/SSO sensitive-action acceptance and named
  in-app operator MFA. Seeded DEV administration is disabled in PROD; use the
  business's MFA-protected provider consoles for initial operations/refunds.
- **#26/#34/#49:** approve private-photo/export/live-AI scope and verify it. Do not
  advertise unsupported photo scanning, permanent hosted exports or fulfillment.
- **#100–106:** actual live checkout/refund/dispute acceptance, support/refund
  policy, provider fees/margins and incident/usage monitoring.

Do not start public customer intake until those gates are satisfied or the owner
explicitly narrows the launch scope with corresponding safe feature controls.
Deploying this guarded release does not close those stories. The owner manually
reviews/closes issues.

## TEST setup

TEST gets its own persistent namespace, never PROD data. Configure its own
Supabase values (create the separate UAT Auth project using the linked Supabase instructions), Stripe sandbox key/four prices, and a separate
Stripe TEST destination/signing secret at the TEST origin. Do not reuse DEV's
signing secret for another destination. TEST's explicit SMS outbox accepts only
reserved `555-0100`–`555-0199` numbers. Use `202-555-0121` / `202-555-0122` for
fictional sender/receiver tests. Real SMS requires approved, separate setup.
No secrets or customer records are copied between environments automatically.

## Owner-managed administration preparation

ADR 0036 introduces a separate MFA-protected production administration portal for promotions, named developer grants and sanitized checkout diagnostics. The legacy review operator endpoints retain their production restriction. The exact verified owner Auth UID must be installed as an environment-specific binding, with PostgreSQL migration 012 and matching recovery verification before release. Follow [the owner setup](PROMOTIONS_AND_ADMIN_SETUP.md).
