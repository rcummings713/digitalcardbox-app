# ADR 0030 Private composition drafts in DEV

**Accepted for the website-audit DEV preview, December 16, 2026.**

The editor saves a validated design document after an edit and reports the time
only after the storage write succeeds. Choosing a template alone does not create
a saved draft. Each new composition gets a separate draft ID. Starting another
card keeps earlier drafts in the gallery.

Anonymous drafts stay with the browser and origin, with separate lists for
invitations, save-the-dates, Personal Cards and each guest invitation. For a
signed-in customer, authenticated composition endpoints use the verified host
ID, CSRF validation, encrypted design JSON and conditional revisions. Account
drafts are never placed in the anonymous cache. Event-owned invitations and
their send history continue through the existing stationery service. Draft rows
carry no contact delivery fields, payment state or gift identifiers.

SQLite 016 and PostgreSQL 009 add the Cards-owned composition table with an
identity foreign key. Earlier data and storage keys remain readable. Drafts
can retain a private artwork reference. Uploaded images keep their existing
authorization and expiry, so a design reopened in another browser may require
the author to attach the original photo again. The initial per-account limit is
100 compositions. Production deployment and production retention review are
separate from this preview.
