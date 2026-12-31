import { requireEdition } from "../designer-studio.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { analyzeImport } from "../template-import.mjs";
import { studioImageBytes } from "../studio-upload.mjs";
import { starter, validateBlueprint } from "../../src/modules/design/artist.ts";
import { validateDesign } from "../../src/modules/design/contracts.ts";
import { art } from "../../src/ui/artist/layers.ts";
import { cardArchive } from "../../src/modules/media/archive.ts";
import { setup } from "./helpers.mjs";
import { authFixture } from "./auth-fixture.mjs";

const evidence = {
  name: "test.mp4",
  digest: "a".repeat(64),
  words: "INVITATION TO [FOLLOW",
  duration: 12000,
  changes: [0, 0.3, 0],
};
test("lossless transparent Studio artwork retains alpha but drops the profile", () => {
  // Extended 1x1 WebP with an ICC profile and a lossless frame containing alpha.
  const header = Buffer.from("524946462800000057454250565038580a00000030000000000000000000", "hex");
  const profile = Buffer.from("49434350020000000102", "hex");
  const frame = Buffer.from("5650384c0d0000002f00000010071011118888fe0700", "hex");
  const input = Buffer.concat([header, profile, frame]);
  input.writeUInt32LE(input.length - 8, 4);
  const output = studioImageBytes(input.toString("base64"));
  assert.equal(output[20], 16);
  assert.equal(output.includes("ICCP"), false);
  assert.deepEqual(output.subarray(30), frame);
  assert.deepEqual(studioImageBytes(output.toString("base64")), output);
  for (const offset of [20, 52]) {
    const mismatch = Buffer.from(input);
    mismatch[offset] ^= 16;
    assert.throws(() => studioImageBytes(mismatch.toString("base64")));
  }
});

test("Studio accepts both sheet layouts and checks exact sheet counts and reviewed print", () => {
  const draft = starter("card");
  const image = { ...art("image", "front", "#222222"), asset: randomUUID(), locked: true };
  const sequence = { grid: "2x2", frames: 200, duration: 14000, reveal: 0,
    sheets: Array.from({length: 50}, () => randomUUID()) };
  const originalPrint = { poster: randomUUID(), frames: 5, sheets: [randomUUID(), randomUUID()],
    areas: [{id: "cover-greeting", x: 0, y: 0, width: 80, height: 20}] };
  const check = (patch, print = originalPrint) => validateBlueprint({
    ...draft, importDigest: evidence.digest, layers: [{ ...image, sequence: { ...sequence, ...patch }, originalPrint: print }],
  });
  assert.equal(check({}).layers[0].sequence.sheets.length, 50);
  assert.throws(() => check({grid: "1x1"}));
  assert.throws(() => check({grid: undefined}));
  assert.throws(() => check({sheets: sequence.sheets.slice(1)}));
  assert.throws(() => check({}, {...originalPrint, sheets: [randomUUID()]}));
  assert.throws(() => check({frames: 201, sheets: [...sequence.sheets, randomUUID()]}));
});
test("Classify wording before filenames, find a reveal, flag exact repeats and handle unclear files", () => {
  assert.deepEqual(
    analyzeImport({ ...evidence, name: "invitation.mp4" }, [
      { draft: { name: "Sky", importDigest: evidence.digest } },
    ]),
    { kind: "save-the-date", duplicate: "Sky", reveal: 6000 },
  );
  for (const [words, kind] of [
    ["Reserva la fecha", "save-the-date"],
    ["Te invitamos", "invitation"],
    ["Happy birthday", "card"],
    ["Birthday • Saturday, May 3 at 4:30 PM", "invitation"],
    ["Come celebrate our wedding. Full invitation coming soon", "save-the-date"],
    ["Formal invitation T0 follow", "save-the-date"],
    ["Invitación próximamente", "save-the-date"],
    ["Invitation and travel details to follow", "save-the-date"],
    ["Please reply by July 3", "invitation"],
    ["", ""],
  ])
    assert.equal(analyzeImport({ ...evidence, words }, []).kind, kind || null);
  for (const patch of [
    { duration: 30001 },
    { changes: [-1] },
    { words: "x".repeat(5001) },
    { digest: "abc" },
  ])
    assert.throws(() => analyzeImport({ ...evidence, ...patch }, []));
});

