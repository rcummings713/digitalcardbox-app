import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createDesign, validateDesign } from "../../src/modules/design/contracts.ts";
import { setup, invitation } from "./helpers.mjs";

test("event stationery keeps private drafts and snapshots one selected design per send", async (t) => {
  const f = await setup(t);
  const { event, path } = await invitation(f);
  const stationery = "/api/host/events/" + event.id + "/stationery";
  const design = validateDesign(createDesign("invitation", event.type), "invitation");
  const first = await f.host.call(stationery, "POST", {
    name: "Garden party",
    kind: "invitation",
    design,
  });
  assert.equal(first.status, 200, JSON.stringify(first.data));
  const second = await f.host.call(stationery, "POST", {
    name: "Another option",
    kind: "invitation",
    design,
  });
  assert.equal(second.status, 200);
  const dated = await f.host.call(stationery, "POST", {
    name: "Date announcement",
    kind: "save-the-date",
    design: createDesign("invitation", event.type, undefined, "save-the-date"),
  });
  assert.equal(dated.status, 200, JSON.stringify(dated.data));
  await f.other.login("other@digitalcardbox.test");
  assert.equal((await f.other.call(stationery)).status, 404);
  assert.equal(
    (await f.guest.call(path + "/stationery/" + first.data.id)).status,
    404,
  );

  const choose = await f.host.call(stationery + "/select", "POST", {
    designId: first.data.id,
    designRevision: 1,
    eventRevision: event.revision,
  });
  assert.equal(choose.status, 200, JSON.stringify(choose.data));
  assert.equal(
    (
      await f.host.call(stationery + "/select", "POST", {
        designId: dated.data.id,
        designRevision: 1,
        eventRevision: choose.data.event.revision,
      })
    ).status,
    200,
  );
  const guest = {
    name: "Alex",
    email: "alex@example.test",
    phone: "(415) 555-0123",
    emailSelected: true,
    smsSelected: true,
  };
  const input = {
    requestKey: randomUUID(),
    designId: first.data.id,
    designRevision: 1,
    confirmed: true,terms:true,smsConsent:true,
    recipients: [guest, guest],
  };
  assert.equal(
    (
      await f.host.call(stationery + "/send", "POST", {
        ...input,
        designId: second.data.id,
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await f.host.call(stationery + "/send", "POST", {
        ...input,
        confirmed: false,
      })
    ).status,
    422,
  );
  const send = await f.host.call(stationery + "/send", "POST", input);
  assert.equal(send.status, 202, JSON.stringify(send.data));
  const replay = await f.host.call(stationery + "/send", "POST", input);
  assert.equal(replay.status, 200);
  assert.equal(replay.data.batchId, send.data.batchId);
  assert.equal(
    (
      await f.host.call(stationery + "/send", "POST", {
        ...input,
        recipients: [{ ...guest, email: "different@example.test" }],
      })
    ).status,
    409,
  );
  const list = (await f.host.call(stationery)).data;
  assert.equal(list.designs.length, 3);
  assert.deepEqual(list.messages.map((m) => [m.channel, m.state]).sort(), [
    ["email", "test-queued"],
    ["sms", "test-queued"],
  ]);
  assert.equal(
    f.repo.one(
      "SELECT count(*) n FROM invitation_messages WHERE recipient_ciphertext LIKE '%example.test%'",
    ).n,
    0,
  );
  const message=f.repo.one("SELECT * FROM invitation_messages WHERE channel='sms'");
  const body=JSON.parse(f.repo.decrypt(message.payload_ciphertext)).text;
  assert.match(body,/^TheDigitalCardBox: .*Reply STOP to opt out\.$/);
  assert.match(body,/^[\x20-\x7e]+$/);
  assert.ok(body.length<=306);
  assert.ok(f.repo.one("SELECT used FROM usage_counters WHERE scope='direct:sms:segments:global'").used>0);
  assert.throws(()=>f.repo.run("UPDATE invitation_messages SET source='csv' WHERE id=?",message.id));
  const recipientPath = path + "/stationery/" + send.data.batchId;
  assert.deepEqual((await f.guest.call(recipientPath)).data.design, design);

  const revised = {
    ...design,
    blocks: design.blocks.map((b, i) =>
      i === 0 ? { ...b, text: "New opening" } : b,
    ),
  };
  assert.equal(
    (
      await f.host.call(stationery, "POST", {
        id: first.data.id,
        revision: 1,
        name: "Garden updated",
        kind: "invitation",
        design: revised,
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await f.host.call(stationery + "/send", "POST", {
        ...input,
        requestKey: randomUUID(),
      })
    ).status,
    409,
  );
  assert.deepEqual((await f.guest.call(recipientPath)).data.design, design);
  const datedSend = await f.host.call(stationery + "/send", "POST", {
    ...input,
    designId: dated.data.id,
    requestKey: randomUUID(),
    recipients: [{ ...guest, smsSelected: false }],
  });
  assert.equal(datedSend.status, 202);
  assert.equal(
    (await f.guest.call(path + "/stationery/" + datedSend.data.batchId)).data
      .design.variant,
    "save-the-date",
  );
  f.repo.run("UPDATE events SET status='paused' WHERE id=?", event.id);
  assert.equal((await f.guest.call(recipientPath)).status, 404);
  assert.equal(
    (
      await f.host.call(stationery + "/send", "POST", {
        ...input,
        requestKey: randomUUID(),
      })
    ).status,
    409,
  );
});
