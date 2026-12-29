import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { createDesign } from "../../src/modules/design/contracts.ts";
import { authFixture } from "./auth-fixture.mjs";
import { cardArchive } from "../../src/modules/media/archive.ts";
import { art } from "../../src/ui/artist/layers.ts";

const endpoint = "/api/admin/studio";
export async function designerWorkflow(t, setup) {
  const auth = authFixture({ mfa: true });
  const f = await setup(t, { authOptions: auth.options, ownerSubject: auth.initial.id });
  const { host: owner, guest, other: artist, operator: other } = f;
  async function login(agent, user) {
    const result = await agent.call("/api/auth/login", "POST", {
      email: user.email,
      password: user.password,
    });
    assert.equal(result.status, 200);
    return result.data.account.id;
  }
  async function verify(agent) {
    const enrollment = await agent.call("/api/admin/mfa", "POST", { action: "enroll" });
    assert.equal(enrollment.status, 200, JSON.stringify(enrollment.data));
    const result = await agent.call("/api/admin/mfa", "POST", {
      action: "verify",
      factorId: enrollment.data.factorId,
      code: "123456",
    });
    assert.equal(result.status, 200);
  }
  const post = async (agent, action, body = {}, status = 200) => {
    const response = await agent.call(endpoint, "POST", { action, ...body });
    assert.equal(response.status, status, action + " " + JSON.stringify(response.data).slice(0, 260));
    return response.data;
  };
  await login(owner, auth.initial);
  assert.equal((await guest.call(endpoint)).status, 401);
  assert.equal((await owner.call(endpoint)).status, 403);
  await verify(owner);
  const user = auth.add("artist@example.invalid"),
    accountId = await login(artist, user);
  const expiresAt = new Date(f.repo.clock().getTime() + 86400000).toISOString();
  const grant = { accountId, expectedEmail: user.email, expiresAt, scopes: ["card"] };
  await post(owner, "grant", { ...grant, expectedEmail: "wrong@example.invalid" }, 422);
  await post(owner, "grant", grant);
  assert.equal((await artist.call("/api/admin/mfa")).data.role, "designer");
  assert.equal((await artist.call(endpoint)).status, 403);
  await verify(artist);
  assert.equal(
    (await artist.call(endpoint, "POST", { action: "create" }, { "x-csrf-token": "bad" })).status,
    403,
  );
  for (const path of ["diagnostics", "promotions", "access"])
    assert.equal((await artist.call("/api/admin/" + path)).status, 403);
  await post(artist, "grant", grant, 403);
  const second = auth.add("another@example.invalid");
  const secondId = await login(other, second);
  await post(owner, "grant", { ...grant, accountId: secondId, expectedEmail: second.email });
  await verify(other);
  const design = createDesign("card", "Wedding", "scene-card-rosewater-v2");
  design.blocks[0].leading = 1.12;
  design.blocks[0].tracking = 0.05;
  const draft = {
    design,
    name: "Folio",
    kind: "card",
    category: "Wedding",
    description: "",
    keywords: "",
    detail: "Balanced",
    source: "private source",
    credit: "Illustrator",
    rights: "private contract",
    cleared: true,
    layers: [],
  };
  await post(
    artist,
    "create",
    {
      draft: {
        ...draft,
        kind: "invitation",
        design: createDesign("invitation", "Wedding", "scene-invite-rosewater-v2"),
      },
    },
    403,
  );
  await post(artist, "create", { draft, original: design.template }, 403);
  await post(artist, "upload", { image: "PGh0bWw+" }, 422);
  const bytes = readFileSync(new URL("../../public/images/wedding-welcome-small.webp", import.meta.url));
  const asset = (await post(artist, "upload", { image: bytes.toString("base64") }, 201)).id;
  const assetPath = "/api/templates/art/" + asset;
  assert.equal((await guest.call(assetPath)).status, 404);
  const image = { ...art("image", "front", "#112233"), mask: "heart", label: "private filename", asset };
  const hiddenAsset = (await post(artist, "upload", { image: bytes.toString("base64") }, 201)).id;
  draft.layers = [image, { ...art("image", "insideLeft", "#112233"), asset: hiddenAsset, hidden: true }];
  await post(other, "create", { draft }, 422);
  await post(
    artist,
    "create",
    { draft: { ...draft, layers: [{ ...image, url: "https://example.invalid" }] } },
    422,
  );
  await post(artist, "create", { draft: { ...draft, layers: [{ ...image, mask: "untrusted" }] } }, 422);
  const managed = await post(owner, "create", { draft, original: design.template });
  await post(owner, "assign", { id: managed.id, revision: 1, assignee: secondId });
  const artistCopy = await post(other, "create", { draft });
  await post(other, "delete", { id: artistCopy.id, revision: 1 }, 403);
  await post(owner, "delete", { id: artistCopy.id, revision: 1 });
  const assigned = { id: managed.id, revision: 2 };
  const grantOther = { ...grant, accountId: secondId, expectedEmail: second.email };
  await post(owner, "grant", { ...grantOther, scopes: ["card", "allow:hide"] }, 422);
  await post(owner, "grant", { ...grantOther, canDelete: "true" }, 422);
  assert.equal((await other.call(endpoint)).data.removal.canHide, false);
  await post(other, "archive", { ...assigned, canHide: true }, 403);
  await post(other, "delete", assigned, 403);
  await post(owner, "grant", { ...grantOther, canHide: true });
  await post(other, "delete", assigned, 403);
  await post(other, "archive", assigned);
  const draftPath = "/api/host/composition-drafts/" + randomUUID();
  assert.equal((await owner.call(draftPath, "POST", {scope:"card", design})).status, 422);
  assert.deepEqual((await guest.call("/api/templates")).data.replaced, ["card/" + design.template]);
  await post(other, "unarchive", { ...assigned, revision: 3 }, 403);
  await post(owner, "unarchive", { ...assigned, revision: 3 });
  await post(owner, "grant", { ...grantOther, canDelete: true });
  await post(other, "archive", { ...assigned, revision: 4 }, 403);
  await post(other, "delete", { ...assigned, revision: 4 });
  const trashed = (await owner.call(endpoint)).data.projects.find(p => p.id === managed.id);
  assert.equal(trashed.trashed, 1);
  assert.equal(trashed.assignee, null);
  await post(other, "recover", { ...assigned, revision: 5 }, 404);
  await post(owner, "assign", { ...assigned, revision: 5, assignee: secondId }, 409);
  assert.equal((await other.call(endpoint + "/history/" + managed.id)).status, 404);
  assert.equal((await owner.call(draftPath, "POST", {scope:"card", design})).status, 422);
  await post(owner, "recover", { ...assigned, revision: 5 });
  assert.deepEqual((await guest.call("/api/templates")).data.replaced, ["card/" + design.template]);
  await post(owner, "unarchive", { ...assigned, revision: 6 });
  assert.deepEqual((await guest.call("/api/templates")).data.replaced, []);
  assert.equal((await owner.call(draftPath, "POST", {scope:"card", design})).status, 200);
  const created = await post(artist, "create", { draft });
  assert.equal(created.history.length, 0);
  const id = created.id;
  const history = endpoint + "/history/" + id;
  const upload = { id, revision: 1, image: bytes.toString("base64") };
  await post(other, "upload", upload, 404);
  await post(artist, "upload", upload, 201);
  assert.equal((await guest.call(history)).status, 401);
  assert.equal((await other.call(history)).status, 404);
  const privateHistory = (await owner.call(history)).data;
  assert.ok(privateHistory.events.some(e => e.user === user.email && e.action === "upload artwork"));
  assert.equal(privateHistory.images.length, 2);
  assert.ok(privateHistory.images.every(image => image.user === user.email));
  assert.ok((await artist.call(history)).data.events.every(e => e.user === "You"));
  assert.equal((await other.call(endpoint)).data.projects.length, 0);
  await post(other, "save", { id, revision: 1, draft }, 404);
  await post(artist, "submit", { id, revision: 1, draft: { ...draft, cleared: false } }, 422);
  await post(artist, "submit", { id, revision: 1, draft });
  await post(artist, "publish", { id, revision: 2 }, 403);
  await post(artist, "save", { id, revision: 2, draft }, 409);
  await post(owner, "publish", { id, revision: 1 }, 409);
  assert.equal((await guest.call("/api/templates")).data.editions.length, 0);
  await post(owner, "changes", { id, revision: 2, feedback: "Warm up the paper" });
  draft.design.background = "#f0ede4";
  await post(artist, "submit", { id, revision: 3, draft });
  await post(owner, "publish", { id, revision: 4 });
  const original = (await guest.call("/api/templates")).data.editions[0];
  assert.equal(original.design.edition, original.id);
  assert.equal(original.design.blocks[0].leading, 1.12);
  assert.equal(original.rights, undefined);
  assert.equal(original.source, undefined);
  assert.equal(original.layers.length, 1);
  assert.equal((await guest.call("/api/templates/art/" + hiddenAsset)).status, 404);
  assert.equal(original.layers[0].mask, "heart");
  assert.equal(original.layers[0].label, "image");
  assert.deepEqual(Buffer.from(await (await fetch(f.base + assetPath)).arrayBuffer()), bytes);
  await post(artist, "submit", { id, revision: 5, draft: { ...draft, name: "Folio 2" } });
  assert.equal((await guest.call("/api/templates")).data.editions[0].name, "Folio");
  await post(owner, "publish", { id, revision: 6 });
  const path = "/api/host/composition-drafts/" + randomUUID();
  const saved = await owner.call(path, "POST", {scope: "card", design: original.design});
  assert.equal(saved.status, 200);
  assert.equal(original.credit, "Illustrator");
  assert.ok(!JSON.stringify(original).includes(user.email));
  assert.ok(!JSON.stringify((await artist.call(history)).data).includes(auth.initial.email));
  await post(owner, "archive", { id, revision: 7 });
  assert.equal((await owner.call(path, "POST", {scope:"card", design: original.design, previousSave:saved.data.draft.savedAt})).status, 200);
  const freshPath = "/api/host/composition-drafts/" + randomUUID();
  assert.equal((await owner.call(freshPath, "POST", {scope: "card", design: original.design})).status, 422);
  assert.equal((await guest.call("/api/templates")).data.editions.length, 0);
  assert.deepEqual((await guest.call("/api/templates/edition/" + original.id)).data, original);
  const exported = await cardArchive("Archived", [{ design: original.design }], (url, options) =>
    url.startsWith("/api/")
      ? fetch(f.base + url, options)
      : Promise.resolve(new Response(bytes, { headers: { "Content-Type": "image/webp" } })),
  );
  assert.equal(exported.editions[original.id].credit, "Illustrator");
  assert.equal(exported.imageLayers[asset], "data:image/webp;base64," + bytes.toString("base64"));
  const restored = await post(owner, "restore", { id, revision: 8, edition: original.id });
  assert.equal(restored.projects[0].draft.name, "Folio");
  await post(artist, "delete", { id, revision: 9 }, 403);
  await post(owner, "assign", { id, revision: 9, assignee: null });
  await post(artist, "save", { id, revision: 10, draft }, 404);
  await post(owner, "revoke", { accountId });
  assert.equal((await artist.call(endpoint)).status, 403);
  const invalid = { scope: "card", design: { ...original.design, edition: randomUUID() } };
  assert.equal((await owner.call(freshPath, "POST", invalid)).status, 422);
  await post(owner, "delete", { id, revision: 10 });
  assert.deepEqual((await guest.call("/api/templates/edition/" + original.id)).data, original);
  assert.equal((await owner.call(freshPath, "POST", { scope: "card", design: original.design })).status, 422);
  for (const kind of ["invitation", "save-the-date"]) {
    const stationery = createDesign(
      "invitation",
      "Wedding",
      "scene-invite-rosewater-v2",
      kind === "save-the-date" ? kind : undefined,
    );
    const sample = { ...draft, design: stationery, kind, layers: [art("diamond", "front", "#ff00aa")] };
    const { id: project } = await post(owner, "create", { draft: sample, original: stationery.template });
    await post(owner, "submit", { id: project, revision: 1, draft: sample });
    await post(owner, "publish", { id: project, revision: 2 });
    const catalog = (await guest.call("/api/templates")).data;
    assert.ok(catalog.replaced.includes(kind + "/" + stationery.template));
    const selection = catalog.editions.find((e) => e.kind === kind).design;
    assert.equal(selection.variant || selection.kind, kind);
    const address = "/api/host/composition-drafts/" + randomUUID();
    assert.equal(
      (await owner.call(address, "POST", { scope: kind, design: { ...selection, edition: original.id } }))
        .status,
      422,
    );
    assert.equal((await owner.call(address, "POST", { scope: kind, design: selection })).status, 200);
    await post(owner, "delete", { id: project, revision: 3 });
    assert.equal((await owner.call(freshPath, "POST", { scope: kind, design: selection })).status, 422);
    assert.equal((await owner.call(freshPath, "POST", { scope: kind, design: stationery })).status, 422);
    assert.deepEqual(
      (await guest.call("/api/templates/edition/" + selection.edition)).data.design,
      selection,
    );
  }
  await f.repo.run(
    "UPDATE designer_grants SET expires_at=? WHERE host_id<>?",
    new Date(0).toISOString(),
    accountId,
  );
  assert.equal((await other.call(endpoint)).status, 403);
}
