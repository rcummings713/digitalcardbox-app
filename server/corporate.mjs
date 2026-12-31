import { randomUUID } from "node:crypto";
import { keys, fail, text } from "./domain/events.mjs";
import { tiers, services, estimate } from "../src/modules/billing/corporate.ts";
import { validEmail } from "../src/modules/contacts/public.ts";
import { emailCapacity, bulkReady } from "./send-limits.mjs";

function label(value, name, limit = 60, required = true) {
  const clean = text(value, name, limit, required);
  if (/[\r\n<>]|https?:|www\./i.test(clean))
    fail(422, "Check the " + name + ".");
  return clean;
}
export function offer(repo) {
  const row = repo.one(
    "SELECT id,label FROM billing_bulk_discounts WHERE team_rate=1",
  );
  return row
    ? {
        ...row,
        steps: [
          { minQuantity: tiers[1].min, kind: "price", value: tiers[1].rate },
        ],
      }
    : null;
}
export function availability(repo, direct) {
  const capacity = emailCapacity(repo, direct.bulk);
  const ready =
    direct.configuration().emailReady &&
    (direct.emailDelivery.mode !== "resend" || bulkReady(direct.bulk)) &&
    !repo.one(
      "SELECT 1 FROM sending_pauses WHERE cleared_at IS NULL AND scope='site'",
    );
  return {
    team: !!offer(repo),
    limit: ready ? Math.min(100, capacity.remaining) : 0,
  };
}
export function campaignGate(repo, direct, quantity) {
  const { limit, team } = availability(repo, direct);
  if (
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    quantity > limit ||
    (!team && quantity >= tiers[1].min)
  )
    fail(
      409,
      "Request a quote for this quantity or delivery window. No payment was taken.",
    );
}
export function campaignSettings(input) {
  keys(input, ["company", "department", "quantity", "logo"]);
  const company = label(input.company, "company name", 40);
  const department = label(input.department ?? "", "cost center", 60, false);
  const logo = input.logo ?? "";
  // Only bounded, locally rasterized PNGs. Never embed external links or active content.
  if (
    typeof logo !== "string" ||
    (logo &&
      (logo.length > 24000 ||
        !/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+=*$/.test(logo)))
  )
    fail(422, "Choose a smaller company logo.");
  if (logo) {
    const data = Buffer.from(logo.split(",")[1], "base64");
    if (
      data.length < 32 ||
      data.readUInt32BE(16) > 320 ||
      data.readUInt32BE(20) > 160
    )
      fail(422, "Choose a smaller company logo.");
  }
  return { company, department, quantity: input.quantity, logo };
}
export function requestQuote(cart, s, input) {
  keys(input, [
    "requestKey",
    "company",
    "email",
    "quantity",
    "date",
    "annual",
    "services",
    "consent",
    "design",
  ]);
  cart.current(s);
  const { requestKey, email, quantity, date, annual, services: wanted } = input;
  if (
    typeof requestKey !== "string" ||
    !/^[0-9a-f-]{36}$/.test(requestKey) ||
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    quantity > 1000000 ||
    typeof annual !== "boolean" ||
    !Array.isArray(wanted) ||
    wanted.length > services.length ||
    wanted.some((v) => !services.includes(v)) ||
    typeof email !== "string" ||
    !validEmail(email) ||
    email.length > 254 ||
    input.consent !== true
  )
    fail(422, "Check the quantity, work email and permission to contact you.");
  if (
    typeof date !== "string" ||
    (date &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !Number.isFinite(Date.parse(date)) ||
        new Date(date).toISOString().slice(0, 10) !== date ||
        date < cart.repo.now().slice(0, 10)))
  )
    fail(422, "Choose today or a future date.");
  const details = {
    company: label(input.company, "company name"),
    email,
    quantity,
    date,
    annual,
    services: wanted,
    design: label(input.design || "", "template", 100, false),
    consent: true,
  };
  const old = cart.repo.one(
    "SELECT * FROM corporate_requests WHERE session_id=? AND request_key=?",
    s.id,
    requestKey,
  );
  if (old) {
    if (
      JSON.stringify(cart.decode(old.details_ciphertext)) !==
      JSON.stringify(details)
    )
      fail(409, "This request was already received.");
    return { id: old.id };
  }
  cart.direct.quota("corporate:" + s.id, 5);
  const id = randomUUID();
  cart.repo.run(
    "INSERT INTO corporate_requests(id,session_id,request_key,details_ciphertext,created_at) VALUES(?,?,?,?,?)",
    id,
    s.id,
    requestKey,
    cart.encode(details),
    cart.repo.now(),
  );
  return { id };
}
export function manageCorporate(repo, owner, method, input) {
  if (method === "POST") {
    keys(input, ["active"]);
    if (typeof input.active !== "boolean") fail(422, "Choose a rate status.");
    const active = offer(repo);
    if (input.active && !active) {
      const id = randomUUID();
      repo.run(
        "INSERT INTO billing_bulk_discounts(id,label,starts_at,enabled,created_by,created_at,team_rate) VALUES(?,?,?,0,?,?,1)",
        id,
        "Corporate · Team Bulk",
        repo.now(),
        owner,
        repo.now(),
      );
      repo.run(
        "INSERT INTO billing_bulk_discount_steps(discount_id,min_quantity,kind,value) VALUES(?,?,'price',?)",
        id,
        tiers[1].min,
        estimate(25).rate,
      );
    } else if (!input.active && active)
      repo.run(
        "UPDATE billing_bulk_discounts SET team_rate=2,disabled_at=? WHERE id=?",
        repo.now(),
        active.id,
      );
    repo.audit(
      owner,
      "Corporate rate " + (input.active ? "enabled" : "disabled"),
    );
  } else if (method === "PATCH") {
    keys(input, ["id", "state"]);
    if (
      typeof input.id !== "string" ||
      !["reviewed", "closed"].includes(input.state) ||
      !repo.run(
        "UPDATE corporate_requests SET state=? WHERE id=?",
        input.state,
        input.id,
      ).changes
    )
      fail(422, "Check the request.");
    repo.audit(owner, "Corporate inquiry " + input.id + " " + input.state);
  } else if (method !== "GET") fail(405, "Use GET, POST or PATCH.");
  const requests = [];
  for (const row of repo.all(
    "SELECT id,details_ciphertext,created_at,state FROM corporate_requests WHERE state<>'closed' ORDER BY created_at LIMIT 100",
  ))
    requests.push({
      ...JSON.parse(repo.decrypt(row.details_ciphertext)),
      id: row.id,
      created: row.created_at,
      state: row.state,
    });
  return { active: !!offer(repo), requests };
}
