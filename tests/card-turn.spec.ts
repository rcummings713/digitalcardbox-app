import { test, expect } from "@playwright/test";

for (const [width, height] of [[1440, 900], [390, 844], [844, 390]]) {
  test(`card turns keep the same mounted faces at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/cards?template=studio-black-tie-v1");
    await page.getByRole("button", { name: "Preview as recipient" }).click();
    const viewer = page.getByRole("dialog", { name: "Preview as recipient" });
    await viewer.getByRole("button", { name: "Skip opening" }).click();
    const card = viewer.locator(".card3d");
    await expect(card.locator(".card3d-face")).toHaveCount(4);
    const stamp = await card.evaluate(node => {
      const identity = new Set(node.querySelectorAll(".card3d-face"));
      (window as typeof window & { sameFaces?: () => boolean }).sameFaces =
        () => [...node.querySelectorAll(".card3d-face")].every(face => identity.has(face));
      return identity.size;
    });
    expect(stamp).toBe(4);
    for (const action of ["Next", "Previous", "Back, page 4", "Front, page 1"]) {
      await viewer.getByRole("button", { name: action === "Back, page 4" ? /^Back, page [34]$/ : action, exact: true }).click();
      if (action === "Back, page 4") {
        const credit = viewer.locator(".card-colophon-brand");
        await expect(credit).toHaveAttribute("href", "/");
        await expect(credit.getByRole("img", { name: "TheDigitalCardBox" })).toBeVisible();
        await expect(credit.locator('[data-symbol="mail"]')).toHaveCSS("color", "rgb(200, 40, 72)");
        expect(await credit.evaluate(node => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
      }
      expect(await card.evaluate(node => node.querySelectorAll("[hidden]").length)).toBe(0);
      expect(await page.evaluate(() => (window as typeof window & { sameFaces?: () => boolean }).sameFaces?.())).toBe(true);
    }
    await expect(viewer.getByRole("article", { name: "Front", exact: true })).toBeVisible();
    await expect(card.locator('.card3d-leaf').first().locator('[data-side="back"]')).toHaveCSS("visibility", "hidden");
    await expect(card.locator('.card3d-leaf').first()).toHaveCSS("z-index", "2");
    await expect(card.locator('.card3d-leaf').last()).toHaveCSS("z-index", "1");
  });
}

test("the slow opening frame stays on the cover before the spine moves", async ({ page }, info) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/cards?template=studio-black-tie-v1");
  await page.getByRole("button", { name: "Preview as recipient" }).click();
  const viewer = page.getByRole("dialog", { name: "Preview as recipient" });
  await viewer.getByRole("button", { name: "Skip opening" }).click();
  const stage = viewer.locator(".card-viewer-scroll");
  const next = viewer.getByRole("button", { name: "Next", exact: true });
  await expect(next).toBeEnabled();
  await page.evaluate(() => document.fonts.ready);
  await expect(viewer.locator(".card3d-viewport")).toHaveAttribute("data-wide", "true");
  await page.addStyleTag({ content: ".card3d, .card3d-leaf { transition-duration: 14s !important; }" });
  const shot = async () => (await stage.screenshot()).toString("base64");
  const before = await shot();
  await next.click();
  await page.waitForTimeout(80);
  const early = await shot();
  const changed = await page.evaluate(async (screenshots) => {
    const pixels = await Promise.all(screenshots.map(async base64 => {
      const image = new Image();
      image.src = "data:image/png;base64," + base64;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d")!;
      context.drawImage(image, 0, 0);
      return context.getImageData(0, 0, image.width, image.height).data;
    }));
    let count = 0;
    for (let i = 0; i < pixels[0].length; i += 4) {
      if ([0, 1, 2].some(channel => Math.abs(pixels[0][i + channel] - pixels[1][i + channel]) > 32)) count++;
    }
    return count / (pixels[0].length / 4);
  }, [before, early]);
  if (changed >= .02) {
    await info.attach("cover-before", { body: Buffer.from(before, "base64"), contentType: "image/png" });
    await info.attach("cover-early", { body: Buffer.from(early, "base64"), contentType: "image/png" });
  }
  expect(changed).toBeLessThan(.02);
});

test("opening finishes play once and respect reduced motion", async ({ page }) => {
  await page.goto("/cards?template=card-bd-06-v1");
  await page.getByRole("button", { name: "Preview as recipient" }).click();
  const viewer = page.getByRole("dialog", { name: "Preview as recipient" });
  await viewer.getByRole("button", { name: "Skip opening" }).click();
  await expect(viewer.locator('[data-foil="gold"][data-card-face="front"]')).toHaveCount(1);
  await viewer.getByRole("button", { name: "Next", exact: true }).click();
  const effect = viewer.locator(".card-open-effect");
  await expect(effect).toBeVisible();
  await expect(effect).toHaveCount(0, { timeout: 2600 });
  await viewer.getByRole("button", { name: "Previous", exact: true }).click();
  await viewer.getByRole("button", { name: "Next", exact: true }).click();
  await page.waitForTimeout(800);
  await expect(effect).toHaveCount(0);
  await viewer.getByRole("button", { name: "Close", exact: true }).click();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("button", { name: "Preview as recipient" }).click();
  await viewer.getByRole("button", { name: "Skip opening" }).click();
  await viewer.getByRole("button", { name: "Next", exact: true }).click();
  await expect(viewer.locator(".card3d-leaf").first()).toHaveCSS("transition-duration", "0s");
  await expect(effect).toHaveCount(0);
});

test("phone previews skip blank left panels and retain a sender's left note", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/cards?template=card-bd-06-v1");
  const preview = page.getByRole("button", { name: "Preview as recipient" });
  const viewer = page.getByRole("dialog", { name: "Preview as recipient" });
  await preview.click();
  await viewer.getByRole("button", { name: "Skip opening" }).click();
  await viewer.getByRole("button", { name: "Next", exact: true }).click();
  await expect(viewer.getByRole("article", { name: "Inside right", exact: true })).toContainText("Good news:");
  await expect(viewer.getByRole("article", { name: "Inside left", exact: true })).toHaveCount(0);
  await expect(viewer.locator('[data-layer-id="punchline"]')).toHaveCSS("background-image", "none");
  const canvas = viewer.getByRole("article", { name: "Inside right", exact: true }).locator(".design-canvas");
  const paper = await canvas.evaluate(node => getComputedStyle(node).getPropertyValue("--design-paper").trim());
  const coverBox = (await canvas.boundingBox())!;
  const payoffBox = (await canvas.locator('[data-layer-id="punchline"]').boundingBox())!;
  const png = (await canvas.screenshot({ scale: "css" })).toString("base64");
  const actual = await page.evaluate(async ({ png, x, y }) => {
    const image = new Image();
    image.src = "data:image/png;base64," + png;
    await image.decode();
    const sample = document.createElement("canvas");
    sample.width = sample.height = 1;
    const context = sample.getContext("2d")!;
    context.drawImage(image, x, y, 1, 1, 0, 0, 1, 1);
    return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3);
  }, { png, x: Math.floor(coverBox.width / 2), y: Math.floor(payoffBox.y - coverBox.y - 10) });
  const expected = [1, 3, 5].map(start => parseInt(paper.slice(start, start + 2), 16));
  expect(Math.max(...actual.map((color, channel) => Math.abs(color - expected[channel])))).toBeLessThanOrEqual(2);
  await viewer.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Inside left", exact: true }).click();
  await page.getByRole("button", { name: "Add a note on this page" }).click();
  const note = page.getByLabel("Inside left note", { exact: true });
  await expect(note).toBeFocused();
  await expect(note).toHaveValue("");
  await note.fill("See you at the party!");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await preview.click();
  await viewer.getByRole("button", { name: "Skip opening" }).click();
  await viewer.getByRole("button", { name: "Next", exact: true }).click();
  await expect(viewer.getByRole("article", { name: "Inside left", exact: true })).toContainText("See you at the party!");
});
