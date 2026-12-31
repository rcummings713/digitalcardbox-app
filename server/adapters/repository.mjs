import {
  storedCardDesign,
  cardDesignWithNote,
} from "../../src/modules/design/contracts.ts";
import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  randomUUID,
  scryptSync,
} from "node:crypto";
import { hash, secret } from "../domain/identity.mjs";
import { fail } from "../domain/events.mjs";

const workspaceGroups = ["events", "entries", "gifts"];
function decodeWorkspaceCursor(value) {
  if (value === undefined || value === "") return null;
  if (value === "end") return "end";
  if (
    typeof value !== "string" ||
    value.length > 400 ||
    !/^[A-Za-z0-9_-]+$/.test(value)
  )
    fail(422, "Choose a valid workspace page.");
  try {
    const decoded = JSON.parse(
      Buffer.from(value, "base64url").toString("utf8"),
    );
    if (
      !Array.isArray(decoded) ||
      decoded.length !== 2 ||
      typeof decoded[0] !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(decoded[0]) ||
      !Number.isFinite(Date.parse(decoded[0])) ||
      typeof decoded[1] !== "string" ||
      !/^[A-Za-z0-9_-]{1,100}$/.test(decoded[1])
    )
      throw new Error();
    return decoded;
  } catch {
    fail(422, "Choose a valid workspace page.");
  }
}
function encodeWorkspaceCursor(row) {
  return Buffer.from(JSON.stringify([row.created_at, row.id])).toString(
    "base64url",
  );
}
const exportableCards =
  "event_id=? AND delivery_state='delivered' AND removed_at IS NULL AND hidden=0";

