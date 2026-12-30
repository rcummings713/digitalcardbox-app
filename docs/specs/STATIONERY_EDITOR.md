# Stationery editor, save-the-dates and PayPal

5 November 2026 · isolated DEV review · #97, #98, #99 plus #24, #73, #77, #94 and #95. Issues stay open / In Progress for owner review.

## Collection and direct editing

The shipped collection has **106 original card designs** and **95 invitation / save-the-date designs**: the earlier collection plus 20 new stationery families in Classic, Editorial, Arch and Postcard compositions. Designs cover weddings, babies, birthdays, quinceañeras/Sweet 16s, graduation, remembrance, faith celebrations, housewarming and other occasions. Search and occasion filters keep the larger collection manageable; the gallery scrolls within its own area. These are original project designs, not copies of Canva templates.

Select a text layer, then double-tap/double-click it, press Enter/F2, or choose **Type directly on design**. A real plain-text input appears in the design, preserving font, alignment and position. Tap outside or use Control/Command+Enter to finish; Escape cancels. User content is rendered as text, never HTML. The side tools remain available for precise editing.

Creators can change design/default and individual-layer typography, bold/italic/underline, colors, size/alignment, drag or nudge text, resize with the corner handle or keyboard, duplicate/add/remove/reorder layers, and undo/redo 30 changes. Template swaps and imported files participate in history. Reset restores layout/typography while keeping words and artwork. The main message cannot be removed. Six bounded text layers and 8,000 total characters remain the document limits.

**Export editable design** / **Import editable design (.dcb.json)** move this application's validated versioned design between browsers. They preserve text, layout and effects, not a fully independent copy of private AI artwork. Existing private artwork still needs its original authorized access. The file is private customer content. PNG/JPEG images do not contain editable text layers; the application does not claim to recreate Canva's proprietary editor or convert image pixels back into text.

## Finite animation

Page, artwork and individual layers support Still, Soft fade, Gentle rise, Slow zoom, One after another and Paper float. **Play page animation** previews the selected effect in the editor. Quick runs for 1.6 seconds per layer, Standard for 2.6 seconds and Slow for 4.4 seconds. Previews can also use the saved Very slow preset at 7.2 seconds. Standard is the fallback when a design has no saved speed. Illustrated scenes use Slow by default where motion is enabled. Wisteria Walk and other hinged scenes ease in and out, with the panels taking about 3 seconds to open on Slow.

Staggered layers finish after their individual delays. Effect samples play once when the Animate tool opens. Choose an effect to preview it on the canvas. Replay is explicit. Stop reveals the complete still design where playback controls are shown. Reduced-motion preferences and print use still content. Template-search thumbnails remain static. Motion choices are stored with the design and rendered in invitations, save-the-dates, delivered cards and book/card previews. GIFs retain their existing poster, pause and license behavior.

## Save-the-dates

`/save-the-dates` is public and uses its own browser draft. Its invitation-kind document carries `variant: "save-the-date"`. A host can carry it through account-choice/skip and event setup, or edit **Save the date** inside an existing owned event. Setup replaces placeholder title/date/venue with the real event details. The separate `events.save_the_date_json` field preserves the formal invitation independently.

**Invite & share** provides a save-the-date link and a real QR only after the design is saved and the card box is published. The URL is the existing opaque private guest URL plus `/save-the-date`; rotation revokes both. A scheduled event can show its save-the-date before the contribution window opens, without enabling early cards or gifts. Paused, closed, draft, unknown and revoked views keep their existing restrictions. Sharing opens the device's native share sheet or copies a link; no automatic email/SMS delivery is claimed.

## Approved Canva / artwork imports

Canva's [content license](https://www.canva.com/policies/content-license-agreement/) distinguishes eligible Free Content from Pro and other restricted content. Section 6 provides additional template-use permissions for some Free Content; the complete design and every constituent asset still need the appropriate rights. Modifying colors or layout does not replace that requirement. This importer records an owner's review; it cannot automatically certify an asset's legal status.

The Canva authoring plugin is an optional development connection, separate from website customer accounts. It must be installed and connected before authorized Canva designs can be inspected/exported through it. No Canva templates are included without an actual authorized export and recorded grant. On 6 November 2026 the owner authorized adding the 100 project-specific invitations created in the connected Canva account: 44 Canva AI-assisted compositions and 56 original HTML/vector-PDF compositions previously imported into Canva. These are not redistributed public stock-library templates. The one-time collection is retained locally with separate editable text; no permanent Canva integration or new generation was added. See [the review and provenance](../licensing/canva-invitations-2026-11-06.md).

