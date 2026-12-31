# ADR 0038 — Owner-reviewed templates and Designer Studio

21 December 2026 · Updated for DEV and bulk assignment on 27 December 2026.

## Decision

A verified artist uses an individual website account. The owner grants the account access to one or more collections and sets an expiry. Designers need no repository access or developer grant. In production, a developer who also designs needs a separate designer grant. DEV also permits developers to create drafts and submit their own work. The existing managed account bridge, authenticator checks and CSRF protection apply. Account permissions remain independent of product entitlements.

The October catalog remains a set of code assets with stable keys. For later commissioned artwork, add a publishing layer alongside it. A managed original masks its listing in one collection on publication or archive. A copy creates an independent listing. Older designs continue to resolve their original keys. Code review remains appropriate for new rendering tools, font assets, new data formats and changes to the built-in collection.

## Workflow and storage

An artist can start a blank design, copy an original or work on an assigned project. Each project has one current draft and at most one assigned artist. Submitting freezes the revision for owner review. The owner can request changes with notes or publish that revision. Only the owner can manage access, assign a project, publish, restore a draft, recover a trashed project or return a hidden listing. The owner can also author templates. This is an owner approval process and permits owner self-approval.

The identity module owns the separate designer grant. Cards owns templates, editions, assets and activity. Events, invitations, guest cards and standalone cards validate an edition against its kind and base through a public function. A customer document contains the immutable edition key, editable text and bounded style data. A subsequent publication creates a new key. An archive hides a listing and leaves prior public editions and artwork addressable. Delete retains the project in owner-only Trash, including unpublished drafts. No changes to gift handling, checkout or membership are required.

An artist edits bounded data through the shared workbench. The gallery and proof use the same canvas. Images pass through the still-image pipeline into private storage. Approved visible layers release their images. Source notes, licensing notes, hidden layers and private layer filenames stay out of the public response. The public edition supplies a credit and a drawing recipe. Offline JSON and ZIP exports include the recipe and source images. The reading layout of the offline book uses the retained images and credit.

## Consequences

A developer does not have to package or deploy routine artwork. Publishing now depends on a reachable catalog, immutable media and a tested restore across the database and object store. Whole uploaded images become public on publication, even when cropped, masked or covered. An archive cannot recall downloaded material. Retain assets referenced by any edition. Recovering a draft preserves its history. Detached uploads require separate retention review.

DCB-E02 #72 owns delegated access. DCB-E04 #24 and DCB-E20 #94 own customer use. DCB-E12 #77 owns rights evidence. DCB-E18 retains migration, backup and recovery acceptance. This decision extends the post-October product. The original October constraints and estimates remain historical.

See [Designer Studio](../specs/DESIGNER_STUDIO.md) for the operating procedure and release checklist.

## 27 December 2026 — Owner bulk assignment

An owner can preview and confirm a snapshot of selected collections within a verified artist’s current grant. A single transaction rechecks the owner, grant and eligible revisions. It creates ordinary managed drafts for unclaimed originals, assigns unassigned projects, records each change, and leaves live editions, archives, work in review and prior assignments intact. Repeating the operation cannot duplicate an original. The existing grant and project tables suffice. In DEV only, a managed developer grant also permits creating and copying templates in all collections with MFA. Existing assignments from the owner require a separate artist grant. Production developer permissions remain unchanged.

## Delegated removal and history · 27 December 2026

The owner can grant Hide and Delete separately within an expiring artist grant. Neither is implied by an assignment or developer role. The server checks identity, MFA, scope, assignment and revision at write time. Hide archives the listing. Delete also clears assignment and records a trash event for the new revision. Only the owner can access Trash and recover the project. Recovery advances the revision and keeps previously visible work hidden. This supersedes draft destruction and owner-exclusive archiving.

Preserve published media and historical reads while excluding removed listings from new use. Only a matching design already stored on the authorized record may continue to use that hidden listing. Project history and uploader identity stay inside Studio. The customer credit remains unchanged.

## 28 December 2026 — Small screens

