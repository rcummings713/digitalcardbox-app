import { googleOptions } from "./google-contacts.mjs";
import {bulkOptions} from "./send-limits.mjs";
import { invitationOptions } from "./invitation-service.mjs";
import { smsOptions } from "./sms-provider.mjs";
import { AuthService, authOptions } from "./auth-service.mjs";
import { BillingService } from "./billing-service.mjs";
import { billingOptions } from "./billing-options.mjs";
import { resolve } from "node:path";
import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { MediaService } from "./media-service.mjs";
if (existsSync(".env.server")) loadEnvFile(".env.server");
import { SqliteReviewRepository } from "./adapters/sqlite.mjs";
import { createApiServer } from "./http.mjs";
if (process.env.NODE_ENV === "production" || process.env.DCB_ENV === "prod")
  throw new Error(
    "The local test identity/database adapters cannot run in production.",
  );
const port = Number(process.env.DCB_API_PORT || 8787);
const dev = process.env.DCB_ENV === "dev";
const repo = new SqliteReviewRepository(
  resolve(process.env.DCB_DATABASE_PATH || ".data/review.sqlite"),
  { templateReview: dev, sentHistory: dev || process.env.DCB_ENV === "test" },
);
const server = createApiServer(repo, {
  ownerSubject: process.env.DCB_ADMIN_OWNER_SUBJECT || "",
  environment: process.env.DCB_ENV,
  developerStudio: dev,
  publicSiteUrl: process.env.DCB_PUBLIC_SITE_URL || "",
  googleContacts: googleOptions(process.env),
        bulkCart: process.env.DCB_BULK_CART === "true",
  studioUploads: process.env.DCB_STUDIO_UPLOADS === "true",
  services: {
    bulk:bulkOptions(process.env),
      smsOptions: {
      ...smsOptions(process.env),
      publicOrigin:
        process.env.DCB_SMS_PUBLIC_ORIGIN || "http://localhost:5173",
    },
    invitationOptions: invitationOptions(process.env),
    registerInvitations: (flush) => {
      const timer = setInterval(() => { void flush().catch(() => {}); }, 2000);
      timer.unref();
    },
    auth: new AuthService(repo, {
      ...authOptions(process.env),
      siteOrigin: process.env.DCB_AUTH_ORIGIN || "http://localhost:5173",
    }),
    billing: new BillingService(
      repo,
      billingOptions(process.env, "http://localhost:5173"),
    ),
    media: new MediaService(repo, {
      apiKey: process.env.OPENAI_API_KEY || "",
      aiEnabled: process.env.AI_CARDS_ENABLED === "true",
    }),
  },
});
server.listen(port, "127.0.0.1", () =>
  console.log(
    `TheDigitalCardBox test API: http://127.0.0.1:${port} (persistent local records; product payments are Stripe test-only)`,
  ),
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () =>
    server.close(() => {
      repo.close();
      process.exit(0);
    }),
  );
