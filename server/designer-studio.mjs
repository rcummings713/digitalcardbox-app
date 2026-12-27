import { assignTemplates } from "./template-assignment.mjs";
import { randomUUID } from "node:crypto";
import { fail, keys, checkCardText } from "./domain/events.mjs";
import { studioImageBytes } from "./studio-upload.mjs";
import { collectionKeys, originals, validateBlueprint } from "../src/modules/design/artist.ts";

const uuid = /^[a-f0-9-]{36}$/;
const active = (repo, grant) =>
  grant && !grant.revoked_at && Date.parse(grant.expires_at) > repo.clock().getTime();
export function artistScopes(repo, host, issuer, subject) {
  const grant = repo.one(
    "SELECT * FROM designer_grants WHERE host_id=? AND issuer=? AND subject=?",
    host,
    issuer,
    subject,
  );
  return active(repo, grant) ? JSON.parse(grant.scopes) : [];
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
function grantArtist(repo, actor, input, issuer, ownerSubject) {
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
    repo.run("DELETE FROM designer_grants WHERE host_id=?", accountId);
    repo.run(
      "INSERT INTO designer_grants VALUES(?,?,?,?,?,?,NULL,?)",
      accountId,
      issuer,
      link.subject,
      actor,
      repo.now(),
      new Date(expiresAt).toISOString(),
      JSON.stringify(scopes),
    );
  }
  recordChange(repo, actor, accountId, action, 0);
}
function visible(session, row) {
  return (
    session.adminRole === "owner" ||
    (row.assignee === session.host.id &&
      (row.creator === session.host.id ? session.artistScopes : session.assignedScopes).includes(row.kind))
  );
}
function workspace(repo, session) {
  const owner = session.adminRole === "owner";
  const rows = owner
    ? repo.all("SELECT * FROM template_projects ORDER BY updated_at DESC")
    : repo.all("SELECT * FROM template_projects WHERE assignee=? ORDER BY updated_at DESC", session.host.id);
  return {
    scopes: owner ? collectionKeys : session.artistScopes,
    projects: rows
      .filter((row) => visible(session, row))
      .map((row) => ({ ...row, draft: JSON.parse(row.draft) })),
    grants: owner
      ? repo
          .all(
            "SELECT g.host_id,g.expires_at,g.revoked_at,g.scopes,h.email FROM designer_grants g JOIN hosts h ON h.id=g.host_id ORDER BY g.granted_at DESC",
          )
          .map((row) => ({ ...row, active: active(repo, row), scopes: JSON.parse(row.scopes) }))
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
  return [...new Set(draft.layers.filter((l) => l.shape === "image").map((l) => l.asset))];
}
function assignedArtwork(repo, session, id) {
  return repo
    .all("SELECT * FROM template_projects WHERE assignee=?", session.host.id)
    .some((row) => visible(session, row) && usedAssets(JSON.parse(row.draft)).includes(id));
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
        session.adminRole !== "owner" &&
        !assignedArtwork(repo, session, id))
    )
      fail(422, "Use an image from your uploads or this template.");
  }
}
function changeProject(repo, session, input) {
  const actor = session.host.id,
    owner = session.adminRole === "owner";
  const { id, revision, action } = input;
  if (action === "create") {
    const draft = blueprint(input.draft);
    if (!owner && (!session.artistScopes.includes(draft.kind) || input.original))
      fail(403, "Only the owner can replace an existing gallery design.");
    const original = input.original ?? null;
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
      owner ? null : actor,
      JSON.stringify(draft),
      repo.now(),
    );
    recordChange(repo, actor, key, "create", 1);
    return key;
  }
  if (!uuid.test(id) || typeof id !== "string") fail(422, "Choose a template.");
  const row = repo.one("SELECT * FROM template_projects WHERE id=?", id);
  if (!row || !visible(session, row)) fail(404, "Template unavailable.");
  if (revision !== row.revision) fail(409, "This version changed. Reload the library before continuing.");
  if (!owner && !["save", "submit", "delete"].includes(action))
    fail(403, "Only the owner can perform this action.");
  let { draft, stage, feedback, assignee, live_id, archived } = row;
  if (action === "delete") {
    if (live_id || stage === "review" || (!owner && (row.creator !== actor || row.original)))
      fail(409, "Only unpublished, unsubmitted drafts can be deleted.");
    const result = repo.run("DELETE FROM template_projects WHERE id=? AND revision=?", id, revision);
    if (!result.changes) fail(409, "Reload the changed template.");
    recordChange(repo, actor, id, action, revision + 1);
    return null;
  }
  if (action === "assign") {
    assignee = input.assignee || null;
    if (assignee) {
      if (typeof assignee !== "string") fail(422, "Choose a designer.");
      const grant = repo.one("SELECT * FROM designer_grants WHERE host_id=?", assignee);
      if (!active(repo, grant) || !JSON.parse(grant.scopes).includes(row.kind))
        fail(422, "Choose an active designer for this collection.");
    }
  } else if (action === "save" || action === "submit") {
    if (stage === "review") fail(409, "This revision is under review.");
    const next = blueprint(input.draft, action === "submit");
    if (next.kind !== row.kind) fail(422, "A collection cannot change after creation.");
    checkAssets(repo, next, row, session);
    draft = JSON.stringify(next);
    stage = action === "submit" ? "review" : "draft";
  } else if (action === "changes") {
    if (
      stage !== "review" ||
      typeof input.feedback !== "string" ||
      !input.feedback.trim() ||
      input.feedback.length > 1000
    )
      fail(422, "Add review feedback (up to 1,000 characters).");
    feedback = input.feedback.trim();
    stage = "changes";
  } else if (action === "publish") {
    if (stage !== "review") fail(409, "Review a submitted version first.");
    const approved = blueprint(JSON.parse(draft), true);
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
    stage = "draft";
    feedback = "";
  } else if (action === "archive" || action === "unarchive") {
    if (!live_id && !row.original) fail(409, "No published version to archive.");
    archived = Number(action === "archive");
  } else fail(422, "Unknown template action.");
  const result = repo.run(
    "UPDATE template_projects SET draft=?,stage=?,feedback=?,assignee=?,live_id=?,archived=?,updated_at=?,revision=revision+1 WHERE id=? AND revision=?",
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
  recordChange(repo, actor, id, action, revision + 1);
  return id;
}
// Historical editions stay addressable for saved, sent and archived designs.
export function requireEdition(repo, design) {
  if (!design?.edition) return;
  const row = repo.one("SELECT content FROM template_editions WHERE id=?", design.edition);
  const source = row && JSON.parse(row.content);
  if (
    !source ||
    source.kind !== (design.variant || design.kind) ||
    source.design.template !== design.template
  )
    fail(422, "Choose a published version from the matching collection.");
}
function released(row) {
  const { rights, source, cleared, ...info } = JSON.parse(row.content);
  return {
    ...info,
    id: row.id,
    project: row.project,
    edition_no: row.edition_no,
    layers: info.layers
      .filter((l) => !l.hidden)
      .map(({ label, group, locked, ...layer }) => ({ ...layer, label: layer.shape })),
    design: { ...info.design, blocks: info.design.blocks.filter((b) => !b.hidden), edition: row.id },
  };
}
export function publicTemplates(repo, path, send, image) {
  if (path === "/api/templates") {
    const rows = repo.all(
      "SELECT p.kind,p.original,p.archived,e.id,e.project,e.content,e.edition_no FROM template_projects p LEFT JOIN template_editions e ON p.live_id=e.id WHERE p.live_id IS NOT NULL OR p.archived=1 ORDER BY p.updated_at DESC",
    );
    send(200, {
      editions: rows.filter((r) => r.id && !r.archived).map(released),
      replaced: rows.filter((r) => r.original).map((r) => r.kind + "/" + r.original),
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
    const row = repo.one("SELECT * FROM template_editions WHERE id=?", match[2]);
    if (!row) fail(404, "Published edition unavailable.");
    send(200, released(row));
  }
  return true;
}
export function studioPath(path) {
  return path === "/api/admin/studio" || /^\/api\/admin\/studio\/(art|versions)\/[a-f0-9-]{36}$/.test(path);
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
  refreshDesigner,
  issuer,
  ownerSubject,
  production,
}) {
  const currentArtist = () => {
    const current = refreshDesigner();
    if (!current.adminMfa || (current.adminRole !== "owner" && !current.artistScopes?.length))
      fail(403, "Designer access required.");
    return current;
  };
  const current = currentArtist();
  if (method === "GET") {
    const id = path.split("/").pop();
    if (path.includes("/art/")) {
      const asset = repo.one("SELECT * FROM template_assets WHERE id=?", id);
      if (
        !asset ||
        (!asset.released &&
          current.adminRole !== "owner" &&
          asset.creator !== session.host.id &&
          !assignedArtwork(repo, current, id))
      )
        fail(404, "Artwork unavailable.");
      image(repo.readArtwork(asset.image));
    } else if (path.includes("/versions/")) {
      if (current.adminRole !== "owner") fail(403, "Owner access required.");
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
    } else send(200, workspace(repo, current));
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
    "image",
    "draft",
    "id",
    "revision",
    "assignee",
    "original",
    "feedback",
    "preview",
    "edition",
  ]);
  if (["preview-assignment", "assign-templates"].includes(input.action)) {
    const summary = repo.transaction(() => assignTemplates(repo, currentArtist(), issuer, input));
    send(200, summary);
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
        const actor = currentArtist().host.id;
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
      if (actor.adminRole !== "owner") fail(403, "Only the owner can manage artists.");
      grantArtist(repo, actor.host.id, input, issuer, ownerSubject);
      return null;
    }
    return changeProject(repo, actor, input);
  });
  send(200, { id, ...workspace(repo, currentArtist()) });
  return true;
}