The site-wide mobile update extends editing to narrow screens. Below
1,024 px, switch between Canvas, Layers and Inspector while keeping the
same draft open. Larger screens show all three together. This changes
layout only. Collection access, owner review and publication rules remain
the same.

## 28 December 2026 — Reviewed imports

Extend the still artwork pipeline to import finished designs. The browser decodes MP4 and GIF sources locally, extracts a poster and runs same-origin OCR. A Studio-only endpoint classifies bounded evidence and checks exact repeats within the caller’s workspace. The artist chooses the collection, confirms regions, corrects words and selects a reveal time. No generative service or server media executable is required.

Rebuild selected text as native blocks. Crop selected photos and repair the underlying pixels before upload. Use immutable artwork by default. On release, promote approved editable photos to ordinary customer photo layers with edition-scoped asset IDs. Saved documents can omit them. Validate the source against the issued edition on every write, including continued edits to an archived design. Fixed artwork remains in the edition. Preserve prior edition and gallery behavior for designs without these additions.

Store one poster and up to ten 5 by 4 WebP frame sheets per sequence. Validate and authorize every sheet, release visible assets only and retain them with the edition. Playback runs once with a single reveal point. A bounded cover placement can reference a native detail block so a single edit updates both scenes. Editing, printing and reduced motion use the poster. Portable JSON and ZIP retain frame sheets. Audio and original video containers stay off the server. This deliberately trades frame rate for bounded storage, reviewed visual content and compatibility with current DEV and production media stores.

## 29 December 2026 — Shared DEV gallery replacement

The authenticated DEV owner can stage prepared Studio imports with the normal private upload and review checks. Each file retains its source digest. Validate the complete selection, check each project revision and bind the preview to the owner and the original listings. Require a design in each collection. Stop if another Studio publication is already live or an affected original is in review. Publish and archive through the existing project workflow in one transaction. Preserve earlier customer documents, assets, permissions and recovery paths. The operation is unavailable outside DEV.

A greeting animation may declare its own envelope reveal. Play the source opening and omit unused faces from the reader. Preserve personal text, images and additional faces when used.

## 29 December 2026 — Independent DEV Studio testing

The business owner remains the sole account administrator. Permit one separately verified Studio administrator on stable DEV for 30 days per deployment grant. A private binding matches the managed issuer and server-issued account ID after subject verification. No email matching, shared credentials or new persistence is needed. The ordinary authenticator, CSRF, rights, revision, history and upload controls apply. Missing, expired and malformed settings confer no privileges.

This narrow exception to owner publication covers the tester’s own self-assigned designs and a reviewed replacement of the built-in gallery. Keep other contributors’ private assets, assignments, access management and recovery under owner control. Ordinary artist and developer rights remain unchanged. Previews, UAT and production ignore the test binding. See issue #72.

## 29 December 2026 — Account access summary

Show the signed-in account’s current roles and permissions in Profile and link to Admin tools from Account settings. The server derives the read-only summary from the same active grants it checks for Studio. List overlapping grants separately so DEV creation rights never imply permission to manage assigned work. Include collection scope, optional removal permissions and expiration. Omit the summary for customers. Existing authenticator and server checks still govern every protected action. See #72.

## 29 December 2026 — Preserving the approved artwork

Flattened artwork loses lettering, texture and reveal timing when every preview reconstructs it from editable fields. Store an explicitly approved poster and optional silent sequence alongside the repaired artwork in the versioned blueprint. Use the intact version only while the corresponding content matches the published design. Editing uses repaired layers. Invalidate the approved version when the artist changes the underlying layout. Normalize frames once to WebP at up to 16 frames per second and 200 frames per sequence.

On stable DEV the owner and temporary Studio administrator can reissue their own reviewed imports in one transaction. Bind corrections to the complete draft and live version. Retain the project, earlier editions and existing gallery visibility. Reuse approved images and make retries idempotent within the existing request and upload limits. See #24 and #98.

## 29 December 2026 — Limit reads during DEV transfers

