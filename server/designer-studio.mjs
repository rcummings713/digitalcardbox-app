import { hasAdminAccess } from "./domain/admin.mjs";
import { analyzeImport } from "./template-import.mjs";
import { maxStudioImageBytes, templatePhoto } from "../src/modules/design/contracts.ts";
import { assignTemplates } from "./template-assignment.mjs";
import { createHash, randomUUID } from "node:crypto";
import { fail, keys, checkCardText } from "./domain/events.mjs";
import { recordReviewNote, reviewNotes } from "./template-review.mjs";
import { studioImageBytes } from "./studio-upload.mjs";
import { artworkAssets, collectionKeys, originals, starter, validateBlueprint } from "../src/modules/design/artist.ts";

const uuid = /^[a-f0-9-]{36}$/;
const active = (repo, grant) =>
  grant && !grant.revoked_at && Date.parse(grant.expires_at) > repo.clock().getTime();
// Existing grants contain just collection names. Only the owner can issue the
// reserved capabilities. They are filtered out of the collection list.
function permissions(entries) {
  return {
    scopes: entries.filter(value => collectionKeys.includes(value)),
    canHide: entries.includes("allow:hide"),
    canDelete: entries.includes("allow:delete"),
    ...(entries.includes("allow:review") ? { canReview: true } : {}),
  };
}
export function artistAccess(repo, host, issuer, subject) {
  const grant = repo.one(
    "SELECT * FROM designer_grants WHERE host_id=? AND issuer=? AND subject=?",
    host,
    issuer,
    subject,
  );
  return active(repo, grant)
    ? { ...permissions(JSON.parse(grant.scopes)), expiresAt: grant.expires_at }
    : permissions([]);
}
function recordChange(repo, actor, project, action, revision) {
  repo.run(
    "INSERT INTO template_history VALUES(?,?,?,?,?,?)",
    randomUUID(),
    actor,
    project,
    action,
    revision,
    repo.now(),
  );
  repo.audit(actor, "Designer Studio " + action + " · " + project + " · " + revision);
}
function grantArtist(repo, actor, input, issuer, ownerSubject, reviewEnabled) {
  const { accountId, action, scopes, expectedEmail, expiresAt } = input;
  if (typeof accountId !== "string" || !/^(visitor-)?[a-f0-9-]{36}$/.test(accountId))
    fail(422, "Choose a verified account.");
  if (action === "revoke") {
    repo.run("UPDATE designer_grants SET revoked_at=? WHERE host_id=?", repo.now(), accountId);
  } else {
    const link = repo.one(
      "SELECT a.*,h.email FROM auth_subjects a JOIN hosts h ON h.id=a.host_id WHERE a.host_id=? AND a.issuer=?",
      accountId,
      issuer,
    );
    if (
      !link ||
      link.subject === ownerSubject ||
      typeof expectedEmail !== "string" ||
      link.email.toLowerCase() !== expectedEmail.trim().toLowerCase()
    )
      fail(422, "Match the verified email and account ID of another account.");
    const duration = Date.parse(expiresAt) - repo.clock().getTime();
    if (
      !(duration > 0 && duration <= 366 * 86400000) ||
      !Array.isArray(scopes) ||
      !scopes.length ||
      scopes.length > 3 ||
      !scopes.every((kind) => collectionKeys.includes(kind))
    )
      fail(422, "Choose collections and an expiry within one year.");
    if (new Set(scopes).size !== scopes.length ||
        [input.canHide, input.canDelete, input.canReview].some(value => value !== undefined && typeof value !== "boolean") ||
        (input.canReview && !reviewEnabled))
      fail(422, "Choose valid artist permissions.");
    const granted = [...scopes];
    if (input.canHide) granted.push("allow:hide");
    if (input.canDelete) granted.push("allow:delete");
    if (input.canReview) granted.push("allow:review");
    repo.run("DELETE FROM designer_grants WHERE host_id=?", accountId);
    repo.run(
      "INSERT INTO designer_grants VALUES(?,?,?,?,?,?,NULL,?)",
      accountId,
      issuer,
      link.subject,
      actor,
      repo.now(),
      new Date(expiresAt).toISOString(),
      JSON.stringify(granted),
    );
  }
  recordChange(repo, actor, accountId, action === "grant"
    ? "grant · " + scopes.join(", ") + " · hide " + (input.canHide ? "on" : "off") + " · delete " + (input.canDelete ? "on" : "off") + " · review " + (input.canReview ? "on" : "off")
    : action, 0);
}
// A trash entry is also archived, so earlier gallery readers keep it hidden.
// Only the current revision determines membership. Restoration advances it.
const projectQuery = "SELECT p.*, CASE WHEN t.id IS NULL THEN 0 ELSE 1 END AS trashed FROM template_projects p LEFT JOIN template_history t ON t.project=p.id AND t.revision=p.revision AND t.action='trash'";
function projectScopes(session, row) {
  return row.creator === session.host.id ? session.artistScopes : session.assignedScopes;
}
function editableProject(session, row) {
  if (row.trashed) return hasAdminAccess(session);
  return (
    hasAdminAccess(session) ||
    (row.assignee === session.host.id && projectScopes(session, row).includes(row.kind))
  );
}
function canReview(session, row) {
  return session.reviewEnabled && !row.trashed && row.stage === "review" &&
    (hasAdminAccess(session) || session.reviewScopes.includes(row.kind));
}
function visible(session, row) {
  return editableProject(session, row) || canReview(session, row);
}
function workspace(repo, session) {
  const owner = hasAdminAccess(session);
  const rows = owner
    ? repo.all(projectQuery + " ORDER BY p.updated_at DESC")
    : session.reviewScopes.length
      ? repo.all(projectQuery + " WHERE p.assignee=? OR (p.stage='review' AND p.kind IN (" +
          session.reviewScopes.map(() => "?").join(",") + ")) ORDER BY p.updated_at DESC", session.host.id, ...session.reviewScopes)
      : repo.all(projectQuery + " WHERE p.assignee=? ORDER BY p.updated_at DESC", session.host.id);
  return {
    scopes: owner ? collectionKeys : session.artistScopes,
    originalsRetired: !!repo.artistRelease,
    removal: session.removal,
    reviewEnabled: session.reviewEnabled,
    projects: rows
      .filter((row) => visible(session, row))
      .map((row) => ({ ...row, draft: JSON.parse(row.draft),
        canReview: canReview(session, row), reviewOnly: !editableProject(session, row),
      })),
    grants: owner
      ? repo
          .all(
            "SELECT g.host_id,g.expires_at,g.revoked_at,g.scopes,h.email FROM designer_grants g JOIN hosts h ON h.id=g.host_id ORDER BY g.granted_at DESC",
          )
          .map((row) => ({ ...row, active: active(repo, row), ...permissions(JSON.parse(row.scopes)) }))
      : [],
    history: owner
      ? repo.all(
          "SELECT t.*,h.email FROM template_history t JOIN hosts h ON h.id=t.actor ORDER BY recorded_at DESC LIMIT 150",
        )
      : [],
  };
}
function blueprint(value, submit = false) {
  try {
    const plan = validateBlueprint(value, submit);
    if (submit) checkCardText(plan.design);
    return plan;
  } catch (error) {
    fail(422, error.message);
  }
}
function usedAssets(draft) {
  return [...new Set(draft.layers.flatMap(artworkAssets))];
}
function assignedArtwork(repo, session, id) {
  return repo
    .all("SELECT * FROM template_projects WHERE assignee=?", session.host.id)
    .some((row) => editableProject(session, row) && usedAssets(JSON.parse(row.draft)).includes(id));
}
function reviewArtwork(repo, session, id) {
  return session.reviewScopes.length > 0 && repo.all(
    "SELECT * FROM template_projects WHERE stage='review' AND kind IN (" +
      session.reviewScopes.map(() => "?").join(",") + ")", ...session.reviewScopes,
  ).some(row => usedAssets(JSON.parse(row.draft)).includes(id));
}
function checkAssets(repo, draft, current, session) {
  const existing = current ? usedAssets(JSON.parse(current.draft)) : [];
  for (const id of usedAssets(draft)) {
    const asset = repo.one("SELECT creator,released FROM template_assets WHERE id=?", id);
    if (
      !asset ||
      (!asset.released &&
        asset.creator !== session.host.id &&
        !existing.includes(id) &&
        !hasAdminAccess(session) &&
        !assignedArtwork(repo, session, id))
    )
      fail(422, "Use an image from your uploads or this template.");
  }
}
function ownTestProject(session, row) {
  return session.adminRole === "studio-admin" && row.creator === session.host.id &&
    row.assignee === session.host.id && !row.original && !row.trashed;
}

