import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { studioImageBytes } from "../studio-upload.mjs";
import clips from "../../src/modules/design/artist-motion.json" with { type: "json" };
import stills from "../../src/modules/design/artist-stills.json" with { type: "json" };
import { artistRelease, releaseArtwork } from "../../worker/artist-release.mjs";
import hashes from "../../scripts/artist-artwork.json" with { type: "json" };
import { createDesign, validateDesign } from "../../src/modules/design/contracts.ts";
import { requireEdition } from "../designer-studio.mjs";
import { setup } from "./helpers.mjs";

const config = { DCB_ENV: "test", DCB_ARTIST_COLLECTION: "2026-12-30" };
const release = artistRelease(config);

test("higher resolution files belong to a published poster or the exact reviewed track", () => {
  const posters = new Set();
  const movies = new Set();
  function verify(folder, hash, extension) {
    assert.match(hash, /^[0-9a-f]{64}$/);
    const bytes = readFileSync("public/" + folder + "/" + hash + extension);
    assert.equal(createHash("sha256").update(bytes).digest("hex"), hash);
    return bytes;
  }
  for (const edition of release.editions) {
    const [layer] = edition.layers;
    if (!layer.sequence) {
      const key = layer.originalPrint?.poster || layer.asset;
      const bytes = verify("artist-stills", stills[key], ".webp");
      assert.deepEqual(studioImageBytes(bytes.toString("base64")), bytes);
      posters.add(stills[key] + ".webp");
      continue;
    }
    const tracks = clips[edition.id];
    if (!tracks) continue;
    const keys = [layer.sequence, layer.originalPrint].filter(Boolean).map(track => track.sheets[0]);
    assert.deepEqual(Object.keys(tracks).sort(), keys.sort());
    assert.equal(new Set(Object.values(tracks)).size, keys.length);
    for (const hash of Object.values(tracks)) {
      const bytes = verify("artist-motion", hash, ".mp4");
      assert.equal(bytes.toString("ascii", 4, 8), "ftyp");
      movies.add(hash + ".mp4");
    }
  }
  assert.equal(Object.keys(stills).length, 47);
  assert.equal(Object.keys(clips).length, 85);
  assert.equal(movies.size, 128);
  const files = folder => new Set(readdirSync("public/" + folder).filter(name => name !== ".DS_Store"));
  assert.deepEqual(files("artist-stills"), posters);
  assert.deepEqual(files("artist-motion"), movies);
});

test("the promoted website collection contains only reviewed public editions and pinned artwork", () => {
  assert.equal(artistRelease({ ...config, DCB_ENV: "dev" }), undefined);
  assert.equal(artistRelease({ DCB_ENV: "prod" }), undefined);
  assert.equal(artistRelease({ ...config, DCB_ENV: "prod" }), release);
  assert.equal(release.byId.size, 152);
  assert.equal(release.artwork.size, 1229);
  assert.deepEqual(release.artwork, new Set(Object.keys(hashes)));
  assert.equal(new Set(release.replaced).size, 884);
  for (const [kind, count] of Object.entries({card: 89, invitation: 41, "save-the-date": 22}))
    assert.equal(release.editions.filter(e => e.kind === kind).length, count);
  for (const item of release.editions) {
    assert.equal(item.design.edition, item.id);
    assert.equal(item.design.variant || item.design.kind, item.kind);
    assert.equal(item.design.template, "blank");
    assert(!item.layers.some(l => l.hidden || l.customerPhoto));
    for (const key of ["source", "rights", "cleared", "importDigest"]) assert(!(key in item));
    requireEdition({artistRelease: release}, validateDesign(item.design, item.design.kind));
  }
});

test("UAT keeps saved originals, rejects new retired keys and limits photos to their own edition", async t => {
  const {repo, guest} = await setup(t);
  repo.artistRelease = release;
  const {data} = await guest.call("/api/templates");
  assert.deepEqual(data, {editions: release.editions, replaced: release.replaced});
  const item = data.editions.find(e => e.design.images?.length);
  assert.deepEqual((await guest.call("/api/templates/edition/" + item.id)).data, item);
  const changed = structuredClone(item.design);
  changed.images[0].source = "template-" + randomUUID();
  assert.throws(() => requireEdition(repo, changed), /photo/);
  const other = data.editions.find(e => e.kind !== item.kind);
  assert.throws(() => requireEdition(repo, {...changed, edition: other.id}), /matching collection/);
  assert.throws(() => requireEdition(repo, {...changed, edition: randomUUID()}), /matching collection/);
  const old = createDesign("card", "Wedding", "scene-card-rosewater-v2");
  assert.throws(() => requireEdition(repo, old), /no longer available/);
  requireEdition(repo, old, structuredClone(old));
  requireEdition(repo, createDesign("card", "Wedding", "blank"));
});

test("a missing file must never serve the single-page app as artwork", async () => {
  const request = new Request("https://example.org/api/templates/art/" + randomUUID());
  const env = {ASSETS: {fetch: async () => new Response("Fallback", {headers: {"Content-Type":"text/html"}})}};
  assert.equal((await releaseArtwork(request, env, release.artwork.values().next().value)).status, 503);
});
