import { randomUUID, randomBytes } from "node:crypto";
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
        steps: tiers.slice(1).map(({ min, rate }) => ({
          minQuantity: min,
          kind: "price",
          value: rate,
        })),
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
    limit: ready ? 5000 : 0,
    availableToday: ready ? capacity.remaining : 0,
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
      "This order exceeds the available corporate pricing or delivery settings. No payment was taken.",
    );
}
export function campaignSettings(input) {
  keys(input, ["company", "department", "quantity", "logo"]);
  const company = label(input.company || "", "company name", 40, false);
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
// The sender printed on a card is independent of the verified payment contact.
export function setCompanySender(cart, s, input) {
  keys(input, ["orderId", "senderName", "previous"]);
  const row = cart.current(s, true);
  const campaign = cart.decode(row?.campaign_ciphertext);
  if (!campaign || typeof input.orderId !== "string")
    fail(409, "Open your paid company order.");
  const paid = cart.repo.one(
    "SELECT id FROM billing_cart_orders WHERE id=? AND cart_id=? AND session_id=? AND status='paid' AND entitled=1 AND send_authorized_at='' AND unused_refund_key IS NULL",
    input.orderId, row.id, s.id,
  );
  if (!paid) fail(409, "Open your paid company order.");
  if ((campaign.senderName || "") !== input.previous)
    fail(409, "The sender changed. Reload before editing this order.");
  campaign.senderName = label(input.senderName, "sender name", 40);
  cart.repo.run(
    "UPDATE direct_carts SET campaign_ciphertext=? WHERE id=?",
    cart.encode(campaign), row.id,
  );
  cart.touch(row);
  return { senderName: campaign.senderName };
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

// This capability only lets a verified employee volunteer their own address.
// It never opens the buyer's cart, receipt, proof or directory.
export function issueSignup(cart, s, input) {
  keys(input, ["orderId", "disable"]);
  const view = cart.view(s);
  if (
    !view.campaign ||
    !view.prepaid ||
    view.prepaid.refunding ||
    view.prepaid.id !== input.orderId ||
    view.status !== "open" ||
    (!input.disable && view.lines.length !== 1)
  )
    fail(409, "Use an active paid company order with one design.");
  const token = input.disable ? "" : randomBytes(32).toString("base64url");
  cart.repo.run(
    "UPDATE direct_carts SET signup_hash=? WHERE id=? AND session_id=?",
    token ? cart.direct.digest("enrollment", token) : null,
    view.id,
    s.id,
  );
  return { token };
}
export function joinSignup(cart, s, input) {
  keys(input, ["token", "name", "consent"]);
  cart.current(s);
  if (!s.email_hash || !cart.direct.isVerified(s, "email"))
    fail(403, "Verify your own work email first.");
  if (
    input.consent !== true ||
    typeof input.token !== "string" ||
    !/^[a-zA-Z0-9_-]{43}$/.test(input.token)
  )
    fail(422, "Open the original link and consent to receiving a card.");
  const name = label(input.name, "name", 32);
  const person = cart.normalize({
    name,
    email: cart.repo.decrypt(s.email_ciphertext),
  });
  const digest = cart.direct.digest("enrollment", input.token);
  const unavailable = () =>
    fail(409, "This list is closed or full. Ask your organizer for help.");
  // Lock the parent before checking available seats, including on PostgreSQL.
  if (
    !cart.repo.run(
      "UPDATE direct_carts SET signup_hash=? WHERE signup_hash=? AND status='open'",
      digest,
      digest,
    ).changes
  )
    unavailable();
  const order = cart.repo.one(
    "SELECT c.id,o.quantity FROM direct_carts c JOIN billing_cart_orders o ON o.cart_id=c.id WHERE c.signup_hash=? AND c.campaign_ciphertext IS NOT NULL AND o.status='paid' AND o.entitled=1 AND o.send_authorized_at='' AND o.unused_refund_key IS NULL",
    digest,
  );
  if (!order) unavailable();
  const lines = cart.repo.all(
    "SELECT id,gift_ciphertext FROM direct_cart_lines WHERE cart_id=?",
    order.id,
  );
  if (lines.length !== 1 || lines[0].gift_ciphertext) unavailable();
  const line = lines[0];
  if (
    cart.repo.one(
      "SELECT 1 FROM direct_cart_recipients WHERE line_id=? AND address_hash=?",
      line.id,
      person.address,
    )
  )
    return { joined: true };
  const totals = cart.repo.one(
    "SELECT count(*) n,coalesce(max(position),0) pos FROM direct_cart_recipients WHERE line_id=?",
    line.id,
  );
  if (totals.n >= order.quantity) unavailable();
  cart.repo.run(
    "INSERT INTO direct_cart_recipients(id,line_id,contact_ciphertext,channel,source,address_hash,position,created_at) VALUES(?,?,?,'email','opted_in',?,?,?)",
    randomUUID(),
    line.id,
    cart.encode(person.contact),
    person.address,
    totals.pos + 1,
    cart.repo.now(),
  );
  cart.touch(order, line);
  return { joined: true };
}
