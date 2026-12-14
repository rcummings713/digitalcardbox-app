import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-10-13T16:00:00Z"));
});

test("public pages retain the original logo and private event navigation", async ({
  page,
}) => {
  for (const route of [
    "/",
    "/how-it-works",
    "/table-qr",
    "/pricing",
    "/about",
    "/contact",
    "/privacy",
    "/terms",
    "/accessibility",
  ]) {
    await page.goto(route);
    await expect(page.locator("h1")).toBeVisible();
    const logo = page.getByRole("link", {
      name: "TheDigitalCardBox home",
      exact: true,
    });
    await expect(logo.locator("img")).toHaveAttribute(
      "src",
      /^\/images\/company-logo\.png/,
    );
    await expect(page.locator('a[href^="/g/"]')).toHaveCount(0);
  }
});

test("mobile galleries and editing tools remain reachable with keyboard and reduced motion", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const route of ["/cards", "/invitations", "/save-the-dates"]) {
    await page.goto(route);
    await page
      .getByRole("button", { name: "Create blank", exact: true })
      .click();
    await page.locator('[data-layer-id="message"]').dblclick();
    await page.locator(".design-inline-input").fill("A memory worth keeping.");
    await page.locator(".design-inline-input").press("Control+Enter");
    if (
      await page.getByRole("button", { name: "Done", exact: true }).isVisible()
    )
      await page.getByRole("button", { name: "Done", exact: true }).click();
    await expect(page.locator(".design-canvas")).toContainText(
      "A memory worth keeping.",
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
  }
});

test("guest edits a card directly and reviews consent before sending", async ({
  page,
}) => {
  await page.goto("/g/7a9c0e78-2da1-4dc8-a13e-68c422b479a0/card");
  await page.getByRole("button", { name: "Create blank", exact: true }).click();
  await page.locator('[data-layer-id="message"]').dblclick();
  await page
    .locator(".design-inline-input")
    .fill("For every wonderful tomorrow.");
  await page.locator(".design-inline-input").press("Control+Enter");
  if (await page.getByRole("button", { name: "Done", exact: true }).isVisible())
    await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.getByLabel("Your name", { exact: true }).fill("Riley");
  await page.getByRole("checkbox", { name: /event book/ }).check();
  await page
    .getByRole("button", { name: "Review my card", exact: true })
    .click();
  await expect(page.locator("main")).toContainText(
    "For every wonderful tomorrow.",
  );
  await page.getByRole("button", { name: /^Send my card/ }).click();
  await expect(page.locator("main")).toContainText(/gift|words have a home/i);
});

test("invalid invitation links do not disclose a host workspace", async ({
  page,
}) => {
  await page.goto("/g/not-a-real-invitation");
  await expect(
    page.getByRole("heading", { name: "Your invitation is not available." }),
  ).toBeVisible();
  await expect(page.locator(".workspace-reviewbar")).toHaveCount(0);
});
