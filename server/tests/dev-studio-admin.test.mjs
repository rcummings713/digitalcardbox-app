import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { readFileSync } from "node:fs";
import { strToU8, zipSync } from "fflate";
import { art } from "../../src/ui/artist/layers.ts";
import { studioAdminExpiry } from "../admin-access.mjs";
import { hash } from "../domain/identity.mjs";
import { starter } from "../../src/modules/design/artist.ts";
import { setup, clock } from "./helpers.mjs";
import { authFixture } from "./auth-fixture.mjs";

const studio = "/api/admin/studio", mfa = "/api/admin/mfa";
const lifetime = 30 * 86400000;
const grant = (issuer, id, issued) => issued + "." + hash(issuer + "/" + id);
async function fixture(t, overrides = {}, full = false, shift = 0) {
  const provider = authFixture({ mfa: true });
  const tester = provider.add("studio-test@example.invalid");
  const account = randomUUID(), issuer = provider.options.url;
  const f = await setup(t, {
    authOptions: provider.options, hosted: true, environment: "dev", developerStudio: true,
    ownerSubject: provider.initial.id,
    devStudioAdmin: grant(issuer, account, clock().getTime() - lifetime + 30000),
    ...(full ? { devAdminGrant: Math.floor((clock().getTime()+30000+shift)/1000) + ':' + account } : {}),
    ...overrides,
  });
  f.auth.origin = f.base;
  f.repo.run("INSERT INTO hosts(id,email,name,role,password_salt,password_hash) VALUES(?,?,?,'host',?,?)",
    account, tester.email, "Studio tester", randomUUID(), randomUUID());
  f.repo.run("INSERT INTO auth_subjects VALUES(?,?,?,?,?)", issuer, tester.id, account,
    tester.email_confirmed_at, f.repo.now());
  return { ...f, tester, provider };
}

async function login(agent, {email, password}) {
  const res = await agent.call("/api/auth/login", "POST", {email, password});
  assert.equal(res.status, 200);
  return res.data.account.id;
}
async function verify(agent) {
  const enrollment = await agent.call(mfa, "POST", { action: "enroll" });
  assert.equal(enrollment.status, 200);
  const result = await agent.call(mfa, "POST", {
    action: "verify", factorId: enrollment.data.factorId, code: "123456",
  });
  assert.equal(result.status, 200);
}
async function post(agent, action, body = {}, expected = 200) {
  const res = await agent.call(studio, "POST", {action, ...body});
  assert.equal(res.status, expected, JSON.stringify(res.data).slice(0,200));
  return res.data;
}
const draft = (kind, key) => ({ ...starter(kind), importDigest:key.repeat(64),
  source:"Synthetic", credit:"Studio", rights:"Test rights", cleared:true });

test("DEV Studio admin binding is tied to the verified account, issuer and a fixed 30-day window", () => {
  const now = clock().getTime(), id = "visitor-" + randomUUID(), issuer = "https://test.invalid";
  const binding = grant(issuer, id, now);
  assert.equal(studioAdminExpiry(binding,issuer,id,now),new Date(now+lifetime).toISOString());
  assert.equal(studioAdminExpiry(binding,issuer,id,now-1),null);
  assert.equal(studioAdminExpiry(binding,issuer,id,now+lifetime),null);
  assert.equal(studioAdminExpiry(binding,issuer,randomUUID(),now),null);
  assert.equal(studioAdminExpiry(binding,"https://other.invalid",id,now),null);
  for (const invalid of ["", null, binding+"x", true, id, "tester@example.invalid"])
    assert.equal(studioAdminExpiry(invalid,issuer,id,now),null);
});

for (const opts of [{environment:"test"}, {environment:"prod",production:true}, {production:true},
    {hosted:false}, {developerStudio:false}, {devStudioAdmin:""}]) {
  test("Studio test grant disabled for " + JSON.stringify(opts), async t => {
    const {host,tester} = await fixture(t,opts,true);
    await login(host,tester);
    assert.equal((await host.call(mfa)).status,403);
    assert.equal((await host.call(studio)).status,403);
  });
}

