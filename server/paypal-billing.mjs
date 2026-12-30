import { fail } from "./domain/events.mjs";
import { hash } from "./domain/identity.mjs";

export const paypalEvents = [
  "PAYMENT.CAPTURE.COMPLETED", "PAYMENT.CAPTURE.PENDING", "PAYMENT.CAPTURE.DENIED",
  "PAYMENT.CAPTURE.REFUNDED", "PAYMENT.CAPTURE.REVERSED", "CUSTOMER.DISPUTE.CREATED",
  "PAYMENT.REFUND.PENDING", "PAYMENT.REFUND.FAILED",
];
const terminal = ["paid", "partially_refunded", "refunded", "disputed"];
const resourceId = (id) => typeof id === "string" && /^[A-Za-z0-9]{5,64}$/.test(id);
function refundCaptureId(refund, liveMode) {
  const link = refund.links?.find((link) => link.rel === "up")?.href;
  const id = typeof link === "string" && link.match(liveMode ? /^https:\/\/api(?:-m)?\.paypal\.com\/v2\/payments\/captures\/([A-Za-z0-9]{5,64})$/ : /^https:\/\/api(?:-m)?\.sandbox\.paypal\.com\/v2\/payments\/captures\/([A-Za-z0-9]{5,64})$/)?.[1];
  if (!id) fail(409, "PayPal refund does not identify a supported capture.");
  return id;
}
export function paypalMinor(amount) {
  if (!amount || amount.currency_code !== "USD" || typeof amount.value !== "string" || !/^\d{1,7}\.\d{2}$/.test(amount.value))
    fail(409, "PayPal amount does not match this purchase.", "payment_mismatch");
  return Number(amount.value.replace(".", ""));
}
export function validatePayPalSession(billing, order, attempt, value) {
  const unit = value.purchase_units?.[0];
  const captures = unit?.payments?.captures || [];
  if (
    attempt.provider !== "paypal" || !resourceId(value.id) || value.intent !== "CAPTURE" ||
    (attempt.provider_session_id && value.id !== attempt.provider_session_id) ||
    value.purchase_units?.length !== 1 || unit.reference_id !== order.id ||
    unit.custom_id !== order.id || unit.invoice_id !== attempt.id ||
    unit.payee?.merchant_id !== billing.paypal.merchantId ||
    paypalMinor(unit.amount) !== order.amount_minor || captures.length > 1 ||
    (captures[0] && (!resourceId(captures[0].id) || paypalMinor(captures[0].amount) !== order.amount_minor ||
      (attempt.payment_intent_id && attempt.payment_intent_id !== "paypal:" + captures[0].id)))
  ) fail(409, "PayPal payment details do not match this purchase.", "payment_mismatch");
  return captures[0];
}
export function applyPayPalSession(billing, order, attempt, value) {
  const capture = validatePayPalSession(billing, order, attempt, value);
  const { repo, records } = billing;
  repo.run(
    `UPDATE ${billing.tables.attempts} SET provider_session_id=coalesce(provider_session_id,?),payment_intent_id=coalesce(payment_intent_id,?),updated_at=? WHERE id=? AND provider='paypal'`,
    value.id, capture ? "paypal:" + capture.id : null, repo.now(), attempt.id,
  );
  if (capture?.status === "REFUNDED") {
    records.status(order.id, order.status === "disputed" ? "disputed" : "refunded");
    records.revoke(order);
  } else if (value.status === "COMPLETED" && ["COMPLETED", "PARTIALLY_REFUNDED"].includes(capture?.status)) {
    repo.run(`UPDATE ${billing.tables.attempts} SET state='paid' WHERE id=?`, attempt.id);
    const total = records.refundTotal(order.id);
    if (["refunded", "disputed"].includes(order.status) || total >= order.amount_minor) {
      if (order.status !== "disputed") records.status(order.id, "refunded");
      records.revoke(order);
    } else {
      records.status(order.id, total || capture.status === "PARTIALLY_REFUNDED" ? "partially_refunded" : "paid");
      records.grant(order);
    }
  } else if (["DECLINED", "DENIED", "FAILED"].includes(capture?.status) && !terminal.includes(order.status)) {
    repo.run(`UPDATE ${billing.tables.attempts} SET state='failed' WHERE id=? AND state<>'paid'`, attempt.id);
    records.status(order.id, "failed");
  } else if (value.status === "VOIDED" && !terminal.includes(order.status)) {
    repo.run(`UPDATE ${billing.tables.attempts} SET state='expired' WHERE id=? AND state<>'paid'`, attempt.id);
    records.status(order.id, "expired");
  }
}
export async function capturePayPal(billing, app, session, actor, id) {
  const order = billing.owned(actor, id);
  const attempt = billing.records.attempt(id);
  if (!billing.paypal.configured || attempt?.provider !== "paypal" || !attempt.provider_session_id)
    fail(409, "Open this purchase with PayPal before completing it.");
  // Reconcile a previously captured request before retrying the same durable key.
  let value = await billing.paypal.session(attempt.provider_session_id);
  billing.repo.transaction(() => {
    billing.validateTarget(app, session, actor, billing.owned(actor, id));
    validatePayPalSession(billing, order, attempt, value);
  });
  if (terminal.includes(order.status)) return { order: await billing.status(actor, id) };
  if (value.status === "APPROVED") {
    if (billing.repo.clock() - new Date(attempt.created_at) > 5 * 3600000)
      fail(409, "This PayPal checkout needs a dashboard review before another capture request.", "checkout_review_required");
    // A pause stops new sessions, but an already approved purchase can settle.
    await billing.paypal.capture(attempt.provider_session_id, attempt);
    value = await billing.paypal.session(attempt.provider_session_id);
  }
  billing.repo.transaction(() => applyPayPalSession(billing, billing.records.order(id), attempt, value));
  return { order: billing.view(billing.records.order(id)) };
}
export async function paypalWebhook(billing, raw, headers, {ignoreUnknown = false} = {}) {
  const event = await billing.paypal.verify(raw, headers);
  const { repo, records } = billing;
  const seen = () => repo.one("SELECT 1 FROM billing_provider_events WHERE provider='paypal' AND provider_event_id=?", event.id);
  if (seen()) return { received: true, repeated: true };
  let attempt, order, value, refund, disputed = false;
  if (paypalEvents.includes(event.event_type)) {
    const resource = event.resource;
    const isRefund = ["PAYMENT.CAPTURE.REFUNDED", "PAYMENT.REFUND.PENDING", "PAYMENT.REFUND.FAILED"].includes(event.event_type);
    let providerOrderId = resource.supplementary_data?.related_ids?.order_id;
    let captureId = resource.id;
    if (isRefund) {
      if (!resourceId(resource.id)) fail(400, "Invalid PayPal refund reference.");
      refund = await billing.paypal.refund(resource.id);
      if (refund.id !== resource.id) fail(409, "PayPal refund does not match this purchase.");
      captureId = refundCaptureId(refund, billing.paypal.liveMode);
    }
    if (event.event_type === "CUSTOMER.DISPUTE.CREATED") {
      if (typeof resource.dispute_id !== "string" || !/^[A-Za-z0-9-]{5,80}$/.test(resource.dispute_id))
        fail(400, "Invalid PayPal dispute reference.");
      const dispute = await billing.paypal.dispute(resource.dispute_id);
      if (dispute.dispute_id !== resource.dispute_id || dispute.disputed_transactions?.length !== 1)
        fail(409, "PayPal dispute does not match this purchase.");
      captureId = dispute.disputed_transactions[0].seller_transaction_id;
      disputed = true;
      refund = { dispute };
    }
    if (resourceId(providerOrderId))
      attempt = repo.one(`SELECT * FROM ${billing.tables.attempts} WHERE provider='paypal' AND provider_session_id=?`, providerOrderId);
    if (!attempt && resourceId(captureId))
      attempt = repo.one(`SELECT * FROM ${billing.tables.attempts} WHERE provider='paypal' AND payment_intent_id=?`, "paypal:" + captureId);
    // Refund/dispute events can arrive before the capture response is persisted.
    // Follow only a server-constructed API path for the selected environment, never the event URL.
    if (!attempt && (isRefund || disputed) && resourceId(captureId)) {
      const capture = await billing.paypal.api("v2/payments/captures/" + captureId);
      if (capture.id !== captureId) fail(409, "PayPal adjustment does not match its capture.");
      providerOrderId = capture.supplementary_data?.related_ids?.order_id;
      if (resourceId(providerOrderId))
        attempt = repo.one(`SELECT * FROM ${billing.tables.attempts} WHERE provider='paypal' AND provider_session_id=?`, providerOrderId);
      if (!attempt && typeof capture.invoice_id === "string")
        attempt = repo.one(`SELECT * FROM ${billing.tables.attempts} WHERE provider='paypal' AND id=?`, capture.invoice_id);
    }
    // An early capture event can race persistence; resolve only opaque app IDs.
    if (!attempt && typeof resource.invoice_id === "string")
      attempt = repo.one(`SELECT * FROM ${billing.tables.attempts} WHERE provider='paypal' AND id=?`, resource.invoice_id);
    if (attempt) {
      providerOrderId = attempt.provider_session_id || providerOrderId;
      if (!resourceId(providerOrderId)) fail(503, "PayPal checkout is still being reconciled. Retry this event.");
      order = records.order(attempt.order_id);
      value = await billing.paypal.session(providerOrderId);
      const capture = validatePayPalSession(billing, order, attempt, value);
      if (isRefund) {
        if (!capture || capture.id !== captureId)
          fail(409, "PayPal refund does not match this purchase.");
        refund.amountMinor = paypalMinor(refund.amount);
        if (refund.amountMinor <= 0 || refund.amountMinor > order.amount_minor ||
            !["COMPLETED", "PENDING", "FAILED", "CANCELLED"].includes(refund.status))
          fail(409, "PayPal refund does not match this purchase.");
      } else if (disputed) {
        if (!capture || capture.id !== captureId || paypalMinor(refund.dispute.dispute_amount) > order.amount_minor)
          fail(409, "PayPal dispute does not match this purchase.");
        refund = null;
      } else {
        if (!capture || capture.id !== resource.id) fail(409, "PayPal capture does not match this purchase.");
        if (event.event_type === "PAYMENT.CAPTURE.REVERSED") disputed = true;
      }
    }
  }
  if (ignoreUnknown && !order) return undefined;
  return repo.transaction(() => {
    if (seen()) return { received: true, repeated: true };
    if (order) {
      order = records.order(order.id);
      applyPayPalSession(billing, order, attempt, value);
      if (refund) {
        const status = { COMPLETED: "succeeded", PENDING: "pending", FAILED: "failed", CANCELLED: "canceled" }[refund.status];
        const refundId = "paypal:" + refund.id;
        const existing = repo.one(`SELECT * FROM ${billing.tables.refunds} WHERE provider_refund_id=?`, refundId);
        if (existing && (existing.attempt_id !== attempt.id || existing.amount_minor !== refund.amountMinor))
          fail(409, "PayPal refund reference was already used.");
        repo.run(`INSERT INTO ${billing.tables.refunds}(provider_refund_id,attempt_id,amount_minor,currency,status,updated_at) VALUES(?,?,?,?,?,?) ON CONFLICT(provider_refund_id)
          DO UPDATE SET status=excluded.status,updated_at=excluded.updated_at`, refundId, attempt.id,
          refund.amountMinor, "usd", status, repo.now());
        if (order.quantity) records.reconcileItems(order.id);
        const total = records.refundTotal(order.id);
        if (total > order.amount_minor) fail(409, "Refund total exceeds the purchase.");
        if (total >= order.amount_minor) { records.status(order.id, "refunded"); records.revoke(order); }
        else if (total > 0 && !["disputed", "refunded"].includes(records.order(order.id).status)) records.status(order.id, "partially_refunded");
      }
      if (disputed) { records.status(order.id, "disputed"); records.revoke(order); }
    }
    repo.run("INSERT INTO billing_provider_events VALUES('paypal',?,?,?,?)", event.id, event.event_type, hash(raw), repo.now());
    return { received: true };
  });
}
