# Digital Card Box redesign and rollout

## What a visitor should understand

A host can collect cards for an event. Guests can open that same box from a link before the party or a QR sign at the venue. A person sending a birthday card can go straight to a private one-to-one card without creating an event. Cash is always optional. A sender completes any transfer with the selected provider.

The first DEV preview uses an ivory, plum and forest palette, existing stationery typography, a wedding walkthrough and three named entry points. Joy informed the occasion-led introduction, Honeyfund the explanation of optional gifts, and Evite the private link that opens directly on the received card. See [Joy](https://withjoy.com/), [Honeyfund](https://info.honeyfund.com/wedding-registry) and [Evite](https://support.evite.com/products/greeting-cards/greeting-cards).

## Delivery sequence

| Increment | Work and acceptance |
| --- | --- |
| 1. Homepage and navigation | Put Event Card Box, Table QR Codes and 1-on-1 Texted Cards on the home page. Show the guest scanning Robert and Sasha’s wedding sign, writing a card and reviewing an optional external gift. Provide readable steps and user-controlled playback. Put pricing and company information in the footer. Keep existing invitation and card links working. |
| 2. Individual cards and mobile editor | Start with an editable template. Keep Design → Details → Review & send. Support direct typing, drag, corner resize and keyboard equivalents, palette, typography, finite artwork/page effects, speed and optional searchable licensed GIFs. Share validated private design-file import/export between the studio and the single-card composer. Show delivery availability before requesting a number. Verify the sender before creating the delivery. Test a free card and a premium draft, failed attempts and retries. |
| 3. Reading and sharing | A sent recipient link opens the animated card directly in the browser viewport. Respect reduced motion, give controls for effects, and keep opt-out available. The same private URL works when shared from a sender’s email app. Review any request for platform-sent email as a delivery channel with its own provider status, suppression and retry handling. Keep the sender's receipt and recipient URL distinct. |
| 4. Host tools and gifts | From the QR page a signed-in owner can choose their event. Publish and download a scannable QR. Remove “See what guests see.” Simplify host navigation around Cards, Invite & share, Gifts and Settings. Test a printed QR on a phone. Check authorization, windows, enabled methods, changed destination versions and service-specific pauses (including Zelle). Other confirmed gift methods and cards must remain usable. Check the names and amounts at review and the provider-specific handoff. |
| 5. Personal media and recipient Card Vault | Add a bounded private photo to editable cards and invitations. Test a portrait photo from a phone, orientation, removal, authorized retrieval and export. Add an opt-in play/pause control for a short cleared track. Decide whether music also includes user uploads or commercial songs before integrating a catalog. For a received card, offer an explicit save after viewing. Use a recipient-verified claim and ownership checks, with defined behavior for revocation and deletion. Test two different accounts opening the same shared link and repeat saves. |
| 6. Site-wide release | Review guest, host, account, pricing, help, checkout, receipt and empty/error states against the three journeys. Collect owner feedback from the isolated DEV deployment. Promote the tested revision through stable DEV and UAT, test existing designs and links, and record the previous production revision for rollback. Release the accepted features to the customer domain through the repository deployment workflow. |

## Owner review on DEV

1. From home, find the correct starting point for a wedding, a table sign and a birthday text. Guests should be able to describe where cards are kept and where gift money goes.
2. In a test event, download its QR and open the invitation from a separate phone. Confirm that a private host tool never appears on a guest link.
3. On Send a card, edit the printed words, resize a layer, add or remove a GIF, and round-trip an editable file. Confirm that the mobile keyboard leaves the selected field usable. Continue through the three steps using reserved test numbers. Open the recipient link from the DEV outbox in a fresh browser and verify the card, gift wording, animations and reduced-motion view.
4. Check service changes, paused Zelle, expired or revoked links, payment cancellation, explicit Send and duplicate-send protection. Treat production carrier delivery as verified only after a controlled-phone test with an approved sender.

## Decisions for the public release

Production currently reports SMS off. The Twilio trial needs an approved billing upgrade, a Messaging Service and an approved sender before live application texts can be tested. The owner can release the visual changes with accurate availability, or hold the public release until carrier acceptance. DEV and UAT use their test outboxes. [Existing delivery issue](https://github.com/rcummings713/digitalcardbox-app/issues/112)

The current receipt flow supports sharing the recipient link from the sender’s own mail app after Send. Platform-delivered email, private photo storage, music rights and a recipient-owned Card Vault add work beyond the existing sender/host model. For vault claims, the proposed default is explicit recipient verification and revocable access. An independent retained copy requires a decision about sender revocation and recipient deletion. Vault text should describe actual access and export under the retention policy.

## Walkthrough artwork

The 11-second silent film combines an original AI-generated photograph with illustrated interface frames. Built-in ImageGen prompt for the photograph:

> Photorealistic editorial wedding photograph for a digital stationery site, landscape 3:2 composition. Over-the-shoulder view of a warmly dressed woman arriving at an outdoor dinner, using her phone to scan a beautiful cream linen welcome sign on a stand directly in front of her. The sign legibly reads 'Robert & Sasha' with a discreet square QR graphic below. Lush peach garden roses, dusty rose linen, dark green foliage and brass candleholders, real golden-hour light. Crop frames her hands and the sign. Intimate candid magazine photography with tactile detail, no watermarks, no other lettering.

The illustration on the marketing sign is illustrative. Each published event generates its own working QR in Invite & share.

## 14 December owner revision

ADR 0025 supersedes the earlier editor/GIF/import-export direction for new creation. The shared template grid includes a blank canvas, category/occasion filters and retained approved collection art. The fixed toolbar contains Text, Styles and Animate. Account/settings/help/feedback and sign-out are available in the host bottom bar. Sender delivery details follow design selection, and recipient links open a named envelope.

New DEV card pricing is $2.99 with optional bounded, dated server-side promotions. Existing orders retain their price. Configure STRIPE_PRICE_CARD_299 before claiming actual sandbox checkout. Private photo delivery and production PostgreSQL price migration still require implementation. The service inventory workbook contains source-reported costs and editable account/password-manager references.
