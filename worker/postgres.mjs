import { keepsakePriceMinor } from "../src/modules/billing/pricing.ts";
import pg from "pg";
import { postgresRuntime } from "../server/postgres/runtime.mjs";
import { authorizedOperations, configuredKey } from "./environment.mjs";
import { freshRead } from "../server/postgres/sql.mjs";
import { inspectStripeSetup } from "../server/postgres-runtime/billing-setup.mjs";
import { supportedEvents } from "../server/postgres-runtime/billing-service.mjs";
import { recoveryStatus } from "../server/postgres/recovery.mjs";

function unavailable() {
  return Response.json(
    {
      error: {
        code: "unavailable",
        message: "This service is awaiting production database configuration.",
      },
    },
    { status: 503, headers: { "Cache-Control": "no-store" } },
  );
}
export function pendingConfiguration(env, path) {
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
async function context(env) {
  if (
    !env.HYPERDRIVE?.connectionString ||
    !configuredKey(env.DCB_DATA_ENCRYPTION_KEY)
  )
    throw new Error("postgres_not_configured");
  const client = new pg.Client({
    connectionString: env.HYPERDRIVE.connectionString,
    connectionTimeoutMillis: 10000,
    statement_timeout: 15000,
    application_name: "digitalcardbox-worker",
  });
  await client.connect();
  // A client belongs to one request; Hyperdrive supplies the origin pool.
  const query = (sql, ...args) => client.query(freshRead(sql), ...args);
  const pool = { query, connect: async () => ({ query, release() {} }) };
  try {
    return { ...(await postgresRuntime(pool, env)), client };
  } catch (error) {
    await client.end();
    throw error;
  }
}
export async function postgresFetch(request, env) {
  const path = new URL(request.url).pathname;
  const operations = path.startsWith("/api/operations/");
  if (operations && !authorizedOperations(request, env))
    return new Response(null, {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  const callback =
    /^\/api\/(?:email\/(?:status|unsubscribe\/[a-f0-9-]{36}\.[a-f0-9]{64})|billing\/(?:stripe|paypal)\/webhook|direct\/sms\/(?:status(?:\/[a-f0-9-]{36})?|inbound))$/.test(
      path,
    );
  const ready =
    env.DCB_STORAGE_DRIVER === "postgres" &&
    env.HYPERDRIVE &&
    env.MEDIA &&
    configuredKey(env.DCB_DATA_ENCRYPTION_KEY) &&
    env.SUPABASE_URL &&
    env.SUPABASE_URL !== env.DCB_NONPROD_AUTH_URL &&
    env.SUPABASE_PUBLISHABLE_KEY &&
    env.DCB_PRODUCTION_DATA_ENABLED === "true";
  if (!operations && !callback && !ready)
    return request.method === "GET" &&
      ["/api/config", "/api/session"].includes(path)
      ? pendingConfiguration(env, path)
      : unavailable();
  let runtime;
  try {
    runtime = await context(env);
    const recovery = recoveryStatus(env, runtime.deployment, runtime.schemaManifestDigest);
    if (operations) {
      if (path === "/api/operations/billing/check" && request.method === "GET")
        return Response.json(
          { ...(await inspectStripeSetup(runtime.billing, [...supportedEvents])), paypal: await runtime.billing.inspectPayPalSetup() },
          { headers: { "Cache-Control": "no-store" } },
        );
      if (path !== "/api/operations/storage/status" || request.method !== "GET")
        return new Response(null, { status: 404 });
      const version = (
        await runtime.client.query(
          "SELECT max(version) version FROM platform.schema_migrations",
        )
      ).rows[0].version;
      return Response.json(
        {
          environment: env.DCB_ENV,
          driver: "postgres",
          schemaVersion: Number(version),
          privateArtwork: !!env.MEDIA,
          intakeEnabled: !!ready && recovery.ready,
          recoveryVerifiedAt: runtime.deployment.recovery_verified_at || null,
          recoveryProfile: recovery.profile,
          recoveryReady: recovery.ready,
          recoveryCoverage: recovery.coverage,
          pilotRecoveryVerifiedAt: recovery.profile === "free_pilot" ? recovery.verifiedAt : null,
        },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    if (!callback && !recovery.ready)
      return request.method === "GET" &&
        ["/api/config", "/api/session"].includes(path)
        ? pendingConfiguration(env, path)
        : unavailable();
    const headers = Object.fromEntries(request.headers);
    headers.host = new URL(request.url).host;
    const incoming = {
      url: request.url,
      method: request.method,
      headers,
      socket: {
        remoteAddress: request.headers.get("CF-Connecting-IP") || "worker",
      },
      async *[Symbol.asyncIterator]() {
        if (request.body) {
          const reader = request.body.getReader();
          try {
            for (;;) {
              const { value, done } = await reader.read();
              if (done) return;
              yield value;
            }
          } finally {
            reader.releaseLock();
          }
        }
      },
    };
    let result;
    const responseHeaders = new Headers();
    const outgoing = {
      statusCode: 200,
      setHeader(name, value) {
        if (Array.isArray(value)) {
          responseHeaders.delete(name);
          for (const item of value) responseHeaders.append(name, item);
        } else responseHeaders.set(name, value);
      },
      end(body) {
        result = new Response(body, {
          status: this.statusCode,
          headers: responseHeaders,
        });
      },
    };
    await runtime.handler(incoming, outgoing);
    return result || unavailable();
  } catch (error) {
    if (
      env.DCB_LOCAL_TEST === "true" &&
      ["127.0.0.1", "localhost"].includes(new URL(request.url).hostname)
    )
      console.warn(
        "Local PostgreSQL probe:",
        error.code ||
          (/^[a-z_]+$/.test(error.message) ? error.message : error.name),
      );
    return unavailable();
  } finally {
    if (runtime?.client) await runtime.client.end();
  }
}
export async function postgresScheduled(env) {
  if (!env.HYPERDRIVE) return;
  let runtime;
  try {
    runtime = await context(env);
    await runtime.direct.flushDelivery();
    await runtime.flushInvitations();
    await runtime.studio.expirePhotos();
    await runtime.limiter.prune();
  } finally {
    if (runtime?.client) await runtime.client.end();
  }
}
