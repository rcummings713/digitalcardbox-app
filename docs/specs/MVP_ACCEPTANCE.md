# October private MVP acceptance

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


5 December 2026 PostgreSQL preparation: local real-database migrations/privileges, hosted identity, scoped card submission, concurrency/rollback, standalone delivery records, verified checkout/refund, private artwork and native encrypted dump/restore pass. A native Cloudflare Worker connects through a Hyperdrive binding. Existing SQLite API tests still pass. These are compatibility/preparation evidence; actual managed PROD configuration, full recovery/media/erasure, provider acceptance and owner approval remain required. [ADR 0019](../adr/0019-production-postgresql.md); [setup](POSTGRES_PRODUCTION_SETUP.md).

4 December release evidence: connected builds now target DEV/TEST/guarded PROD; production snapshots restore into a separate namespace with FK/unique/count/key checks and survive native Worker restarts. Production startup never reseeds or silently replaces a key. DEV/TEST remain sandbox-only; explicit PROD live-mode settlement/refund fixtures are distinguished from actual provider acceptance. These checks do not close the historical PostgreSQL, operator MFA, notification, erasure/tombstone or live-provider gates. [Production setup](PRODUCTION_SETUP.md); [ADR 0018](../adr/0018-environment-promotion-and-recovery.md).

15 November security regressions: verify stale authentication and token refresh cannot authorize publishing/destination edits/private export; same-subject password confirmation preserves the pending form and rejects cancellation/replay/account changes. Verify inactive-link JSON/artwork minimization, sign-out across tabs, expired studio sessions with retained artwork, first-gift lifecycle locking, and exports/workspaces beyond 100 events/1,000 cards/gifts with tied timestamps and concurrent moderation. [ADR 0015](../adr/0015-security-remediation.md) and the [remediation record](../security/SECURITY_REMEDIATION_2026-11-15.md) identify local/DEV evidence and outstanding production gates.

**Target:** Saturday, 31 October 2026. The date is a planning target. A failed gate moves the private release; do not remove a safety check to meet the date.

| Gate | Evidence to collect before release |
| --- | --- |
| Persistent database | DCB-E18 migrations install DATA_MODEL.md in an empty PostgreSQL environment and rerun safely; failed-migration recovery is documented. Tests reject orphan/cross-event references and duplicate writes. Accepted data survives session expiry and ordinary event closure. Future financial ledgers are not claimed live. |
| Host access | Unauthenticated user cannot create/edit an event or see another host's CardVault. Recent authentication required for destination changes and export. |
| Event lifecycle | Test six-month opening, event timezone, day-90 close, wedding gift-only through month 12, undated close, revocation and closed landing for both URL and QR. Writes are rejected by the server, not just hidden in the UI. |
| Manual content | Note and editable card work with AI disabled; one bounded photo uses private storage, consent is persisted and moderation can hide an entry. |
| Guided AI | Three editable choices avoid invented memories; request caps, moderation, input limits and fallback work. No key appears in the browser bundle. |
| Host destination | Each enabled Cash App, Venmo, Zelle or PayPal route was entered twice and confirmed. Editing one route pauses only that route, alerts host and increments version. |
| Guest gift | Guest sees full selected identifier and recipient; changing service resets acknowledgment; stale/disabled routes are rejected atomically; outbound route is allowlisted; no app claim of successful external payment. |
| Private book | Host sees only own consented entries and can export after closure. A gift is never required to submit a note. |
| Reliability and usability | Phone and keyboard flows work, fallback errors are clear, deployment uses HTTPS, backup/restore path is tested, and serious bugs are closed. |

## Release decision

Database evidence includes concurrent route edit/handoff, date edit/first contribution, duplicate outbox delivery, atomic consent, quota reservations and removal/export. Test actual least-privilege runtime credentials. DCB-E08-S05 restores database/private media/key references and reapplies deletion tombstones before reads resume. Domain stories own behavior checks; DCB-E18 provides infrastructure and constrained storage.

On October 30–31, walk through the entire guest and host journey on at least two phones. Ask the host to compare every published destination to their account inside each actual external service. Run wrong-payee, changed-route, service-switch, closed-event and cross-account tests. Record results and issue links. If all gates pass, allow a **small private MVP**. Run two supervised real occasions afterward before expanding access.