test("Studio tester uses independent MFA and can replace DEV originals without access to other accounts", async t => {
  const {host,other:owner,operator,guest,repo,auth,provider,tester} = await fixture(t);
  const accountId = await login(host,tester);
  const origin = auth.origin;
  auth.origin = "https://other.invalid";
  assert.equal((await host.call(mfa)).status,403);
  auth.origin = origin;
  const status = (await host.call(mfa)).data;
  assert.equal(status.role,"studio-admin");
  assert.equal(status.verified,false);
  assert.deepEqual((await host.call("/api/session")).data.account.access,
    [{ role: "studio-admin", expiresAt: status.studioExpiresAt }]);
  assert.equal(Date.parse(status.studioExpiresAt),clock().getTime()+30000);
  assert.equal((await host.call(studio)).status,403);
  await post(host,"preview-dev-gallery",{},403);
  await verify(host);
  await login(operator,provider.add("unrelated@example.invalid"));
  assert.equal((await operator.call(mfa)).status,403);
  await login(owner,provider.initial);
  await verify(owner);
  assert.equal((await owner.call(mfa)).data.role,"owner");
  assert.equal((await owner.call("/api/admin/access")).status,200);
  for (const path of ["/api/admin/access","/api/admin/summary","/api/admin/promotions","/api/admin/bulk-discounts","/api/admin/diagnostics"])
    assert.equal((await host.call(path)).status,403);
  assert.equal((await host.call(studio,"POST",{action:"create"},{"x-csrf-token":""})).status,403);
  for (const action of ["grant","revoke","preview-assignment","assign-templates"]) await post(host,action,{},403);
  const hidden = await post(owner,"stage-dev-import",{draft:draft("card","a")});
  const library = (await host.call(studio)).data;
  assert.deepEqual(library.projects,[]);
  assert.deepEqual(library.grants,[]);
  assert.equal(library.devGallery,true);
  await post(host,"publish",hidden,404);
  const image = readFileSync(new URL("../../public/images/wedding-welcome-small.webp",import.meta.url)).toString("base64");
  const asset = (await post(owner,"upload",{image},201)).id;
  const privateDraft = { ...draft("card","c"), layers:[{...art("image","front","#222222"), asset}] };
  await post(host,"stage-dev-import",{draft:privateDraft},422);
  const personal = await post(host,"create",{draft:draft("card","c")});
  await post(owner,"submit",{draft:privateDraft,id:personal.id,revision:1});
  await post(host,"publish",{id:personal.id,revision:2},403);
  assert.equal((await guest.call("/api/templates/art/"+asset)).status,404);
  const selection=[];
  for (const kind of ["card","invitation","save-the-date"]) {
    selection.push(await post(host,"stage-dev-import",{draft:draft(kind,String(selection.length))}));
  }
  await post(host,"preview-dev-gallery",{selection:[hidden,...selection.slice(1)]},409);
  await post(host,"assign",selection[0],403);
  await post(host,"delete",selection[0],403);
  const {preview,hide}=await post(host,"preview-dev-gallery",{selection});
  assert.ok(hide>800);
  await post(host,"replace-dev-gallery",{preview:"wrong",selection},409);
  await post(host,"replace-dev-gallery",{preview,selection});
  const publicData = (await guest.call("/api/templates")).data;
  assert.equal(publicData.editions.length,3);
  assert.equal(publicData.replaced.length,hide);
  assert.equal((await host.call(studio)).data.projects.length,4);
  assert.equal(repo.one("SELECT count(*) AS n FROM template_history WHERE action='publish' AND actor=?",accountId).n,3);
  const item = selection[0];
  await post(host,"archive",{...item,revision:3});
  await post(host,"unarchive",{...item,revision:4});
  const another = await post(host,"stage-dev-import",{draft:draft("card","b")});
  await post(host,"publish",another);
  repo.clock = () => new Date(clock().getTime()+30000);
  assert.equal((await host.call(mfa)).status,403);
  assert.equal((await host.call("/api/session")).data.account.access, undefined);
  await post(host,"archive",{...item,revision:5},403);
  assert.equal((await owner.call(studio)).status,200);
});

