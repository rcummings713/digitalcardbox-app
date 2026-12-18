import assert from "node:assert/strict";
import test from "node:test";
import { cardDesignWithNote, createDesign, reconstructStoredCard, storedCardDesign, validateDesign } from "../../src/modules/design/contracts.ts";
import { foldCard, splitCardNote } from "../../src/modules/design/folded-card.ts";

test("folded cards keep the original note and support version-one designs", () => {
  const note = "Here is a memory we will never forget. ".repeat(20).slice(0, 600);
  const legacy = cardDesignWithNote(reconstructStoredCard("Wedding", "blank"), note);
  assert.equal(validateDesign(legacy, "card").version, 1);
  const folded = validateDesign(foldCard(legacy), "card");
  assert.equal(folded.version, 2);
  assert.equal(folded.pages.insideRight.text, note);
  assert.equal(folded.blocks.find(block => block.id === "message").text, note);
  const stored = storedCardDesign(folded);
  assert.equal(stored.pages.insideRight.text, "");
  assert.equal(cardDesignWithNote(stored, note).pages.insideRight.text, note);
  const parts = splitCardNote(note);
  assert.equal(parts.length, 2);
  assert.equal(parts.join(""), note);
  assert.ok(parts.every(part => part.length <= 320));
});

test("folded cards validate panel bounds, prevent custom URLs and preserve approved layout", () => {
  const card = foldCard(createDesign("card", "Wedding", "blank"));
  const border = { id: "border-1", style: "border", x: 6, y: 5, width: 88, height: 90,
    rotation: 0, opacity: .75, color: "#987654", stroke: 2, locked: true };
  card.pages.front.elements.push(border);
  assert.deepEqual(validateDesign(card, "card").pages.front.elements, [border]);
  assert.throws(() => validateDesign({ ...card, envelope: { ...card.envelope, liner: "https://example.test" } }, "card"));
  card.pages.front.elements[0] = { ...border, width: 99 };
  assert.throws(() => validateDesign(card, "card"));
  card.pages.front.elements[0] = { ...border, url: "https://example.test" };
  assert.throws(() => validateDesign(card, "card"));
});
