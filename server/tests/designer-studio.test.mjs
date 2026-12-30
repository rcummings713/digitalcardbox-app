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

import { authFixture } from "./auth-fixture.mjs";
import { starter } from "../../src/modules/design/artist.ts";
import { changeCollection } from "../../src/modules/design/studio-collection-change.ts";
import { art } from "../../src/ui/artist/layers.ts";
import { randomUUID } from "node:crypto";

for (const developerStudio of [false, true]) {
  test("Developer Studio access " + (developerStudio ? "in DEV requires a grant and MFA" : "is disabled by default"), async t => {
    const auth = authFixture({ mfa: true });
    const { host, other, repo, operator } = await setup(t, {
      authOptions: auth.options, ownerSubject: auth.initial.id, developerStudio,
    });
    const path = "/api/admin/studio", access = "/api/admin/access", mfa = "/api/admin/mfa";
    async function login(agent, user) {
      const result = await agent.call("/api/auth/login", "POST", {email: user.email, password: user.password});
      assert.equal(result.status, 200);
      return result.data.account.id;
    }
    async function verify(agent) {
      const enrolled = await agent.call(mfa, "POST", {action:"enroll"});
      assert.equal(enrolled.status, 200);
      const result = await agent.call(mfa, "POST", {action:"verify", factorId: enrolled.data.factorId, code:"123456"});
      assert.equal(result.status, 200);
    }
    await operator.login("operator@digitalcardbox.test");
    assert.equal((await operator.call(path)).status, 403);
    await login(host, auth.initial);
    const profile = async agent => (await agent.call("/api/session")).data.account;
    assert.deepEqual((await profile(host)).access, [{ role: "owner", devGallery: developerStudio }]);
    await verify(host);
    assert.equal((await host.call(path)).data.collectionEdit, developerStudio);
    if (!developerStudio) {
      const draft = starter("card");
      const created = await host.call(path, "POST", { action: "create", draft });
      assert.equal(created.status, 200);
      assert.equal((await host.call(path, "POST", { action: "save", id: created.data.id, revision: 1,
        draft: changeCollection(draft, "invitation") })).status, 422);
    }
    const user = auth.add("dev-designer@example.invalid");
    const accountId = await login(other, user);
    assert.equal((await other.call(path)).status, 403);
    const grant = {action:"grant", accountId, expectedEmail:user.email,
      expiresAt: new Date(repo.clock().getTime() + 86400000).toISOString()};
    assert.equal((await profile(other)).access, undefined);
    assert.equal((await host.call(access, "POST", grant)).status, 200);
    const developer = { role: "developer", studio: developerStudio, expiresAt: grant.expiresAt };
    assert.deepEqual((await profile(other)).access, [developer]);
    const saved = await other.call("/api/host/profile", "PATCH", { name: "Developer" });
    assert.equal(saved.data.account.adminRole, "developer");
    assert.deepEqual(saved.data.account.access, [developer]);
    assert.equal((await other.call("/api/host/profile", "PATCH", { access: [{role: "owner"}] })).status, 422);
    assert.equal((await other.call(path)).status, 403);
    await verify(other);
    const result = await other.call(path);
    if (!developerStudio) return assert.equal(result.status, 403);
    assert.equal(result.status, 200);
    assert.deepEqual(result.data.scopes, collectionKeys);
    assert.deepEqual(result.data.removal, {scopes:[], canHide:false, canDelete:false});
    assert.equal((await other.call(access)).status, 403);
    const draft = starter("card", originals("card")[0]);
    const create = {action:"create", draft};
    const privateDraft = await host.call(path, "POST", create);
    const created = await other.call(path, "POST", create);
    assert.equal(created.status, 200);
    assert.deepEqual((await other.call(path)).data.projects.map(r => r.id), [created.data.id]);
    const edit = {id:created.data.id, revision:1, draft:{...draft, rights:"test artwork", cleared:true}};
    assert.equal((await other.call(path, "POST", {...edit, action:"save", id:privateDraft.data.id})).status, 404);
    assert.equal((await other.call(path, "POST", {...edit, action:"delete"})).status, 403);
    assert.equal((await other.call(path, "POST", {...edit, action:"submit"})).status, 200);
    assert.equal((await other.call(path, "POST", {...edit, revision:2, action:"publish"})).status, 403);
    assert.equal((await other.call(path, "POST", {action:"preview-assignment", assignee:accountId, scopes:["card"]})).status, 403);
    const artist = { role: "designer", scopes: ["card"], expiresAt: grant.expiresAt, canHide: true, canDelete: false };
    assert.equal((await host.call(path, "POST", { ...grant, scopes: artist.scopes, canHide: true })).status, 200);
    assert.deepEqual((await profile(other)).access, [developer, artist]);
    assert.equal((await host.call(access, "POST", {action:"revoke", accountId})).status, 200);
    assert.deepEqual((await profile(other)).access, [artist]);
    assert.equal((await host.call(path, "POST", {action:"revoke", accountId})).status, 200);
    assert.equal((await profile(other)).access, undefined);
    assert.equal((await other.call(path)).status, 403);
  });
}