## DEV product-checkout evidence (6 November extension)

DCB-E10 #100–105 remains OPEN/In Progress for owner review. Verify missing/private/live-key rejection, buyer/CSRF/event scope, fixed prices, 99/100/299/300 book boundaries, frozen membership with current consent, uncertain-create idempotency, expired-session retry, signed/replayed/stale events, missed-webhook recovery, refund-before-paid ordering, full/partial refunds, disputes and operator pause. Original free delivery/exports and external gift wording remain intact. The API fixture injects a private test provider transport; no browser-accessible fake-paid endpoint exists. Browser tests cover pending/paid/refunded receipts, both album downloads and accessibility. A real hosted Stripe sandbox checkout/refund still requires the owner's configured Stripe credentials and prices and cannot be claimed from fixture tests. No production gate is satisfied merely by this DEV extension.


11 November DEV acceptance adds managed-account verification/role/cross-browser/session/PKCE/recovery checks, original data/key preservation through migration 007, whole-template phone galleries, saved speeds and reduced motion, and pre-send premium draft privacy/payment/send/refund checks. Configured Google/Apple/email and real image-generation checks must be distinguished from fixture evidence. These extensions do not close production PostgreSQL/operations/live-payment gates.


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

## Requested purchase-method evidence — 3 December 2026

Under ADR 0016, test Stripe cards/Apple Pay/Google Pay plus explicit Amazon Pay activation, and direct PayPal sandbox checkout. Distinguish configuration presence, actual provider eligibility, device visibility and completed sandbox transactions. Missing PayPal credentials/merchant/webhook ID or an off Amazon flag must disable the affected option. Test cross-buyer/CSRF rejection, seller/price/currency/order/attempt mismatches, unsafe provider redirects, active-attempt processor switching, ambiguous create/capture retries, approval/forged-return without capture, pending/denied captures, verified/replayed events, refunds/reversals/disputes and pause semantics. Reopen a pre-migration Stripe purchase after migration 009 and verify order/attempt/receipt/entitlement/key preservation. Premium drafts still require explicit Send after verified payment. External gifts retain all destination/version/window/switch and unconfirmed-wording checks above. Fixture/browser checks cannot establish that the owner's PayPal/Amazon/Apple/Google accounts/devices have passed their real sandbox exercises. Live sales and production gates remain separate.


## 7 December 2026 production payment preparation

ADR 0020 adds mocked live-mode checks, real local PostgreSQL PayPal capture/replay/refund checks, concurrent distributed quotas and native Worker client cleanup. These tests do not establish provider/device eligibility, managed PostgreSQL 17 acceptance, SMTP inbox delivery, hosted recovery, retention/erasure, operator MFA, reconciliation ownership or owner UAT approval. Record those separately before enabling production customer intake or live purchases. Standalone SMS checkout remains Stripe-only. See [ADR 0020](../adr/0020-payment-production-readiness.md) and [Supabase setup](SUPABASE_UAT_PROD_SETUP.md).


## 7 December 2026 customer production origin

The owner selected `https://thedigitalcardbox.com` for customer PROD. Supabase Site URL/app redirects, checkout returns and SMS URLs use that origin; the actual PROD Supabase Project URL remains its own `https://<prod-ref>.supabase.co`. DNS/custom-domain/HTTPS and coordinated identity/provider acceptance remain required before activation. DEV/UAT isolation, stored records/keys and closed launch switches remain intact. See [domain setup](PRODUCTION_DOMAIN_SETUP.md) and ADR 0006.


## 8 December 2026 requested methods across all environments

[ADR 0021](../adr/0021-payment-environments-and-standalone.md) completes standalone PayPal purchases/refunds and PayPal.Me gifts alongside the existing event methods, and propagates opt-in Amazon Pay to standalone Stripe checkout. Separate buyer/order/refund records, fixed amounts, verified notifications, explicit authorized capture/Send, private contact snapshots and terminal refund/dispute behavior remain. SQLite 011 and PostgreSQL 005 preserve retained Stripe history/ciphertext/keys. DEV/UAT remain sandbox-only; PROD retains explicit live/intake/recovery gates. Actual provider account configuration, device acceptance and deployment are not established by local fixtures.

