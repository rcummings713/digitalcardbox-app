# TheDigitalCardBox production setup

4 December 2026 · [Release/storage decision](../adr/0018-environment-promotion-and-recovery.md).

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
| PROD | `master` / `digitalcardbox-app` | https://digitalcardbox-app.rcummings71300.workers.dev |

GitHub Actions builds/tests the release, then deploys these branches to their
matching Workers. Keep the separate existing GitHub environment deployment
tokens. PROD requires the owner's **Review deployments → Approve and deploy**
in its Actions run; approve the newest master commit. Do not bypass this with
manual Wrangler production deploys. A push or an approved PR alone is not proof
that PROD deployed.

Use the stable PROD Workers address below until the custom domain is actually
connected. Do not use changing feature-preview/deployment URLs for webhooks.
Preview records and DEV records are not migrated into PROD.

## 2. Finish production storage and save recovery credentials

Customer/event/card/consent/checkout/text-delivery records are server-side SQLite
inside the PROD `ReviewStore` Durable Object. They survive normal deploys,
browser clearing, sign-out and event closure. Keep its namespace, class,
`shared-production-v1` object identity and encryption key. Do not delete the
Worker/namespace or add a migration deleting that class.

1. Open [Cloudflare R2](https://dash.cloudflare.com/952456193371ec8dfc7314a1367b5898/r2/overview).
   Enable R2 if prompted; the owner must review Cloudflare's billing terms.
   Create **`digitalcardbox-prod-backups`** with public access **disabled**.
   Do not enable `r2.dev`, attach a public domain, or configure automatic object
   deletion. `wrangler.jsonc` binds this bucket as `BACKUPS` in PROD only.
   A local authenticated operator may instead run
   `npx wrangler r2 bucket create digitalcardbox-prod-backups` after R2 activation.
2. In **Workers & Pages → digitalcardbox-app → Settings → Variables and Secrets**,
   keep these three **Secrets**. They are generated independently as 64 lowercase
   hexadecimal characters: `DCB_DATA_ENCRYPTION_KEY`,
   `DCB_BACKUP_ENCRYPTION_KEY`, `DCB_STORAGE_OPERATIONS_TOKEN`.
   Never put their values in chat, Git, browser code or `VITE_*` variables.
3. The initial credentials were prepared privately on this Mac at
   `~/Library/Application Support/TheDigitalCardBox/production-recovery/keys.env`
   (owner-only permissions). Copy them into the business's password manager and
   an independently protected recovery location. Restrict access to named owners.
   The encrypted database/backup is not recoverable without the corresponding
   keys. **Do not generate replacement keys for an existing store.**
4. After the backend and bucket are deployed, run these from the repository,
   without placing tokens on the command line:

```bash
node scripts/storage-operations.mjs prod backup --secrets-file "$HOME/Library/Application Support/TheDigitalCardBox/production-recovery/keys.env"
node scripts/storage-operations.mjs prod drill --secrets-file "$HOME/Library/Application Support/TheDigitalCardBox/production-recovery/keys.env"
node scripts/storage-operations.mjs prod status --secrets-file "$HOME/Library/Application Support/TheDigitalCardBox/production-recovery/keys.env"
```

Require a recent `backup`, a completed `recoveryDrill` for a real backup, and no
`backupError`. The drill uses a separate namespace and clears its copy. The hourly
cron runs at minute 7. Monitor it; the code pauses new mutations if a backup fails
or becomes more than 75 minutes old. See [recovery instructions](BACKUP_RECOVERY.md)
for retention, independent copies, limits and disaster procedures.

## 3. Create a separate production Supabase Auth project

Do **not** use DEV project `khisehiglabbldatbmpl`. The application database stays
in Cloudflare; Supabase owns customer identities/passwords and OAuth, not these
application records. No new Supabase server package or service-role key is needed.

1. In the business's [Supabase dashboard](https://supabase.com/dashboard), create
   a project named **TheDigitalCardBox PROD**. Save its database password privately
   even though the app does not connect to that PostgreSQL database. Review the
   provider's plan/availability terms before customer launch.
2. Under **Project Settings → API**, copy the Project URL and **publishable** key
   into PROD Worker Secrets `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`.
   Do not use a `sb_secret_…` or service-role key. Keep DEV/TEST values separate.
3. Under **Authentication → URL Configuration**, set Site URL to the exact
   current PROD origin. Add exact redirect entries:

```text
https://digitalcardbox-app.rcummings71300.workers.dev/auth/callback
https://digitalcardbox-app.rcummings71300.workers.dev/auth/confirmed
https://digitalcardbox-app.rcummings71300.workers.dev/auth/verify
https://digitalcardbox-app.rcummings71300.workers.dev/auth/recover
```

4. Enable Email; require email confirmation, secure email/password changes and a
   minimum 12-character password. Keep leaked-password protection enabled if the
   selected plan supports it. Do not disable confirmation to work around email.
5. Configure custom SMTP below, then use the branded confirmation/reset HTML in
   `docs/email-templates/`. Preserve `{{ .SiteURL }}` and `{{ .TokenHash }}`.
6. Test signup, actual inbox delivery, confirmation, sign-in, logout, recovery,
   wrong password and cross-account isolation with email addresses you control.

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
https://digitalcardbox-app.rcummings71300.workers.dev/api/billing/stripe/webhook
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

This committed integration supports Stripe-hosted card checkout, including
eligible wallet presentation supported by that card method. Separate uncommitted
PayPal/Amazon/product-wallet work from the other session is not included or
claimed complete. PayPal gift handoffs are already separate. Physical book
printing/shipping is not connected; these prices buy digital editions.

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
DCB_SMS_PUBLIC_ORIGIN=https://digitalcardbox-app.rcummings71300.workers.dev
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
frontend build variables. Watch backup size: retained artwork currently shares
the database and the initial snapshot limit is 24 MiB.

## 7. Custom domain, when ready

Confirm ownership and authoritative DNS for `thedigitalcardbox.com`. In Cloudflare,
use the business's zone and the PROD Worker's **Custom Domains** flow; do not add
an arbitrary CNAME to a Workers hostname. Domain connection may require DNS/zone
setup and owner authorization beyond the Worker-specific CI tokens. Verify TLS,
root and `www` behavior, and avoid overwriting mail records.

Choose one canonical origin and update `DCB_AUTH_ORIGIN`,
`BILLING_RETURN_ORIGIN`, Supabase Site URL/redirects, Stripe webhook and
`DCB_SMS_PUBLIC_ORIGIN`/Twilio inbound callback together through a reviewed change.
The tracked Workers origins otherwise return on the next deploy. Keep the stable
Workers webhook active until in-flight delivery has been reconciled. Existing
card/share tokens persist, but old links need a deliberate compatible redirect
plan; never break them by deleting the old Worker.

## 8. Customer-intake approval and remaining application work

Keep **`DCB_PRODUCTION_DATA_ENABLED` unset** until the technical checks, key escrow,
real provider acceptance, owner workflow review and existing production gates
pass. Then set it as a PROD **Secret** with value `true` so subsequent deploys
retain the setting. This does not bypass freshness/backup checks. Leave it unset
or set `false` for a launch pause; retain storage/provider verification keys.

These are application/release gates, **not settings the owner can fix by adding
another API key**. Existing stories remain open for review:

- **#54/#12/#36:** finish immutable destination history and durable destination-
  change alerts; review external-key rotation/escrow and production policies.
- **#56:** approve actual retention/erasure periods, deletion tombstones and a
  deletion-aware disaster drill. The new isolated full-snapshot drill does not
  implement a complete privacy-erasure workflow or automatically restore PROD.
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
Supabase values (a shared non-production Auth project is acceptable only with
TEST's exact redirect URLs), Stripe sandbox key/four prices, and a separate
Stripe TEST destination/signing secret at the TEST origin. Do not reuse DEV's
signing secret for another destination. TEST's explicit SMS outbox accepts only
reserved `555-0100`–`555-0199` numbers. Use `202-555-0121` / `202-555-0122` for
fictional sender/receiver tests. Real SMS requires approved, separate setup.
No secrets or customer records are copied between environments automatically.
