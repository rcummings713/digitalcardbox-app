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

### Shared navigation on DEV, 28 December 2026

Card Studio hid the desktop site header and put a second logo and More
menu in its toolbar. Use the Home header and footer on all standard pages
(#85). Keep card controls in the page below the header at every width.
Desktop navigation and the mobile menu share their main links. The footer
always shares the public homepage so private addresses stay private.

This supersedes the separate Studio start menu and Home-only footer links.
Invitation pages keep their reduced navigation. The organizer, private
cards and full-screen editor keep their task controls and shared brand.
Printed signs and saved artwork remain independent of site navigation.

### Homepage links on DEV and UAT, 29 December 2026

Use the redesigned hero in Messages and other homepage link previews
(#85). Give the DEV and UAT homepages their own canonical and Open Graph
URLs so a preview resolves within the environment being shared. Serve
the metadata in the initial HTML, including on requests without JavaScript.