test("DEV corrections bind the prior edition, assets and approval to the original author", async t => {
  const {host, other: owner, provider, tester, guest} = await fixture(t);
  await login(host,tester);
  const image = readFileSync(new URL("../../public/images/wedding-welcome-small.webp",import.meta.url)).toString("base64");
  const bundle = {image:[image,image],selection:[randomUUID(),randomUUID()]};
  await post(host,"upload-dev-sheets",bundle,403);
  await verify(host);
  await login(owner,provider.initial);
  await verify(owner);
  await post(host,"upload-dev-sheets",{...bundle,image:[image,"not an image"]},422);
  const {ids} = await post(host,"upload-dev-sheets",bundle,201);
  assert.equal(new Set(ids).size,2);
  assert.deepEqual((await post(host,"upload-dev-sheets",bundle,201)).ids,ids);
  const original = draft("card","b");
  const staged = await post(host,"stage-dev-import",{draft:original});
  await post(host,"publish",staged);
  const [old] = (await guest.call("/api/templates")).data.editions;
  const background = {...art("image","front","#000000"),asset:ids[0],locked:true};
  const photo = {...art("image","front","#111111"),asset:ids[1],customerPhoto:true};
  const poster = (await post(host,"upload",{image},201)).id;
  background.originalPrint = {poster,frames:0,sheets:[],areas:[{id:photo.id,x:0,y:0,width:50,height:50}]};
  const candidate = {id:old.project,revision:3,edition:old.id,draft:{...original,layers:[background,photo]}};
  const selection = [candidate];
  await post(owner,"preview-dev-revisions",{selection},409);
  await post(host,"preview-dev-revisions",{selection:[candidate,candidate]},422);
  await post(host,"preview-dev-revisions",{selection:[{...candidate,edition:randomUUID()}]},409);
  await post(host,"preview-dev-revisions",{selection:[{...candidate,draft:{...candidate.draft,credit:"Other"}}]},409);
  const {preview} = await post(host,"preview-dev-revisions",{selection});
  const changed = structuredClone(selection);
  changed[0].draft.layers[0].x=7;
  await post(host,"publish-dev-revisions",{preview,selection:changed},409);
  assert.equal((await guest.call("/api/templates/art/"+poster)).status,404);
  assert.deepEqual((await guest.call("/api/templates")).data.editions,[old]);
  await post(host,"publish-dev-revisions",{preview,selection});
  const next=(await guest.call("/api/templates")).data.editions;
  assert.equal(next.length,1);
  assert.equal(next[0].edition_no,2);
  assert.equal(next[0].layers[0].originalPrint.areas[0].id,next[0].design.images[0].id);
  assert.deepEqual((await guest.call("/api/templates/edition/"+old.id)).data,old);
  await post(host,"publish-dev-revisions",{preview,selection},409);
});

test("DEV name batches preserve reviewed content, history and project identity", async t => {
  const {host, tester, guest, other, provider} = await fixture(t);
  await login(host,tester);
  await verify(host);
  await login(other,provider.initial);
  await verify(other);
  for (const [kind,key] of [["card","a"],["save-the-date","b"]]) {
    const staged = await post(host,"stage-dev-import",{draft:{...draft(kind,key),name:key+" · example"}});
    await post(host,"publish",staged);
  }
  const gallery = async () => (await guest.call("/api/templates")).data.editions;
  const before = await gallery();
  const selection = before.map(e=>({id:e.project, revision:3, edition:e.id, previousName:e.name, newName:e.name[0]}));
  const previewAction = "preview-dev-revisions", publishAction = "publish-dev-revisions";
  await post(other,previewAction,{selection},409);
  const changeLast = patch => [selection[0], {...selection[1], ...patch}];
  await post(host,previewAction,{selection:changeLast({previousName:"stale"})},409);
  await post(host,previewAction,{selection:changeLast({draft:draft("card","a")})},422);
  await post(host,previewAction,{selection:changeLast({newName:""})},422);
  await post(host,previewAction,{selection:changeLast({newName:undefined})},422);
  const {preview} = await post(host,previewAction,{selection});
  await post(host,publishAction,{preview,selection:changeLast({newName:"Other"})},409);
  assert.deepEqual(await gallery(),before);
  await post(host,publishAction,{preview,selection});
  const after = await gallery();
  assert.equal(after.length,2);
  for (const old of before) {
    const current = after.find(e=>e.project===old.project);
    assert.deepEqual(current,{...old, name:old.name[0], id:current.id, edition_no:2,
      design:{...old.design,edition:current.id}});
    assert.deepEqual((await guest.call("/api/templates/edition/"+old.id)).data,old);
  }
  await post(host,publishAction,{preview,selection},409);
});

