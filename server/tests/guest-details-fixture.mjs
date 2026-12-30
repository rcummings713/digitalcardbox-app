import assert from "node:assert/strict";
import { makeInvitations } from "./mixed-fixture.mjs";
import { guestConsent } from "../guest-details.mjs";
export async function detailsChecks(t, setup) {
  const { guest, host, other, repo } = await setup(t, {
    smsOptions: { mode: "outbox" },
  });
  const { payload, event } = await makeInvitations(host, "invitation");
  await host.call("/api/session");
  await other.login("other@digitalcardbox.test");
  const path = "/api/host/events/" + event.id + "/details";
  const edit = (action, revision, contactId) =>
    host.call(path, "POST", { action, revision, contactId });
  assert.notEqual((await other.call(path)).status, 200);
  assert.notEqual((await guest.call(path)).status, 200);
  const first = await edit("create", 0);
  assert.equal(first.status, 200, JSON.stringify(first.data));
  const link = "/api" + first.data.path;
  const info = await guest.call(link);
  assert.equal(info.status, 200);
  assert.match(info.response.headers.get("cache-control"), /no-store/);
  assert.match(info.response.headers.get("x-robots-tag"), /noindex/);
  assert.equal(info.data.consent, guestConsent);
  const input = {
    name: "Maya",
    email: "maya@example.test",
    phone: "2025550101",
  };
  const post = (data = {}) => guest.call(link, "POST", { ...input, ...data });
  await repo.run("UPDATE events SET status='paused' WHERE id=?", event.id);
  assert.equal((await guest.call(link)).status, 404);
  assert.equal((await post()).status, 404);
  assert.equal((await edit("replace", 1)).status, 409);
  await repo.run("UPDATE events SET status='published' WHERE id=?", event.id);
  assert.equal((await post({ phone: "", allowSms: true })).status, 422);
  assert.deepEqual((await post()).data, { received: true });
  assert.deepEqual((await post({ name: "Imposter", allowSms: true })).data, {
    received: true,
  });
  assert.equal(
    (
      await post({
        email: "jo@example.test",
        name: "Jo",
        allowSms: true,
        phone: "2025550102",
      })
    ).status,
    202,
  );
  assert.deepEqual((await guest.call(link)).data, info.data);
  const list = (await host.call(path)).data.contacts;
  assert.equal(list.length, 2);
  const jo = list.find((r) => r.name === "Jo"),
    maya = list.find((r) => r.name === "Maya");
  assert.equal(maya.phone, "");
  assert.equal(maya.phoneOrigin, null);
  assert.equal(jo.phoneOrigin, "opted_in");
  assert.equal(jo.added, false);
  const row = await repo.one("SELECT * FROM event_contacts WHERE id=?", jo.id);
  assert.equal(row.consent_text, guestConsent);
  assert.ok(row.consent_at);
  assert.doesNotMatch(JSON.stringify(row), /jo@example|2025550102/);
  assert.equal(
    (await repo.one("SELECT count(*) n FROM invitation_messages")).n,
    0,
  );
  const send = (id, phone) =>
    host.call("/api/host/events/" + event.id + "/stationery/send", "POST", {
      ...payload.batch,
      requestKey: crypto.randomUUID(),
      smsConsent: true,
      recipients: [
        {
          name: "Guest",
          source: "guest",
          guestContactId: id,
          smsSelected: true,
          phone,
          phoneOrigin: "opted_in",
        },
      ],
    });
  assert.equal((await send(jo.id, jo.phone)).status, 403);
  for (const p of [jo, maya])
    assert.equal((await edit("add", 1, p.id)).status, 200);
  assert.equal((await send(maya.id, "+12025550101")).status, 403);
  assert.equal((await send(jo.id, "+12025550199")).status, 403);
  for (let i = 0; i < 3; i++) {
    const r = await send(jo.id, jo.phone);
    assert.equal(r.status, 202, JSON.stringify(r.data));
  }
  assert.equal((await send(jo.id, jo.phone)).status, 409);
  assert.equal(
    (
      await repo.one(
        "SELECT count(*) n FROM invitation_messages WHERE phone_origin='opted_in' AND source='guest'",
      )
    ).n,
    3,
  );
  for (let i = 3; i < 20; i++)
    assert.equal(
      (await post({ email: "friend" + i + "@example.test" })).status,
      202,
    );
  assert.equal((await post()).status, 429);
  const next = await edit("replace", 1);
  assert.equal(next.status, 200);
  assert.equal((await guest.call(link)).status, 404);
  assert.equal((await edit("disable", 1)).status, 409);
  await repo.run("DELETE FROM detail_submissions");
  await repo.run(
    "UPDATE event_detail_links SET submissions=499 WHERE event_id=?",
    event.id,
  );
  const submit = () => guest.call("/api" + next.data.path, "POST", input);
  assert.equal((await submit()).status, 202);
  assert.equal((await submit()).status, 429);
  assert.equal((await edit("disable", 2)).status, 200);
  assert.equal((await submit()).status, 404);
}