Canva's [export API](https://www.canva.dev/docs/apps/rest-apis/reference/exports/) supports finished-file exports; its [export job documentation](https://www.canva.dev/docs/apps/rest-apis/reference/exports/create-design-export-job/) describes OAuth and temporary download URLs. The site uses retained approved bytes, not expiring Canva CDN URLs. PNG/JPEG imports are background artwork; editable text must be separate. An optional `textLayouts` recipe includes the editor's standard text-layer IDs and up to two additional bounded layers. Original static ink/paper/accent colors are validated hex values; `kinds` can restrict the catalog to invitations. Switching templates retains personalized words and replaces untouched original labels.

The owner/developer can import up to 100 reviewed backgrounds per manifest:

```sh
npm run import:templates -- /path/to/manifest.json --dry-run
npm run import:templates -- /path/to/manifest.json
npm run build
```

Run under Node 22.18+ from this repository. This is an owner-reviewed repository tool, not an anonymous upload endpoint. The manifest and source images stay in the same directory; source traversal/symlink escapes, remote fetches, SVG/HTML/ZIP inputs, duplicate IDs, unsupported grants and missing rights fail before catalog changes. PNG/JPG files are limited to 2 MB and 64–4096 pixels per side. Export background artwork without baked-in text and review the result visually.

Example manifest (replace placeholders with actual source and license evidence):

```json
[{
  "id": "licensed-garden-invitation",
  "name": "Garden invitation",
  "description": "Approved background with separate editable text",
  "category": "Wedding",
  "palette": "sage",
  "sourceFile": "background.png",
  "sourceUrl": "https://www.canva.com/design/YOUR_DESIGN_ID/view",
  "creator": "ACTUAL CREATOR",
  "grant": "canva-free",
  "licenseUrl": "https://www.canva.com/policies/content-license-agreement/",
  "licenseEvidence": "ACTUAL export/date and review of every asset's permitted uses",
  "territory": "Worldwide",
  "backgroundOnly": true,
  "rights": {
    "commercial": true,
    "derivatives": true,
    "templateRedistribution": true,
    "permanentStorage": true,
    "portableExport": true
  }
}]
```

Supported grants are `canva-free`, `original`, `written-permission`, `CC0`, and `CC-BY-4.0`, with explicit worldwide commercial, derivative, template redistribution, retention and export rights. Pro Content needs a separately suitable grant; changing its label is not permission. Catalog metadata, source/grant/territory/evidence and immutable SHA-256 hashes are recorded in `docs/licensing/template-imports.json`. Visible credits follow imported artwork; CardVault/book JSON exports embed selected imported-background bytes and license/source credits under the existing bounded archive budget. Imported artwork does not silently depend on Canva remaining online. Ordinary hosting and the owner's actual licenses still apply.

## PayPal external handoff

Hosts can add **PayPal** in event settings. Enter the PayPal.Me handle (ASCII letters/numbers, at most 20 characters) twice, check the actual account in PayPal and confirm. Known fictional `CardBoxPreview` stays in internal preview mode. The guest reviews the full recipient/handle, acknowledges checking inside PayPal and receives only `https://paypal.me/HANDLE`. No amount, memo, invitation token or private card text is put in the outbound URL.

This follows the existing per-service revision, ownership, session/CSRF, event window, revocation, feature-switch and stale-destination checks. Opening/returning remains **unconfirmed**; the host's later receipt mark is an assertion, not a provider settlement. No PayPal payment SDK, API secret, transfer endpoint or bank credentials are introduced. A normal host-configured PayPal.Me account is required; provider availability and fees are handled by PayPal. See [PayPal.Me help](https://www.paypal.com/us/cshelp/article/paypalme-frequently-asked-questions-help432).

## Persistence and operational boundaries

DEV/local migration 005 adds the optional save-the-date column and rebuilds only the destination table to admit PayPal, preserving rows and versions. Existing encrypted routing values are kept byte for byte. The review adapter now application-encrypts legacy plaintext destination and gift-intent identifiers atomically with the existing AES-GCM key; subsequent writes are encrypted and internal comparisons use decrypted values. The marker cannot collide with valid request text. Keys, original accepted notes, event/link IDs and matching references are preserved. Reopening does not re-encrypt already sealed values.

