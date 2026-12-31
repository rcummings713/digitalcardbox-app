# TheDigitalCardBox application UI

**Updated:** 18 October 2026. **Stage:** local design review with a persistent test backend (ADR 0008); production integration remains open.

## Homepage link previews

Homepage links on DEV, UAT and production share the same 1200 × 630 JPEG
of the redesigned homepage and its sample cards. The initial HTML includes
the Open Graph image and page URL. DEV and UAT use their own origins.
Production uses https://thedigitalcardbox.com/ even for links with query
parameters. Private invitation links retain generic artwork and omit private
URLs. Publish each updated image under a new filename.

## Responsive site, 28 December 2026

Use the 28 December Jeta phone homepage as the visual reference for
small screens. Let the layout respond to the available width and scroll
vertically. Preserve browser zoom. Start every page with readable controls.
Pricing, How It Works, Event QR and Card Studio use their responsive layout
at every width. Card previews retain their own zoom controls.

On Home, put the introduction above the wedding and birthday samples
on narrow screens. Keep both creation paths. Let phone visitors step
through Two Ways to Celebrate and show the steps together when they fit.
In the second hosting step, Scan, show a guest photographing Paul and
Sasha’s wedding sign. Show the envelope logo, TheDigitalCardBox wordmark
and identical QR code on the sign and phone. Keep the whole image visible.
Use the public sample QR from the target environment’s `/table-qr` preview.
Replace the embedded code and verify both destinations before promoting
this asset to another environment.
On phones, show the Event QR Code Generator’s sample wedding details and
QR sign in the third hosting step, Card Box. Keep the whole sign visible
and use only the public sample card box for the QR destination.
Show the shoebox comparison once.

Use high-resolution photos for the wedding sign, birthday card, friends
and shoebox. Keep the same framing as Home scales. Check the selected
image against the displayed size and device pixel ratio, including room
for pinch zoom on phones. Load the two lower photos lazily.

Group the studio tools, comparison and three gift and privacy notes
in rows on wide screens and stack them on small screens. Finish with
the yellow creation banner and the shared site footer. The homepage example
keeps the friends’ photo in a square frame with room above both heads. Visitors
can preview a second photo and an optional gift amount on their device.
The example never saves a card or sends a gift.
Use the app’s existing access and fee terms. Both creation buttons open
the QR generator. Templates opens the library in Card Studio.

Use the Home header and footer on every standard page, including Card
Studio, credits and template errors. Keep the same navigation labels and
order on desktop and in the phone menu. Mark the current destination.
On DEV the signed-in header shows the logo, My Card Boxes, Send a Digital
Card and Invitations in that order. Invitations includes Save-the-dates.
On phones keep My Card Boxes visible and put sending and stationery in the menu.
Keep the account dropdown on the right with Profile, Sent Cards for registered
accounts, Account & settings, Help, Feedback, Refresh and Sign out. Invitation pages keep the
same header and home link with public navigation omitted.

Keep Explore, Support, Information, Instagram, Templates, Share,
Security & Fees and the copyright together. Share always uses the
public homepage URL. Keep footer links at reading size.
List “About The Digital Card Box”, “How It Works” and “Pricing” in that
order in the footer. The About link opens `/about` with the heading “The Digital Card Box”.
Keep the logo beside the links on tablets and centered above the
links in compact footers. Leave room between the touch targets.

Use the Home logo in headers, footers and existing card-back credits.
Size the envelope and wordmark together. Keep the original type and
colors on printed and saved artwork. Header and footer logos link home except in
the template editor, where the brand remains a label. Give the credit
a light backing for contrast on dark paper. Preserve each card’s artwork,
attributions and existing links. Use just the envelope on blush in the
browser tab.

Use 44 px touch targets for the main actions and 16 px form text on phones.
Keep browser zoom, working links, keyboard tabs and the signed-in account
menu. The birthday example retains the existing walkthrough on request.
On Home, Create Free Card Box and Start an Event Card Box open the QR generator.
Send a Digital Card opens Card Studio. The invitation lookup remains at
`/for-guests`.

