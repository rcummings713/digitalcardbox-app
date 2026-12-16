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
  assert.equal((await f.host.call(path, "POST", input)).status, 409);
  assert.equal((await f.host.call(path, "POST", { ...input, previousSave: savedAt })).status, 200);
  assert.equal((await f.other.call(base)).data.drafts.length, 0);
  await f.other.call(path, "DELETE", {});
  assert.equal((await f.host.call(base)).data.drafts[0].design.blocks[0].text, design.blocks[0].text);
  assert.equal(f.repo.all("SELECT ciphertext FROM composition_drafts")[0].ciphertext.includes(design.blocks[0].text), false);
  assert.equal((await f.host.call(path, "DELETE", {})).status, 200);
  assert.equal((await f.host.call(base)).data.drafts.length, 0);
});
