import assert from "node:assert/strict";
import { authFixture } from "./auth-fixture.mjs";
import { originals, starter, collectionKeys } from "../../src/modules/design/artist.ts";

export async function bulkWorkflow(t, setup) {
  const auth = authFixture({mfa: true});
  const f = await setup(t, {authOptions: auth.options, ownerSubject: auth.initial.id});
  const {host: owner, other: artist, operator: second} = f;
  const path = "/api/admin/studio";
  async function post(agent, action, data = {}, status = 200) {
    const response = await agent.call(path, "POST", {action, ...data});
    assert.equal(response.status, status, action + " " + JSON.stringify(response.data.error));
    return response.data;
  }
  async function login(agent, user) {
    const response = await agent.call("/api/auth/login", "POST", {email: user.email, password: user.password});
    return response.data.account.id;
  }
  async function verify(agent) {
    const mfa = "/api/admin/mfa";
    const enrolled = await agent.call(mfa, "POST", {action: "enroll"});
    assert.equal((await agent.call(mfa, "POST", {action: "verify", factorId: enrolled.data.factorId, code: "123456"})).status, 200);
  }
  await login(owner, auth.initial);
  await post(owner, "preview-assignment", {}, 403);
  await verify(owner);
  const user = auth.add("artist-bulk@example.invalid"), other = auth.add("other@example.invalid");
  const assignee = await login(artist, user), secondId = await login(second, other);
  const expiresAt = new Date(f.repo.clock().getTime() + 86400000).toISOString();
  const scopes = collectionKeys;
  const grant = {accountId: assignee, expectedEmail: user.email, expiresAt, scopes};
  const selection = {assignee, scopes};
  await post(owner, "grant", grant);
  await post(owner, "grant", {...grant, accountId: secondId, expectedEmail: other.email, scopes:["card"]});
  await verify(artist);
  await post(artist, "preview-assignment", selection, 403);
  await post(artist, "assign-templates", selection, 403);
  await post(owner, "preview-assignment", {assignee: secondId, scopes}, 422);
  await post(owner, "preview-assignment", {assignee, scopes:[]}, 422);
  const cards = originals("card");
  const whole = await post(owner, "preview-assignment", selection);
  const catalog = scopes.flatMap(originals);
  assert.equal(whole.count, catalog.length);
  assert.equal(whole.designs, new Set(catalog.map(item => item.artwork || item.id)).size);
  assert.equal(whole.templateIds, new Set(catalog.map(item => item.id)).size);
  assert.ok(whole.designs < whole.templateIds && whole.templateIds < whole.count);
  async function manage(i) {
    const draft = starter("card", cards[i]);
    return {id:(await post(owner, "create", {draft,original: cards[i].id})).id, revision:1, draft};
  }
  const reserved = await manage(0), review = await manage(1), retired = await manage(2);
  await post(owner, "assign", {...reserved, assignee:secondId});
  await post(owner, "submit", {...review, draft:{...review.draft,rights:"test artwork",cleared:true}});
  await post(owner, "archive", retired);
  const before = (await f.guest.call("/api/templates")).data;
  const stale = await post(owner, "preview-assignment", selection);
  assert.equal((await artist.call(path)).data.projects.length, 0);
  const free = await manage(3);
  await post(owner, "assign-templates", {...selection, preview:stale.preview}, 409);
  assert.equal((await artist.call(path)).data.projects.length, 0);
  const plan = await post(owner, "preview-assignment", selection);
  const total = scopes.reduce((n,k) => n + originals(k).length, 0);
  assert.equal(plan.count, total - 3);
  assert.equal(plan.other, 1);
  assert.equal(plan.locked, 2);
  assert.equal(plan.existing, 1);
  const input = {...selection, preview:plan.preview};
  await post(owner, "assign-templates", {...input, scopes:["card"]}, 409);
  const result = await post(owner, "assign-templates", input);
  assert.equal(result.count, plan.count);
  assert.deepEqual((await f.guest.call("/api/templates")).data, before);
  const library = (await artist.call(path)).data.projects;
  assert.equal(library.length, result.count);
  assert.equal(library.find(row => row.id === free.id).revision, 2);
  assert.equal(library.filter(row => row.kind === "card").length, cards.length - 3);
  assert.equal(new Set(library.map(row => row.kind + "/" + row.original)).size, result.count);
  assert.equal((await f.repo.one("SELECT COUNT(*) AS n FROM template_history WHERE action='bulk assign'")).n, plan.count);
  await post(owner, "assign-templates", input, 409);
  assert.equal((await post(owner, "preview-assignment", selection)).count, 0);
  await post(artist, "save", reserved, 404);
  const project = library.find(r => r.kind === "invitation");
  const edit = {id:project.id, revision:project.revision, draft:{...project.draft, name:"Revised by artist"}};
  await post(artist, "save", edit);
  const history = path + "/history/" + project.id;
  const changes = (await owner.call(history)).data.events;
  assert.deepEqual(changes.map(e => e.action), ["save", "bulk assign"]);
  assert.equal(changes[0].user, user.email);
  assert.equal(changes[1].user, auth.initial.email);
  assert.ok((await owner.call(path + "/history/" + free.id)).data.events.some(e => e.action === "create"));
  await post(artist, "publish", {...edit, revision:2}, 403);
  await post(owner, "revoke", {accountId:assignee});
  await post(owner, "assign-templates", input, 422);
  assert.equal((await artist.call(history)).status, 403);
  assert.equal((await artist.call(path)).status, 403);
}
