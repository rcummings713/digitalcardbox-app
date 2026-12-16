import { test, expect } from "@playwright/test";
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
  await fullControl(editor.getByRole("navigation", { name: "Card panels" }));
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
    expect(new Set(rows).size).toBe(1);
  }
  await dock.getByRole("button", { name: "Text", exact: true }).click();
  const panel = editor.getByRole("region", { name: "Text tools" });
  await expect(panel).toBeVisible();
  await fullControl(canvas);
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
