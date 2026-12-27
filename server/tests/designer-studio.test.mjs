import { checkCardText } from "../domain/events.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { setup } from "./helpers.mjs";
import { designerWorkflow } from "./designer-workflow.mjs";
import { createDesign } from "../../src/modules/design/contracts.ts";
import { originals, validateBlueprint, collectionKeys, categories } from "../../src/modules/design/artist.ts";
import { cardCategory } from "../../src/modules/media/card-occasions.ts";

test("Designer grants, approval, rights, private assets and immutable editions", (t) =>
  designerWorkflow(t, setup));
test("Originals keep their text fields and can seed new editions", () => {
  for (const kind of collectionKeys) {
    const items = originals(kind);
    assert.ok(items.length >= 244);
    for (const item of items) {
      const category = kind === "card" ? cardCategory(item.category) : item.category;
      const design = createDesign(
        kind === "card" ? kind : "invitation",
        category,
        item.id,
        kind === "save-the-date" ? kind : undefined,
      );
      const valid = validateBlueprint(
        {
          name: item.name,
          kind,
          design,
          category: categories(kind).includes(category) ? category : categories(kind)[0],
          keywords: "",
          detail: "Simple",
          description: item.description || "",
          layers: [],
          credit: "Artist",
          source: "Source",
          rights: "Test",
          cleared: true,
        },
        true,
      );
      checkCardText(valid.design);
      assert.equal(valid.design.template, item.id);
    }
  }
});

import { bulkWorkflow } from "./bulk-assignment.mjs";
test("Owner bulk assignment is scoped, review-safe and repeatable across all collections", t =>
  bulkWorkflow(t, setup));
