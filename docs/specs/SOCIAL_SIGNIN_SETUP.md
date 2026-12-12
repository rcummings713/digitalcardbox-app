# Google, Apple and Facebook sign-in — DEV, UAT and PROD

Updated 12 December 2026. The owner requested all three providers in all three apps.
Google/Apple code already exists; Facebook now uses the same verified-email,
browser-bound S256 PKCE flow in the follow-up branch. The owner enabled the
business-owned Google TEST client in shared DEV/UAT Auth and reports UAT Google
login passed. PROD Google is also configured: the owner completed login to the
PROD workspace, and hosted Auth confirms a verified Google identity. The owner
published Google branding; a fresh actual browser flow now displays
TheDigitalCardBox without the Supabase hostname. Actual DEV Google browser
acceptance and Apple/Meta registrations remain pending. Provider buttons
reflect actual readiness and now share local recognizable marks. See the exact
[Google name/logo and verification steps](GOOGLE_SIGNIN_BRANDING.md); naming the
Supabase organization TheDigitalCardBox does not rename Google's hosted screen.

## Environment mapping

| Environment | Website origin | Supabase callback to register at the OAuth provider |
| --- | --- | --- |
| DEV | `https://digitalcardbox-app-dev.rcummings71300.workers.dev` | `https://khisehiglabbldatbmpl.supabase.co/auth/v1/callback` |
| UAT | `https://digitalcardbox-app-test.rcummings71300.workers.dev` | `https://khisehiglabbldatbmpl.supabase.co/auth/v1/callback` (shared test Auth) |
| PROD | `https://thedigitalcardbox.com` | `https://zkvccrybafxvnyxuocja.supabase.co/auth/v1/callback` |

Supabase refused creating a third free project because both active Free slots
are used. No project was created/paused or paid plan purchased. [ADR 0024](../adr/0024-social-signin-environments.md)
records the owner's explicit approval to share DEV/UAT **test Auth only**,
keeping their app data, sessions, encryption keys and Stripe sandboxes separate.
PROD Auth stays separate. DEV/UAT use the same test provider applications and
callback, with both app origins allowed and correctly routed test email templates.
The owner applied the shared-test settings on 10 December; UAT Worker Auth
bindings and email routing were verified, and the owner confirmed UAT login.

These are sign-in registrations. Stripe Apple Pay/Google Pay account settings
are separate and already configured; payment/device acceptance is tested separately.

## Google

