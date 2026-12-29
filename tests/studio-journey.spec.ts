import { test, expect } from "@playwright/test";
import { overlappingCardText, sizeReport, spacingReport, tileCornerReport } from "./helpers/layout-checks";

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
      await expect(editor.getByText(/^Saved at /)).toHaveCount(0);
      await expect(editor.locator(".editor-stage .design-canvas")).toHaveCSS("background-color", "rgb(255, 255, 255)");
      await expect(editor.getByText("Text doesn’t fit.")).toHaveCount(0);
      await editor.getByRole("button", { name: "Edit Title", exact: true }).click();
      await editor.locator(".design-inline-input").fill("A front cover worth keeping");
      await editor.locator(".design-inline-input").press("Control+Enter");
      await expect(editor.getByText(/^Saved at /)).toBeVisible();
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
        await expect(canvas.locator(".is-selected")).toHaveCount(0);
        expect(await overlappingCardText(page, ".editor-stage"), panel).toEqual([]);
        for (const tool of ["Text", "Styles", "Uploads", "Animate", "Elements", "Layers"]) {
          await tools.getByRole("button", { name: tool, exact: true }).click();
          await expect(editor.getByRole("button", { name: "Done", exact: true })).toBeVisible();
          await expect(canvas).toBeInViewport({ ratio: .98 });
          if (panel === "Front") {
            const spacing = await spacingReport(page, ".design-editor");
            expect(spacing.gaps, tool).toEqual([]);
            expect(spacing.sidewaysScroll, tool).toBe(false);
            expect(await sizeReport(page), tool).toEqual([]);
          }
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
      await editor.getByRole("button", { name: "To", exact: true }).click();
      await expect(editor.getByRole("img", { name: "Envelope and liner preview" })).toHaveAttribute("data-liner", "plain");
      await page.screenshot({ path: info.outputPath("round14-tool-envelope.png") });
      await editor.getByRole("button", { name: "Done", exact: true }).click();
      await page.screenshot({ path: info.outputPath("round14-editor.png") });
      await editor.getByRole("button", { name: "Preview as recipient" }).click();
      const viewer = page.getByRole("dialog", { name: "Preview as recipient" });
      await viewer.getByRole("button", { name: /Tap to open/ }).click();
      await expect(viewer.getByRole("article", { name: "Front", exact: true })).toContainText("A front cover worth keeping");
      await viewer.getByRole("button", { name: "Next", exact: true }).click();
      await expect(viewer.getByRole("article", { name: "Inside right", exact: true })).toBeVisible();
      await page.screenshot({ path: info.outputPath("round14-viewer.png") });
      await viewer.getByRole("button", { name: "Close" }).click();
      await editor.getByRole("button", { name: /All templates/ }).click();
      await page.getByRole("searchbox", { name: "Search templates" }).fill("Paper Parade");
      await expect(page.getByRole("button", { name: "Paper Parade", exact: true })).toBeVisible();
      await page.getByRole("button", { name: "Paper Parade", exact: true }).click();
      await expect(page.getByRole("dialog", { name: "Start a new card?" })).toHaveCount(0);
      await expect(panels.getByRole("button", { name: "Front", exact: true })).toHaveAttribute("aria-pressed", "true");
      await panels.getByRole("button", { name: "Inside left", exact: true }).click();
      await editor.getByRole("button", { name: "Add a note on this page" }).click();
      await editor.getByLabel("Inside left note", { exact: true }).fill("Make a wish.");
      await editor.getByRole("button", { name: "Done", exact: true }).click();
      await expect(editor.locator(".design-canvas")).toContainText("Make a wish.");
      await editor.getByRole("button", { name: "Edit Inside left note", exact: true }).click();
      const sentiment = editor.locator(".design-inline-input");
      const originalHeight = (await sentiment.boundingBox())!.height;
      await sentiment.fill("One\nTwo\nThree\nFour\nFive\nSix\nSeven\nEight\nNine\nTen");
      await expect.poll(async () => (await sentiment.boundingBox())!.height).toBeGreaterThan(originalHeight);
      await sentiment.press("Escape");
      await expect(editor.locator(".design-canvas")).toContainText("Make a wish.");

    });
  }
});

