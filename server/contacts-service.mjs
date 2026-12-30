import { randomUUID } from "node:crypto";
import { keys, text, fail, Problem } from "./domain/events.mjs";
import {
  person,
  problems,
  normalizePhone,
} from "../src/modules/contacts/public.ts";

export function contactOwner(session) {
  const host = session?.host;
  if (!host || (host.id.startsWith("visitor-") && !host.registered))
    fail(401, "Sign in to save contacts.");
  return host.id;
}
export function contactSnapshot(repo, session, id) {
  const host = contactOwner(session);
  if (typeof id !== "string") fail(422, "Choose a saved contact.");
  const row = repo.one(
    "SELECT * FROM contacts WHERE host_id=? AND id=?",
    host,
    id,
  );
  if (!row) fail(404, "Contact not found.");
  return {
    ...JSON.parse(repo.decrypt(row.contact_ciphertext)),
    id,
    revision: row.revision,
    phoneOrigin: row.phone_origin,
    source: row.source,
  };
}
export function checkedContacts(repo, session, people) {
  if (!Array.isArray(people)) return people;
  if (people.length > 500) fail(422, "Choose up to 500 people.");
  const result = [];
  for (const p of people) {
    if (p?.source !== "saved") {
      result.push(p);
      continue;
    }
    const saved = contactSnapshot(repo, session, p.contactId);
    const sms = p.smsSelected || p.channel === "sms";
    if (
      sms
        ? !(
            saved.phone &&
            saved.phone === p.phone &&
            ["typed", "pasted"].includes(saved.phoneOrigin)
          )
        : !saved.email || saved.email !== p.email
    )
      fail(409, "The saved contact changed. Select them again.");
    const copy = { ...p, phoneOrigin: sms ? saved.phoneOrigin : undefined };
    delete copy.contactId;
    result.push(copy);
  }
  return result;
}
export class ContactsService {
  constructor(repo, direct) {
    Object.assign(this, { repo, direct });
  }
  visible(row) {
    const data = JSON.parse(this.repo.decrypt(row.contact_ciphertext));
    return {
      id: row.id,
      revision: row.revision,
      source: row.source,
      ...data,
      phoneOrigin: row.phone_origin,
      emailOptOut:
        !!row.email_hash && this.direct.emailSuppressed(row.email_hash),
      phoneOptOut: !!row.phone_hash && this.direct.suppressed(row.phone_hash),
    };
  }
  list(owner) {
    const result = [];
    for (const row of this.repo.all(
      "SELECT * FROM contacts WHERE host_id=? ORDER BY updated_at DESC,id LIMIT 2000",
      owner,
    ))
      result.push(this.visible(row));
    return result;
  }
  normalize(input) {
    keys(input, [
      "name",
      "nameOnCard",
      "firstName",
      "email",
      "phone",
      "source",
      "phoneOrigin",
      "revision",
    ]);
    const source = input.source || "created";
    if (!["created", "file", "device", "google", "order"].includes(source))
      fail(422, "Choose the contact source.");
    const name = text(input.name, "contact name", 80);
    const first =
      text(input.firstName || "", "given name", 80, false) ||
      name.split(/\s+/)[0];
    const nameOnCard = text(
      input.nameOnCard ?? first,
      "name on card",
      32,
      false,
    );
    const email = text(input.email ?? "", "email", 254, false).toLowerCase();
    const raw = ["file", "device", "google"].includes(source)
      ? ""
      : text(input.phone ?? "", "mobile number", 28, false);
    const phone = raw ? normalizePhone(raw).phone : "";
    if (raw && !phone) fail(422, "Use a US mobile number.");
    if (!email && !phone) fail(422, "Enter an email or mobile number.");
    const p = person({ name, email, phone });
    if (p.problem)
      fail(
        422,
        p.suggestion
          ? "Did you mean " + p.suggestion + "?"
          : problems[p.problem],
      );
    const phoneOrigin = phone ? input.phoneOrigin || "typed" : null;
    if (phoneOrigin && !["typed", "pasted"].includes(phoneOrigin))
      fail(422, "Type the phone number to save it.");
    return {
      cipher: this.repo.encrypt(
        JSON.stringify({ name, firstName: first, nameOnCard, email, phone }),
      ),
      email: email ? this.direct.digest("email", email) : null,
      phone: phone ? this.direct.digest("phone", phone) : null,
      phoneOrigin,
      source,
    };
  }
  duplicate(owner, data) {
    return this.repo.one(
      "SELECT id,revision FROM contacts WHERE host_id=? AND (email_hash=? OR (email_hash IS NULL AND phone_hash=?)) LIMIT 1",
      owner,
      data.email,
      data.phone,
    );
  }
  add(owner, input) {
    keys(input, ["requestKey", "contacts"]);
    if (
      !Array.isArray(input.contacts) ||
      !input.contacts.length ||
      input.contacts.length > 100 ||
      !/^[a-zA-Z0-9_-]{8,80}$/.test(input.requestKey || "")
    )
      fail(422, "Save 1 to 100 people at a time with a request key.");
    const digest = this.direct.digest(
      "contact-list",
      JSON.stringify(input.contacts),
    );
    const cached = this.repo.one(
      "SELECT * FROM contact_requests WHERE host_id=? AND request_key=?",
      owner,
      input.requestKey,
    );
    if (cached) {
      if (digest !== cached.digest) fail(409, "Use a new request key.");
      return JSON.parse(cached.result);
    }
    const result = { added: [], existing: [], rejected: [] },
      now = this.repo.now();
    let count = this.repo.one(
      "SELECT count(*) n FROM contacts WHERE host_id=?",
      owner,
    ).n;
    for (const [index, value] of input.contacts.entries()) {
      try {
        const data = this.normalize(value);
        const existing = this.duplicate(owner, data);
        if (existing) {
          result.existing.push({ index, ...existing });
          continue;
        }
        if (count >= 2000) fail(422, "You can save up to 2,000 contacts.");
        const id = randomUUID();
        this.repo.run(
          "INSERT INTO contacts(id,host_id,contact_ciphertext,email_hash,phone_hash,phone_origin,source,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)",
          id,
          owner,
          data.cipher,
          data.email,
          data.phone,
          data.phoneOrigin,
          data.source,
          now,
          now,
        );
        result.added.push({ id, index });
        count++;
      } catch (e) {
        if (!(e instanceof Problem) || e.status !== 422) throw e;
        result.rejected.push({ index, message: e.message });
      }
    }
    this.repo.run(
      "INSERT INTO contact_requests(host_id,request_key,digest,result,created_at) VALUES(?,?,?,?,?)",
      owner,
      input.requestKey,
      digest,
      JSON.stringify(result),
      now,
    );
    return result;
  }
  edit(owner, id, input, remove) {
    const row = this.repo.one(
      "SELECT * FROM contacts WHERE host_id=? AND id=?",
      owner,
      id,
    );
    if (!row) fail(404, "Contact not found.");
    if (row.revision !== input.revision)
      fail(409, "This contact changed. Reload and check their details.");
    if (remove) {
      this.repo.run("DELETE FROM contacts WHERE id=? AND host_id=?", id, owner);
      this.repo.run("DELETE FROM contact_requests WHERE host_id=?", owner);
      return { removed: true };
    }
    const data = this.normalize({
      ...JSON.parse(this.repo.decrypt(row.contact_ciphertext)),
      ...input,
      source: "created",
    });
    const other = this.duplicate(owner, data);
    if (other && other.id !== id) fail(409, "That address is already saved.");
    this.repo.run(
      "UPDATE contacts SET revision=revision+1,contact_ciphertext=?,phone_hash=?,phone_origin=?,email_hash=?,updated_at=? WHERE host_id=? AND id=?",
      data.cipher,
      data.phone,
      data.phoneOrigin,
      data.email,
      this.repo.now(),
      owner,
      id,
    );
    return this.visible(
      this.repo.one(
        "SELECT * FROM contacts WHERE id=? AND host_id=?",
        id,
        owner,
      ),
    );
  }
  clear(owner, input) {
    if (input.confirmed !== true) fail(422, "Confirm deleting all contacts.");
    this.repo.run("DELETE FROM contact_requests WHERE host_id=?", owner);
    return {
      removed: this.repo.run("DELETE FROM contacts WHERE host_id=?", owner)
        .changes,
    };
  }
}
