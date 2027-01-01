import {offer,campaignGate} from "./corporate.mjs";
import { liveDiscount } from "./bulk-discounts.mjs";
import { randomUUID } from "node:crypto";
import { hash, secret } from "./domain/identity.mjs";
import { fail, keys, Problem } from "./domain/events.mjs";
import { BillingService } from "./billing-service.mjs";
import { CartBillingRecords } from "./cart-billing-records.mjs";
import { promotionPrice, reservePromotion } from "./promotions.mjs";
import { cartPrice } from "../src/modules/billing/cart-pricing.ts";
import { consentRecord, permissions } from "../src/modules/contacts/consent.ts";
import { bulkReady, emailCapacity } from "./send-limits.mjs";
import { quietUntil, tomorrow, segments, smsText } from "./delivery.mjs";
import { requireEdition } from "./designer-studio.mjs";
import { paypalMinor } from "./paypal-billing.mjs";

export class CartBillingService extends BillingService {
  constructor(repo, direct, cart) {
    super(repo, {});
    const {
      provider,
      paypal,
      enabled,
      priceIds,
      cardPriceMinor,
      baseCardPriceMinor,
      baseCardPriceId,
      cardPromotion,
    } = direct.billing;
    Object.assign(this, {
      provider,
      paypal,
      enabled,
      priceIds,
      cardPriceMinor,
      baseCardPriceMinor,
      baseCardPriceId,
      cardPromotion,
      direct,
      cart,
    });
    this.records = new CartBillingRecords(repo, direct, cart);
    this.tables = {
      attempts: "billing_cart_attempts",
      refunds: "billing_cart_refunds",
    };
  }
  owned(actor, id) {
    const o = this.records.order(id);
    if (
      !o ||
      actor.restricted_card_id ||
      (actor.restricted_order_id
        ? actor.restricted_order_id !== id
        : o.session_id !== actor.id)
    )
      fail(404, "Order not found.");
    return o;
  }
  validateTarget(app, session, actor, order) {
    if (order.paid_at) return;
    const row = this.cart.current(actor);
    if (
      order.status === "expired" ||
      row?.id !== order.cart_id ||
      row?.status !== "checkout" ||
      row.revision !== order.cart_revision
    )
      fail(409, "This checkout is closed.");
  }
  view(o) {
    const attempt = this.records.attempt(o.id);
    return {
      invitationBatches: this.repo.all(
        "SELECT people,status FROM cart_invitation_holds WHERE order_id=?",
        o.id,
      ),
      refundPending: !!o.unused_refund_key && o.status === "paid",
      purchaseOnly: !o.send_authorized_at,
      awaitingDesign:
        !!o.entitled && !o.send_authorized_at && o.status === "paid",
      id: o.id,
      quantity: o.quantity,
      unitMinor: o.unit_amount_minor,
      subtotalMinor: o.subtotal_minor,
      discountMinor: o.discount_minor,
      discountLabel: o.discount_label,
      amountMinor: o.amount_minor,
      status: o.status,
      provider: attempt?.provider,
      entitled: !!o.entitled,
      refundedMinor: this.records.refundTotal(o.id),
      createdAt: o.created_at,
    };
  }
  price(view, code, session) {
    const { quantity, unitMinor } = view;
    const promotion = promotionPrice(
      this.repo,
      { product: "premium-card", quantity, unit_amount_minor: unitMinor },
      code,
      session,
    );
    const price = cartPrice(
      quantity,
      unitMinor,
      promotion,
      view.campaign ? offer(this.repo) : liveDiscount(this.repo, unitMinor, true),
    );
    if (view.lines.some((l) => l.recipients.some((p) => p.channel === "sms")))
      price.nextStep = null;
    return price;
  }
  purchaseQuote(view, input, session) {
    const quantity = input.purchaseQuantity;
    const max = view.campaign ? 5000 : 100;
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > max)
      fail(422, "Choose between 1 and " + max + " cards.");
    if (
      view.prepaid ||
      view.quantity ||
      !view.lines.length ||
      view.lines.length > quantity ||
      view.lines.some((line) => line.kind !== "card")
    )
      fail(409, "Check your existing cart before buying cards.");
    if (!this.direct.configuration().emailReady)
      fail(409, "Email delivery is currently unavailable.");
    if(view.campaign){
      if(quantity!==view.campaign.quantity)fail(409,"Check your company order quantity.");
      campaignGate(this.repo,this.direct,quantity);
    }
    for (const line of view.lines) requireEdition(this.repo, line.design);
    return {
      ...this.price({ ...view, quantity }, input.promotionCode, session),
      timezone: "America/New_York",
      mustFix: [],
      warnings: [],
      sms: 0,
    };
  }
  quoteCart(view, input, session) {
    if (input.purchaseQuantity !== undefined)
      return this.purchaseQuote(view, input, session);
    const { quantity, lines, sender } = view,
      mustFix = [],
      warnings = [],
      seen = new Map(),
      cfg = this.direct.configuration();
    const price = this.price(view, input.promotionCode, session);
    const max = view.campaign && view.prepaid ? view.prepaid.quantity : 100;
    if (!quantity || quantity > max)
      mustFix.push({ code: "quantity", message: "Choose 1 to " + max + " people." });
    if (
      view.prepaid &&
      (quantity !== view.prepaid.quantity ||
        lines.some((l) => l.kind !== "card"))
    )
      mustFix.push({
        code: "allocation",
        message:
          "Assign exactly " +
          view.prepaid.quantity +
          " purchased cards before sending.",
      });
    const zone = input.timezone || "America/New_York";
    if (typeof zone !== "string" || zone.length > 64)
      fail(422, "Choose a time zone.");
    let quiet;
    try {
      quiet = quantity > 1 ? quietUntil(this.repo.clock(), zone) : null;
    } catch {
      fail(422, "Choose a time zone.");
    }
    let sms = 0;
    const today = this.repo.now().slice(0, 10);
    for (const line of lines) {
      if (line.kind !== "card") continue;
      const issue = (code, message, p, warning = false) =>
        (warning ? warnings : mustFix).push({
          code,
          message,
          lineId: line.id,
          recipientId: p?.id,
        });
      if (!line.recipients.length) issue("empty", "Add at least one person.");
      if (line.gift && (!line.giftReviewed || line.recipients.length !== 1))
        issue("gift", "Review the cash gift and recipient.");
      if (
        line.design.artId &&
        !this.repo.one(
          "SELECT 1 FROM direct_cart_artwork a JOIN studio_jobs j ON j.id=a.job_id WHERE a.line_id=? AND j.id=? AND j.state='approved'",
          line.id,
          line.design.artId,
        )
      )
        issue("photo", "Choose an approved photo.");
      requireEdition(this.repo, line.design);
      if (
        line.recipients.length > 1 &&
        /^(?:dear|hi|hello)\s+[A-Z][a-z]+[,!]/i.test(line.note)
      )
        issue(
          "named",
          "This message looks addressed to one person.",
          null,
          true,
        );
      for (const p of line.recipients) {
        const text = p.channel === "sms";
        if (text) sms++;
        try {
          const { note } = this.cart.personalize(line, p);
          if (
            /^(?:your message(?: here)?|write your message(?: here)?|sample (?:text|message))[.!…]*$/i.test(
              note.trim(),
            )
          )
            issue("sample", "Replace the sample message.", p);
          if (text && this.direct.sms.mode === "twilio")
            this.direct.requireSmsDestination(p.phone);
        } catch (error) {
          if (!(error instanceof Problem)) throw error;
          issue(error.code, error.message, p);
        }
        const key = this.direct.digest(
          text ? "phone" : "email",
          text ? p.phone : p.email,
        );
        if (
          text ? this.direct.suppressed(key) : this.direct.emailSuppressed(key)
        )
          issue(
            "opted_out",
            "This person opted out. Remove them or change the address.",
            p,
          );
        const n = seen.get(key) || 0;
        if (n)
          issue(
            "repeated",
            "This person will receive more than one card.",
            p,
            true,
          );
        seen.set(key, n + 1);
        const used =
          this.repo.one(
            "SELECT used FROM usage_counters WHERE scope=? AND period=?",
            "direct:send:recipient:" + key,
            today,
          )?.used || 0;
        const waiting = this.repo.one(
          "SELECT count(*) n FROM billing_cart_order_items i JOIN direct_cards c ON i.card_id=c.id WHERE i.state='waiting' AND (c.recipient_email_hash=? OR c.recipient_phone_hash=?)",
          key,
          key,
        ).n;
        if (n + used + waiting >= 3)
          issue("recipient_limit", "Up to three cards per person each day.", p);
      }
    }
    if(view.campaign && sms)mustFix.push({code:"email_only",message:"Company campaigns use email only."});
    if(view.campaign && new Set(lines.flatMap(l=>l.recipients.map(p=>p.email))).size!==quantity)mustFix.push({code:"duplicate",message:"Use one unique email address per recipient."});
    const emails = quantity - sms;
    const buyer = sender ? this.direct.digest("email", sender.email) : "";
    if (
      !cfg.emailReady ||
      (emails &&
        quantity > 1 &&
        this.direct.emailDelivery.mode === "resend" &&
        !bulkReady(this.direct.bulk)) ||
      (emails &&
        this.repo.one(
          "SELECT 1 FROM sending_pauses WHERE cleared_at IS NULL AND (scope='site' OR scope_id=?)",
          buyer,
        ))
    )
      mustFix.push({
        code: "email_unavailable",
        message: "Email delivery is currently unavailable.",
      });
    if (sms > this.direct.sms.maxPerOrder)
      mustFix.push({
        code: "sms_limit",
        message:
          "Choose up to " +
          this.direct.sms.maxPerOrder +
          " texts for this order.",
      });
    if (sms && !cfg.smsReady)
      mustFix.push({
        code: "sms_unavailable",
        message: "Text delivery is currently unavailable.",
      });
    if (buyer) {
      const used = this.repo.one(
        "SELECT count(*) n FROM billing_cart_order_items i JOIN billing_cart_orders o ON o.id=i.order_id JOIN direct_cards c ON i.card_id=c.id WHERE c.sender_email_hash=? AND (o.paid_at>=? OR i.state='waiting')",
        buyer,
        today,
      ).n;
      if (used + quantity > 250 && !(view.campaign && view.prepaid && !sms))
        mustFix.push({
          code: "sender_limit",
          message:
            "You can send " + Math.max(0, 250 - used) + " more cards today.",
        });
    }
    const emailToday = Math.min(
      emails,
      emailCapacity(this.repo, this.direct.bulk).remaining,
    );
    const used =
      this.repo.one(
        "SELECT used FROM usage_counters WHERE scope='direct:sms:segments:global' AND period=?",
        today,
      )?.used ?? 0;
    const cost = segments(
      smsText((sender?.name || "A friend").slice(0, 40)) +
        " sent you a card on TheDigitalCardBox: " +
        (this.direct.sms.origin || "http://localhost:5173") +
        "/card/" +
        "a".repeat(43) +
        " Reply STOP to opt out",
    );
    if (sms && this.direct.sms.dailySegments < cost)
      mustFix.push({
        code: "sms_capacity",
        message: "There is no capacity for texts. Choose email.",
      });
    const smsToday = Math.min(
      sms,
      Math.floor(Math.max(0, this.direct.sms.dailySegments - used) / cost),
    );
    if (smsToday < sms || emailToday < emails)
      warnings.push({
        code: "delayed",
        message:
          emailToday +
          smsToday +
          " can go out today. The remaining " +
          (quantity - emailToday - smsToday) +
          " will follow as capacity resets.",
      });
    if (sms && quiet)
      warnings.push({
        code: "quiet",
        message: "Texts resume at 9 am in " + zone + ".",
      });
    return {
      ...price,
      mustFix,
      warnings,
      timezone: zone,
      sms,
      capacity: {
        smsToday,
        emailToday,
        finishesAt:
          smsToday < sms || emailToday < emails
            ? tomorrow(this.repo.now())
            : quiet || this.repo.now(),
      },
    };
  }
  prepare(s, input, session) {
    keys(input, [
      "revision",
      "provider",
      "confirmed",
      "consentVersion",
      "smsConsent",
      "terms",
      "purchaseQuantity",
      "expectedTotalMinor",
      "promotionCode",
      "timezone",
    ]);
    const view = this.cart.view(s);
    if (view.revision !== input.revision)
      fail(409, "Your cart changed. Review it again.", "cart_changed");
    if (view.status === "checkout") {
      const current = this.repo.one(
        "SELECT id FROM billing_cart_orders WHERE cart_id=? AND cart_revision=? AND status IN ('created','pending','failed')",
        view.id,
        view.revision,
      );
      if (!current) fail(409, "Check your previous payment.");
      return current;
    }
    if (view.prepaid)
      fail(409, "This cart is already paid. Review and send your cards.");
    const purchase = input.purchaseQuantity !== undefined;
    if(view.campaign && !purchase)fail(409,"Complete corporate checkout before assigning people.");
    const q = this.quoteCart(view, input, session);
    if (q.mustFix.length) fail(422, q.mustFix[0].message, q.mustFix[0].code);
    if (q.totalMinor !== input.expectedTotalMinor) return { quote: q };
    if (
      (!purchase && input.confirmed !== true) ||
      input.terms !== true ||
      input.consentVersion !== 1 ||
      (q.sms && input.smsConsent !== true)
    )
      fail(422, "Confirm the delivery permissions and terms.");
    const sender = view.sender;
    if (!sender) fail(422, "Add your name and email.");
    const buyer = this.direct.digest("email", sender.email);
    const verified =
      session?.managedAccountId &&
      session.host?.email?.toLowerCase() === sender.email;
    if (
      !verified &&
      (!this.direct.isVerified(s, "email") || s.email_hash !== buyer) &&
      (purchase || !this.direct.isVerified(s) || !s.phone_hash)
    )
      fail(403, "Verify your contact details.", "email_verification_required");
    if (
      !["stripe", "paypal"].includes(input.provider) ||
      !(input.provider === "stripe" ? this.provider : this.paypal).configured ||
      (!q.totalMinor && input.provider !== "stripe")
    )
      fail(422, "Choose an available payment method.");
    this.assertAvailable("premium-card");
    const recent = this.repo.one(
      "SELECT count(DISTINCT o.id) n FROM billing_cart_orders o JOIN billing_cart_order_items i ON i.order_id=o.id JOIN direct_cards c ON c.id=i.card_id WHERE c.sender_email_hash=? AND o.created_at>=? AND o.paid_at IS NULL",
      buyer,
      this.repo.now().slice(0, 10),
    ).n;
    if (purchase) this.direct.quota("prepay:" + buyer, 15);
    if (recent >= 15)
      fail(429, "Try again after the daily checkout limit resets.");
    const id = randomUUID(),
      now = this.repo.now(),
      token = secret(),
      record = purchase
        ? JSON.stringify({
            version: 1,
            purchaseOnly: true,
            terms: permissions.terms,
          })
        : consentRecord(q.sms > 0),
      d = q.discount,
      code = d?.source === "promotion" ? d.label : null;
    if (
      !this.repo.run(
        "UPDATE direct_carts SET status='checkout',updated_at=? WHERE id=? AND revision=? AND status='open'",
        now,
        view.id,
        view.revision,
      ).changes
    )
      fail(409, "Review your cart again.");
    this.repo.run(
      "INSERT INTO billing_cart_orders(id,session_id,cart_id,cart_revision,quantity,unit_amount_minor,subtotal_minor,discount_minor,discount_source,discount_label,bulk_discount_id,amount_minor,currency,price_id,status,send_authorized_at,consent_version,buyer_ciphertext,promotion_code,timezone,receipt_token_hash,receipt_token_ciphertext,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,'usd',?,'created',?,?,?,?,?,?,?,?,?)",
      id,
      s.id,
      view.id,
      view.revision,
      q.quantity,
      q.unitMinor,
      q.subtotalMinor,
      d?.minor || 0,
      d?.source || "none",
      d?.label || null,
      d?.bulkId || null,
      q.totalMinor,
      this.priceIds["premium-card"] || "",
      purchase ? "" : now,
      record,
      this.cart.encode(sender),
      code,
      q.timezone,
      hash(token),
      this.repo.encrypt(token),
      now,
      now,
    );
    if (purchase)
      this.repo.run(
        "UPDATE billing_cart_orders SET buyer_email_hash=? WHERE id=?",
        buyer,
        id,
      );
    if (code)
      reservePromotion(this.repo, this.records.order(id), code, session);
    if (!purchase) {
      this.cart.approveInvitations(view, session, id);
      this.createItems(s, view, id, record, q.totalMinor);
    }
    return { id };
  }
  recover(s, input) {
    keys(input, ["orderId"]);
    const current = this.cart.current(s);
    if (!s.email_hash || !this.direct.isVerified(s, "email"))
      fail(403, "Verify your purchase email first.");
    const eligible =
      "buyer_email_hash=? AND status='paid' AND entitled=1 AND send_authorized_at='' AND unused_refund_key IS NULL";
    if (input.orderId === undefined)
      return {
        orders: this.repo.all(
          "SELECT id,quantity,paid_at FROM billing_cart_orders WHERE " +
            eligible +
            " ORDER BY paid_at DESC",
          s.email_hash,
        ),
      };
    const id = input.orderId;
    if (
      typeof id !== "string" ||
      !this.repo.one(
        "SELECT id FROM billing_cart_orders WHERE id=? AND " + eligible,
        id,
        s.email_hash,
      )
    )
      fail(404, "No unfinished purchase found.");
    const o = this.records.order(id);
    if (
      this.direct.digest("email", o.directContact.email) !== s.email_hash ||
      this.records.refundTotal(id)
    )
      fail(404, "No unfinished purchase found.");
    if (current?.id === o.cart_id) return this.cart.view(s);
    if (
      current &&
      (current.status !== "open" || this.cart.view(s).lines.length)
    )
      fail(
        409,
        "Finish your current cart first, or recover your purchase in a private browser window.",
      );
    if (current)
      this.repo.run(
        "UPDATE direct_carts SET status='abandoned' WHERE id=?",
        current.id,
      );
    const now = this.repo.now();
    if (
      !this.repo.run(
        "UPDATE billing_cart_orders SET session_id=?,updated_at=? WHERE id=? AND session_id=? AND " +
          eligible,
        s.id,
        now,
        id,
        o.session_id,
        s.email_hash,
      ).changes ||
      !this.repo.run(
        "UPDATE direct_carts SET session_id=?,revision=revision+1,updated_at=? WHERE id=? AND session_id=? AND status='open'",
        s.id,
        now,
        o.cart_id,
        o.session_id,
      ).changes
    )
      fail(409, "This purchase has changed. Check again.");
    return this.cart.view(s);
  }

  sendPurchased(s, input, session) {
    keys(input, [
      "orderId",
      "scheduledAt",
      "revision",
      "confirmed",
      "terms",
      "smsConsent",
      "consentVersion",
      "timezone",
    ]);
    const o = this.owned(s, input.orderId);
    const view = this.cart.view(s);
    if (
      view.prepaid?.id !== o.id ||
      view.revision !== input.revision ||
      view.status !== "open" ||
      o.status !== "paid" ||
      !o.entitled ||
      !o.paid_at ||
      o.send_authorized_at ||
      o.unused_refund_key ||
      this.records.refundTotal(o.id) ||
      this.records.items(o.id).length
    )
      fail(409, "Check the current order before sending.");
    if (
      view.sender?.email !== o.directContact.email ||
      view.sender.name !== o.directContact.name
    )
      fail(409, "Use the original buyer details.");
    const q = this.quoteCart(view, input, session);
    if (q.mustFix.length) fail(422, q.mustFix[0].message, q.mustFix[0].code);
    if (
      input.confirmed !== true ||
      input.terms !== true ||
      input.consentVersion !== 1 ||
      (q.sms && input.smsConsent !== true)
    )
      fail(422, "Confirm delivery permissions and terms.");
    const now = this.repo.now(),
      record = consentRecord(q.sms > 0);
    if (
      !this.repo.run(
        "UPDATE billing_cart_orders SET send_authorized_at=?,consent_version=?,timezone=?,updated_at=? WHERE id=? AND status='paid' AND entitled=1 AND send_authorized_at='' AND session_id=? AND unused_refund_key IS NULL",
        now,
        record,
        q.timezone,
        now,
        o.id,
        s.id,
      ).changes ||
      !this.repo.run(
        "UPDATE direct_carts SET status='ordered',updated_at=? WHERE id=? AND revision=? AND status='open'",
        now,
        view.id,
        view.revision,
      ).changes
    )
      fail(409, "This order has changed.");
    if(input.scheduledAt){
      const due=Date.parse(input.scheduledAt);
      if(!view.campaign || typeof input.scheduledAt!=="string" || !Number.isFinite(due) || due<=Date.parse(now)||due>Date.parse(now)+90*86400000)fail(422,"Schedule within the next 90 days.");
      view.campaign.scheduledAt=new Date(due).toISOString();
      this.repo.run("UPDATE direct_carts SET campaign_ciphertext=? WHERE id=?",this.cart.encode(view.campaign),view.id);
    }
    this.createItems(s, view, o.id, record, o.amount_minor);
    this.records.release(this.records.order(o.id));
    return { orderId: o.id };
  }
  createItems(s, view, id, record, totalMinor) {
    const displayName = view.campaign?.senderName || view.campaign?.company;
    const sender = displayName ? { ...view.sender, name: displayName } : view.sender,
      now = this.repo.now();
    for (const line of view.lines)
      for (const p of line.recipients) {
        const item = randomUUID(),
          recipient = {
            name: p.name || p.nameOnCard || line.fallback,
            firstName: p.firstName || line.fallback,
            phone: p.phone || "",
            email: p.email || "",
          };
        const v = {
          ...this.cart.personalize(line, p),
          sender,
          recipient,
          gift: line.gift,
          channel: p.channel,
        };
        const card = this.direct.insertDraft(s, v, item, hash(item));
        this.repo.run(
          "UPDATE direct_cards SET consent_version=?,gift_reviewed_at=? WHERE id=?",
          record,
          line.giftReviewed ? now : null,
          card,
        );
        this.cart.studio.linkCartArtwork(line.id, card);
        this.repo.run(
          "INSERT INTO billing_cart_order_items(id,order_id,card_id,line_id,recipient_id,paid_minor,state) VALUES(?,?,?,?,?,?,'waiting')",
          item,
          id,
          card,
          line.id,
          p.id,
          totalMinor / view.quantity,
        );
      }
  }
  async start(s, input, session) {
    const result = this.repo.transaction(() => this.prepare(s, input, session));
    if (result.quote) return result;
    return this.checkout(null, session, s, result.id, input.provider);
  }
  async cancel(s) {
    const row = this.cart.current(s);
    if (row?.status !== "checkout") return this.cart.view(s);
    const id = this.repo.one(
      "SELECT id FROM billing_cart_orders WHERE cart_id=? AND cart_revision=?",
      row.id,
      row.revision,
    ).id;
    const a = this.records.attempt(id);
    if (a?.state === "creating") fail(409, "Resume checkout before canceling.");
    if (a?.provider === "stripe" && a.provider_session_id) {
      let value = await this.provider.session(a.provider_session_id);
      if (value.status === "open") {
        try {
          await this.provider.expireSession(a.provider_session_id);
        } catch (error) {
          value = await this.provider.session(a.provider_session_id);
          if (value.status === "open") throw error;
        }
        value = await this.provider.session(a.provider_session_id);
      }
      this.repo.transaction(() =>
        this.applySession(this.records.order(id), a, value),
      );
      if (value.status !== "expired")
        return { order: this.view(this.records.order(id)) };
      return this.cart.view(s);
    }
    return this.repo.transaction(() => {
      const order = this.owned(s, id);
      if (
        order.paid_at ||
        this.repo.one(
          "SELECT 1 FROM billing_cart_events WHERE id=?",
          "capture:" + id,
        )
      )
        fail(409, "Check payment status before changing this order.");
      this.repo.run(
        "UPDATE billing_cart_attempts SET state='expired' WHERE order_id=? AND state<>'paid'",
        id,
      );
      this.records.status(id, "expired");
      return this.cart.view(s);
    });
  }
  async captureCart(s, id) {
    this.repo.transaction(() => {
      const o = this.owned(s, id);
      this.validateTarget(null, null, s, o);
      const a = this.records.attempt(id);
      if (a?.provider !== "paypal" || a.state === "expired")
        fail(409, "This checkout is closed.");
      this.repo.run(
        "INSERT INTO billing_cart_events VALUES(?,?,?) ON CONFLICT DO NOTHING",
        "capture:" + id,
        id,
        this.repo.now(),
      );
    });
    return this.capture(null, null, s, id);
  }
  async refundItems(app, session, id, ids, unused = false) {
    app.requireOperator(session);
    app.requireRecentAuthentication(session);
    if (
      unused
        ? ids !== undefined
        : !Array.isArray(ids) ||
          !ids.length ||
          ids.length > 100 ||
          new Set(ids).size !== ids.length
    )
      fail(422, "Choose cards to refund.");
    const { a, amount, key, done } = this.repo.transaction(() => {
      const o = this.records.order(id);
      if (!o) fail(404, "Order not found.");
      const a = this.records.attempt(id);
      if (!a?.payment_intent_id) fail(409, "No payment to refund.");
      if (unused) {
        if (
          o.send_authorized_at ||
          !o.amount_minor ||
          this.records.items(id).length
        )
          fail(409, "Only unused paid purchases qualify.");
        if (o.status === "refunded" || o.unused_refund_id)
          return { done: true };
        const key = o.unused_refund_key || randomUUID();
        if (
          this.records.refundTotal(id) ||
          !this.repo.run(
            "UPDATE billing_cart_orders SET unused_refund_key=? WHERE id=? AND status='paid' AND entitled=1 AND send_authorized_at='' AND (unused_refund_key IS NULL OR unused_refund_key=?)",
            key,
            id,
            key,
          ).changes
        )
          fail(409, "Check the current payment and refund status.");
        this.repo.audit(
          session.host.id,
          "Unused cart refund requested " +
            id +
            " · " +
            o.amount_minor +
            " cents",
        );
        return { a, amount: o.amount_minor, key };
      }
      const items = this.records.items(id).filter((i) => ids.includes(i.id));
      if (items.length !== ids.length) fail(404, "Card not found.");
      if (items.every((i) => i.state === "refunded")) return { done: true };
      if (
        !["paid", "partially_refunded"].includes(o.status) ||
        items.some((i) => i.state === "refunded")
      )
        fail(409, "Check the existing refund.");
      const amount = items.reduce((n, i) => n + i.paid_minor, 0);
      if (amount + this.records.refundTotal(id) > o.amount_minor)
        fail(409, "Review existing adjustments.");
      const pending = this.repo.all(
        "SELECT m.* FROM billing_cart_refund_items m JOIN billing_cart_order_items i ON m.item_id=i.id WHERE i.order_id=? AND i.state<>'refunded'",
        id,
      );
      if (pending.length) {
        if (
          pending.length !== ids.length ||
          pending.some((r) => !ids.includes(r.item_id))
        )
          fail(409, "Another refund is in progress.");
        return {
          a,
          amount,
          key: pending[0].request_key,
          done: !!pending[0].provider_refund_id,
        };
      }
      const key = randomUUID();
      for (const item of items)
        this.repo.run(
          "INSERT INTO billing_cart_refund_items(item_id,request_key) VALUES(?,?)",
          item.id,
          key,
        );
      this.repo.audit(
        session.host.id,
        "Cart refund requested " +
          id +
          " · " +
          amount +
          " cents · " +
          ids.join(","),
      );
      return { a, amount, key };
    });
    if (done) return this.view(this.records.order(id));
    let ref, status;
    if (a.provider === "paypal") {
      const r = await this.paypal.issueRefund(
        a.payment_intent_id.slice(7),
        amount,
        key,
      );
      status = {
        COMPLETED: "succeeded",
        PENDING: "pending",
        FAILED: "failed",
        CANCELLED: "canceled",
      }[r.status];
      if (
        !/^[A-Za-z0-9]{5,64}$/.test(r.id || "") ||
        paypalMinor(r.amount) !== amount ||
        !status
      )
        fail(502, "Check the PayPal refund.");
      ref = "paypal:" + r.id;
    } else {
      const r = await this.provider.api(
        "refunds",
        {
          payment_intent: a.payment_intent_id,
          amount: String(amount),
          "metadata[dcb_order_id]": id,
        },
        "cart-" + key,
      );
      if (
        !/^re_[a-zA-Z0-9_]{3,240}$/.test(r.id || "") ||
        r.payment_intent !== a.payment_intent_id ||
        r.currency !== "usd" ||
        r.amount !== amount ||
        (r.livemode !== undefined && r.livemode !== this.provider.liveMode) ||
        ![
          "pending",
          "requires_action",
          "succeeded",
          "failed",
          "canceled",
        ].includes(r.status)
      )
        fail(502, "Check the Stripe refund.");
      ref = r.id;
      status = r.status;
    }
    return this.repo.transaction(() => {
      const old = this.repo.one(
        "SELECT * FROM billing_cart_refunds WHERE provider_refund_id=?",
        ref,
      );
      if (old && (old.attempt_id !== a.id || old.amount_minor !== amount))
        fail(409, "Review existing adjustments.");
      if (!old)
        this.repo.run(
          "INSERT INTO billing_cart_refunds(provider_refund_id,attempt_id,amount_minor,currency,status,updated_at) VALUES(?,?,?,?,?,?)",
          ref,
          a.id,
          amount,
          "usd",
          status,
          this.repo.now(),
        );
      this.repo.run(
        "UPDATE billing_cart_refund_items SET provider_refund_id=? WHERE request_key=?",
        ref,
        key,
      );
      if (unused)
        this.repo.run(
          "UPDATE billing_cart_orders SET unused_refund_id=? WHERE id=? AND unused_refund_key=?",
          ref,
          id,
          key,
        );
      this.records.reconcileItems(id);
      const o = this.records.order(id),
        total = this.records.refundTotal(id);
      if (total > o.amount_minor) fail(409, "Review existing adjustments.");
      if (o.status !== "disputed" && total > 0) {
        this.records.status(
          id,
          total === o.amount_minor ? "refunded" : "partially_refunded",
        );
        if (total === o.amount_minor) this.records.revoke(o);
      }
      return this.view(this.records.order(id));
    });
  }
}