export class ReviewRepository {
  constructor(
    db,
    {
      clock = () => new Date(),
      seed = true,
      key,
      migrations,
      transactionRunner,
      passwordHasher,
      artworkStore,
      artistRelease,
    } = {},
  ) {
    this.db = db;
    this.clock = clock;
    this.key = key;
    this.transactionRunner = transactionRunner;
    this.artworkStore = artworkStore;
    this.artistRelease = artistRelease;
    this.passwordHasher =
      passwordHasher ??
      ((password, salt) => scryptSync(password, salt, 64).toString("hex"));
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS review_schema_versions (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)",
    );
    // Explicit IDs let concurrent additive migrations reserve distinct versions;
    // existing string entries retain their original sequential numbering.
    migrations.forEach((entry, index) => {
      const { version, sql } =
        typeof entry === "string" ? { version: index + 1, sql: entry } : entry;
      if (
        !Number.isSafeInteger(version) ||
        version < 1 ||
        typeof sql !== "string"
      )
        throw new Error("Invalid migration descriptor");
      if (
        !this.one(
          "SELECT 1 FROM review_schema_versions WHERE version=?",
          version,
        )
      )
        this.transaction(() => this.db.exec(sql));
    });
    if (seed && !this.one("SELECT 1 FROM hosts LIMIT 1")) this.seed();
    // The marker begins with a control character rejected by all request text
    // validation, so a user identifier can never be mistaken for ciphertext.
    this.transaction(() => {
      for (const table of ["gift_destinations", "gift_intents"])
        for (const row of this.all(`SELECT rowid,identifier FROM ${table}`)) {
          if (!row.identifier.startsWith("\u0001DCB1:"))
            this.run(
              `UPDATE ${table} SET identifier=? WHERE rowid=?`,
              this.sealIdentifier(row.identifier),
              row.rowid,
            );
        }
      // Repair gift-first events accepted before the lifecycle lock was applied.
      this.run(
        "UPDATE events SET locked_at=(SELECT min(created_at) FROM gift_intents WHERE event_id=events.id),revision=revision+1 WHERE locked_at IS NULL AND EXISTS(SELECT 1 FROM gift_intents WHERE event_id=events.id)",
      );
    });
  }
  now() {
    return this.clock().toISOString();
  }
  persistArtwork(image) {
    return this.artworkStore ? this.artworkStore.put(image) : image;
  }
  readArtwork(image) {
    return this.artworkStore ? this.artworkStore.read(image) : image;
  }
  one(sql, ...values) {
    return this.db.prepare(sql).get(...values);
  }
  all(sql, ...values) {
    return this.db.prepare(sql).all(...values);
  }
  run(sql, ...values) {
    return this.db.prepare(sql).run(...values);
  }
  transaction(work) {
    if (this.transactionRunner) return this.transactionRunner(work);
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = work();
      this.db.exec("COMMIT");
      return result;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }
  encrypt(value) {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.key, iv);
    const ciphertext = Buffer.concat([
      cipher.update(value, "utf8"),
      cipher.final(),
    ]);
    return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString(
      "base64url",
    );
  }
  decrypt(value) {
    const bytes = Buffer.from(value, "base64url");
    const cipher = createDecipheriv(
      "aes-256-gcm",
      this.key,
      bytes.subarray(0, 12),
    );
    cipher.setAuthTag(bytes.subarray(12, 28));
    return Buffer.concat([
      cipher.update(bytes.subarray(28)),
      cipher.final(),
    ]).toString("utf8");
  }
  event(row, { guest = false } = {}) {
    const share = this.one(
      "SELECT * FROM share_links WHERE event_id=? AND revoked_at IS NULL",
      row.id,
    );
    return {
      id: row.id,
      token: share ? this.decrypt(share.token_ciphertext) : "",
      title: row.title,
      hosts: row.hosts,
      type: row.type,
      date: row.date,
      timezone: row.timezone,
      location: row.location,
      welcome: row.welcome,
      status: row.status,
      cover: row.cover,
      bookLayout: row.book_layout,
      ...(row.invitation_json
        ? { invitation: JSON.parse(row.invitation_json) }
        : {}),
      ...(row.save_the_date_json
        ? { saveTheDate: JSON.parse(row.save_the_date_json) }
        : {}),
      destinations: this.destinations(row.id).filter(
        (d) => !guest || (d.enabled && d.confirmed),
      ),
      ...(!guest ? { revision: row.revision, locked: !!row.locked_at } : {}),
    };
  }
  card(row) {
    return {
      id: row.id,
      eventId: row.event_id,
      name: row.name,
      note: row.note,
      style: row.style,
      ...(row.art_id ? { artId: row.art_id } : {}),
      ...(row.design_json
        ? { design: cardDesignWithNote(JSON.parse(row.design_json), row.note) }
        : {}),
      ...(row.gif ? { gif: row.gif } : {}),
      premium: this.premiumStatus?.(row.id) ?? false,
      ...(row.premium_edition ? { premiumEdition: row.premium_edition } : {}),
      consent: !!row.consent,
      ...(row.relationship ? { relationship: row.relationship } : {}),
      ...(row.opened_at ? { openedAt: row.opened_at } : {}),
      ...(row.favorite ? { favorite: true } : {}),
      ...(row.thanked ? { thanked: true } : {}),
      hidden: !!row.hidden,
      createdAt: row.created_at,
    };
  }
  flags() {
    return Object.fromEntries(
      this.all("SELECT * FROM flags").map((row) => [row.key, !!row.enabled]),
    );
  }
  audit(hostId, action, eventId = null) {
    this.run(
      "INSERT INTO audit VALUES (?,?,?,?,?)",
      randomUUID(),
      hostId,
      eventId,
      action,
      this.now(),
    );
  }
  newLink(eventId) {
    const token = secret();
    const generation = this.one(
      "SELECT coalesce(max(generation),0)+1 AS n FROM share_links WHERE event_id=?",
      eventId,
    ).n;
    this.run(
      "INSERT INTO share_links VALUES(?,?,?,?,?,NULL,?)",
      randomUUID(),
      eventId,
      hash(token),
      this.encrypt(token),
      generation,
      this.now(),
    );
    return token;
  }
  createEvent(ownerId, value, id = randomUUID()) {
    this.run(
      "INSERT INTO events (id,owner_id,title,hosts,type,date,timezone,location,welcome,status,cover,book_layout,created_at,invitation_json,save_the_date_json) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
      id,
      ownerId,
      value.title,
      value.hosts,
      value.type,
      value.date,
      value.timezone,
      value.location,
      value.welcome,
      value.status,
      value.cover,
      value.bookLayout ?? "editorial",
      this.now(),
      value.invitation ? JSON.stringify(value.invitation) : null,
      value.saveTheDate ? JSON.stringify(value.saveTheDate) : null,
    );
    this.newLink(id);
    return this.event(this.one("SELECT * FROM events WHERE id=?", id));
  }
  sealIdentifier(value) {
    return "\u0001DCB1:" + this.encrypt(value);
  }
  openIdentifier(value) {
    return value.startsWith("\u0001DCB1:")
      ? this.decrypt(value.slice(6))
      : value;
  }
  destinations(eventId) {
    return this.all(
      "SELECT * FROM gift_destinations WHERE event_id=? ORDER BY service",
      eventId,
    ).map((row) => ({
      service: row.service,
      recipient: row.recipient,
      identifier: this.openIdentifier(row.identifier),
      version: row.version,
      enabled: !!row.enabled,
      confirmed: !!row.confirmed,
      previewOnly: !!row.preview_only,
    }));
  }
  saveDestination(eventId, value) {
    this.run(
      `INSERT INTO gift_destinations VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(event_id,service) DO UPDATE SET recipient=excluded.recipient, identifier=excluded.identifier, version=excluded.version, enabled=excluded.enabled, confirmed=excluded.confirmed, preview_only=excluded.preview_only`,
      eventId,
      value.service,
      value.recipient,
      this.sealIdentifier(value.identifier),
      value.version,
      +value.enabled,
      +value.confirmed,
      +value.previewOnly,
    );
    this.run("UPDATE events SET revision=revision+1 WHERE id=?", eventId);
  }
  gift(row) {
    return {
      id: row.id,
      eventId: row.event_id,
      entryId: row.entry_id ?? undefined,
      name: row.name,
      alias: row.alias,
      service: row.service,
      amount: row.amount,
      reference: row.reference,
      status: row.status,
      previewOnly: !!row.preview_only,
      date: row.created_at.slice(0, 10),
    };
  }
  giftByRequest(guestId, requestKey) {
    const row = this.one(
      "SELECT * FROM gift_intents WHERE guest_id=? AND request_key=?",
      guestId,
      requestKey,
    );
    return row
      ? { ...row, identifier: this.openIdentifier(row.identifier) }
      : row;
  }
  insertGift(eventId, guestId, input, destination) {
    const id = randomUUID();
    this.run(
      "INSERT INTO gift_intents (id,event_id,guest_id,request_key,entry_id,name,alias,service,amount,reference,destination_version,recipient,identifier,preview_only,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
      id,
      eventId,
      guestId,
      input.requestKey,
      input.entryId || null,
      input.name,
      input.alias,
      destination.service,
      input.amount,
      input.reference,
      destination.version,
      destination.recipient,
      this.sealIdentifier(destination.identifier),
      +destination.previewOnly,
      this.now(),
    );
    this.run(
      "UPDATE events SET locked_at=coalesce(locked_at,?),revision=revision+1 WHERE id=?",
      this.now(),
      eventId,
    );
    return this.one("SELECT * FROM gift_intents WHERE id=?", id);
  }
  ownedGift(hostId, id) {
    return this.one(
      "SELECT g.* FROM gift_intents g JOIN events e ON e.id=g.event_id WHERE e.owner_id=? AND g.id=?",
      hostId,
      id,
    );
  }
  workspace(host, cursors = {}) {
    if (
      !cursors ||
      typeof cursors !== "object" ||
      Array.isArray(cursors) ||
      Object.keys(cursors).some((key) => !workspaceGroups.includes(key))
    )
      fail(422, "Choose a valid workspace page.");
    const definitions = {
      events: {
        from: "events e",
        where: "e.owner_id=?",
        alias: "e",
        limit: 100,
        map: (row) => this.event(row),
      },
      entries: {
        from: "cards c JOIN events e ON e.id=c.event_id",
        where:
          "e.owner_id=? AND c.delivery_state='delivered' AND c.removed_at IS NULL",
        alias: "c",
        limit: 1000,
        map: (row) => this.card(row),
      },
      gifts: {
        from: "gift_intents g JOIN events e ON e.id=g.event_id",
        where: "e.owner_id=?",
        alias: "g",
        limit: 1000,
        map: (row) => this.gift(row),
      },
    };
    const pages = {},
      totals = {},
      next = {};
    for (const group of workspaceGroups) {
      const { from, where, alias, limit, map } = definitions[group];
      const cursor = decodeWorkspaceCursor(cursors[group]);
      totals[group] = this.one(
        `SELECT count(*) AS n FROM ${from} WHERE ${where}`,
        host.id,
      ).n;
      if (cursor === "end") {
        pages[group] = [];
        next[group] = null;
        continue;
      }
      const after = cursor
        ? ` AND (${alias}.created_at < ? OR (${alias}.created_at = ? AND ${alias}.id < ?))`
        : "";
      const values = cursor
        ? [host.id, cursor[0], cursor[0], cursor[1]]
        : [host.id];
      const rows = this.all(
        `SELECT ${alias}.* FROM ${from} WHERE ${where}${after} ORDER BY ${alias}.created_at DESC,${alias}.id DESC LIMIT ?`,
        ...values,
        limit + 1,
      );
      const page = rows.slice(0, limit);
      pages[group] = page.map(map);
      next[group] =
        rows.length > limit ? encodeWorkspaceCursor(page.at(-1)) : null;
    }
    return {
      version: 1,
      events: pages.events,
      entries: pages.entries,
      gifts: pages.gifts,
      pagination: { totals, next },
      flags: this.flags(),
      profile: {
        name: host.name,
        email: host.email,
        reducedMotion: !!host.reduced_motion,
      },
      audit: this.all(
        "SELECT action FROM audit WHERE actor_id=? ORDER BY created_at DESC LIMIT 50",
        host.id,
      ).map((row) => row.action),
    };
  }
  exportableCardCount(eventId) {
    return this.one(
      `SELECT count(*) AS n FROM cards WHERE ${exportableCards}`,
      eventId,
    ).n;
  }
  exportCardsPage(eventId, after, limit = 500) {
    const total = this.exportableCardCount(eventId);
    const condition = after
      ? " AND (created_at > ? OR (created_at = ? AND id > ?))"
      : "";
    const values = after ? [eventId, after[0], after[0], after[1]] : [eventId];
    const rows = this.all(
      `SELECT * FROM cards WHERE ${exportableCards}${condition} ORDER BY created_at,id LIMIT ?`,
      ...values,
      limit + 1,
    );
    const page = rows.slice(0, limit);
    return {
      entries: page.map((row) => this.card(row)),
      total,
      next:
        rows.length > limit ? [page.at(-1).created_at, page.at(-1).id] : null,
    };
  }
  seed() {
    this.transaction(() => {
      for (const [id, email, name, role] of [
        ["review-host", "host@digitalcardbox.test", "Jamie", "host"],
        ["review-other", "other@digitalcardbox.test", "Alex", "host"],
        [
          "review-operator",
          "operator@digitalcardbox.test",
          "Site operator",
          "operator",
        ],
      ]) {
        const salt = randomBytes(16).toString("hex");
        const password = this.passwordHasher("CardBoxReview!2026", salt);
        this.run(
          "INSERT INTO hosts (id,email,name,role,password_salt,password_hash) VALUES(?,?,?,?,?,?)",
          id,
          email,
          name,
          role,
          salt,
          password,
        );
      }
      for (const key of ["gifts", "gifs", "assistance", "books", "newEvents"])
        this.run("INSERT INTO flags VALUES(?,?)", key, 1);
      const date = new Date(this.clock());
      date.setUTCDate(date.getUTCDate() + 7);
      this.createEvent(
        "review-host",
        {
          title: "A little star is on the way",
          hosts: "Jamie & Riley",
          type: "Baby shower",
          date: date.toISOString().slice(0, 10),
          timezone: "America/New_York",
          location: "Our home",
          welcome:
            "A little one, so much love. Leave a wish or a memory for our growing family.",
          status: "published",
          cover: "flowers",
        },
        "test-baby-shower",
      );
      for (const [service, identifier] of [
        ["Venmo", "@digitalcardbox-preview"],
        ["Cash App", "$CardBoxPreview"],
        ["Zelle", "gift@example.invalid"],
      ]) {
        this.run(
          "INSERT INTO gift_destinations VALUES(?,?,?,?,1,1,1,1)",
          "test-baby-shower",
          service,
          "Jamie & Riley",
          identifier,
        );
      }
      const messages = [
        [
          "Norma",
          "The universe is full of a million little stars ... but none will shine as much as your beautiful baby Boy !",
          "little-star",
          "cosmic",
          1,
        ],
        [
          "Jordan",
          "Here’s to tiny hands, big adventures, and all the beautiful firsts ahead. So much love to your growing family.",
          "botanical",
          "hearts",
          1,
        ],
        [
          "Sam",
          "A little note just for the two of you. You are going to be wonderful parents.",
          "arch",
          null,
          0,
        ],
      ];
      for (const [name, note, style, gif, consent] of messages) {
        const guestId = randomUUID();
        this.run(
          "INSERT INTO event_guests VALUES(?,?,?)",
          guestId,
          "test-baby-shower",
          this.now(),
        );
        this.run(
          "INSERT INTO cards (id,event_id,guest_id,request_key,name,note,style,gif,consent,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)",
          randomUUID(),
          "test-baby-shower",
          guestId,
          randomUUID(),
          name,
          note,
          style,
          gif,
          consent,
          this.now(),
        );
      }
      this.run(
        "UPDATE events SET locked_at=? WHERE id=?",
        this.now(),
        "test-baby-shower",
      );
      this.audit(
        "review-host",
        "Test card box created with fictional cards.",
        "test-baby-shower",
      );
    });
  }
  findHost(email) {
    return this.one("SELECT * FROM hosts WHERE email=?", email);
  }
  host(id) {
    return this.one(
      "SELECT h.*, EXISTS(SELECT 1 FROM auth_subjects a WHERE a.host_id=h.id) AS registered FROM hosts h WHERE h.id=?",
      id,
    );
  }
  hostSession(tokenHash) {
    return this.one(
      "SELECT * FROM host_sessions WHERE token_hash=? AND expires_at>?",
      tokenHash,
      this.now(),
    );
  }
  putHostSession(tokenHash, hostId, csrf, expires) {
    this.run("DELETE FROM host_sessions WHERE expires_at<=?", this.now());
    this.run(
      "INSERT INTO host_sessions (token_hash,host_id,csrf_token,expires_at) VALUES(?,?,?,?)",
      tokenHash,
      hostId,
      csrf,
      expires,
    );
  }
  dropHostSession(tokenHash) {
    this.run("DELETE FROM host_sessions WHERE token_hash=?", tokenHash);
  }
  ownedEvent(hostId, id) {
    return this.one(
      "SELECT * FROM events WHERE id=? AND owner_id=?",
      id,
      hostId,
    );
  }
  updateEvent(id, value) {
    this.run(
      "UPDATE events SET title=?,hosts=?,type=?,date=?,timezone=?,location=?,welcome=?,status=?,cover=?,book_layout=?,invitation_json=?,save_the_date_json=?,revision=revision+1 WHERE id=?",
      value.title,
      value.hosts,
      value.type,
      value.date,
      value.timezone,
      value.location,
      value.welcome,
      value.status,
      value.cover,
      value.bookLayout,
      value.invitation ? JSON.stringify(value.invitation) : null,
      value.saveTheDate ? JSON.stringify(value.saveTheDate) : null,
      id,
    );
  }
  rotateLink(eventId) {
    this.run("DELETE FROM guest_sessions WHERE event_id=?", eventId);
    this.run(
      "UPDATE share_links SET revoked_at=? WHERE event_id=? AND revoked_at IS NULL",
      this.now(),
      eventId,
    );
    const token = this.newLink(eventId);
    this.run("UPDATE events SET revision=revision+1 WHERE id=?", eventId);
    return token;
  }
  resolveLink(tokenHash) {
    return this.one(
      "SELECT e.*,s.id AS share_id FROM share_links s JOIN events e ON e.id=s.event_id WHERE s.token_hash=? AND s.revoked_at IS NULL AND e.status<>?",
      tokenHash,
      "draft",
    );
  }
  guestSession(tokenHash, eventId, shareId) {
    return this.one(
      "SELECT * FROM guest_sessions WHERE token_hash=? AND event_id=? AND share_id=? AND expires_at>?",
      tokenHash,
      eventId,
      shareId,
      this.now(),
    );
  }
  putGuestSession(tokenHash, eventId, shareId, csrf, expires) {
    const id = randomUUID();
    this.run("DELETE FROM guest_sessions WHERE expires_at<=?", this.now());
    this.run("INSERT INTO event_guests VALUES(?,?,?)", id, eventId, this.now());
    this.run(
      "INSERT INTO guest_sessions VALUES(?,?,?,?,?,?)",
      tokenHash,
      eventId,
      id,
      shareId,
      csrf,
      expires,
    );
    return id;
  }
  cardByRequest(guestId, key) {
    return this.one(
      "SELECT * FROM cards WHERE guest_id=? AND request_key=?",
      guestId,
      key,
    );
  }
  insertCard(eventId, guestId, value, draftEdition) {
    const id = randomUUID();
    this.run(
      "INSERT INTO cards (id,event_id,guest_id,request_key,name,note,style,gif,consent,created_at,art_id,design_json,delivery_state,premium_edition,relationship) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
      id,
      eventId,
      guestId,
      value.requestKey,
      value.name,
      value.note,
      value.style,
      value.gif,
      value.consent ? 1 : 0,
      this.now(),
      value.artId ?? null,
      value.design ? JSON.stringify(storedCardDesign(value.design)) : null,
      draftEdition ? "draft" : "delivered",
      draftEdition || null,
      value.relationship ?? null,
    );
    if (!draftEdition)
      this.run(
        "UPDATE events SET locked_at=coalesce(locked_at,?),revision=revision+1 WHERE id=?",
        this.now(),
        eventId,
      );
    return this.card(this.one("SELECT * FROM cards WHERE id=?", id));
  }
  guestCard(eventId, guestId, id) {
    return this.one(
      "SELECT * FROM cards WHERE id=? AND event_id=? AND guest_id=? AND removed_at IS NULL",
      id,
      eventId,
      guestId,
    );
  }
  ownedCard(hostId, id) {
    return this.one(
      "SELECT c.* FROM cards c JOIN events e ON e.id=c.event_id WHERE c.id=? AND e.owner_id=? AND c.delivery_state='delivered' AND c.removed_at IS NULL",
      id,
      hostId,
    );
  }
  moderateCard(id, action) {
    if (action === "remove")
      this.run("UPDATE cards SET removed_at=? WHERE id=?", this.now(), id);
    else
      this.run(
        "UPDATE cards SET hidden=? WHERE id=?",
        action === "hide" ? 1 : 0,
        id,
      );
    this.run(
      "UPDATE events SET revision=revision+1 WHERE id=(SELECT event_id FROM cards WHERE id=?)",
      id,
    );
  }
  updateKeepsakeCard(id, action) {
    if (action === "open")
      this.run("UPDATE cards SET opened_at=COALESCE(opened_at,?) WHERE id=?", this.now(), id);
    else if (action === "favorite" || action === "unfavorite")
      this.run("UPDATE cards SET favorite=? WHERE id=?", action === "favorite" ? 1 : 0, id);
    else
      this.run("UPDATE cards SET thanked=? WHERE id=?", action === "thank" ? 1 : 0, id);
  }
  bookCards(eventId) {
    return this.all(
      "SELECT * FROM cards WHERE event_id=? AND delivery_state='delivered' AND consent=1 AND hidden=0 AND removed_at IS NULL ORDER BY created_at",
      eventId,
    ).map((row) => this.card(row));
  }
  saveProfile(hostId, value) {
    this.run(
      "UPDATE hosts SET name=COALESCE(?,name),reduced_motion=COALESCE(?,reduced_motion) WHERE id=?",
      value.name ?? null,
      value.reducedMotion === undefined ? null : value.reducedMotion ? 1 : 0,
      hostId,
    );
    return this.host(hostId);
  }
  setFlag(key, enabled) {
    this.run("UPDATE flags SET enabled=? WHERE key=?", enabled ? 1 : 0, key);
  }
  adminSummary() {
    return {
      events: this.all(
        "SELECT id,title,type,date,status FROM events ORDER BY created_at DESC LIMIT 100",
      ),
      totals: {
        events: this.one("SELECT count(*) AS n FROM events").n,
        cards: this.one(
          "SELECT count(*) AS n FROM cards WHERE delivery_state='delivered' AND removed_at IS NULL",
        ).n,
      },
      flags: this.flags(),
      audit: this.all(
        "SELECT action,created_at FROM audit ORDER BY created_at DESC LIMIT 50",
      ),
    };
  }
  close() {
    this.db.close();
  }
}