test("DEV reclassifies a draft with scope and revision checks and keeps published editions pinned", async t => {
  const auth = authFixture({ mfa: true });
  const { host, other, guest, repo } = await setup(t, {
    authOptions: auth.options, ownerSubject: auth.initial.id, developerStudio: true,
  });
  const path = "/api/admin/studio";
  const mfa = "/api/admin/mfa";
  async function login(agent, user) {
    const loggedIn = await agent.call("/api/auth/login", "POST", { email: user.email, password: user.password });
    assert.equal(loggedIn.status, 200);
    return loggedIn.data.account.id;
  }
  async function verify(agent) {
    const enrollment = await agent.call(mfa, "POST", { action: "enroll" });
    assert.equal(enrollment.status, 200);
    assert.equal((await agent.call(mfa, "POST", {
      action: "verify", factorId: enrollment.data.factorId, code: "123456",
    })).status, 200);
  }
  async function post(agent, action, body, expected = 200) {
    const result = await agent.call(path, "POST", { action, ...body });
    assert.equal(result.status, expected, action + " " + JSON.stringify(result.data).slice(0, 260));
    return result.data;
  }
  await login(host, auth.initial);
  await verify(host);
  const artist = auth.add("collection-artist@example.invalid");
  const accountId = await login(other, artist);
  const grant = { accountId, expectedEmail: artist.email, scopes: ["card"],
    expiresAt: new Date(repo.clock().getTime() + 86400000).toISOString() };
  await post(host, "grant", grant);
  await verify(other);
  assert.equal((await other.call(path)).data.collectionEdit, true);

  const card = { ...starter("card"), name: "Collection rehearsal", credit: "Artist", source: "Fixture",
    rights: "Reproduction and editing", cleared: true };
  const invitation = changeCollection(card, "invitation");
  const created = await post(host, "create", { draft: card });
  const id = created.id;
  await post(host, "submit", { id, revision: 1, draft: card });
  await post(host, "save", { id, revision: 2, draft: invitation }, 409);
  const released = await post(host, "publish", { id, revision: 2 });
  const oldEdition = released.projects.find(p => p.id === id).live_id;
  const oldPublic = (await guest.call("/api/templates/edition/" + oldEdition)).data;
  const draftId = randomUUID();
  const customerDraft = "/api/host/composition-drafts/" + draftId;
  const savedCard = { scope: "card", design: oldPublic.design };
  assert.equal((await host.call(customerDraft, "POST", savedCard)).status, 200);

  await post(host, "assign", { id, revision: 3, assignee: accountId });
  await post(other, "save", { id, revision: 4, draft: invitation }, 403);
  await post(host, "save", { id, revision: 4, draft: invitation }, 422);
  await post(host, "grant", { ...grant, scopes: ["card", "invitation"] });
  await post(other, "save", { id, revision: 3, draft: invitation }, 409);
  await post(other, "submit", { id, revision: 4, draft: invitation }, 409);
  await post(other, "save", { id, revision: 4, draft: invitation });
  const reloaded = (await other.call(path)).data.projects.find(p => p.id === id);
  assert.equal(reloaded.kind, "invitation");
  assert.equal(reloaded.draft.design.kind, "invitation");
  assert.equal(reloaded.live_id, oldEdition);
  const catalog = async () => (await guest.call("/api/templates")).data.editions;
  assert.deepEqual((await catalog()).map(p => [p.kind, p.id]), [["card", oldEdition]]);
  assert.ok((await other.call(path + "/history/" + id)).data.events.some(e => e.action.includes("card → invitation")));

  await post(other, "submit", { id, revision: 5, draft: reloaded.draft });
  await post(other, "publish", { id, revision: 6 }, 403);
  await post(host, "publish", { id, revision: 6 });
  const [current] = await catalog();
  assert.equal(current.kind, "invitation");
  assert.notEqual(current.id, oldEdition);
  const saved = (await host.call("/api/host/composition-drafts")).data.drafts.find(draft => draft.id === draftId);
  assert.equal(saved.design.edition, oldEdition);
  assert.equal((await host.call(customerDraft, "POST", { ...savedCard, previousSave: saved.savedAt })).status, 200);
  assert.deepEqual((await guest.call("/api/templates/edition/" + oldEdition)).data, oldPublic);

  await post(host, "restore", { id, revision: 7, edition: oldEdition });
  const restored = (await host.call(path)).data.projects.find(p => p.id === id);
  assert.equal(restored.kind, "card");
  assert.equal(restored.draft.design.version, 2);
  assert.equal(restored.live_id, current.id);

  const original = originals("invitation")[0];
  const managed = await post(host, "create", { draft: starter("invitation", original), original: original.id });
  await post(host, "save", { id: managed.id, revision: 1,
    draft: changeCollection(starter("invitation", original), "save-the-date") }, 422);
});

