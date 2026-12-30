# ADR 0025 Template-first DEV design and card prices

14 December 2026. Owner-directed DEV revision based on design_updates.md and the meeting transcript.

## Decision

Cards, invitations and save-the-dates start with the same searchable grid. Create blank opens an empty canvas. Text editing stays on the design. A fixed toolbar opens text, style and finite animation controls. New creation flows omit GIF selection, AI artwork options and editable design import/export. Existing delivered designs and media remain readable. Hosts use one Design template entry for invitations and save-the-dates. The original logo remains in the header.

Recipient links begin with a named envelope. Opening it reveals a read-only card with the saved motion settings. Reduced-motion behavior follows the shared design renderer.

## Pricing

The new DEV collection charges $2.99 for each greeting card. Existing $4.99 orders retain their recorded totals, provider IDs and refund history. The product identifier premium-card remains an internal compatibility value. Card box creation, event invitations, QR links and basic CardVault access retain their existing prices. External gifts continue in the selected provider.

DCB_CARD_PRICE_MINOR=299 selects the new collection. STRIPE_PRICE_CARD_299 must identify a configured sandbox USD 299-cent price. A missing or mismatched price prevents checkout. The original price identifier remains reserved for legacy orders.

A promotion requires DCB_CARD_PROMOTION_PRICE_MINOR, DCB_CARD_PROMOTION_START and DCB_CARD_PROMOTION_END, with ISO timestamps and a positive cent amount below 299. STRIPE_PRICE_CARD_PROMOTION must match it exactly. The start is inclusive and end exclusive. No promotion is active by default. Each order freezes its quote, so expiry does not rewrite a retained order. Quantity-based discounts require separate eligibility rules.

## Persistence and release

Additive SQLite migration 012 rebuilds price constraints, copying order and attempt IDs, row ordering, ciphertext, totals and entitlement relationships. DEV preview uses the existing namespace and keys. PostgreSQL and customer production promotion require their corresponding migration and acceptance before adopting the new collection.

## Remaining external setup

Actual Stripe checkout at the new price requires its sandbox price binding. Personal-photo uploads need a private-media implementation before delivery. The inventory workbook records owner-reported costs and empty account fields awaiting invoices and password-manager references. No account credentials are read from the transcript.

## Website audit follow-up

[ADR 0028](0028-dev-website-audit-and-keepsake-pricing.md) extends the $2.99
collection guard to legacy-shaped note submissions, updates the customer brand
presentation and adds the separately enabled DEV keepsake export policy.

[ADR 0029](0029-blank-design-controls-and-private-uploads.md) expands Create
blank with custom styling, image layers and private photo uploads in the audit
DEV preview, including flattened Canva image imports.

## 26 December 2026 · Template editing on stable DEV

The owner chose to keep editing inside TheDigitalCardBox. Use the observed
Canva desktop and touch layouts for supported tools. Keep digital delivery,
recipient previews, fixed card faces, the envelope and event ownership in
the application. Canva accounts, premium services, printing and collaboration
are outside this change. No design content is sent to Canva.

On touchscreens, the first tap selects an object for formatting or movement.
A second tap on text or the Edit button starts typing. This supersedes the
earlier one-tap typing requirement. Portrait phones use bottom sheets. At
844×390 the landscape editor restores the side rail, top selection tools
and zoom footer. Rotation preserves the current layer and draft.

The site theme applies to the editor header and its menus. Keep the
responsive editor control positions and use the public navigation colors,
typefaces and wordmark. Preserve the existing artwork typography by scoping
the shared theme to the toolbar while the editor is mounted.

The editor and viewer share the same native text, photo and decoration
renderers. Accept bounded, optional formatting in the existing design JSON.
A single invitation sheet can carry the same validated graphic elements
as a card face. Existing records require no migration. See issues #24 and #94.

## 28 December 2026 — Responsive site

The owner requested mobile layouts throughout the site. Use the 28 December
Jeta phone example for typography, spacing, colors and navigation. Keep one
set of routes, data and actions across screen sizes. Reflow controls at
reading size by default, including when the phone rotates. Pricing, How It
Works, Event QR and Card Studio retain an optional fitted overview. Keep
the artwork, printed sign dimensions and delivery checks independent of
the screen layout. See #85 and #57.

## 28 December 2026 — Mobile editing tools

On short screens a fixed allowance for the canvas left too little room to
browse results. Divide the available height between the card and the active
tool. Move thumbnails beside the page when space is tight. Allow the user
to expand the tool and restore the split view by button or swipe. Keep the
draft and tool mounted across layout changes. See #94.