test("the send gallery keeps its favorite controls clear of the card designs", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-16T16:00:00Z"));
  await page.goto("/send");
  const more = page.getByRole("button", { name: /^Show \d+ more$/ });
  await expect(more).toBeVisible();
  while (await more.count()) await more.click();
  await expect(page.locator(".template-tile")).toHaveCount(213);
  await page.mouse.move(0, 0);
  await expect(page.locator(".template-name-pill:visible")).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of [[320, 568], [390, 844], [430, 932], [768, 1024], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    expect(await tileCornerReport(page), `${width}×${height}`).toEqual([]);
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
  await expect(page.getByText(/^Saved at /)).toBeVisible();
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
    if (saved) await expect(tab.getByText(/^Saved at /)).toBeVisible();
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
  await expect(second.getByText(/^Saved at /)).toBeVisible();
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
  await expect(editor.getByText(/^Saved at /)).toHaveCount(0);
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

for (const [path, kind] of [
  ["/send?template=studio-black-tie-v1", "card"],
  ["/cards?template=blank", "card"],
  ["/invitations?template=blank", "invitation"],
] as const) {
  test(`edits survive reload when opened from a template link on ${path}`, async ({ page, context }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);
    const editor = page.getByRole("region", { name: "Personalize your design" });
    const canvas = editor.locator(".editor-stage .design-canvas");
    const drafts = () => page.evaluate(scope =>
      JSON.parse(localStorage.getItem("dcb-composition-drafts:" + scope) ?? "[]").map((draft: { id: string }) => draft.id),
      kind);
    const original = () => canvas.locator("button.design-text-layer").first();
    await expect(original()).toBeVisible();
    const pristine = await original().innerText();
    await page.reload();
    await expect(original()).toHaveText(pristine);
    expect(await drafts()).toEqual([]);
    for (const suffix of [" QQ", " QQ again"]) {
      const changed = (pristine.startsWith("Add a") ? "A card to keep" : pristine) + suffix;
      await original().click();
      const input = canvas.locator(".design-inline-input");
      await input.fill(changed);
      await input.press("Control+Enter");
      if (path.startsWith("/send")) {
        await editor.getByRole("button", { name: "Envelope", exact: true }).click();
        await editor.getByRole("button", { name: "To", exact: true }).click();
        await editor.getByRole("textbox", { name: "To", exact: true }).fill("Kim");
      }
      await expect(editor.getByRole("status").filter({ hasText: /Saved/ })).toBeVisible();
      const [id] = await drafts();
      expect(id).toBeTruthy();
      expect(await page.evaluate(() => history.state?.draftId)).toBe(id);
      expect(new URL(page.url()).searchParams.has("draft")).toBe(false);
      await page.reload();
      await expect(original()).toHaveText(changed);
      expect(await drafts()).toEqual([id]);
      if (path.startsWith("/send")) {
        await editor.getByRole("button", { name: "Envelope", exact: true }).click();
        await editor.getByRole("button", { name: "To", exact: true }).click();
        await expect(editor.getByRole("textbox", { name: "To", exact: true })).toHaveValue("Kim");
        await expect(editor.getByRole("img", { name: "Envelope and liner preview" })).toContainText("Kim");
        await editor.getByRole("button", { name: "Front", exact: true }).click();
      }
    }
    if (path.startsWith("/send")) {
      const gallery = await context.newPage();
      await gallery.goto("/send");
      await expect(gallery.getByRole("button", { name: "Resume saved card", exact: true })).toHaveCount(1);
      await gallery.close();
    }
  });
}

test("the phone typing hint fits both card faces and dismisses after input or timeout", async ({ browser }, info) => {
  for (const [width, height] of [[320, 568], [360, 780], [390, 844], [430, 932]]) {
    const context = await browser.newContext({ baseURL: info.project.use.baseURL, hasTouch: true, viewport: { width, height } });
    const page = await context.newPage();
    try {
      await page.goto("/cards?template=studio-black-tie-v1");
      const tabs = page.getByRole("navigation", { name: "Card panels" });
      const canvas = page.locator(".editor-stage .design-canvas");
      for (const [panel, layer] of [["Inside right", "message"], ["Front", "front"]]) {
        await tabs.getByRole("button", { name: panel, exact: true }).tap();
        await page.evaluate(() => sessionStorage.removeItem("dcb:typing-hint-seen"));
        const tabTop = () => tabs.evaluate(element => element.getBoundingClientRect().top + scrollY);
        const before = await tabTop();
        await (layer === "front" ? canvas.locator("button.design-text-layer").first() : canvas.locator(`button[data-layer-id="${layer}"]`)).tap();
        await expect(canvas.locator(".design-inline-input")).toHaveCount(0);
        await page.getByRole("toolbar", { name: "Selected element" }).getByRole("button", { name: "Edit", exact: true }).tap();
        const hint = page.locator(".canvas-typing-hint");
        await expect(hint).toHaveText("Tap outside the text to finish.");
        await expect(hint).toHaveCSS("font-size", "14px");
        await expect(hint).toBeVisible();
        const bounds = await page.evaluate(() => ({
          width: document.documentElement.scrollWidth, viewport: innerWidth,
          overflow: Array.from(document.querySelectorAll("body *")).filter(el => {
            const rect = el.getBoundingClientRect();
            return rect.right > innerWidth && rect.width && !el.closest(".selection-scroll,.design-dock-options,.studio-page-strip,.design-canvas");
          }).slice(0, 12).map(el => [el.tagName, String(el.className), el.getBoundingClientRect().right]),
        }));
        expect([bounds.width, bounds.viewport], panel + JSON.stringify(bounds.overflow)).toEqual([width, width]);
        expect(await canvas.evaluate(element => {
          const bounds = element.getBoundingClientRect();
          const box = element.querySelector(".canvas-typing-hint")!.getBoundingClientRect();
          const inBounds = box.left >= bounds.left - 1 && box.right <= bounds.right + 1 &&
            box.top >= bounds.top - 1 && box.bottom <= bounds.bottom + 1;
          return inBounds && [...element.querySelectorAll(".design-text-layer")].every(text => {
            const other = text.getBoundingClientRect();
            return other.bottom <= box.top || other.top >= box.bottom || other.right <= box.left || other.left >= box.right;
          });
        })).toBe(true);
        expect(await tabTop()).toBeCloseTo(before, 0);
        if (panel === "Inside right") await canvas.locator(".design-inline-input").press("KeyA");
        await expect(hint).toBeHidden({ timeout: 5000 });
        await page.keyboard.press("Escape");
        await expect(canvas.locator(".design-inline-input")).toHaveCount(0);
        await expect(page.locator('.selection-tools[data-typing="true"]')).toHaveCount(0);
        expect(await tabTop()).toBeCloseTo(before, 0);
      }
    } finally {
      await context.close();
    }
  }
});

test("small phones show the save status and keep the template name in File", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/send?template=studio-black-tie-v1");
  const editor = page.getByRole("region", { name: "Personalize your design" });
  await editor.locator(".editor-stage button.design-text-layer").first().click();
  await editor.locator(".design-inline-input").fill("With love, always. QQ");
  await editor.locator(".design-inline-input").press("Control+Enter");
  const status = editor.locator(".editor-save-status");
  await expect(status).toHaveAttribute("title", /^Saved at /);
  await expect(status).toBeVisible();
  await expect(status.locator(".editor-save-time")).toBeHidden();
  await editor.getByLabel("File", { exact: true }).click();
  const title = editor.locator(".studio-file-list b");
  await expect(title).toBeVisible();
  await expect(title).toHaveText("The Black Tie");
  expect(await title.evaluate(node => node.scrollWidth)).toBeLessThanOrEqual((await title.boundingBox())!.width + 1);
  await page.setViewportSize({ width: 320, height: 568 });
  expect((await title.boundingBox())!.width).toBeGreaterThanOrEqual(96);
  await expect(status.locator("svg")).toBeVisible();
  const menu = editor.locator(".studio-file-list").first();
  expect(await menu.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
  await expect(menu.getByRole("button", { name: "Browse templates" })).toBeInViewport({ ratio: 1 });
  await expect(editor.locator(".editor-save-announcement")).toHaveText(/^Saved at /);
  await editor.getByLabel("File", { exact: true }).click();
  await editor.locator(".editor-stage button.design-text-layer").first().click();
  await editor.locator(".design-inline-input").fill("A second edit");
  await editor.locator(".design-inline-input").press("Control+Enter");
  await editor.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(editor.getByRole("button", { name: "Redo", exact: true })).toBeEnabled();
  for (const width of [320, 351, 360, 390]) {
    await page.setViewportSize({ width, height: 568 });
    await expect(status.locator("svg")).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
});

test("blank cards use plain paper behind the title and illustrated covers retain the glow", async ({ page }) => {
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/cards?template=blank");
    const editor = page.getByRole("region", { name: "Personalize your design" });
    const canvas = editor.locator(".editor-stage .design-canvas");
    await expect(canvas).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await expect(canvas.locator(".design-text-layer").first()).toHaveCSS("background-image", "none");
    await editor.getByRole("button", { name: "Preview as recipient" }).click();
    const preview = page.getByRole("dialog", { name: "Preview as recipient" });
    await preview.getByRole("button", { name: /Tap to open/ }).click();
    await expect(preview.locator('[data-card-face="front"]')).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await page.goto("/cards?template=botanical");
    await expect(canvas.locator(".design-text-layer").first()).toHaveCSS("background-image", /radial-gradient/);
  }
});

test("Viewing keeps the current canvas read-only and Preview opens the sealed card", async ({ page }) => {
  await page.setViewportSize({ width: 1724, height: 965 });
  await page.goto("/send?template=scene-card-canoe-v2");
  const editor = page.locator(".studio-surface");
  const button = (name: string) => editor.getByRole("button", { name, exact: true });
  const mode = editor.locator(".studio-mode summary");
  const sheet = editor.locator(".editor-stage .design-canvas");
  const title = sheet.locator("button.design-text-layer").first();
  const original = await title.innerText();
  await title.click();
  await sheet.locator(".design-inline-input").fill("A weekend together");
  await sheet.locator(".design-inline-input").press("Control+Enter");
  await button("Text").click();
  await mode.click();
  await button("Viewing").click();
  await expect(mode).toHaveText("Viewing");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(editor.getByRole("navigation", { name: "Design tools" })).toHaveCount(0);
  await expect(editor.locator(".editor-inspector")).toBeHidden();
  await expect(editor.locator(".selection-tools, .layer-handles")).toHaveCount(0);
  await expect(button("Undo")).toHaveCount(0);
  await expect(sheet.locator("button, textarea")).toHaveCount(0);
  await sheet.getByText("A weekend together").dblclick();
  await expect(sheet.locator(".design-inline-input")).toHaveCount(0);
  const zoom = editor.getByRole("slider", { name: "Zoom" });
  await zoom.press("ArrowRight");
  await expect(zoom).toHaveValue("101");
  await mode.focus();
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Meta+z");
  await expect(sheet).toContainText("A weekend together");
  await expect(editor.locator(".editor-save-status")).toHaveAttribute("title", /^Saved at /);
  for (const width of [320, 360, 361, 390, 768, 1724]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(mode).toBeInViewport({ ratio: 1 });
    await expect(button("Continue")).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  await editor.getByLabel("File", { exact: true }).click();
  await expect(button("Reset layout")).toHaveCount(0);
  await editor.locator(".studio-file").getByRole("button", { name: "Grid view" }).click();
  await button("Inside left").click();
  await expect(button("Add a note on this page")).toHaveCount(0);
  await button("Envelope").click();
  await expect(editor.getByRole("img", { name: "Envelope and liner preview" })).toBeVisible();
  await button("Preview as recipient").click();
  const dialog = page.getByRole("dialog", { name: "Preview as recipient" });
  await expect(dialog.locator(".card-viewer-layout")).toHaveAttribute("data-phase", "sealed");
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await expect(button("Envelope")).toHaveAttribute("aria-pressed", "true");
  await button("Front").click();
  await mode.click();
  await expect(button("Viewing")).toHaveAttribute("aria-pressed", "true");
  await button("Editing").click();
  await expect(title).toHaveText("A weekend together");
  await button("Undo").click();
  await expect(title).toHaveText(original);
  await button("Redo").click();
  await expect(title).toHaveText("A weekend together");
});

test("Viewing remains reversible in compact menus and after rotation", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/save-the-dates?template=scene-invite-rosewater-v2");
  const editor = page.locator(".studio-surface");
  const mode = editor.locator(".studio-mode summary");
  const file = editor.getByLabel("File", { exact: true });
  for (const width of [390, 768, 320]) {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    await file.click();
    // WebKit moves focus to the enclosing main before dispatching the menu button click.
    await file.focus();
    await page.locator("main").focus();
    const viewing = editor.getByRole("button", { name: "Viewing", exact: true });
    await expect(viewing).toBeVisible();
    await viewing.click();
    await expect(mode).toHaveText("Viewing");
    await expect(mode).toBeInViewport({ ratio: 1 });
    await expect(editor.locator(".editor-stage button.design-text-layer")).toHaveCount(0);
    await expect(editor.locator(".editor-stage")).toContainText("Iris & June");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    if (width === 390) await page.setViewportSize({ width: 844, height: 390 });
    await editor.getByRole("button", { name: "Preview as recipient" }).click();
    await page.getByRole("button", { name: "Close preview" }).click();
    await mode.click();
    await editor.getByRole("button", { name: "Editing", exact: true }).click();
    await expect(editor.locator(".editor-stage button.design-text-layer").first()).toBeVisible();
  }
});

test("personal card custom colors align with presets and still update the envelope", async ({ page }) => {
  for (const width of [1724, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 965 });
    await page.goto("/send?template=scene-card-canoe-v2");
    const editor = page.locator(".studio-surface");
    const button = (name: string) => editor.getByRole("button", { name, exact: true });
    await button("Envelope").click();
    for (const tool of ["Colors", "Seal"]) {
      await button(tool).click();
      for (const name of tool === "Colors" ? ["Envelope color", "Backdrop color"] : ["Seal color"]) {
        const group = editor.getByRole("group", { name, exact: true });
        const custom = group.getByLabel("Custom " + name.toLowerCase());
        await expect(custom).toBeVisible();
        const centers = await group.locator(".envelope-swatches > *").evaluateAll(items => items.map(el => {
          const rect = el.getBoundingClientRect();
          return rect.top + rect.height / 2;
        }));
        expect(centers).toHaveLength(5);
        expect(Math.max(...centers) - Math.min(...centers)).toBeLessThan(1);
        await custom.fill("#347163");
        const target = editor.locator(name === "Backdrop color" ? ".editor-stage" : ".studio-envelope-preview");
        const property = name === "Backdrop color" ? "--viewer-backdrop" : name === "Seal color" ? "--viewer-seal" : "--viewer-envelope";
        await expect(target).toHaveCSS(property, "#347163");
      }
    }
  }
});
