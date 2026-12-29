import { test, expect, type Locator } from "@playwright/test";
import { initialStore, STORAGE_KEY } from "../src/ui/model";
import { fixedBarReport, overlappingCardText, sizeReport, spacingReport, tileCornerReport } from "./helpers/layout-checks";

test("public layout respects card preview and field limits", async ({ page }) => {
  for (const path of [
    "/", "/how-it-works", "/pricing", "/for-guests", "/workspace", "/about", "/contact",
    "/feedback", "/accessibility", "/privacy", "/terms", "/media-credits", "/start", "/sample-card-box", "/card-boxes", "/card-boxes/inbox", "/workspace/card-boxes",
    "/cards?category=Wedding", "/wedding-card-box", "/birthday-cards", "/send",
    "/send?template=studio-black-tie-v1", "/send?template=card-xm-04-v1",
    "/cards?template=studio-black-tie-v1", "/bridal-shower-card-box", "/baby-shower-cards",
    "/graduation-cards", "/milestone-birthday-cards", "/retirement-cards", "/sympathy-cards",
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
      const filters = await page.getByRole("group", { name: "Sample view" }).boundingBox();
      const intro = await page.getByText(/Leave us a few words/).boundingBox();
      expect(intro!.y - filters!.y - filters!.height).toBeGreaterThanOrEqual(8);
      for (const view of ["Card Box", "Keepsake book"]) {
        await page.getByRole("button", { name: view, exact: true }).click();
        expect(await sizeReport(page), view).toEqual([]);
      }
    }
  }
});