The pre-migration local database/key backup remains private and ignored. This is an isolated DEV extension, not a production PostgreSQL/managed-identity/backup rollout. Earlier builds do not understand sealed identifiers: roll forward with compatible fixes instead of deploying an old adapter or restoring an old snapshot over accepted content. Backup/deletion/KMS/production acceptance remain their existing work. No Worker name, named preview, Durable Object identity or payment execution scope changes.

## 6 November 2026 one-time invitation collection

The public invitation and save-the-date galleries now contain 195 choices, including all 100 Canva-account designs across Wedding (18), Everyday (18), Celebration (12), Baby (12), Birthday (14), Graduation (10), Remembrance (8) and Thanks (8). Guest greeting cards retain their 106 dedicated choices. New invitations appear first, support search/recommendations, and use lazy-loaded same-origin artwork. Selected-design credits and portable archives retain source notices. Native text is adapted to the site’s fonts and checked for clipping/overlap; the imported decorative artwork is a single background, not individually editable Canva objects. No new API key or runtime Canva account is required. See the licensing review for actual raster dimensions and print limitations.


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

## Event drafts and delivery

Under **Design template**, save or duplicate named drafts for an invitation or
save-the-date. Under **Invite & share**, choose the stationery type and select
one saved design. Existing event stationery can be brought into the saved
design list from the same selector. Select the updated revision when you edit
a saved design you want to send. The guest's sent link preserves the design
captured on that send.

Add guests individually or upload a CSV with `name,email,phone`. Give phone
numbers their international country code. Review the recipient list, choose
email or text for each contact, and confirm that guests agreed to receive the
message. Status shows test outbox, queued, accepted, delivered when confirmed,
failed, cancelled or unknown. Each batch accepts up to 100 guests.

DEV defaults to preview outboxes. Real email requires a verified Resend sender,
`RESEND_API_KEY`, `DCB_INVITATION_EMAIL_FROM` and
`DCB_INVITATION_EMAIL_MODE=resend`. Real SMS uses the approved Twilio Messaging
Service, the existing inbound opt-out callback and `DCB_INVITATION_SMS_ENABLED=true`.
Register the same public origin that the service signs and keep SMS enablement
scoped to approved invitation traffic. Sent designs open in the browser using
the private event link. See [ADR 0027](../adr/0027-event-stationery-delivery-and-saved-cards.md).

## Tenth website review

Cards use the same canvas on the cover, inside panels and back. Guests and Personal Card senders write their note directly on the inside-right panel or edit the selected text layer in the Text panel. The Layers inspector can reorder text, photos and decor together, and exposes visibility and lock controls. The Envelope tab previews the chosen liner, colors, seal, stamp and postmark. Card galleries can filter by tone. The first set of additional greetings reuses project artwork with new copy.

Round 11 gives the public studio, Personal Cards and invitation guests a gallery history entry and a visible return button. Studio and Personal Card designs use the existing account-scoped browser draft store. Guest drafts stay scoped to their invitation. A different template requires confirmation while a draft exists. Blank cards start with white paper and editing prompts that stay out of the recipient view. The Animate panel previews page effects and effects on individual text, photo and decor layers.

## Twelfth website review

Edited compositions appear under Drafts with their last successful save time.
Anonymous compositions can reopen in a new tab on the same browser. Signed-in
compositions use the account service in the DEV preview. The in-app template
prompt keeps the previous draft and lets the author start a separate card.
See [ADR 0030](../adr/0030-private-composition-drafts.md) for storage and artwork.

Inline typing places the caret at the tap point or selects a template's initial
cover greeting. Text boxes grow downward within the available panel space.
Phone tools open in a bottom sheet and the stage scales above it. Selected tools
and choices share a visible pressed state. The card editor and recipient use
one envelope face. Paper Parade and the 13 illustrated greetings have new
template versions. Earlier covers stay available under their original IDs.

## Thirteenth website review

The sealed recipient preview gives its toolbar and envelope separate grid
rows. Close and Signed as remain available before opening. Tablet tools sit
alongside the card. Page labels shorten to fit their actual column, and the
compact toolbar sits clear of the tabs. Animation replay stays visible while
scrolling the picker. The envelope stamp sits below the liner and pale
envelopes use a warm contrasting backdrop.

