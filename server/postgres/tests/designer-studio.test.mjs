import test from "node:test";
import { randomBytes } from "node:crypto";
import { fixture } from "./helpers.mjs";
import { PrivateArtwork } from "../artwork.mjs";
import { designerWorkflow } from "../../tests/designer-workflow.mjs";

test("PostgreSQL Designer Studio publication with encrypted object storage", (t) => {
  const objects = new Map();
  const artworkStore = new PrivateArtwork(
    {
      put: async (key, data) => objects.set(key, Buffer.from(data)),
      delete: async (key) => objects.delete(key),
      get: async (key) => ({ size: objects.get(key).length, arrayBuffer: async () => objects.get(key) }),
    },
    randomBytes(32).toString("hex"),
    "test",
  );
  return designerWorkflow(t, (test, options) => fixture(test, { ...options, artworkStore }));
});

import { bulkWorkflow } from "../../tests/bulk-assignment.mjs";
test("PostgreSQL bulk assignment retains assignments, history and publications", t =>
  bulkWorkflow(t, fixture));

import assert from "node:assert/strict";
import { requireEdition } from "../../postgres-runtime/designer-studio.mjs";

test("production resolves the promoted editions and validates artwork without Studio imports", async t => {
  const {guest, production} = await fixture(t, {
    productionRuntime: {env: {DCB_ARTIST_COLLECTION: "2026-12-30"}},
  });
  const {data} = await guest.call("/api/templates");
  assert.equal(data.replaced.length, 884);
  assert.equal(data.editions.length, 152);
  const item = data.editions.find(e => e.design.images?.length);
  assert.deepEqual((await guest.call("/api/templates/edition/" + item.id)).data, item);
  await requireEdition(production.repo, item.design);
  await assert.rejects(requireEdition(production.repo, {kind:"card", template:"studio-black-tie-v1"}), /no longer available/);
});