test("Card boxes use the available width and keep the selected card through reflow", async ({ page }) => {
  const { width, height } = page.viewportSize()!;
  await page.goto("/card-vault");
  const cards = page.locator(".organizer-card");
  await expect(cards).toHaveCount(4);
  await page.evaluate(() => document.fonts.ready);
  const content = page.locator(".organizer-content");
  const navigation = page.getByRole("navigation", { name: "Card box navigation" });
  const list = page.getByRole("region", { name: "Saved keepsake cards" });
  const firstRow = await cards.evaluateAll(items => {
    const tops = items.map(item => item.getBoundingClientRect().top);
    return tops.filter(top => top === tops[0]).length;
  });
  expect(firstRow).toBe(width < 640 ? 1 : width < 1024 ? 2 : 4);
  expect((await list.boundingBox())!.width).toBeGreaterThanOrEqual(Math.min(width - 80, 850));
  expect(await content.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
  const search = page.getByRole("searchbox");
  expect(await search.evaluate((input: HTMLInputElement) => {
    const context = document.createElement("canvas").getContext("2d")!;
    context.font = getComputedStyle(input, "::placeholder").font;
    return context.measureText(input.placeholder).width <= input.clientWidth;
  })).toBe(true);
  await expect(navigation).toBeInViewport({ ratio: 1 });
  const nav = (await navigation.boundingBox())!;
  const body = (await content.boundingBox())!;
  if (width < 800) {
    expect(nav.y).toBeGreaterThanOrEqual(body.y + body.height);
    const tab = navigation.getByRole("button", { name: "Card Boxes" });
    expect((await tab.boundingBox())!.height).toBeLessThanOrEqual(48);
  } else {
    expect(nav.y + nav.height).toBeLessThanOrEqual(body.y);
    expect(nav.height).toBe(44);
  }
  if (width >= 1024) {
    const filters = (await page.getByRole("group", { name: "Card box milestones" }).boundingBox())!;
    const input = (await search.boundingBox())!;
    expect(filters.height).toBeLessThanOrEqual(46);
    expect(filters.x).toBeGreaterThan(input.x + input.width);
    expect(Math.abs(filters.y - input.y)).toBeLessThan(2);
  }

  await cards.last().press("Enter");
  const reader = page.getByRole("region", { name: "Selected keepsake card" });
  await expect(reader).toBeFocused();
  await page.setViewportSize(width < 640 ? { width: 1280, height: 800 } : { width: 320, height: 568 });
  await expect(reader).toContainText("Class of 2026 Graduation");
  expect(await content.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
  await reader.getByRole("button", { name: "Open full screen" }).click({ trial: true });
  await page.keyboard.press("Escape");
  await expect(cards.last()).toBeFocused();

  await page.setViewportSize({ width, height });
  await page.goto("/workspace/vault");
  const cover = page.locator(".organizer-card .design-canvas").first();
  await expect(cover).toBeVisible();
  expect(await cover.evaluate(canvas => {
    const frame = canvas.closest(".organizer-art")!.getBoundingClientRect();
    const art = canvas.getBoundingClientRect();
    return art.width <= frame.width && art.height <= frame.height;
  })).toBe(true);
});

test("editor previews stay centered and keep their size across different label lengths", async ({ page }) => {
  await page.goto("/cards?template=press-card-arbour-v1");
  const tools = page.getByRole("navigation", { name: "Design tools" });
  const inspector = page.locator(".editor-inspector");
  const openTool = (name: string) => tools.getByRole("button", { name, exact: true }).click();
  await openTool("Elements");
  await page.evaluate(() => document.fonts.ready);
  for (const scope of [".editor-toolbar-actions", ".studio-footer"]) {
    if (await page.locator(scope).isVisible()) {
      expect((await spacingReport(page, scope)).gaps, scope).toEqual([]);
      expect(await page.locator(scope).evaluate(el => el.scrollWidth <= el.clientWidth + 1), scope).toBe(true);
    }
  }

  async function checkTiles(previews: Locator) {
    await expect(previews.first()).toBeVisible();
    const tiles = await previews.evaluateAll(nodes => nodes.map(node => {
      const button = node.closest("button")!;
      const tile = button.getBoundingClientRect();
      const preview = node.getBoundingClientRect();
      return {
        label: button.innerText,
        offset: preview.x + preview.width / 2 - tile.x - tile.width / 2,
        top: preview.top - tile.top, width: preview.width, height: preview.height,
        overflow: button.scrollWidth - button.clientWidth,
      };
    }));
    for (const tile of tiles) {
      expect(Math.abs(tile.offset), tile.label).toBeLessThan(1);
      expect(Math.abs(tile.top - tiles[0].top), tile.label).toBeLessThan(1);
      expect(Math.abs(tile.height - tiles[0].height), tile.label).toBeLessThan(1);
      expect(tile.width, tile.label).toBeGreaterThanOrEqual(34);
      expect(tile.overflow, tile.label).toBeLessThanOrEqual(1);
    }
    expect(await inspector.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  }

  const shapes = inspector.locator("details[open] .element-thumbnail");
  await expect(shapes).toHaveCount(7);
  await checkTiles(shapes);
  const strip = page.getByRole("navigation", { name: "Card panels" });
  expect(await strip.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);

  await inspector.getByRole("searchbox").fill("a");
  await checkTiles(inspector.locator("details[open] .element-thumbnail"));
  await inspector.getByRole("searchbox").fill("");
  await inspector.getByText("Stock photos", { exact: true }).click();
  await checkTiles(inspector.locator(".studio-image-library img"));
  await openTool("Templates");
  await checkTiles(inspector.locator(".studio-templates .sheet-proof"));
  await openTool("Animate");
  await checkTiles(inspector.locator(".studio-motion-tile"));
});

test("editing controls retain their spacing as tools change", async ({ page }) => {
  test.skip(![390, 1440].includes(page.viewportSize()!.width), "Compare representative phone and desktop layouts");
  await page.goto("/cards");
  await page.getByRole("button", { name: "Create blank", exact: true }).click();
  const editor = page.getByRole("region", { name: "Personalize your design" });
  for (const tool of ["Text", "Styles", "Uploads", "Animate", "Elements", "Layers", "Envelope"]) {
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
    if (path === "/pricing") {
      if (width === 390) await page.getByText("Pricing questions", { exact: true }).click();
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
    for (const area of ["header", "footer"]) {
      const logo = page.locator(area).getByRole("link", { name: "TheDigitalCardBox home" });
      expect((await logo.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    expect((await page.getByText("Looking for an event or a gift?", { exact: true }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.goto("/feedback");
    expect((await page.locator(".feedback-contact summary").boundingBox())!.height).toBeGreaterThanOrEqual(44);
    for (const path of ["/accessibility", "/privacy", "/terms"]) {
      await page.goto(path);
      expect((await page.getByRole("link", { name: /Get in touch/ }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
  }
});

test("gallery facets fit phone, tablet and desktop widths", async ({ page }) => {
  const { width } = page.viewportSize()!;
  test.skip(![320, 390, 768, 1440].includes(width));
  await page.clock.setFixedTime(new Date("2026-12-16T16:00:00Z"));
  await page.goto("/cards");
  await page.evaluate(() => document.fonts.ready);
  const gallery = page.getByRole("region", { name: "Choose a template" });
  const heading = await gallery.getByRole("heading", { name: "Templates", exact: true }).boundingBox();
  const tile = await gallery.locator(".template-gallery").boundingBox();
  expect(tile!.y - heading!.y).toBeLessThanOrEqual(width < 768 ? 200 : 240);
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

test("every gallery heart clears the card lettering and the other tiles", async ({ page }) => {
  test.skip(![320, 390, 430, 768, 1440].includes(page.viewportSize()!.width));
  await page.clock.setFixedTime(new Date("2026-12-16T16:00:00Z"));
  await page.goto("/cards");
  const more = page.getByRole("button", { name: /^Show \d+ more$/ });
  await expect(more).toBeVisible();
  while (await more.count()) await more.click();
  await expect(page.locator(".template-tile")).toHaveCount(213);
  await page.mouse.move(0, 0);
  await expect(page.locator(".template-name-pill:visible")).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  expect(await tileCornerReport(page)).toEqual([]);

  if (page.viewportSize()!.width === 1440) {
    for (const choice of (await page.locator(".template-choice").all()).slice(0, 3)) {
      await choice.hover();
      await expect(page.locator(".template-name-pill:visible")).toHaveCount(1);
      const pill = await choice.locator(".template-name-pill").boundingBox();
      const heart = await choice.locator("..").locator("[data-heart-circle]").boundingBox();
      expect(pill!.x + pill!.width).toBeLessThan(heart!.x);
    }
    await page.mouse.move(0, 0);
    const first = page.locator(".template-choice").first();
    await page.getByRole("button", { name: "Create blank", exact: true }).focus();
    await page.keyboard.press("Tab");
    await expect(first).toBeFocused();
    await expect(first.locator(".template-name-pill")).toBeVisible();
  }
});

test("each gallery popover fits from the top, middle and bottom of the viewport", async ({ page }) => {
  const { width, height } = page.viewportSize()!;
  test.skip(![768, 1024, 1440].includes(width));
  await page.clock.setFixedTime(new Date("2026-12-16T16:00:00Z"));
  await page.goto("/cards");
  const header = page.locator(".site-header:visible");
  const gallery = page.getByRole("region", { name: "Choose a template" });
  for (const name of ["Occasion", "For", "Tone"]) {
    const trigger = gallery.getByRole("button", { name, exact: true });
    const panel = gallery.getByRole("region", { name: name + " filters" });
    for (const position of [20, Math.round(height / 2), height - 60]) {
      await trigger.evaluate((button, y) => window.scrollBy({
        top: button.getBoundingClientRect().top - y,
        behavior: "instant",
      }), position);
      await trigger.click();
      await expect.poll(async () => {
        const [menu, bar, siteHeader] = await Promise.all([panel.boundingBox(), trigger.boundingBox(), header.boundingBox()]);
        return !!menu && !!bar && !!siteHeader && menu.y + menu.height <= height - 15.5 &&
          bar.y >= Math.max(0, siteHeader.y + siteHeader.height) - 0.5 && menu.y > bar.y + bar.height;
      }, { message: `${name} menu opened from y=${position}` }).toBe(true);
      if (width === 1440 && name === "Occasion") {
        expect(await panel.evaluate(element => element.scrollHeight - element.clientHeight)).toBeLessThanOrEqual(80);
      }
      await page.keyboard.press("Escape");
      await expect(panel).toHaveCount(0);
      await expect(trigger).toBeFocused();
    }
  }
});

test("audited lettering fits in the studio and keeps the Christmas list on one line", async ({ page }) => {
  test.skip(![320, 390, 768, 1440].includes(page.viewportSize()!.width));
  for (const [template, panel, layer] of [
    ["card-xm-04-v1", "Front", "lettering-hook"],
    ["card-bd-08-v1", "Inside right", "punchline"],
    ["card-cg-02-v1", "Front", "lettering-emphasis"],
    ["card-ny-02-v1", "Front", "lettering-hook"],
  ]) {
    await page.goto(`/cards?template=${template}`);
    const editor = page.getByRole("region", { name: "Personalize your design" });
    await editor.getByRole("button", { name: panel, exact: true }).click();
    const canvas = editor.locator(".editor-stage .design-canvas");
    const text = canvas.locator(`[data-layer-id="${layer}"]`);
    await expect(text).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await expect(canvas.locator("[data-overflow]")).toHaveCount(0);
    await expect(editor.getByText("Text doesn’t fit.")).toHaveCount(0);
    if (template === "card-xm-04-v1") {
      const lines = await text.evaluate(element => {
        const range = document.createRange();
        range.selectNodeContents(element);
        return new Set([...range.getClientRects()].filter(rect => rect.width).map(rect => rect.top)).size;
      });
      expect(lines).toBe(1);
    }
  }
});

test("host panels, navigation and disclosures leave space for the last action", async ({ page }) => {
  const { width, height } = page.viewportSize()!;
  test.skip(![320, 390, 594, 768, 1024, 1440].includes(width));
  await page.goto("/workspace/new");
  const occasion = page.locator("#event-type");
  await expect(occasion).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  expect((await spacingReport(page, ".cover-actions")).smallTargets).toEqual([]);
  for (const field of [occasion, page.locator("#event-timezone")]) {
    const box = await field.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width);
  }
  if (width >= 1024) {
    const select = (await occasion.boundingBox())!;
    const input = (await page.locator("#event-title").boundingBox())!;
    expect(Math.abs(select.height - input.height)).toBeLessThanOrEqual(3);
    expect(Math.abs(select.y - input.y)).toBeLessThanOrEqual(3);
  }
  const event = "/workspace/events/alex-maya/";
  await page.goto(event + "overview");
  const panels = page.locator(".overview-panels");
  await expect(panels).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const gap = width < 768 ? "16px" : "24px";
  await expect(panels).toHaveCSS("row-gap", gap);
  await expect(panels).toHaveCSS("column-gap", gap);
  const navigation = page.locator(width < 1024 ? ".audit-workspace-tabs" : ".workspace-sidebar nav");
  await expect(navigation).toBeVisible();
  expect((await spacingReport(page, width < 1024 ? ".audit-workspace-tabs" : ".workspace-sidebar")).gaps).toEqual([]);
  if (width < 1024) {
    await expect(page.locator(".audit-host-tools summary")).toBeVisible();
    await expect(navigation).toHaveCSS("position", height > 500 ? "fixed" : "static");
  }
  await page.goto(event + "settings");
  await page.locator(".audit-destination > summary").last().click();
  const save = page.locator(".audit-destination[open]").getByRole("button", { name: /Save.*confirm service/i });
  await expect(save).toBeVisible();
  await save.scrollIntoViewIfNeeded();
  await expect(save).toBeInViewport({ ratio: 1 });
  expect(await fixedBarReport(page)).toEqual([]);
  await page.goto("/workspace/account?section=help");
  await expect(page.getByRole("link", { name: "Contact support" })).toBeVisible();
  expect((await spacingReport(page, ".account-card")).smallTargets).toEqual([]);
  expect(await sizeReport(page)).toEqual([]);
});

test("verification and password recovery keep both actions aligned and separated", async ({ page }) => {
  for (const path of ["/auth/verify", "/auth/recover"]) {
    await page.goto(path);
    const submit = page.getByRole("button", { name: /Confirm my email|Save new password/ });
    const back = page.getByRole("link", { name: "Back to sign in" });
    await expect(submit).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const primary = (await submit.boundingBox())!;
    const secondary = (await back.boundingBox())!;
    expect(secondary.x, path).toBeCloseTo(primary.x, 0);
    expect(secondary.width, path).toBeCloseTo(primary.width, 0);
    expect(secondary.y - primary.y - primary.height, path).toBeGreaterThanOrEqual(12);
    expect(Math.min(primary.height, secondary.height), path).toBeGreaterThanOrEqual(44);
    await submit.focus();
    await page.keyboard.press("Tab");
    await expect(back).toBeFocused();
  }
});

test("guest actions, sign-in and the table guide keep their spacing", async ({ page }) => {
  const { width } = page.viewportSize()!;
  test.skip(![320, 390, 768, 1440].includes(width));
  const guest = "/g/7a9c0e78-2da1-4dc8-a13e-68c422b479a0";
  await page.clock.setFixedTime(new Date("2026-12-16T16:00:00Z"));
  for (const path of ["/auth/sign-in", "/auth/register", "/auth/confirmed", "/auth/callback", "/table-qr", guest + "/gift", "/how-it-works"]) {
    await page.goto(path);
    await expect(page.locator("main h1").first()).toBeVisible();
    if (path === "/how-it-works") {
      await page.getByRole("button", { name: "Explore card examples" }).click();
    }
    await page.evaluate(() => document.fonts.ready);
    const report = await spacingReport(page, "main");
    expect(report.gaps, path).toEqual([]);
    expect(report.clipped, path).toEqual([]);
    expect(report.smallTargets, path).toEqual([]);
    expect(report.sidewaysScroll, path).toBe(false);
    expect(await fixedBarReport(page), path).toEqual([]);
  }
});

test("wide event names wrap in headings and fit the stationery thumbnails", async ({ page }) => {
  test.skip(![320, 390, 768, 1024, 1440].includes(page.viewportSize()!.width));
  await page.clock.setFixedTime(new Date("2026-12-16T16:00:00Z"));
  const store = initialStore();
  const event = store.events[0]!;
  event.title = event.hosts = "W".repeat(100);
  event.location = "W".repeat(160);
  await page.addInitScript(({ key, data }) => localStorage.setItem(key, data),
    { key: STORAGE_KEY, data: JSON.stringify(store) });
  for (const path of ["/admin", `/g/${event.token}/gift`]) {
    await page.goto(path);
    await expect(page.locator("main").getByText(event.hosts).first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    expect(await sizeReport(page), path).toEqual([]);
  }
  for (const kind of ["invitation", "save-the-date"]) {
    await page.goto(`/workspace/events/${event.id}/${kind}`);
    const tiles = page.locator(".template-gallery");
    await expect(tiles.locator('[data-layer-id="title"]').first()).toHaveText(event.hosts);
    await expect(tiles.locator('[data-layer-id="details"]').first()).toContainText(event.location);
    await page.evaluate(() => document.fonts.ready);
    await expect.poll(() => overlappingCardText(page, ".template-gallery")).toEqual([]);
  }
});

// Check the actual on-screen pixels. A transform can leave computed font
// sizes unchanged while shrinking both the labels and their tap areas.
async function checkControls(board: Locator) {
  await expect(board).toHaveCSS("transform", "none");
  const issues = await board.locator("a:visible, button:visible, input:visible, textarea:visible, select:visible, summary:visible")
    .evaluateAll(items => items.flatMap(item => {
      item.scrollIntoView({ block: "center", behavior: "instant" });
      const rect = item.getBoundingClientRect();
      const size = parseFloat(getComputedStyle(item).fontSize);
      const field = item.matches("input:not([type=file]),textarea,select");
      const minimum = item.matches(".color-options button") ? 40 : 44;
      const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
      return rect.left < -1 || rect.right > innerWidth + 1 || rect.height < minimum - .25 ||
        rect.width < minimum - .25 || size < (field ? 16 : 12) || !item.contains(hit)
        ? [item.outerHTML.slice(0, 90) + " " + [rect.width, rect.height, size, hit?.className].join("/")] : [];
    }));
  expect(issues).toEqual([]);
}

test("event QR editing reflows beside or above the live sign and prints the sign alone", async ({ page }) => {
  await page.goto("/table-qr");
  await expect(page.locator(".designed-sign img")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const { width } = page.viewportSize()!;
  const controls = (await page.locator(".qr-controls").boundingBox())!;
  const preview = (await page.locator(".qr-preview").boundingBox())!;
  if (width < 768) {
    expect(preview.y).toBeGreaterThan(controls.y + controls.height);
    await page.getByRole("link", { name: "View live sign", exact: false }).click();
    await expect(page.locator(".qr-preview")).toBeFocused();
    await page.getByRole("link", { name: /Edit sign/ }).click();
    await expect(page.locator(".qr-controls")).toBeFocused();
  } else expect(preview.x).toBeGreaterThan(controls.x + controls.width);
  expect((await page.locator(".qr-panel img").boundingBox())!.width).toBeGreaterThanOrEqual(190);
  await checkControls(page.locator(".qr-design"));
  await page.getByRole("button", { name: "Birthday", exact: true }).click();
  await page.getByRole("button", { name: "Sky", exact: true }).click();
  const sign = page.locator(".designed-sign");
  await expect(sign).toContainText("Happy 30th, Jordan!");
  const message = page.getByLabel("Guest Sign Message");
  expect(await message.evaluate(el => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
  await message.fill("Scan to leave a card for Jordan");
  await expect(sign).toContainText("Scan to leave a card for Jordan");
  await expect(sign).toHaveCSS("background-color", "rgb(230, 241, 252)");
  await page.getByLabel("Event Title").fill("W".repeat(100));
  await page.getByLabel("Date & Venue").fill("W".repeat(190));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("contentinfo").getByRole("link", { name: /Instagram/ }).click({ trial: true });
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".site-footer")).toBeHidden();
  await expect(page.locator(".site-header")).toBeHidden();
  await expect(page.locator(".qr-controls")).toBeHidden();
  await expect(sign).toBeVisible();
});

test("Card Studio offers readable live controls and preserves changes on resize", async ({ page }) => {
  await page.goto("/cards");
  await expect(page.locator(".studio-photo-frame img")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const { width } = page.viewportSize()!;
  const toolbox = (await page.locator(".studio-toolbox").boundingBox())!;
  const live = (await page.locator(".studio-live").boundingBox())!;
  const delivery = (await page.locator(".studio-delivery").boundingBox())!;
  expect(live.width).toBeGreaterThanOrEqual(280);
  if (width < 720) expect(toolbox.y).toBeGreaterThan(live.y + live.height);
  else expect(live.x).toBeGreaterThan(toolbox.x + toolbox.width);
  if (width < 1200) expect(delivery.y).toBeGreaterThan(toolbox.y + toolbox.height);
  else expect(delivery.x).toBeGreaterThan(live.x + live.width);
  await checkControls(page.locator(".studio-board"));
  expect((await spacingReport(page, ".studio-live")).gaps).toEqual([]);
  await page.getByRole("button", { name: "1996 Birthday" }).click();
  await expect(page.locator(".photo-caption")).toHaveText("1996 Birthday");
  await page.getByRole("button", { name: "Mint paper" }).click();
  await page.getByLabel("Personal Note").fill("Happy birthday!");
  await page.getByRole("button", { name: "Inside Note" }).click();
  await page.setViewportSize(width < 720 ? {width: 1024, height: 768} : {width: 320, height: 568});
  await expect(page.locator(".studio-note")).toHaveText("Happy birthday!");
  await expect(page.locator(".card-example")).toHaveCSS("background-color", "rgb(230, 244, 236)");
  await page.getByRole("main").getByRole("link", {name: "Templates", exact: true}).click();
  await expect(page.locator("#studio-templates")).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("Pricing and How It Works reflow at native size, including expanded content", async ({ page }) => {
  const { width } = page.viewportSize()!;
  for (const path of ["/pricing", "/how-it-works"]) {
    await page.goto(path);
    const board = page.locator(".shell.info-page");
    await expect(board.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(board.getByRole("main")).toHaveCSS("transform", "none");
    await expect(board.getByRole("contentinfo")).toHaveCount(1);
    await expect(board.getByRole("button", { name: /^(Fit to screen|Use full-size controls)$/, includeHidden: true })).toHaveCount(0);
    await page.evaluate(() => document.fonts.ready);
    if (path === "/pricing") {
      await expect(board.locator(".audit-price-rows dd")).toHaveText(["Free to send", "$2.99 each", "Free to open", "$14.99"]);
      await expect(board.getByText("Private card box", { exact: true })).toBeVisible();
      await expect(board.locator(".audit-price-rows dt span:visible"))
        .toHaveText(/^(Downloads and keepsake|Download cards and keepsake book)$/);
      if (width < 768) await board.getByText("Pricing questions", { exact: true }).click();
      const questions = board.locator("main .audit-faq:visible summary");
      await expect(questions).toHaveCount(3);
      await board.getByText("What’s included in downloads?", {exact:true}).click();
      for (const summary of await questions.all()) await summary.click();
      await expect(board.locator("main .audit-faq:visible details[open]")).toHaveCount(3);
      await expect(board.locator(".audit-faq:visible").getByText(/never holds gift money/)).toBeVisible();
    } else {
      for (const [name,href] of [["Host","/start"],["Guest","/sample-card-box"],["Send a Digital Card","/send"]]) {
        if (width < 768) await board.getByRole("button", {name, exact:true}).click();
        await expect(board.locator('main a[href="' + href + '"]:visible')).toBeVisible();
      }
      await board.getByRole("button", { name: "Explore card examples" }).click();
      await board.getByRole("button", { name: "Before", exact: true }).click();
      await expect(board.locator(".comparison-feature > img")).toBeVisible();
      await board.getByRole("button", { name: "After", exact: true }).click();
      await expect(board.locator(".comparison-feature .design-canvas")).toBeVisible();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});
