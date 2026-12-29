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

PostgreSQL migration 010 implements the same card amount bounds with constraint changes. It preserves historical amounts and keeps the book tier and target checks. Production rollout requires a verified recovery receipt for the new manifest and each environment needs its own matching Stripe price.

The Round 22 production candidate sets `DCB_CARD_PRICE_MINOR=299`. The live
Worker requires `STRIPE_PRICE_CARD_299` to identify an active, one-time USD
299-cent price in the live Stripe account. Keep the prior price for historical
orders and verify the revised checkout separately in the TEST sandbox.

## Remaining external setup

Actual Stripe checkout at the new price requires its sandbox price binding. Personal-photo uploads need a private-media implementation before delivery. The inventory workbook records owner-reported costs and empty account fields awaiting invoices and password-manager references. No account credentials are read from the transcript.

## Website audit follow-up

[ADR 0028](0028-dev-website-audit-and-keepsake-pricing.md) extends the $2.99
collection guard to legacy-shaped note submissions, updates the customer brand
presentation and adds the separately enabled DEV keepsake export policy.

[ADR 0029](0029-blank-design-controls-and-private-uploads.md) expands Create
blank with custom styling, image layers and private photo uploads in the audit
DEV preview, including flattened Canva image imports.

## 28 December 2026 · Customer canvas rollout

Port the DEV editor from e9b0652 onto the production application. Keep the gallery, template identifiers, recipient viewer, private uploads, pricing, promotions, checkout, delivery, event rules, Card Vault and Designer Studio permissions on the production path. Only the customer editing workspace uses the DEV layout. Use production navigation, footer, wordmark and theme tokens throughout. The canvas controls inherit the site typography while the artwork retains its own fonts and colors. ADR 0038 continues to govern private artwork and publication.

The API exposes the server-selected `DCB_CANVAS_EDITOR` stage in public configuration. Hosted environments default to `classic`, including when the value is unrecognized. `personal` enables standalone cards, `cards` adds event guest cards and `all` also enables invitations, save-the-dates and host stationery. Local review uses the canvas. The isolated TEST preview enabled all groups for review. Following approval on 28 December, set `DCB_CANVAS_EDITOR` to `all` in PROD. Stable TEST keeps its existing configuration.

Both workspaces read and write the same validated design document. Accept bounded optional typography, image adjustments and invitation decorations in the shared renderer and validator before enabling any stage. Keep the existing draft schema, ownership and revision checks. For rollback, redeploy with `classic` and refresh the session. Keep the updated reader and validator deployed so new work remains editable. Do not roll back the document support or rewrite saved designs.

Viewing is a read-only canvas mode for the current editor session. Render the same design without edit callbacks, close the inspector and suppress editing commands. Keep page navigation and zoom available. Preview remains a separate recipient dialog. Mode changes do not modify drafts, create versions or change permissions.
