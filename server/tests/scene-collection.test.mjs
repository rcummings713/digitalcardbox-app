import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { cardTemplates, templates } from "../../src/modules/media/catalog.ts";
import { cardCategory } from "../../src/modules/media/card-occasions.ts";
import { sceneCards, sceneInvitations } from "../../src/modules/media/scene-collection.ts";
import { cardArchive } from "../../src/modules/media/archive.ts";
import { createDesign, validateDesign, applyTemplate, reconstructStoredCard } from "../../src/modules/design/contracts.ts";
import { contrastRatio } from "../../src/modules/design/contrast.ts";

test("illustrated editions double every visible occasion with distinct artwork", () => {
  const cards = cardTemplates.filter(t => t.id !== "blank" && !t.archived);
  const invitations = templates.filter(t => t.artwork && !t.archived && (!t.kinds || t.kinds.includes("invitation")));
  for (const [all, additions, categories] of [[cards, sceneCards, 31], [invitations, sceneInvitations, 8]]) {
    const counts = items => {
      const result = new Map();
      for (const item of items) {
        const key = cardCategory(item.category);
        result.set(key, (result.get(key) ?? 0) + 1);
      }
      return result;
    };
    assert.equal(counts(additions).size, categories);
    assert.deepEqual(counts(additions), counts(all.filter(item => !item.scene)));
    assert.equal(new Set(additions.map(item => item.artwork)).size, additions.length);
    for (const item of additions) {
      assert.ok(all.includes(item));
      assert.ok(contrastRatio(item.ink, item.paper) >= 4.5);
      for (const variant of item.greeting ? [undefined] : [undefined, "save-the-date"]) {
        const kind = item.kinds[0];
        const doc = createDesign(kind, item.category, item.id, variant);
        const saved = validateDesign(doc, kind);
        assert.equal(saved.variant, variant);
        assert.equal(saved.motion, /sympathy|get well|remembrance/i.test(item.category) ? undefined : "stagger");
        assert.ok(saved.blocks.every(b => !/[\[\]]/.test(b.text)));
        if (variant) assert.equal(saved.blocks.find(b => b.id === "details").text, item.date);
        if (item.greeting) assert.equal(saved.blocks.find(b => b.id === "message").text, "");
      }
    }
  }
});

test("scene pictures match their source register and export as local bytes with credit", async () => {
  const manifest = JSON.parse(readFileSync(new URL("../../docs/licensing/scene-collection-v1.json", import.meta.url)));
  const art = new Set();
  for (const item of [...sceneCards, ...sceneInvitations]) {
    const bytes = readFileSync(new URL("../../public" + item.artwork, import.meta.url));
    const source = manifest.files[item.artwork.split("/").at(-1)];
    assert.equal(bytes.subarray(8, 12).toString(), "WEBP");
    const hash = createHash("sha256").update(bytes).digest("hex");
    assert.equal(hash, source.sha256);
    art.add(hash);
    if (source.sheet) assert.ok(manifest.sheets[source.sheet].prompt);
    else {
      assert.equal(item.sourceUrl, source.source);
      assert.equal(item.licenseUrl, source.license);
      assert.ok(item.credit.includes(source.creator));
    }
  }
  assert.equal(art.size, 156);
  const photo = sceneCards.find(item => item.credit);
  const archive = await cardArchive("Scenery", [{ style: photo.id }], async path =>
    new Response(readFileSync(new URL("../../public" + path, import.meta.url)), { headers: { "Content-Type": "image/webp" } }));
  assert.equal(archive.backgrounds[0].credit, photo.credit);
  assert.equal(archive.backgrounds[0].licenseUrl, photo.licenseUrl);
  assert.match(archive.backgrounds[0].image, /^data:image\/webp;base64,/);
});

test("personal details survive a scene switch and legacy cards keep their printed words", () => {
  const first = createDesign("invitation", "Wedding", sceneInvitations[0].id, "save-the-date");
  first.blocks.find(b => b.id === "title").text = "Luca & Josie";
  const next = applyTemplate(first, sceneInvitations[1].id);
  assert.equal(validateDesign(next).blocks.find(b => b.id === "title").text, "Luca & Josie");
  const legacy = reconstructStoredCard("Wedding", "studio-rosewater-v1");
  const today = createDesign("card", "Wedding", "studio-rosewater-v1");
  const payoff = doc => doc.blocks.find(b => b.id === "punchline").text;
  assert.match(payoff(legacy), /quiet days/);
  assert.match(payoff(today), /breakfast/);
});
