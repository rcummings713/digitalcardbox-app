import { hasAdminAccess } from "./domain/admin.mjs";
import { keepsakePriceMinor } from "../src/modules/billing/pricing.ts";
import { randomUUID } from "node:crypto";
import { fail, keys, text } from "./domain/events.mjs";

export function promotionCode(value) {
  if (value === undefined || value === "") return "";
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{3,40}$/.test(value.trim()))
    fail(422, "Enter a valid promotion code.");
  return value.trim().toUpperCase();
}

export function createPromotion(repo, hostId, input) {
  keys(input, ["code", "name", "kind", "value", "product", "audience", "targetAccountId", "startsAt", "endsAt", "maxUses"]);
  const code = promotionCode(input.code);
  const name = text(input.name, "promotion name", 80);
  const { kind, value, product, audience, maxUses } = input;
  const starts = Date.parse(input.startsAt), ends = Date.parse(input.endsAt);
  if (!code || !["price", "amount", "percent"].includes(kind) ||
      !Number.isInteger(value) || value < 0 || value > (kind === "percent" ? 100 : keepsakePriceMinor) ||
      (kind !== "price" && value === 0) || !["premium-card", "event-book", "all"].includes(product) ||
      !["public", "customer", "internal"].includes(audience) ||
      !Number.isInteger(maxUses) || maxUses < 1 || maxUses > 100000 ||
      !Number.isFinite(starts) || !Number.isFinite(ends) || ends <= starts || ends <= repo.clock().getTime())
    fail(422, "Choose valid promotion terms and dates.");
  if (audience === "internal" && !((kind === "percent" && value === 100) || (kind === "price" && value === 0)))
    fail(422, "Internal testing promotions must make the order complimentary.");
  const target = audience === "customer" ? input.targetAccountId : null;
  if (audience === "customer" && (typeof target !== "string" || !/^(?:visitor-)?[a-f0-9-]{36}$/i.test(target) || !repo.one("SELECT host_id FROM auth_subjects WHERE host_id=?", target)))
    fail(422, "Enter the customer's verified account ID.");
  if (repo.one("SELECT code FROM billing_promotions WHERE code=?", code))
    fail(409, "That promotion code already exists.");
  repo.run("INSERT INTO billing_promotions(code,name,kind,value,product,audience,target_host_id,starts_at,ends_at,max_uses,enabled,created_by,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,1,?,?)",
    code, name, kind, value, product, audience, target, new Date(starts).toISOString(),
    new Date(ends).toISOString(), maxUses, hostId, repo.now());
  repo.audit(hostId, "Promotion created: " + code);
}

function eligibleAccount(repo, session, audience, target) {
  if (audience === "public") return true;
  if (!session?.managedAccountId || (target && target !== session.managedAccountId)) return false;
  const bridge = repo.one("SELECT issuer,subject,recovery FROM auth_sessions WHERE token_hash=?", session.token_hash);
  if (!bridge || bridge.recovery || !repo.one("SELECT host_id FROM auth_subjects WHERE host_id=? AND issuer=? AND subject=?", session.managedAccountId, bridge.issuer, bridge.subject))
    return false;
  if (audience === "customer") return true;
  if (!session.adminMfa) return false;
  if (hasAdminAccess(session)) return true;
  const grant = repo.one("SELECT expires_at,revoked_at FROM admin_access_grants WHERE host_id=? AND issuer=? AND subject=?", session.managedAccountId, bridge.issuer, bridge.subject);
  return !!grant && !grant.revoked_at && Date.parse(grant.expires_at) > repo.clock().getTime();
}

export function promotionPrice(repo, order, code, session) {
  code = promotionCode(code);
  if (!code) return;
  const p = repo.one("SELECT * FROM billing_promotions WHERE code=?", code);
  const now = repo.clock().getTime();
  const hostId = session?.managedAccountId || null;
  if (!p || !p.enabled || Date.parse(p.starts_at) > now || Date.parse(p.ends_at) <= now ||
      (p.product !== "all" && p.product !== order.product) ||
      !eligibleAccount(repo, session, p.audience, p.target_host_id))
    fail(422, "This promotion is unavailable for your purchase.");
  const used = repo.one("SELECT coalesce(sum(quantity),0) AS n FROM billing_promotion_redemptions WHERE code=?", code).n;
  if (used + (order.quantity ?? 1) > p.max_uses) fail(422, "This promotion has reached its limit.");
  const base = order.unit_amount_minor ?? order.amount_minor;
  const amount = p.kind === "price" ? p.value :
    p.kind === "amount" ? Math.max(0, base - p.value) : Math.round(base * (100 - p.value) / 100);
  if (amount >= base || (amount > 0 && amount < 50))
    fail(422, "This promotion cannot be applied to this purchase.");
  return {code, amount, base, audience:p.audience, hostId:p.audience==="public"?null:hostId};
}
export function reservePromotion(repo, order, code, session, direct = false) {
  const price=promotionPrice(repo,order,code,session);
  if(!price)return;
  const quantity=order.quantity??1;
  repo.run("INSERT INTO billing_promotion_redemptions(id,code,event_order_id,direct_order_id,amount_minor,base_amount_minor,authorized_host_id,audience,created_at,cart_order_id,quantity) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
    randomUUID(),price.code,direct||order.quantity?null:order.id,direct?order.id:null,price.amount*quantity,price.base*quantity,
    price.hostId,price.audience,repo.now(),order.quantity?order.id:null,quantity);
}

export function checkPromotionAccess(repo, order, session) {
  if (order.promotion_audience && !eligibleAccount(repo, session, order.promotion_audience, order.promotion_host_id))
    fail(403, "Sign into the authorized account to use this promotion.");
}

export function listPromotions(repo) {
  return repo.all(`SELECT p.*, (SELECT coalesce(sum(r.quantity),0) FROM billing_promotion_redemptions r WHERE r.code=p.code) AS reserved,
    (SELECT coalesce(sum(r.quantity),0) FROM billing_promotion_redemptions r LEFT JOIN billing_orders o ON o.id=r.event_order_id
      LEFT JOIN billing_direct_orders d ON d.id=r.direct_order_id
      LEFT JOIN billing_cart_orders c ON c.id=r.cart_order_id WHERE r.code=p.code AND coalesce(o.status,d.status,c.status) IN ('paid','partially_refunded','refunded','disputed')) AS completed,
    (SELECT coalesce(sum(r.amount_minor),0) FROM billing_promotion_redemptions r LEFT JOIN billing_orders o ON o.id=r.event_order_id
      LEFT JOIN billing_direct_orders d ON d.id=r.direct_order_id
      LEFT JOIN billing_cart_orders c ON c.id=r.cart_order_id WHERE r.code=p.code AND coalesce(o.status,d.status,c.status) IN ('paid','partially_refunded','refunded','disputed')) AS gross_minor
    FROM billing_promotions p ORDER BY p.created_at DESC`);
}