Use one **Send a Digital Card** link in the homepage header, desktop
navigation and mobile navigation. It opens Card Studio at `/cards`, where
visitors can start with a photo, a blank card or a template. Old `/designs`
bookmarks still open Card Studio. Direct links to `/cards#studio-templates`
and `/send` continue to work. Use **Send a Digital Card** for the feature
across the homepage, How It Works, and the standalone composer. Use
**digital card** in descriptions and distinguish optional gifts from delivery.

For visitors, show **More** in the wide header. On narrow screens, use the menu icon
to open the full navigation. Include For guests, Card Boxes,
Invitations and Save-the-dates. Card Boxes opens the visitor sample.
For hosts, My Card Boxes opens the private workspace. Keep the dropdown readable at
phone widths and support Escape, outside taps and keyboard navigation.

- Keep pricing rows and prices together. Phone users can expand pricing
  questions and switch between host, guest and direct card instructions.
  The comparison and card examples remain interactive.
- Keep the generator at `/table-qr` in two columns when there is room.
  On small screens, stack the controls and live sign with links between
  them. Keep the footer and controls off the printed sign.
- Show the generator’s sign below the guest link on Invite & share. Both
  screens print one sheet at the selected size and download the same PNG
  as the preview. Default to the 5 × 7 table tent. Offer the 8 × 10 easel,
  4 × 6 e-invite, 3.5 × 5 insert and a plain 4 × 4 black and white QR code.
  The plain option hides all copy, ornament and branding. Choosing a sign
  again restores the host’s edits, including the optional price line.
- Keep samples distinct from published events. Only show confirmed, enabled
  gift methods for an open event. Sign edits follow each event in the current
  tab until reload or sign-out. Always use the current guest link.
- At `/cards`, put the Studio title, Front & Media, Inside Note, preview
  and send controls below the site header. Keep a single header logo and
  More menu. Place the live card above the tools and delivery options on
  phones, alongside them on tablets and between them on wide screens.
  Use the same high-resolution throwback photo in the picker, live card
  and editor. Leave room above each head in the wide preview. Retain
  the original artwork for previously saved and sent cards.
  Select the photo to edit.
  Templates jumps to the library below. The example phone and $100 gift
  stay out of delivery. Only an explicit amount adds a gift note.
  Keep song and GIF options out of the site, including previews, help text,
  default template wording, accessibility labels and homepage link images.
  Preserve earlier designs, animation playback and credits.
  The template library uses the live catalog, milestone counts, favorites
  and existing filters. Keep phone numbers out of URLs and design drafts.
  Send a Digital Card opens the recipient view as a preview of the current
  design. Back preserves the card and delivery choices. Continue to Edit
  opens the full editor. Delivery still requires review, phone verification,
  any applicable checkout and explicit confirmation.
- A recipient sees the notification and the card cover. Open your card
  plays the envelope reveal. A gift note describes a separate arrangement.
  Only the external service can confirm a transfer.
- The sample card-box organizer at `/card-boxes` uses four examples. Inbox opens
  the sample birthday card. Label this collection Sample Card Boxes.
- My Card Boxes opens All boxes at `/workspace`. Show the cover, occasion,
  status, name, date and card count. The cover or name opens the overview.
  Inbox, Edit and Share & QR open the chosen box’s tools. Keep Create a
  card box available in both views, including for a host with no boxes.
- Inbox at `/workspace/inbox` shows the host’s cards across all boxes,
  newest first. Each card identifies its box. Combine search by box name,
  sender or note with the milestone filters. The reader opens the existing
  full-screen viewer and links to that box’s Cards & notes. Keep private
  bookmarks at `/workspace/card-boxes` and `/workspace/vault` working here.
- After a direct send, show View Sent Cards for a verified account when Sent Cards is enabled.
  Tell guest senders to keep the private receipt and register on the
  same browser with the sender email for automatic linking.
- From a text, Open Card Box displays only the linked card. Keep the original
  link to reopen it. This view does not copy the card to an account.
  Show sender notes and host confirmation status without totaling gifts.
- The organizer uses a compact list below 640 px, two columns from
  640 px and four from 1,024 px. On sample and single-card pages move the bottom navigation into the
  header at 800 px. Let milestone filters wrap and keep the complete
  front of each saved design visible. Show artwork beside the selected
  message when space permits. Resizing keeps the search and selection.

