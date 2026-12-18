# ADR 0014 Versioned Studio stationery collection

Accepted; stable DEV publication authorized · 15 November 2026 · #24, #73, #94, epic #93.

The owner requested a complete quality review and a more premium visual direction.
The earlier catalog has 206 IDs, including 106 greeting cards and 195 invitation
choices. Repeated small motifs, largely identical layouts, and embedded lettering
in some imported backgrounds make quantity a poor proxy for design quality.

Introduce 24 original Studio designs with stable `studio-…-v1` IDs. Each supports
cards, invitations and save-the-dates through the existing bounded version-1
layout document. Distinct editorial, botanical, classic, celestial, illustrated
and playful treatments retain the brand's installed fonts and palette. Recommend
this collection first; All designs browses these 24. Earlier collection explicitly
retains the prior library. Accepted template IDs, bytes, licensed notices and
saved personal documents are preserved; no migration or catalog database is added.

Twenty original vector illustrations use a shared, deterministic SVG generator
with allowlisted motifs and strictly validated hex colors. Local SVG snapshots
retain the default art for archives. Four original AI-assisted paintings are
optimized retained WebP assets. Artwork contains no personal text. Supplier pages
are research references; their artwork is not copied or embedded. Authoring with
ChatGPT's built-in image tool is separate from the application's runtime AI/key.

Use composed native text layers, typography appropriate to each design, clear
illustration/text regions and consistent editable/presentation alignment.
Paintings keep their original background; the editor offers compatible text
palettes. Vector backgrounds follow the chosen palette. Optional GIF placements,
finite motion, still/reduced-motion presentation, inline editing, history and
private event publication retain their contracts.

Extend the portable-media allowlist only for the known same-origin Studio SVG
and WebP paths. Retain existing per-asset/archive budgets and actual background
bytes. The archive contains the base art and versioned editable document; this
is not a new pixel-perfect print/export engine. Prices and entitlement behavior
are unchanged; the six existing Signature choices use refreshed preview artwork.

Verification and asset provenance: [review](../specs/TEMPLATE_COLLECTION_REVIEW.md).
Owner acceptance remains pending. Keep all affected issues open / In Progress.


Owner screenshot addendum, 15 November: add 21 originals without altering the
first 24 IDs/assets. All designs now has 45; New arrivals has the 21 additions.
Nine retained AI-assisted scenes and twelve vectors introduce composed photo,
newspaper, split-panel and evening layouts; optional monogram/milestone/masthead
text uses the same maximum six layers. GIF placement follows these compositions.
Selecting a Studio design in the guest picker creates its native layout before
editing/sending. No new image URL/upload field, persistence schema or runtime
provider is added. The owner authorizes committing and publishing all pending
work to the **stable DEV main deployment**, not the customer PROD Worker.

## Illustrated collection in UAT, December 2026

The new collection uses versioned scene IDs for 106 cards and 145 paired
invitation and save-the-date designs. Each pair shares one picture. The
announcement has its own layout, date emphasis and closing line. The shared
design document retains editable copy, existing motion choices and speed.
Stagger playback opens two hinged panels over the illustration. Stills, print
and reduced motion reveal the picture immediately. Sensitive occasions start
still. Earlier artwork files and saved words remain available.

All new pictures use the existing same-origin Studio WebP path. The
[register](../licensing/scene-collection-v1.json) records the original
illustration prompts, source hashes, photo credits, grants and final hashes.
The owner will review the TEST release preview before any production decision.

## Photographs and historical artwork in UAT, December 2026

Use new versioned IDs for the 156 illustrated pictures and for replacements
of the 13 earlier painted Studio backgrounds. Preserve old bytes, text layers
and addresses. A saved layout can depend on the location of details in an
image. Replacing a file in place would break that alignment.

The [second edition register](../licensing/scene-collection-v2.json) identifies
each source, its license and the delivered file hash. Photographs and museum
works use locally encoded WebP files with their native aspect ratios. Cropping
and text protection are presentation choices. The gallery uses smaller
WebP previews. Editors, recipients and archives use the full artwork. The mounted works show the entire
sheet. The cut-paper series uses self-contained SVG files. No browser request
to an artwork provider, new upload permission or new storage schema is needed.
This decision applies to the TEST review. Production approval is pending.

## Art detail in discovery, December 2026

Assign Simple, Balanced or Intricate by composition. Mix the available
levels after search and filter selection so a small occasion offers variety
as readily as the full catalog. Lead with one available choice per level,
then follow the proportion of available designs in each group. Preserve the
editorial order within each group. Keep the classification in the catalog.
Only the gallery URL and navigation state need the detail selection.

New versioned press editions use transparent, self-contained SVG artwork
around a central live-type area. The retained files and the generator are
[registered together](../licensing/press-v1.json). Existing templates,
saved coordinates, prices and permissions remain unchanged.
