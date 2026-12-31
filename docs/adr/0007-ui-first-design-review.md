# ADR 0007 UI-first customer experience and local review state

**Status:** Accepted for design review. **Date:** 13 October 2026.

The owner requested the complete intended application UI before backend work,
using the current branch style, fictional data and no required sign-in. Remove
the public sample-site presentation, preserve TheDigitalCardBox branding and
keep this work in the current feature branch and non-production environments.

Use React page modules with a small browser adapter for navigation and fictional
state. Keep event, card, gift and feature-flag shapes explicit so backend public
contracts can replace this adapter without representing local state as server
authority. The host workspace and in-app administrator console share the
existing component/theme system; an external admin product is unnecessary for
review and would add authentication/setup before the requested work is possible.
Revisit the production administration tool when role/audit/backend needs exist.

Guest events have opaque invitation routes and no public navigation or search.
The host can preview and rotate local invitation links. No-login host/admin
access is a deliberate development affordance using fictional records, not an
authorization mechanism. Do not expose real events on this implementation.
Server ownership, role checks, link hashing/revocation, files, exports and all
mutations remain required under ADR 0005 and SECURITY_PAYMENT.md.

Use original vector card artwork and locally generated animated stickers. Do not
connect provider sign-in, transaction feeds, AI, third-party GIF catalogs or
checkout just to make a design review clickable. Display honest local-action
results. Track integration discovery and server enforcement as separate stories.

Use known guest name, payment alias, optional intended amount and an opaque
reference to support manual gift matching. No transfer is inferred or verified.
Provider transaction access is a feasibility question, not a UI assumption.

Keep the existing October estimate at 180 hours; the added UI design review is
unscheduled separately and does not promise an October release or waive any
production gate. All worked stories stay open/In Progress for the owner's review.
See UI_DESIGN.md and planning/UI_REVIEW.md for scope, decisions and issue links.

## DEV visual review, 24 December 2026

The owner supplied a new visual reference for the shared React interface.
Keep the site fonts and controls separate from the typography in customer
artwork. Use the existing navigation and live controls with the [updated
presentation](../specs/UI_DESIGN.md). The sample’s scripts, example payment
states and service claims do not define product behavior.

For the DEV visual review, the production editor is the reference for both
appearance and controls. Exclude active editors from inherited site styles.
Verify the transition from gallery to editor and back on desktop and mobile.

Use the same spacing rules for public, host, guest and account pages. Keep
thumbnail sizing local to each grid. Full-screen previews use the available
space in the dialog and keep the timing of the envelope reveal independent
of the page turn. These presentation changes preserve the existing permissions
and delivery and checkout settings for each environment.

### Owner design review, 24 December 2026

Use the four current Jeta layouts on DEV. Keep the starter and milestone
library separate from the full production editor so the existing toolbar,
four card panels and envelope controls remain available. Render the real
template catalog and use the current upload settings, guest links and
delivery review. The recipient can open the envelope and reply. Gift notes
keep the existing external payment wording.

### Mobile organizer and homepage links, 25 December 2026

Use the updated homepage links on DEV. Start event setup in the QR
preview and use Send a Digital Card to open Card Studio. Show the mobile
organizer as a sample, as a view of the host’s existing event cards or as a
view of the single card opened from a private text link. Keep the original access
checks, storage, gift status and event management controls in each flow.

### Compact homepage and Studio recipient preview, 25 December 2026

Use the column arrangement in the owner’s target recording on phones.
Size the artwork, type and spacing for the available width and leave zoom
under the visitor’s control. Keep the sign-in menu, event lookup and
footer links accessible. The homepage artwork does not set editor sizes.

Jeta’s latest Studio link shows the recipient screen from the sender’s
perspective. Reuse the recipient card and envelope with the current design
in a local preview. Show that nothing was sent. Keep the full editor,
verification, checkout and final send action in the existing flow.

### Screenshot layout on stable DEV, 26 December 2026

The owner's latest screenshot supersedes the previous homepage layout.
Keep the navigation, introduction, examples and three steps together at
every width. Scale the live controls and type proportionally even on a
phone. Preserve browser zoom and keyboard access. End the page after the
steps. The guest entry, sample, footer links and existing account flows
remain available on their own routes. The five alternate layouts were retired
after the owner selected the current DEV design.

