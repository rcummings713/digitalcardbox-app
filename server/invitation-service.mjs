import { checkedGuests, guestTextPermitted, guestTexts } from "./guest-details.mjs";
import { checkedContacts } from "./contacts-service.mjs";
import { consentRecord } from "../src/modules/contacts/consent.ts";
import { validEmail, person } from "../src/modules/contacts/public.ts";
import { quietUntil, segments } from "./delivery.mjs";
import {
  bulkOptions,
  bulkReady,
  deliveryReportsReady,
  reserveEmail,
  finishEmail,
  unsubscribeMail,
  emailCapacity,
} from "./send-limits.mjs";
import { normalizePhone } from "../src/modules/contacts/phone.ts";
import { drain, pace, reserveSms, smsText, nextDelivery } from "./delivery.mjs";
import { requireEdition } from "./designer-studio.mjs";
import { createHmac, randomUUID } from "node:crypto";
import { validateDesign } from "../src/modules/design/contracts.ts";
import { checkTextLimit, fail, keys, text, windowFor } from "./domain/events.mjs";
import { textLimits } from "../src/modules/limits.ts";
import { hash } from "./domain/identity.mjs";
import { emailReady, sendEmail } from "./email-provider.mjs";
import { SmsProvider } from "./sms-provider.mjs";

