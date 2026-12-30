# ADR 0013: managed DEV accounts and premium cards before delivery

12 December 2026 presentation clarification: registered managed customers see
**Your workspace** in every environment. The server adapter alone is not a
test-account indicator; fictional review accounts retain explicit review
wording. Google-hosted branding remains a separate verified/published provider
setting under [the branding guide](../specs/GOOGLE_SIGNIN_BRANDING.md).

Date: 11 November 2026. Status: accepted for the owner-requested DEV extension; external provider configuration and production gates remain separate.

Use Supabase Auth for customer email/password, verified email, Google and Apple. Credentials stay with that managed provider; the app never stores customer password hashes. Link customers by pinned provider issuer and subject, never by matching email or browser roles. Existing operator credentials do not become public customer accounts. Keep existing DEV SQLite content and encryption key; the production PostgreSQL work in ADR 0001/0005 and #64 stays open.

The adapter needs the existing opaque HttpOnly host-session cookie plus a minimal encrypted token bridge for managed refresh/revocation. New auth_subjects/auth_sessions/auth_flows tables hold identity mapping, encrypted provider tokens and bounded single-use PKCE transactions. Verify users server-to-server, require verified email, revalidate sessions, rotate local login cookies, and apply same-origin/CSRF and rate limits. OAuth uses S256 PKCE with an encrypted server verifier, expiring browser-bound state and fixed return origins. Provider configuration/keys stay on the server. Signup adopts a valid current anonymous workspace only for a new identity; never merge customers by email. Existing-account login cannot silently replace a different temporary workspace containing events.

Premium card selection happens while composing. Six premium editions share the existing fixed $4.99 sandbox price. Cards-owned drafts persist the selected content and edition privately. Billing purchases reference that draft's existing stable card ID. Paid access is still granted only after verified Stripe state. A separate guest-authorized Send operation checks active entitlement, invitation/guest scope, contribution window and switches atomically, then makes the card visible. Cancel/failure/return URLs cannot deliver a draft. Basic cards remain directly sendable; existing accepted cards, orders, gift records and refunds keep their IDs. Full refunds remove premium treatment but preserve delivered words. Drafts are excluded from host inbox, books, moderation and gift attachment.

Animation speed is allowlisted and stored with the existing design document (standard/slow/very slow); slow is the default. Whole-template gallery previews use page scrolling. Motion remains finite, stoppable, static for reduced motion/print, and decorative art stays separate from editable words.

28 December DEV timing update: the editor offers Quick (1.6s), Standard (2.6s) and Slow (4.4s), with Standard as the fallback for designs without a saved speed. Existing Very slow selections and preview overrides use 7.2 seconds. The same speed governs the entrance layers and illustrated scene reveals. See [the stationery editor specification](../specs/STATIONERY_EDITOR.md#finite-animation).

The existing bounded, moderated artwork pipeline is reused with Worker-supported manual redirect handling, a pinned image model, shared quotas and no automatic paid retry. Provider keys must be installed by the owner; fixture tests are not a claim of a real account or image-generation request. TEST/PROD, live payments and database recovery acceptance are unchanged. Keep implementation stories OPEN/In Progress for the owner's manual review.

## 14 November DEV email delivery setup

The owner requested Resend using its official setup guide. Supabase remains the authentication and email-template owner; Resend supplies SMTP delivery on an owner-confirmed dedicated DEV sending subdomain. Use a sending-only domain-scoped SMTP key in Supabase, keep authentication click/open tracking off, preserve existing mail/DNS, and require review of actual DNS records before applying them. Setup OAuth/full-access credentials are not runtime credentials. Cloudflare needs no Resend key or SDK. Maintain local branded Supabase template sources as reviewable configuration backups. Domain ownership, Resend authorization, SMTP installation and real app delivery are acceptance steps, not implied by local tooling installation. This changes no TEST/PROD, persistence, payment or account-access policy.

Owner-confirmed sending domain: `auth-dev.thedigitalcardbox.com`, beneath the owner’s `thedigitalcardbox.com` (the owner-provided domain dashboard confirms Cheapnames.com management, resolving the earlier Namecheap reference; public records list Wild West Domains, LLC and GoDaddy nameservers `ns45.domaincontrol.com` / `ns46.domaincontrol.com`; existing Microsoft 365 mail and quarantine DMARC are preserved). Resend CLI authorization and creation of the isolated domain/domain-scoped sending key are complete. Public DNS additions are in `docs/email-templates/resend-dev-dns.json`; The owner installed all four Resend records through Cheapnames.com. Each matches the prepared value on both authoritative nameservers and the Cloudflare/Google public resolvers. Resend reports verified; all four records are verified. The prepared sending-only credential passed SMTP authentication over verified TLS (235); no email was sent. Existing Microsoft 365 mail, root SPF/DMARC and nameservers remain intact. On 15 November, the owner-configured email/password setup passed live DEV signup, email confirmation, sign-in, sign-out, password recovery and sign-in with the new password. Both emails used the correct sender, subject and DEV application links and reached Resend’s simulated delivery recipient. Email confirmation remains required. Raw Supabase dashboard settings and delivery to a real personal inbox were not inspected; Google and Apple remain disabled. No root mail or website DNS records have been changed.


15 November DEV verification evidence: [sanitized email workflow report](../../docs/email-templates/dev-email-verification.json). One empty, clearly labeled QA host account remains; no events were created, and temporary credentials were removed after sign-out. Keep story #8 OPEN / In Progress for owner review and the remaining provider/production acceptance.


15 November social sign-in activation: the owner requested enabling Google and Apple. The existing Supabase OAuth adapter remains unchanged. Google requires owner-created Web OAuth credentials in Supabase; Apple is pending the owner’s Developer Program enrollment, which the owner confirmed is not active. The project-specific guide records exact callback/origin values, minimal Google identity scopes, Apple Services ID/key/relay steps and secret renewal. No provider is marked enabled without actual configuration and a real sign-in check. See `docs/specs/GOOGLE_APPLE_DEV_SETUP.txt`.

## 12 December 2026 sign-in presentation correction

The owner requests recognizable provider icons and TheDigitalCardBox branding
on Google's sign-in screen. Share local provider-button presentation across
managed and review pages; retain readiness and existing S256 PKCE/issuer/subject
contracts. Google-hosted branding requires Google Console configuration and
verification, not an organization rename or callback rewrite. Use the current
Free setup; paid Supabase custom domains require a later explicit cost decision
and reviewed identity/callback migration. Preserve existing SMTP subdomains.
The owner reports UAT Google sign-in passed; DEV/PROD acceptance and Google
branding verification remain pending. See [branding setup](../specs/GOOGLE_SIGNIN_BRANDING.md).

17 December 2026. Use the fixed GPT Image 2.6 Flare model for card and
invitation artwork. OpenAI retires the previous GPT Image 2 snapshot on
10 February 2027. The existing moderation, private access, and quota policy
continues to govern the same Images API request. See the
[PROD artwork setup](../specs/AI_ARTWORK_PROD_SETUP.md).