test("Invalid timeline, editable background and external media references fail validation", () => {
  const draft = starter("card");
  const image = { ...art("image", "front", "#222222"), asset: randomUUID() };
  const sequence = { frames: 8, duration: 1000, sheets: [randomUUID()], reveal: 500 };
  const label = { block: "cover-greeting", color: "#ffffff", x: 20, y: 10, width: 60, height: 20 };
  const linked = {
    ...draft,
    cleared: true,
    credit: "Test",
    source: "Test",
    rights: "Test",
    layers: [{ ...image, sequence: { ...sequence, labels: [label] } }],
  };
  assert.equal(validateBlueprint(linked, true).layers[0].sequence.labels[0].block, "cover-greeting");
  assert.throws(() =>
    validateBlueprint(
      {
        ...linked,
        layers: [{ ...image, sequence: { ...sequence, labels: [{ ...label, block: "missing" }] } }],
      },
      true,
    ),
  );
  for (const layer of [
    { ...image, sequence: { ...sequence, labels: [{ ...label, x: 90 }] } },
    { ...image, sequence: { ...sequence, labels: [{ ...label, color: "url(x)" }] } },
    { ...image, sequence: { ...sequence, frames: 21 } },
    { ...image, sequence: { ...sequence, reveal: 1000 } },
    { ...image, sequence: { ...sequence, sheets: ["https://example.invalid"] } },
    { ...image, sequence, customerPhoto: true },
    { ...image, width: 1, customerPhoto: true },
  ])
    assert.throws(() => validateBlueprint({ ...draft, layers: [layer] }));
  const stationery = starter("invitation");
  for (let i = 0; i < 10; i++)
    stationery.design.blocks.push({ ...stationery.design.blocks[0], id: "line-" + i });
  assert.throws(() => validateBlueprint(stationery));
  assert.equal(validateBlueprint({ ...stationery, importDigest: evidence.digest }).design.blocks.length, 14);
});

test("Only the approved template photos become customer layers. Published animation assets survive export.", async (t) => {
  const auth = authFixture({ mfa: true });
  const f = await setup(t, { authOptions: auth.options, ownerSubject: auth.initial.id });
  const { host: owner, guest, other: artist } = f;
  const api = "/api/admin/studio";
  const post = async (agent, action, body = {}, status = 200) => {
    const res = await agent.call(api, "POST", { action, ...body });
    assert.equal(res.status, status, JSON.stringify(res.data).slice(0, 200));
    return res.data;
  };
  async function login(agent, user) {
    const { email, password } = user;
    return (await agent.call("/api/auth/login", "POST", { email, password })).data.account.id;
  }
  async function verify(agent) {
    const { data } = await agent.call("/api/admin/mfa", "POST", { action: "enroll" });
    assert.equal(
      (
        await agent.call("/api/admin/mfa", "POST", {
          action: "verify",
          factorId: data.factorId,
          code: "123456",
        })
      ).status,
      200,
    );
  }
  await login(owner, auth.initial);
  await verify(owner);
  const user = auth.add("illustrator@example.invalid");
  const accountId = await login(artist, user);
  await post(owner, "grant", {
    accountId,
    expectedEmail: user.email,
    scopes: ["card"],
    expiresAt: new Date(f.repo.clock().getTime() + 86400000).toISOString(),
  });
  await post(artist, "analyze-import", { evidence }, 403);
  await verify(artist);
  assert.equal((await post(artist, "analyze-import", { evidence })).kind, "save-the-date");
  const image = readFileSync(
    new URL("../../public/images/wedding-welcome-small.webp", import.meta.url),
  ).toString("base64");
  const upload = async (agent) => (await post(agent, "upload", { image }, 201)).id;
  const background = await upload(artist),
    photo = await upload(artist),
    sheet = await upload(artist);
  const privateSheet = await upload(owner);
  const draft = {
    ...starter("card"),
    name: "Winter greeting",
    credit: "Studio",
    source: "Original",
    cleared: true,
    rights: "Approved",
    importDigest: evidence.digest,
    layers: [
      {
        ...art("image", "front", "#112233"),
        asset: background,
        locked: true,
        sequence: { frames: 12, duration: 1500, reveal: 500, sheets: [privateSheet] },
      },
      { ...art("image", "front", "#112233"), asset: photo, customerPhoto: true },
    ],
  };
  await post(artist, "create", { draft }, 422);
  draft.layers[0].sequence.sheets = [sheet];
  const { id } = await post(artist, "create", { draft });
  assert.equal((await post(artist, "analyze-import", { evidence })).duplicate, draft.name);
  await post(artist, "submit", { id, revision: 1, draft });
  assert.equal((await guest.call("/api/templates/art/" + sheet)).status, 404);
  await post(owner, "publish", { id, revision: 2 });
  const [edition] = (await guest.call("/api/templates")).data.editions;
  assert.equal(edition.importDigest, undefined);
  assert.equal(edition.layers.length, 1);
  assert.deepEqual(edition.layers[0].sequence.sheets, [sheet]);
  const doc = validateDesign(edition.design);
  assert.equal(doc.images.length, 1);
  assert.equal(doc.images[0].source, "template-" + photo);
  const url = "/api/host/composition-drafts/" + randomUUID();
  const save = (design, previousSave) => owner.call(url, "POST", { scope: "card", design, previousSave });
  const saved = await save(doc);
  assert.equal(saved.status, 200);
  for (const asset of [background, privateSheet, sheet]) {
    const forged = { ...doc, images: [{ ...doc.images[0], source: "template-" + asset }] };
    assert.equal((await save(forged, saved.data.draft.savedAt)).status, 422);
  }
  doc.images = [];
  doc.blocks.find((b) => b.id === "cover-greeting").text = "Changed";
  const edited = await save(doc, saved.data.draft.savedAt);
  assert.equal(edited.status, 200);
  assert.equal(edited.data.draft.design.images, undefined);
  assert.equal(edited.data.draft.design.blocks.find((b) => b.id === "cover-greeting").text, "Changed");
  const result = await cardArchive("Test", [{ design: doc }], (path, options) =>
    fetch(f.base + path, options),
  );
  assert.deepEqual(Object.keys(result.imageLayers).sort(), [sheet, background].sort());
  assert.equal((await guest.call("/api/templates/art/" + privateSheet)).status, 404);
});