test("DEV storage quota stops the transfer instead of retrying the short upload window", async t => {
  const {repo, guest} = await fixture(t);
  const read = repo.all.bind(repo);
  t.mock.method(repo, "all", (sql, ...params) => {
    if (sql.includes("FROM template_projects"))
      throw Error("Exceeded allowed rows read in Durable Objects free tier. [internal details]");
    return read(sql, ...params);
  });
  const res = await guest.call("/api/templates");
  assert.equal(res.status, 503);
  assert.equal(res.data.error.code, "daily_storage_limit");
  assert.match(res.data.error.message, /00:00 UTC/);
  assert.doesNotMatch(res.data.error.message, /internal details/);
});

test("Studio looks up the current revision without scanning other projects' history", async t => {
  const {repo, host, tester} = await fixture(t);
  await login(host, tester);
  await verify(host);
  const item = await post(host, "stage-dev-import", {draft: draft("card", "c")});
  const actor = repo.one("SELECT creator FROM template_projects WHERE id=?", item.id).creator;
  repo.run(`WITH RECURSIVE n(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM n WHERE i<4500)
    INSERT INTO template_history SELECT 'event-'||i, ?, 'other-'||i, 'upload', 1, ? FROM n`, actor, repo.now());
  const read = repo.one.bind(repo);
  const plans = [];
  t.mock.method(repo, "one", (sql, ...params) => {
    if (sql.includes("JOIN template_history")) {
      plans.push(repo.all("EXPLAIN QUERY PLAN " + sql, ...params).map(row => row.detail));
    }
    return read(sql, ...params);
  });
  await post(host, "publish", item);
  assert.ok(plans.length);
  for (const plan of plans) {
    assert.ok(plan.some(step => step.includes("template_project_revision")), plan.join("\n"));
    assert.ok(!plan.some(step => step.startsWith("SCAN t ")), plan.join("\n"));
  }
});

test("workspace reads only the current actor's latest activity after a large import", async t => {
  const {repo, host, tester} = await fixture(t);
  const actor = await login(host, tester);
  const other = repo.one("SELECT id FROM hosts WHERE id<>? LIMIT 1", actor).id;
  repo.run(`WITH RECURSIVE n(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM n WHERE i<6000)
    INSERT INTO audit SELECT 'upload-'||i, CASE WHEN i%2=0 THEN ? ELSE ? END, NULL,
      'Studio upload '||i, strftime('%Y-%m-%dT%H:%M:%fZ', ?, '+'||i||' seconds') FROM n`,
    actor, other, repo.now());
  const all = repo.all.bind(repo);
  let plan;
  t.mock.method(repo, "all", (sql, ...params) => {
    if (sql.includes("FROM audit WHERE actor_id=")) {
      plan = all("EXPLAIN QUERY PLAN " + sql, ...params).map(row => row.detail).join("\n");
    }
    return all(sql, ...params);
  });
  const result = await host.call("/api/host/workspace");
  assert.equal(result.status, 200);
  assert.deepEqual(result.data.audit, Array.from({length: 50}, (_, i) => "Studio upload " + (6000 - i * 2)));
  assert.match(plan, /SEARCH audit USING INDEX audit_actor_recent/);
  assert.doesNotMatch(plan, /SCAN audit|TEMP B-TREE/);
});

