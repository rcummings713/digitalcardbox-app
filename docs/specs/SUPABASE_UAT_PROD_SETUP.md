# Supabase setup — DEV, UAT and PROD

9 December 2026. Keep the existing Free projects. The owner explicitly approved
**DEV/UAT sharing test Auth and PROD staying separate** after Supabase rejected
a third project because both Free slots are used. No extra project, pause or
paid upgrade is required. [ADR 0024](../adr/0024-social-signin-environments.md)
supersedes the earlier separate-UAT-Auth instructions.

## Actual environment mapping

| Environment | Managed Auth project | Application data | Website origin |
| --- | --- | --- | --- |
| DEV | `khisehiglabbldatbmpl` | Existing separate DEV SQLite store/key | `https://digitalcardbox-app-dev.rcummings71300.workers.dev` |
| UAT / TEST | Same DEV project, owner-approved; installation pending | Existing separate UAT SQLite store/key | `https://digitalcardbox-app-test.rcummings71300.workers.dev` |
| PROD | `zkvccrybafxvnyxuocja` | PROD Supabase PostgreSQL through restricted Hyperdrive | `https://thedigitalcardbox.com` |

DEV/UAT deliberately share test login identities and OAuth provider settings.
Their application customer records, roles, sessions, content, encryption keys
and Stripe sandboxes remain separate. A login in one app does not grant its
workspace/content in the other. PROD users, provider credentials, database,
SMTP and keys stay separate. Do not copy PROD data or secrets into testing.

Use these Project URLs in `SUPABASE_URL`:

```text
DEV and approved UAT: https://khisehiglabbldatbmpl.supabase.co
PROD:                https://zkvccrybafxvnyxuocja.supabase.co
```

Use that project's enabled **publishable** key in
`SUPABASE_PUBLISHABLE_KEY`; never use a secret/service-role key there. Keep
`DCB_AUTH_ORIGIN` at each app's own website origin. The customer website domain
is PROD's **Site URL**, not its Supabase API endpoint.

## 1. Apply shared DEV/UAT test Auth configuration

In the existing DEV project, retain its DEV **Site URL**:

```text
https://digitalcardbox-app-dev.rcummings71300.workers.dev
```

Preserve existing valid test callbacks and add these explicit redirects:

```text
https://digitalcardbox-app-dev.rcummings71300.workers.dev/auth/callback
https://digitalcardbox-app-dev.rcummings71300.workers.dev/auth/callback?state=*
https://digitalcardbox-app-dev.rcummings71300.workers.dev/auth/confirmed
https://digitalcardbox-app-dev.rcummings71300.workers.dev/auth/verify
https://digitalcardbox-app-dev.rcummings71300.workers.dev/auth/recover
https://digitalcardbox-app-test.rcummings71300.workers.dev/auth/callback
https://digitalcardbox-app-test.rcummings71300.workers.dev/auth/callback?state=*
https://digitalcardbox-app-test.rcummings71300.workers.dev/auth/confirmed
https://digitalcardbox-app-test.rcummings71300.workers.dev/auth/verify
https://digitalcardbox-app-test.rcummings71300.workers.dev/auth/recover
```

Do not add PROD or an unrestricted `workers.dev` wildcard. Keep email
confirmation required, minimum password length 12, the verified DEV SMTP sender
and its private credentials. Sharing Auth also shares test email quotas.

Install these shared-test templates in DEV Auth, preserving their variables:

- **Confirm sign up:** `docs/email-templates/confirm-signup-shared-test.html`
- **Reset password:** `docs/email-templates/reset-password-shared-test.html`

They choose fixed UAT links only when `.RedirectTo` exactly matches the UAT
signup/recovery action; otherwise they choose DEV. Using the original
`.SiteURL`-only template would send UAT users to DEV, so update templates before
advertising UAT sign-in. Never put an unchecked `.RedirectTo` in a login link.

