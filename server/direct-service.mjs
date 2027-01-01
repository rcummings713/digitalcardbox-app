import {bulkOptions,bulkReady,reserveEmail,finishEmail,unsubscribeMail} from "./send-limits.mjs";
import { normalizePhone } from "../src/modules/contacts/phone.ts";
import { drain, pace, reserveSms, smsText, nextDelivery } from "./delivery.mjs";
import { requireEdition } from "./designer-studio.mjs";
import {
  randomUUID,
  randomInt,
  createHmac,
  timingSafeEqual,
} from "node:crypto";
import { secret, hash } from "./domain/identity.mjs";
import { checkCardText, checkTextLimit, fail, keys, text } from "./domain/events.mjs";
import { textLimits } from "../src/modules/limits.ts";
import { consume } from "./media-service.mjs";
import {
  validateDesign,
  storedCardDesign,
  cardDesignWithNote,
} from "../src/modules/design/contracts.ts";
import { SmsProvider } from "./sms-provider.mjs";
import { emailReady, sendEmail } from "./email-provider.mjs";
import { cashAppWebsite } from "../src/modules/gifts/public.ts";
import { fictionalIdentifier, providerRoute } from "../src/modules/gifts/routing.ts";
export function usPhone(value) {
  const {phone} = normalizePhone(String(value || ""));
  if(!phone) fail(422,"Enter a valid US mobile number.","sms_destination_unsupported");
  return phone;
}
function name(value, label) {
  const s = text(value, label, 120);
  if (/[\r\n<>]|https?:|www\./i.test(s))
    fail(422, "Enter a name without links or line breaks.");
  return s;
}
function email(value) {
  const s = text(value, "email address", 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s))
    fail(422, "Enter a valid email address.");
  return s;
}
const fakePhone = (v) => /^\+1\d{3}55501\d{2}$/.test(v);
export class DirectService {
  constructor(repo, { dailySessionLimit = 30, bulk = bulkOptions(), sms = {}, emailDelivery = { mode: "off" }, billing, studio, wake = async () => {} } = {}) {
    Object.assign(this, { repo, bulk, dailySessionLimit, billing, studio, wake, emailDelivery });
    this.sms = new SmsProvider(sms);
  }
  digest(kind, value) {
    return createHmac("sha256", this.repo.key)
      .update("direct:" + kind + ":" + value)
      .digest("hex");
  }
  enabled(key = "direct_cards_enabled") {
    return (
      this.repo.one("SELECT value FROM runtime_settings WHERE key=?", key)
        ?.value === "1"
    );
  }
  configuration() {
    return {
      available: this.enabled(),
      smsMode: this.sms.mode,
      emailMode: this.emailDelivery.mode,
      testEmailOnly: !!this.emailDelivery.testRecipientsOnly,
      emailReady: emailReady(this.emailDelivery.mode, this.emailDelivery.key, this.emailDelivery.from) && (this.emailDelivery.mode === "outbox" || !!this.emailDelivery.publicOrigin),
      smsReady: this.enabled("direct_sms_enabled") && this.sms.configured,
      premiumReady: !!this.billing?.configuration().premiumCards,
      paymentProviders: this.billing?.configuration().productProviders["premium-card"] || {stripe: false, paypal: false},
      paymentMethods: this.billing?.configuration().methods || [],
      premiumPriceMinor: this.billing?.cardPriceMinor || 499,
      paidCollection: (this.billing?.cardPriceMinor || 499) <= 299,
      testMode: this.billing?.configuration().testMode !== false,
    };
  }
  requireAvailable() {
    if (!this.enabled())
      fail(
        503,
        "Standalone cards are paused. Your received cards remain available.",
      );
  }
  session(token) {
    return (
      token &&
      this.repo.one(
        "SELECT * FROM direct_sessions WHERE token_hash=? AND expires_at>?",
        hash(token),
        this.repo.now(),
      )
    );
  }
  requireSession(token, csrf, write = false) {
    const s = this.session(token);
    if (!s)
      fail(
        401,
        "Reopen your card receipt or start a new card.",
        "direct_session_required",
      );
    if (write && csrf !== s.csrf_token)
      fail(403, "Refresh this page before continuing.", "csrf_failed");
    return s;
  }
  start(token, ip) {
    let s = this.session(token);
    if (s) return { ...this.sessionView(s) };
    this.requireAvailable();
    return this.newSession(ip);
  }
  newSession(ip, cardId = null) {
    return this.repo.transaction(() => {
      this.quota("sessions:ip:" + this.digest("ip", ip), this.dailySessionLimit);
      if (
        this.repo.one(
          "SELECT count(*) AS n FROM direct_sessions WHERE expires_at>?",
          this.repo.now(),
        ).n >= 5000
      )
        fail(429, "The card service is busy. Try again shortly.");
      const token = secret(),
        id = randomUUID();
      this.repo.run(
        "INSERT INTO direct_sessions(id,token_hash,csrf_token,created_at,expires_at,restricted_card_id) VALUES(?,?,?,?,?,?)",
        id,
        hash(token),
        secret(),
        this.repo.now(),
        new Date(this.repo.clock().getTime() + 7 * 86400000).toISOString(),
        cardId,
      );
      return { cookieToken: token, ...this.sessionView(this.session(token)) };
    });
  }
  quota(key, limit) {
    consume(this.repo, "direct:" + key, this.repo.now().slice(0, 10), limit);
  }
  isVerified(s, channel = "sms") {
    const verifiedAt = channel === "email" ? s.email_verified_at : s.verified_at;
    const age = this.repo.clock() - new Date(verifiedAt);
    return !!verifiedAt && age >= 0 && age < 86400000;
  }
  senderHash(s, channel = "sms") {
    return channel === "email" ? s.email_hash : s.phone_hash;
  }
  verifySender(s, c) {
    const channel = c.delivery_channel || "sms";
    const sender = JSON.parse(this.repo.decrypt(c.sender_ciphertext));
    if (!this.isVerified(s, channel) || this.senderHash(s, channel) !== this.digest(channel === "email" ? "email" : "phone", channel === "email" ? sender.email : sender.phone))
      fail(403, channel === "email" ? "Verify the original sender email." : "Verify the original sender mobile number.", channel === "email" ? "email_verification_required" : "phone_verification_required");
    return sender;
  }
  own(s, id) {
    const c = this.repo.one("SELECT * FROM direct_cards WHERE id=?", id);
    if (
      !c ||
      this.repo.one("SELECT 1 FROM billing_cart_order_items WHERE card_id=?",id) ||
      (s.restricted_card_id
        ? s.restricted_card_id !== id
        : c.session_id !== s.id)
    )
      fail(404, "Card not found.");
    return c;
  }
  actor(s, c) {
    return { sessionId: s.id, directSessionId: c.session_id, directCardId: c.id };
  }
  sessionView(s) {
    const rows = s.restricted_card_id
      ? this.repo.all(
          "SELECT * FROM direct_cards WHERE id=?",
          s.restricted_card_id,
        )
      : this.repo.all(
          "SELECT * FROM direct_cards WHERE session_id=? AND NOT EXISTS(SELECT 1 FROM billing_cart_order_items i WHERE i.card_id=direct_cards.id) ORDER BY created_at DESC,rowid DESC LIMIT 20",
          s.id,
        );
    return {
      csrfToken: s.csrf_token,
      verifiedPhone: this.isVerified(s)
        ? this.repo.decrypt(s.phone_ciphertext)
        : null,
      verifiedEmail: this.isVerified(s, "email") ? this.repo.decrypt(s.email_ciphertext) : null,
      cards: rows.map((c) => this.view(c)),
      configuration: this.configuration(),
      restricted: !!s.restricted_card_id,
    };
  }
  requireSmsDestination(phone) {
    if (!this.sms.allowsDestination(phone))
      fail(422, "Enter a US mobile number for text delivery.", "sms_destination_unsupported");
  }
  async requestCode(s, input, ip) {
    keys(input, ["phone", "smsConsent"]);
    this.requireAvailable();
    if (!this.configuration().smsReady)
      fail(
        503,
        "Text messaging needs the site owner’s SMS setup.",
        "sms_unavailable",
      );
    if (input.smsConsent !== true)
      fail(422, "Confirm that we may send your verification text.");
    const phone = usPhone(input.phone);
    this.requireSmsDestination(phone);
    if (
      this.sms.mode === "outbox" &&
      this.sms.testRecipientsOnly &&
      !fakePhone(phone)
    )
      fail(
        422,
        "In the DEV text preview, use a reserved 555-0100 to 555-0199 test number.",
      );
    if (
      s.restricted_card_id &&
      phone !==
        JSON.parse(
          this.repo.decrypt(
            this.own(s, s.restricted_card_id).sender_ciphertext,
          ),
        ).phone
    )
      fail(422, "Verify the sender number on this receipt.");
    const ph = this.digest("phone", phone);
    if (this.suppressed(ph))
      fail(
        409,
        "Text messages are disabled for this number. Reply START to our number to resume.",
      );
    const id = this.repo.transaction(() => {
      this.quota("otp:phone:" + ph, 3);
      this.quota("otp:ip:" + this.digest("ip", ip), 10);
      const last = this.repo.one(
        "SELECT created_at FROM direct_verifications WHERE session_id=? ORDER BY created_at DESC LIMIT 1",
        s.id,
      );
      if (last && this.repo.clock() - new Date(last.created_at) < 60000)
        fail(429, "Wait one minute before requesting another code.");
      const id = randomUUID(),
        code = String(randomInt(100000, 1000000));
      this.repo.run(
        "INSERT INTO direct_verifications(id,session_id,phone_hash,phone_ciphertext,code_hash,code_ciphertext,expires_at,consent_at,created_at) VALUES(?,?,?,?,?,?,?,?,?)",
        id,
        s.id,
        ph,
        this.repo.encrypt(phone),
        this.digest("code", id + ":" + code),
        this.repo.encrypt(code),
        new Date(this.repo.clock().getTime() + 600000).toISOString(),
        this.repo.now(),
        this.repo.now(),
      );
      this.queue(s.id, null, id, "verification");
      return id;
    });
    await this.wake();
    await this.flushSms();
    return {
      challengeId: id,
      expiresInSeconds: 600,
      deliveryState: this.repo.one(
        "SELECT state FROM direct_sms_outbox WHERE verification_id=?",
        id,
      )?.state,
    };
  }
  verifyCode(s, input) {
    keys(input, ["challengeId", "code"]);
    if (!/^\d{6}$/.test(input.code || ""))
      fail(422, "Enter the six-digit code.");
    const result = this.repo.transaction(() => {
      const r = this.repo.one(
        "SELECT * FROM direct_verifications WHERE id=? AND session_id=?",
        input.challengeId,
        s.id,
      );
      if (!r || r.expires_at <= this.repo.now() || r.attempts >= 5 || r.used_at)
        return false;
      const a = Buffer.from(r.code_hash),
        b = Buffer.from(this.digest("code", r.id + ":" + input.code));
      if (!timingSafeEqual(a, b)) {
        this.repo.run(
          "UPDATE direct_verifications SET attempts=attempts+1 WHERE id=?",
          r.id,
        );
        return false;
      }
      this.repo.run(
        "UPDATE direct_verifications SET used_at=?,code_ciphertext=? WHERE id=?",
        this.repo.now(),
        this.repo.encrypt("used"),
        r.id,
      );
      this.repo.run(
        "UPDATE direct_sessions SET phone_hash=?,phone_ciphertext=?,verified_at=? WHERE id=?",
        r.phone_hash,
        r.phone_ciphertext,
        this.repo.now(),
        s.id,
      );
      return true;
    });
    if (!result)
      fail(
        422,
        "That code is incorrect, expired or already used.",
        "invalid_verification",
      );
    return this.sessionView(
      this.repo.one("SELECT * FROM direct_sessions WHERE id=?", s.id),
    );
  }
  async requestEmailCode(s, input, ip) {
    keys(input, ["email", "emailConsent"]);
    this.requireAvailable();
    if (!this.configuration().emailReady) fail(503, "Email delivery is unavailable.", "email_unavailable");
    if (input.emailConsent !== true) fail(422, "Confirm that we may email your verification code.");
    const address = email(input.email);
    if (this.emailDelivery.testRecipientsOnly && !address.endsWith(".test")) fail(422, "Use a fictional .test email in this preview.");
    if (s.restricted_card_id) {
      const c = this.own(s, s.restricted_card_id);
      const sender = JSON.parse(this.repo.decrypt(c.sender_ciphertext));
      if (c.delivery_channel !== "email" || sender.email !== address) fail(422, "Verify the sender email on this receipt.");
    }
    const digest = this.digest("email", address);
    const id = this.repo.transaction(() => {
      this.quota("otp:email:" + digest, 3);
      this.quota("otp:ip:" + this.digest("ip", ip), 10);
      const last = this.repo.one("SELECT created_at FROM direct_email_verifications WHERE session_id=? ORDER BY created_at DESC LIMIT 1", s.id);
      if (last && this.repo.clock() - new Date(last.created_at) < 60000) fail(429, "Wait one minute before requesting another code.");
      const id = randomUUID(), code = String(randomInt(100000, 1000000));
      this.repo.run("INSERT INTO direct_email_verifications(id,session_id,email_hash,email_ciphertext,code_hash,code_ciphertext,expires_at,consent_at,created_at) VALUES(?,?,?,?,?,?,?,?,?)",
        id, s.id, digest, this.repo.encrypt(address), this.digest("email-code", id + ":" + code), this.repo.encrypt(code), new Date(this.repo.clock().getTime() + 600000).toISOString(), this.repo.now(), this.repo.now());
      this.queueEmail(s.id, null, id, "verification");
      return id;
    });
    await this.wake();
    await this.flushEmail();
    return { challengeId: id, expiresInSeconds: 600, deliveryState: this.repo.one("SELECT state FROM direct_email_outbox WHERE verification_id=?", id)?.state };
  }
  verifyEmailCode(s, input) {
    keys(input, ["challengeId", "code"]);
    if (!/^\d{6}$/.test(input.code || "")) fail(422, "Enter the six-digit code.");
    const result = this.repo.transaction(() => {
      const row = this.repo.one("SELECT * FROM direct_email_verifications WHERE id=? AND session_id=?", input.challengeId, s.id);
      if (!row || row.expires_at <= this.repo.now() || row.attempts >= 5 || row.used_at) return false;
      if (!timingSafeEqual(Buffer.from(row.code_hash), Buffer.from(this.digest("email-code", row.id + ":" + input.code)))) {
        this.repo.run("UPDATE direct_email_verifications SET attempts=attempts+1 WHERE id=?", row.id);
        return false;
      }
      this.repo.run("UPDATE direct_email_verifications SET used_at=?,code_ciphertext=? WHERE id=?", this.repo.now(), this.repo.encrypt("used"), row.id);
      this.repo.run("UPDATE direct_sessions SET email_hash=?,email_ciphertext=?,email_verified_at=? WHERE id=?", row.email_hash, row.email_ciphertext, this.repo.now(), s.id);
      return true;
    });
    if (!result) fail(422, "That code is incorrect, expired or already used.", "invalid_verification");
    return this.sessionView(this.repo.one("SELECT * FROM direct_sessions WHERE id=?", s.id));
  }
  validate(input, s) {
    keys(input, [
      "requestKey",
      "sender",
      "recipient",
      "design",
      "gift",
      "privacyConsent",
      "personalDelivery",
      "deliveryChannel",
    ]);
    if (!/^[A-Za-z0-9_-]{8,80}$/.test(input.requestKey || ""))
      fail(422, "Use a valid card request reference.");
    const channel = input.deliveryChannel ?? "sms";
    if (!["sms", "email"].includes(channel)) fail(422, "Choose email or text delivery.");
    if (!this.isVerified(s, channel)) fail(403, channel === "email" ? "Verify your own email before sending." : "Verify your own mobile number before sending.", channel === "email" ? "email_verification_required" : "phone_verification_required");
    if (input.privacyConsent !== true || input.personalDelivery !== true)
      fail(422, "Confirm the privacy notice and personal card delivery.");
    keys(input.sender, ["name", "email"]);
    keys(input.recipient, channel === "email" ? ["name", "email"] : ["name", "phone"]);
    const sender = {
        name: name(input.sender.name, "your name"),
        email: email(input.sender.email),
        phone: channel === "sms" ? this.repo.decrypt(s.phone_ciphertext) : "",
      },
      recipient = {
        name: name(input.recipient.name, "recipient name"),
        ...(channel === "email" ? { email: email(input.recipient.email), phone: "" } : { phone: usPhone(input.recipient.phone) }),
      };
    if (channel === "sms") {
      this.requireSmsDestination(sender.phone);
      this.requireSmsDestination(recipient.phone);
    }
    if (channel === "email" && this.senderHash(s, "email") !== this.digest("email", sender.email)) fail(403, "Verify the email address used for your receipt.", "email_verification_required");
    if (channel === "email" && this.emailDelivery.testRecipientsOnly && !recipient.email.endsWith(".test")) fail(422, "Use a fictional .test email in this preview.");
    if (
      channel === "sms" && this.sms.mode === "outbox" &&
      this.sms.testRecipientsOnly &&
      !fakePhone(recipient.phone)
    )
      fail(
        422,
        "In the DEV text preview, use a reserved 555-0100 to 555-0199 recipient number.",
      );
    const design = validateDesign(input.design);
    if ((this.billing?.cardPriceMinor || 499) <= 299) design.premiumEdition = "gilded";
    if (design.kind !== "card") fail(422, "Choose a greeting card.");
    if (design.gif && !this.repo.flags().gifs)
      fail(409, "This animation is temporarily unavailable.");
    const note = design.blocks.find((b) => b.id === "message")?.text;
    if (!note?.trim()) fail(422, "Write a personal message before continuing.");
    const gift=this.validateGift(input.gift,recipient);
    return { sender, recipient, design, note, gift, ...(channel === "email" ? { channel } : {}) };
  }
  validateGift(value,recipient){
    let gift = null;
    if (value) {
      if (!this.repo.flags().gifts)
        fail(409, "External gift choices are paused.");
      keys(value, ["service", "kind", "identifier", "amountMinor"]);
      const g = value;
      if (
        !["Cash App", "Venmo", "Zelle", "PayPal"].includes(g.service) ||
        !["phone", "handle", "email"].includes(g.kind) ||
        !Number.isSafeInteger(g.amountMinor) ||
        g.amountMinor < 100 ||
        g.amountMinor > 1000000
      )
        fail(
          422,
          "Choose a supported gift service and an amount from $1 to $10,000.",
        );
      let identifier;
      if (g.kind === "phone" && g.service !== "PayPal") {
        identifier = usPhone(g.identifier);
        if (recipient && identifier !== recipient.phone)
          fail(
            422,
            "Use the recipient’s mobile number or explicitly choose a payment handle/email.",
          );
      } else if (g.kind === "email" && g.service === "Zelle")
        identifier = email(g.identifier);
      else if (
        g.kind === "handle" &&
        g.service === "Cash App" &&
        /^\$?[A-Za-z][A-Za-z0-9]{0,19}$/.test(g.identifier || "")
      )
        identifier = "$" + g.identifier.replace(/^\$/, "");
      else if (
        g.kind === "handle" &&
        g.service === "Venmo" &&
        /^@?[A-Za-z0-9][A-Za-z0-9_-]{4,29}$/.test(g.identifier || "")
      )
        identifier = g.identifier.replace(/^@/, "");
      else if (g.kind === "handle" && g.service === "PayPal" && /^[A-Za-z0-9]{1,20}$/.test(g.identifier || ""))
        identifier = g.identifier;
      else
        fail(
          422,
          "Use a Cash App/Venmo handle, a PayPal.Me handle, or an enrolled phone/email for Zelle.",
        );
      gift = {
        service: g.service,
        kind: g.kind,
        identifier,
        amountMinor: g.amountMinor,
      };
    }
    return gift;
  }
  create(s, input, studioToken) {
    this.requireAvailable();
    if (s.restricted_card_id)
      fail(403, "Start a new sender session for another card.");
    const v = this.validate(input, s);
    const digest = this.digest("request", JSON.stringify(v));
    return this.repo.transaction(() => {
      const old = this.repo.one(
        "SELECT * FROM direct_cards WHERE session_id=? AND request_key=?",
        s.id,
        input.requestKey,
      );
      if (old) {
        if (old.request_digest !== digest)
          fail(409, "This reference belongs to a different card.");
        return this.view(old);
      }
      requireEdition(this.repo, v.design);
      checkTextLimit(v.sender.name, "your name", textLimits.sender);
      checkTextLimit(v.recipient.name, "the recipient name", textLimits.recipient);
      checkCardText(v.design);
      this.quota("cards:sender:" + this.senderHash(s, v.channel), 20);
      this.quota("cards:all", 200);
      const id = this.insertDraft(s,v,input.requestKey,digest);
      this.studio?.claimDirectArtwork(v.design, id, studioToken);
      return this.view(
        this.repo.one("SELECT * FROM direct_cards WHERE id=?", id),
      );
    });
  }
  insertDraft(s,v,key,digest) {
      const id = randomUUID(),
        toToken = secret(),
        receipt = secret();
      this.repo.run(
        `INSERT INTO direct_cards(id,session_id,request_key,request_digest,sender_ciphertext,recipient_ciphertext,note_ciphertext,design_ciphertext,gift_ciphertext,sender_phone_hash,sender_email_hash,recipient_phone_hash,recipient_token_hash,recipient_token_ciphertext,receipt_token_hash,receipt_token_ciphertext,status,created_at,consent_at,delivery_channel,recipient_email_hash) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'draft',?,?,?,?)`,
        id,
        s.id,
        key,
        digest,
        this.repo.encrypt(JSON.stringify(v.sender)),
        this.repo.encrypt(JSON.stringify(v.recipient)),
        this.repo.encrypt(v.note),
        this.repo.encrypt(JSON.stringify(storedCardDesign(v.design))),
        v.gift ? this.repo.encrypt(JSON.stringify(v.gift)) : null,
        !v.sender.phone || v.channel === "email" ? "" : this.digest("phone", v.sender.phone),
        this.digest("email", v.sender.email),
        v.channel === "email" ? "" : this.digest("phone", v.recipient.phone),
        hash(toToken),
        this.repo.encrypt(toToken),
        hash(receipt),
        this.repo.encrypt(receipt),
        this.repo.now(),
        this.repo.now(),
        v.channel || "sms",
        v.channel === "email" ? this.digest("email", v.recipient.email) : null,
      );
      return id;
  }
  design(c) {
    return cardDesignWithNote(
      JSON.parse(this.repo.decrypt(c.design_ciphertext)),
      this.repo.decrypt(c.note_ciphertext),
    );
  }
  gift(c) {
    return c.gift_ciphertext
      ? JSON.parse(this.repo.decrypt(c.gift_ciphertext))
      : null;
  }
  view(c) {
    return {
      id: c.id,
      sender: JSON.parse(this.repo.decrypt(c.sender_ciphertext)),
      recipient: JSON.parse(this.repo.decrypt(c.recipient_ciphertext)),
      note: this.repo.decrypt(c.note_ciphertext),
      design: this.design(c),
      gift: this.gift(c),
      giftRevision: c.gift_revision,
      giftReviewed: !!c.gift_reviewed_at,
      giftHandoffAt: c.gift_handoff_at,
      status: c.status,
      createdAt: c.created_at,
      sentAt: c.sent_at,
      receiptPath: "/sent/" + this.repo.decrypt(c.receipt_token_ciphertext),
      cardPath:
        c.status === "sent"
          ? "/card/" + this.repo.decrypt(c.recipient_token_ciphertext)
          : null,
      order: this.billing?.orderForCard(c.id) || null,
      deliveryChannel: c.delivery_channel || "sms",
      texts: c.delivery_channel === "email" ? this.repo.all("SELECT kind,state,error_code AS errorCode FROM direct_email_outbox WHERE card_id=? ORDER BY created_at", c.id) : this.repo.all("SELECT kind,state,error_code AS errorCode FROM direct_sms_outbox WHERE card_id=? ORDER BY created_at", c.id),
      refundRequestedAt: c.refund_requested_at,
    };
  }
  reviewGift(s, id, input) {
    keys(input, ["revision", "confirmed"]);
    return this.repo.transaction(() => {
      const c = this.own(s, id);
      if (
        c.status !== "draft" ||
        !c.gift_ciphertext ||
        input.confirmed !== true ||
        input.revision !== c.gift_revision
      )
        fail(
          409,
          "Review the current recipient and service before continuing.",
        );
      this.repo.run(
        "UPDATE direct_cards SET gift_reviewed_at=? WHERE id=?",
        this.repo.now(),
        id,
      );
      return this.view(this.own(s, id));
    });
  }
  handoff(s, id, input) {
    keys(input, ["revision"]);
    this.requireAvailable();
    return this.repo.transaction(() => {
      const c = this.own(s, id),
        g = this.gift(c);
      if (
        !this.repo.flags().gifts ||
        !g ||
        !c.gift_reviewed_at ||
        input.revision !== c.gift_revision ||
        c.status !== "draft"
      )
        fail(
          409,
          "Review this gift recipient again before opening the service.",
        );
      const fictional =
        (c.delivery_channel === "email" ? this.emailDelivery.mode === "outbox" : this.sms.mode === "outbox") ||
        fakePhone(
          JSON.parse(this.repo.decrypt(c.recipient_ciphertext)).phone,
        ) ||
        (g.kind === "phone"
          ? fakePhone(g.identifier)
          : fictionalIdentifier(g.identifier));
      let url =
        g.service === "Cash App"
          ? cashAppWebsite
          : g.service === "Venmo"
            ? "https://venmo.com/"
            : "https://www.zelle.com/get-started";
      if (g.kind === "handle" && g.service === "Cash App")
        url = providerRoute({ service: g.service, identifier: g.identifier });
      if (g.kind === "handle" && g.service === "Venmo")
        url = "https://venmo.com/u/" + encodeURIComponent(g.identifier);
      if (g.kind === "handle" && g.service === "PayPal")
        url = "https://paypal.me/" + encodeURIComponent(g.identifier);
      this.repo.run(
        "UPDATE direct_cards SET gift_handoff_at=coalesce(gift_handoff_at,?) WHERE id=?",
        this.repo.now(),
        id,
      );
      return {
        service: g.service,
        identifier: g.identifier,
        amountMinor: g.amountMinor,
        fictional,
        url: fictional ? null : url,
        requiresRecipientSearch: g.kind !== "handle",
        status: "unconfirmed",
      };
    });
  }
  // Account history never grants receipt, payment, recipient-link or guest access.
  linkHistory(host, token, input) {
    keys(input, ["receipt"]);
    const emailHash = this.digest("email", host.email.trim().toLowerCase());
    if (input.receipt !== undefined) {
      if (typeof input.receipt !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(input.receipt))
        fail(422, "Use your private sender receipt.");
      return this.repo.transaction(() => {
        const card = this.repo.one(
          "SELECT id FROM direct_cards WHERE receipt_token_hash=? AND sender_email_hash=? AND status='sent' AND (sender_account_id IS NULL OR sender_account_id=?)",
          hash(input.receipt), emailHash, host.id,
        );
        if (!card) fail(404, "This receipt cannot be added to this account.");
        this.repo.run("UPDATE direct_cards SET sender_account_id=? WHERE id=? AND sender_account_id IS NULL", host.id, card.id);
        return { linked: true };
      });
    }
    // A recipient link, recovered receipt or email match alone cannot claim a session.
    const sender = this.session(token);
    if (sender && !sender.restricted_card_id)
      this.repo.run(
        "UPDATE direct_cards SET sender_account_id=? WHERE session_id=? AND sender_email_hash=? AND status='sent' AND sender_account_id IS NULL",
        host.id, sender.id, emailHash,
      );
    return { synced: true };
  }
  history(hostId, before) {
    const cursor = before && this.repo.one(
      "SELECT sent_at,id FROM direct_cards WHERE sender_account_id=? AND id=? AND sent_at IS NOT NULL", hostId, before,
    );
    if (before && !cursor) fail(422, "Refresh your sent cards.");
    const rows = this.repo.all(
      `SELECT id,sent_at,recipient_ciphertext FROM direct_cards WHERE sender_account_id=? AND status='sent'
       ${cursor ? "AND (sent_at,id)<(?,?)" : ""} ORDER BY sent_at DESC,id DESC LIMIT 21`,
      hostId, ...(cursor ? [cursor.sent_at, cursor.id] : []),
    );
    return {
      cards: rows.slice(0, 20).map(row => ({
        id: row.id, sentAt: row.sent_at,
        recipientName: JSON.parse(this.repo.decrypt(row.recipient_ciphertext)).name,
      })),
      next: rows.length > 20 ? rows[19].id : null,
    };
  }
  historyRecord(hostId, id) {
    const card = this.repo.one(
      "SELECT * FROM direct_cards WHERE sender_account_id=? AND id=? AND status='sent'", hostId, id,
    );
    if (!card) fail(404, "This sent card is unavailable.");
    return card;
  }
  historyCard(hostId, id) {
    const card = this.historyRecord(hostId, id);
    const design = this.design(card);
    if (design.premiumEdition && !this.billing.premiumCardStatus(id)) design.premiumEdition = undefined;
    return {
      senderName: JSON.parse(this.repo.decrypt(card.sender_ciphertext)).name,
      design,
      artUrl: design.artId ? "/api/direct/history/" + id + "/art" : undefined,
    };
  }
  historyArt(hostId, id) {
    const card = this.historyRecord(hostId, id);
    return this.studio.directArtwork(card.id);
  }
  async send(s, id, input, senderAccountId = null) {
    keys(input, ["confirmed"]);
    this.requireAvailable();
    let card;
    this.repo.transaction(() => {
      const c = this.own(s, id);
      if (c.status === "sent") {
        card = this.view(c);
        return;
      }
      if (c.status !== "draft" || input.confirmed !== true)
        fail(409, "Review your card before sending.");
      const channel = c.delivery_channel || "sms";
      const config = this.configuration();
      if (channel === "email" ? !config.emailReady : !config.smsReady)
        fail(503, channel === "email" ? "Email delivery is unavailable." : "Text delivery is not configured.", channel === "email" ? "email_unavailable" : "sms_unavailable");
      const sender = this.verifySender(s, c);
      if (channel === "sms" && this.sms.mode === "twilio") {
        this.requireSmsDestination(sender.phone);
        this.requireSmsDestination(
          JSON.parse(this.repo.decrypt(c.recipient_ciphertext)).phone,
        );
      }
      if (channel === "email" ? this.emailSuppressed(c.recipient_email_hash) : this.suppressed(c.recipient_phone_hash))
        fail(409, "The recipient has opted out of personal card messages.");
      const d = this.design(c);
      if (d.premiumEdition && !this.billing.premiumCardStatus(c.id))
        fail(
          402,
          "Complete your premium-card purchase before sending.",
          "premium_payment_required",
        );
      if (this.gift(c) && !c.gift_reviewed_at)
        fail(409, "Review the gift recipient before sending.");
      this.quota("send:recipient:" + (channel === "email" ? c.recipient_email_hash : c.recipient_phone_hash), 3);
      this.quota("send:sender:" + this.senderHash(s, channel), 10);
      this.repo.run(
        "UPDATE direct_cards SET status='sent',sent_at=? WHERE id=?",
        this.repo.now(),
        id,
      );
      if (senderAccountId && !s.restricted_card_id)
        this.repo.run("UPDATE direct_cards SET sender_account_id=? WHERE id=? AND sender_account_id IS NULL", senderAccountId, id);
      this.queue(c.session_id, id, null, "recipient");
      this.queue(c.session_id, id, null, "receipt");
      card = this.view(this.own(s, id));
    });
    await this.wake();
    await this.flushDelivery();
    return this.view(this.own(s, id));
  }
  corporateCard(cardId) {
    const row=this.repo.one("SELECT c.campaign_ciphertext,i.id,i.acknowledged_at FROM billing_cart_order_items i JOIN billing_cart_orders o ON i.order_id=o.id JOIN direct_carts c ON c.id=o.cart_id WHERE i.card_id=? AND c.campaign_ciphertext IS NOT NULL",cardId);
    if (!row) return null;
    const campaign=JSON.parse(this.repo.decrypt(row.campaign_ciphertext));
    if(campaign.scheduledAt>this.repo.now())fail(404,"This card is unavailable.");
    return {...row,campaign};
  }
  acknowledge(token,input){
    keys(input,["actionToken"]);
    if(input.actionToken!==this.digest("recipient-action",token))fail(403,"Open the original card.");
    const row=this.repo.one("SELECT id FROM direct_cards WHERE recipient_token_hash=? AND status='sent'",hash(token));
    const item=row&&this.corporateCard(row.id);
    if(!item)fail(404,"This card is unavailable.");
    this.repo.run("UPDATE billing_cart_order_items SET acknowledged_at=coalesce(acknowledged_at,?) WHERE id=?",this.repo.now(),item.id);
    return {acknowledged:true};
  }
  received(token) {
    const c = this.repo.one(
      "SELECT * FROM direct_cards WHERE recipient_token_hash=? AND status='sent'",
      hash(token),
    );
    if (!c) fail(404, "This private card is unavailable.");
    let design = this.design(c);
    if (!this.billing.premiumCardStatus(c.id))
      design = { ...design, premiumEdition: undefined };
    const g = this.gift(c);
    const item=this.corporateCard(c.id);
    const campaign=item?.campaign;
    return {
      ...(campaign?{company:{name:campaign.company,logo:campaign.logo,acknowledged:!!item.acknowledged_at}}:{}),
      senderName: JSON.parse(this.repo.decrypt(c.sender_ciphertext)).name,
      recipientName: JSON.parse(this.repo.decrypt(c.recipient_ciphertext)).name,
      deliveryChannel: c.delivery_channel || "sms",
      design,
      sentAt: c.sent_at,
      gift: g
        ? {
            service: g.service,
            amountMinor: g.amountMinor,
            status: "unconfirmed",
          }
        : null,
      actionToken: this.digest("recipient-action", token),
      artUrl: design.artId
        ? "/api/direct/received/" + token + "/art"
        : undefined,
    };
  }
  receiveArt(token) {
    const c = this.repo.one(
      "SELECT id FROM direct_cards WHERE recipient_token_hash=? AND status='sent'",
      hash(token),
    );
    if (!c) fail(404, "Card not found.");
    return this.studio.directArtwork(c.id);
  }
  receipt(token, ip, existing) {
    const c = this.repo.one(
      "SELECT * FROM direct_cards WHERE receipt_token_hash=?",
      hash(token),
    );
    if (!c) fail(404, "Receipt not found.");
    if (
      existing &&
      (existing.restricted_card_id === c.id ||
        (!existing.restricted_card_id && existing.id === c.session_id))
    )
      return this.sessionView(existing);
    return this.newSession(ip, c.id);
  }
  revoke(s, id) {
    const c = this.own(s, id);
    this.repo.transaction(() => {
      this.repo.run("UPDATE direct_cards SET status='revoked' WHERE id=?", id);
      this.repo.run(
        "UPDATE direct_sms_outbox SET state='suppressed',updated_at=? WHERE card_id=? AND kind='recipient' AND state='pending'",
        this.repo.now(),
        id,
      );
      this.repo.run("UPDATE direct_email_outbox SET state='suppressed',updated_at=? WHERE card_id=? AND kind='recipient' AND state='pending'", this.repo.now(), id);
    });
    return this.view(this.own(s, id));
  }
  refundRequest(s, id, input) {
    keys(input, ["reason"]);
    const c = this.own(s, id),
      order = this.billing.orderForCard(c.id);
    if (!order || order.amountMinor <= 0 || !["paid", "partially_refunded"].includes(order.status))
      fail(409, "There is no refundable premium purchase on this card.");
    const reason =
      typeof input.reason === "string" ? input.reason.trim().slice(0, 500) : "";
    this.repo.run(
      "UPDATE direct_cards SET refund_requested_at=coalesce(refund_requested_at,?),refund_reason_ciphertext=? WHERE id=?",
      this.repo.now(),
      this.repo.encrypt(reason),
      id,
    );
    return this.view(this.own(s, id));
  }
  suppressed(phoneHash) {
    return !!this.repo.one(
      "SELECT 1 FROM direct_sms_suppressions WHERE phone_hash=?",
      phoneHash,
    );
  }
  suppress(phoneHash) {
    this.repo.run(
      "INSERT INTO direct_sms_suppressions VALUES(?,?) ON CONFLICT(phone_hash) DO NOTHING",
      phoneHash,
      this.repo.now(),
    );
    this.repo.run(
      "UPDATE direct_sms_outbox SET state='suppressed',updated_at=? WHERE state='pending' AND kind='recipient' AND card_id IN(SELECT id FROM direct_cards WHERE recipient_phone_hash=?)",
      this.repo.now(),
      phoneHash,
    );
  }
  recipientOptOut(token, input) {
    keys(input, ["actionToken"]);
    const c = this.repo.one(
      "SELECT * FROM direct_cards WHERE recipient_token_hash=? AND status='sent'",
      hash(token),
    );
    if (!c || input.actionToken !== this.digest("recipient-action", token))
      fail(404, "Card not found.");
    this.repo.transaction(() => {
      if (c.delivery_channel === "email") this.suppressEmail(c.recipient_email_hash);
      else this.suppress(c.recipient_phone_hash);
    });
    return { unsubscribed: true };
  }
  queue(sessionId, cardId, verificationId, kind) {
    if (cardId && this.repo.one("SELECT delivery_channel FROM direct_cards WHERE id=?", cardId)?.delivery_channel === "email") {
      this.queueEmail(sessionId, cardId, verificationId, kind);
      return;
    }
    this.repo.run(
      "INSERT INTO direct_sms_outbox(id,session_id,card_id,verification_id,kind,state,created_at,updated_at) VALUES(?,?,?,?,?,'pending',?,?) ON CONFLICT DO NOTHING",
      randomUUID(),
      sessionId,
      cardId,
      verificationId,
      kind,
      this.repo.now(),
      this.repo.now(),
    );
  }
  emailSuppressed(emailHash) {
    return !!this.repo.one("SELECT 1 FROM direct_email_suppressions WHERE email_hash=?", emailHash);
  }
  suppressEmail(emailHash) {
    this.repo.run("INSERT INTO direct_email_suppressions VALUES(?,?) ON CONFLICT(email_hash) DO NOTHING", emailHash, this.repo.now());
    this.repo.run("UPDATE direct_email_outbox SET state='suppressed',updated_at=? WHERE state='pending' AND kind='recipient' AND card_id IN(SELECT id FROM direct_cards WHERE recipient_email_hash=?)", this.repo.now(), emailHash);
    this.repo.run("UPDATE invitation_messages SET state='cancelled',error_code='opted_out',updated_at=? WHERE state='pending' AND channel='email' AND recipient_hash=?",this.repo.now(),emailHash);
  }
  queueEmail(sessionId, cardId, verificationId, kind) {
    this.repo.run("INSERT INTO direct_email_outbox(id,session_id,card_id,verification_id,kind,state,created_at,updated_at) VALUES(?,?,?,?,?,'pending',?,?) ON CONFLICT DO NOTHING", randomUUID(), sessionId, cardId, verificationId, kind, this.repo.now(), this.repo.now());
  }
  emailMessage(row) {
    if (row.purchase_order_id) {
      const order = this.repo.one("SELECT * FROM billing_cart_orders WHERE id=?", row.purchase_order_id);
      if (!order?.paid_at || !order.entitled) return {expired:true};
      const buyer = JSON.parse(this.repo.decrypt(order.buyer_ciphertext));
      return {
        to: buyer.email,
        subject: "Your corporate card order is confirmed",
        body: "Order " + order.id + " · " + order.quantity + " corporate cards. Paid $" +
          (order.amount_minor/100).toFixed(2) + " USD. Verify your purchase email to return to your cards and download your receipt. " +
          (this.emailDelivery.publicOrigin || "") + "/cart/recover",
      };
    }
    if (row.verification_id) {
      const v = this.repo.one("SELECT * FROM direct_email_verifications WHERE id=?", row.verification_id);
      return { to: this.repo.decrypt(v.email_ciphertext), expired: !!v.used_at || v.expires_at <= this.repo.now(), subject: "Your DigitalCardBox verification code", body: "TheDigitalCardBox verification code: " + (v.used_at ? "Expired" : this.repo.decrypt(v.code_ciphertext)) + ". Expires in 10 minutes. Do not share this code." };
    }
    const c = this.repo.one("SELECT * FROM direct_cards WHERE id=?", row.card_id);
    const sender = JSON.parse(this.repo.decrypt(c.sender_ciphertext)), recipient = JSON.parse(this.repo.decrypt(c.recipient_ciphertext));
    const origin = this.emailDelivery.publicOrigin || "";
    const order = this.repo.one("SELECT o.* FROM billing_cart_orders o JOIN billing_cart_order_items i ON i.order_id=o.id WHERE i.card_id=?", c.id);
    if(order && row.kind==="receipt") {
      const discount=order.discount_minor?" "+order.discount_label+" saved $"+(order.discount_minor/100).toFixed(2)+".":"";
      const batches=this.repo.all("SELECT people,status FROM cart_invitation_holds WHERE order_id=?",order.id);
      const invitations=batches.map(b=>" "+b.people+" invitations "+(b.status==="released"?"queued for free.":"not sent because the card box closed or its link changed.")).join("");
      return {to:sender.email,subject:"Your DigitalCardBox order receipt",body:"Order "+order.id+" · "+order.quantity+" cards · $"+(order.subtotal_minor/100).toFixed(2)+"."+discount+invitations+" Total paid $"+(order.amount_minor/100).toFixed(2)+"."+" Check delivery or fix an address: "+origin+"/order/"+this.repo.decrypt(order.receipt_token_ciphertext)};
    }
    if (row.kind === "recipient") return { sender:sender.name,senderHash:this.digest("email",sender.email),batch:order?.quantity>1?order.id:row.card_id, to: recipient.email, expired: c.status !== "sent" || this.emailSuppressed(c.recipient_email_hash), subject: "A private card from " + sender.name.slice(0, 40), body: (order && recipient.firstName ? "Hi " + recipient.firstName + ",\n\n" : "") + "TheDigitalCardBox: " + sender.name.slice(0, 40) + " sent you a private card. Open " + origin + "/card/" + this.repo.decrypt(c.recipient_token_ciphertext) + "\nYou can stop future card messages from the card’s preferences." };
    const status = row.kind === "purchase" ? "Your card purchase was recorded." : row.kind === "refund" ? "Your card refund status has changed." : "Your personal card email delivery was requested.";
    return { to: sender.email, subject: "Your private DigitalCardBox receipt", body: status + " View the current status and receipt: " + origin + "/sent/" + this.repo.decrypt(c.receipt_token_ciphertext) };
  }
  async flushEmail() {
    if (!this.configuration().emailReady) return;
    this.repo.run("UPDATE direct_email_outbox SET state='uncertain',error_code='interrupted_send',updated_at=? WHERE state='sending' AND updated_at<?", this.repo.now(), new Date(this.repo.clock().getTime() - 120000).toISOString());
    await drain(async () => {
      let work;
      try {
        work = this.repo.transaction(() => {
          const row = this.repo.one("SELECT * FROM direct_email_outbox WHERE state='pending' AND (not_before IS NULL OR not_before<=?) ORDER BY CASE WHEN verification_id IS NOT NULL THEN 0 WHEN kind='recipient' THEN 2 ELSE 1 END,created_at,id LIMIT 1", this.repo.now());
          if (!row) return null;
          const message = this.emailMessage(row);
          if (message.expired) {
            this.repo.run("UPDATE direct_email_outbox SET state='suppressed',updated_at=? WHERE id=? AND state='pending'", this.repo.now(), row.id);
            return { skip: true };
          }
          const due=row.kind==="recipient" && message.batch!==row.card_id && this.emailDelivery.mode==="resend" && !bulkReady(this.bulk)
            ?"hold":reserveEmail(this.repo,this.bulk,row.kind==="recipient"?{
            id:row.id,batch:message.batch,sender:message.senderHash,address:this.digest("email",message.to)
          }:null);
          if(due){
            const hold=due==="hold";
            this.repo.run("UPDATE direct_email_outbox SET not_before=?,error_code=? WHERE id=?",hold?"9999-12-31T00:00:00Z":due,hold?"list_review":"email_limit",row.id);
            return {skip:true};
          }
          const claim = this.repo.run("UPDATE direct_email_outbox SET state='sending',updated_at=? WHERE id=? AND state='pending'", this.repo.now(), row.id);
          return claim.changes ? { row, message } : { skip: true };
        });
      } catch (error) {
        if (error.status === 429) { this.quotaPaused = true; return false; }
        throw error;
      }
      if (!work) return false;
      if (work.skip) return true;
      const { row, message } = work;
      await pace(this.repo,"email",this.emailDelivery.mode==="resend");
      const result = await sendEmail(this.emailDelivery, message.to, message.subject, message.body, "dcb-personal-" + row.id,
        row.kind==="recipient"?unsubscribeMail({...this.bulk,origin:this.emailDelivery.publicOrigin},row.id,message.sender,this):undefined);
      this.repo.transaction(()=>{
      finishEmail(this.repo,row,result);
      this.repo.run("UPDATE direct_email_outbox SET state=?,provider_id=?,error_code=?,not_before=?,updated_at=? WHERE id=? AND state='sending'", result.state === "test-queued" ? "accepted" : result.state, result.sid || null, result.errorCode || null, result.notBefore || null, this.repo.now(), row.id);
      });
      return true;
    });
  }
  nextDeliveryTime(){
    const config=this.configuration();
    return Math.min(config.smsReady?nextDelivery(this.repo,"direct_sms_outbox","1=1"):Infinity,config.emailReady?nextDelivery(this.repo,"direct_email_outbox","1=1"):Infinity);
  }
  async flushDelivery() {
    await this.flushSms();
    await this.flushEmail();
  }
  emailOutbox(s) {
    if (this.emailDelivery.mode !== "outbox") fail(404, "Development outbox is unavailable.");
    const rows = s.restricted_card_id
      ? this.repo.all("SELECT * FROM direct_email_outbox WHERE card_id=? OR (session_id=? AND verification_id IS NOT NULL) ORDER BY created_at DESC,id DESC LIMIT 30", s.restricted_card_id, s.id)
      : this.repo.all("SELECT * FROM direct_email_outbox WHERE session_id=? ORDER BY created_at DESC,id DESC LIMIT 30", s.id);
    return { messages: rows.filter(r=>!r.not_before||r.not_before<=this.repo.now()).map(r => ({ ...this.emailMessage(r), id: r.id, kind: r.kind, state: r.state, createdAt: r.created_at })) };
  }
  message(row) {
    if (row.verification_id) {
      const v = this.repo.one(
        "SELECT * FROM direct_verifications WHERE id=?",
        row.verification_id,
      );
      if (v.used_at || v.expires_at <= this.repo.now())
        return {
          to: this.repo.decrypt(v.phone_ciphertext),
          expired: true,
          body: "This verification code is no longer active.",
        };
      return {
        to: this.repo.decrypt(v.phone_ciphertext),
        expired: false,
        body:
          "TheDigitalCardBox verification code: " +
          this.repo.decrypt(v.code_ciphertext) +
          ". Expires in 10 minutes. Do not share this code. Reply STOP to stop texts.",
      };
    }
    const c = this.repo.one(
        "SELECT * FROM direct_cards WHERE id=?",
        row.card_id,
      ),
      sender = JSON.parse(this.repo.decrypt(c.sender_ciphertext)),
      recipient = JSON.parse(this.repo.decrypt(c.recipient_ciphertext));
    const origin = this.sms.origin || "http://localhost:5173";
    if (row.kind === "recipient")
      return {
        to: recipient.phone,
        expired: c.status !== "sent",
        body: smsText(sender.name.slice(0,40))+" sent you a card on TheDigitalCardBox: "+origin+"/card/"+this.repo.decrypt(c.recipient_token_ciphertext)+" Reply STOP to opt out",
      };
    const status =
      row.kind === "purchase"
        ? "Your premium-card purchase was recorded. View its current status and card."
        : row.kind === "refund"
          ? "Your premium-card refund status has changed."
          : row.kind === "receipt"
            ? "Your card is ready and its text delivery was requested."
            : "Your card purchase needs review.";
    return {
      to: sender.phone,
      body: `TheDigitalCardBox: ${status} Receipt: ${origin}/sent/${this.repo.decrypt(c.receipt_token_ciphertext)} Reply STOP to stop texts.`,
    };
  }
  async flushSms() {
    if (!this.configuration().smsReady) return;
    this.quotaPaused = false;
    this.repo.run(
      "UPDATE direct_sms_outbox SET state='uncertain',error_code='interrupted_send',updated_at=? WHERE state='sending' AND updated_at<?",
      this.repo.now(),
      new Date(this.repo.clock().getTime() - 120000).toISOString(),
    );
    await drain(async () => {
      let row, message;
      try {
        row = this.repo.transaction(() => {
          const r = this.repo.one(
            "SELECT * FROM direct_sms_outbox WHERE state='pending' AND (not_before IS NULL OR not_before<=?) ORDER BY CASE WHEN verification_id IS NOT NULL THEN 0 ELSE 1 END,created_at,rowid LIMIT 1",this.repo.now(),
          );
          if (!r) return null;
          message = this.message(r);
          if (
            message.expired ||
            this.suppressed(this.digest("phone", message.to))
          ) {
            this.repo.run(
              "UPDATE direct_sms_outbox SET state='suppressed',updated_at=? WHERE id=?",
              this.repo.now(),
              r.id,
            );
            return { skip: true };
          }
          const due=reserveSms(this.repo,this.sms,message.body);
          if(due){
            this.repo.run("UPDATE direct_sms_outbox SET not_before=? WHERE id=? AND state='pending'",due,r.id);
            this.quotaPaused=true;
            return {skip:true};
          }
          this.repo.run(
            "UPDATE direct_sms_outbox SET state='sending',attempts=attempts+1,updated_at=? WHERE id=? AND state='pending'",
            this.repo.now(),
            r.id,
          );
          return r;
        });
      } catch (e) {
        if (e.status === 429) {
          this.quotaPaused = true;
          return false;
        }
        throw e;
      }
      if (!row) return false;
      if (row.skip) return true;
      await pace(this.repo,"sms",this.sms.mode==="twilio",message.body);
      const result = await this.sms.send(message.to, message.body, row.id);
      this.repo.run(
        "UPDATE direct_sms_outbox SET state=CASE WHEN state IN ('delivered','failed','suppressed') THEN state WHEN provider_sid IS NOT NULL AND ?='uncertain' THEN state ELSE ? END,provider_sid=coalesce(provider_sid,?),error_code=CASE WHEN state IN ('delivered','failed','suppressed') THEN error_code ELSE ? END,not_before=?,updated_at=? WHERE id=?",
        result.state,
        result.state,
        result.sid || null,
        result.errorCode || null,
        result.notBefore || null,
        this.repo.now(),
        row.id,
      );
      if (result.errorCode === "21610")
        this.repo.transaction(() =>
          this.suppress(this.digest("phone", message.to)),
        );
      return true;
    },this.sms.mode==="twilio"?1:5);
  }
  outbox(s) {
    if (this.sms.mode !== "outbox")
      fail(404, "Development outbox is unavailable.");
    const rows = s.restricted_card_id
      ? this.repo.all(
          "SELECT * FROM direct_sms_outbox WHERE card_id=? OR (session_id=? AND verification_id IS NOT NULL) ORDER BY created_at DESC,rowid DESC LIMIT 30",
          s.restricted_card_id,
          s.id,
        )
      : this.repo.all(
          "SELECT * FROM direct_sms_outbox WHERE session_id=? ORDER BY created_at,rowid DESC LIMIT 30",
          s.id,
        );
    return {
      messages: rows.map((r) => ({
        ...this.message(r),
        id: r.id,
        kind: r.kind,
        state: r.state,
        createdAt: r.created_at,
      })),
    };
  }
  callback(path, params, signature) {
    this.sms.verify(path, params, signature);
    if (path.endsWith("/inbound")) {
      const phone = usPhone(params.From),
        ph = this.digest("phone", phone),
        command = String(params.OptOutType || params.Body || "")
          .trim()
          .toUpperCase();
      if (
        ["STOP", "STOPALL", "UNSUBSCRIBE", "CANCEL", "END", "QUIT"].includes(
          command,
        )
      )
        this.repo.transaction(() => this.suppress(ph));
      if (command === "START")
        this.repo.run(
          "DELETE FROM direct_sms_suppressions WHERE phone_hash=?",
          ph,
        );
      return { received: true };
    }
    const callbackId = path.match(/\/status\/([a-f0-9-]{36})$/)?.[1];
    const row = callbackId
      ? this.repo.one("SELECT * FROM direct_sms_outbox WHERE id=?", callbackId)
      : this.repo.one(
          "SELECT * FROM direct_sms_outbox WHERE provider_sid=?",
          params.MessageSid,
        );
    if (!/^SM[a-fA-F0-9]{32}$/.test(params.MessageSid || ""))
      fail(400, "Invalid message reference.");
    if (row?.provider_sid && row.provider_sid !== params.MessageSid)
      fail(409, "Message reference does not match.");
    if (!row) return { received: true };
    const state = {
      queued: "accepted",
      sending: "accepted",
      sent: "accepted",
      delivered: "delivered",
      undelivered: "failed",
      failed: "failed",
    }[params.MessageStatus];
    if (!state) return { received: true };
    if (
      row.state === "delivered" ||
      (row.state === "failed" && state === "accepted")
    )
      return { received: true, repeated: true };
    this.repo.run(
      "UPDATE direct_sms_outbox SET state=?,provider_sid=coalesce(provider_sid,?),error_code=?,updated_at=? WHERE id=?",
      state,
      params.MessageSid,
      /^\d{1,8}$/.test(params.ErrorCode || "") ? params.ErrorCode : null,
      this.repo.now(),
      row.id,
    );
    return { received: true };
  }
}
