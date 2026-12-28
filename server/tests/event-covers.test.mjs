import { randomUUID } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import { createDesign } from "../../src/modules/design/contracts.ts";
import { eventTypes } from "../../src/modules/events/occasions.ts";
import { coverPhotos, coverPhotoUrl, suggestedCovers } from "../../src/modules/events/covers.ts";
import { validateEvent } from "../domain/events.mjs";
import { setup, instant } from "./helpers.mjs";

const data = {
  title: "Welcome home", hosts: "Test host", type: "Housewarming",
  date: "2026-11-01", timezone: "UTC", status: "published",
};
const image = readFileSync(new URL("../../public/images/wedding-welcome-small.webp", import.meta.url));

async function upload(agent, kind = "cover") {
  const { data: studio } = await agent.call("/api/studio/session");
  const result = await agent.call("/api/studio/photos", "POST", {
    kind, image: image.toString("base64"), requestKey: randomUUID(),
  }, { "x-csrf-token": studio.csrfToken });
  assert.equal(result.status, 201, JSON.stringify(result.data));
  return result.data.artId;
}

function get(agent, path) {
  const cookie = [...agent.jar.values()].map(c => c.pair).join("; ");
  return fetch(agent.base + path, { headers: { cookie } });
}

test("every occasion suggests three real photos and the event API accepts only known keys or photo IDs", () => {
  for (const type of eventTypes) {
    const options = suggestedCovers(type);
    assert.equal(new Set(options).size, 3);
    for (const cover of options) assert(Object.hasOwn(coverPhotos, cover));
  }
  for (const cover of Object.keys(coverPhotos)) {
    assert(existsSync(new URL("../../public" + coverPhotoUrl(cover), import.meta.url)));
    assert.equal(validateEvent({ ...data, cover }, null, instant).cover, cover);
  }
  for (const cover of ["__proto__", "constructor", "../flowers", "photo:bogus", "https://example.org", { id: "tea" }])
    assert.throws(() => validateEvent({ ...data, cover }, null, instant), { status: 422 });
});

test("cover claims require the uploader, a new claim and a cover-specific photo", async t => {
  const f = await setup(t, { studioUploads: true });
  const id = await upload(f.host);
  const otherId = await upload(f.other);
  const stationeryId = await upload(f.host, "invitation");
  await f.host.login();
  await f.other.login("other@digitalcardbox.test");
  const create = (agent, artId) => agent.call("/api/host/events", "POST", { ...data, cover: "photo:" + artId });
  assert.equal((await create(f.host, otherId)).status, 404);
  assert.equal((await create(f.host, stationeryId)).status, 404);
  const invitation = { ...createDesign("invitation", data.type, "blank"), artId: id,
    images: [{ id: "image-test", source: "upload", alt: "Cover", x: 0, y: 0, width: 100, height: 100, fit: "cover" }] };
  assert.equal((await f.host.call("/api/host/events", "POST", { ...data, invitation })).status, 404);
  const count = f.repo.one("SELECT count(*) AS n FROM events").n;
  const created = await create(f.host, id);
  assert.equal(created.status, 201, JSON.stringify(created.data));
  assert.equal((await create(f.host, id)).status, 404);
  assert.equal((await create(f.other, id)).status, 404);
  assert.equal(f.repo.one("SELECT count(*) AS n FROM events").n, count + 1);
  const { event } = created.data;
  const path = "/api/host/events/" + event.id;
  const headers = { "if-match": String(event.revision) };
  assert.equal((await f.other.call(path, "PATCH", { cover: "tea" }, headers)).status, 404);
  assert.equal((await f.host.call(path, "PATCH", { cover: "tea" }, { ...headers, "x-csrf-token": "bad" })).status, 403);
  assert.equal((await get(f.host, "/api/studio/art/" + id)).status, 404);
  assert.equal((await get(f.other, coverPhotoUrl(event.cover))).status, 404);
  const own = await get(f.host, coverPhotoUrl(event.cover));
  assert.equal(own.status, 200);
  assert.equal(own.headers.get("cache-control"), "no-store");
  assert.deepEqual(Buffer.from(await own.arrayBuffer()), image);
});

test("only the current, visible cover is available through a valid guest session", async t => {
  const f = await setup(t, { studioUploads: true });
  const id = await upload(f.host);
  const replacement = await upload(f.host);
  await f.host.login();
  let event = (await f.host.call("/api/host/events", "POST", { ...data, cover: "photo:" + id })).data.event;
  const path = "/api/host/events/" + event.id;
  const landing = () => f.guest.call("/api/invitations/" + event.token);
  const guestUrl = () => coverPhotoUrl(event.cover, event.token);
  async function update(fields) {
    const result = await f.host.call(path, "PATCH", fields, { "if-match": String(event.revision) });
    assert.equal(result.status, 200, JSON.stringify(result.data));
    event = result.data.event;
  }
  const first = guestUrl();
  assert.equal((await get(f.guest, first)).status, 401);
  assert.equal((await landing()).data.event.cover, "photo:" + id);
  const view = await get(f.guest, first);
  assert.equal(view.status, 200);
  assert.equal(view.headers.get("cache-control"), "no-store");
  assert.deepEqual(Buffer.from(await view.arrayBuffer()), image);
  for (const change of [
    { status: "paused" }, { status: "published", date: "2027-12-15" },
    { date: "2025-01-05" }, { date: data.date, invitation: createDesign("invitation", data.type, "blank") },
  ]) {
    await update(change);
    assert(!JSON.stringify((await landing()).data).includes(id));
    assert.equal((await get(f.guest, first)).status, 404);
  }
  await update({ invitation: null, type: "Wedding", date: "2026-04-01" });
  const wedding = await landing();
  assert.equal(wedding.data.window, "gift-only");
  assert.equal(wedding.data.event.cover, event.cover);
  assert.equal((await get(f.guest, first)).status, 200);
  event = (await f.host.call(path + "/rotate-link", "POST", {}, { "if-match": String(event.revision) })).data.event;
  assert.equal((await get(f.guest, first)).status, 404);
  await landing();
  const old = guestUrl();
  assert.equal((await get(f.guest, old)).status, 200);
  assert.equal((await f.host.call(path, "PATCH", { cover: "photo:" + replacement }, { "if-match": "1" })).status, 409);
  await update({ cover: "photo:" + replacement });
  assert.equal((await get(f.guest, old)).status, 404);
  assert.equal((await get(f.host, "/api/host/studio-art/" + id)).status, 404);
  const active = guestUrl();
  assert.equal((await get(f.guest, active)).status, 200);
  await update({ cover: "housewarming" });
  assert.equal((await get(f.guest, active)).status, 404);
  assert.equal((await landing()).data.event.cover, "housewarming");
});

test("disabled uploads leave the stock library usable and refuse private cover claims", async t => {
  const f = await setup(t);
  await f.host.call("/api/studio/session");
  assert.equal((await f.host.call("/api/studio/photos", "POST", {
    kind: "cover", requestKey: randomUUID(), image: image.toString("base64"),
  })).status, 404);
  await f.host.login();
  assert.equal((await f.host.call("/api/host/events", "POST", { ...data, cover: "photo:" + randomUUID() })).status, 409);
  assert.equal((await f.host.call("/api/host/events", "POST", { ...data, cover: "party" })).status, 201);
});
