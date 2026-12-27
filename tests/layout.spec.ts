import { test, expect } from "@playwright/test";
import { initialStore, STORAGE_KEY } from "../src/ui/model";
import { fixedBarReport, overlappingCardText, sizeReport, spacingReport, tileCornerReport } from "./helpers/layout-checks";

test("public layout respects card preview and field limits", async ({ page }) => {
  for (const path of [
    "/", "/how-it-works", "/pricing", "/for-guests", "/workspace", "/about", "/contact",
    "/feedback", "/accessibility", "/privacy", "/terms", "/start", "/sample-card-box", "/card-vault", "/card-vault/inbox", "/workspace/vault",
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
      await page.getByRole("button", { name: "Use full-size controls" }).click();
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
  const header = page.locator(".site-header:visible, .studio-start-bar:visible");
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

test("guest actions, sign-in and the table guide keep their spacing", async ({ page }) => {
  const { width } = page.viewportSize()!;
  test.skip(![320, 390, 768, 1440].includes(width));
  const guest = "/g/7a9c0e78-2da1-4dc8-a13e-68c422b479a0";
  await page.clock.setFixedTime(new Date("2026-12-16T16:00:00Z"));
  for (const path of ["/auth/sign-in", "/auth/register", "/table-qr", guest + "/gift", "/how-it-works"]) {
    await page.goto(path);
    await expect(page.locator("main h1").first()).toBeVisible();
    if (path === "/how-it-works") {
      await page.getByRole("button", { name: "Explore card examples" }).click();
    }
    await page.evaluate(() => document.fonts.ready);
    const report = await spacingReport(page, "main");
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

test("event QR keeps the same live two-panel composition in every viewport", async ({ page }) => {
  await page.goto("/table-qr");
  await expect(page.locator(".designed-sign img")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const { width, height } = page.viewportSize()!;
  const scale = Math.min(width / 1280, height / 1024);
  const left = (width - scale * 1280) / 2;
  for (const [selector,x,y,w,h] of [
    [".home-header", 0, 0, 1280, 65],
    [".qr-controls", 32, 245, 592, 614],
    [".qr-preview", 656, 245, 592, 636],
    [".designed-sign", 760, 314, 384, 472],
    [".qr-panel", 851, 456, 202, 202],
    [".qr-actions", 741, 810, 422, 46],
  ] as const) {
    const box = (await page.locator(selector).boundingBox())!;
    expect(Math.abs(box.x - left - x * scale), selector).toBeLessThan(1);
    expect(Math.abs(box.y - y * scale), selector).toBeLessThan(1);
    expect(Math.abs(box.width - w * scale), selector).toBeLessThan(1);
    expect(Math.abs(box.height - h * scale), selector).toBeLessThan(1);
  }
  await expect(page.locator(".home-frame")).toBeInViewport({ ratio: 0.99 });
  const blocked = await page.locator(".home-board :is(a,button,input,summary,select):visible").evaluateAll(items =>
    items.filter(e => {
      const b = e.getBoundingClientRect();
      return !e.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2));
    }).map(e => e.outerHTML.slice(0,80)));
  expect(blocked).toEqual([]);
  await page.getByRole("button", { name: "Birthday", exact: true }).click();
  await page.getByRole("button", { name: "Sky", exact: true }).click();
  const sign = page.locator(".designed-sign");
  await expect(sign).toContainText("Happy 30th, Jordan!");
  await expect(sign).toHaveCSS("background-color", "rgb(230, 241, 252)");
  const footer = page.getByRole("contentinfo");
  await footer.scrollIntoViewIfNeeded();
  await expect(footer).toBeInViewport({ ratio: 0.99 });
  await page.getByRole("button", { name: "Use full-size controls" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Fit to screen" })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await footer.getByRole("link", { name: /Instagram/ }).click({ trial: true });
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".site-footer")).toBeHidden();
  await expect(sign).toBeVisible();
});

test("Card Studio keeps the reference panels and live controls in every viewport", async ({ page }) => {
  await page.goto("/cards");
  await expect(page.locator(".studio-photo-frame img")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const { width, height } = page.viewportSize()!;
  const scale = Math.min(width / 1280, height / 1024);
  const left = (width - scale * 1280) / 2;
  for (const [selector, x, y, w, h] of [
    [".studio-start-bar", 0, 0, 1280, 61],
    [".studio-toolbox", 24, 85, 394.67, 535],
    [".card-example", 442.67, 125, 499.33, 476],
    [".studio-photo-frame", 467.67, 190, 449.33, 226],
    [".audio-row", 467.67, 526, 449.33, 50],
    [".studio-delivery", 966, 85, 290, 417],
    [".sms-example", 991, 376, 240, 101],
  ] as const) {
    const box = (await page.locator(selector).boundingBox())!;
    expect(Math.abs(box.x - left - x * scale), selector).toBeLessThan(1);
    expect(Math.abs(box.y - y * scale), selector).toBeLessThan(1);
    expect(Math.abs(box.width - w * scale), selector).toBeLessThan(1);
    expect(Math.abs(box.height - h * scale), selector).toBeLessThan(1);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(page.locator("#studio-templates")).not.toBeInViewport();
  const blocked = await page.locator(".studio-board :is(a,button,input,textarea):visible").evaluateAll(items =>
    items.filter(e => {
      const b = e.getBoundingClientRect();
      return !e.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2));
    }).map(e => e.outerHTML.slice(0, 80)));
  expect(blocked).toEqual([]);
  await page.getByRole("button", { name: "1996 Birthday" }).click();
  await expect(page.locator(".photo-caption")).toHaveText("1996 Birthday");
  await page.getByRole("button", { name: "Mint paper" }).click();
  await expect(page.locator(".card-example")).toHaveCSS("background-color", "rgb(230, 244, 236)");
});

test("Pricing and How It Works fit the same desktop layout, including expanded content", async ({ page }) => {
  const { width, height } = page.viewportSize()!;
  const scale = Math.min(width / 1280, height / 1024);
  for (const path of ["/pricing", "/how-it-works"]) {
    await page.goto(path);
    const board = page.locator(".info-frame .info-board");
    await expect(board.locator("h1")).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const checkFit = async () => {
      await expect.poll(() => board.evaluate(element => {
        const box = element.getBoundingClientRect();
        const controls = [...element.querySelectorAll("summary,button,a")].filter(item => {
          const r = item.getBoundingClientRect();
          if (!r.width || !r.height || item.closest('[inert], [aria-hidden="true"]')) return false;
          if (item.parentElement?.closest("details:not([open])") && !item.matches("summary")) return false;
          return !item.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        });
        return {
          fits: document.documentElement.scrollWidth <= innerWidth &&
            document.documentElement.scrollHeight <= innerHeight && box.bottom <= innerHeight + 0.5,
          blocked: controls.map(item => item.getAttribute("aria-label") || item.textContent),
        };
      })).toEqual({ fits: true, blocked: [] });
    };
    await checkFit();
    const rows = path === "/pricing" ? ".audit-price-rows" : ".steps-grid";
    for (const [selector, x, y, w, h] of [
      ["header", 0, 0, 1280, 68],
      ["footer", 0, 787, 1280, 237],
      [rows, 40, path === "/pricing" ? 202 : 172, 1200, path === "/pricing" ? 197 : 206],
    ] as const) {
      const box = (await board.locator(selector).boundingBox())!;
      expect(Math.abs(box.x - (width - 1280 * scale) / 2 - x * scale), selector).toBeLessThan(1);
      expect(Math.abs(box.y - y * scale), selector).toBeLessThan(1);
      expect(Math.abs(box.width - w * scale), selector).toBeLessThan(1);
      expect(Math.abs(box.height - h * scale), selector).toBeLessThan(1);
    }
    if (path === "/pricing") {
      await expect(board.locator(".audit-price-rows dd")).toHaveText(["Free to send", "$2.99 each", "Free to open", "$15 / $30 / $79"]);
      const questions = board.locator("main summary:visible");
      await expect(questions).toHaveCount(4);
      for (const summary of await questions.all()) await summary.click();
      await expect(board.locator("main details[open]")).toHaveCount(4);
      await expect(board.locator(".audit-faq:visible").getByText(/never holds gift money/)).toBeInViewport();
    } else {
      const links = board.locator(".steps-grid .panel a");
      await expect(links).toHaveCount(3);
      expect(await links.evaluateAll(items => items.map(item => item.getAttribute("href"))))
        .toEqual(["/start", "/sample-card-box", "/send"]);
      await board.getByRole("button", { name: "Explore card examples" }).click();
      await board.getByRole("button", { name: "Before", exact: true }).click();
      await expect(board.locator(".comparison-feature > img")).toBeInViewport();
      await board.getByRole("button", { name: "After", exact: true }).click();
      await expect(board.locator(".comparison-feature .design-canvas")).toBeInViewport();
    }
    await checkFit();
  }
});
