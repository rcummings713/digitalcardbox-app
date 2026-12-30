import { defineConfig } from "@playwright/test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const mobileWebKit = process.env.DCB_CONNECTED_WEBKIT === "1";
const database =
  process.env.DCB_CONNECTED_DATABASE ||
  join(mkdtempSync(join(tmpdir(), "dcb-connected-")), "review.sqlite");
process.env.DCB_CONNECTED_DATABASE = database;
const directUiPort = process.env.DCB_CONNECTED_UI_PORT || "4175";
const directApiPort = process.env.DCB_CONNECTED_API_PORT || "8791";
export default defineConfig({
  testDir: "./tests",
  testMatch: [
    "connected.spec.ts",
    "studio.spec.ts",
    "studio-journey.spec.ts",
    "stationery.spec.ts",
    "billing.spec.ts",
    "accounts.spec.ts",
    "direct.spec.ts",
    "cart.spec.ts",
  ],
  outputDir: "test-results/connected",
  fullyParallel: false,
  workers: 1,
  timeout: 60000,
  reporter: "list",
  use: {
    baseURL: `http://127.0.0.1:${directUiPort}`,
    headless: true,
    ...(mobileWebKit && {
      browserName: "webkit" as const,
      isMobile: true,
      hasTouch: true,
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
    }),
    launchOptions:
      !mobileWebKit && process.platform === "darwin"
        ? {
            executablePath:
              "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
          }
        : {},
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: `npm run dev -- --host 127.0.0.1 --port ${directUiPort} --strictPort`,
    url: `http://127.0.0.1:${directUiPort}/api/health`,
    reuseExistingServer: false,
    env: {
      DCB_API_PORT: directApiPort,
      DCB_DATABASE_PATH: database,
      DCB_SMS_MODE: "outbox",
      DCB_STUDIO_UPLOADS: "true",
      DCB_SMS_PUBLIC_ORIGIN: `http://127.0.0.1:${directUiPort}`,
    },
  },
});
