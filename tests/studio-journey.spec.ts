import { test, expect } from "@playwright/test";

test.use({ video: "on" });

test.describe("Round 12 card editor journey", () => {

  for (const [width, height] of [[390, 844], [1440, 900]]) {
    test(`restores a draft and previews every card face at ${width}px`, async ({ page: firstPage, context }, info) => {
      let page = firstPage;
      await page.setViewportSize({ width, height });
      await page.goto("/cards");
      await page.getByRole("button", { name: "Create blank", exact: true }).click();
      let editor = page.getByRole("region", { name: "Personalize your design" });
      let panels = editor.getByRole("navigation", { name: "Card panels" });
      let tools = editor.getByRole("navigation", { name: "Design tools" });
      await expect(editor.getByText(/^Saved ·/)).toHaveCount(0);
      await expect(editor.locator(".editor-stage .design-canvas")).toHaveCSS("background-color", "rgb(255, 255, 255)");
      await expect(editor.getByText("Text doesn’t fit.")).toHaveCount(0);
      await editor.getByRole("button", { name: "Edit Title", exact: true }).click();
      await editor.locator(".design-inline-input").fill("A front cover worth keeping");
      await editor.locator(".design-inline-input").press("Control+Enter");
      await expect(editor.getByText(/^Saved ·/)).toBeVisible();
      await expect(page).toHaveURL(/template=blank/);
      await page.goBack();
      await expect(page.getByRole("button", { name: "Resume saved card" })).toBeVisible();
      await page.goForward();
      await expect(editor.locator(".editor-stage .design-canvas")).toContainText("A front cover worth keeping");
      await page.reload();
      await expect(editor.locator(".editor-stage .design-canvas")).toContainText("A front cover worth keeping");

      await page.close();
      page = await context.newPage();
      await page.setViewportSize({ width, height });
      await page.goto("/cards");
      await page.getByRole("button", { name: "Resume saved card" }).click();
      editor = page.getByRole("region", { name: "Personalize your design" });
      panels = editor.getByRole("navigation", { name: "Card panels" });
      tools = editor.getByRole("navigation", { name: "Design tools" });
      const canvas = editor.locator(".editor-stage .design-canvas");
      await expect(canvas).toContainText("A front cover worth keeping");
      await expect(canvas).toBeInViewport({ ratio: .98 });
      await expect(panels).toBeInViewport({ ratio: .98 });
      const title = editor.getByRole("button", { name: "Edit Title", exact: true });
      const point = await title.evaluate(node => {
        const text = node.firstChild!;
        const range = document.createRange();
        range.setStart(text, 7);
        range.setEnd(text, 8);
        const rect = range.getBoundingClientRect();
        return { x: rect.left + rect.width / 4, y: rect.top + rect.height / 2 };
      });
      await page.mouse.click(point.x, point.y);
      const field = editor.locator(".design-inline-input");
      await expect(field).toBeFocused();
      expect(await field.evaluate((input: HTMLTextAreaElement) => input.selectionStart)).toBe(7);
      const shortHeight = (await field.boundingBox())!.height;
      await field.press("ArrowRight");
      await field.press("Space");
      expect((await field.boundingBox())!.height).toBe(shortHeight);
      await field.fill("A front cover worth keeping");
      await field.press("Control+Enter");

      for (const panel of ["Front", "Inside left", "Inside right", "Back"]) {
        await panels.getByRole("button", { name: panel, exact: true }).click();
        for (const tool of ["Text", "Styles", "Add", "Animate", "Decor", "Layers"]) {
          await tools.getByRole("button", { name: tool, exact: true }).click();
          await expect(editor.getByRole("button", { name: "Done", exact: true })).toBeVisible();
          await expect(canvas).toBeInViewport({ ratio: .98 });
          if (width === 390) {
            const pageTabs = (await panels.boundingBox())!;
            const sheet = (await editor.locator(".editor-inspector").boundingBox())!;
            expect(pageTabs.y + pageTabs.height).toBeLessThanOrEqual(sheet.y + 1);
          }
          if (panel === "Front" && tool === "Animate") {
            await editor.getByRole("button", { name: "Gentle rise", exact: true }).click();
            await expect(editor.getByRole("button", { name: "Gentle rise", exact: true })).toHaveAttribute("aria-pressed", "true");
            await expect(editor.locator("[data-layer-id=cover-greeting]")).toHaveCSS("animation-name", "dcb-motion-rise");
          }
          if (panel === "Front")
            await page.screenshot({ path: info.outputPath(`round12-tool-${tool.toLowerCase()}.png`), animations: "disabled" });
          await editor.getByRole("button", { name: "Done", exact: true }).click();
        }
      }
      await panels.getByRole("button", { name: "Envelope", exact: true }).click();
      await expect(editor.getByRole("img", { name: "Envelope and liner preview" })).toHaveAttribute("data-liner", "plain");
      await page.screenshot({ path: info.outputPath("round12-tool-envelope.png") });
      await editor.getByRole("button", { name: "Done", exact: true }).click();
      await page.screenshot({ path: info.outputPath("round12-editor.png") });
      await editor.getByRole("button", { name: "Preview as recipient" }).click();
      const viewer = page.getByRole("dialog", { name: "Preview as recipient" });
      await viewer.getByRole("button", { name: /Tap to open/ }).click();
      await expect(viewer.getByRole("article", { name: "Front", exact: true })).toContainText("A front cover worth keeping");
      await viewer.getByRole("button", { name: "Next", exact: true }).click();
      await expect(viewer.getByRole("article", { name: "Inside left", exact: true })).toBeVisible();
      await page.screenshot({ path: info.outputPath("round12-viewer.png") });
      await viewer.getByRole("button", { name: "Close" }).click();
      await editor.getByRole("button", { name: /All templates/ }).click();
      await page.getByRole("searchbox", { name: "Search templates" }).fill("Paper Parade");
      await expect(page.getByRole("button", { name: "Paper Parade", exact: true })).toBeVisible();
      await page.getByRole("button", { name: "Paper Parade", exact: true }).click();
      const prompt = page.getByRole("dialog", { name: "Start a new card?" });
      await prompt.getByRole("button", { name: "Start a new card", exact: true }).click();
      await expect(panels.getByRole("button", { name: "Front", exact: true })).toHaveAttribute("aria-pressed", "true");
      await panels.getByRole("button", { name: "Inside left", exact: true }).click();
      await editor.getByRole("button", { name: "Edit Printed sentiment", exact: true }).click();
      await editor.locator(".design-inline-input").fill("Make a wish.");
      await editor.locator(".design-inline-input").press("Control+Enter");
      await expect(editor.locator(".design-canvas")).toContainText("Make a wish.");
      await editor.getByRole("button", { name: "Edit Printed sentiment", exact: true }).click();
      const sentiment = editor.locator(".design-inline-input");
      const originalHeight = (await sentiment.boundingBox())!.height;
      await sentiment.fill("One\nTwo\nThree\nFour\nFive\nSix\nSeven\nEight\nNine\nTen");
      await expect.poll(async () => (await sentiment.boundingBox())!.height).toBeGreaterThan(originalHeight);
      await sentiment.press("Escape");
      await expect(editor.locator(".design-canvas")).toContainText("Make a wish.");

    });
  }
});

test("the studio waits for identity before the first edit can be saved", async ({ page }) => {
  let releaseSession!: () => void;
  const pending = new Promise<void>(resolve => { releaseSession = resolve; });
  await page.route("**/api/session", async route => {
    await pending;
    await route.continue();
  });
  await page.goto("/cards");
  await expect(page.getByText("Opening the design studio…")).toBeVisible();
  await expect(page.getByRole("button", { name: "Create blank", exact: true })).toHaveCount(0);
  releaseSession();
  await page.getByRole("button", { name: "Create blank", exact: true }).click();
  await page.getByRole("button", { name: "Edit Title", exact: true }).click();
  await page.locator(".design-inline-input").fill("Saved on the first edit");
  await page.locator(".design-inline-input").press("Control+Enter");
  await expect(page.getByText(/^Saved ·/)).toBeVisible();
});
