import { relationships } from "../../src/modules/cards/keepsake.ts";
import { isStockCover, coverPhotoId } from "../../src/modules/events/covers.ts";
import { eventTypes } from "../../src/modules/events/occasions.ts";
import { validateDesign } from "../../src/modules/design/contracts.ts";
import { templates, gifStore } from "../../src/modules/media/catalog.ts";
import { textPanel } from "../../src/modules/design/folded-card.ts";
import { cardBlockLimit, textLimits } from "../../src/modules/limits.ts";
export class Problem extends Error {
  constructor(status, message, code = "request_rejected") {
    super(message);
    this.status = status;
    this.code = code;
  }
}
export const fail = (status, message, code) => {
  throw new Problem(status, message, code);
};
export const styles = [...templates.map((d) => d.id), "ai-art"];
export const gifIds = gifStore.map((g) => g.id);
export { eventTypes } from "../../src/modules/events/occasions.ts";

export function object(value) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    fail(422, "Send a JSON object.");
  return value;
}
export function keys(value, allowed) {
  object(value);
  if (Object.keys(value).some((k) => !allowed.includes(k)))
    fail(422, "This request contains unsupported fields.");
}
export function text(value, name, max, required = true) {
  if (typeof value !== "string") fail(422, `Add a valid ${name}.`);
  const result = value.trim();
  if (
    (required && !result) ||
    result.length > max ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(result)
  )
    fail(
      422,
      `Check ${name}; use ${required ? "1–" : "up to "}${max} characters.`,
    );
  return result;
}
export function checkTextLimit(value, name, max, previous) {
  if (typeof value === "string" && value !== previous && value.length > max)
    fail(400, `Use up to ${max} characters for ${name}.`, "text_limit");
}
export function checkCardText(design, previous) {
  if (design.kind !== "card") return;
  checkTextLimit(design.envelope?.to, "the envelope recipient", textLimits.recipient, previous?.envelope?.to);
  const previousText = new Map(previous?.blocks.map(block => [block.id, block.text]));
  for (const block of design.blocks)
    checkTextLimit(block.text, block.label, cardBlockLimit(block.id, textPanel(block) === "front"), previousText.get(block.id));
}
export function dayInZone(now, timezone) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}
export function shiftDays(day, n) {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function shiftMonths(day, n) {
  const date = new Date(day + "T12:00:00Z");
  const original = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + n);
  const last = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
  ).getUTCDate();
  date.setUTCDate(Math.min(original, last));
  return date.toISOString().slice(0, 10);
}
export function windowFor(event, now = new Date()) {
  if (event.status === "draft" || event.status === "paused")
    return event.status;
  const today = dayInZone(now, event.timezone);
  if (event.type === "One-off occasion")
    return today <= event.date ? "open" : "closed";
  if (today < shiftMonths(event.date, -6)) return "scheduled";
  if (today <= shiftDays(event.date, 90)) return "open";
  if (event.type === "Wedding" && today <= shiftMonths(event.date, 12))
    return "gift-only";
  return "closed";
}
// Only the standard guest landing displays a cover. Private photos follow the
// same window for both the invitation response and each image request.
export function guestCover(event, window) {
  if (event.invitation_json || !["open", "gift-only"].includes(window)) return "celebration";
  return event.cover;
}
const eventFields = [
  "title",
  "hosts",
  "type",
  "date",
  "timezone",
  "location",
  "welcome",
  "cover",
  "status",
  "bookLayout",
  "invitation",
  "saveTheDate",
];
export function validateEvent(input, current, now) {
  keys(input, eventFields);
  const value = { ...current, ...input };
  checkTextLimit(value.title, "the card box title", textLimits.eventTitle, current?.title);
  checkTextLimit(value.hosts, "the host name", textLimits.hostNames, current?.hosts);
  checkTextLimit(value.location, "the location", textLimits.eventLocation, current?.location);
  checkTextLimit(value.welcome, "the welcome note", textLimits.welcomeNote, current?.welcome);
  const result = {
    title: text(value.title, "card box title", 100),
    hosts: text(value.hosts, "host name", 100),
    type: text(value.type, "occasion", 80),
    date: text(value.date, "date", 10),
    timezone: text(value.timezone, "time zone", 80),
    location: text(value.location ?? "", "location", 160, false),
    welcome: text(value.welcome ?? "", "welcome", 800, false),
    status: value.status ?? "draft",
    cover: value.cover ?? "celebration",
    bookLayout: value.bookLayout ?? "editorial",
    invitation: null,
    saveTheDate: null,
  };
  if (value.invitation != null) {
    try {
      result.invitation = validateDesign(value.invitation, "invitation");
    } catch {
      fail(422, "Choose a valid invitation design.");
    }
  }
  if (result.invitation?.variant)
    fail(422, "Save a save-the-date in its own event design.");
  if (value.saveTheDate != null) {
    try {
      result.saveTheDate = validateDesign(value.saveTheDate, "invitation");
      if (result.saveTheDate.variant !== "save-the-date") throw new Error();
    } catch {
      fail(422, "Choose a valid save-the-date design.");
    }
  }
  if (!eventTypes.includes(result.type))
    fail(422, "Choose an available occasion.");
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(result.date) ||
    !Number.isFinite(Date.parse(result.date + "T12:00:00Z")) ||
    new Date(result.date + "T12:00:00Z").toISOString().slice(0, 10) !==
      result.date
  )
    fail(422, "Choose a valid event date.");
  try {
    dayInZone(now, result.timezone);
  } catch {
    fail(422, "Choose a valid time zone.");
  }
  if (
    !["draft", "published", "paused"].includes(result.status) ||
    (!isStockCover(result.cover) && !coverPhotoId(result.cover)) ||
    !["editorial", "collage"].includes(result.bookLayout)
  )
    fail(422, "Choose valid event settings.");
  if (
    current?.locked_at &&
    (result.date !== current.date ||
      result.type !== current.type ||
      result.timezone !== current.timezone)
  )
    fail(
      409,
      "The event date, occasion and time zone are locked after the first card or gift attempt.",
    );
  if (result.type === "One-off occasion" && !current?.locked_at) {
    const today = dayInZone(now, result.timezone);
    if (result.date < today || result.date > shiftDays(today, 90))
      fail(422, "Choose a closing date within the next 90 days.");
  }
  return result;
}
export function validateCard(input, flags, includeNewCards = false, previous) {
  keys(input, [
    "requestKey",
    "name",
    "note",
    "style",
    "gif",
    "consent",
    "relationship",
    "artId",
    "design",
  ]);
  checkTextLimit(input.name, "your name", textLimits.sender, previous?.name);
  checkTextLimit(input.note, "the message", textLimits.message, previous?.note);
  const card = {
    requestKey: text(input.requestKey, "submission reference", 80),
    name: text(input.name, "name", 80),
    note: text(input.note, "note", 5000),
    style: input.style,
    artId: input.artId ?? null,
    gif: input.gif || null,
    consent: includeNewCards || input.consent,
    relationship: input.relationship ?? null,
    design: null,
  };
  if (card.relationship !== null && !relationships.includes(card.relationship))
    fail(422, "Choose a listed relationship or leave it blank.");
  if (input.design != null) {
    try {
      card.design = validateDesign(input.design, "card");
    } catch {
      fail(422, "Choose a valid card layout.");
    }
    checkCardText(card.design, previous?.design_json ? JSON.parse(previous.design_json) : undefined);
    if (card.design.blocks.find((b) => b.id === "message")?.text !== card.note)
      fail(422, "Keep the message in your layout and note together.");
    if (card.design.gif !== (card.gif || undefined))
      fail(422, "Use the same GIF in the card and its layout.");
  }
  if (!/^[a-zA-Z0-9_-]{8,80}$/.test(card.requestKey))
    fail(422, "The submission reference is invalid.");
  if (!styles.includes(card.style))
    fail(422, "Choose a card from the collection.");
  if (
    (card.style === "ai-art" &&
      (typeof card.artId !== "string" ||
        !/^[a-f0-9-]{36}$/.test(card.artId))) ||
    (card.style !== "ai-art" && card.artId !== null)
  )
    fail(422, "Choose approved artwork or a collection design.");
  if (card.gif !== null && (!gifIds.includes(card.gif) || !flags.gifs))
    fail(422, "Choose an available GIF from the library.");
  if (typeof card.consent !== "boolean")
    fail(422, "Choose whether this card may appear in the event book.");
  return card;
}