export const invitationOptions = (env = {}) => ({
  emailMode:
    env.DCB_ENV === "prod"
      ? env.DCB_INVITATION_EMAIL_MODE === "resend"
        ? "resend"
        : "off"
      : env.DCB_INVITATION_EMAIL_MODE || "outbox",
  emailKey: env.RESEND_API_KEY || "",
  from: env.DCB_INVITATION_EMAIL_FROM || "",
  liveSms: env.DCB_INVITATION_SMS_ENABLED === "true",
});
export class InvitationService {
  constructor(
    repo,
    {
      bulk = bulkOptions(),
      emailMode = "outbox",
      emailKey = "",
      from = "",
      sms = {},
      liveSms = false,
      fetcher = (...args) => fetch(...args),
      wake = () => {},
    } = {},
  ) {
    Object.assign(this, {
      repo,
      bulk,
      emailMode,
      emailKey,
      from,
      liveSms,
      fetcher,
      wake,
    });
    this.sms = new SmsProvider(sms);
    this.flushing = false;
  }
  guestSmsReady() {
    return this.configuration().smsReady && this.sms.origins.includes("opted_in");
  }
  configuration() {
    return {
      emailMode: this.emailMode,
      emailReady:
        emailReady(this.emailMode, this.emailKey, this.from) &&
        (this.emailMode === "outbox" || deliveryReportsReady(this.bulk)),
      smsMode: this.sms.mode,
      smsReady:
        this.sms.configured && (this.sms.mode === "outbox" || this.liveSms),
    };
  }
  list(app, session, eventId) {
    app.ownedEvent(session, eventId);
    return {
      designs: this.repo
        .all(
          "SELECT id,kind,name,design_json,revision FROM invitation_designs WHERE event_id=? ORDER BY updated_at DESC,id DESC",
          eventId,
        )
        .map((row) => ({
          id: row.id,
          kind: row.kind,
          name: row.name,
          design: JSON.parse(row.design_json),
          revision: row.revision,
        })),
      selections: this.repo.all(
        "SELECT kind,design_id,design_revision FROM invitation_selections WHERE event_id=?",
        eventId,
      ),
      delivery: {
        ...this.configuration(),
        emailsToday: emailCapacity(this.repo, this.bulk).remaining,
      },
      totals: this.repo.all(
        "SELECT state,count(*) n FROM invitation_messages WHERE event_id=? GROUP BY state",
        eventId,
      ),
      messages: this.repo
        .all(
          "SELECT id,channel,state,error_code,recipient_ciphertext,created_at FROM invitation_messages WHERE event_id=? ORDER BY created_at DESC,id DESC LIMIT 1000",
          eventId,
        )
        .map((row) => ({
          id: row.id,
          channel: row.channel,
          state: row.state,
          error: row.error_code,
          recipient: JSON.parse(this.repo.decrypt(row.recipient_ciphertext)),
          createdAt: row.created_at,
        })),
    };
  }
  save(app, session, eventId, input, studioToken) {
    keys(input, ["id", "revision", "name", "kind", "design"]);
    return this.repo.transaction(() => {
      app.ownedEvent(session, eventId);
      if (!["invitation", "save-the-date"].includes(input.kind))
        fail(422, "Choose an invitation or save-the-date.");
      let design;
      try {
        design = validateDesign(input.design, "invitation");
      } catch {
        fail(422, "Choose a valid editable design.");
      }
      if ((design.variant || "invitation") !== input.kind)
        fail(422, "The design does not match this stationery type.");
      if (design.gif && !this.repo.flags().gifs)
        fail(409, "Animations are paused.");
      const name = text(input.name, "design name", 80),
        now = this.repo.now();
      app.claimArtwork(design, { eventId }, studioToken);
      if (input.id) {
        const row = this.repo.one(
          "SELECT * FROM invitation_designs WHERE id=? AND event_id=?",
          input.id,
          eventId,
        );
        if (!row) fail(404, "Design not found.");
        if (row.kind !== input.kind || row.revision !== input.revision)
          fail(409, "Reload this design before saving.", "stale_revision");
        requireEdition(this.repo, design, JSON.parse(row.design_json));
        checkTextLimit(name, "the design name", textLimits.designName, row.name);
        this.repo.run(
          "UPDATE invitation_designs SET name=?,design_json=?,revision=revision+1,updated_at=? WHERE id=? AND event_id=?",
          name,
          JSON.stringify(design),
          now,
          row.id,
          eventId,
        );
        return { id: row.id };
      }
      requireEdition(this.repo, design);
      checkTextLimit(name, "the design name", textLimits.designName);
      if (
        this.repo.one(
          "SELECT count(*) n FROM invitation_designs WHERE event_id=?",
          eventId,
        ).n >= 40
      )
        fail(409, "This card box has reached its 40 saved designs.");
      const id = randomUUID();
      this.repo.run(
        "INSERT INTO invitation_designs VALUES(?,?,?,?,?,1,?,?)",
        id,
        eventId,
        input.kind,
        name,
        JSON.stringify(design),
        now,
        now,
      );
      return { id };
    });
  }
  select(app, session, eventId, input, studioToken) {
    keys(input, ["designId", "designRevision", "eventRevision"]);
    return this.repo.transaction(() => {
      const row = this.repo.one(
        "SELECT * FROM invitation_designs WHERE id=? AND event_id=?",
        input.designId,
        eventId,
      );
      app.ownedEvent(session, eventId);
      if (!row) fail(404, "Design not found.");
      if (row.revision !== input.designRevision)
        fail(409, "Reload this design before selecting it.");
      const event = app.updateEventInTransaction(
        session,
        eventId,
        {
          [row.kind === "invitation" ? "invitation" : "saveTheDate"]:
            JSON.parse(row.design_json),
        },
        input.eventRevision,
        studioToken,
      );
      this.repo.run(
        "INSERT INTO invitation_selections VALUES(?,?,?,?) ON CONFLICT(event_id,kind) DO UPDATE SET design_id=excluded.design_id,design_revision=excluded.design_revision",
        eventId,
        row.kind,
        row.id,
        row.revision,
      );
      return { event };
    });
  }
  recipients(input) {
    if (!Array.isArray(input) || !input.length || input.length > 500)
      fail(422, "Add between 1 and 500 recipients per send.");
    return input.map((recipient) => {
      keys(recipient, [
        "name",
        "email",
        "phone",
        "emailSelected",
        "smsSelected",
        "source",
        "phoneOrigin",
      ]);
      const name = text(recipient.name || "", "recipient name", 80, false),
        email = text(recipient.email || "", "email", 254, false).toLowerCase(),
        raw = text(recipient.phone || "", "phone", 28, false),
        source = recipient.source ?? "typed",
        phoneOrigin =
          recipient.phoneOrigin ?? (source === "typed" ? "typed" : null),
        phone = raw ? normalizePhone(raw).phone : "";
      if (
        ![
          "typed",
          "csv",
          "device",
          "vcard",
          "google",
          "saved",
          "guest",
        ].includes(source) ||
        (!["typed", "saved", "guest"].includes(source) &&
          (raw || recipient.smsSelected)) ||
        (recipient.smsSelected &&
          ((source === "guest"
            ? phoneOrigin !== "opted_in"
            : !["typed", "pasted"].includes(phoneOrigin)) ||
            !this.sms.origins.includes(phoneOrigin)))
      )
        fail(
          422,
          "Imported people get email. Type a US number to text someone.",
        );
      if (recipient.emailSelected !== true && recipient.smsSelected !== true)
        fail(422, "Choose email, text, or both for each recipient.");
      if (
        (recipient.emailSelected === true &&
          (!validEmail(email) || person({ email }).problem)) ||
        (recipient.smsSelected === true && !phone)
      )
        fail(
          422,
          "Check email addresses and use US phone numbers such as (202) 555-0123.",
        );
      if (
        this.sms.testRecipientsOnly &&
        ((recipient.smsSelected &&
          this.sms.mode === "outbox" &&
          !/^\+1\d{3}55501\d{2}$/.test(phone)) ||
          (recipient.emailSelected &&
            this.emailMode === "outbox" &&
            !email.endsWith(".test")))
      )
        fail(
          422,
          "Use fictional .test emails and 555-0100 to 555-0199 numbers in DEV.",
        );
      return {
        name,
        email,
        phone,
        source,
        phoneOrigin: recipient.smsSelected ? phoneOrigin : null,
        emailSelected: recipient.emailSelected === true,
        smsSelected: recipient.smsSelected === true,
      };
    });
  }
  queue(app, session, eventId, input, origin, direct, checkOnly = false) {
    return this.repo.transaction(() =>
      this.queueInTransaction(
        app,
        session,
        eventId,
        input,
        origin,
        direct,
        checkOnly,
      ),
    );
  }
  queueInTransaction(
    app,
    session,
    eventId,
    input,
    origin,
    direct,
    checkOnly = false,
    cartMode = "",
    orderId = null,
  ) {
    keys(input, [
      "requestKey",
      "designId",
      "designRevision",
      "recipients",
      "confirmed",
      "smsConsent",
      "terms",
    ]);
    app.requireRecentAuthentication(session);
    if (!checkOnly && (input.confirmed !== true || input.terms !== true))
      fail(422, "Confirm that your guests agreed to receive this invitation.");
    const recipients = this.recipients(
        checkedGuests(
          this.repo,
          eventId,
          checkedContacts(this.repo, session, input.recipients),
          this.guestSmsReady(),
        ),
      ),
      requestKey = text(input.requestKey, "send reference", 100);
    const sms = recipients.some((r) => r.smsSelected);
    if (!checkOnly && sms && input.smsConsent !== true)
      fail(422, "Confirm separate text permission for these guests.");
    const digest = createHmac("sha256", this.repo.key)
      .update(
        JSON.stringify({
          designId: input.designId,
          designRevision: input.designRevision,
          recipients,
        }),
      )
      .digest("hex");
    if (!/^[a-f0-9-]{36}$/.test(requestKey))
      fail(422, "Refresh before sending.");

    const event = app.ownedEvent(session, eventId);
    const previous = this.repo.one(
      "SELECT * FROM invitation_batches WHERE event_id=? AND request_key=?",
      eventId,
      requestKey,
    );
    if (
      this.repo.one(
        "SELECT 1 FROM cart_invitation_holds WHERE event_id=? AND request_key=?",
        eventId,
        requestKey,
      )
    )
      fail(409, "This invitation batch is already part of an order.");
    if (previous) {
      if (cartMode) fail(409, "This invitation was already sent.");
      if (previous.digest !== digest)
        fail(409, "This send reference has different recipients or design.");
      return { batchId: previous.id, repeated: true };
    }
    if (
      event.status !== "published" ||
      !["open", "scheduled"].includes(windowFor(event, this.repo.clock()))
    )
      fail(409, "Publish an active card box before sending invitations.");
    const selected = this.repo.one(
      "SELECT d.*,s.design_revision AS selected_revision FROM invitation_designs d JOIN invitation_selections s ON s.event_id=d.event_id AND s.kind=d.kind AND s.design_id=d.id WHERE d.event_id=? AND d.id=?",
      eventId,
      input.designId,
    );
    if (
      !selected ||
      selected.revision !== input.designRevision ||
      selected.selected_revision !== selected.revision
    )
      fail(409, "Select the saved design you want to send first.");
    const config = this.configuration();
    if (
      (recipients.some((r) => r.emailSelected) && !config.emailReady) ||
      (recipients.some((r) => r.smsSelected) && !config.smsReady)
    )
      fail(
        503,
        "Your selected delivery channel needs setup. You can still share the invitation link.",
      );
    if (
      (config.emailMode === "resend" || config.smsMode === "twilio") &&
      !session.host.registered
    )
      fail(403, "Sign in to send invitations to real recipients.");
    if (recipients.filter((r) => r.smsSelected).length > this.sms.maxPerOrder)
      fail(422, "Too many text recipients for one send.");
    const contacts = new Set(),
      emails = new Set(),
      numbers = new Set();
    for (const r of recipients) {
      if (r.emailSelected) {
        if (direct.emailSuppressed(direct.digest("email", r.email)))
          fail(409, "Not sent. This person has opted out.");
        emails.add(r.email);
      }
      if (r.smsSelected) {
        if (direct.suppressed(direct.digest("phone", r.phone)))
          fail(409, "Not sent. This person has opted out.");
        numbers.add(r.phone);
      }
      contacts.add(
        JSON.stringify([
          r.emailSelected ? r.email : "",
          r.smsSelected ? r.phone : "",
        ]),
      );
    }
    if (config.emailMode === "resend" && emails.size > 1 && !bulkReady(this.bulk))
      fail(
        503,
        "Group email is unavailable. You can still share the invitation link.",
      );
    const count = contacts.size;
    const remaining =
      500 -
      (this.repo.one(
        "SELECT used FROM usage_counters WHERE scope=? AND period=?",
        "invitation:host:" + session.host.id,
        this.repo.now().slice(0, 10),
      )?.used || 0);
    if (count > remaining)
      fail(429, "You can invite " + remaining + " more people today.");
    const token = this.repo.event(event).token;
    if (!token) fail(409, "Publish a guest link first.");
    const id = randomUUID(),
      url = origin + "/g/" + token + "/stationery/" + id;
    const smsBody = smsText(
      "TheDigitalCardBox: " +
        event.hosts.slice(0, 40) +
        (selected.kind === "save-the-date"
          ? " asks you to save the date."
          : " invited you to " + event.title.slice(0, 50) + ".") +
        " Open " +
        url +
        " Reply STOP to opt out.",
    );
    if (cartMode === "inspect") return { count, kind: selected.kind };
    if (checkOnly) {
      const capacity = emailCapacity(this.repo, this.bulk);
      const used =
        this.repo.one(
          "SELECT used FROM usage_counters WHERE scope=? AND period=?",
          "direct:sms:segments:global",
          this.repo.now().slice(0, 10),
        )?.used || 0;
      return {
        count,
        emails: emails.size,
        texts: numbers.size,
        emailsToday: Math.min(capacity.remaining, emails.size),
        textsToday: Math.max(
          0,
          Math.min(
            numbers.size,
            Math.floor((this.sms.dailySegments - used) / segments(smsBody)),
          ),
        ),
        quiet: sms && !!quietUntil(this.repo.clock(), event.timezone),
      };
    }
    guestTexts(this.repo, direct, eventId, recipients);
    const quota = this.repo.run(
      "INSERT INTO usage_counters AS quota(scope,period,used) VALUES(?,?,?) ON CONFLICT(scope,period) DO UPDATE SET used=quota.used+excluded.used WHERE quota.used+excluded.used<=500",
      "invitation:host:" + session.host.id,
      this.repo.now().slice(0, 10),
      count,
    );
    if (!quota.changes)
      fail(429, "Your daily invitation limit has been reached.");

    const batch = {
      id,
      hostId: session.host.id,
      eventId,
      designId: selected.id,
      designRevision: selected.revision,
      kind: selected.kind,
      designJson: selected.design_json,
      requestKey,
      digest,
      sms,
      recipients,
      token,
      url,
      smsBody,
      event: { title: event.title },
    };
    if (orderId) {
      this.repo.run(
        "INSERT INTO cart_invitation_holds(id,order_id,event_id,host_id,request_key,people,period,snapshot_ciphertext,status) VALUES(?,?,?,?,?,?,?,?,'held')",
        id,
        orderId,
        eventId,
        session.host.id,
        requestKey,
        count,
        this.repo.now().slice(0, 10),
        this.repo.encrypt(JSON.stringify(batch)),
      );
      return { batchId: id, held: true };
    }
    return this.enqueueApproved(batch);
  }
  enqueueApproved({
    id,
    hostId,
    eventId,
    designId,
    designRevision,
    kind,
    designJson,
    requestKey,
    digest,
    sms,
    recipients,
    token,
    url,
    smsBody,
    event,
  }) {
    const now = this.repo.now();
    this.repo.run(
      "INSERT INTO invitation_batches(id,event_id,host_id,design_id,design_revision,kind,request_key,digest,design_json,created_at,consent_text) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
      id,
      eventId,
      hostId,
      designId,
      designRevision,
      kind,
      requestKey,
      digest,
      designJson,
      now,
      consentRecord(sms),
    );
    const seen = new Set();
    for (const recipient of recipients)
      for (const channel of ["email", "sms"]) {
        if (!recipient[channel === "email" ? "emailSelected" : "smsSelected"])
          continue;
        const destination =
          channel === "email" ? recipient.email : recipient.phone;
        const fingerprint = createHmac("sha256", this.repo.key)
          .update(
            "direct:" +
              (channel === "email" ? "email" : "phone") +
              ":" +
              destination,
          )
          .digest("hex");
        if (seen.has(fingerprint)) continue;
        seen.add(fingerprint);
        const messageId = randomUUID(),
          title =
            (kind === "save-the-date"
              ? "Save the date for "
              : "You’re invited to ") + event.title;
        this.repo.run(
          "INSERT INTO invitation_messages(id,event_id,batch_id,channel,recipient_ciphertext,recipient_hash,payload_ciphertext,state,source,phone_origin,created_at,updated_at) VALUES(?,?,?,?,?,?,?,'pending',?,?,?,?)",
          messageId,
          eventId,
          id,
          channel,
          this.repo.encrypt(
            JSON.stringify({ name: recipient.name, address: destination }),
          ),
          fingerprint,
          this.repo.encrypt(
            JSON.stringify({
              title,
              text:
                channel === "sms"
                  ? smsBody
                  : (recipient.name ? "Hi " + recipient.name + ",\n\n" : "") +
                    title +
                    ".\n\nOpen your invitation: " +
                    url +
                    "\n\nThis is a one-time invitation from your host.",
              token,
            }),
          ),
          recipient.source,
          recipient.phoneOrigin,
          now,
          now,
        );
      }
    this.repo.audit(hostId, "Event invitations queued.", eventId);
    return { batchId: id, repeated: false, link: url };
  }
  settleInvitations(orderId, direct, cancel = false) {
    for (const row of this.repo.all(
      "SELECT * FROM cart_invitation_holds WHERE order_id=? AND status='held'",
      orderId,
    )) {
      const event = this.repo.ownedEvent(row.host_id, row.event_id);
      const batch = JSON.parse(this.repo.decrypt(row.snapshot_ciphertext));
      const open =
        !cancel &&
        event?.status === "published" &&
        ["open", "scheduled"].includes(windowFor(event, this.repo.clock())) &&
        this.repo.event(event).token === batch.token;
      if (open) this.enqueueApproved(batch);
      else
        this.repo.run(
          "UPDATE usage_counters SET used=CASE WHEN used>=? THEN used-? ELSE 0 END WHERE scope=? AND period=?",
          row.people,
          row.people,
          "invitation:host:" + row.host_id,
          row.period,
        );
      if (!open)
        guestTexts(this.repo, direct, row.event_id, batch.recipients, true);
      if (cancel)
        this.repo.run("DELETE FROM cart_invitation_holds WHERE id=?", row.id);
      else
        this.repo.run(
          "UPDATE cart_invitation_holds SET status=?,snapshot_ciphertext=NULL WHERE id=?",
          open ? "released" : "closed",
          row.id,
        );
    }
  }
  delivered(token, id) {
    const event = this.repo.resolveLink(hash(token));
    if (
      !event ||
      event.status !== "published" ||
      !["open", "scheduled"].includes(windowFor(event, this.repo.clock()))
    )
      fail(404, "This invitation is unavailable.");
    const batch = this.repo.one(
      "SELECT design_json FROM invitation_batches WHERE event_id=? AND id=?",
      event.id,
      id,
    );
    if (!batch) fail(404, "This invitation is unavailable.");
    return {
      eventId: event.id,
      title: event.title,
      design: JSON.parse(batch.design_json),
    };
  }
  async sendEmail(to, payload, id) {
    return sendEmail(
      {
        mode: this.emailMode,
        key: this.emailKey,
        from: this.from,
        fetcher: this.fetcher,
      },
      to,
      payload.title,
      payload.text,
      "dcb-invitation-" + id,
      payload.mail,
    );
  }
  smsStatus(path, params, signature) {
    this.sms.verify(path, params, signature);
    const id = path.split("/").pop();
    const sid = params.MessageSid;
    if (!/^SM[a-fA-F0-9]{32}$/.test(sid || ""))
      fail(400, "Invalid message reference.");
    const status = {
      queued: "accepted",
      sending: "accepted",
      sent: "accepted",
      delivered: "delivered",
      failed: "failed",
      undelivered: "failed",
    }[params.MessageStatus];
    if (!status) return { received: true };
    return this.repo.transaction(() => {
      const row = this.repo.one(
        "SELECT state,provider_id,recipient_ciphertext FROM invitation_messages WHERE id=? AND channel='sms'",
        id,
      );
      if (!row) return { received: true };
      if (
        (row.provider_id && row.provider_id !== sid) ||
        JSON.parse(this.repo.decrypt(row.recipient_ciphertext)).address !==
          params.To
      )
        fail(409, "Message reference does not match.");
      if (
        !["pending", "cancelled", "test-queued", "delivered"].includes(
          row.state,
        ) &&
        !(row.state === "failed" && status === "accepted")
      )
        this.repo.run(
          "UPDATE invitation_messages SET state=?,provider_id=?,updated_at=? WHERE id=?",
          status,
          sid,
          this.repo.now(),
          id,
        );
      return { received: true };
    });
  }
  deliveryFilter() {
    const ready = this.configuration();
    // Count the entire original batch, including completed deliveries. A retry
    // or a change to the address setting must never reclassify a group send.
    const individualOnly = ready.emailMode === "resend" && !bulkReady(this.bulk);
    const restriction = individualOnly
      ? " AND batch_id NOT IN (SELECT batch_id FROM invitation_messages WHERE channel='email' GROUP BY batch_id HAVING count(*)>1)"
      : "";
    return {
      condition: "(channel='email' AND ?=1" + restriction + ") OR (channel='sms' AND ?=1)",
      flags: [Number(ready.emailReady), Number(ready.smsReady)],
    };
  }
  async flush(direct) {
    if (this.flushing) return;
    this.flushing = true;
    try {
      // Unknown outcomes are never resent automatically, including after restart.
      this.repo.run(
        "UPDATE invitation_messages SET state='uncertain',updated_at=? WHERE state='sending' AND updated_at<?",
        this.repo.now(),
        new Date(this.repo.clock().getTime() - 120000).toISOString(),
      );
      const ready = this.deliveryFilter();
      await drain(
        async () => {
          const row = this.repo.one(
            "SELECT * FROM invitation_messages WHERE state='pending' AND (not_before IS NULL OR not_before<=?) AND (" +
              ready.condition + ") ORDER BY created_at,id LIMIT 1",
            this.repo.now(),
            ...ready.flags,
          );
          if (!row) return false;
          const work = this.repo.transaction(() => {
            const current = this.repo.one(
              "SELECT state FROM invitation_messages WHERE id=? AND (not_before IS NULL OR not_before<=?)",
              row.id,
              this.repo.now(),
            );
            if (current?.state !== "pending") return null;
            const batch = this.repo.one(
                "SELECT host_id FROM invitation_batches WHERE id=?",
                row.batch_id,
              ),
              payload = JSON.parse(this.repo.decrypt(row.payload_ciphertext));
            const event = this.repo.ownedEvent(batch.host_id, row.event_id);
            if (
              (row.source === "guest" &&
                row.channel === "sms" &&
                (!this.guestSmsReady() || row.phone_origin !== "opted_in" ||
                  !guestTextPermitted(this.repo, row.event_id, row.recipient_hash))) ||
              !event ||
              event.status !== "published" ||
              !["open", "scheduled"].includes(
                windowFor(event, this.repo.clock()),
              ) ||
              this.repo.event(event).token !== payload.token
            ) {
              this.repo.run(
                "UPDATE invitation_messages SET state='cancelled',updated_at=? WHERE id=?",
                this.repo.now(),
                row.id,
              );
              return null;
            }
            const config = this.configuration();
            if (row.channel === "email" ? !config.emailReady : !config.smsReady)
              return null;
            const to = JSON.parse(
              this.repo.decrypt(row.recipient_ciphertext),
            ).address;
            if (
              row.channel === "sms" &&
              direct.suppressed(direct.digest("phone", to))
            ) {
              this.repo.run(
                "UPDATE invitation_messages SET state='cancelled',updated_at=? WHERE id=?",
                this.repo.now(),
                row.id,
              );
              return null;
            }
            if (row.channel === "email") {
              const address = direct.digest("email", to);
              if (direct.emailSuppressed(address)) {
                this.repo.run(
                  "UPDATE invitation_messages SET state='cancelled',error_code='opted_out',updated_at=? WHERE id=?",
                  this.repo.now(),
                  row.id,
                );
                return null;
              }
              const due = reserveEmail(this.repo, this.bulk, {
                id: row.id,
                batch: row.batch_id,
                sender: direct.digest("host", batch.host_id),
                address,
              });
              if (due) {
                const hold = due === "hold";
                this.repo.run(
                  "UPDATE invitation_messages SET not_before=?,error_code=? WHERE id=?",
                  hold ? "9999-12-31T00:00:00Z" : due,
                  hold ? "list_review" : "email_limit",
                  row.id,
                );
                return null;
              }
              payload.mail = unsubscribeMail(
                this.bulk,
                row.id,
                event.hosts,
                direct,
              );
            }
            if (row.channel === "sms") {
              const quiet = quietUntil(this.repo.clock(), event.timezone);
              if (quiet) {
                this.repo.run(
                  "UPDATE invitation_messages SET not_before=? WHERE id=?",
                  quiet,
                  row.id,
                );
                return null;
              }
              if (!payload.text.startsWith("TheDigitalCardBox:"))
                payload.text = smsText(
                  "TheDigitalCardBox: " +
                    payload.text +
                    " Reply STOP to opt out.",
                );
              const due = reserveSms(this.repo, this.sms, payload.text);
              if (due) {
                this.repo.run(
                  "UPDATE invitation_messages SET not_before=? WHERE id=?",
                  due,
                  row.id,
                );
                return null;
              }
            }
            const claimed = this.repo.run(
              "UPDATE invitation_messages SET state='sending',updated_at=? WHERE id=? AND state='pending'",
              this.repo.now(),
              row.id,
            );
            return claimed.changes ? payload : null;
          });
          if (!work) return true;
          await pace(
            this.repo,
            row.channel,
            row.channel === "email"
              ? this.emailMode === "resend"
              : this.sms.mode === "twilio",
            work.text,
          );
          const to = JSON.parse(
            this.repo.decrypt(row.recipient_ciphertext),
          ).address;
          const result =
            row.channel === "email"
              ? await this.sendEmail(to, work, row.id)
              : this.sms.mode === "outbox"
                ? { state: "test-queued" }
                : await this.sms.send(
                    to,
                    work.text,
                    row.id,
                    "/api/stationery/sms/status/" + row.id,
                  );
          this.repo.transaction(() => {
            if (row.channel === "email") finishEmail(this.repo, row, result);
            this.repo.run(
              "UPDATE invitation_messages SET state=?,provider_id=?,error_code=NULL,not_before=?,updated_at=? WHERE id=? AND state='sending'",
              result.state,
              result.sid || null,
              result.notBefore || null,
              this.repo.now(),
              row.id,
            );
          });
          return true;
        },
        this.sms.mode === "twilio" ? 1 : 5,
      );
    } finally {
      this.flushing = false;
    }
    const filter = this.deliveryFilter();
    const next = nextDelivery(
      this.repo,
      "invitation_messages",
      filter.condition,
      ...filter.flags,
    );
    if (Number.isFinite(next))
      await this.wake(Math.max(2000, next - this.repo.clock().getTime()));
  }
}
