import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { cardTemplates, templates } from "../../src/modules/media/catalog.ts";
import { cardCategory } from "../../src/modules/media/card-occasions.ts";
import { archivedScenes, reissuedCards, reissuedInvitations, sceneCards, sceneInvitations } from "../../src/modules/media/scene-collection.ts";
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
    assert.deepEqual(counts(additions), counts(all.filter(item => !item.scene || item.reissue)));
    assert.equal(new Set(additions.map(item => item.artwork)).size, additions.length);
    for (const item of all.filter(item => item.scene)) {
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

test("all scene editions have durable local artwork and traceable credits", () => {
  const current = [...sceneCards, ...sceneInvitations, ...reissuedCards, ...reissuedInvitations];
  assert.ok(archivedScenes.every(item => item.archived && !cardTemplates.includes(item)));
  assert.ok(templates.every(item => item.medium !== "painted" || item.archived));
  assert.equal(new Set(templates.map(t => t.id)).size, templates.length);
  for (const [version, entries, expected] of [[1, archivedScenes, 156], [2, current, 169]]) {
    const path = `../../docs/licensing/scene-collection-v${version}.json`;
    const manifest = JSON.parse(readFileSync(new URL(path, import.meta.url)));
    const art = new Set();
    for (const item of entries) {
      const bytes = readFileSync(new URL("../../public" + item.artwork, import.meta.url));
      const source = manifest.files[item.artwork.split("/").at(-1)];
      const hash = createHash("sha256").update(bytes).digest("hex");
      assert.equal(hash, source.sha256, item.artwork);
      art.add(hash);
      if (item.medium === "paper") {
        assert.match(bytes.toString(), /^<svg /);
        assert.doesNotMatch(bytes.toString(), /<(?:image|script|foreignObject)\b|\son\w+=|href="(?!#)/i);
        assert.equal(source.license, "/templates/studio/LICENSE.txt");
        continue;
      }
      assert.equal(bytes.subarray(8, 12).toString(), "WEBP");
      if (version === 1 && source.sheet) {
        assert.ok(manifest.sheets[source.sheet].prompt);
        continue;
      }
      assert.equal(item.sourceUrl, source.source);
      assert.equal(item.licenseUrl, "https://creativecommons.org/publicdomain/zero/1.0/");
      assert.equal(item.licenseUrl, source.license);
      assert.ok(item.credit.includes(source.creator.replaceAll(/ +/g, " ").split(" (")[0].split(", ")[0]), item.id);
      if (version === 2) {
        const preview = readFileSync(new URL("../../public" + item.preview, import.meta.url));
        assert.equal(createHash("sha256").update(preview).digest("hex"), source.previewSha256);
        assert.match(source.sourceSha256, /^[a-f0-9]{64}$/);
        assert.ok(item.focus >= 0 && item.focus <= 100);
        if (item.medium === "print") assert.equal(source.collection, "The Cleveland Museum of Art");
        else assert.match(source.source, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      }
    }
    assert.equal(art.size, expected);
    assert.equal(Object.keys(manifest.files).length, expected);
  }
});

test("photography carries credit into a portable archive", async () => {
  const photo = sceneCards.find(item => item.medium === "photo");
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
