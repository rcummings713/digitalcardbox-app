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
