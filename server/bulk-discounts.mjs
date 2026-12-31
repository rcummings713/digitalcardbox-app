import { randomUUID } from "node:crypto";
import { keys, fail, text } from "./domain/events.mjs";
import { unitPrice } from "../src/modules/billing/cart-pricing.ts";
function stepsFor(repo, id) {
  return repo
    .all(
      "SELECT min_quantity,kind,value FROM billing_bulk_discount_steps WHERE discount_id=? ORDER BY min_quantity",
      id,
    )
    .map(({ min_quantity, kind, value }) => ({
      minQuantity: min_quantity,
      kind,
      value,
    }));
}
export function liveDiscount(repo, base, internal = false) {
  const now = repo.now();
  const d = repo.one(
    "SELECT id,label FROM billing_bulk_discounts WHERE enabled=1 AND starts_at<=? AND (ends_at IS NULL OR ends_at>?)",
    now,
    now,
  );
  if (!d) return null;
  const steps = stepsFor(repo, d.id);
  if (steps.some((s) => unitPrice(base, s) < 1 || unitPrice(base, s) >= base))
    return null;
  return { label: d.label, steps, ...(internal ? { id: d.id } : {}) };
}
export function discountHistory(repo, base) {
  const discounts = [];
  for (const row of repo.all(
    "SELECT d.*, (SELECT count(*) FROM billing_cart_orders o WHERE o.bulk_discount_id=d.id AND paid_at IS NOT NULL) orders,(SELECT coalesce(sum(discount_minor),0) FROM billing_cart_orders o WHERE o.bulk_discount_id=d.id AND paid_at IS NOT NULL) savings FROM billing_bulk_discounts d WHERE d.team_rate=0 ORDER BY d.created_at DESC,d.id DESC LIMIT 100",
  )) {
    discounts.push({ ...row, steps: stepsFor(repo, row.id) });
  }
  return { base, discounts };
}
function date(value) {
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value)))
    fail(422, "Choose a valid date and time.");
  return new Date(value).toISOString();
}
export function changeDiscount(repo, owner, base, input, method) {
  const now = repo.now();
  if (method === "PATCH") {
    keys(input, ["id", "enabled"]);
    if (
      input.enabled !== false ||
      typeof input.id !== "string" ||
      !repo.run(
        "UPDATE billing_bulk_discounts SET enabled=0,disabled_at=? WHERE id=? AND enabled=1",
        now,
        input.id,
      ).changes
    )
      fail(409, "Check which discount is on.");
    repo.audit(owner, "Disabled bulk discount " + input.id);
    return;
  }
  if (method !== "POST") fail(405, "Use GET, POST or PATCH.");
  keys(input, ["label", "steps", "startsAt", "endsAt"]);
  const label = text(input.label, "discount name", 40),
    starts = date(input.startsAt),
    ends = input.endsAt ? date(input.endsAt) : null;
  if (ends && (ends <= starts || ends <= now))
    fail(422, "Choose an end after the start and in the future.");
  if (
    !Array.isArray(input.steps) ||
    !input.steps.length ||
    input.steps.length > 3
  )
    fail(422, "Choose one to three steps.");
  let last = 1,
    previous = base;
  for (const step of input.steps) {
    keys(step, ["minQuantity", "kind", "value"]);
    const { minQuantity: n, kind, value } = step;
    if (
      !Number.isInteger(n) ||
      n <= last ||
      n > 100 ||
      !["price", "percent", "amount"].includes(kind) ||
      !Number.isSafeInteger(value) ||
      value <= 0 ||
      (kind === "percent" && value > 90)
    )
      fail(
        422,
        "Use increasing quantities from 2 to 100 and a positive value. Percent off cannot exceed 90.",
      );
    const price = unitPrice(base, step);
    if (price >= previous || price < 1 || price * n < 50)
      fail(
        422,
        "Each step must reduce the price per card and leave a payable total of at least $0.50.",
      );
    previous = price;
    last = n;
  }
  const id = randomUUID();
  const old = repo.one("SELECT id FROM billing_bulk_discounts WHERE enabled=1");
  if (old)
    changeDiscount(repo, owner, base, { id: old.id, enabled: false }, "PATCH");
  repo.run(
    "INSERT INTO billing_bulk_discounts(id,label,starts_at,ends_at,enabled,created_by,created_at) VALUES(?,?,?,?,1,?,?)",
    id,
    label,
    starts,
    ends,
    owner,
    now,
  );
  for (const s of input.steps)
    repo.run(
      "INSERT INTO billing_bulk_discount_steps(discount_id,min_quantity,kind,value) VALUES(?,?,?,?)",
      id,
      s.minQuantity,
      s.kind,
      s.value,
    );
  repo.audit(
    owner,
    "Enabled bulk discount " + id + " · " + JSON.stringify(input.steps),
  );
}
