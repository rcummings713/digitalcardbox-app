import { randomUUID } from "node:crypto";
import { quietUntil } from "./delivery.mjs";

export class CartBillingRecords {
  constructor(repo, direct, cart) {
    this.cart = cart;
    Object.assign(this, { repo, direct });
  }
  order(id) {
    const o = this.repo.one(
      "SELECT o.*,o.subtotal_minor AS base_amount_minor,r.audience AS promotion_audience,r.authorized_host_id AS promotion_host_id FROM billing_cart_orders o LEFT JOIN billing_promotion_redemptions r ON r.cart_order_id=o.id WHERE o.id=?",
      id,
    );
    if (o) {
      o.directContact = JSON.parse(this.repo.decrypt(o.buyer_ciphertext));
      o.returnPath = "/cart/checkout?order=";
    }
    return o;
  }
  attempt(id) {
    return this.repo.one(
      "SELECT * FROM billing_cart_attempts WHERE order_id=? ORDER BY created_at DESC,rowid DESC LIMIT 1",
      id,
    );
  }
  bySession(id) {
    return this.repo.one(
      "SELECT * FROM billing_cart_attempts WHERE provider_session_id=?",
      id,
    );
  }
  newAttempt(id, provider) {
    const now = this.repo.now();
    this.repo.run(
      "INSERT INTO billing_cart_attempts(id,order_id,state,created_at,updated_at,provider) VALUES(?,?,'creating',?,?,?)",
      randomUUID(),
      id,
      now,
      now,
      provider,
    );
    return this.attempt(id);
  }
  items(id) {
    return this.repo.all(
      "SELECT i.*,c.session_id,c.delivery_channel,c.recipient_email_hash,c.recipient_phone_hash,c.sender_email_hash FROM billing_cart_order_items i JOIN direct_cards c ON i.card_id=c.id WHERE i.order_id=? ORDER BY i.id",
      id,
    );
  }
  status(id, status) {
    this.repo.run(
      "UPDATE billing_cart_orders SET status=?,updated_at=? WHERE id=?",
      status,
      this.repo.now(),
      id,
    );
    if (status === "expired") this.reopen(this.order(id));
  }
  reopen(o) {
    if (o.paid_at) return;
    this.cart.invitations.settleInvitations(o.id, this.direct, true);
    this.repo.run(
      "UPDATE direct_cards SET status='revoked' WHERE status='draft' AND id IN(SELECT card_id FROM billing_cart_order_items WHERE order_id=?)",
      o.id,
    );
    this.repo.run(
      "UPDATE billing_cart_order_items SET state='not_sent' WHERE order_id=? AND state='waiting'",
      o.id,
    );
    this.repo.run(
      "DELETE FROM billing_promotion_redemptions WHERE cart_order_id=?",
      o.id,
    );
    this.repo.run(
      "UPDATE direct_carts SET status='open',revision=revision+1,updated_at=? WHERE id=? AND status='checkout' AND revision=?",
      this.repo.now(),
      o.cart_id,
      o.cart_revision,
    );
  }
  refundTotal(id) {
    return this.repo.one(
      "SELECT coalesce(sum(r.amount_minor),0) n FROM billing_cart_refunds r JOIN billing_cart_attempts a ON a.id=r.attempt_id WHERE a.order_id=? AND r.status='succeeded'",
      id,
    ).n;
  }
  stop(item, state) {
    this.repo.run(
      "UPDATE direct_cards SET status='revoked' WHERE id=?",
      item.card_id,
    );
    this.repo.run(
      "UPDATE billing_cart_order_items SET state=?,refund_due=? WHERE id=?",
      state,
      state === "not_sent" && item.paid_minor > 0 ? 1 : 0,
      item.id,
    );
    for (const table of ["direct_sms_outbox", "direct_email_outbox"])
      this.repo.run(
        "UPDATE " +
          table +
          " SET state='suppressed',updated_at=? WHERE card_id=? AND kind='recipient' AND state='pending'",
        this.repo.now(),
        item.card_id,
      );
  }
  reconcileItems(id) {
    this.repo.run(
      "UPDATE billing_cart_orders SET unused_refund_key=NULL,unused_refund_id=NULL WHERE id=? AND unused_refund_id IN (SELECT provider_refund_id FROM billing_cart_refunds WHERE status IN ('failed','canceled'))",
      id,
    );
    for (const item of this.repo.all(
      "SELECT i.* FROM billing_cart_order_items i JOIN billing_cart_refund_items m ON i.id=m.item_id JOIN billing_cart_refunds r ON m.provider_refund_id=r.provider_refund_id WHERE i.order_id=? AND i.state<>'refunded' AND r.status='succeeded'",
      id,
    ))
      this.stop(item, "refunded");
    this.repo.run(
      "DELETE FROM billing_cart_refund_items WHERE provider_refund_id IN(SELECT r.provider_refund_id FROM billing_cart_refunds r JOIN billing_cart_attempts a ON r.attempt_id=a.id WHERE a.order_id=? AND r.status IN ('canceled','failed'))",
      id,
    );
  }
  revoke(o) {
    if (!o.send_authorized_at)
      this.repo.run(
        "UPDATE direct_carts SET status='ordered' WHERE id=? AND status='open' AND session_id=?",
        o.cart_id,
        o.session_id,
      );
    this.repo.run("UPDATE billing_cart_orders SET entitled=0 WHERE id=?", o.id);
    this.repo.run(
      "UPDATE direct_carts SET status='ordered' WHERE id=? AND status='checkout' AND revision=?",
      o.cart_id,
      o.cart_revision,
    );
    for (const item of this.items(o.id)) this.stop(item, "refunded");
  }
  grant(o) {
    if (o.status === "expired" || o.status === "refunded") return;
    const now = this.repo.now();
    this.repo.run(
      "UPDATE billing_cart_orders SET entitled=1,paid_at=coalesce(paid_at,?) WHERE id=?",
      now,
      o.id,
    );
    if (o.paid_at) return;
    if (!o.send_authorized_at) {
      if (
        !this.repo.run(
          "UPDATE direct_carts SET status='open',revision=revision+1,updated_at=? WHERE id=? AND status='checkout' AND revision=?",
          now,
          o.cart_id,
          o.cart_revision,
        ).changes
      )
        throw new Error("Purchased cart revision mismatch");
      if (this.repo.one("SELECT 1 FROM direct_carts WHERE id=? AND campaign_ciphertext IS NOT NULL", o.cart_id)) {
        this.repo.run("INSERT INTO direct_email_outbox(id,session_id,purchase_order_id,kind,state,created_at,updated_at) VALUES(?,?,?,'company_purchase','pending',?,?) ON CONFLICT DO NOTHING",
          o.id, o.session_id, o.id, now, now);
      }
      return;
    }
    this.repo.run(
      "UPDATE direct_carts SET status='ordered',updated_at=? WHERE id=? AND status='checkout' AND revision=?",
      now,
      o.cart_id,
      o.cart_revision,
    );
    this.release(o);
  }
  release(o) {
    const now = this.repo.now();
    const items = this.items(o.id);
    if (!o.send_authorized_at || items.length !== o.quantity)
      throw new Error("Incomplete delivery authorization");
    const campaign=this.cart.decode(this.repo.one("SELECT campaign_ciphertext FROM direct_carts WHERE id=?",o.cart_id)?.campaign_ciphertext);
    for (const item of items) {
      if (item.state !== "waiting") continue;
      const sms = item.delivery_channel === "sms";
      const key = sms ? item.recipient_phone_hash : item.recipient_email_hash;
      const count = this.repo.one(
        "SELECT used FROM usage_counters WHERE scope=? AND period=?",
        "direct:send:recipient:" + key,
        now.slice(0, 10),
      );
      if (
        (count?.used ?? 0) >= 3 ||
        (sms ? this.direct.suppressed(key) : this.direct.emailSuppressed(key))
      ) {
        this.stop(item, "not_sent");
        continue;
      }
      this.direct.quota("send:recipient:" + key, 3);
      this.repo.run(
        "UPDATE billing_cart_order_items SET state='sent' WHERE id=? AND state='waiting'",
        item.id,
      );
      this.repo.run(
        "UPDATE direct_cards SET status='sent',sent_at=? WHERE id=? AND status='draft'",
        now,
        item.card_id,
      );
      this.direct.queue(o.session_id, item.card_id, null, "recipient");
      if(!sms && campaign?.scheduledAt)
        this.repo.run("UPDATE direct_email_outbox SET not_before=? WHERE card_id=? AND kind='recipient' AND state='pending'",campaign.scheduledAt,item.card_id);
      if (sms && o.quantity > 1)
        this.repo.run(
          "UPDATE direct_sms_outbox SET not_before=? WHERE card_id=? AND kind='recipient'",
          quietUntil(this.repo.clock(), o.timezone),
          item.card_id,
        );
    }
    this.cart.invitations.settleInvitations(o.id, this.direct);
    this.direct.queueEmail(o.session_id, items[0].card_id, null, "receipt");
  }
}
