import { artistRelease, releaseArtwork } from "./artist-release.mjs";
import { googleOptions } from "../server/google-contacts.mjs";
import {bulkOptions} from "../server/send-limits.mjs";
import { keepsakePriceMinor } from "../src/modules/billing/pricing.ts";
import migration19 from "../server/migrations/019-flat-keepsake.sql";
import migration24 from "../server/migrations/024-sent-cards.sql";
import migration23 from "../server/migrations/023-template-review.sql";
import migration31 from "../server/migrations/031-prepaid.sql";
import migration33 from "../server/migrations/033-corporate-quantity.sql";
import migration32 from "../server/migrations/032-corporate.sql";
import migration30 from "../server/migrations/030-guest-details.sql";
import migration29 from "../server/migrations/029-cart-invitations.sql";
import migration28 from "../server/migrations/028-google-contacts.sql";
import migration27 from "../server/migrations/027-contacts.sql";
import migration26 from "../server/migrations/026-bulk-cart.sql";
import migration25 from "../server/migrations/025-delivery-retry.sql";
import migration22 from "../server/migrations/022-workspace-activity.sql";
import migration21 from "../server/migrations/021-template-project-history.sql";
import migration20 from "../server/migrations/020-designer-studio.sql";
import { directEmailOptions } from "../server/email-provider.mjs";
import migration17 from "../server/migrations/017-direct-card-email.sql";
import migration18 from "../server/migrations/018-promotions-access.sql";
import migration16 from "../server/migrations/016-composition-drafts.sql";
import migration15 from "../server/migrations/015-private-keepsake.sql";
import { renderPageMetadata, sitemap } from "./site-metadata.mjs";
import migration14 from "../server/migrations/014-invitation-delivery.sql";
import { invitationOptions } from "../server/invitation-service.mjs";
import migration13 from "../server/migrations/013-account-billing.sql";
import migration12 from "../server/migrations/012-card-collection-pricing.sql";
import { postgresFetch, postgresScheduled } from "./postgres.mjs";
import { approvedPreviewOrigin } from "./preview-origin.mjs";
import { smsOptions } from "../server/sms-provider.mjs";
import migration11 from "../server/migrations/011-direct-payment-methods.sql";
import migration10 from "../server/migrations/010-direct-cards.sql";
import { HostedReviewIdentity } from "../server/adapters/hosted-review-identity.mjs";
import { AuthService, authOptions } from "../server/auth-service.mjs";
import migration7 from "../server/migrations/007-managed-accounts-card-drafts.sql";
import migration9 from "../server/migrations/009-product-wallets.sql";
import migration8 from "../server/migrations/008-recent-authentication.sql";
import { BillingService, supportedEvents } from "../server/billing-service.mjs";
import { inspectStripeSetup } from "../server/billing-setup.mjs";
import { billingOptions } from "../server/billing-options.mjs";
import migration6 from "../server/migrations/006-product-checkout.sql";
import { DurableObject } from "cloudflare:workers";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import {
  authorizedOperations,
  configuredKey,
  healthyBackup,
  productionConfiguration,
  storeName,
} from "./environment.mjs";
import { decryptSnapshot, restoreSnapshot, writeBackup } from "./backup.mjs";
import { ReviewRepository } from "../server/adapters/repository.mjs";
import { createApiHandler, devStorageLimit } from "../server/http.mjs";
import { MediaService } from "../server/media-service.mjs";
import migration1 from "../server/migrations/001-local-review.sql";
import migration2 from "../server/migrations/002-gift-routing.sql";
import migration3 from "../server/migrations/003-media-feedback.sql";
import migration4 from "../server/migrations/004-design-studio.sql";
import migration5 from "../server/migrations/005-stationery-paypal.sql";