The SQLite query plan for checking Trash on a single project scanned all Studio history. The review store now indexes the project, revision and action. Migration 021 adds only this index. Preserve the chronological index for the activity feed. The production PostgreSQL schema is unchanged.

Read the CSRF token once per staging attempt and again for publication. Continue to verify the current session, CSRF token, MFA, grant and project ownership on the server for every protected write. When the DEV database reports exhaustion of its daily allowance, pause for a manual resume. Retain the usual short-window retry behavior. See #24 and #64.

Each artwork upload adds an audit row. The workspace refresh runs independently of Studio. Its activity query scanned every user’s rows to show the last 50 actions for one account. SQLite 022 indexes actor and descending time. This keeps the existing polling, authentication and activity history intact. In an isolated Worker test with 6,000 synthetic rows split across two accounts, the same query fell from 9,000 reads to 50 for one uploader and from 6,001 to zero for an unrelated account.

## 29 December 2026 — Preserve imported typography during personalization

Measure the printed text on the local poster before repairing the artwork. Compare glyph shapes with self-hosted fonts and sample the ink from high-contrast stroke interiors. A flat image contains no font identity. Artists review the approximation and may override it. Keep the reviewed typography on the native text field so the editor, saved design and recipient use the same data. A new edition updates the gallery while older designs retain their original reference.

Imported blank-sheet designs allow 6–96 type units and a minimum height of 3 percent for footer captions. Other designs keep their existing limits. A field may include up to eight bounded per-line style records for differently colored dates, venues or headlines. Keep one plain-text value for editing, event bindings and undo. Explicit formatting overrides the corresponding property across the field. Never accept HTML, CSS strings or font URLs as type settings. The versioned design JSON uses the existing storage and review flow. See #24, #73 and #94.

## Upload guidance in Designer Studio

Show the same guide to every authorized Studio user. Open it over the current workspace so checking file limits or trying lettering leaves the upload, selection and unsaved work in place. Use the importer's named font options for the sample. Keep the examples local to the guide and make no changes to grants, asset access, draft storage or the publication checks. See #24.

## Collection changes in DEV

Allow an independent project’s draft to move among greeting cards, invitations and save-the-dates through Listing and Save draft. The server checks the project revision, source and destination permissions, artwork and matching design document. Collection-linked built-in listings keep their original mapping. A change updates the draft and its project collection together and records it in template history. The gallery reads the approved edition’s collection until the moved draft is published. Restoring an earlier edition as a draft restores its collection too. Use the existing project, edition and history records. See #24.

## DEV review feedback and delegated publication

The owner or an artist explicitly granted **Review and publish** can review submitted templates in DEV. The artist grant sets collection scope and expiry. Check the verified account and active authenticator on each request. The review permission opens the pending submissions in scope, including their current artwork. The owner retains grant management, assignment, version restoration and Trash recovery. The temporary DEV Studio administrator’s self-publication permission stays separate.

A reviewer can post a private comment or return a submission with changes requested. Both actions record the revision reviewed and advance the project revision. Documents attach to the comment in the same transaction. Allow up to three PDF, DOCX or UTF-8 text files of 450 KB each. Check the format, encrypt the bytes with the environment data key, and serve authenticated downloads as attachments. SQLite 023 keeps comments and documents in Cards-owned tables outside public edition data. Existing owner notes remain available where stored.

A reviewer can save edits in the same workbench while the project stays in review. Publish checks the current revision, clearance, editable fields and artwork. A reviewer can publish their own edits. Each approval still creates an immutable public edition. Earlier customer designs resolve their original edition.

