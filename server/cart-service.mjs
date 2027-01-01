import { contactOwner } from "./contacts-service.mjs";
import { randomUUID } from "node:crypto";
import { keys, fail, text, Problem } from "./domain/events.mjs";
import { requireEdition } from "./designer-studio.mjs";
import {
  validateDesign,
  cardDesignWithNote,
} from "../src/modules/design/contracts.ts";
import {
  person,
  validEmail,
  problems,
} from "../src/modules/contacts/public.ts";
import { fillNote } from "../src/modules/contacts/personalize.ts";
const requestKey = (value) => {
  if (!/^[a-z0-9_-]{8,80}$/i.test(value || ""))
    fail(422, "Use a valid request reference.");
  return value;
};
function revision(row, value) {
  if (row.revision !== value)
    fail(409, "Your cart changed. Refresh before editing.", "cart_changed");
}
const columns = [
  "name",
  "firstName",
  "nameOnCard",
  "email",
  "phone",
  "channel",
  "source",
  "phoneOrigin",
  "note",
];
export class CartService {
  constructor(repo, direct, studio) {
    Object.assign(this, { repo, direct, studio });
  }
  encode(data) {
    return this.repo.encrypt(JSON.stringify(data));
  }
  decode(data) {
    return data ? JSON.parse(this.repo.decrypt(data)) : null;
  }
  current(s, write = false) {
    this.direct.requireAvailable();
    if (s.restricted_card_id || s.restricted_order_id)
      fail(403, "Start a new sender session.");
    const row = this.repo.one(
      "SELECT * FROM direct_carts WHERE session_id=? AND status IN ('open','checkout')",
      s.id,
    );
    if (write && row?.status === "checkout")
      fail(409, "Cancel checkout before editing.");
    return row;
  }
  begin(s) {
    let row = this.current(s, true);
    if (!row) {
      const id = randomUUID();
      this.repo.run(
        "INSERT INTO direct_carts(id,session_id,status,created_at,updated_at) VALUES(?,?,'open',?,?)",
        id,
        s.id,
        this.repo.now(),
        this.repo.now(),
      );
      row = this.current(s, true);
    }
    return row;
  }
  line(row, id, allowInvitation = false) {
    const line =
      row &&
      this.repo.one(
        "SELECT * FROM direct_cart_lines WHERE id=? AND cart_id=?",
        id,
        row.id,
      );
    if (!line) fail(404, "Cart line not found.");
    if (!allowInvitation && line.kind !== "card")
      fail(409, "Edit invitations from the event.");
    return line;
  }
  touch(row, line) {
    if (line)
      this.repo.run(
        "UPDATE direct_cart_lines SET revision=revision+1,updated_at=? WHERE id=?",
        this.repo.now(),
        line.id,
      );
    this.repo.run(
      "UPDATE direct_carts SET revision=revision+1,updated_at=? WHERE id=?",
      this.repo.now(),
      row.id,
    );
  }
  recipient(row) {
    return {
      ...this.decode(row.contact_ciphertext),
      id: row.id,
      channel: row.channel,
      source: row.source === "contacts" || row.source === "opted_in" ? "typed" : row.source,
      phoneOrigin: row.phone_origin || undefined,
      note: row.note_ciphertext
        ? this.repo.decrypt(row.note_ciphertext)
        : undefined,
    };
  }
  view(s) {
    const row = this.current(s),
      lines = [];
    let quantity = 0;
    if (row)
      for (const line of this.repo.all(
        "SELECT * FROM direct_cart_lines WHERE cart_id=? ORDER BY position,id",
        row.id,
      )) {
        if (line.kind !== "card") {
          const { count } = this.decode(line.design_ciphertext);
          lines.push({
            id: line.id,
            kind: line.kind,
            revision: line.revision,
            invitationCount: count,
            recipients: [],
          });
          continue;
        }
        const recipients = this.repo
          .all(
            "SELECT * FROM direct_cart_recipients WHERE line_id=? ORDER BY position,id",
            line.id,
          )
          .map((r) => this.recipient(r));
        const note = this.repo.decrypt(line.note_ciphertext);
        const design = cardDesignWithNote(
          this.decode(line.design_ciphertext),
          note,
        );
        lines.push({
          id: line.id,
          kind: line.kind,
          revision: line.revision,
          design,
          note,
          fallback: this.repo.decrypt(line.fallback),
          gift: this.decode(line.gift_ciphertext),
          giftRevision: line.gift_revision,
          giftReviewed: !!line.gift_reviewed_at,
          recipients,
        });
        if (line.kind === "card") quantity += recipients.length;
      }
    const unitMinor = this.direct.billing.cardPriceMinor;
    return {
      signupActive: !!row?.signup_hash,
      campaign:this.decode(row?.campaign_ciphertext),
      sessionExpiresAt: s.expires_at,
      prepaid:
        row?.status === "open"
          ? this.repo.one(
              "SELECT id,quantity,amount_minor AS amount,CASE WHEN unused_refund_key IS NULL THEN 0 ELSE 1 END AS refunding FROM billing_cart_orders WHERE cart_id=? AND session_id=? AND status='paid' AND entitled=1 AND send_authorized_at=''",
              row.id,
              s.id,
            ) || null
          : null,
      id: row?.id || null,
      orderId:
        row?.status === "checkout"
          ? this.repo.one(
              "SELECT id FROM billing_cart_orders WHERE cart_id=? AND cart_revision=?",
              row.id,
              row.revision,
            )?.id
          : null,
      status: row?.status || "open",
      revision: row?.revision || 0,
      sender: this.decode(row?.sender_ciphertext),
      lines,
      quantity,
      unitMinor,
      totalMinor: unitMinor * quantity,
      limits: { cards: 100, lines: 100 },
    };
  }
  setSender(s, input) {
    if (this.view(s).prepaid)
      fail(409, "The paid order already has a verified buyer.");
    keys(input, ["name", "email", "revision"]);
    const name = text(input.name, "sender name", 80),
      email = text(input.email, "sender email", 254).toLowerCase();
    if (!validEmail(email) || /[\r\n<>]|https?:|www\./i.test(name))
      fail(422, "Check your sender name and email.");
    if (
      this.direct.emailDelivery.testRecipientsOnly &&
      !email.endsWith(".test")
    )
      fail(422, "Use a fictional .test address.");
    const row = this.begin(s);
    if (input.revision !== undefined) revision(row, input.revision);
    this.repo.run(
      "UPDATE direct_carts SET sender_ciphertext=? WHERE id=?",
      this.encode({ name, email }),
      row.id,
    );
    this.touch(row);
    return this.view(s);
  }
  saveLine(s, id, input, token) {
    keys(
      input,
      id
        ? ["revision", "design", "gift", "reviewGift", "fallback"]
        : ["requestKey", "design", "gift", "fallback"],
    );
    const row = id ? this.current(s, true) : this.begin(s);
    const old = id
      ? this.line(row, id)
      : this.repo.one(
          "SELECT * FROM direct_cart_lines WHERE cart_id=? AND request_key=?",
          row.id,
          requestKey(input.requestKey),
        );
    const digest = this.direct.digest("line", JSON.stringify(input));
    if (!id && old) {
      if (old.request_digest !== digest)
        fail(409, "This reference was used for a different design.");
      return { id: old.id, revision: old.revision, repeated: true };
    }
    if (old) revision(old, input.revision);
    const design = validateDesign(
      input.design ?? this.decode(old?.design_ciphertext),
    );
    if (design.kind !== "card") fail(422, "Choose a card.");
    if (design.gif && !this.repo.flags().gifs)
      fail(409, "GIFs are unavailable.");
    requireEdition(this.repo, design);
    const note = design.blocks.find((b) => b.id === "message")?.text || "";
    const fallback = text(
      input.fallback ?? (old ? this.repo.decrypt(old.fallback) : "friend"),
      "stand-in word",
      32,
    );
    const gift =
      input.gift === undefined
        ? this.decode(old?.gift_ciphertext)
        : this.direct.validateGift(input.gift, null);
    const now = this.repo.now();
    if (!old) {
      if(row.campaign_ciphertext && !this.view(s).prepaid) fail(409,"Complete corporate checkout before adding designs.");
      const sort = this.repo.one(
        "SELECT count(*) n,coalesce(max(position),0) pos FROM direct_cart_lines WHERE cart_id=?",
        row.id,
      );
      if (sort.n >= 100) fail(422, "Use up to 100 cards.");
      id = randomUUID();
      this.repo.run(
        "INSERT INTO direct_cart_lines(id,cart_id,request_key,request_digest,design_ciphertext,note_ciphertext,gift_ciphertext,fallback,position,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
        id,
        row.id,
        input.requestKey,
        digest,
        this.encode(design),
        this.repo.encrypt(note),
        gift ? this.encode(gift) : null,
        this.repo.encrypt(fallback),
        sort.pos + 1,
        now,
        now,
      );
    } else {
      const people = this.repo.all(
        "SELECT * FROM direct_cart_recipients WHERE line_id=?",
        id,
      );
      if (gift && people.length > 1)
        fail(422, "A cash gift needs its own card for one person.");
      if (input.reviewGift === true) {
        if (!gift || people.length !== 1 || input.gift !== undefined)
          fail(422, "Review a saved gift and its recipient.");
        this.direct.validateGift(gift, this.recipient(people[0]));
      }
      const changed = input.gift !== undefined;
      this.repo.run(
        "UPDATE direct_cart_lines SET design_ciphertext=?,note_ciphertext=?,fallback=?,gift_ciphertext=?,gift_revision=gift_revision+?,gift_reviewed_at=? WHERE id=?",
        this.encode(design),
        this.repo.encrypt(note),
        this.repo.encrypt(fallback),
        gift ? this.encode(gift) : null,
        Number(changed),
        changed ? null : input.reviewGift ? now : old.gift_reviewed_at,
        id,
      );
    }
    this.studio.claimCartArtwork(design, id, token);
    this.touch(row, old);
    return { id, revision: (old?.revision || 0) + 1 };
  }
  removeLine(s, id, expected) {
    const row = this.current(s, true),
      line = this.line(row, id, true);
    if (expected !== undefined) revision(line, expected);
    const view = this.view(s);
    if (view.prepaid && view.lines.length === 1)
      fail(409, "Edit the last purchased design instead of removing it.");
    this.studio.claimCartArtwork(null, id);
    this.repo.run("DELETE FROM direct_cart_recipients WHERE line_id=?", id);
    this.repo.run("DELETE FROM direct_cart_lines WHERE id=?", id);
    if(view.campaign && view.lines.length===1)this.repo.run("UPDATE direct_carts SET campaign_ciphertext=NULL WHERE id=?",row.id);
    this.touch(row);
    return this.view(s);
  }
  addInvitations(s, session, input, origin) {
    keys(input, ["eventId", "batch"]);
    const hostId = contactOwner(session),
      eventId = text(input.eventId, "event", 100);
    const row = this.begin(s),
      payload = input.batch;
    const details = this.invitations.queueInTransaction(
      this.app,
      session,
      eventId,
      payload,
      origin,
      this.direct,
      false,
      "inspect",
    );
    const digest = this.direct.digest(
      "cart-invitation",
      JSON.stringify({ hostId, eventId, payload }),
    );
    const prior = this.repo.one(
      "SELECT * FROM direct_cart_lines WHERE cart_id=? AND request_key=?",
      row.id,
      payload.requestKey,
    );
    if (prior) {
      if (prior.request_digest !== digest)
        fail(409, "Choose a fresh invitation list.");
      return this.view(s);
    }
    const sort = this.repo.one(
      "SELECT count(*) n,coalesce(max(position),0) pos FROM direct_cart_lines WHERE cart_id=?",
      row.id,
    );
    if (sort.n >= 100) fail(422, "Use up to 100 cart lines.");
    const now = this.repo.now();
    this.repo.run(
      "INSERT INTO direct_cart_lines(id,cart_id,request_key,kind,request_digest,design_ciphertext,note_ciphertext,fallback,event_id,stationery_design_id,stationery_revision,position,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
      randomUUID(),
      row.id,
      payload.requestKey,
      details.kind,
      digest,
      this.encode({ hostId, payload, origin, count: details.count }),
      this.repo.encrypt(""),
      this.repo.encrypt("friend"),
      eventId,
      payload.designId,
      payload.designRevision,
      sort.pos + 1,
      now,
      now,
    );
    this.touch(row);
    return this.view(s);
  }
  approveInvitations(view, session, orderId) {
    let count = 0;
    for (const line of view.lines) {
      if (line.kind === "card") continue;
      const record = this.repo.one(
        "SELECT * FROM direct_cart_lines WHERE cart_id=? AND id=?",
        view.id,
        line.id,
      );
      const data = this.decode(record.design_ciphertext);
      if (data.hostId !== contactOwner(session))
        fail(403, "Sign in as the host who added these invitations.");
      this.invitations.queueInTransaction(
        this.app,
        session,
        record.event_id,
        data.payload,
        data.origin,
        this.direct,
        false,
        "checkout",
        orderId,
      );
      count += data.count;
    }
    return count;
  }
  sendFree(s, session, input) {
    keys(input, ["revision", "confirmed"]);
    const view = this.view(s);
    if (
      !view.id ||
      view.status !== "open" ||
      !view.lines.length ||
      view.lines.some((l) => l.kind === "card") ||
      view.revision !== input.revision ||
      input.confirmed !== true
    )
      fail(409, "Review the invitations in your cart.");
    const queued = this.approveInvitations(view, session, null);
    this.repo.run(
      "UPDATE direct_carts SET status='ordered',updated_at=? WHERE id=?",
      this.repo.now(),
      view.id,
    );
    return { queued };
  }
  normalize(input) {
    keys(input, columns);
    const name = text(input.name ?? "", "name", 80, false);
    const nameOnCard = text(
      input.nameOnCard ?? name,
      "name on card",
      32,
      false,
    );
    const firstName = text(input.firstName ?? "", "first name", 80, false);
    const channel = input.channel ?? (input.email ? "email" : "sms");
    let source = input.source ?? "typed";
    if (["csv", "vcard"].includes(source)) source = "file";
    if (
      !["email", "sms"].includes(channel) ||
      !["typed", "pasted", "file", "device", "google", "saved"].includes(source)
    )
      fail(422, "Choose a delivery method.");
    const manual = ["typed", "pasted", "saved"].includes(source);
    if (!manual && (channel === "sms" || input.phone || input.phoneOrigin))
      fail(422, "Type a number to use text.", "sms_not_for_imported");
    const phoneOrigin =
      channel === "sms" ? (input.phoneOrigin ?? source) : null;
    if (
      channel === "sms" &&
      (!["typed", "pasted"].includes(phoneOrigin) ||
        !this.direct.sms.origins.includes(phoneOrigin))
    )
      fail(422, "Choose an allowed text destination.", "sms_not_for_imported");
    const p = person({
      name,
      nameOnCard,
      firstName,
      channel,
      email:
        channel === "email" ? text(input.email ?? "", "email", 254, false) : "",
      phone:
        channel === "sms" ? text(input.phone ?? "", "phone", 28, false) : "",
    });
    if (p.problem) fail(422, problems[p.problem], p.problem);
    if (
      this.direct.emailDelivery.testRecipientsOnly &&
      channel === "email" &&
      !p.email.endsWith(".test")
    )
      fail(422, "Use a fictional .test email.");
    if (
      this.direct.sms.testRecipientsOnly &&
      this.direct.sms.mode === "outbox" &&
      channel === "sms" &&
      !/^\+1\d{3}55501\d{2}$/.test(p.phone)
    )
      fail(422, "Use a fictional US number.");
    const note = text(input.note ?? "", "personal note", 600, false);
    return {
      contact: {
        name,
        firstName: p.firstName,
        nameOnCard,
        email: p.email,
        phone: p.phone,
      },
      source: source === "saved" ? "contacts" : source,
      channel,
      phoneOrigin,
      address: this.direct.digest(
        channel === "sms" ? "phone" : "email",
        p.phone || p.email,
      ),
      note,
    };
  }
  changedPeople(row, line) {
    if (line.gift_ciphertext)
      this.repo.run(
        "UPDATE direct_cart_lines SET gift_reviewed_at=NULL WHERE id=?",
        line.id,
      );
    this.touch(row, line);
  }
  add(s, id, input) {
    keys(input, ["recipients", "requestKey", "revision"]);
    const row = this.current(s, true),
      line = this.line(row, id),
      key = requestKey(input.requestKey);
    const digest = this.direct.digest(
      "people",
      JSON.stringify(input.recipients),
    );
    const previous = this.repo.one(
      "SELECT * FROM direct_cart_requests WHERE line_id=? AND request_key=?",
      id,
      key,
    );
    if (previous) {
      if (previous.digest !== digest)
        fail(409, "This reference was already used.");
      return JSON.parse(previous.result);
    }
    if (input.revision !== undefined) revision(line, input.revision);
    const limit = row.campaign_ciphertext ? this.repo.one(
      "SELECT quantity FROM billing_cart_orders WHERE cart_id=? AND session_id=? AND status='paid' AND entitled=1 AND send_authorized_at='' AND unused_refund_key IS NULL",
      row.id, s.id,
    )?.quantity : 100;
    if (!limit) fail(409, "Complete checkout before adding people.");
    if (
      !Array.isArray(input.recipients) ||
      !input.recipients.length ||
      input.recipients.length > limit
    )
      fail(422, "Add between 1 and " + limit + " people.");
    const result = { added: 0, duplicates: 0, rejected: [] };
    let count = this.repo.one(
      "SELECT count(*) n FROM direct_cart_recipients r JOIN direct_cart_lines l ON r.line_id=l.id WHERE l.cart_id=? AND l.kind='card'",
      row.id,
    ).n;
    const existing = this.repo.one(
      "SELECT count(*) n,coalesce(max(position),0) pos FROM direct_cart_recipients WHERE line_id=?",
      id,
    );
    for (const [index, inputRow] of input.recipients.entries()) {
      try {
        const p = this.normalize(inputRow);
        if (
          this.repo.one(
            "SELECT id FROM direct_cart_recipients WHERE line_id=? AND address_hash=?",
            id,
            p.address,
          )
        ) {
          result.duplicates++;
          continue;
        }
        if (count >= limit)
          fail(422, "Use up to " + limit + " people for paid cards.", "cart_full");
        if (line.gift_ciphertext && existing.n + result.added)
          fail(422, "Send a gift to just one person.", "gift_recipient");
        this.repo.run(
          "INSERT INTO direct_cart_recipients(id,line_id,contact_ciphertext,channel,source,phone_origin,address_hash,note_ciphertext,position,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)",
          randomUUID(),
          id,
          this.encode(p.contact),
          p.channel,
          p.source,
          p.phoneOrigin,
          p.address,
          p.note ? this.repo.encrypt(p.note) : null,
          existing.pos + result.added + 1,
          this.repo.now(),
        );
        result.added++;
        count++;
      } catch (error) {
        if (!(error instanceof Problem) || error.status !== 422) throw error;
        result.rejected.push({
          index,
          code: error.code,
          message: error.message,
        });
      }
    }
    if (result.added) this.changedPeople(row, line);
    this.repo.run(
      "INSERT INTO direct_cart_requests(line_id,request_key,digest,result) VALUES(?,?,?,?)",
      id,
      key,
      digest,
      JSON.stringify(result),
    );
    return result;
  }
  // The picker submits a single reviewed list. Replace it atomically so that
  // failures and stale tabs cannot silently drop a previous recipient.
  replacePeople(s, id, input) {
    keys(input, ["revision", "recipients", "requestKey"]);
    const row = this.current(s, true),
      line = this.line(row, id);
    revision(line, input.revision);
    if (!Array.isArray(input.recipients)) fail(422, "Choose your recipients.");
    this.repo.run("DELETE FROM direct_cart_recipients WHERE line_id=?", id);
    if (input.recipients.length) {
      const result = this.add(s, id, input);
      if (
        result.rejected.length ||
        result.duplicates ||
        this.line(row, id).revision === line.revision
      )
        fail(
          422,
          result.rejected[0]?.message ||
            "Check for a repeated address or request.",
        );
    } else this.changedPeople(row, line);
    return this.view(s);
  }
  editRecipient(s, id, input, remove = false) {
    const row = this.current(s, true),
      record = this.repo.one(
        "SELECT * FROM direct_cart_recipients WHERE id=?",
        id,
      );
    if (!record) fail(404, "Person not found.");
    const line = this.line(row, record.line_id);
    const { revision: expected, ...fields } = input;
    if (expected !== undefined) revision(line, expected);
    if (remove)
      this.repo.run("DELETE FROM direct_cart_recipients WHERE id=?", id);
    else {
      const { id: _, ...current } = this.recipient(record);
      if (fields.source === "saved")
        fail(422, "Pick a saved contact from the list.");
      const p = this.normalize({ ...current, ...fields });
      if (
        this.repo.one(
          "SELECT id FROM direct_cart_recipients WHERE line_id=? AND address_hash=? AND id<>?",
          line.id,
          p.address,
          id,
        )
      )
        fail(409, "This address is already on the card.");
      this.repo.run(
        "UPDATE direct_cart_recipients SET contact_ciphertext=?,channel=?,source=?,phone_origin=?,address_hash=?,note_ciphertext=? WHERE id=?",
        this.encode(p.contact),
        p.channel,
        p.source,
        p.phoneOrigin,
        p.address,
        p.note ? this.repo.encrypt(p.note) : null,
        id,
      );
    }
    this.changedPeople(row, line);
    return this.view(s);
  }
  personalize(line, p) {
    const note = fillNote(p.note || line.note, p, line.fallback);
    if (!note.trim() || note.length > 600)
      fail(
        422,
        "Write a message of up to 600 characters after names are filled in.",
      );
    const design = cardDesignWithNote(line.design, note);
    if (design.envelope)
      design.envelope = { ...design.envelope, to: p.nameOnCard || "" };
    return { design, note };
  }
  expire() {
    const cutoff = new Date(
      this.repo.clock().getTime() - 30 * 86400000,
    ).toISOString();
    for (const row of this.repo.all(
      "SELECT id FROM direct_carts WHERE status='open' AND updated_at<? AND NOT EXISTS (SELECT 1 FROM billing_cart_orders o WHERE o.cart_id=direct_carts.id AND o.paid_at IS NOT NULL AND o.send_authorized_at='' AND o.status<>'refunded') ORDER BY updated_at LIMIT 20",
      cutoff,
    )) {
      for (const line of this.repo.all(
        "SELECT id FROM direct_cart_lines WHERE cart_id=?",
        row.id,
      )) {
        this.studio.claimCartArtwork(null, line.id);
        this.repo.run(
          "DELETE FROM direct_cart_recipients WHERE line_id=?",
          line.id,
        );
      }
      this.repo.run("DELETE FROM direct_cart_lines WHERE cart_id=?", row.id);
      this.repo.run(
        "UPDATE direct_carts SET sender_ciphertext=NULL,campaign_ciphertext=NULL,status='abandoned' WHERE id=?",
        row.id,
      );
    }
  }
}
