import { approvedPreviewOrigin } from "./preview-origin.mjs";
import { smsOptions } from "../server/sms-provider.mjs";
import migration10 from "../server/migrations/010-direct-cards.sql";
import { HostedReviewIdentity } from "../server/adapters/hosted-review-identity.mjs";
import { AuthService, authOptions } from "../server/auth-service.mjs";
import migration7 from "../server/migrations/007-managed-accounts-card-drafts.sql";
import migration8 from "../server/migrations/008-recent-authentication.sql";
import { BillingService } from "../server/billing-service.mjs";
import { billingOptions } from "../server/billing-options.mjs";
import migration6 from "../server/migrations/006-product-checkout.sql";
import { DurableObject } from "cloudflare:workers";
import { randomBytes } from "node:crypto";
import { ReviewRepository } from "../server/adapters/repository.mjs";
import { createApiHandler } from "../server/http.mjs";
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
      let key = await ctx.storage.get("invitationEncryptionKey");
      if (!key) {
        key = randomBytes(32);
        await ctx.storage.put("invitationEncryptionKey", key);
      }
      this.repo = new ReviewRepository(new DurableSqlite(ctx.storage), {
        key: Buffer.from(key),
        migrations: [
          migration1,
          migration2,
          migration3,
          migration4,
          migration5,
          migration6,
          migration7,
          migration8,
          { version: 10, sql: migration10 },
        ],
        transactionRunner: (work) => ctx.storage.transactionSync(work),
        passwordHasher: () => "00".repeat(64),
      });
      this.media = new MediaService(this.repo, {
        apiKey: env.OPENAI_API_KEY || "",
        aiEnabled: env.AI_CARDS_ENABLED === "true",
      });
      this.billing = new BillingService(this.repo, billingOptions(env));
      this.handler = createApiHandler(this.repo, {
        secureCookies: env.DCB_LOCAL_TEST !== "true",
        hosted: true,
        identity: new HostedReviewIdentity(this.repo, env),
        services: {
          smsOptions: smsOptions(env, true),
          smsWake: () => ctx.storage.setAlarm(Date.now() + 1000),
          registerDirect: (direct) => {
            this.direct = direct;
          },
          media: this.media,
          auth: new AuthService(this.repo, authOptions(env)),
          billing: this.billing,
        },
      });
      if (
        this.repo.one(
          "SELECT count(*) AS n FROM direct_sms_outbox WHERE state IN ('pending','sending')",
        ).n
      )
        await ctx.storage.setAlarm(Date.now() + 1000);
    });
  }
  async alarm() {
    await this.ready;
    await this.direct.flushSms();
    const pending = this.repo.one(
      "SELECT count(*) AS n FROM direct_sms_outbox WHERE state IN ('pending','sending')",
    ).n;
    if (pending && this.direct.configuration().smsReady) {
      const next = this.direct.quotaPaused
        ? new Date(
            new Date().toISOString().slice(0, 10) + "T00:00:00Z",
          ).getTime() +
          86400000 +
          1000
        : Date.now() + 60000;
      await this.smsStorage.setAlarm(next);
    }
  }
  async fetch(request) {
    await this.ready;
    const headers = Object.fromEntries(request.headers);
    const url = new URL(request.url);
    const previewOrigin = approvedPreviewOrigin(this.environment, request.url);
    if (previewOrigin) {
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
export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path.startsWith("/api/")) {
      if (env.DCB_ENV !== "dev" || !env.REVIEW)
        return Response.json(
          {
            error: {
              code: "unavailable",
              message: "This API is not configured for this environment.",
            },
          },
          { status: 503, headers: { "Cache-Control": "no-store" } },
        );
      return env.REVIEW.get(env.REVIEW.idFromName("shared-review-v1")).fetch(
        request,
      );
    }
    const asset = await env.ASSETS.fetch(request);
    const response = new Response(asset.body, asset);
    response.headers.set("Referrer-Policy", "no-referrer");
    if (/^\/(card|sent)\//.test(new URL(request.url).pathname)) {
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
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
    );
    return response;
  },
};