See [Designer Studio](../specs/DESIGNER_STUDIO.md#review-comments-and-edits-in-dev), #72 and #24.

## DEV design names

Use the existing authenticated revision preview for name changes to the creator’s published imports. Keep artwork corrections separate. A name list identifies each project, live edition, revision and previous name. The server rebuilds the proposal from the approved draft and rejects any other change. Review and publish the whole list together. Historical editions keep their titles and artwork. See #24.

## 29 December 2026 — Artist designs across the customer site

The owner selected the reviewed artist collection for DEV. Public examples use published editions from the local environment. Match the occasion and format, prefer wedding covers without a printed sample name for the sample couple, and label invitations and save-the-dates separately. An old bookmark opens a current design for the same occasion when possible, otherwise the gallery. Keep original assets for saved work, exports and rollback. The pre-change repository snapshot is on backup/dev-templates-20261229.

### 30 December 2026 — Promote the owner-selected artist collection

The initial promotion left the original listings visible because each environment has separate Studio records. For UAT and production the owner selected the already published DEV collection as the new website default. Ship only the public editions and their verified public artwork as a versioned part of the release. This replaces the earlier plan to repeat the DEV gallery operation in each environment. No private projects, rights notes, user records or privileges move. Studio authorization and publication rules for local projects stay in force.

The release masks the original gallery and prevents new uses of its keys. Saved originals, sent cards, exports, blank designs and environment-local Studio publications remain available. The promoted editions are read-only on the target sites. Changes to this collection require a reviewed release. Keep earlier edition IDs, photo permissions and artwork resolvable when revising the collection. See [release checks](../specs/DESIGNER_STUDIO.md#promote-the-published-artist-collection).

## Direct editing in Designer Studio

Use the shared plain-text controls on the artist’s canvas. A click or tap edits an unlocked text layer. A drag moves a layer. The Inspector and canvas update the same draft. Keep each typing session together in history and restore the approved print on cancellation. Proof remains read-only. During import, allow direct correction of marked text and adjustment of region bounds before creating the draft. These controls use the existing document, validation and approval process. See #24.

## Temporary administration on stable DEV, 30 December 2026

The business owner retains access. A second, independent private setting can give the current Studio tester full DEV administration through the existing expiry. The tester verifies their own authenticator and can manage promotions, discounts, sending pauses, developer and artist access, assignments, publication and template recovery. The deployment grants no operator role. The exception applies only to stable DEV, including when DEV and UAT share a sign-in provider.

This owner-approved exception to the Studio restriction in #72 requires both the original verified issuer and account grant and a separate private DCB_DEV_ADMIN_GRANT on the stable DEV Worker. The second value contains the original expiry in whole Unix seconds, a colon and the exact server-issued account ID from Profile. Never commit either value. A mismatch, renewed expiry, missing setting or different origin prevents elevation. The original millisecond expiry remains authoritative. Remove the second setting to return to Studio access immediately.

Recheck current identity, MFA, grant and expiry for protected actions. Record the actual administrator as the actor. Temporary administrators cannot grant access to themselves, alter the owner identity or issue developer or artist access beyond their term. The owner keeps independent access. Preview, TEST and PROD ignore this grant.

## 31 December 2026 — Template resolution

For #24 and #94, keep the poster and the motion frames at independent resolutions. The earlier ten-sheet layout still applies to small sources and existing editions. For larger imports, add an optional `grid: "2x2"` to the sequence. The repaired and intact tracks share the layout. Validate the exact sheet count for each track. Four frames per 2,400-pixel sheet allow up to 1,200 pixels per side and 50 sheets for 200 frames. The browser divides its existing 15 MB encoding budget across each track. The server retains its individual image limits, ownership checks, rate limits and owner review. Decode the current sheet and two ahead during playback. No database migration or video upload endpoint is involved.

The promoted release also includes content-addressed display copies of the 47 stills and 85 animations with matching large originals. Re-encode approved stills to WebP. For those 85 public editions only, package silent H.264 derivatives at the reviewed frame counts and times. The player selects by edition and first sheet of the chosen track. For editable artwork, a separate derivative uses the reviewed repaired pixels in each marked area, including linked opening labels. Never select the intact version for a repaired track. A missing or unplayable clip falls back to the same track's sheets. Editors, reduced motion, print, private proofs and offline exports retain their existing artwork paths and permissions. Preserve every original ID and released asset.

Keep raw source files, audio, metadata and private Studio material outside the release. Verify content hashes and review both versions of every changed track before promotion. See the [resolution checks](../qa/template-quality.md).
