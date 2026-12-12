# Google sign-in branding — DEV, UAT and PROD

Owner request, 12 December 2026: show TheDigitalCardBox's identity on Google's
sign-in screen and provider icons beside every third-party sign-in choice.
Story [#8](https://github.com/rcummings713/digitalcardbox-app/issues/8), parent
[#7](https://github.com/rcummings713/digitalcardbox-app/issues/7), remain open.

## Current acceptance

12 December 2026 follow-up: the owner completed real PROD Google login and
reached the workspace. Configuration, distinct PROD client, exact production
callback, PKCE/browser-flow cookie and Google handoff were verified separately.
The owner published PROD Google branding. A fresh actual website OAuth flow
at 20:39 UTC showed **TheDigitalCardBox** on Google's sign-in page, with no
Supabase hostname visible and no OAuth configuration error. Registered accounts
now receive **Your workspace** app wording;
fictional review-account disclosures remain separate from customer accounts.
Earlier pending-PROD-login observations below are historical.

Before publication, the owner checked Google's PROD console: the app name was
correct, but Audience was **Testing** and Verification Center exempted that
status. The owner subsequently reported **Branding published**, and the fresh
browser result above verifies the visible outcome. For public PROD setup, publish
the Audience, then open **Branding → Verify Branding** and, after successful
evaluation, **Publish branding**.
Verification Center tracks status; a Testing exemption is not published brand
approval. Keep the separate DEV/UAT Google project in Testing.

The owner reports actual Google sign-in succeeded in UAT. The shared TEST OAuth
client hands off correctly from both DEV and UAT; actual DEV Google browser
acceptance remains pending. PROD Google activation, branding verification and
actual browser acceptance remain pending. Renaming the Supabase organization
to TheDigitalCardBox does not change a project's immutable reference or Google's
consent branding. Email sign-in remains available in PROD.

## Website buttons

All managed and design-review provider buttons use one component with a local
provider mark, readable action label, decorative image semantics, keyboard
operation and at least a 44px touch target. Google uses its official colored G
on white and locally hosted Google Sans Medium. Apple, Amazon and pending
Facebook use their respective marks. Readiness, PKCE, browser state, callback
allowlists, issuer/subject ownership and provider credentials are unchanged.
An icon does not enable a provider. Amazon's review choice is not Amazon Pay.

## Google Console: first use the existing free branding route

Google controls the account chooser/consent UI. Editing the site's button text,
Supabase Site URL, project name or organization name cannot directly rename
that screen. Google's **published, verified branding** is separate from both
the OAuth client display name and the underlying callback domain.

| Setting | DEV and UAT shared TEST Google project | Separate PROD Google project |
| --- | --- | --- |
| Branding app name | `TheDigitalCardBox TEST` | `TheDigitalCardBox` |
| Audience during setup | External / Testing; named testers only | External; move to production only after release prerequisites |
| App home page | An accurate public TEST landing page | `https://thedigitalcardbox.com` |
| Identity scopes | `openid`, `userinfo.email`, `userinfo.profile` | Same minimal scopes |
| Supabase callback (keep as registered) | `https://khisehiglabbldatbmpl.supabase.co/auth/v1/callback` | `https://zkvccrybafxvnyxuocja.supabase.co/auth/v1/callback` |

1. Sign in to the business Google account and select the matching project.
   Open [Google Auth Platform → Branding](https://console.cloud.google.com/auth/branding).
2. Set **App name** from the table, the business's monitored support email and
   developer contact email. Add the actual business logo where requested.
   Saving a name in Draft Branding does not prove it is visible to users.
3. Add accurate publicly accessible app home/privacy-policy/optional terms URLs.
   The privacy policy must describe the Google identity information used and
   how it is handled. Existing development/sandbox-only policy copy needs owner
   review for live operation before submitting PROD verification; do not claim
   the current page is verified merely because its URL opens.
4. Add the owned `thedigitalcardbox.com` domain as applicable and verify it in
   [Google Search Console](https://search.google.com/search-console) using a
   Google account that also owns/edits the Google Cloud project. Supply Google's
   exact TXT record for additive Cloudflare installation; preserve mail/DNS.
   Do not claim ownership of `supabase.co` or `workers.dev`.
5. Open [Branding](https://console.cloud.google.com/auth/branding),
   review branding requirements, and use **Verify Branding** when eligible.
   After approval, publish the verified branding using **Publish branding**.
   [Verification Center](https://console.cloud.google.com/auth/verification)
   can be used to review status.
   Google can complete automatic verification quickly or require manual review.
   Keep TEST in Testing while diagnosing its display; do not publish it merely
   to remove a label. Some verification options apply only to published apps.
6. Once PROD is ready for public Google sign-in, review Audience → Publish app
   and the separate branding publication requirements. Publishing Audience and
   publishing branding are distinct operations. Never use the TEST client/secret
   in PROD or enable additional data scopes for cosmetic branding.
7. Verify in a fresh browser: correct name/logo, identity-only consent, workspace
   opens at the original environment; cancellation returns safely; sign out.
   Repeat DEV and UAT separately despite sharing test identities. Record the
   actual visible result; an accepted console setting is not browser acceptance.

## If a branded callback hostname is also required

Google may still show the underlying service domain in parts of its UI. A
Supabase custom domain supplies an owned hostname, for example
`login.thedigitalcardbox.com` (PROD) and `login-test.thedigitalcardbox.com`
(shared test Auth). Supabase currently requires **a paid plan plus a paid
custom-domain add-on per project**. The owner selected Free, so no upgrade or
custom-domain activation is authorized by this UI change. Do not promise that
every Google screen hides the Supabase domain until actual verification passes.

`auth.thedigitalcardbox.com` and `auth-dev.thedigitalcardbox.com` already serve
authentication email; preserve their Resend records and Microsoft 365 mail.
Do not replace them with a CNAME. Do not point an arbitrary DNS alias at
Supabase, proxy Auth cosmetically, or replace the pinned issuer to alter a label.

If the owner later approves actual dashboard charges: prepare provider callback
overlap (keep existing URL and add custom-domain `/auth/v1/callback`), provision
and verify the Supabase domain/TLS, review issuer handling and identity/session
preservation with the existing adapter, then activate through normal gated
promotion and repeat each provider/recovery/old-account test. Custom-domain
activation changes advertised OAuth callbacks immediately; DNS alone is not
setup. That migration is separate work, not part of this presentation patch.

Sources checked 12 December 2026:
[Supabase Google branding](https://supabase.com/docs/guides/auth/social-sign-in/auth-google),
[Google brand verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification),
[Google button requirements](https://developers.google.com/identity/branding-guidelines),
[Supabase custom domains](https://supabase.com/docs/guides/platform/custom-domains).