// Only the gallery transaction can create/archive a built-in on the tester's behalf.
// This argument never comes from a request body.
function changeProject(repo, session, input, { archiveOriginal = false, allowCollectionEdit = false } = {}) {
  const actor = session.host.id,
    owner = hasAdminAccess(session);
  const { id, revision } = input;
  const action = input.action === "delete" ? "trash" : input.action;
  if (action === "create") {
    const draft = blueprint(input.draft);
    if (!owner && (!session.artistScopes.includes(draft.kind) || (input.original && !archiveOriginal)))
      fail(403, "Only the owner can replace an existing gallery design.");
    const original = input.original ?? null;
    if (repo.artistRelease && (original || draft.design.template !== "blank"))
      fail(422, "Choose a current design or start from a blank template.");
    if (
      original !== null &&
      (!originals(draft.kind).some((item) => item.id === original) || draft.design.template !== original)
    )
      fail(422, "Choose an original design from the same collection.");
    if (
      original &&
      repo.one("SELECT id FROM template_projects WHERE kind=? AND original=?", draft.kind, original)
    )
      fail(409, "This original is already managed. Open its existing project.");
    checkAssets(repo, draft, null, session);
    const key = randomUUID();
    repo.run(
      "INSERT INTO template_projects(id,kind,original,creator,assignee,stage,revision,draft,feedback,updated_at) VALUES(?,?,?,?,?,'draft',1,?,'',?)",
      key,
      draft.kind,
      original,
      actor,
      owner || archiveOriginal ? null : actor,
      JSON.stringify(draft),
      repo.now(),
    );
    recordChange(repo, actor, key, "create", 1);
    return key;
  }
  if (!uuid.test(id) || typeof id !== "string") fail(422, "Choose a template.");
  const row = repo.one(projectQuery + " WHERE p.id=?", id);
  const hideBuiltIn = archiveOriginal && row?.original && action === "archive" && !row.trashed;
  if (!row || (!visible(session, row) && !hideBuiltIn)) fail(404, "Template unavailable.");
  if (revision !== row.revision) fail(409, "This version changed. Reload the library before continuing.");
  const scoped = session.removal?.scopes.includes(row.kind);
  const reviewAction = ["comment", "changes", "review-save", "publish"].includes(action) && canReview(session, row);
  if (!editableProject(session, row) && !hideBuiltIn && !reviewAction)
    fail(403, "Only the assigned artist or owner can manage this project.");
  const testAction = ownTestProject(session, row) && ["publish", "archive", "unarchive"].includes(action);
  if (!owner && !hideBuiltIn && !testAction && !reviewAction && !["save", "submit"].includes(action) &&
      !(scoped && action === "archive" && session.removal.canHide) &&
      !(scoped && action === "trash" && session.removal.canDelete))
    fail(403, "The owner has not granted this permission.");
  if (row.trashed && action !== "recover") fail(409, "Recover this template from Trash first.");
  if (action === "recover" && !row.trashed) fail(409, "This template is not in Trash.");
  if (["archive", "unarchive", "trash"].includes(action) && row.stage === "review")
    fail(409, "Finish the review before removing this template.");
  let { kind, draft, stage, feedback, assignee, live_id, archived } = row;
  if (action === "assign") {
    assignee = input.assignee || null;
    if (assignee) {
      if (typeof assignee !== "string") fail(422, "Choose a designer.");
      const grant = repo.one("SELECT * FROM designer_grants WHERE host_id=?", assignee);
      if (!active(repo, grant) || !JSON.parse(grant.scopes).includes(row.kind))
        fail(422, "Choose an active designer for this collection.");
    }
  } else if (["save", "submit", "review-save"].includes(action)) {
    if (action === "review-save" ? !reviewAction : stage === "review")
      fail(409, "Reload the template to edit the current revision.");
    const next = blueprint(input.draft, action === "submit");
    if (next.kind !== kind) {
      if (action === "review-save") fail(422, "Return the template to change its collection.");
      if (!allowCollectionEdit || row.original) fail(422, "This template's collection is fixed.");
      if (action === "submit") fail(409, "Save the collection change before submitting for review.");
      if (!owner && !projectScopes(session, row).includes(next.kind))
        fail(403, "Your grant does not include the destination collection.");
      kind = next.kind;
    }
    checkAssets(repo, next, row, session);
    draft = JSON.stringify(next);
    stage = action === "save" ? "draft" : "review";
  } else if (action === "comment" || action === "changes") {
    if (reviewAction) {
      recordReviewNote(repo, row, actor, action, input.feedback, input.attachments);
    } else {
      if (action === "comment" || input.attachments !== undefined || stage !== "review" ||
          typeof input.feedback !== "string" || !input.feedback.trim() || input.feedback.length > 1000)
        fail(422, "Add review feedback (up to 1,000 characters).");
      feedback = input.feedback.trim();
    }
    if (action === "changes") stage = "changes";
  } else if (action === "publish") {
    if (stage !== "review") fail(409, "Review a submitted version first.");
    const approved = blueprint(JSON.parse(draft), true);
    if (!owner && !reviewAction) {
      for (const asset of usedAssets(approved)) {
        const image = repo.one("SELECT creator,released FROM template_assets WHERE id=?", asset);
        if (!image || (!image.released && image.creator !== actor))
          fail(403, "Only the owner can publish artwork uploaded by another account.");
      }
    }
    const version = repo.one("SELECT count(*) AS n FROM template_editions WHERE project=?", id).n + 1;
    live_id = randomUUID();
    repo.run(
      "INSERT INTO template_editions VALUES(?,?,?,?,?,?)",
      live_id,
      id,
      version,
      draft,
      actor,
      repo.now(),
    );
    for (const asset of usedAssets({ ...approved, layers: approved.layers.filter((l) => !l.hidden) }))
      repo.run("UPDATE template_assets SET released=1 WHERE id=?", asset);
    stage = "published";
    archived = 0;
    feedback = "";
  } else if (action === "restore") {
    if (typeof input.edition !== "string" || stage === "review")
      fail(409, "Return the pending review first.");
    const previous = repo.one(
      "SELECT content FROM template_editions WHERE project=? AND id=?",
      id,
      input.edition,
    );
    if (!previous) fail(404, "Version not found.");
    draft = previous.content;
    kind = JSON.parse(draft).kind;
    stage = "draft";
    feedback = "";
  } else if (action === "trash") {
    archived = 1;
    assignee = null;
  } else if (action === "recover") {
    // Recover into the owner's private library. Returning live work to the
    // gallery always requires a second, explicit owner decision.
    archived = Number(Boolean(live_id || row.original));
  } else if (action === "archive" || action === "unarchive") {
    if (!live_id && !row.original) fail(409, "No published version to archive.");
    archived = Number(action === "archive");
  } else fail(422, "Unknown template action.");
  if (kind !== row.kind && assignee && assignee !== row.creator) {
    const grant = repo.one("SELECT * FROM designer_grants WHERE host_id=?", assignee);
    if (!active(repo, grant) || !JSON.parse(grant.scopes).includes(kind))
      fail(422, "Change the assignment first or grant this artist access to the destination collection.");
  }
  const result = repo.run(
    "UPDATE template_projects SET kind=?,draft=?,stage=?,feedback=?,assignee=?,live_id=?,archived=?,updated_at=?,revision=revision+1 WHERE id=? AND revision=?",
    kind,
    draft,
    stage,
    feedback,
    assignee,
    live_id,
    archived,
    repo.now(),
    id,
    revision,
  );
  if (!result.changes) fail(409, "Reload the changed template.");
  recordChange(repo, actor, id, kind === row.kind ? action : `${action} · collection ${row.kind} → ${kind}`, revision + 1);
  return id;
}
// DEV only. Keep the old gallery online until the exact reviewed set is ready.
// Every change follows the normal Studio revision, rights, asset and audit checks.
function refreshCatalog(repo, session, input) {
  const { selection, action, preview } = input;
  if (!Array.isArray(selection) || !selection.length || selection.length > 200 ||
      !selection.every(p => typeof p?.id === "string" && uuid.test(p.id) && Number.isInteger(p.revision)) ||
      new Set(selection.map(p => p.id)).size !== selection.length)
    fail(422, "Select up to 200 different reviewed imports.");
  const projects = repo.all("SELECT id,kind,original,creator,assignee,archived,stage,revision,live_id FROM template_projects ORDER BY id");
  const byId = new Map(projects.map(p => [p.id,p]));
  const byOriginal = new Map(projects.filter(p => p.original).map(p => [p.kind + "/" + p.original,p]));
  const chosen = selection.map(({id,revision}) => {
    const p = byId.get(id);
    if (!p || p.creator !== session.host.id || p.revision !== revision || p.stage !== "review" ||
        p.original || p.live_id || p.archived ||
        (hasAdminAccess(session) ? p.assignee : !ownTestProject(session, p)))
      fail(409, "Review your current imports before publishing.");
    const draft = JSON.parse(repo.one("SELECT draft FROM template_projects WHERE id=?", id).draft);
    if (!draft.importDigest) fail(422, "Select imported designs only.");
    return { id, revision, kind:p.kind, digest:draft.importDigest };
  });
  if (!collectionKeys.every(kind => chosen.some(p => p.kind === kind)) ||
      new Set(chosen.map(p => p.digest)).size !== chosen.length)
    fail(422, "Include distinct imports for all three collections.");
  if (projects.some(p => p.live_id && !p.archived))
    fail(409, "A Studio publication is already live. Check the gallery before proceeding.");
  const hide = [];
  for (const kind of collectionKeys) {
    for (const item of originals(kind)) {
      const p = byOriginal.get(kind + "/" + item.id);
      if (p?.archived) continue;
      if (p?.stage === "review") fail(409, "Finish the outstanding original reviews first.");
      hide.push({ kind, item, project:p });
    }
  }
  const token = createHash("sha256").update(JSON.stringify([session.host.id,chosen,
    hide.map(({kind,item,project})=>[kind,item.id,project?.id,project?.revision])])).digest("hex");
  const summary = { hide:hide.length, publish:chosen.length };
  if (action === "preview-dev-gallery") return { ...summary, preview:token };
  if (preview !== token) fail(409, "The gallery changed. Preview this replacement again.");
  for (const {id,revision} of chosen) changeProject(repo,session,{action:"publish",id,revision});
  for (const {kind,item,project} of hide) {
    const id = project?.id ?? changeProject(repo,session,{action:"create",original:item.id,draft:starter(kind,item)},{archiveOriginal:true});
    changeProject(repo,session,{action:"archive",id,revision:project?.revision ?? 1},{archiveOriginal:true});
  }
  return summary;
}

