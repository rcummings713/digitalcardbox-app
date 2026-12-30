import { studioImageBytes } from "./studio-upload.mjs";
import { randomUUID } from "node:crypto";
import { hash, secret } from "./domain/identity.mjs";
import { fail, keys, dayInZone, windowFor, guestCover } from "./domain/events.mjs";
import { cardChoices, consume, AI_POLICY } from "./media-service.mjs";
export class StudioService {
  constructor(repo, media, { dailySessionLimit = 20 } = {}) {
    this.dailySessionLimit = dailySessionLimit;
    this.repo = repo;
    this.media = media;
  }
  claimDirectArtwork(design, cardId, token) {
    if (!design?.artId) return;
    const session = this.requireSession(token);
    const job = this.repo.one(
      "SELECT * FROM studio_jobs WHERE id=? AND session_hash=? AND kind='card' AND state='approved'",
      design.artId,
      session.token_hash,
    );
    if (
      !job ||
      job.event_id || job.cart_line_id ||
      (job.direct_card_id && job.direct_card_id !== cardId)
    )
      fail(404, "Choose your own approved artwork.");
    this.repo.run(
      "UPDATE studio_jobs SET direct_card_id=? WHERE id=?",
      cardId,
      job.id,
    );
  }
  claimCartArtwork(design, line, token){
    const old=this.repo.one("SELECT job_id FROM direct_cart_artwork WHERE line_id=?",line);
    if(old?.job_id===design?.artId)return;
    if(old){
      this.repo.run("DELETE FROM direct_cart_artwork WHERE line_id=?",line);
      this.repo.run("UPDATE studio_jobs SET cart_line_id=(SELECT line_id FROM direct_cart_artwork WHERE job_id=? LIMIT 1) WHERE cart_line_id=?",old.job_id,line);
    }
    if(!design?.artId)return;
    const session=this.requireSession(token);
    const job=this.repo.one("SELECT id FROM studio_jobs WHERE id=? AND session_hash=? AND kind='card' AND state='approved' AND direct_card_id IS NULL AND event_id IS NULL",design.artId,session.token_hash);
    if(!job)fail(404,"Choose your own approved artwork.");
    this.repo.run("INSERT INTO direct_cart_artwork(line_id,job_id) VALUES(?,?)",line,job.id);
    this.repo.run("UPDATE studio_jobs SET cart_line_id=? WHERE id=?",line,job.id);
  }
  linkCartArtwork(line,card){
    this.repo.run("INSERT INTO direct_card_artwork(card_id,job_id) SELECT ?,job_id FROM direct_cart_artwork WHERE line_id=?",card,line);
  }
  directArtwork(cardId) {
    const row = this.repo.one(
      "SELECT image,mime FROM studio_jobs WHERE (direct_card_id=? OR id=(SELECT job_id FROM direct_card_artwork WHERE card_id=?)) AND state='approved'",
      cardId,cardId,
    );
    if (!row) fail(404, "Artwork is unavailable.");
    return row;
  }
  session(cookieToken, ip) {
    const previous =
      cookieToken &&
      this.repo.one(
        "SELECT * FROM studio_sessions WHERE token_hash=? AND expires_at>?",
        hash(cookieToken),
        this.repo.now(),
      );
    if (previous) return { csrfToken: previous.csrf_token };
    return this.repo.transaction(() => {
      consume(
        this.repo,
        "studio:sessions:" + hash(this.repo.key.toString("hex") + ip),
        dayInZone(this.repo.clock(), "America/New_York"),
        this.dailySessionLimit,
      );
      // Expiring browser identity must not erase referenced accepted artwork.
      // Unused sessions can be removed; referenced expired sessions are retained
      // for artwork history but never consume active visitor capacity.
      this.repo.run(
        "DELETE FROM studio_sessions WHERE expires_at<=? AND NOT EXISTS(SELECT 1 FROM studio_jobs WHERE session_hash=studio_sessions.token_hash)",
        this.repo.now(),
      );
      if (
        this.repo.one(
          "SELECT count(*) AS n FROM studio_sessions WHERE expires_at>?",
          this.repo.now(),
        ).n >= 2000
      )
        fail(
          429,
          "The design studio is busy. Manual designs remain available.",
        );
      const token = secret(),
        csrfToken = secret();
      this.repo.run(
        "INSERT INTO studio_sessions VALUES(?,?,?)",
        hash(token),
        csrfToken,
        new Date(this.repo.clock().getTime() + 7 * 86400000).toISOString(),
      );
      return { cookieToken: token, csrfToken };
    });
  }
  requireSession(token, csrf) {
    const session =
      token &&
      this.repo.one(
        "SELECT * FROM studio_sessions WHERE token_hash=? AND expires_at>?",
        hash(token),
        this.repo.now(),
      );
    if (!session)
      fail(401, "Reopen the design studio before creating artwork.");
    if (csrf !== undefined && (!csrf || csrf !== session.csrf_token))
      fail(
        403,
        "Refresh the design studio before trying again.",
        "csrf_failed",
      );
    return session;
  }
  async upload(cookieToken, csrf, input, ip) {
    keys(input, ["kind", "image", "requestKey"]);
    if (!["card", "invitation", "cover"].includes(input.kind) ||
      typeof input.requestKey !== "string" || !/^[a-f0-9-]{36}$/.test(input.requestKey))
      fail(422, "Choose a valid photo upload.");
    const bytes = studioImageBytes(input.image);
    // Covers use invitation storage, with a distinct purpose in the server-owned
    // photo fingerprint so they cannot be attached to stationery or cards.
    const kind = input.kind === "cover" ? "invitation" : input.kind;
    const source = (input.kind === "cover" ? "photo:cover:" : "photo:") + hash(bytes);
    const store = this.repo.artworkStore;
    const reservation = await this.repo.transaction(() => {
      const session = this.requireSession(cookieToken, csrf);
      const previous = this.repo.one(
        "SELECT id,kind,choices,state FROM studio_jobs WHERE session_hash=? AND request_key=?",
        session.token_hash, input.requestKey,
      );
      if (previous) {
        if (previous.kind !== kind || previous.choices !== source)
          fail(409, "That upload reference belongs to a different image.");
        if (previous.state === "blocked") fail(409, "Choose a new photo to replace this cover.");
        if (previous.state === "approved") return { artId: previous.id, repeated: true };
        if (previous.state === "processing") fail(409, "Wait for your current photo upload to finish.");
      }
      if (!store) {
        this.repo.run(
          "DELETE FROM studio_jobs WHERE choices LIKE 'photo:%' AND event_id IS NULL AND direct_card_id IS NULL AND cart_line_id IS NULL AND NOT EXISTS (SELECT 1 FROM direct_card_artwork WHERE job_id=studio_jobs.id) AND session_hash IN (SELECT token_hash FROM studio_sessions WHERE expires_at<=?)",
          this.repo.now(),
        );
      }
      const size = this.repo.one(
        "SELECT coalesce(sum(length(image)),0) AS n FROM studio_jobs WHERE choices LIKE 'photo:%' AND id != ?",
        previous?.id ?? "",
      ).n;
      if (size + bytes.length > 8 * 1024 * 1024)
        fail(429, "The studio has reached its photo storage limit. Use a library image for now.");
      const period = dayInZone(this.repo.clock(), "America/New_York");
      consume(this.repo, "studio:upload-session:" + session.token_hash, period, 15);
      consume(this.repo, "studio:upload-ip:" + hash(this.repo.key.toString("hex") + ip), period, 40);
      const id = previous?.id ?? randomUUID();
      const object = store?.prepare(bytes, id);
      if (previous) {
        this.repo.run("UPDATE studio_jobs SET state='processing',created_at=? WHERE id=?", this.repo.now(), id);
      } else {
        this.repo.run(
          "INSERT INTO studio_jobs(id,session_hash,request_key,kind,choices,state,image,created_at) VALUES(?,?,?,?,?,?,?,?)",
          id, session.token_hash, input.requestKey, kind, source,
          object ? "processing" : "approved", object?.reference ?? bytes, this.repo.now(),
        );
      }
      return { artId: id, repeated: false, object };
    });
    const { artId, repeated, object } = reservation;
    if (object) {
      try {
        await object.save();
        await this.repo.transaction(() => {
          this.requireSession(cookieToken, csrf);
          this.repo.run("UPDATE studio_jobs SET state='approved' WHERE id=? AND state='processing'", artId);
        });
      } catch (error) {
        await this.repo.run("UPDATE studio_jobs SET state='failed' WHERE id=? AND state='processing'", artId);
        throw error;
      }
    }
    return { artId, repeated };
  }
  async expirePhotos() {
    const store = this.repo.artworkStore;
    if (!store) return;
    const cutoff = new Date(this.repo.clock().getTime() - 15 * 60000).toISOString();
    const expired = await this.repo.transaction(() => {
      const rows = this.repo.all(
        "SELECT id,image FROM studio_jobs WHERE choices LIKE 'photo:%' AND event_id IS NULL AND direct_card_id IS NULL AND created_at<=? AND session_hash IN (SELECT token_hash FROM studio_sessions WHERE expires_at<=?) ORDER BY created_at LIMIT 16",
        cutoff,
        this.repo.now(),
      );
      for (const row of rows) this.repo.run("UPDATE studio_jobs SET state='failed' WHERE id=?", row.id);
      return rows;
    });
    for (const row of expired) {
      await store.remove(row.image);
      await this.repo.run("DELETE FROM studio_jobs WHERE id=? AND state='failed'", row.id);
    }
  }
  async generate(cookieToken, csrf, input, ip) {
    keys(input, [
      "kind",
      "requestKey",
      "occasion",
      "palette",
      "artwork",
      "motif",
    ]);
    if (!["card", "invitation"].includes(input.kind))
      fail(422, "Choose a card or invitation.");
    const { kind, ...selection } = input;
    const choices = cardChoices(selection);
    const session = this.requireSession(cookieToken, csrf);
    const serialized = JSON.stringify({
      kind,
      ...choices,
      requestKey: undefined,
    });
    const reservation = this.repo.transaction(() => {
      if (!this.media.available || !this.repo.flags().assistance)
        fail(
          503,
          "AI artwork is not enabled yet. You can still personalize every template.",
          "ai_not_configured",
        );
      const previous = this.repo.one(
        "SELECT * FROM studio_jobs WHERE session_hash=? AND request_key=?",
        session.token_hash,
        choices.requestKey,
      );
      if (previous) {
        if (previous.choices !== serialized)
          fail(409, "That reference belongs to another design.");
        if (previous.state === "approved") return { previous };
        fail(
          409,
          "That attempt has already started or finished. Choose a template or start a new allowed attempt.",
        );
      }
      if (
        this.repo.one(
          "SELECT id FROM studio_jobs WHERE session_hash=? AND state='processing'",
          session.token_hash,
        )
      )
        fail(409, "Wait for your current design to finish.");
      const size = this.repo.one(
        "SELECT coalesce((SELECT sum(length(image)) FROM card_art),0)+coalesce((SELECT sum(length(image)) FROM studio_jobs),0) AS n",
      ).n;
      const pending = this.repo.one(
        "SELECT (SELECT count(*) FROM studio_jobs WHERE state='processing')+(SELECT count(*) FROM ai_card_jobs WHERE state='processing') AS n",
      ).n;
      if (size + (pending + 1) * 1500000 > 33554432)
        fail(
          429,
          "The artwork collection is full. Choose a template for now.",
          "art_storage_limit",
        );
      const period = dayInZone(this.repo.clock(), "America/New_York"),
        ipKey = hash(this.repo.key.toString("hex") + ip);
      consume(this.repo, "ai:global", period, AI_POLICY.maxGlobal);
      consume(this.repo, "ai:ip:" + ipKey, period, AI_POLICY.maxPerIp);
      consume(this.repo, "ai:studio-ip:" + ipKey, period, 2);
      consume(this.repo, "ai:studio-session:" + session.token_hash, period, 2);
      const id = randomUUID();
      this.repo.run(
        "INSERT INTO studio_jobs(id,session_hash,request_key,kind,choices,state,created_at) VALUES(?,?,?,?,?,'processing',?)",
        id,
        session.token_hash,
        choices.requestKey,
        kind,
        serialized,
        this.repo.now(),
      );
      return { id };
    });
    if (reservation.previous)
      return { artId: reservation.previous.id, repeated: true };
    try {
      const rendered = await this.media.renderArtwork(
        choices,
        kind,
        session.token_hash,
      );
      const image = await this.repo.persistArtwork(rendered);
      this.repo.transaction(() => {
        this.requireSession(cookieToken, csrf);
        if (!this.media.available || !this.repo.flags().assistance)
          fail(409, "AI artwork was paused while your design was being made.");
        this.repo.run(
          "UPDATE studio_jobs SET state='approved',image=? WHERE id=?",
          image,
          reservation.id,
        );
      });
      return { artId: reservation.id, repeated: false };
    } catch (error) {
      this.repo.run(
        "UPDATE studio_jobs SET state=? WHERE id=?",
        error.code === "art_blocked" ? "blocked" : "failed",
        reservation.id,
      );
      throw error;
    }
  }
  // Called within the owned event write. Detach a replaced cover for existing
  // expired-upload cleanup and revoke all reads in the same transaction.
  replaceCover(eventId, previous, next, cookieToken, enabled) {
    if (next) {
      if (!enabled) fail(409, "Photo uploads are paused. Choose a library cover.");
      const session = this.requireSession(cookieToken);
      const claimed = this.repo.run(
        "UPDATE studio_jobs SET event_id=? WHERE id=? AND session_hash=? AND choices LIKE 'photo:cover:%' AND kind='invitation' AND state='approved' AND event_id IS NULL AND guest_id IS NULL AND direct_card_id IS NULL",
        eventId, next, session.token_hash,
      );
      if (!claimed.changes) fail(404, "Choose your cover photo again.");
    }
    if (previous) this.repo.run(
      "UPDATE studio_jobs SET state='blocked',event_id=NULL WHERE id=? AND event_id=? AND choices LIKE 'photo:cover:%'",
      previous, eventId,
    );
  }
  authorize(design, context, cookieToken) {
    if (!design?.artId) return;
    const row = this.repo.one(
      "SELECT * FROM studio_jobs WHERE id=? AND state='approved' AND kind=?",
      design.artId,
      design.kind,
    );
    if (!row || row.choices.startsWith("photo:cover:"))
      fail(
        404,
        "Your design artwork is unavailable. Choose a template or create another design.",
      );
    if (row.direct_card_id || row.cart_line_id)
      fail(404, "This artwork belongs to a private direct card.");
    if (row.event_id) {
      if (
        row.event_id !== context.eventId ||
        (row.guest_id ?? null) !== (context.guestId ?? null)
      )
        fail(404, "This artwork belongs to a different invitation or card.");
      return;
    }
    const session = this.requireSession(cookieToken);
    if (row.session_hash !== session.token_hash)
      fail(404, "Your private design artwork could not be found.");
    this.repo.run(
      "UPDATE studio_jobs SET event_id=?,guest_id=? WHERE id=?",
      context.eventId,
      context.guestId ?? null,
      row.id,
    );
  }
  image(cookieToken, id) {
    const session = this.requireSession(cookieToken);
    const row = this.repo.one(
      "SELECT * FROM studio_jobs WHERE id=? AND session_hash=? AND state='approved' AND choices NOT LIKE 'photo:cover:%'",
      id,
      session.token_hash,
    );
    if (!row) fail(404, "Design artwork not found.");
    return row;
  }
  hostImage(app, session, id) {
    const host = app.requireHost(session);
    const row = this.repo.one(
      "SELECT s.* FROM studio_jobs s JOIN events e ON e.id=s.event_id WHERE s.id=? AND e.owner_id=? AND s.state='approved'",
      id,
      host.id,
    );
    if (!row) fail(404, "Design artwork not found.");
    return row;
  }
  stationeryArtwork(eventId,id) {
    if (!id) fail(404,"Artwork is unavailable.");
    const row = this.repo.one("SELECT * FROM studio_jobs WHERE id=? AND event_id=? AND kind='invitation' AND guest_id IS NULL AND state='approved' AND choices NOT LIKE 'photo:cover:%'", id,eventId);
    if (!row) fail(404,"Artwork is unavailable.");
    return row;
  }
  guestImage(app, token, guestCookie, id) {
    const { event, session } = app.guestSession(token, guestCookie);
    const row = this.repo.one(
      "SELECT * FROM studio_jobs WHERE id=? AND event_id=? AND state='approved' AND ((kind='invitation' AND guest_id IS NULL) OR (kind='card' AND guest_id=?))",
      id,
      event.id,
      session.guest_id,
    );
    if (!row) fail(404, "Design artwork not found.");
    const window = windowFor(event, this.repo.clock());
    if (row.choices.startsWith("photo:cover:") &&
        guestCover(event, window) !== "photo:" + id)
      fail(404, "Cover photo not found.");
    if (row.kind === "invitation" && ["closed", "paused"].includes(window))
      fail(404, "Design artwork not found.");
    return row;
  }
}