## 8 December UAT Stripe configuration checks

UAT’s four prices/private key/eight-event webhook/signing secret are installed. A website-created $4.99 checkout was verified unpaid in the correct sandbox; no grant or purchase/recipient text occurred and the private fixture draft was revoked. Synthetic nonfinancial HMAC, replay and wrong-mode boundary checks pass on the deployed endpoint. These do not establish actual Stripe-origin delivery, a completed payment/refund or device/wallet acceptance. The old deployed checkout is card-only; prepared Amazon/PayPal support still needs reviewed release and acceptance. [Configuration evidence and limits](STRIPE_ENVIRONMENT_STATUS.md).


## 9 December 2026 Stripe live-launch scope

The owner deferred PayPal product checkout and requested real customer purchases through Stripe credit cards, eligible Apple Pay/Google Pay and Amazon Pay on PROD. DEV/UAT retain their sandbox accounts; PayPal app registration/credentials are not a launch prerequisite. Existing live-mode, fixed-price, signed settlement/refund, explicit Send, private data/key, runtime/domain/identity and recovery requirements remain. Verify each wallet's live eligibility and device behavior; a configured method label is not a completed purchase. Do not represent a sandbox checkout, separate payment link or disabled customer API as working website sales. The owner will enter actual payment credentials only on the payment provider's hosted page.


9 December live preparation update: actual live Stripe access/charges/payouts and all four account-owned methods are verified; the owner approved one-time tax-exclusive live prices, which are created and installed alongside the private PROD Supabase connection. Source prepares Stripe live mode/Amazon only, retaining closed purchase/intake gates and sandbox isolation. Build and nine production-mode/deployment/configuration checks pass. Private live API key/database setup, R2/Hyperdrive/runtime/domain, identity/SMS/recovery and actual real payment/refund/device acceptance remain. PayPal is deferred. See STRIPE_ENVIRONMENT_STATUS.md for exact evidence; configuration is not a completed live purchase.

14 December redesign acceptance adds blank-first template search/filter, direct text editing and undo, fixed tool access on phones, event-bound invitation/save-the-date save, signed-in Card boxes navigation, and envelope-before-card presentation. Verify new $2.99 and scheduled promotion quotes on the server, missing/mismatched provider prices, unpaid-send rejection, and preservation of old order amounts/refunds through migration 012. Production photo uploads and actual new-price provider checkout remain separate evidence.

For Round 22 production, use the matching $2.99 Stripe price and confirm both
checkout settlement and refunds. Verify invitation email from the approved
Resend sender with explicit Send and provider acceptance. Check production photo
authorization, expired unclaimed cleanup and account drafts from two browsers
before enabling their opt-ins. Verify the recovery receipt for the exact schema
used by the candidate Worker.


## 14 December 2026 account billing acceptance

Verify the named header menu at 320px/mobile/desktop, route/outside/Escape closure,
keyboard focus and the original logo. Verify account history cannot expose another
host/guest's orders, including via cursor; retain recorded paid/refund/pending
states and existing receipt authorization. Verify portal POST CSRF, recent-auth
on portal and saved-card reads, fixed provider/return origins, mode and customer
matching, minimal masked responses, stable interrupted-creation retries and
stale reservation refusal. Run retained-data migrations on both adapters. Actual
Stripe portal configuration and hosted add/update acceptance remain separate
from fixtures. See [ADR 0026](../adr/0026-account-billing-and-profile-menu.md).

Verify event stationery on DEV by saving two designs in an owned card box,
selecting one, and sending through the labeled outbox to one manual guest and
one CSV guest. Exercise both channels, retry deduplication, private draft and
history access, and the sent snapshot after the template is edited. Check
closed, paused and revoked link handling. Verify saved-card setup in the Stripe
sandbox separately, including choosing that card on an unpaid hosted checkout.

## Website audit preview verification

