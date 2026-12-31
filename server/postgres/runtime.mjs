import { artistRelease } from "../../worker/artist-release.mjs";
import { googleOptions } from "../postgres-runtime/google-contacts.mjs";
import {bulkOptions} from "../send-limits.mjs";
import { createHash } from "node:crypto";
import { ReviewRepository } from "../postgres-runtime/adapters/repository.mjs";
import { HostedReviewIdentity } from "../postgres-runtime/adapters/hosted-review-identity.mjs";
import { createApiHandler } from "../postgres-runtime/http.mjs";
import { AuthService, authOptions } from "../postgres-runtime/auth-service.mjs";
import { BillingService } from "../postgres-runtime/billing-service.mjs";
import { MediaService } from "../postgres-runtime/media-service.mjs";
import { StudioService } from "../postgres-runtime/studio-service.mjs";
import { billingOptions } from "../billing-options.mjs";
import { directEmailOptions } from "../email-provider.mjs";
import { smsOptions } from "../sms-provider.mjs";
import { invitationOptions } from "../postgres-runtime/invitation-service.mjs";
import { PostgresDatabase } from "./database.mjs";
import { PrivateArtwork } from "./artwork.mjs";
import { migrations } from "../postgres-runtime/schema-manifest.mjs";
import { PostgresRateLimiter } from "./rate-limit.mjs";
import { manifestDigest } from "./recovery.mjs";

export async function postgresRuntime(
  pool,
  env,
  { hosted = true, clock, verifyDeployment = true, services = {} } = {},
) {
  if (!/^[a-f0-9]{64}$/.test(env.DCB_DATA_ENCRYPTION_KEY || ""))
    throw new Error("data_key_missing");
  const db = new PostgresDatabase(pool),
    key = Buffer.from(env.DCB_DATA_ENCRYPTION_KEY, "hex");
  let deployment = {};
  if (verifyDeployment) {
    const values = Object.fromEntries(
      (
        await pool.query("SELECT key,value FROM platform.deployment_metadata")
      ).rows.map((row) => [row.key, row.value]),
    );
    if (
      values.environment !== env.DCB_ENV ||
      values.data_key_fingerprint !==
        createHash("sha256").update(key).digest("hex")
    )
      throw new Error("deployment_identity_mismatch");
    if (
      env.DCB_ENV === "prod" &&
      (values.auth_issuer !== env.SUPABASE_URL ||
        values.recovery_quarantine === "true")
    )
      throw new Error("production_project_mismatch");
    const installed = (
      await pool.query(
        "SELECT version,digest FROM platform.schema_migrations ORDER BY version",
      )
    ).rows;
    if (
      migrations.some(
        (expected) =>
          !installed.some(
            (row) =>
              Number(row.version) === expected.version &&
              row.digest === expected.digest,
          ),
      )
    )
      throw new Error("migration_required");
    deployment = values;
    const role = (
      await pool.query(
        "SELECT rolsuper,rolcreatedb,rolcreaterole,rolbypassrls,rolinherit,EXISTS(SELECT 1 FROM pg_auth_members WHERE member=pg_roles.oid) member,has_schema_privilege(current_user,'platform','CREATE') ddl FROM pg_roles WHERE rolname=current_user",
      )
    ).rows[0];
    if (Object.values(role).some(Boolean))
      throw new Error("unsafe_runtime_role");
  }
  const artworkStore = env.MEDIA
    ? new PrivateArtwork(env.MEDIA, env.DCB_DATA_ENCRYPTION_KEY, env.DCB_ENV)
    : undefined;
  const repo = new ReviewRepository(db, { key, clock, artworkStore, artistRelease: artistRelease(env) });
  const media =
    services.media ||
    new MediaService(repo, {
      apiKey: env.OPENAI_API_KEY || "",
      aiEnabled: !!artworkStore && env.AI_CARDS_ENABLED === "true",
    });
  const billing =
    services.billing || new BillingService(repo, billingOptions(env));
  const auth = services.auth || new AuthService(repo, authOptions(env));
  const studio = new StudioService(repo, media);
  const production = env.DCB_ENV === "prod";
  let direct;
  let flushInvitations;
  const limiter = new PostgresRateLimiter(pool, key);
  const handler = createApiHandler(repo, {
    googleContacts: googleOptions(env),
    bulkCart: env.DCB_BULK_CART === "true",
    sentHistory: env.DCB_SENT_HISTORY === "true",
    guestDetails: !production || env.DCB_GUEST_DETAILS === "true",
    developerStudio: env.DCB_ENV === "dev",
    hosted,
    production,
    ownerSubject: env.DCB_ADMIN_OWNER_SUBJECT || "",
    canvasEditor: env.DCB_CANVAS_EDITOR,
    studioUploads: !!artworkStore && env.DCB_STUDIO_UPLOADS === "true",
    compositionDrafts: !production || env.DCB_COMPOSITION_DRAFTS === "true",
    reviewSessions: hosted && !production,
    secureCookies: hosted,
    publicSiteUrl: env.DCB_AUTH_ORIGIN || "",
    identity: hosted ? new HostedReviewIdentity(repo, env) : undefined,
    services: {
      rateLimit: (scope, maximum, period) => limiter.consume(scope, maximum, period),
      media,
      studio,
      billing,
      auth,
      bulk:bulkOptions(env),
      smsOptions: smsOptions(env, hosted),
      directEmailOptions: { ...directEmailOptions(env, hosted), fetcher: services.directEmailFetcher },
      invitationOptions: { ...invitationOptions(env), fetcher: services.invitationFetcher },
      // The PostgreSQL Worker drains the durable queue on its scheduled run.
      invitationWake: async () => {},
      registerInvitations(flush) {
        flushInvitations = flush;
      },
      smsWake: async () => {},
      registerDirect(value) {
        direct = value;
      },
    },
  });
  return {
    repo, db, handler, direct, flushInvitations, auth, billing, media, studio,
    deployment, limiter, schemaManifestDigest: manifestDigest(migrations),
  };
}
