# ADR 0029 Blank design controls and private uploads

14 December 2026. Owner-requested extension for the isolated website-audit DEV preview.

## Editor behavior

Create blank keeps the main message layer and exposes separate Text, Styles,
Images and Animate tools. Text adds editable layers, heading/body/caption/signature
presets, font, size, alignment, formatting and individual custom colors. Styles
sets a custom page background. Images offers the site library and one uploaded
picture, with up to four image layers in total. Each image can be resized, moved,
reordered beneath text, cropped to fill or shown whole. Users can undo these
changes and preview the result as a recipient.

Canva’s [text editor](https://www.canva.com/features/add-text-to-photo/) and
Adobe Express’s [layer controls](https://helpx.adobe.com/express/web/arrange-layers-and-pages/layers.html)
are the reference for these editing tasks. Canva’s [documented exports](https://www.canva.dev/docs/apps/rest-apis/reference/exports/)
are rendered files. A user can import a one-page Canva PNG or JPG as a background
and add native editable layers. The editor does not request Canva credentials
or attempt to recover the original Canva layer tree. Users must have permission
to use the uploaded export.

## Storage and access

Version 1 adds optional validated hex colors and image layout fields. Designs
store one opaque studio artwork ID and allowlisted library identifiers.
No external URLs, arbitrary CSS, HTML, scripts or image data are stored in
design documents. Existing designs open without conversion or migration.

The browser converts JPG, PNG and WebP into a bounded still WebP. The DEV upload
route validates the allowed container chunks and frame dimensions, removes
the optional browser-generated color profile, rejects other metadata and
animation, and enforces a 300 KB image limit and a 1,600 pixel canvas edge. The route requires the existing studio session,
same-origin request and studio CSRF token. It shares the private studio artwork
record, with rate and storage caps specific to uploads. It prunes only expired,
unclaimed uploaded pictures. Existing event, guest and standalone recipient
artwork authorization determines who can read a claimed picture.

`DCB_STUDIO_UPLOADS=true` enables the binary upload route on the isolated DEV
and TEST runtimes. UAT reviewers can use synthetic photos to verify the full
editor and delivery workflow before the PostgreSQL production cutover.
Production intake and private-media readiness are separate release gates.

The production candidate supports the same opt-in with an encrypted private
R2 binding. It reserves the artwork reference and bounded byte count before
writing the object. A retry of the same image uses its original reference.
The production schedule removes expired unclaimed uploads from the private
bucket and deletes their rows after object deletion. Claimed images retain
their established card and invitation authorization. Enable it after reviewing
private-media recovery and retention.

## Folded-card preview extension

Version 2 adds four bounded design panels and an envelope. Existing version 1
cards open in the folded viewer. The note remains authoritative, and the stored
layout clears both transient copies of it before persistence. Existing
stationery and artwork scopes continue to apply.

Users may select still images up to 15 MB. The browser re-encodes them to
2400px WebP before sending. The server checks size, dimensions and still-image
container structure and limits the received WebP to 1.5 MB. Keeping the original
off the server avoids adding a public image proxy, server-side decoder, or
second image store.

The fifth-review editor adds optional image rotation to the validated layout
JSON. Photos and illustrated elements commit geometry once at the end of a
gesture. The recipient viewer sizes each panel by width and keeps the original
editable message and artwork references. The illustrated controls use original
vector paths, raster paper textures, and existing reviewed photos.

## Tenth website review

Folded cards use one page canvas for editing and reading. The version 2 document assigns text and image layers to a panel, and all three layer kinds share an optional bounded stacking order. The legacy reader projects messages and signatures onto the inside right and turns stored inside-left and back text into positioned layers. The canonical message remains the delivered note. The compatibility step runs when old designs are read and the resulting layout is stored on the next save.

The envelope preview and visitor opening share the same face. Envelope settings use bounded colors and catalog patterns, seals and stamps. The preview adds original Studio illustrations and greeting copy. Additional external assets require a reviewed source record before integration.

## Round 18 template defaults

The version 2 card layout accepts card catalog occasions in addition to
the earlier event values and allows current catalog stamps and liners.
Lettering cover blocks may use sizes up to 120 in the existing design
coordinate system. Other layers retain their existing bounds. New cards
start without the legacy inside-left line. The reader preserves earlier
stored panel text and reconstructs the stock line for version 1.

## Host card box covers · 28 December 2026

Event setup uses the existing private photo service for one optional host
cover. The browser shows a local preview and sends the normalized still image
only when the host submits the form. The same upload switch, studio session,
CSRF checks, conversion limits, quotas and encrypted production storage apply.
A disabled upload switch leaves existing covers and library selection usable.

The service marks cover uploads as a separate purpose within invitation media.
A host can claim an approved, unclaimed cover from the current studio session
in the same transaction as the owned event write. Covers cannot serve as
stationery, guest or direct card artwork. Replacing a cover revokes reads and
returns the detached photo to the expired-upload cleanup process.

The guest image request checks the current link and guest session, event,
current cover and guest landing visibility again. Open and wedding gift-only
landings show the cover when no invitation design takes precedence. A
scheduled save-the-date grants no cover access. The owner can still see the
cover after closure. The library and legacy keys require no media service.

## Elements and Uploads, 28 December 2026

Elements is the single tab for adding built-in artwork, including stock
photos. Its search covers the decorative elements and the stock photo
library. Uploads accepts personal photos and imported backgrounds when
enabled. Existing image layers retain their placement and editing controls.

The editor falls back to a local image element when bitmap decoding is
unavailable. When canvas cannot encode WebP, a same-origin browser worker
converts the resized pixels to the same bounded still WebP. The worker loads
on demand and has its own WebAssembly permission. Uploaded photos use the
existing private asset endpoint and the active design references the image by ID.
