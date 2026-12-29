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
