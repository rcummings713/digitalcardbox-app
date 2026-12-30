import { coverPhotoId } from "../src/modules/events/covers.ts";
import { requireEdition } from "./designer-studio.mjs";
import { keepsakeActions } from "../src/modules/cards/keepsake.ts";
import { textLimits } from "../src/modules/limits.ts";
import { paymentServices } from "../src/modules/gifts/public.ts";
import { storedCardDesign } from "../src/modules/design/contracts.ts";
import {
  validIdentifier,
  reviewDestination,
  fictionalIdentifier,
} from "../src/modules/gifts/routing.ts";
import { randomUUID } from "node:crypto";
import { consume } from "./media-service.mjs";
import { hash, secret, publicHost } from "./domain/identity.mjs";
import {
  guestCover,
  checkTextLimit,
  fail,
  keys,
  text,
  validateEvent,
  validateCard,
  windowFor,
} from "./domain/events.mjs";

// Application operations use explicit repository contracts; no React/browser state is accepted.
export class ReviewApplication {
  constructor(
    repository,
    identity,
    {
      dailySessionLimit = 5,
      paidCards = false,
      includeNewCards = false,
      replaceCover = () => fail(422, "Choose a cover from the photo library."),
      claimArtwork = (design) => {
        if (design?.artId) fail(422, "Choose artwork from the design studio.");
      },
    } = {},
  ) {
    this.dailySessionLimit = dailySessionLimit;
    this.paidCards = paidCards;
    this.includeNewCards = includeNewCards;
    this.claimArtwork = claimArtwork;
    this.replaceCover = replaceCover;
    this.repo = repository;
    this.identity = identity;
  }
  login(input) {
    keys(input, ["email", "password"]);
    const email = text(input.email, "email address", 254).toLowerCase();
    const password = text(input.password, "password", 200);
    const host = this.identity.authenticate(email, password);
    if (!host)
      fail(401, "The email or password is incorrect.", "invalid_credentials");
    const token = secret();
    const csrf = secret();
    const expires = new Date(
      this.repo.clock().getTime() + 8 * 3600000,
    ).toISOString();
    this.repo.putHostSession(hash(token), host.id, csrf, expires);
    this.repo.run(
      "UPDATE host_sessions SET authenticated_at=? WHERE token_hash=?",
      this.repo.now(),
      hash(token),
    );
    return {
      token,
      account: publicHost(host),
      csrfToken: csrf,
      expiresAt: expires,
    };
  }
  startReview(ip) {
    return this.repo.transaction(() => {
      consume(
        this.repo,
        "review:ip:" + hash(this.repo.key.toString("hex") + ip),
        this.repo.now().slice(0, 10),
        this.dailySessionLimit,
      );
      const id = "visitor-" + randomUUID();
      this.repo.run(
        "INSERT INTO hosts (id,email,name,role,password_salt,password_hash) VALUES(?,?,?,'host',?,?)",
        id,
        id + "@review.invalid",
        "My workspace",
        secret(),
        secret(),
      );
      const token = secret(),
        csrf = secret();
      this.repo.putHostSession(
        hash(token),
        id,
        csrf,
        new Date(this.repo.clock().getTime() + 7 * 86400000).toISOString(),
      );
      this.repo.run(
        "UPDATE host_sessions SET authenticated_at=? WHERE token_hash=?",
        this.repo.now(),
        hash(token),
      );
      return {
        token,
        account: publicHost(this.repo.host(id)),
        csrfToken: csrf,
      };
    });
  }
  session(token) {
    const session = token && this.repo.hostSession(hash(token));
    if (!session) return null;
    const host = this.repo.host(session.host_id);
    return host ? { ...session, host } : null;
  }
  requireHost(session) {
    if (!session)
      fail(401, "Sign in to open your card boxes.", "sign_in_required");
    return session.host;
  }
  requireRecentAuthentication(session) {
    this.requireHost(session);
    const row = session.token_hash && this.repo.hostSession(session.token_hash);
    const authenticated = Date.parse(row?.authenticated_at);
    const age = this.repo.clock().getTime() - authenticated;
    if (!Number.isFinite(authenticated) || age < 0 || age >= 15 * 60000)
      fail(
        401,
        "Confirm your account before continuing with this sensitive action.",
        "reauthentication_required",
      );
    return session.host;
  }
  requireOperator(session) {
    const host = this.requireHost(session);
    if (host.role !== "operator")
      fail(403, "This view requires a site administrator.");
    return host;
  }
  ownedEvent(session, id) {
    const host = this.requireHost(session);
    const event = this.repo.ownedEvent(host.id, id);
    if (!event) fail(404, "Card box not found.");
    return event;
  }
  revision(event, expected) {
    if (expected === undefined)
      fail(428, "Refresh the card box before saving.");
    if (String(event.revision) !== String(expected))
      fail(
        409,
        "This card box changed. Refresh it before saving.",
        "stale_revision",
      );
  }
  createEvent(session, input, studioToken) {
    const host = this.requireHost(session);
    if (!this.repo.flags().newEvents) fail(409, "New card boxes are paused.");
    const value = validateEvent(input, null, this.repo.clock());
    requireEdition(this.repo, value.invitation);
    requireEdition(this.repo, value.saveTheDate);
    if (value.status === "published") this.requireRecentAuthentication(session);
    if (
      (value.invitation?.gif || value.saveTheDate?.gif) &&
      !this.repo.flags().gifs
    )
      fail(409, "Remove the unavailable animation before saving.");
    return this.repo.transaction(() => {
      const event = this.repo.createEvent(host.id, value);
      const photoId = coverPhotoId(value.cover);
      if (photoId) this.replaceCover(event.id, undefined, photoId, studioToken);
      this.claimArtwork(value.invitation, { eventId: event.id }, studioToken);
      this.claimArtwork(value.saveTheDate, { eventId: event.id }, studioToken);
      this.repo.audit(host.id, "Card box created.", event.id);
      return event;
    });
  }
  updateEvent(session, id, input, expected, studioToken) {
    return this.repo.transaction(() => this.updateEventInTransaction(session, id, input, expected, studioToken));
  }
  updateEventInTransaction(session, id, input, expected, studioToken) {
    const row = this.ownedEvent(session, id);
    this.revision(row, expected);
    const current = {
      ...row,
      bookLayout: row.book_layout,
      invitation: row.invitation_json
        ? JSON.parse(row.invitation_json)
        : null,
      saveTheDate: row.save_the_date_json
        ? JSON.parse(row.save_the_date_json)
        : null,
    };
    const value = validateEvent(input, current, this.repo.clock());
    requireEdition(this.repo, value.invitation, current.invitation);
    requireEdition(this.repo, value.saveTheDate, current.saveTheDate);
    if (value.status === "published" && row.status !== "published")
      this.requireRecentAuthentication(session);
    if (
      value.invitation?.gif &&
      value.invitation.gif !== current.invitation?.gif &&
      !this.repo.flags().gifs
    )
      fail(
        409,
        "Remove the unavailable animation before saving.",
      );
    if (
      value.saveTheDate?.gif &&
      value.saveTheDate.gif !== current.saveTheDate?.gif &&
      !this.repo.flags().gifs
    )
      fail(
        409,
        "Remove the unavailable animation before saving.",
      );
    this.claimArtwork(value.invitation, { eventId: id }, studioToken);
    this.claimArtwork(value.saveTheDate, { eventId: id }, studioToken);
    const previous = coverPhotoId(row.cover);
    const next = coverPhotoId(value.cover);
    if (previous !== next) this.replaceCover(id, previous, next, studioToken);
    this.repo.updateEvent(id, value);
    this.repo.audit(session.host.id, "Card box settings updated.", id);
    return this.repo.event(this.repo.ownedEvent(session.host.id, id));
  }
  rotateLink(session, id, expected) {
    return this.repo.transaction(() => {
      const row = this.ownedEvent(session, id);
      this.revision(row, expected);
      this.repo.rotateLink(id);
      this.repo.audit(
        session.host.id,
        "Guest link replaced; earlier guest sessions revoked.",
        id,
      );
      return this.repo.event(this.repo.ownedEvent(session.host.id, id));
    });
  }
  invitation(token, cookieToken) {
    const event = this.repo.resolveLink(hash(token));
    if (!event) fail(404, "Your invitation is not available.");
    const window = windowFor(event, this.repo.clock());
    const flags = this.repo.flags();
    // A closed landing must not serialize/decrypt private designs or payees.
    if (["closed", "paused"].includes(window))
      return {
        event: {
          id: event.id,
          token,
          title: "Your invitation",
          hosts: "",
          type: "",
          date: "",
          timezone: "UTC",
          location: "",
          welcome: "",
          status: event.status,
          cover: "celebration",
          bookLayout: "editorial",
          destinations: [],
        },
        window,
        flags,
        csrfToken: "",
      };
    const presentation = this.repo.event(event, { guest: true });
    presentation.cover = guestCover(event, window);
    if (this.includeNewCards) presentation.includesNewCards = true;
    // Scheduled save-the-dates keep their approved details; gift identifiers
    // are disclosed only while the event and gift feature allow a handoff.
    if (!["open", "gift-only"].includes(window) || !flags.gifts)
      presentation.destinations = [];
    const existing =
      cookieToken &&
      this.repo.guestSession(hash(cookieToken), event.id, event.share_id);
    if (existing)
      return {
        event: presentation,
        window,
        flags,
        csrfToken: existing.csrf_token,
      };
    const newToken = secret();
    const csrf = secret();
    const expires = new Date(
      this.repo.clock().getTime() + 24 * 3600000,
    ).toISOString();
    this.repo.transaction(() =>
      this.repo.putGuestSession(
        hash(newToken),
        event.id,
        event.share_id,
        csrf,
        expires,
      ),
    );
    return {
      event: presentation,
      window,
      flags,
      csrfToken: csrf,
      cookieToken: newToken,
    };
  }
  guestSession(token, cookieToken) {
    const event = this.repo.resolveLink(hash(token));
    if (!event) fail(404, "Your invitation is not available.");
    const session =
      cookieToken &&
      this.repo.guestSession(hash(cookieToken), event.id, event.share_id);
    if (!session)
      fail(
        401,
        "Reopen your invitation before sending the card.",
        "guest_session_required",
      );
    return { event, session };
  }
  submitCard(token, cookieToken, csrf, input, studioToken, draftEdition) {
    return this.repo.transaction(() => {
      const { event, session } = this.guestSession(token, cookieToken);
      if (!csrf || csrf !== session.csrf_token)
        fail(
          403,
          "Refresh your invitation before sending the card.",
          "csrf_failed",
        );
      const flags = this.repo.flags();
      const previous =
        typeof input?.requestKey === "string" &&
        this.repo.cardByRequest(session.guest_id, input.requestKey);
      if (previous && !draftEdition) {
        if (previous.delivery_state === "draft")
          fail(409, "Use the premium card send action after checkout.");
        const candidate = validateCard(input, { ...flags, gifs: true }, this.includeNewCards, previous);
        if (
          !["name", "note", "style", "gif"].every(
            (k) => candidate[k] === previous[k],
          ) ||
          (!this.includeNewCards && candidate.consent !== !!previous.consent) ||
          candidate.relationship !== (previous.relationship ?? null) ||
          (candidate.artId ?? null) !== previous.art_id ||
          JSON.stringify(storedCardDesign(candidate.design)) !==
            JSON.stringify(previous.design_json ? storedCardDesign(JSON.parse(previous.design_json)) : null)
        )
          fail(
            409,
            "This submission reference has already been used. Start a new card.",
          );
        return {
          entry: { id: previous.id, createdAt: previous.created_at },
          repeated: true,
        };
      }
      if (windowFor(event, this.repo.clock()) !== "open")
        fail(409, "This invitation is not accepting cards.");
      const value = validateCard(input, flags, this.includeNewCards, draftEdition ? previous : undefined);
      const selection = value.design ?? (value.style === "ai-art" ? undefined : { kind: "card", template: value.style });
      requireEdition(this.repo, selection, previous?.design_json ? JSON.parse(previous.design_json) : undefined);
      if ((value.design?.premiumEdition || this.paidCards) && !draftEdition)
        fail(
          402,
          "Complete checkout before sending your card.",
          "premium_payment_required",
        );
      if (
        value.artId &&
        !this.repo.one(
          "SELECT id FROM card_art WHERE id=? AND event_id=? AND guest_id=?",
          value.artId,
          event.id,
          session.guest_id,
        )
      )
        fail(404, "Your card artwork could not be found.");
      this.claimArtwork(
        value.design,
        { eventId: event.id, guestId: session.guest_id },
        studioToken,
      );
      let entry;
      if (previous && draftEdition) {
        if (previous.delivery_state !== "draft")
          fail(
            409,
            "This card was already delivered. Start a new card to make changes.",
          );
        this.repo.run(
          "UPDATE cards SET name=?,note=?,style=?,gif=?,consent=?,art_id=?,design_json=?,premium_edition=?,relationship=? WHERE id=? AND delivery_state='draft'",
          value.name,
          value.note,
          value.style,
          value.gif,
          Number(value.consent),
          value.artId ?? null,
          value.design ? JSON.stringify(storedCardDesign(value.design)) : null,
          draftEdition,
          value.relationship,
          previous.id,
        );
        entry = this.repo.card(
          this.repo.guestCard(event.id, session.guest_id, previous.id),
        );
      } else
        entry = this.repo.insertCard(
          event.id,
          session.guest_id,
          value,
          draftEdition,
        );
      // A guest receives only a receipt for their own submission, never the host inbox.
      return {
        entry: { id: entry.id, createdAt: entry.createdAt },
        repeated: false,
      };
    });
  }
  saveDestination(session, id, input, expected) {
    return this.repo.transaction(() => {
      const event = this.ownedEvent(session, id);
      this.requireRecentAuthentication(session);
      this.revision(event, expected);
      keys(input, [
        "service",
        "identifier",
        "recipient",
        "repeatIdentifier",
        "checked",
        "previewOnly",
        "enabled",
        "version",
      ]);
      if (!paymentServices.includes(input.service))
        fail(422, "Choose a supported service.");
      const previous = this.repo
        .destinations(id)
        .find((d) => d.service === input.service);
      if ((previous?.version ?? 0) !== input.version)
        fail(409, "Refresh the destination before saving.", "stale_revision");
      let value;
      if (input.enabled === false && previous)
        value = {
          ...previous,
          enabled: false,
          confirmed: false,
          version: previous.version + 1,
        };
      else {
        const identifier = text(input.identifier, "identifier", 100);
        const recipient = text(input.recipient, "recipient", 100);
        if (
          input.enabled !== true ||
          input.checked !== true ||
          input.repeatIdentifier !== identifier ||
          typeof input.previewOnly !== "boolean" ||
          !validIdentifier(input.service, identifier)
        )
          fail(
            422,
            "Enter matching valid identifiers and confirm the recipient in the service.",
          );
        // A reserved test email must never become an external payee.
        if (!input.previewOnly && fictionalIdentifier(identifier))
          fail(422, "Keep fictional recipients in preview mode.");
        value = {
          service: input.service,
          identifier,
          recipient,
          previewOnly: input.previewOnly,
          enabled: true,
          confirmed: true,
          version: (previous?.version ?? 0) + 1,
        };
      }
      this.repo.saveDestination(id, value);
      this.repo.audit(
        session.host.id,
        value.service +
          " destination " +
          (value.enabled ? "host confirmed" : "paused") +
          ".",
        id,
      );
      return this.repo.event(this.repo.ownedEvent(session.host.id, id));
    });
  }
  prepareGift(token, cookieToken, csrf, input) {
    return this.repo.transaction(() => {
      const { event, session } = this.guestSession(token, cookieToken);
      if (!csrf || csrf !== session.csrf_token)
        fail(403, "Refresh your invitation before continuing.", "csrf_failed");
      if (
        !this.repo.flags().gifts ||
        !["open", "gift-only"].includes(windowFor(event, this.repo.clock()))
      )
        fail(409, "Gift services are unavailable for this invitation.");
      keys(input, [
        "requestKey",
        "service",
        "version",
        "name",
        "alias",
        "amount",
        "reference",
        "entryId",
        "acknowledged",
      ]);
      if (input.acknowledged !== true)
        fail(422, "Review the exact recipient before continuing.");
      let destination;
      try {
        destination = reviewDestination(
          this.repo.destinations(event.id),
          input.service,
          input.version,
        );
      } catch (error) {
        fail(409, error.message, "stale_destination");
      }
      const value = {
        requestKey: text(input.requestKey, "submission reference", 100),
        name: text(input.name, "name", 80),
        alias: text(input.alias, "payment-app name", 80, false),
        amount: text(input.amount, "amount", 20, false),
        reference: text(input.reference, "matching reference", 40),
        entryId:
          input.entryId == null
            ? null
            : text(input.entryId, "card reference", 100),
      };
      if (
        !/^DCB-[A-F0-9]{8}$/.test(value.reference) ||
        (value.amount &&
          (!/^\d{1,5}(?:\.\d{1,2})?$/.test(value.amount) ||
            +value.amount < 1 ||
            +value.amount > 10000))
      )
        fail(422, "Check the amount and matching reference.");
      if (
        value.entryId &&
        !this.repo.one(
          "SELECT id FROM cards WHERE id=? AND event_id=? AND guest_id=? AND delivery_state='delivered' AND removed_at IS NULL",
          value.entryId,
          event.id,
          session.guest_id,
        )
      )
        fail(404, "Your linked card could not be found.");
      let row = this.repo.giftByRequest(session.guest_id, value.requestKey);
      if (
        row &&
        (row.service !== destination.service ||
          row.destination_version !== destination.version ||
          row.recipient !== destination.recipient ||
          row.identifier !== destination.identifier ||
          ["name", "alias", "amount", "reference"].some(
            (k) => row[k] !== value[k],
          ) ||
          row.entry_id !== value.entryId)
      )
        fail(409, "These gift details changed. Review and save a new handoff.");
      const repeated = !!row;
      if (!row)
        row = this.repo.insertGift(
          event.id,
          session.guest_id,
          value,
          destination,
        );
      return {
        gift: this.repo.gift(row),
        handoff: {
          giftId: row.id,
          service: destination.service,
          recipient: destination.recipient,
          identifier: destination.identifier,
          version: destination.version,
          previewOnly: destination.previewOnly !== false,
          reference: row.reference,
          amount: row.amount,
        },
        repeated,
      };
    });
  }
  confirmGift(session, id, input) {
    const host = this.requireHost(session);
    keys(input, ["received", "checked"]);
    if (
      typeof input.received !== "boolean" ||
      (input.received && input.checked !== true)
    )
      fail(422, "Check your payment account before confirming receipt.");
    return this.repo.transaction(() => {
      const gift = this.repo.ownedGift(host.id, id);
      if (!gift) fail(404, "Gift details not found.");
      this.repo.run(
        "UPDATE gift_intents SET status=? WHERE id=?",
        input.received ? "host-confirmed" : "unconfirmed",
        id,
      );
      this.repo.audit(
        host.id,
        "Host " +
          (input.received ? "confirmed" : "undid confirmation of") +
          " gift " +
          gift.reference +
          "; not provider verified.",
        gift.event_id,
      );
      return { ok: true };
    });
  }
  moderateCard(session, id, action) {
    const host = this.requireHost(session);
    if (!["hide", "restore", "remove", ...keepsakeActions].includes(action))
      fail(422, "Choose a valid card action.");
    return this.repo.transaction(() => {
      const card = this.repo.ownedCard(host.id, id);
      if (!card) fail(404, "Card not found.");
      if (keepsakeActions.includes(action)) {
        this.repo.updateKeepsakeCard(id, action);
        return { ok: true };
      }
      this.repo.moderateCard(id, action);
      this.repo.audit(
        host.id,
        `Card ${action === "remove" ? "removed" : action === "hide" ? "hidden from book" : "restored"}.`,
        card.event_id,
      );
      return { ok: true };
    });
  }
  moderateCards(session, eventId, ids, action) {
    const host = this.requireHost(session);
    this.ownedEvent(session, eventId);
    if (!Array.isArray(ids) || !ids.length || ids.length > 300 ||
        ids.some(id => typeof id !== "string" || !id || id.length > 100) ||
        !["hide", "restore", "favorite", "thank"].includes(action))
      fail(422, "Choose up to 300 cards and a valid action.");
    const unique = [...new Set(ids)];
    return this.repo.transaction(() => {
      for (const id of unique) {
        if (this.repo.ownedCard(host.id, id)?.event_id !== eventId)
          fail(404, "Card not found.");
      }
      for (const id of unique) {
        if (keepsakeActions.includes(action)) this.repo.updateKeepsakeCard(id, action);
        else this.repo.moderateCard(id, action);
      }
      if (action === "hide" || action === "restore")
        this.repo.audit(host.id, `${unique.length} cards ${action === "hide" ? "hidden from book" : "restored"}.`, eventId);
      return { count: unique.length };
    });
  }
  book(session, id) {
    const row = this.ownedEvent(session, id);
    if (!this.repo.flags().books) fail(409, "Event books are paused.");
    return { event: this.repo.event(row), entries: this.repo.bookCards(id) };
  }
  saveProfile(session, input) {
    const host = this.requireHost(session);
    keys(input, ["name", "reducedMotion"]);
    if (input.name === undefined && input.reducedMotion === undefined)
      fail(422, "Choose a profile setting to save.");
    if (input.reducedMotion !== undefined && typeof input.reducedMotion !== "boolean")
      fail(422, "Choose a motion preference.");
    checkTextLimit(input.name, "the display name", textLimits.accountName, host.name);
    return publicHost(
      this.repo.saveProfile(host.id, {
        name: input.name === undefined ? undefined : text(input.name, "name", 80),
        reducedMotion: input.reducedMotion,
      }),
    );
  }
  setFlag(session, key, input) {
    const host = this.requireOperator(session);
    keys(input, ["enabled"]);
    if (
      !Object.hasOwn(this.repo.flags(), key) ||
      typeof input.enabled !== "boolean"
    )
      fail(422, "Choose a valid feature setting.");
    return this.repo.transaction(() => {
      this.repo.setFlag(key, input.enabled);
      this.repo.audit(
        host.id,
        `Feature ${key} ${input.enabled ? "enabled" : "disabled"}.`,
      );
      return this.repo.flags();
    });
  }
}