### Collection navigation on DEV, 26 December 2026

The owner grouped Send a card, Card Templates, Designs and Card designs
under **Send a Digital Card**. Link directly to Card Studio (`/cards`)
from each site menu and the homepage header. The studio already offers
photo cards, blank cards and templates, and the editor continues to the
send flow. Keep Invitations and Save-the-dates as separate links and use
the same collection labels in prerendered navigation. The Designs page
stays retired and its bookmarks redirect to Card Studio.


### Event QR Code Generator on stable DEV, 26 December 2026

The owner chose a single two-column layout at every viewport size. Fit
the 1280 × 1024 design with the same scaling method as the homepage.
Small phone targets are a consequence of this choice. Preserve browser
zoom and keyboard access and offer full-size controls in the print guide.
Keep print dimensions independent of the fitted screen.

Use the site's current name and navigation. The illustration in the
reference is decorative. Generate a downloadable, scannable QR with a
four-module quiet zone for the sample or the selected event's guest URL
(#16). Keep sample and live signs distinct. The sample action starts
event creation. Customizing a sign does not save changes to an event or
enable gift destinations.

### Card Studio on stable DEV, 26 December 2026

Use the owner’s three-column screenshot for the opening view at `/cards`
(#85, #110). Share the fit calculation with Home and the QR generator.
The fitted controls are small on phones. Offer full size from the Studio
title and keyboard. Keep the library, editor and recipient dialogs at
their normal sizes. Keep the photos in the shared catalog so a
chosen image follows the design into the editor and recipient preview.

On 27 December, the three Studio samples moved to locally hosted
1536 × 1024 WebP recreations. The Summer 2006 capture cut off both
heads. The picnic and birthday captures were only 50 pixels across.
Use a vertical focal point for each wide preview. Give each recreation
a new ID and keep the old IDs readable so a saved card retains the
photo its sender chose.

Keep sample gift and phone details separate from sender choices. A gift
note requires an explicit amount. Describe it as a note in the SMS example.
The starter uses the same photo, paper and text choices as the card preview.

### Pricing and How It Works on stable DEV, 26 December 2026

The owner requested the same scaling as Home and Card Studio for these
two pages (#85). Use the existing desktop layouts with their navigation
and footer. Keep fees, destinations and the card examples unchanged.
When a visitor opens the pricing tiers, FAQs or card examples, use the
expanded height to fit the page again. The default controls are small on
phones. The size button at the bottom right restores the standard
responsive view and follows Skip to content in keyboard order.

### Shared DEV header branding, 27 December 2026

The owner chose the Home envelope and TheDigitalCardBox lettering for
every page header (#85). Use one component for fitted pages, regular
navigation, guest and vault views, received cards and the editor. Keep
the Studio title available for options. In the editor, keep the current
compact behavior when history controls need the space. This decision
leaves the footer and card artwork unchanged.

### Scrolling DEV homepage, 27 December 2026

The owner supplied two more views of Home (#85). These supersede the
26 December stopping point after the three steps. Keep that first view’s
scale and let the document scroll through the rest of the page. The
overlapping reference views share one comparison section. Use the existing
Card Studio previews and payment rules. The homepage sample does not
upload photos or carry gift amounts into delivery. The
final creation banner uses the same QR destination as the first one.

### Shared footer on DEV, 27 December 2026

The owner requested the site footer on Home and the other standard
pages (#85). Keep one shared footer outside the fitted Home and QR
layouts. This preserves the banner and the sign dimensions while keeping
support and legal links at their regular size. Pricing and How It Works
retain their fitted footer and full-size option. Keep the standalone
vault, private cards, editing tools and print layouts free of site navigation.

### Responsive pages on DEV, 28 December 2026

Pricing, How It Works, Event QR and Card Studio now reflow at every width.
This supersedes the fitted overview for these pages. Keep the shared footer
at the end of Pricing and How It Works, keep browser and card preview zoom,
and preserve sign print dimensions.

### Homepage photo quality on DEV, 27 December 2026

The four screen captures in Home (#85) lacked detail when enlarged.
Use locally hosted, high-resolution recreations of the same scenes with
standard and high-density WebP versions. Allow for phone zoom in the
files themselves because pinching can enlarge the current image without
requesting another one. Keep labels, layout, the walkthrough and customer
artwork unchanged.

### More in DEV navigation, 27 December 2026

Home and Event QR used a separate header that omitted More (#85).
Share the dropdown with the standard header and Card Studio start bar.
Keep the fitted page proportions while letting the open links use
regular touch targets. Label the existing mobile navigation button
More so the same destinations are easy to find at every width.
Keep the dedicated template editor and private viewing controls unchanged.

### Shared site logo on DEV, 27 December 2026

Extend the Home header decision to every site logo (#85). The footer
and card-back credits used different illustrations. Use the same
SiteBrand component in all three places so future updates stay in sync.
Keep the footer logo visible on small screens and give the card credit
a light background for dark paper. Preserve the editor’s noninteractive
label, artist credits and card artwork. The browser tab uses the envelope
alone so it remains recognizable at icon size.

### Interface typography on DEV, 27 December 2026

The owner flagged different lettering on Pricing and across navigation
(#85). Use Fraunces Display for page titles and the brand. Use Plus Jakarta
Sans for the remaining interface, including section headings and editor
controls. Share font definitions and styles by role across React and
the static credits page. Fitted screens scale the entire layout together.

Compare matching rows, headings and controls in browser tests. Keep
the card and sign renderers, font picker samples and Google sign-in
branding independent of interface text sizes and font choices.

### Responsive Card Vault on DEV, 28 December 2026

The owner requested a desktop view for the sample vault (#85). This
supersedes the 25 December decision to center the phone layout at all
widths. Keep one organizer for sample, host and private-link cards so
resizing preserves the selected card and search. Use a compact list on
phones, a two-column grid on tablets and a four-column grid on desktop.
Move navigation into the header when it fits. Each view keeps its
existing access rules and gift labels.

### Shared navigation on DEV, 28 December 2026

Card Studio hid the desktop site header and put a second logo and More
menu in its toolbar. Use the Home header and footer on all standard pages
(#85). Keep card controls in the page below the header at every width.
Desktop navigation and the mobile menu share their main links. The footer
always shares the public homepage so private addresses stay private.
On DEV, lead Explore with “About The Digital Card Box” above “How It Works”.
Use “The Digital Card Box” alone as the page heading.
On production, the owner places “How It Works” between
“About The Digital Card Box” and “Pricing” in Explore.

This supersedes the separate Studio start menu and Home-only footer links.
Invitation pages keep their reduced navigation. The organizer, private
cards and full-screen editor keep their task controls and shared brand.
Printed signs and saved artwork remain independent of site navigation.

### Homepage links on DEV and UAT, 29 December 2026

Use the redesigned hero in Messages and other homepage link previews
(#85). Give the DEV and UAT homepages their own canonical and Open Graph
URLs so a preview resolves within the environment being shared. Serve
the metadata in the initial HTML, including on requests without JavaScript.

### Card previews on DEV, 29 December 2026

The owner withdrew the local song and GIF previews from Home and Card
Studio (#85, #110). Those choices never reached the recipient. Remove
the controls and references across the site and label the birthday example’s
video action “Play walkthrough”. Keep the original square photograph in full
so the frame includes both heads. The second photo and gift slider remain
local examples. Existing cards, media credits, artist imports, accessibility
controls and exports keep working.

### Shared event QR artwork on DEV, 29 December 2026

For #16, render the selected sign once as a high-resolution PNG. Use the
same image for the preview, download and single printed sheet on both
Invite & share and the generator. Keep the print sheet outside the site
layout so navigation, responsive scaling and print background preferences
cannot alter the artwork. QR code only uses an unbranded square with the
same guest URL and four-module quiet zone.

Keep sign overrides in memory by event and clear them on account change
or reload. Resolve the URL and permitted gift services from the current
workspace every time. Leave the event and separate save-the-date unchanged.

### Homepage links in production, 30 December 2026

Use the same homepage image in all three environments (#85). A condition
on the production flag kept the older image in production even when the
build contained the new one. Select the image by page and use the public
production domain for its URL. Test the initial HTML and the image served
by the production Worker. Keep private guest links out of preview metadata.
