import { hasAdminAccess } from "./domain/admin.mjs";
import { createHash, randomUUID } from "node:crypto";
import { fail } from "./domain/events.mjs";
import { collectionKeys, originals, starter, validateBlueprint } from "../src/modules/design/artist.ts";

// Rebuild the exact set under the same write lock as edits, reviews and grants.
// Only the server can supply original designs or choose project revisions.
export function assignTemplates(repo, session, issuer, input) {
  if (!hasAdminAccess(session) || !session.adminMfa) fail(403, "Administrator access required to assign templates.");
  const { assignee, scopes, action, preview } = input;
  if (typeof assignee !== "string" || !Array.isArray(scopes) || !scopes.length ||
      new Set(scopes).size !== scopes.length || !scopes.every(k => collectionKeys.includes(k)))
    fail(422, "Choose an artist and their collections.");
  const grant = repo.one(
    "SELECT g.* FROM designer_grants g JOIN auth_subjects a ON a.host_id=g.host_id AND a.subject=g.subject AND a.issuer=g.issuer WHERE g.host_id=? AND g.issuer=?",
    assignee, issuer,
  );
  if (!grant || grant.revoked_at || !(Date.parse(grant.expires_at) > repo.clock().getTime()) ||
      !scopes.every(k => JSON.parse(grant.scopes).includes(k)))
    fail(422, "Refresh the artist’s access before assigning templates.");
  const rows = repo.all("SELECT id,kind,original,stage,revision,assignee,archived FROM template_projects ORDER BY id");
  const managed = new Set();
  // A named suite may reuse artwork across multiple editable formats.
  // Count complete listings, never pages, layers or editable text fields.
  const designs = new Set();
  const templateIds = new Set();
  const byOriginal = new Map();
  for (const kind of scopes) {
    for (const item of originals(kind)) byOriginal.set(kind + "/" + item.id, item);
  }
  function include(item, projectId) {
    const id = item?.id ?? projectId;
    templateIds.add(id);
    designs.add(item?.artwork || id);
  }
  const existing = [];
  const fresh = [];
  let assigned = 0, other = 0, locked = 0;
  for (const row of rows) {
    if (!scopes.includes(row.kind)) continue;
    if (row.original) managed.add(row.kind + "/" + row.original);
    if (row.archived || row.stage === "review") locked++;
    else if (row.assignee === assignee) assigned++;
    else if (row.assignee) other++;
    else {
      existing.push(row);
      include(byOriginal.get(row.kind + "/" + row.original), row.id);
    }
  }
  for (const kind of scopes) {
    for (const item of originals(kind)) {
      if (!repo.artistRelease && !managed.has(kind + "/" + item.id)) {
        fresh.push({ kind, item });
        include(item);
      }
    }
  }
  const count = existing.length + fresh.length;
  const token = createHash("sha256").update(JSON.stringify([
    assignee, grant.subject, grant.granted_at, grant.expires_at, grant.scopes, scopes,
    existing.map(row => [row.id, row.revision]), fresh.map(({kind, item}) => [kind, item.id]),
  ])).digest("hex");
  const summary = { count, designs: designs.size, templateIds: templateIds.size, existing: existing.length, originals: fresh.length, assigned, other, locked };
  if (action === "preview-assignment") return { ...summary, preview: token };
  if (action !== "assign-templates" || token !== preview)
    fail(409, "The library or grant changed. Preview this assignment again.");
  if (!count) return summary;

  const actor = session.host.id, now = repo.now();
  const changes = [];
  // Bounded multi-row statements keep the SQLite Worker below its parameter limit.
  for (let i = 0; i < fresh.length; i += 14) {
    const batch = fresh.slice(i, i + 14);
    const values = batch.flatMap(({kind, item}) => {
      const id = randomUUID();
      const draft = validateBlueprint(starter(kind, item));
      changes.push([id, 1]);
      return [id, kind, item.id, actor, assignee, JSON.stringify(draft), now];
    });
    repo.run("INSERT INTO template_projects(id,kind,original,creator,assignee,stage,revision,draft,feedback,updated_at) VALUES " +
      batch.map(() => "(?,?,?,?,?,'draft',1,?,'',?)").join(","), ...values);
  }
  for (let i = 0; i < existing.length; i += 90) {
    const batch = existing.slice(i, i + 90);
    const updated = repo.run(
      "UPDATE template_projects SET assignee=?,updated_at=?,revision=revision+1 WHERE assignee IS NULL AND archived=0 AND stage<>'review' AND id IN (" +
      batch.map(() => "?").join(",") + ")", assignee, now, ...batch.map(row => row.id));
    if (updated.changes !== batch.length) fail(409, "Refresh and retry this assignment.");
    for (const row of batch) changes.push([row.id, row.revision + 1]);
  }
  for (let i = 0; i < changes.length; i += 16) {
    const batch = changes.slice(i, i + 16);
    repo.run("INSERT INTO template_history VALUES " + batch.map(() => "(?,?,?,?,?,?)").join(","),
      ...batch.flatMap(([id, revision]) => [randomUUID(), actor, id, "bulk assign", revision, now]));
  }
  repo.audit(actor, "Designer Studio bulk assignment · " + assignee + " · " + count + " · " + scopes.join(","));
  return summary;
}