The Supabase plugin cannot edit Auth settings. The reviewed local helper and
exact short-lived, project-scoped private token instructions are in
[SOCIAL_SIGNIN_SETUP.md](SOCIAL_SIGNIN_SETUP.md#apply-the-approved-shared-test-settings-privately).
It updates only these redirects/two templates and verifies the saved values.
It does not activate providers, change SMTP, purchase a project or store its token.
After read-back succeeds, install the existing DEV Auth URL/publishable key into
the separate UAT Worker. Do not replace UAT storage/payment/encryption bindings.

## 2. Retain the completed PROD email configuration

The owner saved the following in PROD project `zkvccrybafxvnyxuocja`:

**Site URL:** `https://thedigitalcardbox.com`

```text
https://thedigitalcardbox.com/auth/callback
https://thedigitalcardbox.com/auth/callback?state=*
https://thedigitalcardbox.com/auth/confirmed
https://thedigitalcardbox.com/auth/verify
https://thedigitalcardbox.com/auth/recover
```

Email/password sign-in requires confirmation and minimum password length 12.
Custom SMTP uses `smtp.resend.com`, port `465`, username `resend`, sender
`no-reply@auth.thedigitalcardbox.com`, name `TheDigitalCardBox`. The domain-restricted
password stays private in Supabase. Authentication tracking stays disabled;
root Microsoft 365 and DEV DNS remain intact.

Keep PROD's original `confirm-signup.html` and `reset-password.html` templates,
with subjects `Confirm your TheDigitalCardBox account` and
`Reset your TheDigitalCardBox password`. Do not install shared-test templates
in PROD.

**Actual PROD acceptance passed:** normal website signup, required email
confirmation, login into the private workspace, password-reset email, reset,
revocation of the previous session and new-password login into the same account.
Both real emails reached the owner's selected inbox with SPF/DKIM/DMARC passing.
The application cookie is Secure, HttpOnly and SameSite=Strict. Private password
and tokens remain outside Git/chat. This is actual email acceptance, not a claim
that Google/Apple/Facebook are configured or that every launch gate is complete.

## 3. Register Google, Apple and Facebook

None of the business's provider applications/credentials exists yet. Follow
[exact registration and verification steps for all three](SOCIAL_SIGNIN_SETUP.md).
Use one set of business-owned TEST registrations for shared DEV/UAT Auth and
separate PROD registrations. Provider-console callback URLs are:

```text
TEST: https://khisehiglabbldatbmpl.supabase.co/auth/v1/callback
PROD: https://zkvccrybafxvnyxuocja.supabase.co/auth/v1/callback
```

Save private OAuth credentials only in the matching Supabase provider. Public
buttons follow actual readiness. Apple enrollment, provider business verification
and Live/review requirements may need owner action; no enrollment or funding was
purchased. Sign-in registrations are separate from Apple Pay/Google Pay wallets.

## 4. Current PROD database and release status

Master `b3b8e8b14d72040eca1f61fd71b657022ecdccb4` deployed through the normal
owner-approved [PROD workflow](https://github.com/rcummings713/digitalcardbox-app/actions/runs/48430802788).
The actual Worker reports PostgreSQL schema **5**, private artwork storage,
customer intake enabled and live product checkout enabled. All four exact live
USD one-time prices and the registered eight-event webhook configuration match.
Actual Checkout creation received Stripe HTTP 403 (`stripe_permission_denied`),
so live purchases are blocked pending diagnosis of the installed restricted-key
or account restriction. No session/charge was created. Price/webhook inspection
alone does not prove Checkout-create permission. Actual payment/refund/device
and Stripe-origin callback acceptance remain pending.
PayPal product checkout is deferred by the owner.

Supabase remains Free. The actual application-database export restored into an
isolated PostgreSQL 17.12 cluster with all 41 table counts, migration digests,
project and key identity checked. The signed `free_pilot` receipt is installed;
full `recovery_verified_at` remains unset. Managed Auth/media/deletion-aware full
recovery and scheduled independent backups remain open. Export before/after
controlled tests; [commands and exact limits](BACKUP_RECOVERY.md#free-tier-application-recovery).

Facebook's SQLite 012/PostgreSQL 006 migrations and runtime exist in the
follow-up branch only. Before its PROD release, apply/rehearse the new reviewed
manifest against a fresh real export; do not reuse schema-5 recovery evidence.
Neither the original database/security stories nor customer launch is marked
complete by email acceptance.

## 5. Remaining owner setup

- Complete shared-test settings with the helper, then verify UAT signup/reset
  links and app isolation after its Auth bindings are installed.
- Create Google/Apple/Facebook registrations and complete real login/cancel/logout
  acceptance in each app. Keep provider credentials private.
- Follow [Twilio setup](TWILIO_PROD_SETUP.md) for real OTP/card-link texts; no
  account exists yet. Free trial restrictions do not establish PROD delivery.
- Follow [OpenAI artwork setup](AI_ARTWORK_PROD_SETUP.md); no business API
  project/key exists yet. Owner chooses any billing/funding privately.
- Complete a genuine provider-hosted live card/wallet purchase and refund,
  plus remaining security, recovery and operational acceptance.

Organization/project display names can be changed without changing project refs:
organization `gedwmwxkvfmporymvbvp` → **TheDigitalCardBox**; existing DEV →
**TheDigitalCardBox DEV**. The plugin has no rename action. A second empty DEV
project or new PROD project is unnecessary.
