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
    if (width === 768 && await page.locator(".site-header:visible").count())
      expect.soft((await spacingReport(page, ".site-header")).gaps, path).toEqual([]);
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

test("gallery facets and tile overlays fit phone, tablet and desktop widths", async ({ page }) => {
  const { width } = page.viewportSize()!;
  test.skip(![320, 390, 768, 1440].includes(width));
  await page.clock.setFixedTime(new Date("2026-12-16T16:00:00Z"));
  await page.goto("/cards");
  await page.evaluate(() => document.fonts.ready);
  const gallery = page.getByRole("region", { name: "Choose a template" });
  const heading = await gallery.getByRole("heading", { name: "Templates" }).boundingBox();
  const tile = await gallery.locator(".template-gallery").boundingBox();
  expect(tile!.y - heading!.y).toBeLessThanOrEqual(width < 768 ? 200 : 240);
  const invalidTiles = await gallery.locator(".template-tile").evaluateAll(tiles => tiles.filter(item => {
    const cover = item.querySelector(".design-canvas")!.getBoundingClientRect();
    const heart = item.querySelector(".template-favorite")!.getBoundingClientRect();
    const circle = item.querySelector<HTMLElement>(".template-favorite [data-heart-circle]")!.getBoundingClientRect();
    const outside =
      circle.left < cover.left ||
      circle.right > cover.right ||
      circle.top < cover.top ||
      circle.bottom > cover.bottom;
    const visibleOutside = [...item.querySelectorAll<HTMLElement>("*")]
      .some(element => {
        if (!element.textContent?.trim() || element.children.length) return false;
        const style = getComputedStyle(element);
        if (style.visibility === "hidden" || parseFloat(style.opacity || "1") <= 0) return false;
        const rect = element.getBoundingClientRect();
        return rect.bottom > cover.bottom + 0.5;
      });
    return outside || heart.height < 44 || heart.width < 44 || visibleOutside;
  }).map(item => item.textContent));
  expect(invalidTiles).toEqual([]);
  if (width === 1440) {
    const first = gallery.locator(".template-tile").first();
    await first.locator(".template-choice").hover();
    await page.waitForTimeout(350);
    await expect(first.locator(".template-name-pill")).toBeVisible();
  }
  if (width === 390) {
    await expect(gallery.locator(".template-name-pill:visible")).toHaveCount(0);
  }
  if (width < 768) {
    const trigger = gallery.getByRole("button", { name: /^Filters/ });
    await trigger.click();
    const sheet = page.getByRole("dialog", { name: "Filter templates" });
    await expect(sheet).toBeVisible();
    const report = await spacingReport(page, ".gallery-sheet");
    expect(report).toEqual({ gaps: [], clipped: [], smallText: [], smallTargets: [], sidewaysScroll: false, strayBorders: [] });
    await sheet.getByRole("checkbox", { name: /^Birthday/ }).check();
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await expect(trigger).toHaveText("Filters (1)");
  } else {
    for (const name of ["Occasion", "For", "Tone"]) {
      const trigger = gallery.getByRole("button", { name, exact: true });
      await trigger.click();
      const report = await spacingReport(page, ".gallery-popover");
      expect(report).toEqual({ gaps: [], clipped: [], smallText: [], smallTargets: [], sidewaysScroll: false, strayBorders: [] });
      expect(await sizeReport(page)).toEqual([]);
      await page.keyboard.press("Escape");
      await expect(trigger).toBeFocused();
    }
  }
});
