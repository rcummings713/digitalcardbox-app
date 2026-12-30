import { randomUUID } from "node:crypto";
import { hash, secret } from "./domain/identity.mjs";
import { text, fail, keys, windowFor } from "./domain/events.mjs";
import { contactOwner } from "./contacts-service.mjs";
import { normalizePhone, person } from "../src/modules/contacts/public.ts";
export const guestConsent =
  "Text me about this event. Up to 3 messages. Message and data rates may apply. Reply STOP to opt out or HELP for help.";

function active(repo, event) {
  return (
    event?.status === "published" &&
    ["open", "scheduled"].includes(windowFor(event, repo.clock()))
  );
}
function publicEvent(repo, token) {
  const row = repo.one(
    "SELECT e.* FROM events e JOIN event_detail_links l ON l.event_id=e.id WHERE l.token_hash=?",
    hash(token),
  );
  if (!active(repo, row)) fail(404, "This link is no longer available.");
  return row;
}
function submitDetails(repo, direct, eventId, input, ip, sms, testing) {
  keys(input, ["name", "phone", "email", "allowSms"]);
  const name = text(input.name, "name", 80),
    email = text(input.email, "email", 254).toLowerCase();
  const number = text(input.phone || "", "mobile number", 28, false);
  const phone = number ? normalizePhone(number).phone : "";
  if (number && !phone) fail(422, "Enter a US mobile number.");
  if (person({ name, email }).problem) fail(422, "Check your email address.");
  if (input.allowSms !== undefined && typeof input.allowSms !== "boolean")
    fail(422, "Choose whether you want text messages.");
  const opted = input.allowSms === true;
  if (opted && (!sms || !phone))
    fail(422, "Enter a mobile number to receive texts.");
  if (
    testing &&
    (!email.endsWith(".test") || (phone && !/^\+1\d{3}55501\d{2}$/.test(phone)))
  )
    fail(422, "Use a fictional .test address and 555-01xx number.");
  const now = repo.now(),
    address = direct.digest("details-ip", ip);
  repo.run(
    "DELETE FROM detail_submissions WHERE created_at<=?",
    new Date(repo.clock().getTime() - 3600000).toISOString(),
  );
  if (
    repo.one(
      "SELECT count(*) n FROM detail_submissions WHERE address_hash=?",
      address,
    ).n >= 20
  )
    fail(429, "Try again in an hour.");
  if (
    !repo.run(
      "UPDATE event_detail_links SET submissions=submissions+1 WHERE event_id=? AND submissions<500",
      eventId,
    ).changes
  )
    fail(429, "This event is no longer collecting details.");
  repo.run(
    "INSERT INTO detail_submissions(id,address_hash,created_at) VALUES(?,?,?)",
    randomUUID(),
    address,
    now,
  );
  // An anonymous retry must neither reveal nor replace someone else's details.
  repo.run(
    "INSERT INTO event_contacts(id,event_id,details_ciphertext,email_hash,phone_hash,phone_origin,consent_text,consent_at,created_at) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(event_id,email_hash) DO NOTHING",
    randomUUID(),
    eventId,
    repo.encrypt(JSON.stringify({ name, email, phone: opted ? phone : "" })),
    direct.digest("email", email),
    opted ? direct.digest("phone", phone) : null,
    opted ? "opted_in" : null,
    opted ? guestConsent : null,
    opted ? now : null,
    now,
  );
  return { received: true };
}
function eventDetails(repo, eventId, direct) {
  const link = repo.one(
    "SELECT * FROM event_detail_links WHERE event_id=?",
    eventId,
  );
  const contacts = [];
  for (const row of repo.all(
    "SELECT * FROM event_contacts WHERE event_id=? ORDER BY created_at DESC,id LIMIT 500",
    eventId,
  )) {
    const details = JSON.parse(repo.decrypt(row.details_ciphertext));
    contacts.push({
      id: row.id,
      ...details,
      phoneOrigin: row.phone_origin,
      added: !!row.added_at,
      emailOptOut: direct.emailSuppressed(row.email_hash),
      phoneOptOut: !!row.phone_hash && direct.suppressed(row.phone_hash),
    });
  }
  return {
    path: link?.token_ciphertext
      ? "/details/" + repo.decrypt(link.token_ciphertext)
      : null,
    revision: link?.revision || 0,
    contacts,
  };
}
function changeDetails(repo, app, session, id, input, direct) {
  const event = app.ownedEvent(session, id);
  app.requireRecentAuthentication(session);
  keys(input, ["action", "revision", "contactId"]);
  const link = repo.one(
    "SELECT * FROM event_detail_links WHERE event_id=?",
    id,
  );
  if (input.revision !== (link?.revision || 0))
    fail(409, "The details link changed. Refresh the page.");
  if (input.action === "add") {
    if (
      !repo.run(
        "UPDATE event_contacts SET added_at=coalesce(added_at,?) WHERE event_id=? AND id=?",
        repo.now(),
        id,
        text(input.contactId, "guest", 36),
      ).changes
    )
      fail(404, "Guest not found.");
  } else {
    const enabled = !!link?.token_hash;
    if (
      !["create", "replace", "disable"].includes(input.action) ||
      (input.action === "create") === enabled
    )
      fail(409, "Choose a current link action.");
    const token = input.action === "disable" ? null : secret();
    if (token && !active(repo, event))
      fail(409, "Publish an active card box first.");
    repo.run(
      "INSERT INTO event_detail_links(event_id,token_hash,token_ciphertext) VALUES(?,?,?) ON CONFLICT(event_id) DO UPDATE SET token_hash=excluded.token_hash,token_ciphertext=excluded.token_ciphertext,revision=event_detail_links.revision+1",
      id,
      token ? hash(token) : null,
      token ? repo.encrypt(token) : null,
    );
  }
  repo.audit(session.host.id, "Guest details " + input.action, id);
  return eventDetails(repo, id, direct);
}
export async function detailsHttp({
  repo,
  app,
  direct,
  session,
  requireCsrf,
  method,
  request,
  response,
  path,
  readBody,
  send,
  testing,
  sms,
  testOutbox,
}) {
  const host = path.match(/^\/api\/host\/events\/([A-Za-z0-9-]+)\/details$/),
    guest = path.match(/^\/api\/details\/([A-Za-z0-9_-]{43})$/);
  if (!host && !guest) return false;
  response.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
  if (!["GET", "POST"].includes(method)) fail(405, "Use GET or POST.");
  if (guest) {
    if (method === "GET") {
      const event = publicEvent(repo, guest[1]);
      send(200, {
        title: event.title,
        hosts: event.hosts,
        consent: sms ? guestConsent : null,
        testOutbox,
      });
    } else {
      const data = await readBody(request, 4096);
      const result = repo.transaction(() =>
        submitDetails(
          repo,
          direct,
          publicEvent(repo, guest[1]).id,
          data,
          request.socket.remoteAddress,
          sms,
          testing,
        ),
      );
      send(202, result);
    }
    return true;
  }
  contactOwner(session);
  const eventId = host[1];
  app.ownedEvent(session, eventId);
  if (method === "GET") send(200, eventDetails(repo, eventId, direct));
  else {
    requireCsrf();
    const input = await readBody(request, 4096);
    send(
      200,
      repo.transaction(() =>
        changeDetails(repo, app, session, eventId, input, direct),
      ),
    );
  }
  return true;
}
export function checkedGuests(repo, eventId, people, allowSms) {
  if (!Array.isArray(people)) return people;
  const result = [];
  for (const p of people) {
    if (p?.source !== "guest") {
      result.push(p);
      continue;
    }
    const row = repo.one(
      "SELECT * FROM event_contacts WHERE event_id=? AND id=? AND added_at IS NOT NULL",
      eventId,
      text(p.guestContactId, "event guest", 36),
    );
    if (!row) fail(403, "Choose a guest from this event.");
    const data = JSON.parse(repo.decrypt(row.details_ciphertext));
    if (
      (p.smsSelected &&
        (!allowSms ||
          !data.phone ||
          p.phone !== data.phone ||
          row.phone_origin !== "opted_in" ||
          row.consent_text !== guestConsent)) ||
      (p.emailSelected && p.email !== data.email)
    )
      fail(403, "Use the contact method chosen by the guest.");
    const { guestContactId, ...rest } = p;
    result.push({
      ...rest,
      phoneOrigin: p.smsSelected ? "opted_in" : undefined,
    });
  }
  return result;
}
// A queued guest text must still have consent for this event and destination.
export function guestTextPermitted(repo, eventId, phoneHash) {
  return !!repo.one(
    "SELECT 1 FROM event_contacts WHERE event_id=? AND phone_hash=? AND phone_origin='opted_in' AND consent_text=? AND consent_at IS NOT NULL AND added_at IS NOT NULL LIMIT 1",
    eventId, phoneHash, guestConsent,
  );
}
export function guestTexts(repo, direct, eventId, recipients, release = false) {
  const seen = new Set();
  for (const p of recipients) {
    if (p.source !== "guest" || !p.smsSelected) continue;
    const key = direct.digest("phone", p.phone);
    if (seen.has(key)) continue;
    seen.add(key);
    if (release)
      repo.run(
        "UPDATE event_text_counts SET used=used-1 WHERE event_id=? AND phone_hash=? AND used>0",
        eventId,
        key,
      );
    else if (
      !repo.run(
        "INSERT INTO event_text_counts AS counts(event_id,phone_hash,used) VALUES(?,?,1) ON CONFLICT(event_id,phone_hash) DO UPDATE SET used=counts.used+1 WHERE counts.used<3",
        eventId,
        key,
      ).changes
    )
      fail(409, "This guest has reached the three-text limit for this event.");
  }
}