Exercise unpaid direct guest submission with and without a design. Confirm that
a verified payment authorizes only the scoped guest draft and that the guest
still chooses Send. Verify host export rejection before close, before checkout
settlement, after revocation and across host accounts. Verify that a private
export includes visible host-only cards while the book still excludes them.
Check the flat quote at 99/100/299/300 cards and disabled book and gift controls.

For [ADR 0029](../adr/0029-blank-design-controls-and-private-uploads.md), verify
blank text and image controls on a phone, upload MIME/dimension/size rejection,
wrong-session and wrong-CSRF rejection, private draft reload, and the retained
image through owned stationery save and guest or recipient rendering.
Stable UAT and TEST previews enable private uploads for synthetic acceptance
fixtures. Production uses its separately gated encrypted R2 storage path.

For the next website audit pass, verify 300- and 600-character guest notes
without an inner scrollbar at 390px and 1440px. Check the guest preview, Card
Vault and both keepsake layouts. Open a draft in a second browser tab and check
that it restores the composition while excluding photos and checkout details.
Check the phone header signed in and signed out. Verify that the deployed
homepage transfers under 1.5 MB on its first load and that public marketing
routes deliver readable page content with JavaScript disabled.

For folded cards, verify the review preview is at least 280px wide at 390px and
1440px. Open a legacy card and a version 2 card. Check live inside text, both
halves of a 600-character message, keyboard and touch navigation, dialog focus,
reduced motion, and immutable sent artwork. Check rejected panel fields and
photo dimensions in the shared server validation. Hardware acceptance on
iPhone Safari and Android includes page transitions, rendering and timing.

For the fifth-review viewer, check the front, inside, and back at 360px,
390px, and 430px. At normal zoom the viewer must have no horizontal overflow.
Check position, size and rotation changes by pointer and keyboard, and confirm
the same geometry survives a saved draft reload. Keep the physical-device
animation check and commissioned-art rights review open until verified.

For the private keepsake, verify that the host can open, favourite and mark their own delivered cards as thanked. Check that those changes persist after reload, and that the book, author index and slideshow exclude guest-private and host-hidden cards. Verify the paid ZIP opens offline, contains the same eligible snapshot as the HTML edition and is unavailable once the entitlement is revoked.

For the eighth website review, use all 15 audited viewport sizes, including the five iPhone Duo sizes. Verify that editor controls fit on two compact rows, the design tools occupy one compact row, and the open inspector and viewer controls leave the card visible. On the website-audit DEV preview, verify that a new guest sees the disclosure instead of a book checkbox, the delivered card appears in the private book by default, existing private cards stay out, and hidden cards remain available in the owner's private box.

For the tenth website review, verify that a retained draft opens with its message and signature inside, the cover agrees with the recipient view, and the user can arrange photos, decor and text in one stack. Save a draft after editing its liner and re-open it. Verify the same settings and native text appear in the recipient view. Exercise a long message with continuation pages, reduced motion and the fitted compact viewer.

Verify the Round 11 journey at 390×844 and 1440×900. Open a template, edit with one tap, return to the gallery with Back, and restore the same draft with Forward and reload. Exercise each tool on the four card faces, customize the envelope, and record the opening and page turns. Blank cards show no printed placeholder, interior art or fit warning.

For Round 12, close the editor tab, open the gallery in a fresh tab and recover
an edited draft. Verify the save time appears after an edit. Click the middle of
an existing word and check the insertion point. At 390×844 verify that the card
stays in view as you open each sheet. At 1440×900 check that the full card and
page tabs show as soon as you open a template. Exercise account isolation,
conditional writes and encryption for signed-in drafts.

For Round 13, close the sealed preview and use Signed as at every audited
viewport. Check that page labels fit and the page tabs are clear of the dock
on entry. On the draft row verify a cover thumbnail, rename, delete and Undo.
Edit the same account draft in two tabs and exercise both recovery choices.

For Round 14, reload and traverse history before editing the Little Meadow
template. Verify that a new humor card shows art on the left and only the
punchline and empty-message prompt on the right. Check that the canvas, page
tabs and dock are visible on entry at all 15 sizes, with a canvas at least
200px tall at 844×390. Check draft cover click targets and menu controls, and
verify the new-card prompt after a failed save.

## Round 15 card editor and preview

