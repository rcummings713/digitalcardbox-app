import { defineConfig } from "@playwright/test";
const reviewUiPort = process.env.DCB_UI_TEST_PORT || "4174";
export default defineConfig({
  testDir: "./tests",
  outputDir: "test-results/ui",
  projects: [
    { name: "ui", testMatch: ["ui.spec.ts", "card-turn.spec.ts", "template-copy.spec.ts"] },
    ...[
      [320, 568], [360, 780], [382, 580], [385, 571], [390, 844],
      [430, 932], [594, 368], [669, 867], [768, 1024], [844, 390],
      [951, 585], [1024, 768], [1280, 800], [1440, 900], [1920, 1080], [2560, 1440],
    ].map(([width, height]) => ({
      name: `viewport-${width}x${height}`,
      testMatch: ["responsive.spec.ts", "layout.spec.ts"],
      use: { viewport: { width, height }, reducedMotion: "reduce" as const },
    })),
  ],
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
