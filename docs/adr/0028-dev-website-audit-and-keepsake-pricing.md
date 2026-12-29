# ADR 0028 DEV website audit and keepsake pricing

14 December 2026. Approved by the owner for the isolated website-audit DEV preview.

## Decision

The public name is TheDigitalCardBox. Use Card Vault, keepsake book and Personal Cards in customer copy. Guests and Personal Card senders see the $2.99 price before writing. Invitations and save-the-dates are free to send. A scheduled promotion can change the quoted card price. The stored order remains authoritative.

Hosts can open, publish and read a card box for free. After cards close, a single one-time purchase unlocks the private card export and both digital keepsake book layouts. The tiers are $15 for 0–99 cards, $30 for 100–299, and $79 for 300 or more. Billing counts delivered, visible cards eligible for private export. The book itself still requires affirmative guest consent and uses the existing frozen snapshot with current moderation and consent rechecked.

Gift setup is optional. Guest gift actions appear only during the permitted window and when an enabled, host-confirmed destination exists. An external transfer remains unconfirmed until the host checks their own app.

## 27 December 2026 feature naming

Use **Send a Digital Card** for the standalone card feature in DEV customer copy. Refer to the product as a **digital card** in descriptions, pricing and delivery copy.

## 28 December 2026 organizer naming

Use **The Digital Card Box** for the site name, **My Card Boxes** for the private organizer, and **card box** in descriptions. Public navigation uses **Card Boxes** for the sample. Earlier organizer URLs continue to open the same pages.

## Implementation

`DCB_PAY_TO_KEEP=true` activates the new host policy. It disables provisional book quotes, uses the existing `event-book` product and tier prices, and checks server-side entitlement, ownership, fresh authentication, the cards cutoff and feature switches for export. A previously verified and still active book purchase also unlocks downloads once cards close. A full refund or dispute revokes export access. Private Card Vault reading remains available.

The existing `DCB_CARD_PRICE_MINOR=299` collection requires checkout for every guest submission, including a legacy-shaped note request without a design. An exact retry of a previously delivered card retains its existing idempotency semantics. The browser cannot mark a draft paid. Payment verification and explicit Send remain separate actions.

No table or provider change is required. The existing billable order fixes the tier amount and existing consented snapshot records freeze the book membership. Preview checkout needs the DEV sandbox bindings already documented for cards and books. This preview does not change the stable DEV, TEST or PROD deployment.

## Sixth website review

The owner confirmed that each guest keeps the choice to include their card in the event book. Hosts can hide a card independently. The sealed box and thank-you tracker are private host views. The paid ZIP uses the same guarded snapshot as the HTML edition.

## Eighth website review

On December 15 the owner changed the rule for new guest cards in the isolated DEV preview. The guest sees a note that the card goes to the hosts to keep and share. New deliveries are eligible for the private keepsake automatically. Hosts can keep a card out of the book and still open it in their private card box. Previously delivered cards retain the visibility recorded at the time of delivery. The preview continues to require host authorization for the book. This revision adds no public card or family links and does not alter pricing.
