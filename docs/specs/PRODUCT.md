# TheDigitalCardBox product specification

12 December 2026 account-verification correction: Google and Apple customers confirm sensitive actions through their sign-in provider, without creating an app password. The same-account, session/CSRF-bound provider flow preserves the pending form and fifteen-minute security window. Ordinary login callbacks and token refresh do not extend it. See [ADR 0025](../adr/0025-provider-account-verification.md).

**Deployment policy — 12 December 2026:** at the owner's explicit request,
checked `master` builds now deploy to PROD automatically, with no required
reviewer step. [ADR 0006](../adr/0006-deployment-environments.md) supersedes older
per-deployment approval references. Master PR/Build checks, the master-only
PROD environment rule, separate credentials/data, and feature/provider/recovery
acceptance remain required. Restore deployment reviewers only on a later owner
request.



## Owner free-tier verification stage — 9 December 2026

The owner explicitly chose Supabase Free while verifying PROD, deferring paid
upgrades until the app works and real users arrive. [ADR 0023](../adr/0023-free-tier-production-recovery.md)
supersedes the paid managed-backup prerequisite for this stage. A separate
`free_pilot` mode requires an authenticated recent application-database restore
receipt bound to the PROD project, field key and migration manifest; it never
fills full `recovery_verified_at`. The actual 41-table PROD export/isolated local
PostgreSQL 17.12 restore passed. Default managed recovery requirements remain
unchanged. Auth/media/deletion-aware full recovery and scheduled independent
exports remain unverified. Preserve keys, data, authorization, fixed live
prices, signed callbacks, explicit Send and required deployment checks.
Real inbox/purchase/refund/device acceptance remains separate. No paid upgrade,
Twilio activation or real charge occurred. See [free recovery commands](BACKUP_RECOVERY.md#free-tier-application-recovery).


5 December 2026 production decision: use separately managed PostgreSQL for application records and encrypted private object storage for artwork; keep existing DEV/TEST SQLite data. The prepared runtime fails closed until separately provisioned and recovery/provider acceptance passes. See [ADR 0019](../adr/0019-production-postgresql.md) and [owner setup](POSTGRES_PRODUCTION_SETUP.md). This supersedes the preceding SQLite PROD release choice; it does not claim customer launch is complete.

4 December release: [ADR 0018](../adr/0018-environment-promotion-and-recovery.md) promotes the connected application to isolated DEV/TEST and prepares guarded PROD. The current release retains Cloudflare SQLite Durable Objects instead of introducing PostgreSQL, without claiming the original PostgreSQL stories complete. PROD has no seeded/review identities; customer intake stays closed until production configuration, recovery and existing release gates pass. Explicit live Stripe mode is PROD-only; gift money remains external. [Production setup](PRODUCTION_SETUP.md) and [recovery](BACKUP_RECOVERY.md) supersede historical static-only/sandbox-only deployment statements below for this guarded release.

15 November security implementation: [ADR 0015](../adr/0015-security-remediation.md) and the [remediation record](../security/SECURITY_REMEDIATION_2026-11-15.md) fix recent authentication, inactive invitation disclosures, private draft persistence, studio expiry capacity, gift-first lifecycle locking and complete CardVault retrieval in local/DEV. Production release gates and live-payment boundaries remain unchanged.

**Version:** 13 October 2026. **Target:** private external-wallet MVP by 31 October 2026.

The product name is **TheDigitalCardBox**. See [ADR 0004](../adr/0004-product-name.md) for repository and backlog naming.

## Product promise

The host creates an event or occasion page and shares a single link or QR. Guests leave a note or card, may attach one bounded photo, and can choose a host-enabled external gift service. The host keeps a private CardVault and basic export. Words and gifts are independent: a note needs no gift, a gift needs no note, and an AI failure cannot prevent manual writing.

## October scope

1. Managed host sign-in with verified email, server-side event ownership and fresh authentication for publishing or changing gift destinations.
2. Dated event or bounded undated occasion; stable, unguessable and revocable guest link; QR points to the same link.
3. Server checks opening, contribution and final gift deadlines on every write. For dated events, open no earlier than six months before the event; cards, notes and photos close 90 days after. A wedding may remain gift-only until 12 months after; other events close at day 90. An undated page closes within 90 days of publication. Closed links show a closed page. The host retains private CardVault access and export.
4. Manual note, editable card templates, optional bounded photo and explicit book visibility consent. Guided AI offers three editable text choices and card copy/layout suggestions. The server caps and moderates requests. Static templates work without AI. The owner brought a bounded image-generation experiment forward for isolated DEV on 21 October; see ADR 0009. Production image-generation acceptance remains separate.
5. During card box creation, hosts can open optional gift setup after saving the draft. They can configure any combination of Cash App, Venmo, Zelle and PayPal, including none, and manage services later from the box overview or settings. Each service has one exact destination, entered twice and explicitly confirmed by the host after checking that service. A change pauses only that service until fresh confirmation; other confirmed services remain active. Keep an audit record and alert the host.
6. Guest selects an enabled service, sees the host-supplied recipient and full identifier, confirms they will check the recipient inside that service, and then receives an allowlisted server-generated handoff. Switching services or a destination version invalidates that acknowledgment. Never trust a host-supplied arbitrary redirect.
7. The app labels a handoff as **unconfirmed**. Only the host can mark a gift **host confirmed** after checking their own account. A click, return URL or guest report is not proof of receipt.
8. Private host dashboard, consented event-book view, moderation and basic export. Guests are never blocked at premium book entry thresholds.

## Host event choices

The host setup retains Wedding, Other dated event, and One-off occasion, and also offers:

- Gender reveal parties
- Sip and sees
- First Communions / Confirmations
- Debutante balls / Cotillions
- Proms (and pre-prom parties)
- College Decision Day
- Bridal showers
- Bachelor and bachelorette parties
- Rehearsal dinners
- Housewarming parties
- Retirement parties
- Career promotions / Professional graduations
- Bat Mitzvahs
- Wakes / Celebrations of Life

These additional choices use the existing dated, non-wedding lifecycle: contributions and gifts close at day 90. Wedding alone qualifies for gifts through month 12; bridal showers, bachelor/bachelorette parties, and rehearsal dinners do not inherit that extension. One-off occasion retains its bounded undated lifecycle. The selected event label appears in setup and guest landing; wakes and celebrations of life use remembrance wording.

## Persistent customer, guest and gift records

Production follows [DATA_MODEL.md](DATA_MODEL.md) and [ADR 0005](../adr/0005-database-design.md), with managed PostgreSQL and private photo/export storage. Registered customers represent hosts; anonymous guests are event-scoped and independent of expiring sessions. Cards, consent, destination versions, external gift intent/activity and host receipt marks persist independently. The current UI uses fictional records in device-local storage for account-free owner design review; production authorization and storage remain open. See [UI_DESIGN.md](UI_DESIGN.md) and [ADR 0007](../adr/0007-ui-first-design-review.md).

External gift activity is not proof of a financial transaction. Product purchases now have an isolated DEV sandbox implementation (6 November); approved integrated gift ledgers remain a separate Post-MVP contract. Guest intake closure does not delete CardVault records; ongoing private access follows a published retention/deletion policy.

## Beyond October

Supervised live occasions and optional generated backgrounds extend the free pilot. Later candidates include $4.99 premium cards, $15/$30/$79 polished event books priced from 0–99 / 100–299 / 300+ included entries after day 90, hosted product checkout, approved integrated cash processing, licensed art/GIFs and music clips, advanced AI editing, reminders, printed books, video, referrals, pooled gifts, international rails and native mobile apps. The [backlog](../../planning/backlog.md) retains all candidates.

The $500 developer payment is a one-time, indefinitely fixed arrangement for planned code work. It is separate from vendor, hosting, artwork, counsel, licensing and payment-service costs.

## Deployment environments

[ADR 0006](../adr/0006-deployment-environments.md) separates the static UI's DEV feature previews, TEST develop/release deployments and automatic checked PROD deployments from master. The owner temporarily removed required PROD deployment reviewers on 12 December; the existing master PR/Build checks remain. Each GitHub environment holds a distinct account-owned token with Editor access only to its matching existing Cloudflare Worker. No account-wide or domain-route access is required for the current static UI. Environment setup does not implement the production backend or waive the MVP release gates.

## UI-first design review

The customer interface now includes occasion-led creation and planned Apple/Google/Amazon/email account choices with a no-sign-in continuation, a host workspace, opaque invitation-only guest routes, original illustrated cards with optional local GIFs, editorial/collage book views and an in-app administrator workspace. No public event directory is offered. Feature switches and stats are local fictional review data; production roles, feature enforcement, provider transaction matching and licensed GIF search remain separate work. Known name, payment-app alias and an opaque reference assist host gift matching without verifying receipt. See planning/UI_REVIEW.md for decisions and the page map.


## 30 October 2026 design studio

30 October owner-directed DEV extension: prospective hosts may explore/edit invitations before creating an event/card box, with generic stationery and bounded AI artwork. Sending/sharing through the platform remains tied to a created, owned, published event and its private link/QR. The same focused mobile editor serves personal cards. Requested home/process copy and all 17 occasion choices are implemented; payment execution, physical fulfillment and permanent storage are not made live by that copy. See INVITATION_STUDIO.md and ADR 0010.


## 5 November 2026 owner-directed extension

Direct on-design editing, a larger original stationery collection, finite entrance effects, eligible-artwork imports and a separate event-bound save-the-date now extend the design review. At that stage PayPal remained an external reviewed profile route. The separate 3 December product-purchase extension below adds sandbox PayPal checkout without integrated gift processing. Scheduled save-the-dates do not advance contribution deadlines. See STATIONERY_EDITOR.md and ADR 0011. The October schedule is a historical planning baseline; this update adds no November delivery estimate or production acceptance.


## 6 November 2026 product checkout

Owner-directed DEV extension implements Stripe sandbox product purchases: $4.99 signature finish and $15/$30/$79 self-contained digital keepsake books. No basic box fee or paid AI allowance is introduced. Free templates, manual delivery, CardVault and basic exports remain. Final book quotes use frozen eligible membership after contribution close; an explicit DEV provisional option supports testing before close. The owner must configure private test keys, webhook secret and four Price IDs. Missing setup fails closed, and live keys/events are refused. See [PRODUCT_CHECKOUT.md](PRODUCT_CHECKOUT.md) and [ADR 0012](../adr/0012-product-checkout-sandbox.md). This supersedes the earlier “future checkout” boundary only for isolated DEV. Physical fulfillment, live sales and fee/margin reconciliation remain open.


## 11 November 2026 stable DEV deployment

The owner requests the existing connected backend at the main DEV Worker address. `dev` now deploys the tested connected UI/API there; feature previews stay isolated. Stripe sandbox registration uses the stable DEV webhook and return origin in PRODUCT_CHECKOUT.md. The stable store starts separately from retained preview records and uses the same additive migrations and persistent key design. TEST/customer PROD and live-payment boundaries remain unchanged.


11 November end-to-end DEV extension: ADR 0013 brings Supabase-managed verified email/password and Google/Apple host accounts forward for DEV. Passwords stay with Supabase; issuer/subject ownership and encrypted backend sessions keep existing data. Provider configuration is owner-managed. Premium card edition selection and sandbox payment move before explicit card delivery; free cards remain directly sendable. Six Signature treatments share the $4.99 price. Whole-template galleries and persisted selectable slow entrance effects extend the shared editor. Production gates remain separate.


## 3 December 2026 standalone cards and text delivery

Owner-directed DCB-E21 #108–114 adds account-free, eventless cards, separate
recipient/receipt capabilities, verified sender mobile and encrypted customer
contact snapshots. A dedicated delivery aggregate preserves one authoritative
note plus native design. An additive local/DEV migration extends the existing
database/key; it does not create a hidden card box, host/customer account or
parallel registered identity. Guest premium purchases reuse Billing's verified
Stripe sandbox state machine, fixed $4.99 Price ID, signed-event deduplication
and original-method refunds; gift money remains external and unconfirmed.
SMS uses a scoped DEV outbox or configured/approved Twilio service, durable
per-message work, signed carrier callbacks, opt-out and quotas. Recipient reads
exclude sender contact/payment/support data. Account creation is offered after
completion. See [ADR 0017](../adr/0017-standalone-cards-sms.md) and
[setup/operations](DIRECT_CARD_SMS_SETUP.md). Provider setup and production
acceptance remain separate; the owner reviews and closes stories manually.

## 3 December 2026 requested payment methods

The owner selects PayPal, Venmo, Cash App and Zelle for sending gifts; these retain the reviewed, unconfirmed external handoff flow. Premium card/book purchases offer credit cards, compatible Apple Pay and Google Pay through Stripe-hosted Checkout, opt-in Amazon Pay through Stripe, and direct PayPal sandbox checkout under [ADR 0016](../adr/0016-payment-methods.md). A US Stripe account cannot supply Stripe's European-only PayPal method. Direct PayPal is therefore a separate product processor, with explicit authorized capture, signature verification and exact seller/order/amount matching. Configuration and wallet eligibility govern availability; listing a method is not activation or payment proof. The $4.99/$15/$30/$79 prices and free participation remain. Owner registration, private secrets and test steps are in [PAYMENT_PROVIDER_SETUP.md](PAYMENT_PROVIDER_SETUP.md). Live sales and production acceptance remain separate.


## 7 December 2026 production payment preparation

Prepared event card/book purchase methods now integrate with guarded PostgreSQL PROD under ADR 0020: Stripe cards/eligible Apple Pay/Google Pay, opt-in Amazon Pay and separate direct PayPal. DEV/TEST remain sandbox-only; standalone SMS cards retain Stripe. Account activation, hosted identity/recovery/security/operations acceptance and owner release approval remain required. Free participation and unconfirmed external gifts remain unchanged. See [ADR 0020](../adr/0020-payment-production-readiness.md) and [Supabase setup](SUPABASE_UAT_PROD_SETUP.md).


## 7 December 2026 customer production origin

The owner selected `https://thedigitalcardbox.com` for customer PROD. Supabase Site URL/app redirects, checkout returns and SMS URLs use that origin; the actual PROD Supabase Project URL remains its own `https://<prod-ref>.supabase.co`. DNS/custom-domain/HTTPS and coordinated identity/provider acceptance remain required before activation. DEV/UAT isolation, stored records/keys and closed launch switches remain intact. See [domain setup](PRODUCTION_DOMAIN_SETUP.md) and ADR 0006.


## 8 December 2026 requested methods across all environments

[ADR 0021](../adr/0021-payment-environments-and-standalone.md) completes standalone PayPal purchases/refunds and PayPal.Me gifts alongside the existing event methods, and propagates opt-in Amazon Pay to standalone Stripe checkout. Separate buyer/order/refund records, fixed amounts, verified notifications, explicit authorized capture/Send, private contact snapshots and terminal refund/dispute behavior remain. SQLite 011 and PostgreSQL 005 preserve retained Stripe history/ciphertext/keys. DEV/UAT remain sandbox-only; PROD retains explicit live/intake/recovery gates. Actual provider account configuration, device acceptance and deployment are not established by local fixtures.


## 9 December 2026 Stripe live-launch scope

The owner deferred PayPal product checkout and requested real customer purchases through Stripe credit cards, eligible Apple Pay/Google Pay and Amazon Pay on PROD. DEV/UAT retain their sandbox accounts; PayPal app registration/credentials are not a launch prerequisite. Existing live-mode, fixed-price, signed settlement/refund, explicit Send, private data/key, runtime/domain/identity and recovery requirements remain. Verify each wallet's live eligibility and device behavior; a configured method label is not a completed purchase. Do not represent a sandbox checkout, separate payment link or disabled customer API as working website sales. The owner will enter actual payment credentials only on the payment provider's hosted page.


9 December live preparation update: actual live Stripe access/charges/payouts and all four account-owned methods are verified; the owner approved one-time tax-exclusive live prices, which are created and installed alongside the private PROD Supabase connection. Source prepares Stripe live mode/Amazon only, retaining closed purchase/intake gates and sandbox isolation. Build and nine production-mode/deployment/configuration checks pass. Private live API key/database setup, R2/Hyperdrive/runtime/domain, identity/SMS/recovery and actual real payment/refund/device acceptance remain. PayPal is deferred. See STRIPE_ENVIRONMENT_STATUS.md for exact evidence; configuration is not a completed live purchase.

## 14 December template-first DEV revision

Owner review replaces the previous free/Signature selection with one $2.99 greeting-card collection in the redesign preview. Invitations and save-the-dates share the template grid and a fixed bottom editing toolbar. New creation hides GIFs, AI artwork and editable design file controls. Received cards start with a named envelope. The existing logo remains incorporated. See ADR 0025 for price, promotion, migration and external-setup boundaries.


## 14 December 2026 account billing extension

The owner requests a header profile menu and Account & settings payment methods
and purchase history. Billing lists only purchases owned by the verified account.
Saved cards are summarized by brand, last four and expiry; additions/updates use
Stripe's hosted portal with recent authentication. External gifts and anonymous
standalone receipts remain separate. See [ADR 0026](../adr/0026-account-billing-and-profile-menu.md).

## Website audit DEV preview

[ADR 0028](../adr/0028-dev-website-audit-and-keepsake-pricing.md) records the
owner’s approved preview policy. Each guest card and Personal Card costs $2.99
before any configured promotion. Invitations and save-the-dates are free to send.
Hosts open, publish and read their card box for free. Once cards close, they pay
$15, $30 or $79 based on the visible delivered card count to unlock private
exports and both keepsake book layouts. Gift setup is optional. Guests see gift
actions only for enabled, host-confirmed services during the applicable window.

For the December 15 website-audit DEV preview, new guest cards go into the host's private keepsake by default. Guests see this notice before sending, and hosts can keep a card out of the book without losing it from their private card box. Previously sent cards retain their recorded visibility. See [ADR 0028](../adr/0028-dev-website-audit-and-keepsake-pricing.md).

## 16 December DEV composition review

The studio lists edited drafts in the template gallery and records the time
of the last successful save. Anonymous drafts can reopen in the same browser.
Signed-in customers can reopen their designs using their account. See
[ADR 0030](../adr/0030-private-composition-drafts.md).

## Round 22 production implementation

The production candidate uses the reviewed $2.99 card collection and the
post-close keepsake policy. The private PostgreSQL runtime supports scheduled
Resend invitation delivery, opted-in account drafts, and opted-in private
photo uploads through encrypted object storage. Stripe, invitation email, and
AI artwork require their environment's provider configuration. Production
data retention and acceptance apply before activating the new draft and photo
switches.

## 18 December 2026 — beta core delivery and checkout

The owner requests Personal Card email delivery while Twilio provisioning remains pending, and activates the existing separate product PayPal checkout alongside Stripe once the live business app and webhook are verified. Standalone cards retain account-free, channel-specific sender verification, one explicit Send after a verified purchase, and private receipt/recipient links. Email uses the verified business Resend domain and a six-digit expiring verification code. A sender must verify the same email used for their receipt; recipient email delivery is one-time, explicitly authorized, rate-limited and suppressible. The recipient can stop future Personal Card emails using the received-card preferences. Live PayPal remains subject to its own merchant/app credentials, signed settlement, original-method refunds, and controlled acceptance. External gift transfers remain separately reviewed and unconfirmed. See ADR 0030 and the existing checkout and delivery setup guides.

## 18 December 2026 — promotions and administration

The owner requests a $1 holiday card code, recurring owner-created marketing and selected-customer promotions, and private complimentary checkout for the owner and approved developers. A managed administrator can create, pause and review codes. The owner chooses fixed price, amount or percentage, eligible products, audience, date range and usage cap. The owner manages named, time-limited developer grants using verified customer accounts and an authenticator. UAT remains the environment for payment-method simulation. See [ADR 0036](../adr/0036-promotions-and-managed-access.md) and [owner setup](PROMOTIONS_AND_ADMIN_SETUP.md).

## 21 December 2026 — digital keepsake price

A host can read the Card Vault for free. After cards close, a single $14.99 purchase per card box unlocks private downloads and both digital book layouts, regardless of card count. Eligible promotions apply to that base price. [ADR 0037](../adr/0037-flat-keepsake.md) supersedes earlier entry-based book prices for new orders. Greeting cards remain $2.99 in the current collection.

## Artist workflow · 21 December 2026

[Designer Studio](DESIGNER_STUDIO.md) gives commissioned artists a responsive workspace for greeting cards, invitations and save-the-dates. The owner grants temporary collection access and assigns individual projects. A designer can create, duplicate, rename, edit and submit work. The owner can request changes, publish the reviewed revision, restore a published version as a draft or retire a listing. Customers retain the simpler personal editor, including on phones. Saved designs keep their edition. See [ADR 0038](../adr/0038-designer-studio.md).

## Designer Studio assignments · 27 December 2026

The owner may grant verified artists time-limited access and assign existing designs one by one or in bulk. The owner reviews and publishes each submission. Saved customer designs preserve their edition and artwork. See [Designer Studio](DESIGNER_STUDIO.md).

A listing is one editable collection entry. Count shared original artwork once across formats and keep every page and layer together. Authorized contributors can inspect project history. Customers see the approved artist credit. The owner can separately delegate hiding and moving assigned templates to owner-only Trash. Both options default off. Existing cards, invitations and save-the-dates keep working.

## Card box cover photos

Hosts choose a cover when creating a card box or editing Event details. The
picker shows three suggestions for the occasion, a full library and a live
preview. An explicit choice survives an occasion change. When private uploads
are enabled, hosts can preview a JPG, PNG or WebP on their device and upload it
on save. Selecting a library photo and saving replaces an uploaded cover.

The cover appears in All card boxes and in the organizer’s featured card box. Guests see the cover on the standard
landing page. A custom invitation takes its place there. The selection leaves
the invitation design, cards and keepsake unchanged. See [ADR 0029](../adr/0029-blank-design-controls-and-private-uploads.md).

## 28 December 2026 · Customer editor

Production uses the canvas editor for personal and guest cards, invitations, save-the-dates and host stationery. Use the production header, footer, wordmark, palette and typography around the canvas. Keep the production galleries, recipient journey, account and anonymous drafts, private uploads, $2.99 cards, flat $14.99 keepsakes, promotions, checkout and delivery options. Keep the Card Vault viewer and authorized PDF, ZIP and CSV downloads. No customer editing route grants Designer Studio access. See ADR 0025 and STATIONERY_EDITOR.md for controls, scope and rollback.

Customers can switch between Editing and Viewing on the same canvas. Viewing lets them inspect each page without accidental edits. Preview shows the design as the recipient will see it. Closing Preview returns to the previous mode.
