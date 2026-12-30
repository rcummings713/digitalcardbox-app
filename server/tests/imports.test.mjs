import test from "node:test";
import assert from "node:assert/strict";
import { parseCsv } from "../../src/modules/contacts/csv.ts";
import { parseVcard } from "../../src/modules/contacts/vcard.ts";
import { parsePaste } from "../../src/modules/contacts/paste.ts";
import {
  person,
  normalizePhone,
  deviceContact,
} from "../../src/modules/contacts/public.ts";
test("US phone formats, pasted names, comma lists and tab separated rows", () => {
  for (const raw of [
    "(202) 555-0123",
    "202-555-0123",
    "+1 202 555 0123",
    "2025550123",
  ])
    assert.equal(normalizePhone(raw).phone, "+12025550123");
  assert.equal(normalizePhone("+44 20 7946 0018").problem, "phone_country");
  for (const text of [
    "Maya Lee <maya@example.com>",
    "Maya Lee, maya@example.com, (202) 555-0123",
    "Maya Lee\tmaya@example.com\t2025550123",
  ]) {
    const p = parsePaste(text).people[0];
    assert.equal(p.name, "Maya Lee");
    assert.equal(p.email, "maya@example.com");
  }
  assert.equal(
    parsePaste("maya@example.com, sam@example.com; jo@example.com").people
      .length,
    3,
  );
  assert.equal(parsePaste("(202) 555-0123").people[0].phoneOrigin, "pasted");
  assert.equal(
    person({ name: "Dr. Sam Lee", email: "a@gmial.com" }).suggestion,
    "a@gmail.com",
  );
  assert.equal(deviceContact({ email: ["no", "a@b.test"] }).email, "a@b.test");
});
test("Google, Outlook, semicolons, Mobile and fixable rows preserve names without importing phone numbers", () => {
  for (const sep of [",", ";", "\t"])
    for (const key of [
      "E-mail 1 - Value",
      "E-mail Address",
      "Email 1 Address",
      "Odd heading",
    ]) {
      const r = parseCsv(
        [
          ["First Name", "Last Name", key, "Mobile", "Notes"],
          ["Maya", "Lee", "m@example.test", "2025550123", "note"],
          ["Alex", "", "bad", "", ""],
          ['"Kim, Dr."', "Ito", "k@example.test", "", ""],
        ]
          .map((s) => s.join(sep))
          .join("\r\n"),
      );
      assert.equal(r.people.length, 3);
      assert.deepEqual(
        r.people.map((p) => p.problem),
        [undefined, "email", undefined],
      );
      assert.equal(r.people[2].name, "Kim, Dr. Ito");
      assert.deepEqual(r.ignoredColumns, ["Mobile", "Notes"]);
      assert.ok(r.people.every((p) => !p.phone && !p.phoneOrigin));
    }
  const r = parseCsv("Name,Mobile\nJo,2025550123");
  assert.ok(r.columns);
  assert.equal(r.people[0].problem, "no_email");
  assert.throws(() => parseCsv("email\n" + "a@b.test\n".repeat(2001)));
});
test("multi-card contacts unfold, use given names, skip photos and keep TEL only in local hints", () => {
  const r = parseVcard(
    "BEGIN:VCARD\nVERSION:2.1\nN:Lee;Maya;;;\nFN;ENCODING=QUOTED-PRINTABLE:May=C3=A1 Lee\nEMAIL:maya@exam\n ple.test\nEMAIL:alt@example.test\nPHOTO:abc\nEND:VCARD\nBEGIN:VCARD\nVERSION:4.0\nFN:Jo\nTEL:2025550123\nEND:VCARD",
  );
  assert.equal(r.people[0].firstName, "Maya");
  assert.equal(r.people[0].name, "Mayá Lee");
  assert.equal(r.people[0].email, "maya@example.test");
  assert.equal(r.people[1].problem, "no_email");
  assert.ok(!JSON.stringify(r.people).includes("2025550123"));
});