The interface uses cream backgrounds, red primary actions and pastel panels.
Use the shared [type styles](../../public/site-type.css) for the same task on
each page, including the full-size views.

- Below 1,024 px, use locally hosted Playfair Display for display titles
  and Poppins for controls and body copy. Use deep rose actions on ivory
  with blush and pastel panels. Scale headings within readable limits.
- From 1,024 px, retain Fraunces Display and Plus Jakarta Sans. Let
  content width determine when columns stack and menus collapse.
- On Pricing, use 15 px semibold for each row label, the download details heading
  and the FAQ questions. Answers use regular weight at the same size.
  The FAQ heading uses the same section style as How It Works.
- Check font loading, weight, line
  height and spacing on phones, tablets and desktops with menus and
  disclosures open. Verify keyboard focus and role-specific workflows.
- Keep the Google sign-in button’s provider type, code samples, symbols
  and font previews intact. Site styles must preserve customer and artist
  lettering on cards, books, envelopes and printable signs.

The 26 December DEV revision uses the signed-in Canva invitation editor as
the reference for the shared customer template editor. On desktop, place
tools to the left, selection controls above the design, thumbnails below it
and zoom and page controls along the bottom. Use a 49px header and a floating,
horizontally scrollable tool strip on portrait phones. Switch the strip when
the selection changes. Keep a side rail on short landscape screens to leave
room for the design. The design itself retains its typefaces and proportions.

The editor header uses the same white surface, warm divider, wordmark,
Plus Jakarta Sans controls and red primary action as the public navigation.
Use Fraunces for the template title. At narrow widths, reduce the wordmark
to its symbol or hide it to keep editing actions and save status accessible.
Keep these header styles out of the canvas, thumbnails and recipient views.

Continue and Create card box occupy the top-right action position. Guests
review their name and consent before sending. The fixed card faces, envelope
and single-sheet invitation formats still apply. Elements is the single tab
for adding built-in shapes, lines, illustrations, stickers and stock photos.
Uploads accepts personal photos and flattened image exports when enabled.
An upload is placed on the selected panel immediately. It can be moved or
resized on the canvas. Each design accepts one personal upload.
Closing the editor restores the site theme. Designer approval and publishing
remain separate.

Use at least 8px between adjacent actions and 44px touch targets. Leave 12px
between saved design controls. Stack them below 1024px. Separate Overview
panels by 24px on desktop and tablet, 16px on phones. Reserve space under the
last field and footer links for fixed navigation, including the safe area.
Open card previews in a body-level dialog so tile sizing cannot shrink the
pages. Keep the cover visible from the first frame and switch faces as the
page crosses the spine. The walkthrough waits for an explicit Play action.
Verify reduced motion, compact landscape, keyboard focus and long names.

## December redesign preview

The home page leads with an event card box, a table QR entry and an individual text card. Examples and the original comparison artwork are available under How it works. The received-card link opens the sender’s design directly in a full-viewport browser page. The direct composer shares the studio’s versioned design-file controls and shows the local delivery mode before verification. The host’s Invite & share screen retains working link and QR actions. See the [rollout plan](../../planning/WEBSITE_REDESIGN.md) for follow-on work and acceptance.

## Earlier visual direction

12 December 2026 customer workspace correction: registered managed accounts
display **Your workspace · signed-in email** in DEV, UAT and PROD. The shared
server data adapter does not make an authenticated customer workspace a test
workspace. Existing fictional/temporary review workspaces retain their review
disclosures. This copy-only correction changes no account, session, ownership,
storage or provider setting.

12 December 2026 owner correction: all third-party sign-in choices use the
shared provider-button component with local recognizable marks and readable
labels, including configured managed Google/Apple and the existing review
choices. Provider availability and secure OAuth remain unchanged. Google uses
its official gradient G and locally hosted Google Sans Medium; decorative
icons do not duplicate accessible button names. Phone layouts keep full labels
and 44px minimum touch targets. Google-hosted name/logo verification is a
separate console task in [the branding guide](GOOGLE_SIGNIN_BRANDING.md).