class DurableSqlite {
  constructor(storage) {
    this.storage = storage;
  }
  exec(sql) {
    this.storage.sql.exec(sql);
  }
  prepare(sql) {
    return {
      get: (...values) => this.storage.sql.exec(sql, ...values).toArray()[0],
      all: (...values) => this.storage.sql.exec(sql, ...values).toArray(),
      run: (...values) => {
        const result = this.storage.sql.exec(sql, ...values);
        return { changes: result.rowsWritten };
      },
    };
  }
  close() {}
}
export class ReviewStore extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.smsStorage = ctx.storage;
    this.environment = env;
    this.ready = ctx.blockConcurrencyWhile(async () => {
      let key;
      if (env.DCB_ENV === "prod") {
        if (!configuredKey(env.DCB_DATA_ENCRYPTION_KEY))
          throw new Error("production_data_key_missing");
        key = Buffer.from(env.DCB_DATA_ENCRYPTION_KEY, "hex");
        const fingerprint = createHash("sha256").update(key).digest("hex");
        const previous = await ctx.storage.get("dataKeyFingerprint");
        if (previous && previous !== fingerprint)
          throw new Error("production_data_key_mismatch");
        await ctx.storage.put("dataKeyFingerprint", fingerprint);
      } else {
        key = await ctx.storage.get("invitationEncryptionKey");
        if (!key) {
          key = randomBytes(32);
          await ctx.storage.put("invitationEncryptionKey", key);
        }
      }
      this.repo = new ReviewRepository(new DurableSqlite(ctx.storage), {
        key: Buffer.from(key),
        artistRelease: artistRelease(env),
        seed: env.DCB_ENV !== "prod",
        migrations: [
          migration1,
          migration2,
          migration3,
          migration4,
          migration5,
          migration6,
          migration7,
          migration8,
          { version: 9, sql: migration9 },
          { version: 10, sql: migration10 },
          { version: 11, sql: migration11 },
          { version: 12, sql: migration12 },
          { version: 13, sql: migration13 },
          { version: 14, sql: migration14 },
          { version: 15, sql: migration15 },
          { version: 16, sql: migration16 },
          { version: 17, sql: migration17 },
          { version: 18, sql: migration18 },
          { version: 19, sql: migration19 },
          { version: 20, sql: migration20 },
          { version: 21, sql: migration21 },
          { version: 22, sql: migration22 },
          ...(env.DCB_ENV === "dev" ? [{ version: 23, sql: migration23 }] : []),
          ...(["dev", "test"].includes(env.DCB_ENV) ? [{ version: 24, sql: migration24 }] : []),
          { version: 25, sql: migration25 },
          { version: 26, sql: migration26 },
          { version: 27, sql: migration27 },
          { version: 28, sql: migration28 },
          { version: 29, sql: migration29 },
          { version: 30, sql: migration30 },
          { version: 31, sql: migration31 },
          { version: 32, sql: migration32 },
          { version: 33, sql: migration33 },
        ],
        transactionRunner: (work) => ctx.storage.transactionSync(work),
        passwordHasher: () => "00".repeat(64),
      });
      if (env.DCB_ENV === "prod")
        this.repo.transaction(() => {
          for (const flag of [
            "gifts",
            "gifs",
            "assistance",
            "books",
            "newEvents",
          ])
            this.repo.run(
              "INSERT OR IGNORE INTO flags(key,enabled) VALUES(?,1)",
              flag,
            );
        });
      this.media = new MediaService(this.repo, {
        apiKey: env.OPENAI_API_KEY || "",
        aiEnabled: env.AI_CARDS_ENABLED === "true",
      });
      this.billing = new BillingService(this.repo, billingOptions(env));
      this.auth = new AuthService(this.repo, authOptions(env));
      this.handler = createApiHandler(this.repo, {
        secureCookies: env.DCB_LOCAL_TEST !== "true",
        hosted: true,
        environment: env.DCB_ENV,
        reviewSessions: env.DCB_ENV !== "prod",
        production: env.DCB_ENV === "prod",
        ownerSubject: env.DCB_ADMIN_OWNER_SUBJECT || "",
        developerStudio: env.DCB_ENV === "dev",
        devAdminGrant: env.DCB_ENV === "dev" && !env.DCB_PREVIEW_BASE_ORIGIN
          ? env.DCB_DEV_ADMIN_GRANT : undefined,
        devStudioAdmin: env.DCB_ENV === "dev" && !env.DCB_PREVIEW_BASE_ORIGIN
          ? env.DCB_DEV_STUDIO_ADMIN : undefined,
        includeNewCards: env.DCB_ENV === "dev" && env.DCB_INCLUDE_NEW_CARDS === "true",
        googleContacts: googleOptions(env),
        bulkCart: env.DCB_BULK_CART === "true",
        canvasEditor: env.DCB_CANVAS_EDITOR,
        studioUploads: ["dev", "test"].includes(env.DCB_ENV) && env.DCB_STUDIO_UPLOADS === "true",
        identity: new HostedReviewIdentity(this.repo, env),
        services: {
          bulk:bulkOptions(env),
          smsOptions: smsOptions(env, true),
          directEmailOptions: directEmailOptions(env, true),
          smsWake: () => ctx.storage.setAlarm(Date.now() + 1000),
          invitationWake: async (delay) => {
            const wanted = Date.now() + delay;
            const scheduled = await ctx.storage.getAlarm();
            if (scheduled === null || scheduled <= Date.now() || wanted < scheduled)
              await ctx.storage.setAlarm(wanted);
          },
          registerDirect: (direct) => {
            this.direct = direct;
          },
          media: this.media,
          auth: this.auth,
          invitationOptions: invitationOptions(env),
          registerInvitations: (flush) => { this.flushInvitations = flush; },
          billing: this.billing,
        },
      });
      if (
        this.repo.one(
          "SELECT (SELECT count(*) FROM direct_sms_outbox WHERE state IN ('pending','sending')) + (SELECT count(*) FROM direct_email_outbox WHERE state IN ('pending','sending')) + (SELECT count(*) FROM invitation_messages WHERE state IN ('pending','sending')) AS n",
        ).n
      )
        await ctx.storage.setAlarm(Date.now() + 1000);
    });
  }
  async storageStatus() {
    await this.ready;
    return {
      environment: this.environment.DCB_ENV,
      backup: (await this.smsStorage.get("lastSuccessfulBackup")) || null,
      recoveryDrill: (await this.smsStorage.get("lastRecoveryDrill")) || null,
      backupError: (await this.smsStorage.get("lastBackupError")) || null,
      bytes: this.smsStorage.sql.databaseSize,
    };
  }
  async billingStatus() {
    await this.ready;
    return inspectStripeSetup(this.billing, [...supportedEvents]);
  }
  async createBackup() {
    await this.ready;
    try {
      return await writeBackup(
        this.smsStorage,
        this.environment,
        createHash("sha256").update(this.repo.key).digest("hex"),
      );
    } catch {
      await this.smsStorage.put("lastBackupError", {
        code: "backup_failed",
        at: new Date().toISOString(),
      });
      throw new Error("backup_failed");
    }
  }
  async recoveryDrill() {
    await this.ready;
    const backup = await this.smsStorage.get("lastSuccessfulBackup");
    if (!backup || !this.environment.RECOVERY || !this.environment.BACKUPS)
      throw new Error("backup_not_available");
    const object = await this.environment.BACKUPS.get(backup.key);
    if (!object) throw new Error("backup_not_available");
    const body = await object.arrayBuffer();
    const result = await this.environment.RECOVERY.get(
      this.environment.RECOVERY.idFromName("drill-" + randomUUID()),
    ).verify(body);
    const status = {
      ...result,
      completedAt: new Date().toISOString(),
      key: backup.key,
    };
    await this.smsStorage.put("lastRecoveryDrill", status);
    return status;
  }
  async alarm() {
    await this.ready;
    await this.direct.flushDelivery();
    await this.flushInvitations?.();
    const due=this.direct.nextDeliveryTime();
    if(Number.isFinite(due)){
      const next=Math.max(Date.now()+2000,due);
      const scheduled = await this.smsStorage.getAlarm();
      if (scheduled === null || scheduled <= Date.now() || next < scheduled) await this.smsStorage.setAlarm(next);
    }
  }
  async fetch(request) {
    await this.ready;
    if (
      this.environment.DCB_ENV === "prod" &&
      !["GET", "HEAD"].includes(request.method) &&
      !/^\/api\/(?:email\/(?:status|unsubscribe\/[a-f0-9-]{36}\.[a-f0-9]{64})|billing\/stripe\/webhook|stationery\/sms\/status\/[a-f0-9-]{36}|direct\/sms\/(?:status(?:\/[a-f0-9-]{36})?|inbound))$/.test(
        new URL(request.url).pathname,
      )
    ) {
      const backup = await this.smsStorage.get("lastSuccessfulBackup");
      const drill = await this.smsStorage.get("lastRecoveryDrill");
      if (
        !healthyBackup(
          backup,
          drill,
          await this.smsStorage.get("lastBackupError"),
        )
      )
        return unavailable(
          "We are protecting your saved data while storage maintenance completes. Please try again shortly.",
        );
    }
    const headers = Object.fromEntries(request.headers);
    const url = new URL(request.url);
    const previewOrigin = approvedPreviewOrigin(this.environment, request.url);
    if (previewOrigin) {
      this.auth.origin = this.auth.origin || previewOrigin;
      this.billing.provider.origin = previewOrigin;
      this.direct.billing.provider.origin = previewOrigin;
      if (this.direct.sms.mode === "outbox")
        this.direct.sms.origin = previewOrigin;
    }
    headers.host = url.host;
    const incoming = {
      url: request.url,
      method: request.method,
      headers,
      socket: {
        remoteAddress:
          request.headers.get("CF-Connecting-IP") || "local-worker",
      },
      async *[Symbol.asyncIterator]() {
        if (!request.body) return;
        const reader = request.body.getReader();
        try {
          for (;;) {
            const value = await reader.read();
            if (value.done) return;
            yield value.value;
          }
        } finally {
          reader.releaseLock();
        }
      },
    };
    let result;
    const outgoingHeaders = new Headers();
    const outgoing = {
      statusCode: 200,
      setHeader(name, value) {
        if (Array.isArray(value)) {
          outgoingHeaders.delete(name);
          for (const item of value) outgoingHeaders.append(name, item);
        } else outgoingHeaders.set(name, value);
      },
      end(body) {
        result = new Response(body, {
          status: this.statusCode,
          headers: outgoingHeaders,
        });
      },
    };
    await this.handler(incoming, outgoing);
    return result ?? new Response("Unavailable", { status: 503 });
  }
}
// Restores are rehearsed in a separate namespace with no HTTP handler, billing,
// SMS, alarms or customer routing. It cannot overwrite the live store.
export class RecoveryProbe extends DurableObject {
  async verify(body) {
    try {
      const snapshot = decryptSnapshot(
        body,
        this.env.DCB_BACKUP_ENCRYPTION_KEY,
        this.env.DCB_ENV,
      );
      const fingerprint = createHash("sha256")
        .update(Buffer.from(this.env.DCB_DATA_ENCRYPTION_KEY, "hex"))
        .digest("hex");
      if (snapshot.fieldKeyDigest !== fingerprint)
        throw new Error("field_key_mismatch");
      return restoreSnapshot(this.ctx.storage, snapshot);
    } finally {
      await this.ctx.storage.deleteAll();
    }
  }
}
function unavailable(
  message = "This service is awaiting production configuration.",
) {
  return Response.json(
    { error: { code: "unavailable", message } },
    { status: 503, headers: { "Cache-Control": "no-store" } },
  );
}
function store(env) {
  return env.REVIEW.get(env.REVIEW.idFromName(storeName(env.DCB_ENV)));
}
export default {
  async scheduled(_event, env, ctx) {
    if (env.DCB_ENV === "prod") {
      ctx.waitUntil(postgresScheduled(env));
      return;
    }
    if (
      env.REVIEW &&
      env.BACKUPS &&
      configuredKey(env.DCB_BACKUP_ENCRYPTION_KEY)
    )
      ctx.waitUntil(store(env).createBackup());
  },
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path.startsWith("/api/")) {
      const art = path.match(/^\/api\/templates\/art\/([a-f0-9-]{36})$/);
      if (art && ["GET", "HEAD"].includes(request.method) && artistRelease(env)?.artwork.has(art[1]))
        return releaseArtwork(request, env, art[1]);
      const legacyProbe =
        env.DCB_LOCAL_TEST === "true" &&
        env.DCB_STORAGE_DRIVER === "legacy-test" &&
        ["127.0.0.1", "localhost"].includes(new URL(request.url).hostname);
      if (env.DCB_ENV === "prod" && !legacyProbe)
        return postgresFetch(request, env);
      if (!["dev", "test", "prod"].includes(env.DCB_ENV) || !env.REVIEW)
        return unavailable();
      if (path.startsWith("/api/operations/")) {
        if (!authorizedOperations(request, env))
          return new Response(null, { status: 404 });
        try {
          let result;
          if (
            path === "/api/operations/storage/status" &&
            request.method === "GET"
          )
            result = await store(env).storageStatus();
          else if (
            path === "/api/operations/billing/check" &&
            request.method === "GET"
          )
            result = await store(env).billingStatus();
          else if (
            path === "/api/operations/storage/backup" &&
            request.method === "POST"
          )
            result = await store(env).createBackup();
          else if (
            path === "/api/operations/storage/drill" &&
            request.method === "POST"
          )
            result = await store(env).recoveryDrill();
          else return new Response(null, { status: 404 });
          return Response.json(result, {
            headers: { "Cache-Control": "no-store" },
          });
        } catch (error) {
          if (env.DCB_LOCAL_TEST === "true")
            console.warn("Local storage verification:", error.message);
          return unavailable(
            "Storage verification could not complete. Check the private operations configuration.",
          );
        }
      }
      if (env.DCB_ENV === "prod") {
        const missing = productionConfiguration(env);
        const callback =
          /^\/api\/(?:email\/(?:status|unsubscribe\/[a-f0-9-]{36}\.[a-f0-9]{64})|billing\/stripe\/webhook|stationery\/sms\/status\/[a-f0-9-]{36}|direct\/sms\/(?:status(?:\/[a-f0-9-]{36})?|inbound))$/.test(
            path,
          );
        if (
          missing.length &&
          !(
            callback &&
            missing.every((key) =>
              ["launch_enabled", "production_auth"].includes(key),
            )
          )
        ) {
          if (
            request.method === "GET" &&
            ["/api/config", "/api/session"].includes(path)
          ) {
            const configuration = {
              connected: true,
              hosted: true,
              reviewSessions: false,
              publicSiteUrl: env.DCB_AUTH_ORIGIN || "",
              auth: {
                configured: false,
                email: false,
                google: false,
                apple: false,
                unavailable: true,
              },
              billing: {
                testMode: false,
                configured: false,
                enabled: false,
                premiumCards: false,
                eventBooks: false,
                earlyBookPreview: false,
                prices: {
                  "premium-card": 499,
                  "event-book": keepsakePriceMinor,
                },
              },
              gifCount: 0,
              ai: { available: false, dailyLimit: 20, perGuest: 2 },
              feedback: false,
            };
            return Response.json(
              path === "/api/config"
                ? configuration
                : { account: null, csrfToken: null, flags: {}, configuration },
              { headers: { "Cache-Control": "no-store" } },
            );
          }
          return unavailable();
        }
      }
      try {
        return await store(env).fetch(request);
      } catch (error) {
        const limit = env.DCB_ENV === "dev" && devStorageLimit(error);
        if (limit) return Response.json({error: limit}, {
          status: 503, headers: { "Cache-Control": "no-store" },
        });
        return unavailable(
          "We could not open your saved data. Please try again shortly.",
        );
      }
    }
    if (path === "/sitemap.xml" && env.DCB_ENV === "prod") return sitemap();
    if ((request.method === "GET" || request.method === "HEAD") &&
        ["/designs", "/designs/", "/designs.html"].includes(path)) {
      return Response.redirect(new URL("/cards", request.url), 301);
    }
    const asset = await env.ASSETS.fetch(request);
    const response = new Response(asset.body, asset);
    response.headers.set("Referrer-Policy", "no-referrer");
    if (/^\/(card|sent|cart|order|contacts|details)(?:\/|$)/.test(new URL(request.url).pathname)) {
      response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
      response.headers.set("Cache-Control", "private, no-store");
    }
    response.headers.set("X-Content-Type-Options", "nosniff");
    response.headers.set("Strict-Transport-Security", "max-age=31536000");
    response.headers.set(
      "Permissions-Policy",
      "camera=(), microphone=(), geolocation=()",
    );
    response.headers.set(
      "Content-Security-Policy",
      /^\/assets\/(?:photo-webp\.worker-[\w-]+|ocr\/worker\.min)\.js$/.test(path) &&
        response.headers.get("Content-Type")?.includes("javascript")
        ? "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'"
        : "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
    );
    return response.headers.get("Content-Type")?.includes("text/html")
      ? renderPageMetadata(response, new URL(request.url), env.DCB_ENV === "prod")
      : response;
  },
};