test("Owner gallery replacement requires MFA and an unchanged review for all collections", async t => {
  const auth = authFixture({mfa:true});
  const {host:owner,guest,other:artist,repo} = await setup(t, {
    authOptions:auth.options, ownerSubject:auth.initial.id, developerStudio:true
  });
  const endpoint="/api/admin/studio";
  async function post(agent,action,input={},status=200){
    const res=await agent.call(endpoint,"POST",{action,...input});
    assert.equal(res.status,status,JSON.stringify(res.data).slice(0,200));
    return res.data;
  }
  async function login(agent,{email,password}){
    const id=(await agent.call("/api/auth/login","POST",{email,password})).data.account.id;
    return id;
  }
  async function verify(agent){
    const {data}=await agent.call("/api/admin/mfa","POST",{action:"enroll"});
    assert.equal((await agent.call("/api/admin/mfa","POST",{action:"verify",factorId:data.factorId,code:"123456"})).status,200);
  }
  await login(owner,auth.initial);
  await post(owner,"preview-dev-gallery",{},403);
  await verify(owner);
  assert.equal((await owner.call(endpoint)).data.devGallery,true);
  const user=auth.add("test-artist@example.invalid");
  await post(owner,"grant",{accountId:await login(artist,user),expectedEmail:user.email,scopes:["card"],expiresAt:new Date(repo.clock().getTime()+86400000).toISOString()});
  await verify(artist);
  await post(artist,"stage-dev-import",{},403);
  await post(artist,"replace-dev-gallery",{},403);
  const selection=[];
  for(const kind of ["card","invitation","save-the-date"]){
    const draft={...starter(kind), importDigest:String(selection.length).repeat(64), source:"Source",credit:"Studio",rights:"Approved",cleared:true};
    await post(owner,"stage-dev-import",{draft:{...draft,cleared:false}},422);
    selection.push(await post(owner,"stage-dev-import",{draft}));
    await post(owner,"stage-dev-import",{draft},409);
  }
  await post(owner,"preview-dev-gallery",{selection:selection.slice(1)},422);
  const {preview,hide}=await post(owner,"preview-dev-gallery",{selection});
  assert.ok(hide>800);
  await post(owner,"replace-dev-gallery",{preview:"stale",selection},409);
  assert.deepEqual((await guest.call("/api/templates")).data,{editions:[],replaced:[]});
  await post(owner,"replace-dev-gallery",{preview,selection});
  const {editions,replaced}=(await guest.call("/api/templates")).data;
  assert.equal(editions.length,3);
  assert.equal(replaced.length,hide);
  assert.equal(new Set(replaced).size,hide);
  for (const kind of ["card", "invitation", "save-the-date"]) {
    const blank = starter(kind).design;
    assert.doesNotThrow(() => requireEdition(repo, blank));
    const historical = { ...blank, template: "studio-rosewater-v1" };
    assert.ok(!replaced.includes(kind + "/" + historical.template));
    assert.throws(() => requireEdition(repo, historical), /no longer available/);
    assert.doesNotThrow(() => requireEdition(repo, historical, historical));
    assert.doesNotThrow(() => requireEdition(repo, editions.find(e => e.kind === kind).design));
  }
  await post(owner,"replace-dev-gallery",{preview,selection},409);
});

