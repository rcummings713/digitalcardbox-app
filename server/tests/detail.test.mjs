import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { cardTemplates, templates } from "../../src/modules/media/catalog.ts";
import { cardCategory } from "../../src/modules/media/card-occasions.ts";
import { detailLevels, mixDetails, templateDetail } from "../../src/modules/media/template-detail.ts";
import { pressCards, pressInvitations } from "../../src/modules/media/scene-collection.ts";
import { applyTemplate, createDesign, validateDesign } from "../../src/modules/design/contracts.ts";

const cards = cardTemplates.filter(t => t.id !== "blank" && !t.archived);
const invitations = templates.filter(t => t.artwork && !t.archived && (!t.kinds || t.kinds.includes("invitation")));

test("each occasion opens with the three levels of detail in the full and filtered catalog", () => {
  for (const [items, counts] of [[cards, [87, 103, 54]], [invitations, [67, 158, 95]]]) {
    const options = items.map(item => ({ item, detail: templateDetail(item) }));
    assert.deepEqual(detailLevels.map(level => options.filter(o => o.detail === level).length), counts);
    assert.equal(new Set(items.map(t => t.name)).size, items.length);
    const categories = Object.groupBy(options, o => cardCategory(o.item.category));
    for (const list of [options, ...Object.values(categories)]) {
      const mixed = mixDetails(list);
      assert.deepEqual(new Set(mixed.slice(0,3).map(o => o.detail)), new Set(detailLevels), list[0].item.category);
      assert.equal(mixed.length, list.length);
      for (const level of detailLevels) {
        const group = list.filter(o => o.detail === level);
        assert.deepEqual(mixed.filter(o => o.detail === level), group);
        assert.deepEqual(mixDetails(group), group);
      }
    }
  }
  assert.deepEqual(mixDetails([]), []);
  assert.equal(mixDetails([{detail:"Intricate"}, {detail:"Simple"}]).length, 2);
});

test("press illustrations are self-contained, distinct, legible and tied to their versioned files", () => {
  const manifest = JSON.parse(readFileSync(new URL("../../docs/licensing/press-v1.json", import.meta.url)));
  assert.equal(pressCards.length, 32);
  assert.equal(pressInvitations.length, 30);
  assert.equal(new Set(Object.values(manifest.sha256)).size, 32);
  for (const item of [...pressCards, ...pressInvitations]) {
    const svg = readFileSync(new URL("../../public" + item.artwork, import.meta.url), "utf8");
    assert.doesNotMatch(svg, /<(?:image|text|script|foreignObject)\b|\son\w+=|href="(?!#)/i);
    assert.match(svg, /viewBox="0 0 400 560"/);
    assert.equal(createHash("sha256").update(svg).digest("hex"), manifest.sha256[item.artwork.split("/").at(-1)]);
    for (const variant of item.greeting ? [undefined] : [undefined, "save-the-date"]) {
      const kind = item.kinds[0];
      const doc = validateDesign(createDesign(kind, item.category, item.id, variant), kind);
      const blocks = doc.blocks.filter(block => kind === "invitation" || block.panel === "front");
      assert.ok(blocks.length && blocks.every(b => b.x >= 15 && b.x+b.width <= 85 && b.y >= 25 && b.y+b.height <= 74));
      assert.equal(doc.blocks.find(b => b.id === "message").text === "", kind === "card");
    }
  }
});

test("switching to a different detail level retains personal text and date emphasis", () => {
  const first = createDesign("invitation", "Wedding", "press-invite-tie-v1", "save-the-date");
  first.blocks.find(b => b.id === "title").text = "Pat & Alex";
  const next = validateDesign(applyTemplate(first, "press-invite-arbour-v1"), "invitation");
  assert.equal(next.blocks.find(b => b.id === "title").text, "Pat & Alex");
  assert.equal(next.blocks.find(b => b.id === "details").text, "May 1, 2027");
});
