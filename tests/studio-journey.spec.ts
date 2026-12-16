import { test, expect } from "@playwright/test";

test.use({ video: "on" });

test.describe("Round 14 card editor journey", () => {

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
            await page.screenshot({ path: info.outputPath(`round14-tool-${tool.toLowerCase()}.png`), animations: "disabled" });
          await editor.getByRole("button", { name: "Done", exact: true }).click();
        }
      }
      await panels.getByRole("button", { name: "Envelope", exact: true }).click();
      await expect(editor.getByRole("img", { name: "Envelope and liner preview" })).toHaveAttribute("data-liner", "plain");
      await page.screenshot({ path: info.outputPath("round14-tool-envelope.png") });
      await editor.getByRole("button", { name: "Done", exact: true }).click();
      await page.screenshot({ path: info.outputPath("round14-editor.png") });
      await editor.getByRole("button", { name: "Preview as recipient" }).click();
      const viewer = page.getByRole("dialog", { name: "Preview as recipient" });
      await viewer.getByRole("button", { name: /Tap to open/ }).click();
      await expect(viewer.getByRole("article", { name: "Front", exact: true })).toContainText("A front cover worth keeping");
      await viewer.getByRole("button", { name: "Next", exact: true }).click();
      await expect(viewer.getByRole("article", { name: "Inside left", exact: true })).toBeVisible();
      await page.screenshot({ path: info.outputPath("round14-viewer.png") });
      await viewer.getByRole("button", { name: "Close" }).click();
      await editor.getByRole("button", { name: /All templates/ }).click();
      await page.getByRole("searchbox", { name: "Search templates" }).fill("Paper Parade");
      await expect(page.getByRole("button", { name: "Paper Parade", exact: true })).toBeVisible();
      await page.getByRole("button", { name: "Paper Parade", exact: true }).click();
      await expect(page.getByRole("dialog", { name: "Start a new card?" })).toHaveCount(0);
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