test("scoped DEV reviewers attach private feedback, edit submissions and publish the revised edition", async t => {
  const { host: reviewer, other: owner, operator: artist, guest, tester, provider, repo, base } = await fixture(t);
  const artistUser = provider.add("review-artist@example.invalid");
  const author = await login(artist, artistUser);
  const reviewerId = await login(reviewer, tester);
  await login(owner, provider.initial);
  await verify(owner);
  await verify(reviewer);
  const artistGrant = { accountId: author, expectedEmail: artistUser.email,
    scopes: ["card", "invitation"], expiresAt: new Date(clock().getTime() + 86400000).toISOString() };
  await post(owner, "grant", artistGrant);
  await verify(artist);
  const card = draft("card", "e");
  const blank = await post(artist, "create", { draft:card });
  const { id } = blank;
  const project = rev => ({ id, revision: rev });
  const notes = studio + "/review/" + id;
  const image = readFileSync(new URL("../../public/images/wedding-welcome-small.webp",import.meta.url)).toString("base64");
  const { id: asset } = await post(artist, "upload", { ...project(1), image }, 201);
  card.layers = [{ ...art("image", "front", "#222222"), asset }];
  await post(artist, "submit", { ...project(1), draft:card });
  const invitation = draft("invitation", "f");
  const { id: other } = await post(artist, "create", { draft:invitation });
  await post(artist, "submit", { id:other, revision:1, draft:invitation });
  await post(reviewer, "publish", project(2), 404);
  await post(owner, "grant", { ...artistGrant, accountId:reviewerId, expectedEmail:tester.email,
    scopes:["card"], canReview:true });
  assert.deepEqual((await reviewer.call(studio)).data.projects.map(row => [row.id, row.canReview, row.reviewOnly]), [[id,true,true]]);
  assert.equal((await reviewer.call(studio + "/review/" + other)).status, 404);
  await post(reviewer, "assign", project(2), 403);
  await post(artist, "review-save", { ...project(2), draft:card }, 403);
  await post(reviewer, "comment", { ...project(2), feedback:"Private feedback" }, 200);
  await post(reviewer, "changes", { ...project(2), feedback:"Stale feedback" }, 409);
  const bytes = Buffer.from("Private reference\n");
  const file = { name:"Designer’s notes.txt", encoded:bytes.toString("base64") };
  await post(reviewer, "changes", { ...project(3), feedback:"Update the headline.", attachments:[file, { ...file, name:"fake.pdf" }] }, 422);
  assert.equal(repo.one("SELECT count(*) AS n FROM template_review_files").n, 0);
  const document = { name:"Reference.docx", encoded:Buffer.from(zipSync({
    "[Content_Types].xml": strToU8("<Types/>"), "_rels/.rels": strToU8("<Relationships/>"),
    "word/document.xml": strToU8("<document/>"),
  })).toString("base64") };
  const pdf = { name:"Reference.pdf", encoded:Buffer.from("%PDF-1.7\n%%EOF\n").toString("base64") };
  await post(reviewer, "changes", { ...project(3), feedback:"Update the headline.", attachments:[file, document, pdf] });
  assert.equal((await reviewer.call(notes)).status, 404);
  const returned = await artist.call(notes);
  assert.equal(returned.status, 200);
  assert.deepEqual(returned.data.map(note => [note.kind, note.revision, note.text]), [
    ["changes", 3, "Update the headline."], ["comment", 2, "Private feedback"],
  ]);
  assert.equal(returned.data[0].files.length, 3);
  const attachment = returned.data[0].files.find(item => item.name === file.name);
  assert.equal(attachment.name, file.name);
  assert.equal(attachment.size, bytes.length);
  assert.notEqual(repo.one("SELECT ciphertext FROM template_review_files WHERE id=?", attachment.id).ciphertext, file.encoded);
  const download = studio + "/review-file/" + attachment.id;
  assert.equal((await guest.call(download)).status, 401);
  assert.equal((await reviewer.call(download)).status, 404);
  assert.equal((await guest.call("/api/templates/art/" + attachment.id)).status, 404);
  const artistCookie = [...artist.jar.values()].map(cookie => cookie.pair).join("; ");
  const response = await fetch(base + download, { headers: { cookie:artistCookie } });
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-disposition"), /^attachment; filename\*=UTF-8''/);
  assert.equal(response.headers.get("content-type"), "application/octet-stream");
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes);
  await post(artist, "submit", { ...project(4), draft:card });
  const raw = await fetch(base + studio + "/art/" + asset, { headers:{ cookie:[...reviewer.jar.values()].map(cookie => cookie.pair).join("; ") } });
  assert.equal(raw.status, 200);
  await post(reviewer, "review-save", { ...project(5), draft:invitation }, 422);
  await post(reviewer, "review-save", { ...project(5), draft:{ ...card, name:"Reviewer’s revised template" } });
  assert.equal((await guest.call("/api/templates")).data.editions.length, 0);
  await post(owner, "publish", project(5), 409);
  await post(reviewer, "publish", project(6));
  const [published] = (await guest.call("/api/templates")).data.editions;
  assert.equal(published.name, "Reviewer’s revised template");
  assert.doesNotMatch(JSON.stringify(published), /headline|feedback|notes\.txt|Private reference/);
  assert.equal((await artist.call(notes)).data.length, 2);
  await post(owner, "revoke", { accountId:reviewerId });
  await post(artist, "submit", { ...project(7), draft:card });
  await post(reviewer, "publish", project(8), 404);
});

