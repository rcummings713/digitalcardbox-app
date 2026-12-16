import { test, expect } from "@playwright/test";
import { sizeReport, spacingReport } from "./helpers/layout-checks";
import type { Locator } from "@playwright/test";

test("editor, tools, folded viewer and public pages fit the viewport", async ({ page }, info) => {
  const fitsViewport = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  const fullControl = (locator: Locator) => expect(locator).toBeInViewport({ ratio: 0.98 });
  await page.goto("/cards");
  await page.getByRole("button", { name: "Create blank", exact: true }).click();
  const editor = page.getByRole("region", { name: "Personalize your design" });
  const toolbar = editor.locator(".editor-toolbar");
  const dock = editor.getByRole("navigation", { name: "Design tools" });
  const canvas = editor.locator(".editor-stage .design-canvas");
  await fullControl(canvas);
  const tabs = editor.getByRole("navigation", { name: "Card panels" });
  await fullControl(tabs);
  await fullControl(dock);
  const viewport = page.viewportSize()!;
  if (viewport.width === 844 || (viewport.width < viewport.height && viewport.height <= 600)) {
    expect((await canvas.boundingBox())!.height).toBeGreaterThanOrEqual(200);
    await expect(page.locator(".site-header")).toBeHidden();
  }
  for (const tab of await tabs.getByRole("button").all())
    expect(await tab.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  const tabsBox = (await tabs.boundingBox())!;
  const dockBox = (await dock.boundingBox())!;
  expect(tabsBox.y + tabsBox.height <= dockBox.y + 1 ||
    tabsBox.x + tabsBox.width <= dockBox.x + 1 || dockBox.x + dockBox.width <= tabsBox.x + 1).toBe(true);
  await toolbar.scrollIntoViewIfNeeded();
  expect(await fitsViewport()).toBe(true);
  for (const control of await toolbar.locator("button:visible, summary").all()) {
    expect(await control.evaluate(element => {
      const { width, height, left, right } = element.getBoundingClientRect();
      return width >= 44 && height >= 44 && left >= 0 && right <= innerWidth;
    })).toBe(true);
  }
  const toolButtons = await dock.getByRole("button").all();
  if ((await editor.boundingBox())!.width < 600 && page.viewportSize()!.height > 500) {
    const rows = await Promise.all(toolButtons.map(button => button.evaluate(el => el.offsetTop)));
    expect(new Set(rows).size).toBe(viewport.width <= 370 ? 2 : 1);
  }
  await dock.getByRole("button", { name: "Text", exact: true }).click();
  const panel = editor.getByRole("region", { name: "Text tools" });
  await expect(panel).toBeVisible();
  await fullControl(canvas);
  expect((await canvas.boundingBox())!.width).toBeGreaterThanOrEqual(140);
  for (const [first, second] of [[canvas, panel], [panel, dock]]) {
    const a = (await first.boundingBox())!, b = (await second.boundingBox())!;
    expect(a.x + a.width <= b.x + 1 || b.x + b.width <= a.x + 1 ||
      a.y + a.height <= b.y + 1 || b.y + b.height <= a.y + 1).toBe(true);
  }
  const editorScreenshot = info.outputPath("editor.png");
  await page.screenshot({ path: editorScreenshot });
  await info.attach("editor", { path: editorScreenshot, contentType: "image/png" });
  await toolbar.getByRole("button", { name: "Preview as recipient" }).click();
  const viewer = page.getByRole("dialog", { name: "Preview as recipient" });
  const signedAs = viewer.getByRole("textbox", { name: "Signed as" });
  await signedAs.click();
  await signedAs.fill("Pat");
  await expect(viewer.locator(".card-viewer-layout")).toHaveAttribute("data-phase", "sealed");
  await viewer.getByRole("button", { name: "Close", exact: true }).click();
  await expect(viewer).toBeHidden();
  await toolbar.getByRole("button", { name: "Preview as recipient" }).click();
  const skip = viewer.getByRole("button", { name: "Skip opening" });
  await fullControl(skip);
  const envelope = viewer.getByRole("button", { name: /Tap to open/ });
  await fullControl(envelope);
  expect((await envelope.boundingBox())!.y + (await envelope.boundingBox())!.height)
    .toBeLessThanOrEqual((await skip.boundingBox())!.y + 1);
  await skip.click();
  const front = viewer.locator(".card-viewer-front");
  const next = viewer.getByRole("button", { name: "Next" });
  await fullControl(front);
  await fullControl(next);
  const scroll = viewer.locator(".card-viewer-scroll");
  const fitsStage = () => scroll.evaluate(element => element.scrollHeight <= element.clientHeight + 1 &&
    element.scrollWidth <= element.clientWidth + 1);
  expect(await fitsStage()).toBe(true);
  await next.click();
  const inside = viewer.getByRole("article", { name: "Inside left" });
  await fullControl(inside);
  expect(await fitsStage()).toBe(true);
  if (page.viewportSize()!.width === 669) {
    await expect(viewer.getByRole("article", { name: "Inside right" })).toBeVisible();
    await page.setViewportSize({ width: 382, height: 580 });
    await expect(viewer.getByRole("article", { name: "Inside right" })).toBeHidden();
    await fullControl(inside);
    await page.setViewportSize({ width: 669, height: 867 });
    await expect(viewer.getByRole("article", { name: "Inside right" })).toBeVisible();
  }
  const viewerScreenshot = info.outputPath("viewer.png");
  await page.screenshot({ path: viewerScreenshot });
  await info.attach("viewer", { path: viewerScreenshot, contentType: "image/png" });
  await viewer.getByRole("button", { name: "Close" }).click();

  for (const path of ["/", "/pricing", "/how-it-works", "/sample-card-box"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await fitsViewport()).toBe(true);
    const footer = page.locator(".footer-redesign");
    expect(await footer.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  }
});

test("public layout respects card preview and field limits", async ({ page }) => {
  for (const path of [
    "/", "/how-it-works", "/pricing", "/for-guests", "/workspace", "/about", "/contact",
    "/feedback", "/accessibility", "/privacy", "/terms", "/start", "/sample-card-box",
    "/cards?category=Wedding", "/wedding-card-box", "/birthday-cards", "/send",
    "/send?template=studio-black-tie-v1",
  ]) {
    await page.goto(path);
    await expect(page.locator("main")).toBeVisible();
    expect(await sizeReport(page), path).toEqual([]);
    const { width } = page.viewportSize()!;
    const spacing = await spacingReport(page, "body");
    expect(spacing.strayBorders, path).toEqual([]);
    if ([390, 1440].includes(width) &&
        ["/", "/pricing", "/send", "/terms", "/contact", "/about", "/for-guests", "/feedback"].includes(path)) {
      expect(spacing.gaps, path).toEqual([]);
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
    expect(await spacingReport(page, ".design-editor"), tool).toEqual({ gaps: [], strayBorders: [] });
    expect(await sizeReport(page), tool).toEqual([]);
  }
});
