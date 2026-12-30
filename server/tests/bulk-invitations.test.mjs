import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setup, invitation } from "./helpers.mjs";
import { createDesign } from "../../src/modules/design/contracts.ts";
import { parseCsv } from "../../src/modules/contacts/csv.ts";
import { quietUntil } from "../delivery.mjs";
import { InvitationService } from "../invitation-service.mjs";
import { DirectService } from "../direct-service.mjs";
async function fixture(t) {
  const f = await setup(t),
    { event } = await invitation(f);
  const path = "/api/host/events/" + event.id + "/stationery";
  const design = await f.host.call(path, "POST", {
    name: "Fall",
    kind: "invitation",
    design: createDesign("invitation", event.type),
  });
  const link = { designId: design.data.id, designRevision: 1 };
  assert.equal(
    (
      await f.host.call(path + "/select", "POST", {
        ...link,
        eventRevision: event.revision,
      })
    ).status,
    200,
  );
  const input = {
    ...link,
    requestKey: randomUUID(),
    terms: true,
    confirmed: true,
    smsConsent: true,
  };
  return {
    ...f,
    path,
    input,
    post: (data, operation = "send") =>
      f.host.call(path + "/" + operation, "POST", { ...input, ...data }),
  };
}
const texts = (n) =>
  Array.from({ length: n }, (_, i) => ({
    name: "Guest " + i,
    phone:
      "(" +
      [202, 415, 212, 312, 617][Math.floor(i / 100)] +
      ") 555-01" +
      String(i % 100).padStart(2, "0"),
    smsSelected: true,
    source: "typed",
  }));
test("500-person atomic cap, 150 texts, separate consent and no changes on preflight", async (t) => {
  const f = await fixture(t),
    recipients = texts(150);
  assert.equal((await f.post({ recipients, smsConsent: false })).status, 422);
  assert.equal((await f.post({ recipients, terms: false })).status, 422);
  assert.equal(
    (await f.post({ recipients: [{ ...recipients[0], source: "csv" }] }))
      .status,
    422,
  );
  const preview = await f.post({ recipients }, "check");
  assert.equal(preview.status, 200, JSON.stringify(preview.data));
  assert.equal(preview.data.texts, 150);
  assert.equal(f.repo.one("SELECT count(*) n FROM invitation_batches").n, 0);
  assert.equal((await f.post({ recipients })).status, 202);
  assert.equal((await f.post({ recipients })).status, 200);
  assert.equal(
    f.repo.one(
      "SELECT count(*) n FROM invitation_messages WHERE state='test-queued'",
    ).n,
    150,
  );
  assert.match(
    f.repo.one("SELECT consent_text FROM invitation_batches").consent_text,
    /HELP/,
  );
  const more = await f.post({
    recipients: texts(351),
    requestKey: randomUUID(),
  });
  assert.equal(more.status, 429);
  assert.match(JSON.stringify(more.data), /350/);
  assert.equal(f.repo.one("SELECT count(*) n FROM invitation_batches").n, 1);
});
test("300-row CSV is sent once across four free days, with first-50 hold and accurate totals", async (t) => {
  const f = await fixture(t);
  const people = parseCsv(
    "First Name,Email,Phone\n" +
      Array.from(
        { length: 300 },
        (_, i) => "A" + i + ",guest" + i + "@example.test,2025550100",
      ).join("\n"),
  ).people;
  const recipients = people.map(({ name, email, source }) => ({
    name,
    email,
    source,
    emailSelected: true,
  }));
  const check = await f.post({ recipients }, "check");
  assert.equal(check.data.emailsToday, 80);
  const result = await f.post({ recipients });
  assert.equal(result.status, 202, JSON.stringify(result.data));
  assert.equal((await f.post({ recipients })).status, 200);
  const sent = () =>
    f.repo.one(
      "SELECT count(*) n FROM invitation_messages WHERE state='test-queued'",
    ).n;
  assert.equal(sent(), 50);
  const start = f.repo.clock().getTime(),
    queue = new InvitationService(f.repo),
    direct = new DirectService(f.repo);
  for (const [minutes, total] of [
    [14, 50],
    [15, 80],
    [1440, 160],
    [2880, 240],
    [4320, 300],
  ]) {
    f.repo.clock = () => new Date(start + minutes * 60000);
    await queue.flush(direct);
    assert.equal(sent(), total);
  }
  assert.equal(
    f.repo.one("SELECT count(distinct address_hash) n FROM email_dispatches").n,
    300,
  );
  assert.equal(f.repo.one("SELECT count(*) n FROM invitation_messages").n, 300);
});
test("quiet hours follow the local clock through daylight saving changes", () => {
  assert.equal(
    quietUntil(new Date("2026-03-08T03:30:00Z"), "America/New_York"),
    "2026-03-08T13:00:00.000Z",
  );
  assert.equal(
    quietUntil(new Date("2026-11-01T04:30:00Z"), "America/New_York"),
    "2026-11-01T14:00:00.000Z",
  );
  assert.equal(
    quietUntil(new Date("2026-11-01T14:00:00Z"), "America/New_York"),
    null,
  );
});

test("a full 500-person text list fits the larger body and exhausts the daily people limit", async (t) => {
  const f = await fixture(t);
  const recipients = texts(500).map((p, i) => ({
    ...p,
    name: "A".repeat(78),
    email: i + "@example.test",
    emailSelected: false,
    phoneOrigin: "pasted",
  }));
  assert.ok(JSON.stringify(recipients).length > 65536);
  const queued = await f.post({ recipients });
  assert.equal(queued.status, 202, JSON.stringify(queued.data));
  const totals = (await f.host.call(f.path)).data.totals;
  assert.equal(
    totals.reduce((sum, row) => sum + row.n, 0),
    500,
  );
  assert.equal(
    (await f.post({ recipients: texts(1), requestKey: randomUUID() })).status,
    429,
  );
  assert.equal(f.repo.one("SELECT count(*) n FROM invitation_batches").n, 1);
});
