# October private MVP acceptance

12 December 2026 account-verification correction: Google and Apple customers confirm sensitive actions through their sign-in provider, without creating an app password. The same-account, session/CSRF-bound provider flow preserves the pending form and fifteen-minute security window. Ordinary login callbacks and token refresh do not extend it. See [ADR 0025](../adr/0025-provider-account-verification.md).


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
prices, signed callbacks, explicit Send and the owner's deployment approval.
Real inbox/purchase/refund/device acceptance remains separate. No paid upgrade,
Twilio activation or real charge occurred. See [free recovery commands](BACKUP_RECOVERY.md#free-tier-application-recovery).


5 December 2026 PostgreSQL preparation: local real-database migrations/privileges, hosted identity, scoped card submission, concurrency/rollback, standalone delivery records, verified checkout/refund, private artwork and native encrypted dump/restore pass. A native Cloudflare Worker connects through a Hyperdrive binding. Existing SQLite API tests still pass. These are compatibility/preparation evidence; actual managed PROD configuration, full recovery/media/erasure, provider acceptance and owner approval remain required. [ADR 0019](../adr/0019-production-postgresql.md); [setup](POSTGRES_PRODUCTION_SETUP.md).

4 December release evidence: connected builds now target DEV/TEST/guarded PROD; production snapshots restore into a separate namespace with FK/unique/count/key checks and survive native Worker restarts. Production startup never reseeds or silently replaces a key. DEV/TEST remain sandbox-only; explicit PROD live-mode settlement/refund fixtures are distinguished from actual provider acceptance. These checks do not close the historical PostgreSQL, operator MFA, notification, erasure/tombstone or live-provider gates. [Production setup](PRODUCTION_SETUP.md); [ADR 0018](../adr/0018-environment-promotion-and-recovery.md).

15 November security regressions: verify stale authentication and token refresh cannot authorize publishing/destination edits/private export; same-subject password confirmation preserves the pending form and rejects cancellation/replay/account changes. Verify inactive-link JSON/artwork minimization, sign-out across tabs, expired studio sessions with retained artwork, first-gift lifecycle locking, and exports/workspaces beyond 100 events/1,000 cards/gifts with tied timestamps and concurrent moderation. [ADR 0015](../adr/0015-security-remediation.md) and the [remediation record](../security/SECURITY_REMEDIATION_2026-11-15.md) identify local/DEV evidence and outstanding production gates.

**Target:** Saturday, 31 October 2026. The date is a planning target. A failed gate moves the private release; do not remove a safety check to meet the date.

| Gate | Evidence to collect before release |
| --- | --- |
| Persistent database | DCB-E18 migrations install DATA_MODEL.md in an empty PostgreSQL environment and rerun safely; failed-migration recovery is documented. Tests reject orphan/cross-event references and duplicate writes. Accepted data survives session expiry and ordinary event closure. Future financial ledgers are not claimed live. |
| Host access | Unauthenticated user cannot create/edit an event or see another host's private card box. Recent authentication required for destination changes and export. |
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


## 14 December 2026 account billing acceptance

From My Card Boxes, create a box and open the intended overview, editor,
inbox and sharing tools for two different boxes. Search both boxes in Inbox.
Check an empty account and a closed box. Check that old private bookmarks
require sign-in and that public examples and single-card links stay separate.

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

Verify the Round 11 journey at 390×844 and 1440×900. Open a template, tap to select a text layer, tap it again or choose Edit to type, return to the gallery with Back, and restore the same draft with Forward and reload. Exercise each tool on the four card faces, customize the envelope, and record the opening and page turns. Blank cards show no printed placeholder, interior art or fit warning.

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

## Designer Studio assignment acceptance · 27 December 2026

Verify full-catalog and single-collection assignment, stale preview refusal, preserved drafts and live editions, no duplicate projects, no reassignment of others’ work, review and archive exclusions, assignment history, revocation, MFA and denied non-owner bulk attempts. Verify an artist can open an assigned original after refresh. Verify managed DEV developers can create, but cannot assign or publish, and ordinary accounts and review operators cannot enter.

Check counts at listing, ID and design level. Verify uploaders and edits remain visible on each assigned project after a large batch. Deny guests and unrelated artists. Protect the published credit. Verify disabled defaults, each permission independently, revocation, Trash isolation, recovery without automatic relisting and owner return. Check new uses are denied while existing saved designs, invitations, cards and exports remain readable.

## Editor viewing mode

On DEV, switch the birthday template `card-bd-08-v1` to Viewing after editing.
Verify that the design and selected face remain visible, editing controls and
shortcuts are unavailable, and the sealed Preview closes back to Viewing.
Verify that Undo and Redo still work after returning to Editing. Check the
compact File entry and return to Editing after rotating a phone viewport.

## Card box covers

Check three suggestions for each occasion, the full library, keyboard and
touch selection, a changing preview, saved choices after reload and the
original three covers. Test valid and invalid files, cancellation before
upload, upload failure and retry, and a disabled upload switch. Verify the
saved cover in All card boxes and on a separate guest browser. Check that
a custom invitation takes precedence, a scheduled or inactive link cannot
retrieve the photo, and a different host or event cannot claim or read it.
Replace an upload with a library cover and verify access to the previous
image ends immediately. Exercise private storage cleanup separately.

## Artist import acceptance · 28 December 2026

On desktop and phone, edit unlocked text on the Studio canvas, drag and resize layers, and verify the Inspector, Proof and saved draft agree. Check keyboard editing, undo and redo, locked layers, and Escape on an import with preserved print. Move and resize a marked photo and correct recognized words directly on the artwork before creating the draft.

Verify an artist can correct text, mark and erase a photo, inspect the repaired area and create a private draft. Check publication as the owner, then change the greeting and remove the picture as a customer. Confirm the fixed background remains intact. Reject unauthorized collections, private frame references and forged customer photo IDs. Check still, GIF and two-scene MP4 imports, single playback, the reduced-motion poster, archived edits and media exports. Use synthetic artwork for automated publication tests.

Open Upload guide as an artist and owner. Check each topic on phone and desktop, try the typeface sample and compare the list with the importer. Close with Escape during an import and in Proof. Verify the file, edits, permissions and active Studio screen are unchanged. Start an import from the library guide.

In DEV, move a greeting card to Invitations and then Save the dates through Listing. Check Undo, saved drafts after a reload, the required editable fields, any imported artwork, and the library filter. Reject stale edits, pending reviews, moves outside the artist's scope and moves of managed originals. Publish a moved draft and verify that the current gallery follows the new edition and that existing customer designs still reopen the earlier edition.

## DEV collection checks

Check that incomplete or stale selections cannot switch the gallery. Verify the owner and a separate DEV Studio administrator with independent MFA. Verify expiry during a session, a mismatched issuer or account, and denial in previews, TEST and production. Test a missing binding, CSRF, access to others’ drafts and media, unauthorized assignment and grant requests. Check private staging, all three collection counts, existing saved designs, archived originals and released artwork. Compare the original with the imported poster and the opening, middle and end of each animation. A movie with its own envelope must play without an extra opening or empty leaves. Check the sender’s added message separately.

Compare unedited stills at two sizes, reduced motion and timed playback with the source. Verify the first frame and final poster. Edit a name, remove a photo and replay. Check that neither the old wording nor the photo returns. Disable the original rendition for erased content and replacement backgrounds. For corrections, reject stale previews and changes to authorship, source or rights. Check that retrying a transfer creates no duplicate asset and the old edition remains readable.

Verify that the SQLite query plan uses the Studio history index for a current-revision Trash check with thousands of unrelated uploads. Verify that a daily database limit stops a DEV transfer with reset guidance and that retrying the same files preserves earlier editions.

After a large import, check that the workspace still shows only the signed-in host’s latest 50 actions. Verify that the query uses the actor and time index and avoids a full scan and sort. Include a host with no activity.

## Published artist collection

Verify 89 cards, 41 invitations and 22 save-the-dates in DEV and all 884 original listings archived. Check the three galleries and editor picker, blank creation, old bookmarks, the eight occasion pages, the sample wedding box and book, organizer and inbox. Check a catalog failure and retry. Confirm that a new submission cannot select a retired key and that an existing saved version still opens. Repeat against each target’s own catalog at promotion. Compare all 152 public editions and 1,229 artwork files with the reviewed release. Reject mismatched collections and photos from another edition on both database runtimes. Verify DEV edits cannot change a deployed site.

## Sent cards in DEV, UAT and production

Check the four signed-in header items, phone access and the Profile and
Sent Cards links. Send before registration, then sign in with the verified
address in the same sender session. Verify that only eligible sent cards
appear and that the link persists in another browser. Exercise individual
receipt recovery, wrong account, recipient link, restricted session, stale
CSRF, draft, duplicate, revoked card, protected artwork and pagination.
Check recipient, local timestamp, cover and full-screen viewer. Leave the
visitor header and guest access unchanged.

## DEV email and promotions — TASK-01

- Verify a sender using the session's test outbox. Send a single card to a
  `.test` address. Open the private link in a separate browser and check that
  sender contact details stay private. Check opt-out and revocation.
- Reject non-test addresses on hosted DEV. Check that switching delivery
  channels clears consent. Reopen a text card created before SQLite 017.
- Check promotion limits, restricted accounts, revocation, role boundaries,
  payment totals, complimentary completion and explicit Send with fixtures.
- Fetch `/terms` without running scripts. Both email and SMS terms must be
  present in the initial HTML.

## Recipient imports and delivery · TASK-03a

Check that exports keep usable rows, a phone column triggers a warning, and imported SMS fails in both API and storage. Simulate provider refusal and timeout separately. Confirm a delayed retry occurs once and a timeout is never retried.

In Invite & share, try an iPhone vCard with two names, a Google CSV and the Android contact picker. Select one row and inspect the request. Check that no other person or phone hint reaches the server. Verify native export and file labels on hardware before release. Simulating data in browser tests covers the application portion only.

## Invitation review · TASK-03d

Use synthetic data to check 21 viewports, the import dialog, the list and the proof. Verify 150 texts and 300 unique email deliveries, including retries of the same request. Advance the test clock for the review interval and daily resets. Exercise the 500-person boundary and opt-outs before enqueue and again before delivery.

## Private cart · TASK-04

Use separate cookie jars. Repeat line and recipient requests. Submit a stale version, bad email, imported phone and a repeated address. Verify that valid people remain and a second line can use the same recipient. Test the name placeholder with punctuation, braces and emoji. Keep one approved photo attached to two lines through an edit.

## Cart checkout · TASK-05

Test a single provider session with quantity 12, tampered price, quantity and total, replay, consent, cancellation, stale totals, partial and full refunds, disputes, opt-out during checkout, SMS capacity and one receipt. Use both databases and simulated providers.

## Bulk discounts · TASK-12

At 10% off from 10 cards, check 9, 10 and 12 cards at $26.91, $26.90 and $32.28. Change the discount before settlement. Verify both provider totals, the receipt, a $2.69 refund and the unchanged price on the remaining 11. Verify a developer, a Studio account and an owner without MFA cannot manage discounts.

## Card screens · TASK-06

Check the existing editor with DCB_BULK_CART off. With it on, check a single text card, 10 people on one card, 10 separate designs and mixed quantities. Verify a reload, distinct envelope and message names, separate unchecked permissions, a single checkout per cart and all 21 browser sizes with long and ordinary names. See the [browser review](../qa/cart/README.md).

## Private orders · TASK-07

Open one receipt in a new browser. Check an unrelated order and the original cart remain private. Exercise both corrections and reject a third, an old link, a bad CSRF token and any uncertain delivery. Find the order by reference, email and phone as a recently authenticated operator.

## Contacts · TASK-08

Verify cross-account denial, request replay, revision conflicts, account deletion, opt-outs and explicit save or dismissal. Check the list and editor at 21 sizes and verify that selecting all chooses only email.

## Individual designs · TASK-09

Choose ten recipients on one screen. Review shared and distinct notes and check one copy per recipient after repeated requests.

## One-time Google Contacts import · TASK-10

Check state expiry, replay, cross-session denial, primary addresses, no default selections and discarded import rows on both databases. Exercise the same-origin browser callback with a synthetic provider.

## Invitations in the cart · TASK-11

Use five cards plus forty save-the-dates, ten repeated sender actions or provider retries, an event paused before settlement, stale design revisions, missing account proof and invitation-only checkout. Confirm only five cards are charged and one batch is queued.

## Private guest details · TASK-13

Check host isolation, anonymous retries, unselected mobile permission, the three-text ceiling, link replacement, revocation and event closure. Verify private response headers and the 20-per-hour address and 500-per-event limits.

## Temporary administration on stable DEV, 30 December 2026

Verify both the owner and separately approved DEV administrator using independent MFA. Check that Profile shows the expiry, all management tools load and grants cannot outlast the administrator or extend their own access. Confirm loss of access at the original expiry and denial on a mismatched account, preview, UAT and production. Retest the ordinary Studio-only role with the second setting absent.

## Personal and group invitations, 30 December 2026

With simulated Resend delivery, remove the business address. Send a personal invitation with the business name and one-click unsubscribe. Confirm the private alert address stays private. Reject a group at review and confirmation, keep earlier groups queued, then restore the business address and verify each remaining delivery exactly once. Verify the DEV outbox still handles 300 imported people.

## Production activation, 30 December 2026

Test migration 021 against a restored schema 20 snapshot. Verify group checkout, rollback switches, event links and private Sent Cards on PostgreSQL. Use provider fixtures to check opted-in guest texts, saved consent changes before dispatch, separate host approval, retries, opt-outs and duplicate delivery. Test the production UI up to verification without a live payment or message.

## Quantity-first card purchase · December 30, 2026

See [ADR 0046](../adr/0046-quantity-first.md). New card gallery orders can reserve a quantity before personalization. Verify that payment alone sends nothing and that only the current buyer session can authorize the complete allocation once. After verifying the checkout email, a buyer can move an unfinished order to a new session. An operator can refund the full unused purchase before delivery authorization. Existing mixed carts retain their reviewed checkout.

### Corporate pilot · ADR 0047

Check both sides of each quantity threshold and annual rounding. Test mobile and desktop template selection, accessible labels, quote consent, duplicate submissions, administrator MFA and isolation of Team pricing. A 25-card Team order costs $54.75. Verify checkout for 250 at $422.50 and 1,000 at $1,190. A buyer receipt must precede any authorized recipient job. Verify claim link rotation, address verification, consent, deduplication, stale reviews and capacity. Check an Excel note and sender name before and after reloading. Confirm the recipient sees the new name and the buyer retains the original receipt. A 1,250-card annual quote estimates $1,337.50 and creates no order. Reject unsupported quantities and invalid schedules. Verify exactly one job per recipient and no access before release. Test voluntary receipt privacy, cost center isolation and CSV escaping.

### UAT keepsake walkthrough

Create a dedicated published sandbox box with a title beginning with “UAT ”. After an eligible test contribution, the host can confirm “Close this UAT test box” from Event book. This permanently backdates the test fixture beyond the full contribution window. Use only synthetic events. Verify the guest link closes, export still requires payment, a complimentary order is confirmed by Stripe and the buyer can reopen the download after signing in again.

## Template resolution

Verify the source, poster and motion dimensions in Studio with a large still, transparent GIF, small source and a high-resolution MP4. Check lossless alpha, stripped metadata, byte limits, both sheet layouts, the partial final sheet and private access. In the gallery, editor and viewer check stills, looping previews, finite playback, reduced motion, replay and a failed clip. Personalize an imported name on the opening and details page. Verify that its original wording stays absent. Compare the [pinned release](../qa/template-quality.md) with the same frames at phone and desktop sizes.
