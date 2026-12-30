import test from "node:test";
import assert from "node:assert/strict";
import { setup } from "./helpers.mjs";
import { sendEmail } from "../email-provider.mjs";
import { DirectService } from "../direct-service.mjs";
import { segments, smsText, rateLimited } from "../delivery.mjs";
import { InvitationService } from "../invitation-service.mjs";
test("429 honors retry-after and UTC rollover, outages stay uncertain", async () => {
  const now = new Date("2026-12-01T23:59:31Z"),
    response = new Response("busy", {
      status: 429,
      headers: { "retry-after": "4" },
    });
  assert.equal(
    rateLimited(response, "daily_quota_exceeded", now).notBefore,
    "2026-12-02T00:00:00.000Z",
  );
  assert.equal(
    rateLimited(response, "", now).notBefore,
    "2026-12-01T23:59:35.000Z",
  );
  const send = (fetcher) =>
    sendEmail(
      {
        mode: "resend",
        key: "re_" + crypto.randomUUID(),
        from: "Cards <cards@example.test>",
        fetcher,
      },
      "one@example.test",
      "Card",
      "test",
      "key",
    );
  assert.equal((await send(async () => response)).state, "pending");
  assert.equal(
    (await send(async () => new Response("{}", { status: 503 }))).state,
    "uncertain",
  );
  assert.equal(
    (
      await send(async () => {
        throw Error();
      })
    ).state,
    "uncertain",
  );
});
test("pending SMS waits for its retry date before a single retry", async (t) => {
  const f = await setup(t);
  await f.host.call("/api/direct/session");
  await f.host.call("/api/direct/verification", "POST", {
    phone: "202.555.0124",
    smsConsent: true,
  });
  const direct = new DirectService(f.repo, {
    sms: { mode: "outbox", publicOrigin: "https://example.test" },
  });
  const work = () =>
    f.repo.one("SELECT state,not_before FROM direct_sms_outbox LIMIT 1");
  f.repo.run("UPDATE direct_sms_outbox SET state='pending'");
  let n = 0;
  direct.sms.send = async () =>
    ++n === 1
      ? { state: "pending", notBefore: "2099-01-01T00:00:00Z" }
      : { state: "accepted" };
  await direct.flushSms();
  await direct.flushSms();
  assert.equal(work().not_before, "2099-01-01T00:00:00Z");
  assert.equal(n, 1);
  f.repo.run("UPDATE direct_sms_outbox SET not_before=NULL");
  await direct.flushSms();
  await direct.flushSms();
  assert.equal(work().state, "accepted");
  assert.equal(n, 2);
});
test("names retain their script and imported recipients cannot be texted", () => {
  assert.equal(smsText("Zoë — ‘Léa’ 萌"), "Zoe - 'Lea' 萌");
  assert.equal(
    segments(
      smsText("Émilie") +
        " sent you a card on TheDigitalCardBox: https://thedigitalcardbox.com/card/" +
        "x".repeat(43) +
        " Reply STOP to opt out",
    ),
    1,
  );
  const service = new InvitationService({});
  for (const source of ["device", "vcard", "csv", "google", "saved"])
    assert.throws(() =>
      service.recipients([{ phone: "2025550123", source, smsSelected: true }]),
    );
  assert.equal(
    service.recipients([
      { phone: "(202) 555-0123", smsSelected: true, phoneOrigin: "pasted" },
    ])[0].phone,
    "+12025550123",
  );
});
