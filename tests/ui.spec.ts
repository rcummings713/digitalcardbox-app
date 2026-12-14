import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-10-13T16:00:00Z"));
});

test("public pages show the current wordmark and private event navigation", async ({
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
    const logo = page.locator("header").getByRole("link", {
      name: "TheDigitalCardBox home",
      exact: true,
    });
    await expect(logo.locator("img")).toHaveAttribute(
      "src",
      /^\/images\/wordmark\.svg/,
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
  await page.getByLabel("Your message", { exact: true }).fill("For every wonderful tomorrow.");
  await page.getByLabel("Your name", { exact: true }).fill("Riley");
  await page.getByText("Card options", { exact: true }).click();
  await page.getByRole("checkbox", { name: /keepsake book/ }).check();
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

test("phone home and pricing introduce the offer within 50 visible words", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const route of ["/", "/pricing"]) {
    await page.goto(route);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const words = await page.locator("main").evaluate(main => {
      const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      let count = 0;
      while (walker.nextNode()) {
        const node = walker.currentNode;
        const parent = node.parentElement;
        if (!parent || parent.closest('[aria-hidden="true"], [inert], .sr-only, script, style')) continue;
        let hiddenByDetails = false;
        for (let closed = parent.closest("details:not([open])"); closed; closed = closed.parentElement?.closest("details:not([open])") ?? null) {
          if (!closed.querySelector(":scope > summary")?.contains(parent)) hiddenByDetails = true;
        }
        if (hiddenByDetails) continue;
        for (const match of (node.textContent || "").matchAll(/\S+/g)) {
          range.setStart(node, match.index);
          range.setEnd(node, match.index + match[0].length);
          if ([...range.getClientRects()].some(rect =>
            rect.width > 0 && rect.height > 0 && rect.top < innerHeight && rect.bottom > 0 &&
            rect.left < innerWidth && rect.right > 0
          )) count++;
        }
      }
      return count;
    });
    expect(words, route).toBeLessThanOrEqual(50);
  }
});

test("Personal Cards shows its name and price before editing on phones", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/send");
  await expect(page.getByRole("heading", { level: 1, name: "Send a personal card." })).toBeVisible();
  await expect(page.locator(".direct-intro")).toBeVisible();
  await expect(page.locator(".direct-intro")).toContainText("$2.99");
});