// Reproof an exact set of previously published imports. No re-archiving,
// replacement of other projects or in-place changes to historical editions.
function reviseImports(repo, session, input) {
  const { selection } = input;
  if (!Array.isArray(selection) || !selection.length || selection.length > 200 ||
      !selection.every(s => typeof s?.id === "string" && uuid.test(s.id) && Number.isInteger(s.revision)) ||
      new Set(selection.map(s => s.id)).size !== selection.length)
    fail(422, "Choose different published imports.");
  const next = [];
  const renaming = selection[0].newName !== undefined;
  for (const { id, revision, edition, draft, previousName, newName } of selection) {
    const row = repo.one(projectQuery + " WHERE p.id=?", id);
    if (!row || row.creator !== session.host.id || row.stage !== "published" || row.archived ||
        row.trashed || row.original || !row.live_id || row.live_id !== edition || row.revision !== revision ||
        (hasAdminAccess(session) ? row.assignee : !ownTestProject(session, row)))
      fail(409, "Check the current published versions before updating.");
    const previous = JSON.parse(row.draft);
    // Title batches reuse the approved draft on the server, including private layers.
    if (renaming !== (newName !== undefined) || (renaming && draft !== undefined))
      fail(422, "Review name changes separately from artwork corrections.");
    if (renaming && (previousName !== previous.name || typeof newName !== "string" ||
        newName !== newName.trim() || newName === previous.name))
      fail(409, "Review the current and proposed design names.");
    const checked = blueprint(renaming ? {...previous, name:newName} : draft, true);
    if (renaming && JSON.stringify({...checked, name:previous.name}) !== row.draft)
      fail(409, "Review changes to this design before renaming it.");
    if (!checked.importDigest || checked.design.template !== "blank" ||
        (!renaming && checked.name !== previous.name) ||
        ["kind", "source", "importDigest", "credit", "rights"].some(k => checked[k] !== previous[k]))
      fail(409, "Use the reviewed source, credit and rights for this project.");
    checkAssets(repo, checked, row, session);
    next.push({id, revision, edition, draft: checked});
  }
  const preview = createHash("sha256").update(JSON.stringify([session.host.id, next])).digest("hex");
  const summary = { publish: next.length, hide: 0 };
  if (input.action === "preview-dev-revisions") return { ...summary, preview };
  if (input.preview !== preview) fail(409, "The proofs changed. Review the corrections again.");
  for (const {id, revision, draft} of next) {
    changeProject(repo, session, {action:"submit", id, revision, draft});
    changeProject(repo, session, {action:"publish", id, revision:revision+1});
  }
  return summary;
}