Retain the current branch's founder logo, `public/theme.css` palette and locally
hosted Forum, Montserrat and Hanken Grotesk fonts. La Belle Aurore remains the
documented decorative fallback until a licensed Miss Noteworthy webfont is
supplied. Public pages use generous spacing, white panels, blush backgrounds,
direct occasion-specific creation calls to action. The latest home page replaces stock photography with an opening card and the owner-supplied before/after artwork.

The composer includes a guided relationship/tone/length/memory writing panel
with three editable prepared choices. Live AI is explicitly unconnected;
manual notes always remain available.

Cards include the opening A Little Star baby card, plus six original code-native vector directions: Pressed Peony, Golden
Hour, Written in the Stars, With Love, Wildflower Letter and A Moment to Keep.
Do not add generated background art to the core collection. The founder's logo
stays in the shared header/footer, not on guest cards or book entries. Long text
must wrap and expand without clipping. Every decorative illustration is hidden
from assistive technology; each personal note remains real readable text.

The event book starts with an editorial cover and dedication, followed by paired
spreads with readable notes and photo compositions. A second collage layout
places illustrated cards on paper-like spreads. Include a text-reading mode,
previous/next controls, current spread, readable export and print view. Only
currently consented and unhidden entries appear. The owner confirmed both
directions: an elegant editorial album and a rich scrapbook with layered notes
and photos. Present The Editorial and The Collage as equal choices and remember
the selected style per card box in the browser adapter. Changing event details
must preserve that choice. Detailed artwork polish and actual device review
remain open; automated checks do not certify visual quality.

## Browser-only design review (`npm run dev:ui`)

All records are fictional. No authentication, private server storage, message
delivery, checkout, provider transaction import, live AI or licensed GIF API is
connected. Workspace edits persist in browser local storage; guest drafts use
per-invitation session storage. Storage failures are surfaced. Account reset
restores fictional records. Uploaded images stay on the device, with a 2 MB
limit. No password or provider credential is collected. Public pages do not use
the old sample-site banner or navigation.

The entry screen shows planned Apple, Google, Amazon and email choices with a
clear **Continue without signing in** path, as confirmed by the owner. Creation
buttons retain this account-choice step before event setup. Provider buttons explain their
unconnected state rather than simulate authentication. This is an intentional
review affordance, not an account or access-control implementation.

The review build sets noindex/nofollow/noarchive and no-referrer.
These prevent ordinary indexing/referrer disclosure and are not authorization.
Before public launch, make indexing policy route-specific on the server.

Never put real customer data into this build. Client-side routes, role labels,
UUID links, hidden navigation and local storage cannot protect private data.
Production requires the server-side gates in SECURITY_PAYMENT.md and
MVP_ACCEPTANCE.md. Keep this work off PROD until the owner chooses a release.

## Page map

| Route | Purpose |
| --- | --- |
| `/` | Occasion-led creation, card collection, product story |
| `/start?occasion=Wedding` | Account choices, account-free continuation |
| `/how-it-works`, `/cards`, `/pricing`, `/about` | Product discovery, art collection, flat keepsake price |
| `/contact` | General inquiries and support share `info@digitalcardbox.com`. The local email draft keeps the selected topic in the subject. |
| `/privacy`, `/terms` | Workspace disclosures and use guidance |
| `/accessibility` | Accessibility guidance and a direct email link to `info@digitalcardbox.com` |
| `/workspace` | My Card Boxes with open, draft and closed occasions |
| `/workspace/inbox` | Search cards and notes across the host’s boxes |
| `/workspace/new` | Occasion, title, host names, date/time zone, welcome, cover photo picker and preview |
| `/workspace/events/:id/overview` | Cards/photos/gifts counts and next actions |
| `/workspace/events/:id/edit` | Editable details; date/type lock after contributions |
| `/workspace/events/:id/share` | Publication, guest preview, copy invite, functional downloadable QR |
| `/workspace/events/:id/cards` | Search/filter/read, host-only status, hide/remove, local card export |
| `/workspace/events/:id/gifts` | Sender/payment alias/reference, receipt review and host-only confirmation |
| `/workspace/events/:id/book` | Editorial/collage, consent filtering, text view, export/print |
| `/workspace/events/:id/settings` | Pause/revoke invitation, per-service double entry and confirmation |
| `/workspace/account?section=sent` | Sent Cards with recipient, local date and time, preview and sender receipt recovery |
| `/workspace/account` | Device profile/preferences, motion setting, reset and admin review entry |
| `/g/:opaqueToken` | Invitation-only guest landing; no public event directory |
| `/g/:opaqueToken/card` | Template, note, optional photo, book visibility notice |
| `/g/:opaqueToken/review` | Full card and text review, local send action |
| `/g/:opaqueToken/gift` | Independent optional gift, exact recipient, matching reference |
| `/g/:opaqueToken/handoff` | Recipient/service instructions, exact HTTPS route, copy helpers, safe preview or explicit service navigation, return without receipt claims |
| `/g/:opaqueToken/thanks` | Card/gift outcome with honest unconfirmed status |
| `/admin/overview` | Aggregate fictional workspace metrics, no private card text |
| `/admin/features` | Device-only switches for creation, gifts, legacy card media, prompts and books |
| `/admin/events`, `/admin/activity` | Minimal event metadata and change history |

