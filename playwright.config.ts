import { defineConfig } from "@playwright/test";
const reviewUiPort = process.env.DCB_UI_TEST_PORT || "4174";
export default defineConfig({
  testDir: "./tests",
  outputDir: "test-results/ui",
  testMatch: "ui.spec.ts",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 45000,
  reporter: "list",
  use: {
    baseURL: process.env.UI_BASE_URL || `http://127.0.0.1:${reviewUiPort}`,
    headless: true,
    launchOptions:
      process.platform === "darwin"
        ? {
            executablePath:
              "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
          }
        : {},
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: process.env.UI_BASE_URL
    ? undefined
    : {
        command: `npm run dev:ui -- --host 127.0.0.1 --port ${reviewUiPort} --strictPort`,
        url: `http://127.0.0.1:${reviewUiPort}`,
        reuseExistingServer: !process.env.CI,
      },
});
