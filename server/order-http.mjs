import { hash, secret } from "./domain/identity.mjs";
import { keys, fail } from "./domain/events.mjs";
import { normalizePhone } from "../src/modules/contacts/phone.ts";
import { quietUntil } from "./delivery.mjs";

const prefix = "/api/direct/cart-orders/";
function table(channel) {
  return channel === "sms" ? "direct_sms_outbox" : "direct_email_outbox";
}
function itemRows(repo, id) {
  return repo.all(
    "SELECT i.*,c.recipient_ciphertext,c.recipient_token_ciphertext,c.delivery_channel,c.gift_ciphertext,c.status card_status,coalesce(e.state,m.state) delivery FROM billing_cart_order_items i JOIN direct_cards c ON c.id=i.card_id LEFT JOIN direct_email_outbox e ON e.card_id=c.id AND e.kind='recipient' LEFT JOIN direct_sms_outbox m ON m.card_id=c.id AND m.kind='recipient' WHERE i.order_id=? ORDER BY c.created_at,c.id",
    id,
  );
}
function details(repo, cart, o, support = false) {
  const campaign=cart.decode(repo.one("SELECT campaign_ciphertext FROM direct_carts WHERE id=?",o.cart_id)?.campaign_ciphertext);
  const scheduled=campaign?.scheduledAt>repo.now();
  const items = itemRows(repo, o.id).map((row) => {
    const address = JSON.parse(repo.decrypt(row.recipient_ciphertext));
    const live =
      !!o.entitled && row.state === "sent" && row.card_status === "sent";
    return {
      id: row.id,
      paidMinor: row.paid_minor,
      refundDue: !!row.refund_due,
      name: address.name,
      email: address.email,
      phone: address.phone,
      channel: row.delivery_channel,
      state: live ? row.delivery : row.state,
      resends: row.resend_count,
      ...(campaign?{acknowledgedAt:row.acknowledged_at}:{}),
      ...(live && !scheduled && !support && row.delivery !== "suppressed"
        ? { path: "/card/" + repo.decrypt(row.recipient_token_ciphertext) }
        : {}),
    };
  });
  return {
    order: cart.billing.view(o),
    ...(campaign?{campaign}:{}),
    items,
    ...(support ? { buyer: o.directContact } : {}),
  };
}
function correct(repo, direct, cart, id, itemId, input) {
  keys(input, ["email", "phone", "channel", "smsConsent"]);
  const order = cart.billing.records.order(id);
  const row = itemRows(repo, id).find((r) => r.id === itemId);
  if (!row) fail(404, "Card not found.");
  if (
    !order.entitled ||
    row.state !== "sent" ||
    row.card_status !== "sent" ||
    row.delivery !== "failed" ||
    row.resend_count >= 2
  )
    fail(409, "Only a failed delivery can be corrected, up to twice.");
  if (
    repo.one("SELECT 1 FROM billing_cart_refund_items WHERE item_id=?", itemId)
  )
    fail(409, "Check the refund first.");
  direct.requireAvailable();
  const previous = cart.decode(row.recipient_ciphertext);
  const p = cart.normalize({
    name: previous.name,
    phone: input.phone,
    email: input.email,
    channel: input.channel,
    source: "typed",
  });
  const sms = p.channel === "sms",
    cfg = direct.configuration();
  if(sms && repo.one("SELECT campaign_ciphertext FROM direct_carts WHERE id=?",order.cart_id)?.campaign_ciphertext)fail(422,"Company campaigns use email only.");
  if (sms && input.smsConsent !== true)
    fail(422, "Confirm permission for this number.");
  if (sms ? !cfg.smsReady : !cfg.emailReady)
    fail(409, "Delivery is currently unavailable.");
  if (sms && direct.sms.mode === "twilio")
    direct.requireSmsDestination(p.contact.phone);
  if (sms ? direct.suppressed(p.address) : direct.emailSuppressed(p.address))
    fail(409, "This person has opted out.");
  if (
    row.gift_ciphertext &&
    cart.decode(row.gift_ciphertext).kind === "phone" &&
    p.contact.phone !== previous.phone
  )
    fail(409, "Contact support to review this gift destination.");
  direct.quota("send:recipient:" + p.address, 3);
  if (
    !repo.run(
      "DELETE FROM " +
        table(row.delivery_channel) +
        " WHERE card_id=? AND kind='recipient' AND state='failed'",
      row.card_id,
    ).changes
  )
    fail(409, "The delivery changed.");
  const token = secret();
  repo.run(
    "UPDATE direct_cards SET recipient_ciphertext=?,recipient_phone_hash=?,recipient_email_hash=?,delivery_channel=?,recipient_token_hash=?,recipient_token_ciphertext=?,consent_at=?,sent_at=? WHERE id=?",
    cart.encode({
      name: previous.name,
      phone: p.contact.phone,
      email: p.contact.email,
    }),
    sms ? p.address : "",
    sms ? null : p.address,
    p.channel,
    hash(token),
    repo.encrypt(token),
    repo.now(),
    repo.now(),
    row.card_id,
  );
  repo.run(
    "UPDATE billing_cart_order_items SET resend_count=resend_count+1 WHERE id=?",
    itemId,
  );
  repo.run(
    "INSERT INTO billing_cart_events(id,order_id,created_at) VALUES(?,?,?)",
    "fix:" + itemId + ":" + row.resend_count + ":" + p.channel + ":v1",
    id,
    repo.now(),
  );
  direct.queue(order.session_id, row.card_id, null, "recipient");
  if (sms && order.quantity > 1)
    repo.run(
      "UPDATE direct_sms_outbox SET not_before=? WHERE card_id=? AND kind='recipient'",
      quietUntil(repo.clock(), order.timezone),
      row.card_id,
    );
}
function search(repo, direct, contact) {
  if (typeof contact !== "string" || !contact.trim() || contact.length > 254)
    fail(422, "Enter a reference, email or US phone number.");
  const value = contact.trim().toLowerCase(),
    phone = normalizePhone(value)?.phone;
  const email = direct.digest("email", value),
    number = direct.digest("phone", phone || "");
  return repo.all(
    "SELECT DISTINCT o.id,o.created_at,o.amount_minor,o.status FROM billing_cart_orders o LEFT JOIN billing_cart_order_items i ON i.order_id=o.id LEFT JOIN direct_cards c ON c.id=i.card_id WHERE o.id=? OR o.buyer_email_hash=? OR c.sender_email_hash=? OR c.recipient_email_hash=? OR c.recipient_phone_hash=? OR c.sender_phone_hash=? ORDER BY o.created_at DESC LIMIT 100",
    value,
    email,
    email,
    email,
    number,
    number,
  );
}
export async function orderHttp({
  cart,
  direct,
  app,
  hostSession,
  jar,
  path,
  method,
  request,
  response,
  readBody,
  cookie,
  secureCookies,
  output,
}) {
  const repo = cart.repo;
  const admin = path.match(
    /^\/api\/admin\/direct-cards\/cart-orders\/(search|[a-f0-9-]{36})$/,
  );
  if (admin) {
    app.requireOperator(hostSession);
    app.requireRecentAuthentication(hostSession);
    if (
      method !== "GET" &&
      request.headers["x-csrf-token"] !== hostSession.csrf_token
    )
      fail(403, "Refresh your operator session.");
    if (admin[1] === "search" && method === "POST")
      return output({
        orders: search(repo, direct, (await readBody(request)).contact),
      });
    if (method !== "GET") fail(405, "Use GET.");
    const order = cart.billing.records.order(admin[1]);
    if (!order) fail(404, "Order not found.");
    return output(details(repo, cart, order, true));
  }
  const link = path.match(
    /^\/api\/direct\/order\/([a-zA-Z0-9_-]{43})\/session$/,
  );
  if (link && method === "POST") {
    keys(await readBody(request), []);
    const o = repo.one(
      "SELECT id FROM billing_cart_orders WHERE receipt_token_hash=? AND paid_at IS NOT NULL",
      hash(link[1]),
    );
    if (!o) fail(404, "Order not found.");
    const csrfToken = secret(),
      maxAge = 1800;
    const encrypted = cart.encode({
      scope: "cart-receipt",
      id: o.id,
      csrfToken,
      until: repo.clock().getTime() + maxAge * 1000,
    });
    response.setHeader(
      "Set-Cookie",
      cookie("dcb_order", encrypted, prefix + o.id, secureCookies, maxAge),
    );
    return output({ id: o.id, csrfToken });
  }
  const route = path.match(
    /^\/api\/direct\/cart-orders\/([a-f0-9-]{36})(?:\/items\/([a-f0-9-]{36}))?$/,
  );
  if (!route) return false;
  const [, id, itemId] = route;
  if (itemId ? method !== "PATCH" : method !== "GET")
    fail(405, "Choose a supported order action.");
  const s = direct.session(jar.dcb_direct);
  const o = cart.billing.records.order(id);
  if (!o) fail(404, "Order not found.");
  const own = s && !s.restricted_card_id && s.id === o.session_id;
  let receipt;
  if (jar.dcb_order) {
    try {
      receipt = cart.decode(jar.dcb_order);
    } catch {
      receipt = null;
    }
  }
  const limited =
    receipt?.scope === "cart-receipt" &&
    receipt.id === id &&
    receipt.until > repo.clock().getTime();
  if (!own && !limited) fail(404, "Order not found.");
  if (itemId) {
    const csrf = request.headers["x-csrf-token"];
    if (
      !csrf ||
      !(
        (own && csrf === s.csrf_token) ||
        (limited && csrf === receipt.csrfToken)
      )
    )
      fail(403, "Refresh your order.", "csrf_failed");
    const input = await readBody(request);
    repo.transaction(() => correct(repo, direct, cart, id, itemId, input));
  } else if (own && !o.paid_at && o.status !== "expired") {
    const order = await cart.billing.status(s, id);
    if (!order.entitled) return output({ order });
  }
  if (itemId || !o.paid_at) {
    await direct.wake();
    await direct.flushDelivery();
  }
  const current = cart.billing.records.order(id);
  return output({
    ...details(repo, cart, current),
    ...(own && current.paid_at && current.send_authorized_at
      ? {
          receiptPath:
            "/order/" + repo.decrypt(current.receipt_token_ciphertext),
        }
      : {}),
  });
}
