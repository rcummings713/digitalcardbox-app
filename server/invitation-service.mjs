import { createHmac, randomUUID } from "node:crypto";
import { validateDesign } from "../src/modules/design/contracts.ts";
import { checkTextLimit, fail, keys, text, windowFor } from "./domain/events.mjs";
import { textLimits } from "../src/modules/limits.ts";
import { hash } from "./domain/identity.mjs";
import { SmsProvider } from "./sms-provider.mjs";

export const invitationOptions = (env = {}) => ({
  emailMode:
    env.DCB_ENV === "prod"
      ? (env.DCB_INVITATION_EMAIL_MODE === "resend" ? "resend" : "off")
      : (env.DCB_INVITATION_EMAIL_MODE || "outbox"),
  emailKey: env.RESEND_API_KEY || "",
  from: env.DCB_INVITATION_EMAIL_FROM || "",
  liveSms: env.DCB_INVITATION_SMS_ENABLED === "true",
});
export class InvitationService {
  constructor(
    repo,
    {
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
  configuration() {
    return {
      emailMode: this.emailMode,
      emailReady:
        this.emailMode === "outbox" ||
        (this.emailMode === "resend" &&
          /^re_[A-Za-z0-9_-]{10,}$/.test(this.emailKey) &&
          /^[^\r\n]+<[^\s<>@]+@[^\s<>@]+>$/.test(this.from)),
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
      delivery: this.configuration(),
      messages: this.repo
        .all(
          "SELECT id,channel,state,error_code,recipient_ciphertext,created_at FROM invitation_messages WHERE event_id=? ORDER BY created_at DESC,id DESC LIMIT 200",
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
    if (!Array.isArray(input) || !input.length || input.length > 100)
      fail(422, "Add between 1 and 100 recipients per send.");
    return input.map((recipient) => {
      keys(recipient, [
        "name",
        "email",
        "phone",
        "emailSelected",
        "smsSelected",
      ]);
      const name = text(recipient.name || "", "recipient name", 80, false),
        email = text(recipient.email || "", "email", 254, false).toLowerCase(),
        phone = text(recipient.phone || "", "phone", 20, false);
      if (recipient.emailSelected !== true && recipient.smsSelected !== true)
        fail(422, "Choose email, text, or both for each recipient.");
      if (
        (recipient.emailSelected === true &&
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ||
        (recipient.smsSelected === true && !/^\+[1-9]\d{7,14}$/.test(phone))
      )
        fail(
          422,
          "Check email addresses and use international phone numbers, such as +14155550123.",
        );
      return {
        name,
        email,
        phone,
        emailSelected: recipient.emailSelected === true,
        smsSelected: recipient.smsSelected === true,
      };
    });
  }
  queue(app, session, eventId, input, origin) {
    keys(input, [
      "requestKey",
      "designId",
      "designRevision",
      "recipients",
      "confirmed",
    ]);
    app.requireRecentAuthentication(session);
    if (input.confirmed !== true)
      fail(422, "Confirm that your guests agreed to receive this invitation.");
    const recipients = this.recipients(input.recipients),
      requestKey = text(input.requestKey, "send reference", 100);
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
    return this.repo.transaction(() => {
      const event = app.ownedEvent(session, eventId);
      const previous = this.repo.one(
        "SELECT * FROM invitation_batches WHERE event_id=? AND request_key=?",
        eventId,
        requestKey,
      );
      if (previous) {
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
      const count = recipients.reduce(
        (n, r) => n + Number(r.emailSelected) + Number(r.smsSelected),
        0,
      );
      const quota = this.repo.run(
        "INSERT INTO usage_counters AS quota(scope,period,used) VALUES(?,?,?) ON CONFLICT(scope,period) DO UPDATE SET used=quota.used+excluded.used WHERE quota.used+excluded.used<=500",
        "invitation:host:" + session.host.id,
        this.repo.now().slice(0, 10),
        count,
      );
      if (!quota.changes)
        fail(429, "Your daily invitation limit has been reached.");
      const id = randomUUID(),
        now = this.repo.now();
      this.repo.run(
        "INSERT INTO invitation_batches VALUES(?,?,?,?,?,?,?,?,?,?)",
        id,
        eventId,
        session.host.id,
        selected.id,
        selected.revision,
        selected.kind,
        requestKey,
        digest,
        selected.design_json,
        now,
      );
      const token = this.repo.event(event).token;
      if (!token) fail(409, "Publish a guest link first.");
      const url = origin + "/g/" + token + "/stationery/" + id,
        seen = new Set();
      for (const recipient of recipients)
        for (const channel of ["email", "sms"]) {
          if (!recipient[channel === "email" ? "emailSelected" : "smsSelected"])
            continue;
          const destination =
            channel === "email" ? recipient.email : recipient.phone;
          const fingerprint = createHmac("sha256", this.repo.key)
            .update("invitation:" + channel + ":" + destination)
            .digest("hex");
          if (seen.has(fingerprint)) continue;
          seen.add(fingerprint);
          const messageId = randomUUID(),
            title =
              (selected.kind === "save-the-date"
                ? "Save the date for "
                : "You’re invited to ") + event.title;
          this.repo.run(
            "INSERT INTO invitation_messages(id,event_id,batch_id,channel,recipient_ciphertext,recipient_hash,payload_ciphertext,state,created_at,updated_at) VALUES(?,?,?,?,?,?,?,'pending',?,?)",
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
                  (recipient.name ? "Hi " + recipient.name + ",\n\n" : "") +
                  title +
                  ".\n\nOpen your invitation: " +
                  url +
                  "\n\nThis is a one-time invitation from your host.",
                token,
              }),
            ),
            now,
            now,
          );
        }
      this.repo.audit(session.host.id, "Event invitations queued.", eventId);
      return { batchId: id, repeated: false, link: url };
    });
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
    if (this.emailMode === "outbox") return { state: "test-queued" };
    try {
      const response = await this.fetcher("https://api.resend.com/emails", {
        method: "POST",
        redirect: "manual",
        headers: {
          Authorization: "Bearer " + this.emailKey,
          "Content-Type": "application/json",
          "Idempotency-Key": "dcb-invitation-" + id,
        },
        body: JSON.stringify({
          from: this.from,
          to: [to],
          subject: payload.title,
          text: payload.text,
        }),
        signal: AbortSignal.timeout(10000),
      });
      const raw = await response.text();
      if (
        raw.length > 32768 ||
        (response.status >= 300 && response.status < 400)
      )
        return { state: "uncertain" };
      const data = JSON.parse(raw);
      if (!response.ok)
        return { state: response.status >= 500 ? "uncertain" : "failed" };
      if (typeof data.id !== "string" || !/^[a-f0-9-]{36}$/.test(data.id))
        return { state: "uncertain" };
      return { state: "accepted", sid: data.id };
    } catch {
      return { state: "uncertain" };
    }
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
      const ready = this.configuration();
      const rows = this.repo.all(
        "SELECT * FROM invitation_messages WHERE state='pending' AND ((channel='email' AND ?=1) OR (channel='sms' AND ?=1)) ORDER BY created_at,id LIMIT ?",
        Number(ready.emailReady),
        Number(ready.smsReady),
        ready.emailMode === "outbox" && ready.smsMode === "outbox" ? 200 : 6,
      );
      for (const row of rows) {
        const work = this.repo.transaction(() => {
          const current = this.repo.one(
            "SELECT state FROM invitation_messages WHERE id=?",
            row.id,
          );
          if (current?.state !== "pending") return null;
          const batch = this.repo.one(
              "SELECT host_id FROM invitation_batches WHERE id=?",
              row.batch_id,
            ),
            payload = JSON.parse(this.repo.decrypt(row.payload_ciphertext));
          const event = this.repo.ownedEvent(batch.host_id, row.event_id);
          if (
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
          const claimed = this.repo.run(
            "UPDATE invitation_messages SET state='sending',updated_at=? WHERE id=? AND state='pending'",
            this.repo.now(),
            row.id,
          );
          return claimed.changes ? payload : null;
        });
        if (!work) continue;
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
                  work.text + " Reply STOP to stop texts.",
                  row.id,
                  "/api/stationery/sms/status/" + row.id,
                );
        this.repo.run(
          "UPDATE invitation_messages SET state=?,provider_id=?,updated_at=? WHERE id=? AND state='sending'",
          result.state,
          result.sid || null,
          this.repo.now(),
          row.id,
        );
      }
    } finally {
      this.flushing = false;
    }
    const config = this.configuration();
    if (
      this.repo.one(
        "SELECT count(*) n FROM invitation_messages WHERE state='pending' AND ((channel='email' AND ?=1) OR (channel='sms' AND ?=1))",
        Number(config.emailReady),
        Number(config.smsReady),
      ).n
    )
      await this.wake(2000);
    else if (
      this.repo.one(
        "SELECT count(*) n FROM invitation_messages WHERE state='sending'",
      ).n
    )
      await this.wake(121000);
  }
}