The gallery shows a scrollable row of cover thumbnails, opening words or a
custom name, and a friendly date. Rename, Delete, and Undo affect the draft
only. When another tab saved first, the editor offers the newer version or a
separate saved draft for the current edits. See [ADR 0030](../adr/0030-private-composition-drafts.md).

Thirteen illustrated greetings have new template versions and three cover
layouts. Interior accents use vector paths selected for the cover style.
Paper Parade shows its flourishes only where they clear the editable title.

## Fourteenth website review

A template address restores the named template on reload or browser history
navigation before the first edit. New Funny, Witty and Cheeky cards open with
art on the inside left and a centered punchline above the empty message on the
inside right. Existing saved text is preserved.

The card editor hides the site header on short landscape viewports and places
page tabs beside the card. The compact portrait layout reserves room for the
tools on entry. Drafts open from larger still cover previews. Rename and Delete
sit in a More options menu, and See all expands the single draft row.

## Round 15 envelope and preview changes

The Envelope tab offers a To field. The guest editor starts with the event host name and retains a custom addressee in the saved draft and delivered card. Personal Cards uses one name for both the envelope and delivery Details. Details, Review, and receipts use a still cover. The Review’s Preview card action opens the sealed envelope and lets the sender turn through every page before verification. See [ADR 0031](../adr/0031-envelope-addressee.md).

Opening a card face starts without a selected layer. Clicking outside the editing controls, pressing Escape, changing faces, and closing a tool clear the active layer. The inline typing hint leaves the tabs in place and appears once per phone session.

## Round 16 template links and typing

The first edit attaches the composition ID to the current history entry. Reload
after a successful save restores the latest design from that entry. Opening or
reloading a pristine template leaves the draft list empty. New transfers to
Personal Cards carry the draft ID in browser history. See [ADR 0030](../adr/0030-private-composition-drafts.md).

The typing hint appears in available space on the card, leaves the page tabs in
place, and disappears after the first input or four seconds. Compact toolbars
show “Saved” with the exact time available as a tooltip and live announcement.
A blank card uses plain paper behind its title until artwork is added.

## Round 17 card launch collection

The launch deck records 101 versioned concepts, with 35 lettering cards available
for selection. The remaining concepts carry their supplied art briefs until
approved artwork is available. Studio and imported template IDs remain readable
for earlier saved cards and drafts. The gallery lists designs with individual
copy and removes invitation artwork that has never received card-specific copy.
The existing note and folded-panel schemas carry the editable text.

Write one idea per card. The cover should give the reader a hook in 15 words
or fewer. The payoff should change how the hook reads, in 25 words or fewer.
Give the art a role in the idea. Use a recognizable detail and name the
recipient when that changes the words. Leave room below the payoff for a
personal message and a signature. Sympathy and get-well copy should respect
the loss or illness. Use American spelling and public-domain Scripture with a
reference when appropriate. Use original copy and rights-cleared art.

The gallery remembers its filters, result count and opening tile across Back
and All templates. Explicit holiday filters show seasonal designs year-round.
The default results include a seasonal design within 45 days of its holiday.
The Coming up spot gives priority to Christmas, New Year, Valentine’s Day,
and Easter when they are within that window. The maintained observance dates
use the U.S. calendar presented by Berkeley’s Civic Arts Commission for 2027.

Favorites store up to 200 immutable template IDs in the current browser.
The gallery and editor share those preferences and receive changes from other
tabs on the same origin. Favorites and saved compositions have separate controls.

Card previews and the Event Book use persistent two-sided leaves. Blueprint
art for dimensional concepts can use two to five transparent SVG or PNG layers
named under `public/templates/cards/<template-id>/`. The renderer can lift
those layers once a card’s inside is open. The lettering cards use existing
vector accents, still finishes in the editor and bounded opening effects in the
viewer. Reduced motion removes the moving effects.

### Account favorites proposal

Add an account-scoped `template_favorites` table keyed by account and immutable template ID.
Use authenticated `GET /api/template-favorites` and CSRF-checked `PUT /api/template-favorites`. Merge existing browser
favorites once at sign-in, preserve a 200-design cap, and use an account revision
to serialize edits and deletions across devices. Store only IDs and timestamps.
Include account deletion, export and cross-account authorization tests. Record
the retention and merge decisions in ADR 0032 after approval.