Verify the same recipient name in the Personal Cards envelope, Details, and sealed Review preview. Check that an edited guest addressee survives draft reload and appears on the submitted card. Check older cards using the event host name. Confirm that Details, Review, and receipts show only the cover, then open the Review preview to see all four faces. At compact phone sizes, confirm the canvas, panel tabs, and tool dock fit together and that opening a tool preserves a usable canvas. Exercise the sender Review layout before requesting verification.

## Round 16 editing and layout

Open a Personal Card, a blank card, a guest card, and a studio invitation from
template links. Reload each before editing and verify that no draft exists. Edit
and reload each twice, checking that the same draft retains the content and
envelope addressee. At 320, 360, 390, and 430 pixels wide, check that the typing
hint stays within the card and clears without moving the page tabs. Compare FAQ
dividers and tap targets, compact save labels, and solid paper behind blank text.

## Round 17 card collection and viewer

Check the 35 available lettering editions against their versioned copy. Confirm
the front and inside-right payoff are distinct, the personal note starts empty,
and saved legacy cards retain their edited words. Verify zero listed concepts
that still require art. Test holiday and recipient filters, all result batches,
and return focus through All templates and Back. Save a favorite in one tab and
check it in the editor and a second tab. Exercise forward and reverse turns,
continuation pages, dot jumps and reduced motion in the card preview. Confirm
the keepsake book keeps its pages mounted while a leaf turns. Check that the
opening effect plays once and is removed within 2.5 seconds.

## Round 18 gallery, lettering and panels

Open the full catalog and confirm each card's saved occasion, a clear inside
left and the matching envelope. Open a stored version 1 card and a version 2
card with previously printed text. Add a left-panel note and verify that the
phone viewer includes it, then verify the empty panel is skipped on another
card. Measure foil contrast against each paper, check the 30th birthday
numeral, Christmas list and New Year clock, and inspect the inside-right paper
around the printed payoff.

Exercise multi-select facet counts, quick chips, empty-result recovery,
URL restoration and keyboard focus after closing the popover and phone sheet.
Measure the height of the controls, caption and favorite targets at phone,
tablet and desktop widths, including the two-row signed-in header at 768px.

## Round 21 audit preview

Check editable and preview fit for the Christmas list, 50th birthday,
Congratulations and New Year lettering templates on phone and desktop. Verify
the viewer's sealed and open states, focus return, gift wording, and the phone
host toolbar's clearance. Verify that a mixed-event bulk card selection is
rejected before any card changes, the gallery never obscures the card artwork,
and private downloads remain gated by the existing export authorization.

## 18 December 2026 — beta core delivery and checkout

The owner requests Personal Card email delivery while Twilio provisioning remains pending, and activates the existing separate product PayPal checkout alongside Stripe once the live business app and webhook are verified. Standalone cards retain account-free, channel-specific sender verification, one explicit Send after a verified purchase, and private receipt/recipient links. Email uses the verified business Resend domain and a six-digit expiring verification code. A sender must verify the same email used for their receipt; recipient email delivery is one-time, explicitly authorized, rate-limited and suppressible. The recipient can stop future Personal Card emails using the received-card preferences. Live PayPal remains subject to its own merchant/app credentials, signed settlement, original-method refunds, and controlled acceptance. External gift transfers remain separately reviewed and unconfirmed. See ADR 0030 and the existing checkout and delivery setup guides.

## Promotions and managed administration — ADR 0036

Across DEV and UAT verify valid, expired, paused, exhausted, unauthorized and mismatched codes, fixed $1 card pricing, percentage and dollar reductions, quote retry/concurrency, and the same promotion on guest cards, standalone cards and eligible keepsakes. Verify customer-specific account binding, secure owner TOTP enrollment and challenge, ordinary customer denial, developer-only diagnostics and internal checkout, CSRF, expiry, revocation and owner-only grant management. Verify Stripe's exact original subtotal and actual discount and total, webhook signature/replay, $0 completion without a PaymentIntent, PayPal positive discounted amount, refund of the actual charge, explicit Send and unchanged original orders. Confirm completed complimentary orders contribute zero revenue. PROD requires matching migration and recovery evidence, verified provider configuration and owner browser acceptance.

