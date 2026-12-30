import {detailsChecks} from "../../tests/guest-details-fixture.mjs";
import {mixedChecks} from "../../tests/mixed-fixture.mjs";
import { googleChecks } from "../../tests/google-fixture.mjs";
import {contactChecks} from "../../tests/contacts-fixture.mjs";
import {orderChecks} from "../../tests/cart-order-fixture.mjs";
import {paymentChecks} from "../../tests/cart-payment-fixture.mjs";
import {cartChecks} from "../../tests/cart-fixture.mjs";
import { randomUUID } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./helpers.mjs";
import { card, Agent } from "../../tests/helpers.mjs";
import { stripeFixture } from "../../tests/billing-fixture.mjs";
import { migrate, migrationManifest } from "../migrate.mjs";
import { authFixture } from "../../tests/auth-fixture.mjs";
import { cardDesignWithNote, createDesign } from "../../../src/modules/design/contracts.ts";
import { aiOptions } from "../../../src/modules/media/catalog.ts";
import { PrivateArtwork } from "../artwork.mjs";
import { mkdtemp, copyFile, readdir, writeFile, rm, readFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { SqliteReviewRepository } from "../../adapters/sqlite.mjs";
import { tables } from "../tables.mjs";
import { PostgresRateLimiter } from "../rate-limit.mjs";
import { paypalFixture } from "../../tests/paypal-fixture.mjs";
import {verifiedSender, directPayload} from "../../tests/direct-payment-fixture.mjs";

test("PostgreSQL request limits are atomic across runtime instances and retain no raw identifiers", async (t) => {
  const f = await fixture(t);
  let now = Date.now() - 120000;
  const one = new PostgresRateLimiter(f.pool, f.key, () => now);
  const two = new PostgresRateLimiter(f.pool, f.key, () => now);
  const scope = "fixture-only-address-and-account";
  const outcomes = await Promise.allSettled(Array.from({length: 12}, (_, i) => (i % 2 ? one : two).consume(scope, 3)));
  assert.equal(outcomes.filter((x) => x.status === "fulfilled").length, 3);
  for (const x of outcomes.filter((x) => x.status === "rejected")) assert.equal(x.reason.status, 429);
  await assert.rejects(new PostgresRateLimiter(f.pool, f.key, () => now).consume(scope, 3), (e) => e.status === 429);
  await one.consume("different-scope", 3);
  const stored = (await f.admin.query("SELECT * FROM platform.request_limits")).rows;
  assert.equal(stored.length, 2);
  assert(!JSON.stringify(stored).includes(scope));
  assert(stored.every((row) => /^[a-f0-9]{64}$/.test(row.scope_hash)));
  now += 180000;
  await two.consume(scope, 3);
  await one.prune();
  assert.equal((await f.admin.query("SELECT count(*) n FROM platform.request_limits")).rows[0].n, "1");
});

test("PostgreSQL PayPal capture, verified replay and refund retain one durable entitlement", async (t) => {
  const paypal = paypalFixture({liveMode: true});
  const f = await ready(t, {billingOptions: {enabled: true, paypal: paypal.options}});
  const entry = await f.guest.call(f.path + "/cards", "POST", card("pg-paypal-card-reference"));
  assert.equal(entry.status, 201);
  const prefix = f.path + "/billing";
  const q = await f.guest.call(prefix + "/quotes", "POST", {product: "premium-card", cardId: entry.data.entry.id, requestKey: "pg-paypal-order-reference"});
  assert.equal(q.status, 201, JSON.stringify(q.data));
  const path = prefix + "/orders/" + q.data.order.id;
  const opened = await f.guest.call(path + "/checkout", "POST", {provider: "paypal"});
  assert.equal(opened.status, 200, JSON.stringify(opened.data));
  const value = [...paypal.sessions.values()][0];
  value.status = "APPROVED";
  assert.equal((await f.guest.call(path)).data.order.entitled, false);
  assert([401, 403].includes((await f.other.call(path + "/capture", "POST", {})).status));
  const captured = await f.guest.call(path + "/capture", "POST", {});
  assert.equal(captured.status, 200, JSON.stringify(captured.data));
  assert.equal(captured.data.order.entitled, true);
  const resource = paypal.captureResource(value.id), id = "PGPAYPALREPLAY12345";
  assert.equal((await paypal.webhook(f.base, "PAYMENT.CAPTURE.COMPLETED", resource, {id})).status, 200);
  assert.equal((await paypal.webhook(f.base, "PAYMENT.CAPTURE.COMPLETED", resource, {id})).data.repeated, true);
  const refund = {id: "PGREFUND12345", status: "COMPLETED", amount: {value: "4.99", currency_code: "USD"}, links: [{rel: "up", href: "https://api.paypal.com/v2/payments/captures/" + resource.id}]};
  paypal.refunds.set(refund.id, refund);
  assert.equal((await paypal.webhook(f.base, "PAYMENT.CAPTURE.REFUNDED", refund)).status, 200);
  assert.equal((await paypal.webhook(f.base, "PAYMENT.CAPTURE.COMPLETED", resource)).status, 200);
  assert.equal((await f.guest.call(path)).data.order.entitled, false);
  const saved = await f.repo.one("SELECT status FROM billing_orders WHERE id=?", q.data.order.id);
  assert.equal(saved.status, "refunded");
  assert.equal((await f.repo.one("SELECT count(*) n FROM billing_refunds")).n, 1);
});

test("PostgreSQL fixes the new guest and personal card quotes at $2.99 without allowing unpaid delivery", async (t) => {
  const stripe = stripeFixture({ cardPriceMinor: 299 });
  const f = await ready(t, {
    billingOptions: { ...stripe.options, cardPriceMinor: 299, fetcher: stripe.fetcher },
    smsOptions: { mode: "outbox" },
  });
  const input = card("pg-collection-guest-card");
  const design = cardDesignWithNote(createDesign("card", f.event.type, "blank"), input.note);
  const payload = { ...input, gif: undefined, style: "blank", design };
  assert.equal((await f.guest.call(f.path + "/cards", "POST", payload)).status, 402);
  const draft = await f.guest.call(f.path + "/card-drafts", "POST", { ...payload, premiumEdition: "gilded" });
  assert.equal(draft.status, 201, JSON.stringify(draft.data));
  const quote = await f.guest.call(f.path + "/billing/quotes", "POST", {
    product: "premium-card",
    cardId: draft.data.entry.id,
    requestKey: "pg-collection-guest-quote",
  });
  assert.equal(quote.status, 201, JSON.stringify(quote.data));
  assert.equal(quote.data.order.amountMinor, 299);
  const billingPath = f.path + "/billing/orders/" + quote.data.order.id;
  assert.equal((await f.guest.call(billingPath + "/checkout", "POST", { provider: "stripe" })).status, 200);
  assert.equal((await stripe.webhook(f.base, "checkout.session.completed", stripe.pay())).status, 200);
  assert.equal((await f.guest.call(billingPath)).data.order.entitled, true);
  const hostPath = "/api/host/events/" + f.event.id;
  assert(!(await f.host.call(hostPath + "/book")).data.entries.some(entry => entry.id === draft.data.entry.id));
  const sentGuest = await f.guest.call(f.path + "/card-drafts/" + draft.data.entry.id + "/send", "POST", {});
  assert.equal(sentGuest.status, 201, JSON.stringify(sentGuest.data));
  assert((await f.host.call("/api/host/workspace")).data.entries.some(entry => entry.id === draft.data.entry.id));
  assert((await f.host.call(hostPath + "/book")).data.entries.some(entry => entry.id === draft.data.entry.id));
  await verifiedSender(f.host);
  const personal = await f.host.call("/api/direct/cards", "POST", directPayload());
  assert.equal(personal.status, 201, JSON.stringify(personal.data));
  const personalPath = "/api/direct/cards/" + personal.data.card.id;
  const personalQuote = await f.host.call(personalPath + "/quote", "POST", {});
  assert.equal(personalQuote.status, 200, JSON.stringify(personalQuote.data));
  assert.equal(personalQuote.data.order.amountMinor, 299);
  assert.equal((await f.host.call(personalPath + "/send", "POST", { confirmed: true })).status, 402);
});

test("every canonical SQLite application table and column has a PostgreSQL migration counterpart", async (t) => {
  const f = await fixture(t),
    canonical = new SqliteReviewRepository(":memory:", { seed: false, sentHistory: true });
  t.after(() => canonical.close());
  const names = canonical.all(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name<>'review_schema_versions'",
  );
  for (const { name } of names) {
    assert(tables[name], "Missing PostgreSQL mapping for " + name);
    const [schema, table] = tables[name].split(".");
    const expected = canonical
      .all('PRAGMA table_info("' + name + '")')
      .map((row) => row.name);
    const actual = (
      await f.admin.query(
        "SELECT column_name FROM information_schema.columns WHERE table_schema=$1 AND table_name=$2 ORDER BY ordinal_position",
        [schema, table],
      )
    ).rows
      .map((row) => row.column_name)
      .filter((column) => column !== "rowid");
    assert.deepEqual(
      actual,
      expected,
      "Add a companion PostgreSQL migration for " +
        name +
        "; never regenerate an applied baseline.",
    );
  }
});

test("PostgreSQL book consent, moderation and owner-only export preserve their shared contracts", async (t) => {
  const f = await ready(t),
    before = (
      await f.repo.one(
        "SELECT count(*) total FROM cards WHERE event_id=?",
        f.event.id,
      )
    ).total,
    allowed = await f.guest.call(
      f.path + "/cards",
      "POST",
      card("pg-book-allowed-reference", true),
    ),
    privateNote = await f.guest.call(
      f.path + "/cards",
      "POST",
      card("pg-book-private-reference", false),
    );
  assert.equal(allowed.status, 201);
  assert.equal(privateNote.status, 201);
  const path = "/api/host/events/" + f.event.id,
    book = await f.host.call(path + "/book");
  assert.equal(book.status, 200, JSON.stringify(book.data));
  assert(book.data.entries.some((entry) => entry.id === allowed.data.entry.id));
  assert(
    !book.data.entries.some((entry) => entry.id === privateNote.data.entry.id),
  );
  assert.equal(
    (
      await f.host.call("/api/host/cards/" + allowed.data.entry.id, "PATCH", {
        action: "hide",
      })
    ).status,
    200,
  );
  assert(
    !(await f.host.call(path + "/book")).data.entries.some(
      (entry) => entry.id === allowed.data.entry.id,
    ),
  );
  const exported = await f.host.call(path + "/export", "POST", {});
  assert.equal(exported.status, 200, JSON.stringify(exported.data));
  assert.equal(exported.data.total, before + 1);
  assert(
    exported.data.entries.some(
      (entry) => entry.id === privateNote.data.entry.id,
    ),
  );
  assert(
    !exported.data.entries.some((entry) => entry.id === allowed.data.entry.id),
  );
  assert(
    [401, 403].includes(
      (await f.other.call(path + "/export", "POST", {})).status,
    ),
  );
});

async function ready(t, options = {}) {
  const f = await fixture(t, options);
  await f.host.login();
  const workspace = await f.host.call("/api/host/workspace");
  assert.equal(workspace.status, 200);
  f.event = workspace.data.events[0];
  f.path = "/api/invitations/" + f.event.token;
  assert.equal((await f.guest.call(f.path)).status, 200);
  return f;
}
test("PostgreSQL migration failures roll back DDL and edited applied migrations are rejected", async (t) => {
  const f = await fixture(t),
    directory = await mkdtemp(join(tmpdir(), "dcb-pg-migration-test-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  for (const name of await readdir(new URL("../migrations/", import.meta.url)))
    await copyFile(
      new URL("../migrations/" + name, import.meta.url),
      join(directory, name),
    );
  const location = pathToFileURL(directory + "/");
  await writeFile(
    join(directory, "999-failing.sql"),
    "CREATE TABLE platform.must_rollback(id TEXT); SELECT 1/0;",
  );
  await assert.rejects(
    migrate(f.admin, { directory: location }),
    (error) => error.code === "22012",
  );
  assert.equal(
    (await f.admin.query("SELECT to_regclass('platform.must_rollback') value"))
      .rows[0].value,
    null,
  );
  await writeFile(
    join(directory, "001-application.sql"),
    "-- edited applied migration",
  );
  await assert.rejects(
    migrate(f.admin, { directory: location }),
    /migration_digest_mismatch/,
  );
  assert.equal(
    (await f.admin.query("SELECT count(*) n FROM platform.schema_migrations"))
      .rows[0].n,
    String(migrationManifest().length),
  );
});
test("PostgreSQL studio stores private artwork outside the database and serves full bytes only to its owner", async (t) => {
  const objects = new Map(),
    bucket = {
      async put(key, value) {
        objects.set(key, Buffer.from(value));
      },
      async get(key) {
        const value = objects.get(key);
        return value
          ? { size: value.length, arrayBuffer: async () => value }
          : null;
      },
    };
  const store = new PrivateArtwork(
    bucket,
    Buffer.alloc(32, 27).toString("hex"),
    "test",
  );
  const f = await fixture(t, {
    artworkStore: store,
    mediaOptions: { apiKey: "isolated-artwork-fixture", aiEnabled: true },
  });
  await f.repo.run(
    "UPDATE runtime_settings SET value='1' WHERE key='ai_cards_enabled'",
  );
  const image = Buffer.concat([
    Buffer.from("RIFF"),
    Buffer.alloc(4),
    Buffer.from("WEBP"),
    Buffer.alloc(600, 42),
  ]);
  f.media.renderArtwork = async () => image;
  assert.equal((await f.guest.call("/api/studio/session")).status, 200);
  const choices = Object.fromEntries(
    Object.entries(aiOptions).map(([key, values]) => [key, values[0]]),
  );
  const generated = await f.guest.call("/api/studio/art", "POST", {
    kind: "invitation",
    requestKey: "private-pg-artwork-reference",
    ...choices,
  });
  assert.equal(generated.status, 201, JSON.stringify(generated.data));
  const stored = await f.repo.one(
    "SELECT image,length(image) bytes FROM studio_jobs WHERE id=?",
    generated.data.artId,
  );
  assert(stored.image.length < image.length);
  assert.equal(stored.bytes, image.length);
  assert.equal(objects.size, 1);
  const path = "/api/studio/art/" + generated.data.artId,
    cookie = [...f.guest.jar.values()].map((value) => value.pair).join("; ");
  const response = await fetch(f.base + path, { headers: { cookie } });
  assert.equal(response.status, 200);
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), image);
  assert([401, 404].includes((await fetch(f.base + path)).status));
});

test("production photos stay in private encrypted storage, survive retries and keep claimed images on expiry", async (t) => {
  const objects = new Map();
  let failUpload = true;
  const bucket = {
    async put(key, bytes) {
      if (failUpload) {
        failUpload = false;
        throw Error("synthetic interrupted object write");
      }
      objects.set(key, Buffer.from(bytes));
    },
    async get(key) {
      const bytes = objects.get(key);
      return bytes ? { size: bytes.length, arrayBuffer: async () => bytes } : null;
    },
    async delete(key) { objects.delete(key); },
  };
  const provider = authFixture();
  const f = await fixture(t, {
    authOptions: provider.options,
    productionRuntime: { env: { DCB_STUDIO_UPLOADS: "true", MEDIA: bucket } },
  });
  assert.equal((await f.guest.call("/api/config")).data.studioUploads, true);
  const bytes = await readFile(new URL("../../../public/images/wedding-welcome-small.webp", import.meta.url));
  const upload = { kind: "invitation", image: bytes.toString("base64"), requestKey: randomUUID() };
  await f.host.call("/api/studio/session");
  await f.other.call("/api/studio/session");
  assert.equal((await f.host.call("/api/studio/photos", "POST", upload, { "x-csrf-token": "wrong" })).status, 403);
  assert.equal((await f.host.call("/api/studio/photos", "POST", upload)).status, 500);
  const reserved = await f.repo.one("SELECT id FROM studio_jobs WHERE request_key=?", upload.requestKey);
  const saved = await f.host.call("/api/studio/photos", "POST", upload);
  assert.equal(saved.status, 201, JSON.stringify(saved.data));
  const { artId } = saved.data;
  assert.equal(artId, reserved.id);
  assert.equal((await f.host.call("/api/studio/photos", "POST", upload)).status, 200);
  assert.equal((await f.host.call("/api/studio/photos", "POST", { ...upload, kind: "card" })).status, 409);
  assert.equal((await f.other.call("/api/studio/art/" + artId)).status, 404);
  const stored = await f.repo.one("SELECT image,length(image) bytes FROM studio_jobs WHERE id=?", artId);
  assert.equal(stored.bytes, bytes.length);
  assert(stored.image.subarray(0, 10).equals(Buffer.from("DCB_R2_V1:")));
  assert(![...objects.values()][0].includes(bytes));

  const orphan = await f.host.call("/api/studio/photos", "POST", { ...upload, requestKey: randomUUID() });
  assert.equal(orphan.status, 201, JSON.stringify(orphan.data));
  assert.equal(objects.size, 2);
  const cover = await f.host.call("/api/studio/photos", "POST", { ...upload, kind: "cover", requestKey: randomUUID() });
  assert.equal(cover.status, 201);
  const login = await f.host.call("/api/auth/login", "POST", { email: provider.initial.email, password: provider.initial.password });
  assert.equal(login.status, 200, JSON.stringify(login.data));
  const date = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const event = await f.host.call("/api/host/events", "POST", {
    title: "Private photo acceptance", hosts: "Production fixture", type: "Wedding", date, timezone: "UTC",
    cover: "photo:" + cover.data.artId,
    invitation: {
      ...createDesign("invitation", "Wedding", "blank"), artId,
      images: [{ id: "image-photo", source: "upload", alt: "Fixture", x: 0, y: 0, width: 100, height: 100, fit: "contain" }],
    },
  });
  assert.equal(event.status, 201, JSON.stringify(event.data));
  const { session_hash: studioSession } = await f.repo.one("SELECT session_hash FROM studio_jobs WHERE id=?", artId);
  await f.repo.run("UPDATE studio_sessions SET expires_at=? WHERE token_hash=?", "2000-01-01T00:00:00Z", studioSession);
  await f.repo.run("UPDATE studio_jobs SET created_at=? WHERE session_hash=?", "1999-01-01T00:00:00Z", studioSession);
  await f.production.studio.expirePhotos();
  assert.equal(objects.size, 2);
  assert.equal(await f.repo.one("SELECT id FROM studio_jobs WHERE id=?", orphan.data.artId), undefined);
  const cookie = [...f.host.jar.values()].map(value => value.pair).join("; ");
  const own = await fetch(f.base + "/api/host/studio-art/" + artId, { headers: { cookie } });
  assert.equal(own.status, 200);
  assert.equal(own.headers.get("cache-control"), "no-store");
  assert.deepEqual(Buffer.from(await own.arrayBuffer()), bytes);
  const coverUrl = f.base + "/api/host/studio-art/" + cover.data.artId;
  const photo = await fetch(coverUrl, { headers: { cookie } });
  assert.equal(photo.status, 200);
  assert.deepEqual(Buffer.from(await photo.arrayBuffer()), bytes);
  const stock = await f.host.call("/api/host/events/" + event.data.event.id, "PATCH",
    { cover: "wedding" }, { "if-match": String(event.data.event.revision) });
  assert.equal(stock.status, 200, JSON.stringify(stock.data));
  assert.equal((await fetch(coverUrl, { headers: { cookie } })).status, 404);
  await f.production.studio.expirePhotos();
  assert.equal(objects.size, 1);
});

test("production account drafts are encrypted and invitation email uses the scheduled private outbox", async (t) => {
  const provider = authFixture();
  const messages = [];
  const f = await fixture(t, {
    authOptions: provider.options,
    productionRuntime: {
      env: {
        DCB_COMPOSITION_DRAFTS: "true",
        DCB_INVITATION_EMAIL_MODE: "resend",
        DCB_AUTH_ORIGIN: "https://qa.example.test",
        DCB_BUSINESS_ADDRESS: "123 Synthetic Lane, Test City",
        DCB_OWNER_ALERT_EMAIL: "owner@example.test",
        RESEND_WEBHOOK_SECRET: randomUUID(),
        RESEND_API_KEY: "re_test_production_fixture_only",
        DCB_INVITATION_EMAIL_FROM: "TheDigitalCardBox <invitations@example.test>",
      },
      invitationFetcher: async (url, options) => {
        messages.push({ url, options });
        return Response.json({ id: randomUUID() });
      },
    },
  });
  const login = await f.host.call("/api/auth/login", "POST", { email: provider.initial.email, password: provider.initial.password });
  assert.equal(login.status, 200, JSON.stringify(login.data));
  assert.equal(login.data.account.registered, true);
  const { id: hostId } = login.data.account;
  const base = "/api/host/composition-drafts", id = randomUUID();
  assert.equal((await f.other.call(base)).status, 401);
  const label = "My private composition";
  const draft = await f.host.call(base + "/" + id, "POST", {
    scope: "card", name: label, design: createDesign("card", "Wedding", "blank"),
  });
  assert.equal(draft.status, 200, JSON.stringify(draft.data));
  assert.equal(draft.data.draft.id, id);
  const persisted = await f.repo.one("SELECT ciphertext FROM composition_drafts WHERE host_id=? AND id=?", hostId, id);
  assert(!persisted.ciphertext.includes(label));
  const secondBrowser = new Agent(f.base);
  assert.equal((await secondBrowser.call("/api/auth/login", "POST", { email: provider.initial.email, password: provider.initial.password })).status, 200);
  const reopened = await secondBrowser.call(base);
  assert.equal(reopened.status, 200, JSON.stringify(reopened.data));
  assert.equal(reopened.data.drafts[0].name, label);
  const removed = await secondBrowser.call(base + "/" + id, "DELETE", undefined, { "if-match": String(draft.data.draft.savedAt) });
  assert.equal(removed.status, 200, JSON.stringify(removed.data));
  assert.equal(removed.data.removed, true);

  const date = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const created = await f.host.call("/api/host/events", "POST", {
    title: "Private invitation acceptance", hosts: "Production fixture", date, type: "Wedding", timezone: "UTC", status: "published",
  });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const { event } = created.data;
  const stationery = "/api/host/events/" + event.id + "/stationery";
  const design = createDesign("invitation", "Wedding");
  const saved = await f.host.call(stationery, "POST", { name: "Release invitation", kind: "invitation", design });
  assert.equal(saved.status, 200, JSON.stringify(saved.data));
  assert.equal((await f.host.call(stationery + "/select", "POST", { designId: saved.data.id, designRevision: 1, eventRevision: event.revision })).status, 200);
  const params = {
    requestKey: randomUUID(), designId: saved.data.id, designRevision: 1, confirmed: true,
    recipients: [{ name: "Fixture", email: "delivered@resend.dev", emailSelected: true }],
  };
  assert.equal((await f.host.call(stationery + "/send", "POST", params)).status, 422);
  params.terms = true;
  const group = {
    ...params,
    requestKey: randomUUID(),
    recipients: [...params.recipients, { email: "second@example.test", emailSelected: true }],
  };
  const settings = f.production.direct.bulk;
  const postal = settings.address;
  settings.address = "";
  for (const path of ["/check", "/send"]) {
    const result = await f.host.call(stationery + path, "POST", group);
    assert.equal(result.status, 503);
    assert.match(JSON.stringify(result.data), /Group email is unavailable/);
  }
  settings.address = postal;
  assert.equal((await f.host.call(stationery + "/send", "POST", group)).status, 202);
  // Configuration changed between checkout and the scheduled delivery.
  settings.address = "";
  const sent = await f.host.call(stationery + "/send", "POST", params);
  assert.equal(sent.status, 202, JSON.stringify(sent.data));
  assert.equal(messages.length, 0);
  await f.production.flushInvitations();
  assert.equal((await f.host.call(stationery + "/send", "POST", params)).status, 200);
  await f.production.flushInvitations();
  assert.equal(messages.length, 1);
  assert.equal(messages[0].url, "https://api.resend.com/emails");
  assert.match(messages[0].options.headers["Idempotency-Key"], /^dcb-invitation-[a-f0-9-]{36}$/);
  const email = JSON.parse(messages[0].options.body);
  assert.deepEqual(email.to, ["delivered@resend.dev"]);
  assert(email.text.includes("/g/" + event.token + "/stationery/"));
  assert.match(email.text, /TheDigitalCardBox\nUnsubscribe/);
  assert(!email.text.includes(postal));
  assert(!email.text.includes(settings.owner));
  assert.equal(email.headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
  const delivery = (await f.host.call(stationery)).data.messages;
  assert.deepEqual(delivery.map((row) => row.state).sort(), ["accepted", "pending", "pending"]);
  const rows = await f.repo.all("SELECT recipient_ciphertext FROM invitation_messages WHERE event_id=?", event.id);
  assert(rows.every((row) => !row.recipient_ciphertext.includes(email.to[0])));
  settings.address = postal;
  await f.production.flushInvitations();
  await f.production.flushInvitations();
  assert.equal(messages.length, 3);
  for (const msg of messages.slice(1))
    assert(JSON.parse(msg.options.body).text.includes(postal));
});

test("PostgreSQL migrations repeat safely and runtime credentials cannot change schema, key identity or audit history", async (t) => {
  const f = await ready(t);
  await migrate(f.admin);
  assert.equal(
    (await f.admin.query("SELECT count(*) n FROM platform.schema_migrations"))
      .rows[0].n,
    String(migrationManifest().length),
  );
  for (const sql of [
    "ALTER FUNCTION platform.artwork_byte_length(bytea) SET search_path=public",
    "CREATE TABLE identity.unapproved(id text)",
    "CREATE TABLE public.unapproved(id text)",
    "UPDATE platform.deployment_metadata SET value='replace'",
    "DELETE FROM platform.audit_events",
  ])
    await assert.rejects(f.pool.query(sql), (error) => error.code === "42501");
  const role = (
    await f.pool.query(
      "SELECT rolsuper,rolcreatedb,rolcreaterole,rolbypassrls FROM pg_roles WHERE rolname=current_user",
    )
  ).rows[0];
  assert(Object.values(role).every((value) => value === false));
  assert.equal((await f.guest.call("/api/host/workspace")).status, 401);
  await f.other.login("other@digitalcardbox.test");
  assert.equal(
    (await f.other.call("/api/host/events/" + f.event.id)).status,
    404,
  );
});
test("PostgreSQL managed accounts retain provider identity, encrypted sessions and ownership across fresh browsers", async (t) => {
  const provider = authFixture(),
    f = await fixture(t, { authOptions: provider.options });
  const signed = await f.host.call("/api/auth/login", "POST", {
    email: provider.initial.email,
    password: provider.initial.password,
  });
  assert.equal(signed.status, 200, JSON.stringify(signed.data));
  assert.equal(signed.data.account.role, "host");
  const id = signed.data.account.id;
  const otherBrowser = new Agent(f.base);
  assert.equal(
    (
      await otherBrowser.call("/api/auth/login", "POST", {
        email: provider.initial.email,
        password: provider.initial.password,
      })
    ).data.account.id,
    id,
  );
  assert.equal(
    (
      await f.repo.one(
        "SELECT count(*) n FROM auth_subjects WHERE host_id=?",
        id,
      )
    ).n,
    1,
  );
  const row = await f.repo.one(
    "SELECT tokens_ciphertext FROM auth_sessions LIMIT 1",
  );
  assert(
    row.tokens_ciphertext && !row.tokens_ciphertext.includes("access_fixture"),
  );
  assert.equal((await f.host.call("/api/session", "DELETE", {})).status, 200);
  assert.equal((await f.host.call("/api/host/workspace")).status, 401);
});
test("PostgreSQL standalone card uses durable scoped OTP/outbox and private receipt without an account or hidden event", async (t) => {
  const f = await fixture(t),
    before = {
      events: (await f.repo.one("SELECT count(*) n FROM events")).n,
      hosts: (await f.repo.one("SELECT count(*) n FROM hosts")).n,
    };
  assert.equal((await f.host.call("/api/direct/session")).status, 200);
  const verification = await f.host.call("/api/direct/verification", "POST", {
    phone: "+12025550121",
    smsConsent: true,
  });
  assert.equal(verification.status, 200, JSON.stringify(verification.data));
  const outbox = await f.host.call("/api/direct/outbox");
  const code = outbox.data.messages
    .find((row) => row.kind === "verification")
    .body.match(/code: (\d{6})/)[1];
  assert.equal(
    (
      await f.host.call("/api/direct/verification/confirm", "POST", {
        challengeId: verification.data.challengeId,
        code,
      })
    ).status,
    200,
  );
  const created = await f.host.call("/api/direct/cards", "POST", {
    requestKey: crypto.randomUUID(),
    sender: { name: "Fictional Sender", email: "sender@example.test" },
    recipient: { name: "Fictional Recipient", phone: "+12025550122" },
    design: cardDesignWithNote(createDesign("card", "Birthday", "studio-cherry-v1"), "A few personal words from the test sender."),
    gift: null,
    privacyConsent: true,
    personalDelivery: true,
  });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const id = created.data.card.id;
  const sent = await f.host.call("/api/direct/cards/" + id + "/send", "POST", {
    confirmed: true,
  });
  assert.equal(sent.status, 200, JSON.stringify(sent.data));
  assert.equal(
    (await f.repo.one("SELECT count(*) n FROM events")).n,
    before.events,
  );
  assert.equal(
    (await f.repo.one("SELECT count(*) n FROM hosts")).n,
    before.hosts,
  );
  const contact = await f.repo.one(
    "SELECT sender_ciphertext,note_ciphertext FROM direct_cards WHERE id=?",
    id,
  );
  assert(!contact.sender_ciphertext.includes("sender@example.test"));
  assert(contact.note_ciphertext);
  await f.other.call("/api/direct/session");
  assert.equal((await f.other.call("/api/direct/cards/" + id)).status, 404);
  const messages = (await f.host.call("/api/direct/outbox")).data.messages;
  assert(messages.some((row) => row.kind === "recipient"));
  assert(messages.some((row) => row.kind === "receipt"));
});
test("PostgreSQL keeps accepted notes through session expiry and closure, rejects duplicate/conflicting submissions, and enforces same-event FKs", async (t) => {
  const f = await ready(t),
    input = card("postgres-note-idempotency");
  const results = await Promise.all([
    f.guest.call(f.path + "/cards", "POST", input),
    f.guest.call(f.path + "/cards", "POST", input),
  ]);
  assert(
    results.every((r) => [200, 201].includes(r.status)),
    JSON.stringify(results.map((r) => r.data)),
  );
  assert.equal(results[0].data.entry.id, results[1].data.entry.id);
  const changed = await f.guest.call(f.path + "/cards", "POST", {
    ...input,
    note: "A different private note.",
  });
  assert.equal(changed.status, 409);
  const before = await f.host.call("/api/host/workspace");
  assert(
    before.data.entries.some((row) => row.id === results[0].data.entry.id),
  );
  await f.repo.run(
    "UPDATE guest_sessions SET expires_at='2020-01-01T00:00:00.000Z'",
  );
  assert.equal(
    (await f.host.call("/api/host/workspace")).data.entries.length,
    before.data.entries.length,
  );
  const foreign = (
    await f.repo.all(
      "SELECT id FROM event_guests WHERE event_id<>?",
      f.event.id,
    )
  )[0];
  if (foreign)
    await assert.rejects(
      f.repo.run(
        "UPDATE cards SET guest_id=? WHERE id=?",
        foreign.id,
        results[0].data.entry.id,
      ),
      (e) => e.code === "23503",
    );
  const event = await f.host.call("/api/host/events/" + f.event.id);
  assert.equal(
    (
      await f.host.call(
        "/api/host/events/" + f.event.id,
        "PATCH",
        { status: "paused" },
        { "if-match": String(event.data.event.revision) },
      )
    ).status,
    200,
  );
  assert(
    (await f.host.call("/api/host/workspace")).data.entries.some(
      (row) => row.id === results[0].data.entry.id,
    ),
  );
});
test("PostgreSQL unit of work rolls back all effects and serializes concurrent quota/idempotency mutations", async (t) => {
  const f = await ready(t);
  await assert.rejects(
    f.repo.transaction(async () => {
      await f.repo.run(
        "INSERT INTO usage_counters(scope,period,used) VALUES('pg-rollback','test',1)",
      );
      throw new Error("abort");
    }),
  );
  assert.equal(
    await f.repo.one("SELECT 1 FROM usage_counters WHERE scope='pg-rollback'"),
    undefined,
  );
  const second = new f.db.constructor(f.pool);
  await Promise.all(
    [f.db, second].map((db) =>
      db.transaction(async () => {
        const prior = await db.one(
          "SELECT used FROM usage_counters WHERE scope='pg-concurrent' AND period='test'",
        );
        if (!prior)
          await db.run(
            "INSERT INTO usage_counters(scope,period,used) VALUES('pg-concurrent','test',1)",
          );
        else
          await db.run(
            "UPDATE usage_counters SET used=used+1 WHERE scope='pg-concurrent' AND period='test'",
          );
      }),
    ),
  );
  assert.equal(
    (
      await f.repo.one(
        "SELECT used FROM usage_counters WHERE scope='pg-concurrent'",
      )
    ).used,
    2,
  );
});
test("PostgreSQL premium order requires verified Stripe settlement, handles replay and revokes after full refund", async (t) => {
  const stripe = stripeFixture(),
    f = await ready(t, {
      billingOptions: { ...stripe.options, fetcher: stripe.fetcher },
    });
  const sent = await f.guest.call(
    f.path + "/cards",
    "POST",
    card("pg-billing-card-reference"),
  );
  assert.equal(sent.status, 201);
  const prefix = f.path + "/billing";
  const quote = await f.guest.call(prefix + "/quotes", "POST", {
    product: "premium-card",
    cardId: sent.data.entry.id,
    requestKey: "pg-billing-quote-reference",
  });
  assert.equal(quote.status, 201, JSON.stringify(quote.data));
  const id = quote.data.order.id;
  const checkout = await f.guest.call(
    prefix + "/orders/" + id + "/checkout",
    "POST",
    {},
  );
  assert.equal(checkout.status, 200, JSON.stringify(checkout.data));
  assert.equal(
    (await f.guest.call(prefix + "/orders/" + id)).data.order.entitled,
    false,
  );
  const paid = stripe.pay();
  for (let i = 0; i < 2; i++)
    assert.equal(
      (
        await stripe.webhook(f.base, "checkout.session.completed", paid, {
          id: "evt_pg_settlement_repeat",
        })
      ).status,
      200,
    );
  assert.equal(
    (await f.guest.call(prefix + "/orders/" + id)).data.order.entitled,
    true,
  );
  const refund = {
    id: "re_pg_full_refund",
    livemode: false,
    payment_intent: paid.payment_intent,
    amount: 499,
    currency: "usd",
    status: "succeeded",
  };
  stripe.refunds.set(refund.id, refund);
  assert.equal(
    (await stripe.webhook(f.base, "refund.updated", refund)).status,
    200,
  );
  const refunded = await f.guest.call(prefix + "/orders/" + id);
  assert.equal(refunded.data.order.entitled, false);
  assert.equal(refunded.data.order.status, "refunded");
  assert.equal(refunded.data.order.refundedMinor, 499);
});


test("PostgreSQL standalone PayPal uses its own buyer/order/refund records and preserves explicit Send", async (t) => {
 const paypal=paypalFixture({liveMode:true});
 const f=await fixture(t,{smsOptions:{mode:"outbox"},billingOptions:{enabled:true,paypal:paypal.options}});
 await verifiedSender(f.host);
 const made=await f.host.call("/api/direct/cards","POST",directPayload());
 assert.equal(made.status,201,JSON.stringify(made.data));
 const quote=await f.host.call(`/api/direct/cards/${made.data.card.id}/quote`,"POST",{});
 assert.equal(quote.status,200,JSON.stringify(quote.data));
 const path=`/api/direct/orders/${quote.data.order.id}`;
 const opened=await f.host.call(path+"/checkout","POST",{provider:"paypal"});
 assert.equal(opened.status,200,JSON.stringify(opened.data));
 const providerOrder=[...paypal.sessions.values()][0];providerOrder.status="APPROVED";
 const approved=await f.host.call(path);
 assert.equal(approved.data.card.order.entitled,false);assert.equal(approved.data.card.order.canCapture,true);
 const captured=await f.host.call(path+"/capture","POST",{});
 assert.equal(captured.status,200,JSON.stringify(captured.data));
 assert.equal(captured.data.card.order.entitled,true);assert.equal(captured.data.card.status,"draft");
 const resource=paypal.captureResource(providerOrder.id);
 assert.equal((await paypal.webhook(f.base,"PAYMENT.CAPTURE.COMPLETED",resource)).status,200);
 assert.equal((await f.repo.one("SELECT count(*) n FROM billing_orders")).n,0);
 assert.equal((await f.repo.one("SELECT count(*) n FROM billing_direct_orders WHERE entitled=1")).n,1);
 await f.operator.login("operator@digitalcardbox.test");
 const refunded=await f.operator.call(`/api/admin/direct-cards/${quote.data.order.id}/refund`,"POST",{});
 assert.equal(refunded.status,200,JSON.stringify(refunded.data));assert.equal(refunded.data.order.entitled,false);
 assert.equal((await paypal.webhook(f.base,"PAYMENT.CAPTURE.COMPLETED",resource)).status,200);
 assert.equal((await f.host.call(path)).data.card.order.entitled,false);
 assert.equal((await f.repo.one("SELECT count(*) n FROM billing_direct_refunds")).n,1);
});

test("PostgreSQL account billing persists one customer reference and scopes history to its host", async (t) => {
  const stripe = stripeFixture();
  const customers = new Map();
  const fetcher = async (url, init = {}) => {
    const path = new URL(url).pathname,
      params = new URLSearchParams(init.body);
    if (path === "/v1/customers") {
      const key = init.headers["Idempotency-Key"];
      if (!customers.has(key))
        customers.set(key, "cus_pgaccount" + customers.size);
      return Response.json({ id: customers.get(key), livemode: false });
    }
    if (path === "/v1/billing_portal/sessions")
      return Response.json({
        customer: params.get("customer"),
        livemode: false,
        url: "https://billing.stripe.com/p/session/test_private",
      });
    if (path === "/v1/payment_methods")
      return Response.json({ data: [], has_more: false });
    return stripe.fetcher(url, init);
  };
  const f = await ready(t, { billingOptions: { ...stripe.options, fetcher } });
  const history = await f.host.call("/api/billing/account");
  assert.equal(history.status, 200, JSON.stringify(history.data));
  assert.deepEqual(history.data.transactions, []);
  for (let n = 0; n < 2; n++) {
    const result = await f.host.call("/api/billing/account/portal", "POST", {});
    assert.equal(result.status, 200, JSON.stringify(result.data));
  }
  assert.equal(customers.size, 1);
  assert.equal(
    (await f.repo.one("SELECT count(*) n FROM billing_customers")).n,
    1,
  );
  assert.deepEqual(
    (await f.host.call("/api/billing/account/payment-methods")).data.cards,
    [],
  );
  assert.equal((await f.other.call("/api/billing/account")).status, 401);
});

test("PostgreSQL stores and serves the selected stationery send snapshot", async (t) => {
  const f = await ready(t);
  const path = "/api/host/events/" + f.event.id + "/stationery";
  const design = createDesign("invitation", f.event.type);
  const saved = await f.host.call(path, "POST", {name:"Garden invitation",kind:"invitation",design});
  assert.equal(saved.status,200,JSON.stringify(saved.data));
  const chosen = await f.host.call(path+"/select","POST",{designId:saved.data.id,designRevision:1,eventRevision:f.event.revision});
  assert.equal(chosen.status,200,JSON.stringify(chosen.data));
  const queued = await f.host.call(path+"/send","POST",{requestKey:"12345678-1234-1234-1234-123456789012",designId:saved.data.id,designRevision:1,confirmed:true,terms:true,recipients:[{name:"Guest",email:"guest@example.test",phone:"",emailSelected:true,smsSelected:false}]});
  assert.equal(queued.status,202,JSON.stringify(queued.data));
  assert.equal((await f.host.call(path)).data.messages[0].state,"test-queued");
  const delivery = await f.guest.call(f.path+"/stationery/"+queued.data.batchId);
  assert.equal(delivery.status,200,JSON.stringify(delivery.data));
  assert.equal(delivery.data.design.template,design.template);
});


test("production email-only Personal Cards send through the private PostgreSQL queue", async (t) => {
  const messages = [];
  const f = await fixture(t, { productionRuntime: {
    env: { DCB_SMS_MODE: "off", DCB_DIRECT_EMAIL_MODE: "resend", RESEND_API_KEY: "re_test_production_fixture_only", DCB_DIRECT_EMAIL_FROM: "TheDigitalCardBox <cards@example.test>" },
    directEmailFetcher: async (url, options) => {
      assert.equal(url, "https://api.resend.com/emails");
      assert.match(options.headers["Idempotency-Key"], /^dcb-personal-[a-f0-9-]{36}$/);
      messages.push(JSON.parse(options.body));
      return Response.json({ id: randomUUID() });
    },
  } });
  f.production.direct.emailDelivery.publicOrigin = f.base;
  const session = await f.host.call("/api/direct/session");
  assert.equal(session.data.configuration.smsReady, false);
  assert.equal(session.data.configuration.emailReady, true);
  const address = "sender@example.test";
  const challenge = await f.host.call("/api/direct/email/verification", "POST", { email: address, emailConsent: true });
  assert.equal(challenge.status, 200, JSON.stringify(challenge.data));
  assert.equal(messages.length, 1);
  assert.deepEqual(messages[0].to, [address]);
  const code = messages[0].text.match(/code: (\d{6})/)[1];
  assert.equal((await f.host.call("/api/direct/email/verification/confirm", "POST", { challengeId: challenge.data.challengeId, code })).data.verifiedEmail, address);
  const input = directPayload({ deliveryChannel: "email", recipient: { name: "Fixture Recipient", email: "recipient@example.test" } });
  input.design.premiumEdition = undefined;
  const created = await f.host.call("/api/direct/cards", "POST", input);
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const path = `/api/direct/cards/${created.data.card.id}/send`;
  assert.equal((await f.host.call(path, "POST", { confirmed: true })).status, 200);
  assert.equal((await f.host.call(path, "POST", { confirmed: true })).status, 200);
  assert.equal(messages.length, 3);
  const recipientMessage = messages.find(message => message.to[0] === input.recipient.email);
  const token = recipientMessage.text.match(/\/card\/([A-Za-z0-9_-]{43})/)[1];
  const guest = await f.guest.call("/api/direct/received/" + token);
  assert.equal(guest.status, 200);
  assert.ok(!JSON.stringify(guest.data).includes(address));
  assert.ok(!JSON.stringify(guest.data).includes(input.recipient.email));
  assert.equal((await f.other.call("/api/direct/email/outbox")).status, 401);
  const emailRows = await f.admin.query("SELECT count(*) AS n FROM platform.direct_email_outbox WHERE state='accepted'");
  assert.equal(emailRows.rows[0].n, "3");
});

test("PostgreSQL promotion quotes and signed complimentary checkout retain an exact zero total", async t => {
  const stripe = stripeFixture();
  const f = await ready(t,{billingOptions:{...stripe.options,fetcher:stripe.fetcher}});
  const host = (await f.host.call("/api/session")).data.account.id;
  const { createPromotion } = await import("../../postgres-runtime/promotions.mjs");
  await f.repo.transaction(() => createPromotion(f.repo,host,{
    code:"PGFREE",name:"Complimentary test",kind:"percent",value:100,product:"premium-card",audience:"public",
    startsAt:new Date(Date.now()-60000).toISOString(),endsAt:new Date(Date.now()+60000).toISOString(),maxUses:1,
  }));
  const sent = await f.guest.call(f.path+"/cards","POST",card("pg-promotion-card"));
  assert.equal(sent.status,201);
  const quote = await f.guest.call(f.path+"/billing/quotes","POST",{product:"premium-card",cardId:sent.data.entry.id,requestKey:"pg-promotion-reference",promotionCode:"PGFREE"});
  assert.equal(quote.status,201,JSON.stringify(quote.data));
  assert.equal(quote.data.order.amountMinor,0);
  const path = f.path+"/billing/orders/"+quote.data.order.id;
  assert.equal((await f.guest.call(path+"/checkout","POST",{})).status,200);
  assert.equal((await stripe.webhook(f.base,"checkout.session.completed",stripe.pay())).status,200);
  assert.equal((await f.guest.call(path)).data.order.entitled,true);
});

test("PostgreSQL verifies managed owner MFA and enforces named developer grants", async t => {
  const { authFixture } = await import("../../tests/auth-fixture.mjs");
  const auth = authFixture({mfa:true});
  const f = await fixture(t,{authOptions:auth.options,ownerSubject:auth.initial.id});
  const login = await f.host.call("/api/auth/login","POST",{email:auth.initial.email,password:auth.initial.password});
  assert.equal(login.status,200);
  const setup = await f.host.call("/api/admin/mfa","POST",{action:"enroll"});
  assert.equal(setup.status,200,JSON.stringify(setup.data));
  assert.equal((await f.host.call("/api/admin/mfa","POST",{action:"verify",factorId:setup.data.factorId,code:"123456"})).status,200);
  const dev = auth.add("pg-developer@example.invalid");
  const signedIn = await f.other.call("/api/auth/login","POST",{email:dev.email,password:dev.password});
  assert.equal(signedIn.status,200);
  const accountId = signedIn.data.account.id;
  const grant = await f.host.call("/api/admin/access","POST",{action:"grant",accountId,expectedEmail:dev.email,expiresAt:new Date(Date.now()+86400000).toISOString()});
  assert.equal(grant.status,200,JSON.stringify(grant.data));
  assert.equal((await f.other.call("/api/admin/mfa")).data.role,"developer");
  assert.equal((await f.other.call("/api/admin/access")).status,403);
  assert.equal((await f.host.call("/api/admin/access","POST",{action:"revoke",accountId})).status,200);
  assert.equal((await f.other.call("/api/admin/mfa")).status,403);
});

test("PostgreSQL freezes the $14.99 keepsake subtotal and settles the discounted host order", async t => {
  const stripe = stripeFixture();
  const f = await ready(t, {billingOptions: {...stripe.options, payToKeep: true, fetcher: stripe.fetcher}});
  const host = (await f.host.call("/api/session")).data.account.id;
  const { createPromotion } = await import("../../postgres-runtime/promotions.mjs");
  await f.repo.transaction(() => createPromotion(f.repo, host, {
    code: "BOOK5", name: "Keepsake offer", kind: "amount", value: 500, product: "event-book", audience: "public",
    startsAt: new Date(Date.now()-60000).toISOString(), endsAt: new Date(Date.now()+60000).toISOString(), maxUses: 1,
  }));
  await f.repo.run("UPDATE events SET date='2025-01-01' WHERE id=?", f.event.id);
  const input = { product: "event-book", eventId: f.event.id, requestKey: randomUUID(), promotionCode: "BOOK5" };
  const result = await f.host.call("/api/billing/quotes", "POST", input);
  assert.equal(result.status, 201, JSON.stringify(result.data));
  const { order } = result.data;
  assert.equal(order.originalAmountMinor, 1499);
  assert.equal(order.amountMinor, 999);
  const path = "/api/billing/orders/" + order.id;
  assert.equal((await f.host.call(path + "/checkout", "POST", {})).status, 200);
  const paid = stripe.pay();
  assert.equal(paid.amount_subtotal, 1499);
  assert.equal(paid.amount_total, 999);
  assert.equal((await stripe.webhook(f.base, "checkout.session.completed", paid)).status, 200);
  assert.equal((await f.host.call(path)).data.order.entitled, true);
  await assert.rejects(f.admin.query("UPDATE billing.order_items SET amount_minor = 1498 WHERE order_id = $1", [order.id]), {code:"23514"});
});

test("PostgreSQL cart isolates sessions, revisions and invalid rows",async t=>cartChecks(await fixture(t)));

for(const provider of ["stripe","paypal"])test("PostgreSQL cart purchase and selected refunds with "+provider,t=>paymentChecks(t,fixture,provider));

test("PostgreSQL cart limited receipt and corrections",t=>orderChecks(t,fixture));

test("PostgreSQL contacts verify origin and ownership",async t=>contactChecks(await fixture(t)));

test("PostgreSQL Google contacts scopes, ownership, replay and expiry",t=>googleChecks(t,fixture));

for(const mode of ["open","closed","free"])test("PostgreSQL mixed invitations "+mode,t=>mixedChecks(t,fixture,mode));

test("PostgreSQL guest details are private and respect consent",t=>detailsChecks(t,fixture));
