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

The production candidate connects the encrypted PostgreSQL draft store to
verified signed-in accounts through `DCB_COMPOSITION_DRAFTS=true`. It keeps
the same account scope, conditional revisions and explicit draft removal.
Enable it after reviewing production retention and restored-draft behavior.

Round 13 keeps the same table and encrypts the optional draft name with the
design. The decoder accepts existing encrypted design-only records. Deleting a
draft from the gallery checks its last saved revision. Undo restores a copy
under a new draft ID. A stale edit remains in the editor until the author
chooses the latest saved design or saves their work as a separate draft.
Anonymous storage checks the browser's saved revision before updating.

Round 14 restores a pristine design from the template ID in the address.
A stored draft tied to the browser history entry takes precedence. The address
does not contain draft text. The gallery opens drafts from still cover previews.
Starting a new card asks for confirmation only while the current edits are
awaiting a save, hit a conflict, or could not be stored.

Round 16 attaches the active draft ID to the current browser history entry on
the first edit, including when the user entered from a template link. Reloading
that entry restores the same saved design. The gallery-to-Personal-Cards link
also passes the draft ID through browser history. Existing transfer links remain
readable. Draft creation, account ownership, and revision checks continue
through the same storage paths.
