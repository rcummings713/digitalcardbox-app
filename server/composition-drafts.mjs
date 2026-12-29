import { requireEdition } from "./designer-studio.mjs";
import { validateDesign } from "../src/modules/design/contracts.ts";
import { checkCardText, checkTextLimit, fail } from "./domain/events.mjs";
import { textLimits } from "../src/modules/limits.ts";

const scopes = new Set(["card", "invitation", "save-the-date"]);
const validId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

export class CompositionDrafts {
  constructor(repo) {
    this.repo = repo;
  }

  list(hostId) {
    return this.repo.all(
      "SELECT id,scope,ciphertext,saved_at FROM composition_drafts WHERE host_id=? ORDER BY saved_at DESC",
      hostId,
    ).map(row => ({
      id: row.id,
      scope: row.scope,
      ...decode(this.repo.decrypt(row.ciphertext)),
      savedAt: Number(row.saved_at),
    }));
  }

  save(hostId, id, input) {
    if (!validId.test(id) || !scopes.has(input?.scope))
      fail(422, "Choose a valid draft.");
    const kind = input.scope === "card" ? "card" : "invitation";
    let design;
    try {
      design = validateDesign(input.design, kind);
      if ((design.variant || kind) !== input.scope) throw Error();
    } catch {
      fail(422, "This design cannot be saved.");
    }
    const name = input.name === undefined ? undefined : draftName(input.name);
    const savedAt = Date.now();
    return this.repo.transaction(() => {
      const row = this.repo.one("SELECT saved_at,ciphertext FROM composition_drafts WHERE host_id=? AND id=?", hostId, id);
      if (row && Number(row.saved_at) !== input.previousSave)
        fail(409, "This draft changed in another tab. Open it again to see the saved version.");
      if (!row && input.previousSave != null)
        fail(409, "This draft was removed in another tab.");
      if (!row && Number(this.repo.one("SELECT COUNT(*) AS total FROM composition_drafts WHERE host_id=?", hostId).total) >= 100)
        fail(422, "Your drafts are full.");
      const nextSave = Math.max(savedAt, Number(row?.saved_at ?? 0) + 1);
      const previous = row ? decode(this.repo.decrypt(row.ciphertext)) : undefined;
      requireEdition(this.repo, design, previous?.design);
      const label = name ?? previous?.name ?? "";
      checkTextLimit(label, "the draft name", textLimits.designName, previous?.name);
      checkCardText(design, previous?.design);
      const encrypted = this.repo.encrypt(JSON.stringify({ design, name: label }));
      if (row) {
        const result = this.repo.run(
          "UPDATE composition_drafts SET scope=?,ciphertext=?,saved_at=? WHERE host_id=? AND id=? AND saved_at=?",
          input.scope, encrypted, nextSave, hostId, id, input.previousSave,
        );
        if (!result.changes) fail(409, "This draft changed in another tab.");
      } else this.repo.run(
        "INSERT INTO composition_drafts(host_id,id,scope,ciphertext,saved_at) VALUES(?,?,?,?,?)",
        hostId, id, input.scope, encrypted, nextSave,
      );
      return { id, scope: input.scope, design, name: label, savedAt: nextSave };
    });
  }

  remove(hostId, id, revision) {
    if (!validId.test(id)) fail(422, "Choose a valid draft.");
    if (revision !== undefined) {
      if (!Number.isSafeInteger(revision)) fail(422, "Choose a valid draft revision.");
      const deleted = this.repo.run(
        "DELETE FROM composition_drafts WHERE host_id=? AND id=? AND saved_at=?", hostId, id, revision,
      );
      if (!deleted.changes) fail(409, "This draft changed in another tab.");
    } else this.repo.run("DELETE FROM composition_drafts WHERE host_id=? AND id=?", hostId, id);
    return { removed: true };
  }
}

function decode(ciphertext) {
  const value = JSON.parse(ciphertext);
  return value.design ? value : { design: value, name: "" };
}

function draftName(value) {
  if (typeof value !== "string" || value.length > 80 || /[\u0000-\u001f\u007f]/.test(value))
    fail(422, "Use up to 80 characters for the draft name.");
  return value.trim();
}
