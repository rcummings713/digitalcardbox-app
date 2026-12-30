import { randomUUID } from "node:crypto";
import { promotionCode, reservePromotion, checkPromotionAccess } from "./promotions.mjs";
import { BillingService } from "./billing-service.mjs";
import { applyPayPalSession, paypalMinor } from "./paypal-billing.mjs";
import { fail } from "./domain/events.mjs";
class DirectBillingRecords {
  constructor(repo, direct) {
    Object.assign(this, { repo, direct });
  }
  order(id) {
    const o = this.repo.one(
      "SELECT o.*,o.card_id AS target_id,r.code AS promotion_code,r.amount_minor AS discounted_amount,r.audience AS promotion_audience,r.authorized_host_id AS promotion_host_id FROM billing_direct_orders o LEFT JOIN billing_promotion_redemptions r ON r.direct_order_id=o.id WHERE o.id=?",
      id,
    );
    if (o) {
      o.directContact = JSON.parse(this.repo.decrypt(o.buyer_ciphertext));
      o.base_amount_minor = o.amount_minor;
      o.amount_minor = o.discounted_amount ?? o.amount_minor;
    }
    return o;
  }
  attempt(id) {
    return this.repo.one(
      "SELECT * FROM billing_direct_attempts WHERE order_id=? ORDER BY created_at DESC,rowid DESC LIMIT 1",
      id,
    );
  }
  bySession(id) {
    return this.repo.one(
      "SELECT * FROM billing_direct_attempts WHERE provider_session_id=?",
      id,
    );
  }
  newAttempt(id, provider = "stripe", customer = null) {
    const now = this.repo.now();
    this.repo.run(
      "INSERT INTO billing_direct_attempts(id,order_id,state,created_at,updated_at,provider,host_customer_id) VALUES(?,?,'creating',?,?,?,?)",
      randomUUID(),
      id,
      now,
      now,
      provider,
      customer,
    );
    return this.attempt(id);
  }
  status(id, status) {
    this.repo.run(
      "UPDATE billing_direct_orders SET status=?,updated_at=? WHERE id=?",
      status,
      this.repo.now(),
      id,
    );
  }
  entitlement(product, id) {
    return this.repo.one(
      "SELECT item_id FROM billing_direct_orders WHERE card_id=? AND entitled=1 UNION ALL SELECT i.id AS item_id FROM billing_cart_order_items i JOIN billing_cart_orders o ON o.id=i.order_id WHERE i.card_id=? AND i.state='sent' AND o.entitled=1",
      id,id,
    );
  }
  grant(order) {
    this.repo.run(
      "UPDATE billing_direct_orders SET entitled=1 WHERE id=?",
      order.id,
    );
    const c = this.repo.one(
      "SELECT session_id FROM direct_cards WHERE id=?",
      order.card_id,
    );
    this.direct.queue(c.session_id, order.card_id, null, "purchase");
  }
  revoke(order) {
    this.repo.run(
      "UPDATE billing_direct_orders SET entitled=0 WHERE id=?",
      order.id,
    );
    const c = this.repo.one(
      "SELECT session_id FROM direct_cards WHERE id=?",
      order.card_id,
    );
    this.direct.queue(c.session_id, order.card_id, null, "refund");
  }
  refundTotal(id) {
    return this.repo.one(
      "SELECT coalesce(sum(r.amount_minor),0) AS n FROM billing_direct_refunds r JOIN billing_direct_attempts a ON a.id=r.attempt_id WHERE a.order_id=? AND r.status='succeeded'",
      id,
    ).n;
  }
}
export class DirectBillingService extends BillingService {
  constructor(repo, options, direct) {
    super(repo, options);
    this.direct = direct;
    this.records = new DirectBillingRecords(repo, direct);
    this.tables = {
      attempts: "billing_direct_attempts",
      refunds: "billing_direct_refunds",
    };
  }
  owned(actor, id) {
    const o = this.records.order(id);
    if (
      !o ||
      o.session_id !== actor.directSessionId ||
      (actor.directCardId && o.card_id !== actor.directCardId)
    )
      fail(404, "Purchase not found.");
    return o;
  }
  validateTarget(app, session, actor, order) {
    this.direct.requireAvailable();
    this.owned(actor, order.id);
    const buyer = this.repo.one("SELECT * FROM direct_sessions WHERE id=?", actor.sessionId || actor.directSessionId);
    if (!buyer || new Date(buyer.expires_at) <= this.repo.clock()) fail(401, "Open your private card receipt again.");
    const c = this.direct.own(buyer, order.card_id);
    if (!c || c.status !== "draft")
      fail(409, "This card is no longer waiting to be sent.");
  }
  quoteDirect(s, card, input = {}, hostSession = null) {
    const code = promotionCode(input.promotionCode);
    this.direct.requireAvailable();
    this.direct.verifySender(s, card);
    if (!this.direct.design(card).premiumEdition)
      fail(422, "Choose a premium card first.");
    this.assertAvailable("premium-card");
    return this.repo.transaction(() => {
      let o = this.repo.one(
        "SELECT id FROM billing_direct_orders WHERE card_id=?",
        card.id,
      );
      if (!o) {
        this.direct.quota("checkout:sender:" + this.direct.senderHash(s, card.delivery_channel), 15);
        const id = randomUUID(),
          now = this.repo.now();
        this.repo.run(
          "INSERT INTO billing_direct_orders(id,session_id,card_id,item_id,amount_minor,currency,price_id,status,buyer_ciphertext,created_at,updated_at) VALUES(?,?,?,?,?,'usd',?,'created',?,?,?)",
          id,
          card.session_id,
          card.id,
          randomUUID(),
          this.cardPriceMinor,
          this.priceIds["premium-card"] || "",
          card.sender_ciphertext,
          now,
          now,
        );
        o = { id };
      }
      const order = this.records.order(o.id);
      if (code && order.promotion_code !== code && order.promotion_code) fail(409, "A quote already exists for this purchase.");
      if (code && !order.promotion_code) {
        if (this.records.attempt(order.id)) fail(409, "A checkout already exists for this purchase.");
        reservePromotion(this.repo, order, code, hostSession, true);
      }
      const updated = this.records.order(o.id);
      checkPromotionAccess(this.repo, updated, hostSession);
      this.assertComplimentaryAvailable(updated);
      return this.view(updated);
    });
  }
  orderForCard(id) {
    const o = this.repo.one(
      "SELECT id FROM billing_direct_orders WHERE card_id=?",
      id,
    );
    return o ? this.view(this.records.order(o.id)) : null;
  }
  applySession(order, attempt, value) {
    super.applySession(order, attempt, value);
    if (
      typeof value.customer === "string" &&
      /^cus_[A-Za-z0-9_]{3,240}$/.test(value.customer)
    )
      this.repo.run(
        "UPDATE billing_direct_orders SET customer_id=coalesce(customer_id,?) WHERE id=?",
        value.customer,
        order.id,
      );
  }
  validateSession(order, attempt, value) {
    super.validateSession(order, attempt, value);
    if (order.customer_id && value.customer !== order.customer_id)
      fail(409, "Stripe customer does not match this purchase.");
  }
  async refund(app, hostSession, id) {
    app.requireOperator(hostSession);
    app.requireRecentAuthentication(hostSession);
    let o = this.records.order(id);
    if (!o) fail(404, "Purchase not found.");
    const a = this.records.attempt(id);
    if (!a?.payment_intent_id)
      fail(409, "There is no settled payment to refund.");
    if (a.provider === "paypal") return this.refundPayPal(app, hostSession, o, a);
    const v = await this.provider.session(a.provider_session_id);
    this.repo.transaction(() => this.applySession(o, a, v));
    o = this.records.order(id);
    if (o.status === "refunded") return this.view(o);
    if (!["paid", "partially_refunded"].includes(o.status))
      fail(409, "Review this purchase in Stripe before refunding.");
    const remaining = o.amount_minor - this.records.refundTotal(id);
    this.repo.audit(
      hostSession.host.id,
      "Standalone premium-card refund requested: " + id,
    );
    const r = await this.provider.api(
      "refunds",
      {
        payment_intent: a.payment_intent_id,
        amount: String(remaining),
        "metadata[dcb_order_id]": id,
      },
      "dcb-direct-full-refund-" + id,
    );
    if (
      !/^re_[A-Za-z0-9_]{3,240}$/.test(r.id || "") ||
      r.payment_intent !== a.payment_intent_id ||
      r.currency !== "usd" ||
      r.amount !== remaining ||
      // Stripe Refund objects omit livemode; the authenticated request and
      // validated originating Checkout Session bind this refund to its mode.
      (r.livemode !== undefined && r.livemode !== this.provider.liveMode) ||
      ![
        "pending",
        "requires_action",
        "succeeded",
        "failed",
        "canceled",
      ].includes(r.status)
    )
      fail(502, "Stripe did not confirm the expected refund.");
    this.repo.transaction(() => {
      this.repo.run(
        "INSERT INTO billing_direct_refunds VALUES(?,?,?,?,?,?) ON CONFLICT(provider_refund_id) DO UPDATE SET status=excluded.status,updated_at=excluded.updated_at",
        r.id,
        a.id,
        r.amount,
        r.currency,
        r.status,
        this.repo.now(),
      );
      this.applySession(this.records.order(id), a, v);
    });
    await this.direct.wake();
    await this.direct.flushDelivery();
    return this.view(this.records.order(id));
  }
  async refundPayPal(app, hostSession, order, attempt) {
    const value = await this.paypal.session(attempt.provider_session_id);
    this.repo.transaction(() => applyPayPalSession(this, this.records.order(order.id), attempt, value));
    order = this.records.order(order.id);
    if (order.status === "refunded") return this.view(order);
    if (!["paid", "partially_refunded"].includes(order.status))
      fail(409, "Review this purchase in PayPal before refunding.");
    const remaining = order.amount_minor - this.records.refundTotal(order.id);
    const captureId = attempt.payment_intent_id?.replace(/^paypal:/, "");
    this.repo.audit(hostSession.host.id, "Standalone premium-card refund requested: " + order.id);
    const refund = await this.paypal.issueRefund(captureId, remaining, order.id);
    if (!/^[A-Za-z0-9]{5,64}$/.test(refund.id || "") || paypalMinor(refund.amount) !== remaining ||
        !["COMPLETED", "PENDING", "FAILED", "CANCELLED"].includes(refund.status))
      fail(502, "PayPal did not confirm the expected refund.");
    this.repo.transaction(() => {
      const key = "paypal:" + refund.id;
      const existing = this.repo.one("SELECT * FROM billing_direct_refunds WHERE provider_refund_id=?", key);
      if (existing && (existing.attempt_id !== attempt.id || existing.amount_minor !== remaining))
        fail(409, "The refund reference does not match this purchase.");
      this.repo.run("INSERT INTO billing_direct_refunds VALUES(?,?,?,?,?,?) ON CONFLICT(provider_refund_id) DO UPDATE SET status=excluded.status,updated_at=excluded.updated_at",
        key, attempt.id, remaining, "usd", {COMPLETED:"succeeded",PENDING:"pending",FAILED:"failed",CANCELLED:"canceled"}[refund.status], this.repo.now());
      applyPayPalSession(this, this.records.order(order.id), attempt, value);
    });
    await this.direct.wake();
    await this.direct.flushDelivery();
    return this.view(this.records.order(order.id));
  }
  search(app, session, value) {
    app.requireOperator(session);
    app.requireRecentAuthentication(session);
    if (typeof value !== "string" || value.length > 254)
      fail(
        422,
        "Enter an order reference, sender email or verified sender phone.",
      );
    const input = value.trim();
    let column, parameter;
    if (/^[a-f0-9-]{36}$/.test(input)) {
      column = "o.id";
      parameter = input;
    } else if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input)) {
      column = "c.sender_email_hash";
      parameter = this.direct.digest("email", input.toLowerCase());
    } else {
      const digits = input.replace(/[^\d]/g, "");
      if (!/^(?:1)?[2-9]\d{2}[2-9]\d{6}$/.test(digits))
        fail(
          422,
          "Enter a full order reference, sender email or verified sender phone.",
        );
      column = "c.sender_phone_hash";
      parameter = this.direct.digest(
        "phone",
        "+" + (digits.length === 10 ? "1" : "") + digits,
      );
    }
    return {
      orders: this.repo.all(
        `SELECT o.id,o.card_id AS cardId,o.status,coalesce(r.amount_minor,o.amount_minor) AS amountMinor,o.created_at AS createdAt,c.refund_requested_at AS refundRequestedAt FROM billing_direct_orders o JOIN direct_cards c ON c.id=o.card_id LEFT JOIN billing_promotion_redemptions r ON r.direct_order_id=o.id WHERE ${column}=? ORDER BY o.created_at DESC,o.id DESC LIMIT 100`,
        parameter,
      ),
    };
  }
  operator(app, session, id) {
    app.requireOperator(session);
    if (!id)
      return {
        orders: this.repo.all(
          "SELECT o.id,o.card_id AS cardId,o.status,coalesce(r.amount_minor,o.amount_minor) AS amountMinor,o.created_at AS createdAt,c.refund_requested_at AS refundRequestedAt FROM billing_direct_orders o JOIN direct_cards c ON c.id=o.card_id LEFT JOIN billing_promotion_redemptions r ON r.direct_order_id=o.id ORDER BY o.created_at DESC,o.id DESC LIMIT 100",
        ),
      };
    app.requireRecentAuthentication(session);
    const o = this.records.order(id);
    if (!o) fail(404, "Purchase not found.");
    const c = this.repo.one("SELECT * FROM direct_cards WHERE id=?", o.card_id),
      a = this.records.attempt(id);
    return {
      order: this.view(o),
      sender: JSON.parse(this.repo.decrypt(o.buyer_ciphertext)),
      recipient: JSON.parse(this.repo.decrypt(c.recipient_ciphertext)),
      customerId: o.customer_id,
      paymentIntentId: a?.payment_intent_id,
      refundRequestedAt: c.refund_requested_at,
      refundReason: c.refund_reason_ciphertext
        ? this.repo.decrypt(c.refund_reason_ciphertext)
        : null,
    };
  }
}