1. Sign in to [Google Cloud Console](https://console.cloud.google.com/) with the
   business owner account. Create/select the business project and open
   **Google Auth Platform**. Configure Branding, support contact and Audience.
2. Use the public business homepage, privacy and terms URLs under
   `https://thedigitalcardbox.com`. Configure `openid`, `email` and `profile`
   identity access. Add controlled testers while the app is in Testing; complete
   Google's publishing/verification requirements before general customer use.
3. Under **Clients**, create **Web application** OAuth clients named
   **TheDigitalCardBox TEST (DEV/UAT)** and **TheDigitalCardBox PROD**. For the
   TEST client, add both DEV and UAT website origins above if JavaScript origins
   are requested, and the single DEV Supabase callback as the redirect URI. The
   PROD client uses only the PROD origin and PROD Supabase callback.
4. In the matching Supabase project, open **Authentication → Sign In / Providers
   → Google**. Enter its Client ID and private Client Secret, enable and save.
   Do not put OAuth secrets in website code or paste them in chat.

[Official Google setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google).

## Apple

1. Sign in to [Apple Developer](https://developer.apple.com/account/) with the
   business account. Active program membership is required; the owner must
   review any enrollment charge privately. No membership has been purchased.
2. In **Certificates, Identifiers & Profiles**, register/configure an App ID with
   **Sign in with Apple**. Create web Services IDs, for example
   `com.thedigitalcardbox.dev.web` and `com.thedigitalcardbox.prod.web`.
3. Configure each Services ID's website domain as its Supabase hostname from
   the table and Return URL as its exact Supabase callback. Keep the production
   Services ID/secret separate from testing.
4. Create a Sign in with Apple signing key; retain its `.p8` privately. Record
   its Key ID and the account Team ID. Use Apple's/Supabase's documented secret
   generation to create a client-secret JWT for the matching web Services ID.
5. In the matching Supabase **Apple** provider, enter the Services ID as the web
   Client ID and the generated client secret, enable and save. Configure Apple's
   private-email relay as documented. Renew the secret before its six-month
   expiry. Never paste the signing key or JWT into chat.

[Official Apple setup and secret generator](https://supabase.com/docs/guides/auth/social-sign-in/auth-apple).

## Facebook / Meta

1. Sign in to [Meta for Developers](https://developers.facebook.com/apps/) with
   the business-owned developer account. Create the test and production apps
   using the Facebook Login/authentication use case.
2. Configure **Facebook Login → Settings → Valid OAuth Redirect URIs** with the
   matching Supabase callback from the table. In the authentication use case,
   enable the required `public_profile` and `email` permissions. The app requires
   a verified email; accounts without one cannot create a host bridge.
3. Complete business/app settings, including the actual public privacy/terms
   and data-deletion instructions. Add controlled app-role testers for testing.
   Follow Meta's applicable review/Live-mode requirements before general PROD
   access; Development mode supports only authorized app-role users.
4. Under **App Settings → Basic**, retain App ID and App Secret privately. Enter
   them into the matching Supabase **Facebook** provider, enable and save. These
   credentials belong in Supabase, not frontend variables or Stripe settings.

[Official Facebook setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-facebook).

## Supabase redirects and verification

For each website origin in use, allow these exact app paths in the matching
Supabase project's **Authentication → URL Configuration**:

```text
/auth/callback
/auth/callback?state=*
/auth/confirmed
/auth/verify
/auth/recover
```

Prefix every path with the exact website origin. Provider-console callback URIs
remain the Supabase URLs in the table; these app redirects serve the subsequent
return from Supabase. Retain the existing PROD Site URL, SMTP, templates and
password policy. Current plugin tools cannot edit private Auth configuration;
the owner can save these fields in Supabase, or provide separate Management API
authorization through a private local mechanism for agent configuration.

After configuration, verify each app's `/api/auth/config`, then complete actual
Google/Apple/Facebook login, cancel, replay/expired return, logout and a second
browser. Confirm private CardVault isolation and that provider metadata cannot
grant administrator access. Configuration flags and local fixtures alone do not
establish external-provider acceptance. Keep original #7/#8 acceptance open for
owner review and preserve existing accounts, tokens, content and encryption keys.

## Apply the approved shared test settings privately

The Supabase plugin does not expose Auth-settings writes. The helper
`scripts/configure-shared-test-auth.mjs` fixes its API target to the existing DEV
project and changes only its redirect allowlist and two test email templates.
It preserves SMTP, Site URL, password policy and provider activation settings,
then checks the saved values. No token is saved or printed.

1. Open [Supabase Access Tokens](https://supabase.com/dashboard/account/tokens).
   Create a short-lived token scoped to project `khisehiglabbldatbmpl`, with
   **Auth config → Read and write** and **Project settings → Read and write**.
   Choose the shortest practical expiry and keep PROD excluded. The current
   [permission mapping](https://supabase.com/docs/guides/platform/personal-access-tokens)
   requires both permissions for Auth updates.
2. In your **local Mac Terminal**, run:

   ```bash
   cd /private/tmp/dcb-production-readiness
   nvm use 22
   node scripts/configure-shared-test-auth.mjs apply
   ```

3. Paste the token only at the helper's hidden prompt. Do not paste it in chat,
   command arguments or a repository file. The helper must report
   `sharedTestRedirectsAndTemplatesVerified: true` before installing shared Auth
   into UAT. A failure stops setup; do not disable TLS or email confirmation.
4. Revoke that temporary token in Supabase after the successful run.

The shared-test HTML files are `confirm-signup-shared-test.html` and
`reset-password-shared-test.html` in `docs/email-templates/`. Each tests the exact
UAT `.RedirectTo` action and selects a fixed UAT origin; otherwise it selects
DEV. They never redirect to an arbitrary request-supplied URL. Leave PROD's
existing templates intact. Sharing settings does not activate Google, Apple or
Facebook; create their business-owned registrations above first.