test("signed-in drafts can be recognized, renamed, deleted and recovered after conflicting edits", async ({ page, context }) => {
  await page.goto("/workspace");
  await page.getByLabel("Email address", { exact: true }).fill("host@digitalcardbox.test");
  await page.getByLabel("Password", { exact: true }).fill("CardBoxReview!2026");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("A little hello");
  await page.goto("/cards");
  const edit = async (tab: typeof page, message: string, saved = true) => {
    await tab.getByRole("button", { name: "Edit Title", exact: true }).click();
    await tab.locator(".design-inline-input").fill(message);
    await tab.locator(".design-inline-input").press("Control+Enter");
    if (saved) await expect(tab.getByText(/^Saved ·/)).toBeVisible();
  };
  await page.getByRole("button", { name: "Create blank", exact: true }).click();
  await edit(page, "One of two birthday cards");
  await page.getByRole("button", { name: /All templates/ }).click();
  const draft = page.getByRole("region", { name: "Drafts", exact: true });
  await expect(draft.locator(".draft-thumbnail [data-card-face=front]")).toHaveCount(1);
  await expect(draft.getByText(/^Today,/)).toBeVisible();
  const cover = draft.getByRole("button", { name: "Resume saved card", exact: true });
  expect((await cover.boundingBox())!.width).toBeGreaterThan(62);
  expect(await cover.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(14);
  const menu = draft.locator("summary");
  expect(await menu.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(14);
  expect((await menu.boundingBox())!.height).toBeGreaterThanOrEqual(44);

  await menu.click();
  const rename = draft.getByRole("button", { name: "Rename One of two birthday cards" });
  expect(await rename.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(14);
  expect((await rename.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await rename.click();
  await draft.getByRole("textbox", { name: "Draft name" }).fill("Sam’s birthday");
  await draft.getByRole("button", { name: "Save name" }).click();
  await expect(draft.getByText("Sam’s birthday", { exact: true })).toBeVisible();
  await draft.locator("summary").click();
  await draft.getByRole("button", { name: "Delete Sam’s birthday" }).click();
  await expect(draft.getByText("Draft deleted.")).toBeVisible();
  await draft.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(draft.getByText("Sam’s birthday", { exact: true })).toBeVisible();
  const second = await context.newPage();
  await second.goto("/cards");
  await second.getByRole("button", { name: "Resume saved card", exact: true }).click();
  await draft.getByRole("button", { name: "Resume saved card", exact: true }).click();
  await edit(page, "Newer version from the first tab");
  await edit(second, "The second tab’s version", false);
  const conflict = second.getByRole("complementary", { name: "Draft changed" });
  await expect(conflict.getByRole("alert")).toContainText("changed in another tab");
  await conflict.getByRole("button", { name: "Load the newer version" }).click();
  await expect(second.locator(".editor-stage .design-canvas")).toContainText("Newer version from the first tab");
  await edit(page, "One more saved version");
  await edit(second, "Keep this version too", false);
  await conflict.getByRole("button", { name: "Keep mine as a new draft" }).click();
  await expect(second.getByText(/^Saved ·/)).toBeVisible();
  await second.getByRole("button", { name: /All templates/ }).click();
  await expect(second.getByRole("button", { name: "Resume saved card", exact: true })).toHaveCount(2);
  await second.getByRole("button", { name: "See all", exact: true }).click();
  await expect(second.getByRole("list", { name: "Saved drafts" })).toHaveAttribute("data-expanded", "true");
});

test("an unedited template URL restores the same card on reload, Back and Forward", async ({ page, context }) => {
  const url = "/send?template=studio-little-meadow-v1";
  const editor = page.getByRole("region", { name: "Personalize your design" });
  await page.goto(url);
  await expect(editor.locator(".editor-title strong")).toHaveText("Little Meadow");
  await page.reload();
  await expect(editor.locator(".editor-title strong")).toHaveText("Little Meadow");
  await expect(editor.getByText(/^Saved ·/)).toHaveCount(0);
  for (const [width, height] of [[320, 568], [382, 580], [669, 867], [844, 390]]) {
    await page.setViewportSize({ width, height });
    await page.reload();
    await expect(editor.locator(".editor-stage .design-canvas")).toBeInViewport({ ratio: .98 });
    await expect(editor.getByRole("navigation", { name: "Card panels" })).toBeInViewport({ ratio: .98 });
    await expect(editor.getByRole("navigation", { name: "Design tools" })).toBeInViewport({ ratio: .98 });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await editor.getByRole("button", { name: /All templates/ }).click();
  await page.getByRole("searchbox", { name: "Search templates" }).fill("Little Meadow");
  await page.getByRole("button", { name: "Little Meadow", exact: true }).click();
  await page.goBack();
  await expect(editor).toHaveCount(0);
  await page.goForward();
  await expect(editor.locator(".editor-title strong")).toHaveText("Little Meadow");
  const second = await context.newPage();
  await second.goto("/cards?template=studio-birthday-age-v4");
  const tabs = second.getByRole("navigation", { name: "Card panels" });
  const canvas = second.locator(".editor-stage .design-canvas");
  await expect(canvas).toContainText("Age is just a number.");
  await tabs.getByRole("button", { name: "Inside left" }).click();
  await expect(canvas.locator(".design-text-layer")).toHaveCount(0);
  await tabs.getByRole("button", { name: "Inside right" }).click();
  await expect(canvas.getByRole("button", { name: "Edit Printed sentiment" })).toHaveText("Yours just happens to be a big one.");
  await expect(canvas.getByRole("button", { name: "Edit Your message" })).toHaveText("Write your message");
  await expect(canvas.locator(".design-text-layer")).toHaveCount(3);
});

test("starting a new template prompts only when the current edit could not be saved", async ({ page }) => {
  await page.addInitScript(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "dcb-composition-drafts:card") throw new Error("Test storage unavailable");
      return write.call(this, key, value);
    };
  });
  await page.goto("/cards");
  await page.getByRole("button", { name: "Create blank", exact: true }).click();
  await page.getByRole("button", { name: "Edit Title", exact: true }).click();
  await page.locator(".design-inline-input").fill("My edits are still here");
  await page.locator(".design-inline-input").press("Control+Enter");
  await expect(page.getByText("Draft is open in this tab")).toBeVisible();
  await page.getByRole("button", { name: /All templates/ }).click();
  await page.getByRole("searchbox", { name: "Search templates" }).fill("Little Meadow");
  await page.getByRole("button", { name: "Little Meadow", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Start a new card?" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Keep editing" }).click();
  await expect(page.locator(".editor-stage .design-canvas")).toContainText("My edits are still here");
});

test("selection clears without moving the page tabs while editing", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/cards");
  await page.getByRole("button", { name: "Create blank", exact: true }).click();
  const editor = page.getByRole("region", { name: "Personalize your design" });
  const tabs = editor.getByRole("navigation", { name: "Card panels" });
  const canvas = editor.locator(".editor-stage .design-canvas");
  const tools = editor.getByRole("navigation", { name: "Design tools" });
  await expect(canvas.locator(".is-selected")).toHaveCount(0);
  await tools.getByRole("button", { name: "Text", exact: true }).click();
  const before = await tabs.evaluate(node => node.getBoundingClientRect().top + scrollY);
  await canvas.getByRole("button", { name: "Edit Title", exact: true }).click();
  await expect(canvas.locator(".design-inline-input")).toBeVisible();
  await expect(editor.locator(".canvas-typing-hint")).toBeVisible();
  const after = await tabs.evaluate(node => node.getBoundingClientRect().top + scrollY);
  expect(Math.abs(after - before)).toBeLessThanOrEqual(2);
  await page.keyboard.press("Escape");
  await expect(canvas.locator(".design-inline-input, .is-selected")).toHaveCount(0);
  await canvas.getByRole("button", { name: "Edit Title", exact: true }).click();
  await expect(editor.locator(".canvas-typing-hint")).toHaveCount(0);
  await tabs.getByRole("button", { name: "Inside right", exact: true }).click();
  await expect(canvas.locator(".design-inline-input, .is-selected")).toHaveCount(0);
});