// Historical editions stay addressable for saved, sent and archived designs.
export function requireEdition(repo, design, previous) {
  if (!design) return;
  const kind = design.variant || design.kind;
  // The previous document must come from the authorized saved record.
  const continuing = previous && (previous.variant || previous.kind) === kind &&
    previous.template === design.template && previous.edition === design.edition;
  const selected = design.images?.filter(image => templatePhoto(image.source)) ?? [];
  if (continuing && !selected.length) return;
  if (!design.edition) {
    if (selected.length) fail(422, "Choose a photo from this template.");
    if (repo.artistRelease) {
      if (design.template !== "blank") fail(422, "This template is no longer available. Choose another design.");
      return;
    }
    const hidden = repo.one(
      "SELECT id FROM template_projects WHERE kind=? AND original=? AND archived=1", kind, design.template,
    );
    // Some historical keys were already outside the gallery before Studio
    // archived it. Keep reads and edits of saved work, but refuse new uses.
    const legacy = design.template !== "blank" && !originals(kind).some(item => item.id === design.template);
    const retired = legacy && Number(repo.one(
      "SELECT COUNT(*) AS total FROM template_projects WHERE kind=? AND original IS NOT NULL AND archived=1", kind,
    ).total) >= originals(kind).length;
    if (hidden || retired) fail(422, "This template is no longer available. Choose another design.");
    return;
  }
  const edition = repo.artistRelease?.byId.get(design.edition);
  if (edition) {
    if (edition.kind !== kind || edition.design.template !== design.template)
      fail(422, "Choose an available version from the matching collection.");
    if (selected.some(image => !edition.design.images?.some(photo => photo.source === image.source)))
      fail(422, "Choose a photo from this template.");
    return;
  }
  const row = repo.one(
    "SELECT e.content,p.archived FROM template_editions e JOIN template_projects p ON p.id=e.project WHERE e.id=?",
    design.edition,
  );
  const source = row && JSON.parse(row.content);
  if (!source || (row.archived && !continuing) || source.kind !== kind || source.design.template !== design.template)
    fail(422, "Choose an available version from the matching collection.");
  if (selected.some(image => !source.layers.some(l =>
    !l.hidden && l.customerPhoto && image.source === "template-" + l.asset)))
    fail(422, "Choose a photo from this template.");
}
function released(row) {
  const { rights, source, cleared, importDigest, ...info } = JSON.parse(row.content);
  const photos = info.layers.filter(l => !l.hidden && l.customerPhoto);
  const images = photos.map((l, i) => ({
    id: "image-template-" + i, source: "template-" + l.asset, alt: "Template photo " + (i + 1),
    x: l.x, y: l.y, width: l.width, height: l.height, fit: l.fit || "cover",
    order: l.order, rotation: l.rotation, opacity: l.opacity / 100,
    focusX: l.focusX, focusY: l.focusY, flipX: l.flip, flipY: l.flipY, frame: l.mask,
    brightness: (l.brightness ?? 100) - 100, contrast: (l.contrast ?? 100) - 100,
    saturation: (l.saturation ?? 100) - 100,
    ...(info.kind === "card" ? { panel: l.panel } : {}),
  }));
  return {
    ...info,
    id: row.id,
    project: row.project,
    edition_no: row.edition_no,
    layers: info.layers
      .filter((l) => !l.hidden && !l.customerPhoto)
      .map(({ label, group, locked, ...layer }) => {
        const print = layer.originalPrint;
        if (print) print.areas = print.areas.map(a => {
          const index = photos.findIndex(p => p.id === a.id);
          return index < 0 ? a : { ...a, id: images[index].id };
        });
        return { ...layer, label: layer.shape };
      }),
    design: { ...info.design, ...(images.length ? { images } : {}), blocks: info.design.blocks.filter((b) => !b.hidden), edition: row.id },
  };
}
export function publicTemplates(repo, path, send, image) {
  if (path === "/api/templates") {
    const rows = repo.all(
      "SELECT p.kind,p.original,p.archived,e.id,e.project,e.content,e.edition_no FROM template_projects p LEFT JOIN template_editions e ON p.live_id=e.id WHERE p.live_id IS NOT NULL OR p.archived=1 ORDER BY p.updated_at DESC",
    );
    send(200, {
      editions: [...rows.filter(r => r.id && !r.archived).map(released), ...(repo.artistRelease?.editions ?? [])],
      replaced: repo.artistRelease?.replaced ?? rows.filter(r => r.original).map(r => r.kind + "/" + r.original),
    });
    return true;
  }
  const match = path.match(/^\/api\/templates\/(art|edition)\/([a-f0-9-]{36})$/);
  if (!match) return false;
  if (match[1] === "art") {
    const asset = repo.one("SELECT image FROM template_assets WHERE id=? AND released=1", match[2]);
    if (!asset) fail(404, "Published artwork unavailable.");
    image(repo.readArtwork(asset.image));
  } else {
    const edition = repo.artistRelease?.byId.get(match[2]);
    if (edition) {
      send(200, edition);
      return true;
    }
    const row = repo.one("SELECT * FROM template_editions WHERE id=?", match[2]);
    if (!row) fail(404, "Published edition unavailable.");
    send(200, released(row));
  }
  return true;
}
export function studioPath(path) {
  return path === "/api/admin/studio" || /^\/api\/admin\/studio\/(art|versions|history|review|review-file)\/[a-f0-9-]{36}$/.test(path);
}
export async function designerHttp({
  repo,
  session,
  method,
  path,
  readBody,
  send,
  throttle,
  image,
  download,
  refreshDesigner,
  issuer,
  ownerSubject,
  production,
  developerStudio,
}) {
  const currentArtist = () => {
    const current = refreshDesigner();
    if (!current.adminMfa || (!hasAdminAccess(current) && !current.artistScopes?.length))
      fail(403, "Designer access required.");
    return current;
  };
  const current = currentArtist();
  const canLoadGallery = actor => !!developerStudio && !production &&
    (hasAdminAccess(actor) || actor.adminRole === "studio-admin");
  const devGallery = canLoadGallery(current);
  const collectionEdit = !!developerStudio && !production;
  if (method === "GET") {
    const id = path.split("/").pop();
    if (path.includes("/review/") || path.includes("/review-file/")) {
      if (!current.reviewEnabled) fail(404, "Review unavailable.");
      if (path.includes("/review-file/")) {
        const file = repo.one(`SELECT f.name,n.project FROM template_review_files f
          JOIN template_review_notes n ON n.id=f.note WHERE f.id=?`, id);
        const project = file && repo.one(projectQuery + " WHERE p.id=?", file.project);
        if (!project || !visible(current, project)) fail(404, "Document unavailable.");
        const { ciphertext } = repo.one("SELECT ciphertext FROM template_review_files WHERE id=?", id);
        download(file.name, Buffer.from(repo.decrypt(ciphertext), "base64"));
      } else {
        const project = repo.one(projectQuery + " WHERE p.id=?", id);
        if (!project || !visible(current, project)) fail(404, "Review unavailable.");
        send(200, reviewNotes(repo, id, current.host.id, hasAdminAccess(current)));
      }
    } else if (path.includes("/history/")) {
      const project = repo.one(projectQuery + " WHERE p.id=?", id);
      if (!project || !visible(current, project)) fail(404, "Template unavailable.");
      const events = repo.all(
        "SELECT t.id,t.actor,t.action,t.revision,t.recorded_at,h.email,h.name FROM template_history t JOIN hosts h ON h.id=t.actor WHERE t.project=? ORDER BY t.revision DESC,t.recorded_at DESC,t.id DESC",
        id,
      );
      const ids = usedAssets(JSON.parse(project.draft));
      const images = ids.length ? repo.all(
        "SELECT a.creator AS actor,a.created_at AS recorded_at,h.email,h.name,a.id FROM template_assets a JOIN hosts h ON h.id=a.creator WHERE a.id IN (" +
          ids.map(() => "?").join(",") + ") ORDER BY a.created_at DESC", ...ids
      ) : [];
      // Only an administrator sees account email. Number contributors in first-event
      // order so even accounts with missing or matching names are distinguishable.
      const actors = [...new Set([...events].reverse().concat(images).map(row => row.actor))];
      const describe = row => {
        if (hasAdminAccess(current)) return row.email;
        if (row.actor === current.host.id) return "You";
        const name = row.name && row.name !== "My account" && !row.name.includes("@") ? row.name : "Contributor";
        return name + " · " + (actors.indexOf(row.actor) + 1);
      };
      send(200, {
        events: events.map(row => ({user: describe(row), action:row.action, revision:row.revision, at:row.recorded_at})),
        images: images.map(row => ({user: describe(row), at:row.recorded_at})),
      });
    } else if (path.includes("/art/")) {
      const asset = repo.one("SELECT * FROM template_assets WHERE id=?", id);
      if (
        !asset ||
        (!asset.released &&
          !hasAdminAccess(current) &&
          asset.creator !== session.host.id &&
          !assignedArtwork(repo, current, id) && !reviewArtwork(repo, current, id))
      )
        fail(404, "Artwork unavailable.");
      image(repo.readArtwork(asset.image));
    } else if (path.includes("/versions/")) {
      if (!hasAdminAccess(current)) fail(403, "Administrator access required.");
      send(
        200,
        repo
          .all("SELECT * FROM template_editions WHERE project=? ORDER BY edition_no DESC", id)
          .map((row) => ({
            id: row.id,
            edition_no: row.edition_no,
            approved_at: row.approved_at,
            draft: JSON.parse(row.content),
          })),
      );
    } else send(200, { ...workspace(repo, current), devGallery, collectionEdit });
    return true;
  }
  if (method !== "POST" || path !== "/api/admin/studio") fail(405, "Use the studio form.");
  throttle("designer:" + session.host.id, 90);
  const input = await readBody();
  keys(input, [
    "action",
    "accountId",
    "scopes",
    "expectedEmail",
    "expiresAt",
    "canHide",
    "canDelete",
    "canReview",
    "attachments",
    "image",
    "draft",
    "id",
    "revision",
    "assignee",
    "original",
    "feedback",
    "evidence",
    "preview",
    "edition",
    "selection",
  ]);
  if (["stage-dev-import", "preview-dev-gallery", "replace-dev-gallery",
       "preview-dev-revisions", "publish-dev-revisions"].includes(input.action)) {
    if (!devGallery) fail(403, "DEV gallery administration required.");
    const result = repo.transaction(() => {
      const actor = currentArtist();
      if (!canLoadGallery(actor)) fail(403, "DEV gallery administration required.");
      if (input.action === "preview-dev-revisions" || input.action === "publish-dev-revisions")
        return reviseImports(repo, actor, input);
      if (input.action !== "stage-dev-import") return refreshCatalog(repo, actor, input);
      const draft = blueprint(input.draft, true);
      if (!draft.importDigest) fail(422, "Choose a prepared Studio import.");
      const prior = repo.all("SELECT draft FROM template_projects WHERE original IS NULL");
      if (prior.some(p => JSON.parse(p.draft).importDigest === draft.importDigest))
        fail(409, "This file has a Studio project already. Check the library.");
      const id = changeProject(repo,actor,{action:"create",draft});
      changeProject(repo,actor,{action:"submit",id,revision:1,draft});
      return { id, revision:2 };
    });
    send(200,result);
    return true;
  }
  if (input.action === "analyze-import") {
    const { projects } = workspace(repo, currentArtist());
    send(200, analyzeImport(input.evidence, projects.filter(project => !project.reviewOnly)));
    return true;
  }
  if (["preview-assignment", "assign-templates"].includes(input.action)) {
    const summary = repo.transaction(() => assignTemplates(repo, currentArtist(), issuer, input));
    send(200, summary);
    return true;
  }
  // A DEV request can group small frame sheets within the same byte, request
  // and time limits as a single upload. All files stay private pending approval.
  if (input.action === "upload-dev-sheets") {
    if (!devGallery) fail(403, "DEV gallery administration required.");
    throttle("designer-upload:" + session.host.id, 15);
    if (!Array.isArray(input.image) || !input.image.length || input.image.length > 10 ||
        !Array.isArray(input.selection) || input.selection.length !== input.image.length ||
        !input.selection.every(id => typeof id === "string" && uuid.test(id)))
      fail(422, "Choose one to ten artwork files.");
    const bytes = input.image.map(studioImageBytes);
    if (bytes.reduce((n, b) => n + b.length, 0) > maxStudioImageBytes)
      fail(422, "Keep the combined upload within the artwork limit.");
    // Stable DEV uses inline storage. A retry after a lost response must not
    // leave a second private copy. Bind the package key to both actor and bytes.
    if (repo.artworkStore) fail(409, "Use individual Studio uploads for this store.");
    const ids = repo.transaction(() => {
      const actor = currentArtist();
      if (!canLoadGallery(actor)) fail(403, "DEV gallery administration required.");
      const saved = [];
      for (const [index, image] of bytes.entries()) {
        const hex = createHash("sha256").update(JSON.stringify([actor.host.id, input.selection[index]]))
          .update(image).digest("hex");
        const id = [hex.slice(0,8),hex.slice(8,12),"4"+hex.slice(13,16),"8"+hex.slice(17,20),hex.slice(20,32)].join("-");
        const prior = repo.one("SELECT creator FROM template_assets WHERE id=?", id);
        if (prior && prior.creator !== actor.host.id) fail(409, "Recheck the artwork selection.");
        if (!prior) {
          repo.run("INSERT INTO template_assets VALUES(?,?,?,0,?)", id, actor.host.id, image, repo.now());
          recordChange(repo, actor.host.id, id, "upload", 1);
        }
        saved.push(id);
      }
      return saved;
    });
    send(201, {ids});
    return true;
  }
  if (input.action === "upload") {
    throttle("designer-upload:" + session.host.id, 15);
    if (production && !repo.artworkStore) fail(503, "Template storage is not configured.");
    const bytes = studioImageBytes(input.image);
    const id = randomUUID();
    const stored = await repo.persistArtwork(bytes);
    try {
      repo.transaction(() => {
        const current = currentArtist();
        const actor = current.host.id;
        if (input.id !== undefined) {
          const project = repo.one(projectQuery + " WHERE p.id=?", input.id);
          if (!project || !visible(current, project)) fail(404, "Template unavailable.");
          if (project.trashed || (project.stage === "review" && !canReview(current, project)) ||
              project.revision !== input.revision)
            fail(409, "Reload this project before uploading artwork.");
          recordChange(repo, actor, project.id, "upload artwork", project.revision);
        }
        repo.run("INSERT INTO template_assets VALUES(?,?,?,0,?)", id, actor, stored, repo.now());
        recordChange(repo, actor, id, "upload", 1);
      });
    } catch (error) {
      if (repo.artworkStore) await repo.artworkStore.remove(stored);
      throw error;
    }
    send(201, { id });
    return true;
  }
  const id = repo.transaction(() => {
    const actor = currentArtist();
    if (["grant", "revoke"].includes(input.action)) {
      if (!hasAdminAccess(actor)) fail(403, "Administrator access required to manage artists.");
      if (actor.adminRole === "dev-admin" &&
          (input.accountId === actor.host.id || (input.action === "grant" &&
            Date.parse(input.expiresAt) > Date.parse(actor.studioExpiresAt))))
        fail(422, "Choose another account and an expiry within your DEV administrator term.");
      grantArtist(repo, actor.host.id, input, issuer, ownerSubject, actor.reviewEnabled);
      return null;
    }
    return changeProject(repo, actor, input, { allowCollectionEdit: collectionEdit });
  });
  send(200, { id, ...workspace(repo, currentArtist()), devGallery, collectionEdit });
  return true;
}