Unknown or draft invitation tokens reveal no event. Scheduled, paused, expired
and gift-only states have distinct routes/actions. Public navigation has no
event guest link; the host's share panel supplies preview and QR. Rotating the
token invalidates old local links. In browser-only mode, custom event links work only in the same browser. In connected local mode, published invitations work across browsers/devices through the API. Legacy `/prototype/index.html` and
`/host` lead to the host workspace; `/guest` no longer opens a public event.

## Gift matching and media boundaries

Collect the guest's known name, optional payment-app name, intended amount and
an opaque per-contribution matching reference that may be copied into a memo.
These are clues, not a provider transaction ID. The host must check their own
account before marking **host confirmed**, and can undo the mark. Changing
services or destination versions resets recipient acknowledgment. Disabled and
unconfirmed destinations do not appear to guests. As authorized on 20 October,
verified host-configured recipients can open Cash App/Venmo profiles; Zelle uses
bank-app guidance and its bank finder. Fictional recipients stay in preview.
No payment is executed or automatically confirmed. See GIFT_ROUTING.md.

Do not assume peer-to-peer transaction data is available. Cash App's documented
Pay integrations describe approved merchant/platform arrangements, not generic
read access to arbitrary personal accounts. [Partner requirements](https://developers.cash.app/docs/partner/partner-onboarding/integrating-with-cash-app-pay/partner-with-cash-app-pay)
and [Pay with Venmo](https://developer.paypal.com/v5/venmo/overview) are inputs to
the provider discovery story, not evidence that this external-gift app is
approved. Evaluate per-provider account eligibility, consent, permitted data,
cost and supported identifiers before choosing an integration. Keep manual
receipt checks as the fallback and ambiguity unresolved.

The searchable local GIF collection consists of six original vector animations
with static SVG posters. No third-party search request is made. Motion is
opt-in, pausable and suppressed in reduced-motion mode. A future catalog needs
approved API access, filtering, attribution, error states and retention/export
rights. [GIPHY's documentation](https://developers.giphy.com/docs/api/) requires
attribution and describes Search/Trending; it does not by itself grant book
export rights. Provider selection remains open.

## Accessibility and verification

Target [WCAG 2.2 AA](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/).
Use real links, semantic landmarks/headings, labeled inputs, fieldsets, keyboard
skip/navigation, main-content focus after routing, visible focus, live status
messages, non-color status text, reduced motion and responsive text reflow.
Avoid drag-only controls, animated search tiles and fixed-height note clipping.
Standard pages include the copyright, footer navigation and an accessibility
contact path. Keep the full-screen editor, sample and private card views
focused on their own controls. Omit site navigation from printed output.

`npm run test:ui` runs browser journeys and axe checks. It covers direct links,
refresh, local drafts, consent/hidden book filtering, gift acknowledgment,
honest receipt states, switches, closed/revoked links, keyboard navigation and
320/375/768/1280 px layouts. Automated success does not establish ADA compliance
or replace assistive-technology, real-phone and owner review. Backend acceptance
criteria remain open even when their UI is reviewable.

## Compact handheld layout — local proposal

**Requested:** 16 October 2026. **Branch:** `feature/compact-mobile-layout`.
**Review state:** commit/push to the isolated DEV preview authorized on 20 October; TEST/PROD promotion remains separate.

`src/compact-mobile.css` applies below 900 CSS pixels and preserves the existing
larger-screen presentation. Reduce header/logo size, heading scale, decorative
spacing and image height. Use multiple columns for occasions, card-box lists,
card collections and book spreads so a phone shows more useful content at once.
Keep the palette, fonts, logo, complete page content and existing functionality.

The guest composer puts card choices beside a compact live preview, followed by
full-width writing and attachment controls. Its labeled preview region is
keyboard-focusable and scrolls for long notes; the review screen still shows the
complete note. Inputs remain 16 px, controls keep usable hit areas, and ordinary
browser zoom is preserved. No viewport shrinking or whole-page transform is used.

The proposed home page at 375 px is roughly 59% shorter than the previous mobile
layout, with all four occasion choices visible in a 375 × 844 px viewport. Before
the logo treatment below, five 1440 px desktop page screenshots were pixel-identical
to the baseline. These measurements support local review; they do not replace
approval on an actual phone.

The shared header and footer logo now uses a non-destructive display treatment:
normalize its embedded cream background to white, then multiply the image into
the page surface. This removes the visible rectangular panel on blush and white
backgrounds while retaining the supplied artwork, lettering, tagline, accessible
name and home link. The source PNG is unchanged. This presentation adjustment
also applies on larger screens and remains part of the local proposal.

The logo adjustment passes the production build and the existing responsive
accessibility test. Visual checks cover public, host and guest headers at 320,
375, 768 and 1440 px; the logo remains linked to home and keeps its accessible
name. The source bitmap SHA-256 is unchanged.


## October 18 public pages and connected local review

Target one screen on common phones with greatly reduced scrolling, rather than
making desktop density the limit. Home combines the shared blended logo, one
opening baby card, four creation choices and the supplied before/after artwork.
Remove the previous roses, table and other stock photos from that page. Desktop
uses a two-column editorial arrangement; mobile stacks the compact card and
product explanation. Every public tab keeps its own route. Browser zoom and
expanded forms/details may scroll; content is never hidden by locking the body.

About reproduces the owner’s entire supplied paragraph word for word, including
“The Digital Card box” capitalization. Instagram points to
`https://www.instagram.com/thedigitalcardbox/` in the shared footer and contact
page, with an accessible label and noreferrer protection. Card text is live HTML;
the photographed reference’s English note, Spanish verse and Norma signature
are retained in the A Little Star preview. A sleeping baby on the right has a
warm starlight glow. The card opens once with gentle motion; its initial GIF
play stops within five seconds. Open/close and play/pause remain explicit,
keyboard-accessible controls. Reduced motion leaves a still card/poster.

The guest composer includes the same card design and a searchable seven-item
same-origin GIF catalog. Still posters appear in search; selecting, replacing,
removing and playing a GIF are separate actions. The space GIF is a byte-for-byte
copy of the supplied `tmp.gif`; no external API or arbitrary media URL is loaded.
Server validation accepts only catalog IDs. Private photo upload is not yet
connected and is labeled unavailable in server mode.

`npm run dev` now runs a persistent API plus Vite. Host sign-in/skip-account-setup
uses a published fictional test identity, while Apple/Google/Amazon choices remain
unconnected. An opaque invitation grants only guest actions. Host ownership,
operator role, event windows/revisions, consent, moderation, link rotation and
feature controls are enforced on the server. Book layout choices persist there.
A guest sees acceptance only after the API confirms it; failed sends retain the
draft. Gift matching and reviewed handoffs are persisted separately from cards;
operator controls can pause them. Payment execution remains absent.
See LOCAL_API.md, ADR 0008 and planning/UI_REVIEW.md for test access and boundaries.


Verification on 18 October: all ten public routes fit both 375 × 667 and
375 × 812 phone viewports at default text size, including Contact and account
choices. Short-screen layouts remove repeated decorative headings, place account
providers together and expose optional pricing detail through a disclosure. The
complete About wording stays visible. Ordinary scrolling remains for expanded
details, browser text zoom and smaller viewports. Header/card typography, input
sizes and motion controls are preserved without page-scale transforms.


The 21 October DEV extension adds 26 collection designs, 24 searchable curated GIFs, four opening carousel cards, an uncropped comparison image with full-size view, private feedback and bounded AI card artwork. About keeps the requested paragraph with its final period and omits the removed tagline. See [CARD_MEDIA.md](CARD_MEDIA.md) and [ADR 0009](../adr/0009-hosted-dev-media.md).

22 October: the picker now searches 144 same-origin GIFs/animations with
24-result pages and feeling/occasion shortcuts. New Noto assets retain credits
in card/book views and exports. CardVault and book archives embed selected
animation/poster bytes; see CARD_MEDIA.md for license and retention details.


22 October presentation refinement: the home-page before/after comparison and
its full-size dialog present only the original rounded artwork, excluding the
baked-in charcoal screenshot surround. A proportional CSS viewport retains the
complete comparison content and exact source pixels, with no added image frame
or shadow. Mobile keeps its existing compact height budget; full-size viewing,
alternative text and keyboard focus/close behavior remain available.


## 30 October 2026 design studio

30 October 2026: Home now uses the owner’s Smart Event Planning / Seamless Gifting copy and one Every occasion dropdown with all 17 requested choices. The mobile comparison shows larger Before/After panels and a full-resolution pan view. Home cards open more slowly; the baby card right page contains the larger GIF only; carousel captions are screen-reader-only. Public /cards and /invitations use the reusable text-layer design studio, generic templates, bounded AI options and browser drafts. Invitation drafts carry through event setup and save to owned events before live sharing. Readable editors/full process copy/enlarged comparison may scroll on phones. See INVITATION_STUDIO.md and ADR 0010; #93–#96 are open / In Progress.


## 5 November 2026 stationery update

5 November: expanded original stationery, direct on-design plain-text typing (double-tap/Enter or explicit control), per-layer type/bold/italic/underline, resize/duplicate and complete local history. Finite page/art/text effects are previewable and honor still/reduced-motion/print. Public save-the-dates precede setup; host designs/shares them from an owned published card box, with a scheduled read-only guest route. PayPal.Me is the fourth host-configurable external service. Approved background imports carry source/license evidence and remain distinct from editable text. Actual Canva exports await an authorized connection; no proprietary editor or licensing permission is implied. See STATIONERY_EDITOR.md.


11 November DEV extension: hosted account entry now uses real managed email registration/login, confirmation/recovery and Google/Apple PKCE flows once the owner enables the providers. Account-free continuation remains. Invitation galleries use full portrait previews and page scrolling; motion speeds persist. Premium edition choice precedes private draft checkout and an explicit Send. See ADR 0013 and ACCOUNT_AND_AI_SETUP.md.


## 15 November 2026 Studio collection review

The primary gallery now presents 24 original, versioned Studio designs with
composed editable type, detailed illustrations and mobile-readable full previews.
Earlier collection keeps the prior 106 card / 195 invitation choices and their
accepted documents intact. Painted backgrounds use compatible ink palettes;
vector art follows the selected palette. New free and Signature previews use the
refreshed art. Actual Studio SVG/WebP bytes are retained in portable downloads.
See [TEMPLATE_COLLECTION_REVIEW.md](TEMPLATE_COLLECTION_REVIEW.md) and
[ADR 0014](../adr/0014-versioned-studio-collection.md). Local owner review;
#24, #73 and #94 stay open / In Progress.


15 November owner screenshot follow-up: 21 additional original Celebration
designs join the Studio collection (45 current designs). New arrivals filters
them; earlier designs remain available. Photo, newspaper and split-panel text
regions, editable monograms/milestones and GIF placement use the existing native
document. See TEMPLATE_COLLECTION_REVIEW.md for the new review sheet and provenance.


## 14 December 2026 profile and billing correction

The owner replaces the fixed host action toolbar with a compact avatar/name
menu in the header. Account & settings contains profile/preferences, secure
payment management and paginated purchase history. Responsive panels retain
the original logo and current colors/type. Card numbers are entered at Stripe;
only masked summaries appear here after explicit verification. Unconfigured
billing shows an honest unavailable state. Gift activity remains separate.
See [ADR 0026](../adr/0026-account-billing-and-profile-menu.md).