## 21 December 2026 — flat price and owner handover

Verify $14.99 at 0, 99, 100, 299, 300 and larger card counts. Check the public and host pages, a signed discounted order, missing and stale Stripe prices, tampered browser input, and preservation of historical amounts, entitlements and refunds across SQLite 019 and PostgreSQL 013. Recheck cutoff, ownership, consent, moderation and private downloads.

Rotate the sole owner subject in a fixture. Verify the previous authenticated owner loses promotion and grant permissions, the new verified account must complete its own MFA, and an email string alone never grants access. Production acceptance requires the business owner to sign in with their own authenticator.

## Post-MVP acceptance for Designer Studio · ADR 0038

- Verify separate owner, artist, other artist and customer accounts. Reject missing MFA, incorrect subject, excess scope, unassigned edits, expired or revoked access and attempts to use privileged business actions.
- Start blank and copied designs for all three collections. Switch between Canvas, Layers and Inspector on phones and tablets without losing edits. Check desktop precision tools, typography, photo masks, proof widths and owner feedback. Keep private art and source information out of customer results.
- Require rights evidence and editable placeholders. Reject stale approvals. Check that a replacement remains staged until approval, an archive blocks new use, and restoring an older version requires review.
- Reopen a saved card, invitation and save-the-date after replacement and archive. Verify art, credit, mobile presentation and exports. Complete the [hosted acceptance and recovery checks](DESIGNER_STUDIO.md#release-checklist) before launch.

## Designer Studio assignment acceptance · 27 December 2026

Verify full-catalog and single-collection assignment, stale preview refusal, preserved drafts and live editions, no duplicate projects, no reassignment of others’ work, review and archive exclusions, assignment history, revocation, MFA and denied non-owner bulk attempts. Verify an artist can open an assigned original after refresh.

Check counts at listing, ID and design level. Verify uploaders and edits remain visible on each assigned project after a large batch. Deny guests and unrelated artists. Protect the published credit. Verify disabled defaults, each permission independently, revocation, Trash isolation, recovery without automatic relisting and owner return. Check new uses are denied while existing saved designs, invitations, cards and exports remain readable.

## Card box covers

Check three suggestions for each occasion, the full library, keyboard and
touch selection, a changing preview, saved choices after reload and the
original three covers. Test valid and invalid files, cancellation before
upload, upload failure and retry, and a disabled upload switch. Verify the
saved cover in All card boxes, in the organizer and on a separate guest browser. Check that
a custom invitation takes precedence, a scheduled or inactive link cannot
retrieve the photo, and a different host or event cannot claim or read it.
Replace an upload with a library cover and verify access to the previous
image ends immediately. Exercise private storage cleanup separately.

## 28 December 2026 · Customer canvas acceptance

- Confirm the production wordmark, navigation, footer, fonts, blush workspace and green controls throughout the editor. Check a save-the-date on both phone and desktop. Keep the artwork, customer fonts, color swatches and recipient preview independent of the site theme.
- On phone, tablet and desktop, start from a blank design, a template link and an existing draft. Test keyboard, touch, rotation, reduced motion, selection, resize, formatting, private photo replacement, template changes, undo and redo. Check visible Continue, save status, File, Layers and every labeled face including the envelope.
- Save and reopen a styled draft. Switch to classic controls, edit and save, then return to the canvas. Verify effects, photos and invitation graphics survive. Compare recipient, Vault, book and export rendering. Check continuation pages for 600-character messages.
- Exercise personal checkout, cancellation, retry, verification and explicit Send with test providers and delivery sinks. Verify guest windows, consent, destination versions and unconfirmed external gifts. Check host stationery, recipient selection and save-the-date variants.
- Verify customer denial, assigned artist access, owner publication, published credits and retired links. Stop rollout for any lost content, preview mismatch, permission, checkout or delivery regression. Require owner review on the isolated TEST preview before production.
- Enter Viewing from Editing or the compact File menu. Check page changes, zoom and recipient preview without editing or undoing content. Return to Editing and verify undo and redo still work. Check vertical alignment and color changes for envelope, backdrop and seal swatches on phone and desktop.
