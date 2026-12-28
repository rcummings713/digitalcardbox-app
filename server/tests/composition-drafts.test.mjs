import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createDesign } from "../../src/modules/design/contracts.ts";
import { setup } from "./helpers.mjs";

test("account composition drafts are encrypted, owner-scoped and revision checked", async (t) => {
  const f = await setup(t);
  await f.host.login();
  await f.other.login("other@digitalcardbox.test");
  const base = "/api/host/composition-drafts";
  const path = base + "/" + randomUUID();
  const design = createDesign("card", "Birthday", "blank");
  design.blocks[0].text = "Private greeting for a draft";
  const input = { scope: "card", design };
  assert.equal((await f.guest.call(base)).status, 401);
  assert.equal((await f.host.call(path, "POST", input, { "x-csrf-token": "wrong" })).status, 403);
  const result = await f.host.call(path, "POST", input);
  assert.equal(result.status, 200, JSON.stringify(result.data));
  const savedAt = result.data.draft.savedAt;
  f.repo.run("UPDATE composition_drafts SET ciphertext=?", f.repo.encrypt(JSON.stringify(design)));
  const legacy = (await f.host.call(base)).data.drafts[0];
  assert.equal(legacy.name, "");
  assert.equal(legacy.design.blocks[0].text, design.blocks[0].text);
  assert.equal((await f.host.call(path, "POST", input)).status, 409);
  const renamed = await f.host.call(path, "POST", { ...input, name: "A secret title", previousSave: savedAt });
  assert.equal(renamed.status, 200);
  assert.equal((await f.host.call(path, "DELETE", {}, { "If-Match": String(savedAt) })).status, 409);
  assert.equal((await f.host.call(base)).data.drafts[0].name, "A secret title");
  assert.equal((await f.other.call(base)).data.drafts.length, 0);
  await f.other.call(path, "DELETE", {});
  assert.equal((await f.host.call(base)).data.drafts[0].design.blocks[0].text, design.blocks[0].text);
  assert.equal(f.repo.all("SELECT ciphertext FROM composition_drafts")[0].ciphertext.includes(design.blocks[0].text), false);
  assert.equal(f.repo.all("SELECT ciphertext FROM composition_drafts")[0].ciphertext.includes("A secret title"), false);
  assert.equal((await f.host.call(path, "DELETE", {}, { "If-Match": String(renamed.data.draft.savedAt) })).status, 200);
  assert.equal((await f.host.call(base)).data.drafts.length, 0);
});

test("only supported customer editor stages can be enabled on a hosted site", async t => {
  for (const [requested, expected] of [
    [undefined, "classic"], ["invalid", "classic"], ["personal", "personal"], ["cards", "cards"], ["all", "all"],
  ]) {
    const f = await setup(t, { hosted: true, canvasEditor: requested });
    assert.equal((await f.guest.call("/api/config")).data.canvasEditor, expected);
    assert.equal((await f.guest.call("/api/session")).data.configuration.canvasEditor, expected);
  }
});

test("classic mode can save and restore canvas styling without dropping layers", async t => {
  const f = await setup(t, { canvasEditor: "classic" });
  await f.host.login();
  const base = "/api/host/composition-drafts";
  const design = createDesign("invitation", "Wedding", "blank");
  design.blocks[0].effect = "lift";
  design.images = [{ id: "image-photo", alt: "", x: 0, y: 0, width: 40, height: 50,
    source: "flowers", fit: "cover", filter: "Mono" }];
  design.elements = [{ id: "foil-1", style: "circle", x: 4, y: 10, width: 30, height: 20,
    stroke: 1, color: "#afbdda", rotation: 5, opacity: 0.9, locked: false }];
  const save = () => f.host.call(base + "/" + randomUUID(), "POST", { scope: "invitation", design });
  const created = await save();
  assert.equal(created.status, 200, JSON.stringify(created.data));
  const saved = (await f.host.call(base)).data.drafts[0].design;
  assert.equal(saved.blocks[0].effect, "lift");
  assert.equal(saved.images[0].filter, "Mono");
  assert.deepEqual(saved.elements, design.elements);
  design.images[0].filter = "unknown";
  assert.equal((await save()).status, 422);
  assert.equal((await f.host.call(base)).data.drafts.length, 1);
});