test("UAT owner cannot enable delegated review or open private review endpoints", async t => {
  const { other:owner, host, tester, provider } = await fixture(t, { environment:"test" });
  const id = await login(host, tester);
  await login(owner, provider.initial);
  await verify(owner);
  await post(owner, "grant", { accountId:id, expectedEmail:tester.email, scopes:["card"],
    canReview:true, expiresAt:new Date(clock().getTime() + 86400000).toISOString() }, 422);
  assert.equal((await owner.call(studio + "/review/" + randomUUID())).status, 404);
});

test("a separately pinned DEV administrator uses their own MFA and loses all admin rights at the original expiry", async t => {
  const {host,other:owner,operator,provider,tester,repo,auth} = await fixture(t,{},true);
  const accountId = await login(host,tester);
  const ownerId = await login(owner,provider.initial);
  await verify(owner);
  const end = new Date(clock().getTime()+30000).toISOString();
  assert.deepEqual((await host.call("/api/session")).data.account.access,[{role:"dev-admin",expiresAt:end}]);
  const paths = ["/api/admin/access","/api/admin/promotions","/api/admin/bulk-discounts","/api/admin/sending",studio];
  for (const path of paths) assert.equal((await host.call(path)).status,403,path);
  await verify(host);
  assert.equal((await host.call(mfa)).data.role,"dev-admin");
  assert.equal((await owner.call(mfa)).data.role,"owner");
  for (const path of paths) assert.equal((await host.call(path)).status,200,path);
  const origin=auth.origin;
  auth.origin="https://preview.example.invalid";
  assert.equal((await host.call(mfa)).status,403);
  auth.origin=origin;
  const dev = provider.add("temporary@example.invalid");
  const id = await login(operator,dev);
  const grantDev = {action:"grant",accountId:id,expectedEmail:dev.email,expiresAt:end};
  const access="/api/admin/access";
  assert.equal((await host.call(access,"POST",grantDev,{"x-csrf-token":""})).status,403);
  for (const [key,email] of [[accountId,tester.email],[ownerId,provider.initial.email]]) {
    const self = {...grantDev,accountId:key,expectedEmail:email};
    assert.equal((await host.call(access,"POST",self)).status,422);
    await post(host,"grant",{...self,scopes:["card"]},422);
  }
  const after = {...grantDev,expiresAt:new Date(Date.parse(end)+1).toISOString()};
  assert.equal((await host.call(access,"POST",after)).status,422);
  await post(host,"grant",{...after,scopes:["card"]},422);
  assert.equal((await host.call(access,"POST",grantDev)).status,200);
  assert.equal((await operator.call(mfa)).data.role,"developer");
  await post(host,"grant",{...grantDev,scopes:["card"]});
  assert.equal((await host.call("/api/admin/summary")).status,403);
  repo.clock=()=>new Date(end);
  for(const path of paths) assert.equal((await host.call(path)).status,403,path);
  assert.equal((await host.call(mfa)).status,403);
  assert.equal((await operator.call(mfa)).status,403);
  assert.equal((await owner.call(access)).status,200);
});

test("a second DEV grant cannot follow a different Studio tester or a renewed expiry", async t => {
  const {host,tester}=await fixture(t,{devAdminGrant:Math.floor((clock().getTime()+30000)/1000)+":"+randomUUID()});
  await login(host,tester);
  await verify(host);
  assert.equal((await host.call(mfa)).data.role,"studio-admin");
  assert.equal((await host.call("/api/admin/access")).status,403);
});

test("a renewal for the same account does not inherit DEV administrator permissions", async t => {
  const {host,tester}=await fixture(t,{},true,1000);
  await login(host,tester);
  await verify(host);
  assert.equal((await host.call(mfa)).data.role,"studio-admin");
  assert.equal((await host.call("/api/admin/access")).status,403);
});