## Round 18 card templates and gallery

New cards use the catalog occasion and its envelope, with plain envelopes for
sympathy and get-well cards and seasonal treatments for holiday cards. The
inside left starts without printed words. The editor can add an empty text
layer there. Photo templates also offer a second-page photo action. The phone
viewer goes straight from the cover to the inside right when the left page
contains neither visible words nor a photo. Older stored layouts keep their
printed blocks and envelopes. Version 1 and style-only submissions retain
their original default rendering.

Occasion, For and Tone accept multiple choices. Matching uses OR within each
group and AND across groups. The gallery stores comma-separated filter lists
and the Favorites toggle in the URL. Older single-choice links still work.
Each favorite control sits in a caption below the corresponding cover.

Lettering templates use editable cover blocks and brief-specific accents.
Foil stops aim for 4.5:1 contrast across paper colors and use solid ink when
the gradient cannot meet that threshold. Reduced motion uses a solid finish
and forced colors follow the browser's text color.

## 26 December 2026 · Stable DEV template controls

Start a card, invitation or save-the-date from its gallery. In the editor, use
Templates to switch designs in place. Use Undo to return to the previous
layout and wording. File contains reset, grid view and fit to page. On a phone
it also contains the template name and favorite action. Desktop provides a
left tool rail, thumbnail strip and bottom zoom control. Phones move tools to a
swipeable bottom strip and open details in a sheet. At 844×390, check that the side rail, page thumbnails and zoom footer return
and that an active selection has its toolbar above the design.

On a touchscreen, tap once to select text. Choose Edit or tap the same layer
again to type. Check that the keyboard toolbar lets you format the text
without leaving the field. Format groups emphasis, alignment and lists.
Advanced controls letter and line spacing. Position groups layer order,
page alignment and rotation. Nudge moves the selection one screen pixel.
Use More to copy a text style or lock an object. Adjust changes brightness,
contrast and saturation. Filters previews the selected photo with each
available treatment. Rotate the device during an edit and check that the
same layer stays selected.

Select a native text layer to type, change lettering and spacing or apply
effects. Drag a corner to resize the box, a side to adjust its width, or the
rotation handle to turn it. Arrow keys operate the move, resize and rotation
controls. For a photo, Replace changes the library image while keeping the
frame and placement. Crop changes the focus inside the frame. Picture uploads and
background image imports use the same private image path. An imported
image has no independently selectable text or objects.

Verify the same changes in the recipient preview and after reopening the
draft. Check phone portrait and landscape, tablet and desktop layouts. A
card has four faces and its envelope. Invitations and save-the-dates each
have one sheet. There is no Canva account connection in this workflow.

## 28 December 2026 · Short phone screens

Open tools in a scrollable panel with the current page visible above it.
On short portrait screens, keep the thumbnails in a vertical strip beside
the page. Elements opens with shapes ready to insert. Starter layouts remain
below the searchable categories.

Tap **Expand** or swipe up on the panel header to browse more choices. Tap
**Show card** or swipe down on the header to return to the split view.
Selecting a shape or photo also brings the page back. Keep the search,
page and edits when changing panel size. While typing in a tool, put the
panel in the available space above the keyboard. Close the panel to return
to the full canvas. Check 385 × 571 and 320 × 520 as well as taller phones,
including rotation while editing the back of a card.

## Viewing and recipient preview

Choose **Viewing** in the mode menu, or from **File** on a compact toolbar.
Viewing keeps the current page or envelope on a read-only canvas. Page
navigation, grid view and zoom remain available wherever the toolbar offers
them. Choose **Editing** to resume with the same undo history. **Preview**
opens the recipient experience and returns to the selected mode on close.

## Personal and group invitations, 30 December 2026

A personal invitation or save-the-date to one distinct email address can go out without a postal line. It still needs a working sender, a signed delivery webhook, a private alert inbox and an HTTPS origin. Include TheDigitalCardBox, the host and the unsubscribe link. Never print the alert inbox in the footer.

For live group email, require a configured business address before accepting the send. Apply the same distinction to saved batches, counting all email destinations including those already delivered. Keep any waiting group messages queued while the address is missing. Leave SMS, personal cards, test outboxes, consent, suppressions and limits unchanged.