test("Original prints preserve unedited fields without restoring removed or edited content", async () => {
  const {printedAreas,dropStalePrint}=await import("../../src/modules/design/print.ts");
  const {artworkAssets}=await import("../../src/modules/design/artist.ts");
  const plan = {...starter("invitation"),importDigest:evidence.digest};
  const area = (id,x) => ({id,x,y:0,width:30,height:20});
  const areas=[area("title",0),area("details",50)];
  const print={poster:randomUUID(),frames:16,sheets:[randomUUID()],areas};
  const layer={...art("image","front","#112233"),locked:true,asset:randomUUID(),
    sequence:{duration:1000,reveal:0,frames:8,sheets:[randomUUID()]},originalPrint:print};
  plan.layers=[layer];
  validateBlueprint(plan);
  assert.equal(artworkAssets(layer).length,4);
  for(const bad of [{frames:17},{poster:"https://example.invalid"},{areas:[area("details",90)]},
      {areas:[area("absent",20)]},{sheets:[]},{areas:[areas[0],areas[0]]}])
    assert.throws(()=>validateBlueprint({...plan,layers:[{...layer,originalPrint:{...print,...bad}}]}));
  const edition = {id:randomUUID(),design:plan.design};
  const current = structuredClone({...plan.design,edition:edition.id});
  assert.deepEqual(printedAreas(layer,current,edition),areas);
  const title = current.blocks.find(b=>b.id==="title");
  title.text="Changed";
  assert.deepEqual(printedAreas(layer,current,edition),[areas[1]]);
  assert.equal(dropStalePrint(plan,{...plan,design:current}).layers[0].originalPrint,undefined);
  assert.equal(dropStalePrint(plan,{...plan,name:"Other title"}).layers[0].originalPrint,print);
  const picture = {id:"image-template-0",source:"template-"+randomUUID()};
  edition.design.images=[picture];
  print.areas=[area(picture.id,0),areas[1]];
  current.images=[{...picture}];
  assert.equal(printedAreas(layer,current,edition).length,2);
  current.images=[];
  assert.deepEqual(printedAreas(layer,current,edition),[]);
});

test("Imported field typography survives revisions and edits with bounded per-line styles", async () => {
  const {styleBlock} = await import("../../src/modules/design/contracts.ts");
  const {printedAreas} = await import("../../src/modules/design/print.ts");
  const plan = {...starter("invitation"),importDigest:evidence.digest};
  const b = plan.design.blocks.find(b => b.id === "details");
  Object.assign(b, {text:"DATE\nVenue", size:8.6, height:5, font:"montserrat", align:"left",
    color:"#da9659", uppercase:true, tracking:.185, leading:1.2, bold:true,
    lineStyles:[{}, {font:"pinyon-script",color:"#123456",uppercase:false,scale:1.4,tracking:0}]});
  const draft = validateBlueprint(plan);
  const edition = {id:randomUUID(), design:draft.design};
  const value = validateDesign(JSON.parse(JSON.stringify({...edition.design, edition:edition.id})));
  const area = {id:b.id,x:10,y:20,width:60,height:8};
  const picture = {id:"image-template-0",source:"template-"+randomUUID()};
  value.images=[picture];
  edition.design.images=[{...picture}];
  const photo={...area,id:picture.id,y:40};
  const layer = {originalPrint:{areas:[area,photo]}};
  assert.deepEqual(printedAreas(layer,value,edition),[area,photo]);
  const current = value.blocks.find(v=>v.id===b.id);
  current.text = "JUNE\nGarden";
  assert.deepEqual(printedAreas(layer,value,edition),[photo]);
  assert.equal(current.color,b.color);
  assert.equal(current.font,b.font);
  assert.deepEqual(current.lineStyles,b.lineStyles);
  const custom = styleBlock(current,{color:"#123123"});
  assert.equal(custom.lineStyles[1].color,undefined);
  assert.equal(custom.lineStyles[1].font,"pinyon-script");
  assert.equal(current.lineStyles[1].color,"#123456");
  assert.throws(()=>validateDesign(plan.design));
  for(const invalid of [{size:5},{size:97},{height:2},{lineStyles:Array(9).fill({})},
    ...[{color:"red"},{font:"url(foo)"},{scale:5},{italic:1},{tracking:-1},{html:"<b>"}]
      .map(row=>({lineStyles:[{},row]}))])
    assert.throws(()=>validateDesign({...value,blocks:value.blocks.map(v=>v===current?{...v,...invalid}:v)}));
});
