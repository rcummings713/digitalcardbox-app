# Website audit round 22

The round uses the reviewed round-21 commit `eeccff2`. The `ISSUE-###` references below are the audit report’s identifiers.

| Audit item | Changes and verification |
| --- | --- |
| 224 | Visible-tab workspace refresh, retry backoff, separate reconnect status and in-flight session deduplication. Connected browser tests abort fixture requests and verify recovery, session request count, and action-banner clearing. |
| 219, 218 | The shared viewer mounts under the body. Sample tiles are keyboard-operable. The home envelope opens into the card and regains focus on close. Viewport tests compare the sample viewer face and canvas dimensions. |
| 215, 214, 220 | Envelope text fits the envelope itself. The studio keeps its rail and stage when switching to the five envelope tools. The card studios use one Continue control with a fixed footer on compact screens. Viewport tests compare the editor shell and check short and long recipient names. |
| 226 | New copies of the six named wedding templates use adjusted headline positions. The sample removes the photo over Jordan’s headline. Saved and delivered card layouts retain their geometry. |
| 217, 223 | Public examples use templates and the shared viewer. The comparison has matching frames. Occasion pages use the existing catalog categories and leave empty collections unpadded. The retirement page uses its own collection and links to the editor. |
| 216 | Event text, names, design names, addresses and card copy share input and write limits. Existing saved values can be read, and unchanged legacy values are accepted on retained event and composition edits. The API suite covers a 601-character guest note. The UI suite covers 300- and 600-character messages and an oversized message that cannot fit the layout. |
| 213, 227, 209 | The Overview panels share a grid, the publication checklist reports progress, and the form drops duplicate occasion and time-zone disclosures. Compact host views allow for the fixed tab bar. |
| 210, 211 | The existing Card Vault is the host’s place to open, organize, download and thank. The Keepsake page presents the book directly. The public sample uses a single layout. Previously purchased editions can still be retrieved from receipts. |
| 225 | The Styles panel offers aged, burnt-edge, notebook, kraft, watercolor and vellum finishes. The six values extend the existing per-panel paper field without rewriting saved designs. Jordan’s sample card demonstrates two fold-mounted pop-up layers using existing illustration. The demo respects reduced motion. |
| 222, 221 | Card-back brand links and the recipient wordmark link home. The walkthrough includes title and end cards, captions, a poster, and 1080 × 1350 MP4 and WebM files at 30 fps. |

To regenerate the walkthrough, run `node scripts/record-walkthrough.mjs http://127.0.0.1:4173` against the local review build with Chrome and FFmpeg available. Set `DCB_WALKTHROUGH_CHROME` or `DCB_WALKTHROUGH_FFMPEG` to override either binary. The recording uses the public sample and the preview editor.

## Follow-up decisions

- **223 and 225.** Add an optional, versioned occasion list and milestone-age metadata using the existing category as the legacy fallback. Keep template IDs stable and preserve older filter URLs through the existing alias map. Review the catalog mapping before introducing new editions, including the planned Sweet 16 and quinceañera designs. Review the new paper finishes and sample pop-up on physical devices. Model the scroll as a separate presentation format on a later design version with the existing folded-card renderer as the default for historical documents.
- **210.** Preserve each card’s current keepsake inclusion when introducing host-managed visibility. Backfill `host_only` for guest-private or host-hidden cards, and retain historical consent records. Confirm the disclosure and default for new cards before changing guest submission or visibility.
- **211.** ADR 0028 and the product spec describe the existing paid keepsake layouts. Confirm the replacement product before retiring either paid layout. A story proposal should keep source quotes as card-and-offset references, draft narration separately, and enforce an explicit host publication step before sharing or printing.
- **212.** Define a separate event guest list and scoped RSVP capability. Use the existing delivery service with per-channel consent, suppression, and retry deduplication. Price a batch from email delivery fees, SMS segment counts and provider fees after confirming allowed channels and recipient regions.

## Short phone viewports

On phone-width screens up to 650 CSS pixels tall, including the closed iPhone Duo, the Card box tabs sit above the content and scroll with the page. At taller phone sizes the fixed tabs use the browser’s bottom and side safe-area insets. On Invite & share, the saved-design selection summary has the same spacing as the controls above it, and the guest fields use 16-pixel text on phones.

## Verification

- The local build, planning validation, 230 API tests, 12 Worker tests, 72 applicable UI checks, 51 connected tests, and the 11-check envelope rerun passed.
- Four representative recipient names fit in both editor and preview envelopes across eight widths from 320 to 1728 pixels. The 320-pixel editor uses a 10-pixel font floor to keep its address scale consistent with the preview.
- Chromium rendered the 82 designed catalog entries on all four faces at phone and desktop sizes. All 252 nonempty text layers stayed within their canvas at each size. The six flagged wedding covers were also checked visually. The all-template artwork contrast and print pixel comparisons are still open.
- The connected host fixture exercised 55 route and viewport combinations with 12 cards across three relationships, two saved invitation designs and three preview gift methods. The pages fit the viewport, the saved-design controls measured 44 pixels, and the fixed bar cleared the visible end-of-page form controls with the destination forms open.
- The Card Vault print fixture generated 12 US Letter landscape pages for 12 cards. The PDF contains embedded font mappings for selectable text.
- Both walkthrough encodings run for 15.2 seconds at 1080 × 1350 and 30 fps. The opening and closing frames display the wordmark. The recording uses cuts between screens.
- Physical-device acceptance and approval-dependent changes remain open.
