import { keepsakePriceMinor } from "../src/modules/billing/pricing.ts";
import { promotionCode, reservePromotion, checkPromotionAccess } from "./promotions.mjs";
import { inspectStripeSetup } from "./billing-setup.mjs";
import { randomUUID } from "node:crypto";
import { BillingRepository } from "./billing-repository.mjs";
import { StripeProvider } from "./stripe-provider.mjs";
import { PayPalProvider } from "./paypal-provider.mjs";
import {
  applyPayPalSession,
  capturePayPal,
  paypalWebhook,
  paypalEvents,
  validatePayPalSession,
} from "./paypal-billing.mjs";
import { fail, keys, windowFor } from "./domain/events.mjs";
import { hash } from "./domain/identity.mjs";
import { consume } from "./media-service.mjs";
export const supportedEvents = new Set([
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "checkout.session.expired",
  "refund.created",
  "refund.updated",
  "refund.failed",
  "charge.dispute.created",
]);
export class BillingService {
  constructor(
    repository,
    {
      enabled = false,
      priceIds = {},
      cardPriceMinor = 499,
      baseCardPriceMinor = cardPriceMinor,
      baseCardPriceId = priceIds["premium-card"],
      cardPromotion = null,
      allowEarlyBooks = false,
      payToKeep = false,
      paypal = {},
      ...providerOptions
    } = {},
  ) {
    this.repo = repository;
    this.records = new BillingRepository(repository);
    this.tables = {
      attempts: "billing_payment_attempts",
      refunds: "billing_refunds",
    };
    this.provider = new StripeProvider(providerOptions);
    this.paypal = new PayPalProvider(paypal);
    this.enabled = enabled;
    this.priceIds = priceIds;
    this.cardPriceMinor = cardPriceMinor;
    this.baseCardPriceMinor = baseCardPriceMinor;
    this.baseCardPriceId = baseCardPriceId;
    this.cardPromotion = cardPromotion;
    this.payToKeep = payToKeep;
    this.allowEarlyBooks = allowEarlyBooks && !payToKeep;
  }
  premiumCardStatus(id) {
    return !!this.records.entitlement("premium-card", id);
  }
  get available() {
    return (
      this.enabled &&
      (this.provider.configured || this.paypal.configured) &&
      this.repo.one(
        "SELECT value FROM runtime_settings WHERE key='billing_enabled'",
      )?.value === "1"
    );
  }
  configuredPrice(key) {
    return /^price_[A-Za-z0-9_]{3,200}$/.test(this.priceIds[key] || "");
  }
  configuration() {
    const promo = this.cardPromotion;
    const now = Date.now();
    const active =
      promo &&
      Number.isInteger(promo.amount) &&
      promo.amount > 0 &&
      promo.amount < this.baseCardPriceMinor &&
      Date.parse(promo.start || "") <= now &&
      now < Date.parse(promo.end || "");
    this.cardPriceMinor = active ? promo.amount : this.baseCardPriceMinor;
    this.priceIds = {
      ...this.priceIds,
      "premium-card": active ? promo.priceId : this.baseCardPriceId,
    };
    const stripeCard =
      this.provider.configured && this.configuredPrice("premium-card");
    const stripeBooks =
      this.provider.configured && this.configuredPrice("event-book");
    return {
      testMode: !(this.provider.liveMode || this.paypal.liveMode),
      configured: this.provider.configured || this.paypal.configured,
      enabled: !!this.available,
      premiumCards: !!this.available && (stripeCard || this.paypal.configured),
      eventBooks: !!this.available && (stripeBooks || this.paypal.configured),
      checkoutProviders: {
        stripe: !!(stripeCard || stripeBooks),
        paypal: this.paypal.configured,
      },
      productProviders: {
        "premium-card": {
          stripe: !!stripeCard,
          paypal: this.paypal.configured,
        },
        "event-book": { stripe: !!stripeBooks, paypal: this.paypal.configured },
      },
      methods: [
        {
          id: "card",
          label: "Credit card",
          processor: "stripe",
          configured: !!(stripeCard || stripeBooks),
        },
        {
          id: "apple_pay",
          label: "Apple Pay",
          processor: "stripe",
          configured: !!(stripeCard || stripeBooks),
        },
        {
          id: "google_pay",
          label: "Google Pay",
          processor: "stripe",
          configured: !!(stripeCard || stripeBooks),
        },
        {
          id: "amazon_pay",
          label: "Amazon Pay",
          processor: "stripe",
          configured:
            !!(stripeCard || stripeBooks) && this.provider.amazonPayEnabled,
        },
        {
          id: "paypal",
          label: "PayPal",
          processor: "paypal",
          configured: this.paypal.configured,
        },
      ],
      earlyBookPreview: this.allowEarlyBooks,
      payToKeep: this.payToKeep,
      prices: { "premium-card": this.cardPriceMinor, "event-book": keepsakePriceMinor },
    };
  }
  assertAvailable(product) {
    const config = this.configuration();
    if (
      !config.enabled ||
      !(product === "premium-card" ? config.premiumCards : config.eventBooks)
    )
      fail(
        503,
        "Checkout is unavailable right now.",
        "billing_unavailable",
      );
  }
  actor(app, session, token, cookie, csrf, write = false) {
    if (token) {
      const guest = app.guestSession(token, cookie);
      if (write && (!csrf || csrf !== guest.session.csrf_token))
        fail(403, "Refresh your invitation before continuing.", "csrf_failed");
      return {
        guestId: guest.session.guest_id,
        eventId: guest.event.id,
        event: guest.event,
        revalidate: () => app.guestSession(token, cookie),
      };
    }
    const host = app.requireHost(session);
    if (write && (!csrf || csrf !== session.csrf_token))
      fail(403, "Refresh your workspace before continuing.", "csrf_failed");
    return { hostId: host.id };
  }
  accountHistory(actor, cursor) {
    if (!actor.hostId) fail(403, "Sign in to view account purchases.");
    let boundary;
    if (cursor) {
      if (!/^[a-f0-9-]{36}$/.test(cursor))
        fail(422, "Invalid purchase history page.");
      boundary = this.repo.one(
        "SELECT created_at,id FROM billing_orders WHERE buyer_host_id=? AND id=?",
        actor.hostId,
        cursor,
      );
      if (!boundary) fail(404, "Purchase history page not found.");
    }
    const rows = this.repo.all(
      `SELECT o.id,o.status,o.created_at,i.product,coalesce(r.amount_minor,i.amount_minor) AS amount_minor,i.currency
      FROM billing_orders o JOIN billing_order_items i ON i.order_id=o.id LEFT JOIN billing_promotion_redemptions r ON r.event_order_id=o.id
      WHERE o.buyer_host_id=? ${boundary ? "AND (o.created_at<? OR (o.created_at=? AND o.id<?))" : ""}
      ORDER BY o.created_at DESC,o.id DESC LIMIT 26`,
      actor.hostId,
      ...(boundary
        ? [boundary.created_at, boundary.created_at, boundary.id]
        : []),
    );
    return {
      transactions: rows
        .slice(0, 25)
        .map((row) => ({
          id: row.id,
          status: row.status,
          createdAt: row.created_at,
          product: row.product,
          amount: row.amount_minor,
          currency: row.currency,
        })),
      nextCursor: rows.length > 25 ? rows[24].id : null,
      paymentMethodsAvailable: this.enabled && this.provider.configured,
      testMode: !this.provider.liveMode,
    };
  }
  accountCustomer(actor) {
    if (!actor.hostId) fail(403, "Sign in to manage payment methods.");
    return this.repo.one(
      "SELECT * FROM billing_customers WHERE host_id=? AND mode=?",
      actor.hostId,
      this.provider.liveMode ? "live" : "test",
    );
  }
  async accountPaymentMethods(app, session, actor) {
    app.requireRecentAuthentication(session);
    const customer = this.accountCustomer(actor);
    if (!this.enabled || !this.provider.configured)
      fail(503, "Secure payment management is unavailable right now.");
    return {
      cards: customer?.customer_id
        ? await this.provider.accountCards(customer.customer_id)
        : [],
    };
  }
  async ensureAccountCustomer(app, session, actor) {
    app.requireRecentAuthentication(session);
    if (!actor.hostId) fail(403, "Sign in to manage payment methods.");
    if (!this.enabled || !this.provider.configured)
      fail(503, "Secure payment management is unavailable right now.");
    const mode = this.provider.liveMode ? "live" : "test";
    let record = this.repo.transaction(() => {
      this.repo.run(
        "INSERT INTO billing_customers(host_id,mode,operation_key,created_at) VALUES(?,?,?,?) ON CONFLICT(host_id,mode) DO NOTHING",
        actor.hostId,
        mode,
        randomUUID(),
        this.repo.now(),
      );
      return this.accountCustomer(actor);
    });
    if (!record.customer_id) {
      // Stripe's retry guarantee expires after 24h. Preserve an ambiguous
      // reservation for operator reconciliation rather than creating duplicates.
      if (
        this.repo.clock().getTime() - Date.parse(record.created_at) >=
        23 * 3600000
      )
        fail(
          409,
          "Payment setup needs support review before retrying.",
          "billing_customer_reconciliation_required",
        );
      const id = await this.provider.accountCustomer(record.operation_key);
      record = this.repo.transaction(() => {
        this.repo.run(
          "UPDATE billing_customers SET customer_id=coalesce(customer_id,?) WHERE host_id=? AND mode=?",
          id,
          actor.hostId,
          mode,
        );
        const saved = this.accountCustomer(actor);
        if (saved.customer_id !== id)
          fail(409, "Payment setup needs support review.");
        return saved;
      });
    }
    // Recheck authentication after provider work, before issuing a private session.
    app.requireRecentAuthentication(session);
    return record.customer_id;
  }
  async accountPortal(app, session, actor) {
    const customer = await this.ensureAccountCustomer(app, session, actor);
    return {url: await this.provider.accountPortal(customer)};
  }
  async accountSetup(app, session, actor, requestKey) {
    if (!/^[a-f0-9-]{36}$/.test(requestKey || "")) fail(422, "Refresh the payment method form before continuing.");
    const customer = await this.ensureAccountCustomer(app, session, actor);
    return {url: await this.provider.accountSetup(customer, requestKey)};
  }
  owned(actor, id) {
    const order = this.records.order(id);
    if (
      !order ||
      (actor.hostId
        ? order.buyer_host_id !== actor.hostId
        : order.buyer_guest_id !== actor.guestId ||
          order.event_id !== actor.eventId)
    )
      fail(404, "Purchase not found.");
    return order;
  }
  validateTarget(app, session, actor, order) {
    if (order.product === "premium-card") {
      const currentEvent = actor.revalidate
        ? actor.revalidate().event
        : actor.event;
      if (
        !actor.guestId ||
        !["open", "gift-only"].includes(
          windowFor(currentEvent, this.repo.clock()),
        ) ||
        !this.repo.guestCard(actor.eventId, actor.guestId, order.card_id)
      )
        fail(
          409,
          "This card cannot be upgraded through this invitation right now.",
        );
    } else {
      app.ownedEvent(session, order.event_id);
      if (!this.repo.flags().books) fail(409, "Event books are paused.");
    }
  }
  quote(app, session, actor, input) {
    keys(input, ["product", "cardId", "eventId", "requestKey", "preview", "promotionCode"]);
    const code = promotionCode(input.promotionCode);
    if (
      !["premium-card", "event-book"].includes(input.product) ||
      !/^[a-zA-Z0-9_-]{8,80}$/.test(input.requestKey || "") ||
      (input.preview !== undefined && typeof input.preview !== "boolean")
    )
      fail(422, "Choose a valid product and purchase reference.");
    this.assertAvailable(input.product);
    const digest = hash(
      JSON.stringify([
        input.product,
        input.cardId || null,
        input.eventId || null,
        !!input.preview,
        ...(code ? [code] : []),
      ]),
    );
    return this.repo.transaction(() => {
      const previous = this.records.byRequest(actor, input.requestKey);
      if (previous) {
        if (previous.request_digest !== digest)
          fail(409, "This purchase reference belongs to another selection.");
        this.validateTarget(app, session, actor, previous);
        checkPromotionAccess(this.repo, previous, session);
        return this.view(previous);
      }
      let eventId,
        targetId,
        cardId,
        snapshotId,
        bookPreview = false;
      if (input.product === "premium-card") {
        if (
          !actor.guestId ||
          input.eventId ||
          input.preview ||
          typeof input.cardId !== "string"
        )
          fail(422, "Choose your own delivered card.");
        eventId = actor.eventId;
        targetId = cardId = input.cardId;
        this.validateTarget(app, session, actor, {
          product: input.product,
          card_id: cardId,
        });
      } else {
        if (!actor.hostId || input.cardId || typeof input.eventId !== "string")
          fail(422, "Choose one of your card boxes.");
        const event = app.ownedEvent(session, input.eventId);
        if (!this.repo.flags().books) fail(409, "Event books are paused.");
        const closed = ["closed", "gift-only"].includes(
          windowFor({ ...event, status: "published" }, this.repo.clock()),
        );
        if (!closed && !(input.preview && this.allowEarlyBooks))
          fail(
            409,
            "Final book checkout opens after cards close. You can keep arranging your book for free.",
            "book_not_final",
          );
        if (event.status === "draft")
          fail(409, "Publish the card box before testing its book purchase.");
        eventId = targetId = event.id;
        bookPreview = !closed;
      }
      const active = this.records.activeOrder(actor, input.product, targetId);
      if (active) {
        if (code && active.promotion_code !== code) fail(409, "A quote already exists for this purchase.");
        checkPromotionAccess(this.repo, active, session);
        return this.view(active);
      }
      consume(
        this.repo,
        "billing:buyer:" + (actor.hostId || actor.guestId),
        this.repo.now().slice(0, 10),
        15,
      );
      consume(this.repo, "billing:all", this.repo.now().slice(0, 10), 200);
      if (input.product === "event-book") {
        const entries = app.book(session, eventId).entries;
        const snapshot = this.records.snapshot(eventId, entries, bookPreview);
        snapshotId = snapshot.id;
      }
      const order = this.records.create(
        actor,
        {
          eventId,
          targetId,
          product: input.product,
          cardId,
          snapshotId,
          amount: input.product === "premium-card" ? this.cardPriceMinor : keepsakePriceMinor,
          priceId: this.priceIds[input.product] || "",
        },
        input.requestKey,
        digest,
      );
      reservePromotion(this.repo, order, code, session);
      const quoted = this.records.order(order.id);
      this.assertComplimentaryAvailable(quoted);
      return this.view(quoted);
    });
  }
  assertComplimentaryAvailable(order) {
    if (order.amount_minor === 0 && (!this.provider.configured || !/^price_[A-Za-z0-9_]{3,200}$/.test(order.price_id)))
      fail(503, "Complimentary Stripe checkout is currently unavailable.");
  }
  view(order) {
    const attempt = this.records.attempt(order.id);
    const snapshot =
      order.snapshot_id &&
      this.repo.one(
        "SELECT included_count,revision,preview,cutoff_at FROM book_snapshots WHERE id=?",
        order.snapshot_id,
      );
    const entitlement = this.records.entitlement(
      order.product,
      order.target_id,
    );
    return {
      id: order.id,
      product: order.product,
      targetId: order.target_id,
      eventId: order.event_id,
      amountMinor: order.amount_minor,
      ...(order.promotion_code ? { promotionCode: order.promotion_code, originalAmountMinor: order.base_amount_minor } : {}),
      currency: order.currency,
      status: order.status,
      testMode: !(attempt?.provider === "paypal"
        ? this.paypal.liveMode
        : this.provider.liveMode),
      entitled: !!entitlement && entitlement.item_id === order.item_id,
      refundedMinor: this.records.refundTotal(order.id),
      createdAt: order.created_at,
      attemptState: attempt?.state || null,
      ...(attempt ? { provider: attempt.provider } : {}),
      ...(snapshot ? { snapshot } : {}),
    };
  }
  async checkout(app, session, actor, id, provider = "stripe") {
    if (!["stripe", "paypal"].includes(provider))
      fail(422, "Choose a supported checkout provider.");
    this.assertAvailable(this.owned(actor, id).product);
    const processor = provider === "paypal" ? this.paypal : this.provider;
    const selectedOrder = this.owned(actor, id);
    checkPromotionAccess(this.repo, selectedOrder, session);
    if (provider === "paypal" && selectedOrder.amount_minor === 0) fail(422, "Use Stripe to complete complimentary checkout.");
    if (
      !processor.configured ||
      (provider === "stripe" &&
        !/^price_[A-Za-z0-9_]{3,200}$/.test(selectedOrder.price_id))
    )
      fail(
        503,
        "This payment option needs the site owner's private provider setup.",
        "billing_unavailable",
      );
    const { order, attempt } = this.repo.transaction(() => {
      const order = this.owned(actor, id);
      this.validateTarget(app, session, actor, order);
      checkPromotionAccess(this.repo, order, session);
      if (
        ["paid", "partially_refunded", "refunded", "disputed"].includes(
          order.status,
        )
      )
        fail(
          409,
          "Check the existing purchase before starting another payment.",
        );
      let attempt = this.records.attempt(id);
      if (
        attempt &&
        ["creating", "open"].includes(attempt.state) &&
        (attempt.provider || "stripe") !== provider
      )
        fail(
          409,
          "An existing checkout is still open. Return to that checkout before choosing another provider.",
        );
      if (attempt?.state === "paid")
        fail(409, "This checkout was already paid.");
      if (!attempt || ["expired", "failed"].includes(attempt.state)) {
        const count = this.repo.one(
          `SELECT count(*) AS n FROM ${this.tables.attempts} WHERE order_id=?`,
          id,
        ).n;
        if (count >= 5)
          fail(
            429,
            "Please contact the site owner before another checkout attempt.",
          );
        const mappedCustomer = provider === "stripe" && actor.hostId
          ? this.accountCustomer(actor)?.customer_id : null;
        const customer = order.customer_id && order.customer_id !== mappedCustomer
          ? null : mappedCustomer;
        attempt = this.records.newAttempt(id, provider, customer ?? null);
      }
      if (
        attempt.state === "creating" &&
        this.repo.clock() - new Date(attempt.created_at) >
          (provider === "paypal" ? 5 : 23) * 3600000
      )
        fail(
          409,
          "This checkout needs a payment-provider dashboard review before retrying.",
          "checkout_review_required",
        );
      return { order, attempt };
    });
    if (attempt.state === "open" && attempt.checkout_ciphertext)
      return {
        order: this.view(order),
        url: this.repo.decrypt(attempt.checkout_ciphertext),
      };
    const customer = attempt.host_customer_id;
    const result = await processor.create(
      customer ? { ...order, hostCustomerId: customer } : order,
      attempt,
    );
    if (provider === "paypal")
      validatePayPalSession(this, order, attempt, result);
    return this.repo.transaction(() => {
      // No provider/network work is inside the database transaction.
      const fresh = this.owned(actor, id);
      this.repo.run(
        `UPDATE ${this.tables.attempts} SET provider_session_id=coalesce(provider_session_id,?),checkout_ciphertext=coalesce(checkout_ciphertext,?),state=CASE WHEN state='creating' THEN 'open' ELSE state END,updated_at=? WHERE id=?`,
        result.id,
        this.repo.encrypt(result.url),
        this.repo.now(),
        attempt.id,
      );
      if (["created", "failed", "expired"].includes(fresh.status))
        this.records.status(id, "pending");
      return { order: this.view(this.records.order(id)), url: result.url };
    });
  }
  validateSession(order, attempt, value) {
    const item = value.line_items?.data?.[0];
    if (
      (attempt.provider || "stripe") !== "stripe" ||
      value.livemode !== this.provider.liveMode ||
      value.mode !== "payment" ||
      (attempt.host_customer_id && value.customer !== attempt.host_customer_id) ||
      value.client_reference_id !== order.id ||
      value.metadata?.dcb_order_id !== order.id ||
      value.metadata?.dcb_attempt_id !== attempt.id ||
      (attempt.provider_session_id &&
        value.id !== attempt.provider_session_id) ||
      !this.provider.validSessionId(value.id) ||
      value.amount_total !== order.amount_minor ||
      ((order.promotion_code || order.quantity) && (value.amount_subtotal !== order.base_amount_minor || value.total_details?.amount_discount !== order.base_amount_minor - order.amount_minor ||
        (order.amount_minor > 0 && value.payment_status === "paid" && !value.payment_intent))) ||
      value.currency !== order.currency ||
      value.line_items?.has_more !== false ||
      value.line_items?.data?.length !== 1 ||
      item?.quantity !== (order.quantity ?? 1) ||
      (order.quantity && (item.price?.unit_amount !== order.unit_amount_minor ||
        (attempt.payment_intent_id && value.payment_intent !== attempt.payment_intent_id) ||
        (order.customer_id && value.customer !== order.customer_id))) ||
      item.amount_total !== order.amount_minor ||
      item.price?.id !== order.price_id ||
      (value.payment_intent &&
        !/^pi_[A-Za-z0-9_]{3,240}$/.test(value.payment_intent))
    )
      fail(
        409,
        "Stripe payment details do not match this purchase.",
        "payment_mismatch",
      );
  }
  applySession(order, attempt, value) {
    this.validateSession(order, attempt, value);
    this.repo.run(
      `UPDATE ${this.tables.attempts} SET provider_session_id=coalesce(provider_session_id,?),payment_intent_id=coalesce(payment_intent_id,?),updated_at=? WHERE id=?`,
      value.id,
      value.payment_intent || null,
      this.repo.now(),
      attempt.id,
    );
    if (order.quantity && typeof value.customer === "string")
      this.repo.run("UPDATE billing_cart_orders SET customer_id=coalesce(customer_id,?) WHERE id=?",value.customer,order.id);
    const complimentary = !!order.promotion_code && order.amount_minor === 0 && !value.payment_intent && ["no_payment_required", "paid"].includes(value.payment_status);
    if ((value.payment_status === "paid" && order.amount_minor > 0 || complimentary) && value.status === "complete") {
      this.repo.run(
        `UPDATE ${this.tables.attempts} SET state='paid' WHERE id=?`,
        attempt.id,
      );
      const total = this.records.refundTotal(order.id);
      if (order.status === "disputed") {
        this.records.revoke(order);
        return;
      }
      if (order.amount_minor > 0 && total >= order.amount_minor) {
        this.records.status(order.id, "refunded");
        this.records.revoke(order);
      } else {
        this.records.status(order.id, total ? "partially_refunded" : "paid");
        this.records.grant(order);
      }
    } else if (
      !["paid", "partially_refunded", "refunded", "disputed"].includes(
        order.status,
      )
    ) {
      if (this.records.attempt(order.id)?.id !== attempt.id) return;
      if (value.status === "expired") {
        this.repo.run(
          `UPDATE ${this.tables.attempts} SET state='expired' WHERE id=? AND state<>'paid'`,
          attempt.id,
        );
        this.records.status(order.id, "expired");
      } else if (order.status !== "failed")
        this.records.status(order.id, "pending");
    }
  }
  async status(actor, id, refresh = true) {
    let order = this.owned(actor, id);
    const attempt = this.records.attempt(id);
    if (
      refresh &&
      this.paypal.configured &&
      attempt?.provider === "paypal" &&
      attempt.provider_session_id
    ) {
      const value = await this.paypal.session(attempt.provider_session_id);
      this.repo.transaction(() =>
        applyPayPalSession(this, this.records.order(id), attempt, value),
      );
      return {
        ...this.view(this.records.order(id)),
        canCapture:
          value.status === "APPROVED" &&
          !["paid", "partially_refunded", "refunded", "disputed"].includes(
            this.records.order(id).status,
          ),
      };
    }
    if (
      refresh &&
      this.provider.configured &&
      (attempt?.provider || "stripe") === "stripe" &&
      attempt?.provider_session_id &&
      ["created", "pending", "failed"].includes(order.status)
    ) {
      const value = await this.provider.session(attempt.provider_session_id);
      this.repo.transaction(() =>
        this.applySession(this.records.order(id), attempt, value),
      );
      order = this.records.order(id);
    }
    return this.view(order);
  }
  async capture(app, session, actor, id) {
    return capturePayPal(this, app, session, actor, id);
  }
  async paypalWebhook(raw, headers, options) {
    return paypalWebhook(this, raw, headers, options);
  }
  async webhook(raw, signature, { ignoreUnknown = false } = {}) {
    const event = this.provider.verify(raw, signature);
    if (
      this.repo.one(
        "SELECT 1 FROM billing_provider_events WHERE provider='stripe' AND provider_event_id=?",
        event.id,
      )
    )
      return { received: true, repeated: true };
    const object = event.data.object;
    if (event.type.startsWith("checkout.session.") && object.mode === "setup" &&
        object.metadata?.dcb_account_payment_setup === "1") return {received:true,setup:true};
    let attempt,
      order,
      value,
      refund,
      disputed = false;
    if (supportedEvents.has(event.type)) {
      if (event.type.startsWith("checkout.session.")) {
        attempt = this.records.bySession(object.id);
        if (attempt && (attempt.provider || "stripe") !== "stripe")
          attempt = undefined;
        if (!attempt && object.metadata?.dcb_attempt_id)
          attempt = this.repo.one(
            `SELECT * FROM ${this.tables.attempts} WHERE id=? AND provider_session_id IS NULL AND provider='stripe'`,
            object.metadata.dcb_attempt_id,
          );
        if (attempt) {
          order = this.records.order(attempt.order_id);
          value = await this.provider.session(object.id);
          this.validateSession(order, attempt, value);
        }
      } else {
        const resource =
          event.type === "charge.dispute.created" ? "disputes" : "refunds";
        if (
          !new RegExp(
            resource === "refunds"
              ? "^re_[A-Za-z0-9_]{3,240}$"
              : "^dp_[A-Za-z0-9_]{3,240}$",
          ).test(object.id || "")
        )
          fail(400, "Invalid Stripe resource.");
        const state = await this.provider.api(resource + "/" + object.id);
        const pi =
          typeof state.payment_intent === "string"
            ? state.payment_intent
            : state.payment_intent?.id;
        if (!/^pi_[A-Za-z0-9_]{3,240}$/.test(pi || ""))
          fail(400, "Invalid Stripe payment reference.");
        attempt = this.repo.one(
          `SELECT * FROM ${this.tables.attempts} WHERE payment_intent_id=? AND provider='stripe'`,
          pi,
        );
        if (!attempt) {
          const intent = await this.provider.api("payment_intents/" + pi);
          if (intent.metadata?.dcb_attempt_id)
            attempt = this.repo.one(
              `SELECT * FROM ${this.tables.attempts} WHERE id=? AND provider='stripe'`,
              intent.metadata.dcb_attempt_id,
            );
        }
        if (attempt && !attempt.provider_session_id)
          fail(
            503,
            "This checkout is still being reconciled. Retry the Stripe event.",
          );
        if (attempt?.provider_session_id) {
          order = this.records.order(attempt.order_id);
          value = await this.provider.session(attempt.provider_session_id);
          this.validateSession(order, attempt, value);
          if (
            value.payment_intent !== pi ||
            state.id !== object.id ||
            // Refund objects omit livemode. The signed event and authoritative
            // Checkout Session enforce mode; disputes still require their field.
            ((resource === "disputes" || state.livemode !== undefined) &&
              state.livemode !== this.provider.liveMode) ||
            state.currency !== order.currency ||
            !Number.isInteger(state.amount) ||
            state.amount <= 0 ||
            state.amount > order.amount_minor
          )
            fail(409, "Stripe adjustment does not match this purchase.");
          if (resource === "refunds") {
            if (
              ![
                "pending",
                "requires_action",
                "succeeded",
                "failed",
                "canceled",
              ].includes(state.status)
            )
              fail(409, "Unexpected refund state.");
            refund = state;
          } else disputed = true;
        }
      }
    }
    if (!attempt && ignoreUnknown) return null;
    return this.repo.transaction(() => {
      if (
        this.repo.one(
          "SELECT 1 FROM billing_provider_events WHERE provider='stripe' AND provider_event_id=?",
          event.id,
        )
      )
        return { received: true, repeated: true };
      if (order && value) {
        order = this.records.order(order.id);
        this.applySession(order, attempt, value);
        if (
          event.type === "checkout.session.async_payment_failed" &&
          value.payment_status !== "paid" && value.payment_status !== "no_payment_required" &&
          !["paid", "partially_refunded", "refunded", "disputed"].includes(
            order.status,
          ) &&
          this.records.attempt(order.id)?.id === attempt.id
        ) {
          this.repo.run(
            `UPDATE ${this.tables.attempts} SET state='failed' WHERE id=? AND state<>'paid'`,
            attempt.id,
          );
          this.records.status(order.id, "failed");
        }
        if (refund) {
          this.repo.run(
            `INSERT INTO ${this.tables.refunds}(provider_refund_id,attempt_id,amount_minor,currency,status,updated_at) VALUES(?,?,?,?,?,?) ON CONFLICT(provider_refund_id)
            DO UPDATE SET status=excluded.status,updated_at=excluded.updated_at`,
            refund.id,
            attempt.id,
            refund.amount,
            refund.currency,
            refund.status,
            this.repo.now(),
          );
          if (order.quantity) this.records.reconcileItems(order.id);
          const amount = this.records.refundTotal(order.id);
          if (amount > order.amount_minor)
            fail(409, "Refund total exceeds the purchase.");
          if (amount >= order.amount_minor) {
            this.records.status(order.id, "refunded");
            this.records.revoke(order);
          } else if (amount > 0 && order.status !== "disputed")
            this.records.status(order.id, "partially_refunded");
        }
        if (disputed) {
          this.records.status(order.id, "disputed");
          this.records.revoke(order);
        }
      }
      this.repo.run(
        "INSERT INTO billing_provider_events VALUES('stripe',?,?,?,?)",
        event.id,
        event.type,
        hash(raw),
        this.repo.now(),
      );
      return { received: true };
    });
  }
  access(app, session, actor, target) {
    if (actor.guestId) {
      const card = this.repo.guestCard(actor.eventId, actor.guestId, target);
      if (!card) fail(404, "Your card could not be found.");
      return {
        active: !!this.records.entitlement("premium-card", target),
        card: this.repo.card(card),
      };
    }
    app.ownedEvent(session, target);
    const entitlement = this.records.entitlement("event-book", target);
    return {
      active: !!entitlement,
      orderId: entitlement
        ? this.repo.one(
            "SELECT order_id FROM billing_order_items WHERE id=?",
            entitlement.item_id,
          ).order_id
        : null,
    };
  }
  requireKeepsakeExport(event) {
    if (!this.payToKeep) return;
    if (!this.repo.flags().books)
      fail(409, "Keepsake exports are paused.");
    const closed = event.status !== "draft" && ["closed", "gift-only"].includes(
      windowFor({ ...event, status: "published" }, this.repo.clock()),
    );
    if (!closed)
      fail(409, "You can unlock downloads when cards close.", "book_not_final");
    if (!this.records.entitlement("event-book", event.id))
      fail(402, "Unlock your keepsake before downloading cards.", "keepsake_required");
  }
  book(app, session, actor, id) {
    const order = this.owned(actor, id);
    if (
      !actor.hostId ||
      order.product !== "event-book" ||
      !this.view(order).entitled
    )
      fail(403, "This digital edition needs a confirmed product purchase.");
    app.requireRecentAuthentication(session);
    const event = app.ownedEvent(session, order.event_id);
    this.requireKeepsakeExport(event);
    const current = app.book(session, order.event_id);
    const ids = this.repo.all(
      "SELECT card_id FROM book_snapshot_entries WHERE snapshot_id=? ORDER BY position",
      order.snapshot_id,
    );
    const entries = new Map(current.entries.map((entry) => [entry.id, entry]));
    this.repo.audit(
      session.host.id,
      "Private paid book export requested.",
      order.event_id,
    );
    return {
      event: {
        title: current.event.title,
        hosts: current.event.hosts,
        date: current.event.date,
        bookLayout: current.event.bookLayout,
      },
      entries: ids.map((row) => entries.get(row.card_id)).filter(Boolean),
      snapshot: this.view(order).snapshot,
      testMode: this.view(order).testMode,
    };
  }
  async inspectSetup(app, session) {
    app.requireOperator(session);
    return {
      ...(await inspectStripeSetup(this, [...supportedEvents])),
      paypal: this.inspectPayPalSetup(),
    };
  }
  inspectPayPalSetup() {
    return {
      configured: this.paypal.configured,
      environment: this.paypal.liveMode ? "live" : "sandbox",
      requiredEvents: [...paypalEvents],
      verifiedWebhookCount: this.repo.one(
        "SELECT count(*) AS n FROM billing_provider_events WHERE provider='paypal'",
      ).n,
      // Presence and signed receipts do not prove a successful merchant sale.
      merchantConfigured: !!this.paypal.merchantId,
      webhookRegistered: null,
      webhookRegistrationStatus: "verify_in_provider_dashboard",
    };
  }
  operator(app, session, input) {
    app.requireOperator(session);
    if (input) {
      keys(input, ["enabled"]);
      if (typeof input.enabled !== "boolean")
        fail(422, "Choose a checkout setting.");
      this.repo.transaction(() => {
        this.repo.run(
          "UPDATE runtime_settings SET value=? WHERE key='billing_enabled'",
          input.enabled ? "1" : "0",
        );
        this.repo.audit(
          session.host.id,
          "Product checkout " + (input.enabled ? "enabled." : "paused."),
        );
      });
    }
    return {
      configuration: this.configuration(),
      orders: this.repo
        .all(`SELECT o.id,o.status,o.created_at,i.product,coalesce(r.amount_minor,i.amount_minor) AS amount_minor,i.currency
      FROM billing_orders o JOIN billing_order_items i ON o.id=i.order_id LEFT JOIN billing_promotion_redemptions r ON r.event_order_id=o.id ORDER BY o.created_at DESC LIMIT 100`),
      totals: {
        paidMinor: this.repo.one(
          "SELECT coalesce(sum(coalesce(r.amount_minor,i.amount_minor)),0) AS amount FROM billing_order_items i JOIN billing_orders o ON o.id=i.order_id LEFT JOIN billing_promotion_redemptions r ON r.event_order_id=o.id WHERE o.status IN ('paid','partially_refunded','refunded','disputed')",
        ).amount,
        refundedMinor: this.repo.one(
          `SELECT coalesce(sum(amount_minor),0) AS amount FROM ${this.tables.refunds} WHERE status='succeeded'`,
        ).amount,
      },
      testMode: this.configuration().testMode,
    };
  }
}