test("Collection conversions preserve imported cover artwork, typography and animation references", () => {
  const invitation = { ...starter("invitation"), importDigest: "0".repeat(64) };
  const message = invitation.design.blocks.find(block => block.id === "message");
  message.color = "#112233";
  message.lineStyles = [{ bold: true }, { italic: true }];
  const sheets = [randomUUID()];
  invitation.layers.push({ ...art("image", "front", "#ffffff"), asset: randomUUID(), locked: true,
    originalPrint: { poster: randomUUID(), frames: 2, sheets, areas: [
      { id: "message", x: 5, y: 72, width: 80, height: 15 },
    ] },
    sequence: { frames: 2, duration: 200, reveal: 90, sheets, labels: [
      { block: "message", color: "#112233", x: 5, y: 72, width: 80, height: 15 },
    ] } });
  const announcement = changeCollection(invitation, "save-the-date");
  assert.equal(announcement.design.variant, "save-the-date");
  assert.deepEqual(announcement.layers, invitation.layers);
  const card = changeCollection(announcement, "card");
  validateBlueprint({ ...card, credit: "Artist", source: "Fixture", rights: "Fixture", cleared: true }, true);
  assert.equal(card.design.variant, undefined);
  assert.equal(card.design.blocks.find(block => block.id === "message").panel, "insideRight");
  const coverMessage = card.design.blocks.find(block => block.id === "cover-message");
  assert.equal(coverMessage.panel, "front");
  assert.deepEqual(coverMessage.lineStyles, message.lineStyles);
  assert.equal(card.layers[0].originalPrint.areas[0].id, coverMessage.id);
  assert.equal(card.layers[0].sequence.labels[0].block, coverMessage.id);
  card.layers.push(art("heart", "insideRight", "#ffffff"));
  const stationery = changeCollection(card, "save-the-date");
  assert.equal(stationery.layers.length, 1);
  assert.equal(stationery.design.envelope, undefined);
  assert.equal(stationery.design.blocks.find(block => block.id === "message").text, "");
  assert.equal(stationery.design.blocks.find(block => block.id === coverMessage.id).text, message.text);
  assert.equal(stationery.layers[0].originalPrint.areas[0].id, coverMessage.id);
});
