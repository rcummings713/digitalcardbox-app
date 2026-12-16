import { test, expect } from "@playwright/test";
import { overlappingCardText, sizeReport, spacingReport } from "./helpers/layout-checks";

test("public layout respects card preview and field limits", async ({ page }) => {
  for (const path of [
    "/", "/how-it-works", "/pricing", "/for-guests", "/workspace", "/about", "/contact",
    "/feedback", "/accessibility", "/privacy", "/terms", "/start", "/sample-card-box",
    "/cards?category=Wedding", "/wedding-card-box", "/birthday-cards", "/send",
    "/send?template=studio-black-tie-v1",
  ]) {
    await page.goto(path);
    await expect(page.locator("main")).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    expect(await sizeReport(page), path).toEqual([]);
    const { width } = page.viewportSize()!;
    const spacing = await spacingReport(page, "body");
    expect(spacing.strayBorders, path).toEqual([]);
    if ([390, 1440].includes(width)) {
      expect.soft(spacing.gaps, path).toEqual([]);
      expect.soft(spacing.clipped, path).toEqual([]);
      expect.soft(spacing.smallText, path).toEqual([]);
      expect.soft(spacing.smallTargets, path).toEqual([]);
      expect.soft(await overlappingCardText(page, "main"), path).toEqual([]);
    }
    if (path === "/sample-card-box") {
      for (const view of ["Card Vault", "Keepsake book"]) {
        await page.getByRole("button", { name: view, exact: true }).click();
        expect(await sizeReport(page), view).toEqual([]);
      }
    }
  }
});

test("editing controls retain their spacing as tools change", async ({ page }) => {
  test.skip(![390, 1440].includes(page.viewportSize()!.width), "Compare representative phone and desktop layouts");
  await page.goto("/cards");
  await page.getByRole("button", { name: "Create blank", exact: true }).click();
  const editor = page.getByRole("region", { name: "Personalize your design" });
  for (const tool of ["Text", "Styles", "Add", "Animate", "Decor", "Layers", "Envelope"]) {
    const navigation = tool === "Envelope" ? "Card panels" : "Design tools";
    await editor.getByRole("navigation", { name: navigation }).getByRole("button", { name: tool, exact: true }).click();
    const spacing = await spacingReport(page, ".design-editor");
    expect(spacing.gaps, tool).toEqual([]);
    expect(spacing.strayBorders, tool).toEqual([]);
    expect(spacing.sidewaysScroll, tool).toBe(false);
    expect(await sizeReport(page), tool).toEqual([]);
  }
});

test("the public FAQ, contact and legal controls meet the audited spacing and sizes", async ({ page }, info) => {
  const { width } = page.viewportSize()!;
  test.skip(![390, 1440].includes(width), "Compare phone and desktop control layouts");
  for (const path of ["/wedding-card-box", "/birthday-cards", "/pricing"]) {
    await page.goto(path);
    if (path === "/pricing" && width === 390) {
      await page.getByText("Pricing questions", { exact: true }).click();
    }
    const faq = page.locator(".audit-faq:visible");
    const questions = faq.locator("details summary:visible");
    expect(await questions.count()).toBeGreaterThan(1);
    for (const question of await questions.all()) {
      await expect(question).toHaveCSS("font-size", "15px");
      expect((await question.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    const borders = await faq.locator("details").evaluateAll(rows =>
      rows.map(row => [getComputedStyle(row).borderTopWidth, getComputedStyle(row).borderBottomWidth]));
    expect(borders).toEqual(borders.map((_, index) => ["1px", index === borders.length - 1 ? "1px" : "0px"]));
    expect(await overlappingCardText(page, "main")).toEqual([]);
    if (path === "/pricing" && width === 1440) {
      await faq.screenshot({ path: info.outputPath("pricing-faq.png") });
    }
  }
  if (width === 390) {
    await page.goto("/contact");
    for (const link of await page.locator(".contact-addresses a").all()) {
      await expect(link).toHaveCSS("font-size", "15px");
      const lines = await link.evaluate(element => {
        const range = document.createRange();
        range.selectNodeContents(element);
        return new Set([...range.getClientRects()].filter(rect => rect.width > 0).map(rect => Math.round(rect.top))).size;
      });
      expect(lines).toBe(1);
      expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    expect((await page.getByRole("link", { name: "TheDigitalCardBox home" }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect((await page.getByText("Looking for an event or a gift?", { exact: true }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.goto("/feedback");
    expect((await page.locator(".feedback-contact summary").boundingBox())!.height).toBeGreaterThanOrEqual(44);
    for (const path of ["/accessibility", "/privacy", "/terms"]) {
      await page.goto(path);
      expect((await page.getByRole("link", { name: /Get in touch/ }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
  }
});
