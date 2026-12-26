import jsQR from "jsqr";
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { cardTemplates } from "../src/modules/media/catalog";
import { cardCategory } from "../src/modules/media/card-occasions";

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-10-13T16:00:00Z"));
});

test("public pages show the current wordmark and private event navigation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const route of [
    "/",
    "/how-it-works",
    "/table-qr",
    "/pricing",
    "/about",
    "/contact",
    "/privacy",
    "/terms",
    "/accessibility",
  ]) {
    await page.goto(route);
    await expect(page.locator("h1")).toBeVisible();
    const logo = page.locator("header").getByRole("link", {
      name: "TheDigitalCardBox home",
      exact: true,
    });
    await expect(logo.locator("img")).toHaveAttribute(
      "src",
      /^\/images\/wordmark\.svg/,
    );
    await expect(page.locator('a[href^="/g/"]')).toHaveCount(0);
    if (route === "/") {
      const footer = page.locator(".site-footer.footer-redesign");
      await expect(footer.locator(".footer-wordmark")).toBeVisible();
      const horizontalPadding = (element: Element) => getComputedStyle(element).paddingInline;
      expect(await footer.evaluate(horizontalPadding)).toBe(
        await page.locator(".site-header .navigation-bar").evaluate(horizontalPadding),
      );
    }
  }
});

test("mobile galleries and editing tools remain reachable with keyboard and reduced motion", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const route of ["/cards", "/invitations", "/save-the-dates"]) {
    await page.goto(route);
    await page
      .getByRole("button", { name: "Create blank", exact: true })
      .click();
    if (route === "/cards") await page.getByRole("button", { name: "Inside right", exact: true }).click();
    await page.locator('[data-layer-id="message"]').click();
    await page.locator(".design-inline-input").fill("A memory worth keeping.");
    await page.locator(".design-inline-input").press("Control+Enter");
    if (
      await page.getByRole("button", { name: "Done", exact: true }).isVisible()
    )
      await page.getByRole("button", { name: "Done", exact: true }).click();
    await expect(page.locator(".design-canvas")).toContainText(
      "A memory worth keeping.",
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
  }
});

test("a guest template opens on the front and the guest can write and send", async ({
  page,
}) => {
  await page.goto("/g/7a9c0e78-2da1-4dc8-a13e-68c422b479a0/card");
  await page.getByRole("button", { name: "Rosewater Peony", exact: true }).click();
  await expect(page.getByRole("button", { name: "Front", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Inside right", exact: true }).click();
  await page.locator('.editor-stage button[data-layer-id="message"]').click();
  await page.getByLabel("Your message", { exact: true }).fill("For every wonderful tomorrow.");
  await page.getByLabel("Your name", { exact: true }).fill("Riley");
  await page.getByText("Card options", { exact: true }).click();
  await page.getByRole("checkbox", { name: /keepsake book/ }).check();
  await page
    .getByRole("button", { name: "Review my card", exact: true })
    .click();
  await expect(page.locator("main")).toContainText(
    "For every wonderful tomorrow.",
  );
  await page.getByRole("link", { name: "Keep editing", exact: true }).click();
  await expect(page.getByRole("region", { name: "Personalize your design" })).toBeVisible();
  await page.getByRole("button", { name: "Inside right", exact: true }).click();
  await expect(page.locator('.editor-stage [data-layer-id="message"]')).toContainText("For every wonderful tomorrow.");
  await page.getByRole("button", { name: "Review my card", exact: true }).click();
  await page.getByRole("button", { name: /^Send my card/ }).click();
  await expect(page.locator("main")).toContainText(/gift|words have a home/i);
});

test("invalid invitation links do not disclose a host workspace", async ({
  page,
}) => {
  await page.goto("/g/not-a-real-invitation");
  await expect(
    page.getByRole("heading", { name: "Your invitation is not available." }),
  ).toBeVisible();
  await expect(page.locator(".workspace-reviewbar")).toHaveCount(0);
});

test("phone homepage introduction and pricing explain the offer within 50 words", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
  const page = await context.newPage();
  for (const route of ["/", "/pricing"]) {
    await page.goto(route);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const words = await page.locator(route === "/" ? ".celebration-hero" : "main").evaluate(main => {
      const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      let count = 0;
      while (walker.nextNode()) {
        const node = walker.currentNode;
        const parent = node.parentElement;
        if (!parent || parent.closest('[aria-hidden="true"], [inert], .sr-only, script, style')) continue;
        let hiddenByDetails = false;
        for (let closed = parent.closest("details:not([open])"); closed; closed = closed.parentElement?.closest("details:not([open])") ?? null) {
          if (!closed.querySelector(":scope > summary")?.contains(parent)) hiddenByDetails = true;
        }
        if (hiddenByDetails) continue;
        for (const match of (node.textContent || "").matchAll(/\S+/g)) {
          range.setStart(node, match.index);
          range.setEnd(node, match.index + match[0].length);
          if ([...range.getClientRects()].some(rect =>
            rect.width > 0 && rect.height > 0 && rect.top < innerHeight && rect.bottom > 0 &&
            rect.left < innerWidth && rect.right > 0
          )) count++;
        }
      }
      return count;
    });
    expect(words, route).toBeLessThanOrEqual(50);
  }
  await context.close();
});

test("Personal Cards shows its name and price before editing on phones", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/send");
  await expect(page.getByRole("heading", { level: 1, name: "Send a personal card." })).toBeVisible();
  await expect(page.locator(".direct-intro")).toBeVisible();
  await expect(page.locator(".direct-intro")).toContainText("$2.99");
});

test("300- and 600-character guest messages stay readable and reopen in a new tab", async ({ page, context }) => {
  const route = "/g/7a9c0e78-2da1-4dc8-a13e-68c422b479a0/card";
  const repeated = "We loved being there with you and celebrating this beautiful day. ";
  for (const [width, height] of [[360, 800], [390, 844], [430, 932], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    await page.goto(route);
    const blank = page.getByRole("button", { name: "Create blank", exact: true });
    if (await blank.isVisible()) await blank.click();
    for (const length of [300, 600]) {
      await page.getByRole("button", { name: "Inside right", exact: true }).click();
      await page.locator('.editor-stage button[data-layer-id="message"]').click();
      const message = page.getByLabel("Your message", { exact: true });
      const note = repeated.repeat(12).slice(0, length);
      await message.fill(note);
      await message.press("Control+Enter");
      await page.getByRole("button", { name: "Preview as recipient" }).click();
      const preview = page.getByRole("dialog", { name: "Preview as recipient" });
      await expect(preview).toBeVisible();
      await preview.getByRole("button", { name: /Tap to open/ }).click();
      const scrollport = preview.locator(".card-viewer-scroll");
      await expect.poll(() => scrollport.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
      const received = [];
      for (const panel of length === 300 ? ["Inside right"] : ["Inside right", "Message continued"]) {
        await preview.getByRole("button", { name: new RegExp("^" + panel + ", page") }).click();
        const art = preview.getByRole("article", { name: panel, exact: true });
        const notePage = art.locator('[data-layer-id="message"]');
        await expect(notePage).toBeVisible();
        await expect.poll(() => scrollport.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
        received.push(await notePage.textContent());
        expect(await notePage.evaluate(element =>
          element.scrollHeight <= element.clientHeight && element.scrollWidth <= element.clientWidth)).toBe(true);
        expect(await art.evaluate(element => element.scrollHeight <= element.clientHeight)).toBe(true);
      }
      expect(received.join("")).toBe(note);
      await preview.getByRole("button", { name: /^Back, page/ }).click();
      await expect(preview.getByRole("article", { name: "Back", exact: true })).toContainText("TheDigitalCardBox");
      await expect.poll(() => scrollport.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
      await preview.getByRole("button", { name: "Close", exact: true }).click();
      const secondTab = await context.newPage();
      await secondTab.goto(route);
      await secondTab.getByRole("button", { name: "Inside right", exact: true }).click();
      await expect(secondTab.locator('[data-layer-id="message"]')).toContainText(note);
      await secondTab.close();
    }
  }
});

test("home and pricing show the same one-time price at any card count", async ({ page }) => {
  for (const path of ["/", "/pricing"]) {
    await page.goto(path);
    await expect(page.locator(path === "/" ? ".trust-row" : ".audit-price-rows").first()).toContainText("$14.99");
    await expect(page.locator("main")).not.toContainText(/\$(15|30|79)\b|100–299/);
  }
});

test("the signed-out phone header and sample book fit on one screen width", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/sample-card-box");
  expect((await page.locator("header.site-header").boundingBox())?.height).toBeLessThanOrEqual(64);
  await page.getByRole("button", { name: "Card Vault", exact: true }).click();
  await expect(page.locator(".audit-sample-grid article")).toHaveCount(12);
  await page.getByRole("button", { name: "Keepsake", exact: true }).click();
  await expect(page.locator(".audit-book-editorial")).toBeVisible();
  await expect(page.getByRole("group", { name: "Book layout" })).toHaveCount(0);
  await expect(page.getByText("$14.99", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("the home envelope opens the shared viewer and focus returns to the sealed tile", async ({ page }) => {
  await page.goto("/");
  const envelope = page.getByRole("button", { name: "Open sample envelope for Maya & Alex" });
  await expect(envelope).toContainText("For Maya & Alex");
  await envelope.click();
  const viewer = page.getByRole("dialog", { name: "Sample card" });
  await expect(viewer.locator("[data-phase=opening]").first()).toBeVisible();
  await expect(viewer.locator(".card-viewer-layout")).toHaveAttribute("data-phase", "pages");
  await viewer.getByRole("button", { name: /Back, page/ }).click();
  await expect(viewer.getByRole("link", { name: "TheDigitalCardBox home" })).toHaveAttribute("href", "/");
  await page.keyboard.press("Escape");
  await expect(envelope).toBeFocused();
  await expect(envelope).toContainText("Tap to open");
});

test("all six paper finishes use the same shared textures in the editor and preview", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/cards?template=studio-black-tie-v1");
  const editor = page.getByRole("region", { name: "Personalize your design" });
  await editor.getByRole("button", { name: "Styles", exact: true }).click();
  const paper = editor.getByRole("group", { name: "Paper", exact: true });
  const canvas = editor.locator(".design-canvas[data-card-face=front]");
  for (const [label, value] of [
    ["Aged", "aged"], ["Burnt edge", "burnt-edge"], ["Notebook", "notebook"], ["Kraft", "kraft"],
    ["Watercolor", "watercolor"], ["Vellum", "vellum"],
  ]) {
    await paper.getByRole("button", { name: label, exact: true }).click();
    await expect(canvas).toHaveAttribute("data-finish", value);
    await editor.getByRole("button", { name: "Preview as recipient" }).click();
    const viewer = page.getByRole("dialog", { name: "Preview as recipient" });
    await viewer.getByRole("button", { name: /Tap to open/ }).click();
    const face = viewer.locator(".design-canvas[data-card-face=front]");
    await expect(face).toHaveAttribute("data-finish", value);
    const background = await canvas.locator(".panel-decor").evaluate(node => getComputedStyle(node).backgroundImage);
    expect(background).not.toBe("none");
    await expect(face.locator(".panel-decor")).toHaveCSS("background-image", background);
    await viewer.getByRole("button", { name: "Close" }).click();
  }
  await page.reload();
  await expect(editor.locator(".design-canvas[data-card-face=front]")).toHaveAttribute("data-finish", "vellum");
});

test("the sample pop-up has two layers and respects reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/sample-card-box");
  await page.getByRole("button", { name: "Card Vault", exact: true }).click();
  await page.getByRole("button", { name: "Open card from Jordan", exact: true }).click();
  const viewer = page.getByRole("dialog", { name: "From Jordan" });
  await viewer.getByRole("button", { name: /Tap to open/ }).click();
  await viewer.getByRole("button", { name: /^Inside right, page/ }).click();
  const layers = viewer.locator(".card-popup");
  await expect(layers).toHaveAttribute("data-open", "true");
  await expect(layers.locator("img")).toHaveCount(2);
  for (const layer of await layers.locator("img").all()) {
    await expect(layer).toHaveCSS("transition-duration", "0s");
    await expect(layer).toHaveCSS("opacity", "1");
  }
  await viewer.getByRole("button", { name: /^Back, page/ }).click();
  await expect(layers).toHaveAttribute("data-open", "false");
});

test("occasion galleries use relevant templates and keep their editor links", async ({ page }) => {
  const occasions = [
    ["/wedding-card-box", ["Wedding"]], ["/bridal-shower-card-box", ["Bridal shower"]],
    ["/baby-shower-cards", ["Baby shower"]], ["/graduation-cards", ["Graduation"]],
    ["/birthday-cards", ["Birthday"]], ["/milestone-birthday-cards", ["Sweet 16", "Quinceañera"]],
    ["/sympathy-cards", ["Remembrance"]], ["/retirement-cards", ["Retirement"]],
  ] as const;
  for (const [path, expected] of occasions) {
    await page.goto(path);
    const ids = cardTemplates.filter(template => expected.some(category => cardCategory(template.category) === cardCategory(category)))
      .map(template => template.id);
    const tiles = page.locator(".audit-sample-grid article a");
    expect(ids.length, path).toBeGreaterThanOrEqual(6);
    await expect(tiles, path).toHaveCount(6);
    await expect(page.getByText("More designs are on the way.")).toHaveCount(0);
    for (const tile of await tiles.all()) {
      const href = await tile.getAttribute("href");
      const id = new URL(href!, page.url()).searchParams.get("template");
      expect(ids, path).toContain(id);
    }
  }
  await page.locator(".audit-sample-grid article a").first().click();
  await expect(page.getByRole("region", { name: "Personalize your design" })).toBeVisible();
});

for (const width of [390, 1440]) {
  test(`guest review card fills its column at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/g/7a9c0e78-2da1-4dc8-a13e-68c422b479a0/card");
    await page.getByRole("button", { name: "Create blank", exact: true }).click();
    await page.getByRole("button", { name: "Inside right", exact: true }).click();
    await page.locator('.editor-stage button[data-layer-id="message"]').click();
    await page.getByLabel("Your message", { exact: true }).fill("Wishing you every happiness.");
    await page.getByLabel("Your name", { exact: true }).fill("Jordan");
    await page.getByRole("button", { name: "Review my card", exact: true }).click();
    const preview = page.locator(".guest-layout .live-card .design-canvas");
    await expect(preview).toBeVisible();
    expect((await preview.boundingBox())?.width).toBeGreaterThanOrEqual(280);
  });
}

test("a guest card opened directly from a template link restores edits without adding more drafts", async ({ page }) => {
  const token = "7a9c0e78-2da1-4dc8-a13e-68c422b479a0";
  await page.goto(`/g/${token}/card?template=studio-black-tie-v1`);
  const editor = page.getByRole("region", { name: "Personalize your design" });
  const canvas = editor.locator(".editor-stage .design-canvas");
  const count = () => page.evaluate(scope =>
    JSON.parse(localStorage.getItem("dcb-composition-drafts:guest-" + scope) ?? "[]").length, token);
  await expect(canvas).toContainText("With love, always.");
  await page.reload();
  await expect(canvas).toContainText("With love, always.");
  expect(await count()).toBe(0);
  for (const note of ["For every happy morning.", "For every quiet evening."]) {
    await editor.getByRole("button", { name: "Inside right", exact: true }).click();
    await canvas.locator('button[data-layer-id="message"]').click();
    await canvas.locator(".design-inline-input").fill(note);
    await canvas.locator(".design-inline-input").press("Control+Enter");
    await expect(editor.getByText(/^Saved at /)).toBeVisible();
    await page.reload();
    await editor.getByRole("button", { name: "Inside right", exact: true }).click();
    await expect(canvas.locator('[data-layer-id="message"]')).toContainText(note);
    expect(await count()).toBe(1);
  }
});

test("the card gallery restores filters and the selected tile and shares local favorites", async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/cards?occasion=Birthday&tone=Funny&q=fire");
  const applied = page.getByRole("group", { name: "Applied filters" });
  const tone = applied.getByRole("button", { name: "Funny", exact: true });
  const occasion = applied.getByRole("button", { name: "Birthday", exact: true });
  const search = page.getByLabel("Search templates", { exact: true });
  await expect(occasion).toBeVisible();
  await expect(tone).toBeVisible();
  await expect(search).toHaveValue("fire");
  const tile = page.getByRole("button", { name: "Fire Department on Standby", exact: true });
  const save = page.getByRole("button", { name: "Save Fire Department on Standby to favorites", exact: true });
  await tile.focus();
  await page.keyboard.press("Tab");
  await expect(save).toBeFocused();
  await page.keyboard.press("Space");
  await expect(page.getByRole("button", { name: "Remove Fire Department on Standby from favorites", exact: true })).toBeFocused();
  const second = await context.newPage();
  await second.goto("/cards?occasion=Favorites");
  await expect(second.getByRole("button", { name: "Fire Department on Standby", exact: true })).toBeVisible();
  await tile.click();
  const editor = page.getByRole("region", { name: "Personalize your design" });
  await expect(editor.getByRole("button", { name: "Remove Fire Department on Standby from favorites" })).toHaveAttribute("aria-pressed", "true");
  await editor.getByRole("button", { name: "All templates", exact: true }).click();
  await expect(tile).toBeFocused();
  await expect(occasion).toBeVisible();
  await expect(tone).toBeVisible();
  await expect(search).toHaveValue("fire");
  await tile.click();
  await page.goBack();
  await expect(tile).toBeFocused();
  await page.reload();
  await expect(search).toHaveValue("fire");
  await expect(tone).toBeVisible();
  await page.getByRole("button", { name: "Remove Fire Department on Standby from favorites", exact: true }).click();
  await expect(second.getByRole("button", { name: "Fire Department on Standby", exact: true })).toHaveCount(0);
  await second.close();
});

test("a gallery return restores expanded results and focuses the opened card", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/cards");
  const more = page.getByRole("button", { name: /^Show \d+ more$/ });
  await more.first().click();
  await more.first().click();
  const tiles = page.locator(".template-choice");
  const number = await tiles.count();
  const tile = tiles.nth(44);
  const label = await tile.getAttribute("aria-label");
  await tile.click();
  await page.getByRole("button", { name: "All templates", exact: true }).click();
  await expect(tiles).toHaveCount(number);
  await expect(page.getByRole("button", { name: label!, exact: true })).toBeFocused();
  await expect(page.getByRole("button", { name: label!, exact: true })).toBeInViewport();
});

test("milestones filter the live catalog and favorites appear after a save", async ({ page, browser, baseURL }) => {
  await page.clock.setFixedTime(new Date("2026-12-16T16:00:00Z"));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/cards");
  const favorites = page.getByRole("button", { name: /^Favorites \d+$/ });
  await expect(favorites).toHaveCount(0);
  for (const [width, height] of [[1440, 900], [768, 1024]]) {
    await page.setViewportSize({ width, height });
    const picker = page.locator(".milestone-picker");
    const birthday = picker.getByRole("button", { name: "Birthday (26)", exact: true });
    await birthday.click();
    await expect(birthday).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".gallery-results")).toContainText("26 Birthday designs");
    await picker.getByRole("button", { name: "All Milestones" }).click();
    await expect(birthday).toHaveAttribute("aria-pressed", "false");
  }
  await page.locator(".template-favorite").first().click();
  await expect(favorites).toHaveText("♥Favorites 1");
  await favorites.click();
  await page.locator(".template-favorite").first().click();
  await expect(favorites).toHaveText("♥Favorites 0");
  await expect(favorites).toHaveAttribute("aria-pressed", "true");
  await favorites.click();
  await expect(favorites).toHaveCount(0);

  const phone = await browser.newContext({ baseURL, hasTouch: true, viewport: { width: 390, height: 844 } });
  try {
    const mobile = await phone.newPage();
    await mobile.clock.setFixedTime(new Date("2026-12-16T16:00:00Z"));
    await mobile.goto("/cards");
    await expect(mobile.getByRole("group", { name: "Quick occasions" })).toHaveCount(0);
    const filterButton = mobile.getByRole("button", { name: /^Filters/ });
    const sheet = mobile.getByRole("dialog", { name: "Filter templates" });
    const mobileFavorites = sheet.getByRole("button", { name: /^Favorites \d+$/ });
    await filterButton.click();
    await expect(mobileFavorites).toHaveCount(0);
    await mobile.keyboard.press("Escape");
    await mobile.locator(".template-favorite").first().tap();
    await expect(mobile.locator(".template-name-pill:visible")).toHaveCount(0);
    await filterButton.click();
    await expect(mobileFavorites).toHaveText("♥Favorites 1");
    await mobileFavorites.click();
    await mobile.keyboard.press("Escape");
    await mobile.locator(".template-favorite").first().tap();
    await filterButton.click();
    await expect(mobileFavorites).toHaveAttribute("aria-pressed", "true");
    await expect(mobileFavorites).toHaveText("♥Favorites 0");
  } finally {
    await phone.close();
  }
});

test("card facets combine in the URL and recover from an empty result", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.clock.setFixedTime(new Date("2026-12-16T16:00:00Z"));
  await page.goto("/cards");
  const gallery = page.getByRole("region", { name: "Choose a template" });
  await expect(gallery.getByText("213 designs", { exact: true })).toBeVisible();
  const occasion = gallery.getByRole("button", { name: "Occasion", exact: true });
  await occasion.click();
  const occasions = gallery.getByRole("region", { name: "Occasion filters" });
  await occasions.getByRole("checkbox", { name: "Birthday", exact: true }).check();
  await expect(gallery.getByText("26 Birthday designs", { exact: true })).toBeVisible();
  await occasions.getByRole("checkbox", { name: "Christmas", exact: true }).check();
  await page.keyboard.press("Escape");
  await expect(gallery.getByText("31 designs · Birthday, Christmas", { exact: true })).toBeVisible();
  const tone = gallery.getByRole("button", { name: "Tone", exact: true });
  await tone.click();
  const panel = gallery.getByRole("region", { name: "Tone filters" });
  const rows = await panel.locator("label.gallery-check span").allTextContents();
  expect(rows.every(text => !/\d/.test(text))).toBe(true);
  await panel.getByRole("checkbox", { name: /^Funny/ }).check();
  await page.keyboard.press("Escape");
  await expect(gallery.getByRole("button", { name: "Tone (1)" })).toBeFocused();
  await expect(page).toHaveURL(url => url.searchParams.get("occasion") === "Birthday,Christmas" && url.searchParams.get("tone") === "Funny");
  await gallery.getByRole("group", { name: "Applied filters" }).getByRole("button", { name: "Birthday", exact: true }).click();
  await expect(gallery.getByText(/1 design · Christmas · Funny/)).toBeVisible();
  await page.goto("/cards?occasion=Christmas&for=Mom");
  await expect(gallery.getByText("No designs match Christmas for Mom.", { exact: true })).toBeVisible();
  await gallery.getByRole("button", { name: "Remove Mom (5 designs)" }).click();
  await expect(gallery.getByText("5 Christmas designs", { exact: true })).toBeVisible();
});

test("an oversized message stays editable without rendering past its page", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/cards?template=card-bd-08-v1");
  await page.getByRole("navigation", { name: "Card panels" }).getByRole("button", { name: "Inside right", exact: true }).click();
  const layer = page.locator(".editor-stage button[data-layer-id=message]");
  await layer.click();
  const message = page.getByRole("textbox", { name: "Your message", exact: true });
  await message.fill("Happy birthday!");
  await message.fill("W\n".repeat(300));
  await expect(page.getByText("This page is full", { exact: true })).toBeVisible();
  await expect(message).toHaveValue("Happy birthday!");
  await message.press("Control+Enter");
  await expect(layer).toHaveText("Happy birthday!");
});


test("modified arrow keys remain available to Safari history navigation", async ({ page }) => {
  await page.goto("/cards");
  await page.getByRole("button", { name: "Create blank", exact: true }).click();
  const editor = page.getByRole("region", { name: "Personalize your design" });
  const layer = editor.getByRole("button", { name: "Edit Title", exact: true });
  const handled = await layer.evaluate(el => el.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", metaKey: true, bubbles: true, cancelable: true })));
  expect(handled).toBe(true);
  await page.goBack();
  await expect(page.getByRole("button", { name: "Create blank", exact: true })).toBeVisible();
  await page.goForward();
  await expect(editor).toBeVisible();
  await editor.getByRole("button", { name: "Preview as recipient" }).click();
  const dialog = page.getByRole("dialog", { name: "Preview" });
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate(el => el.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", metaKey: true, bubbles: true, cancelable: true })))).toBe(true);
});

test("new scenes open once, retain editable words and respect reduced motion", async ({ page }) => {
  await page.goto("/cards?q=new%20collection");
  await expect(page.locator(".gallery-results")).toContainText("106 designs");
  await page.getByRole("button", { name: "Curtain Call", exact: true }).click();
  const editor = page.locator(".design-editor");
  const art = editor.locator(".editor-stage .scene-mount");
  await expect(art.locator("img")).toHaveAttribute("src", "/templates/studio/scene-cake-v2.svg");
  await expect(editor.locator('button[data-layer-id="heading"]')).toHaveText("Make a scene.");
  await editor.getByRole("button", { name: "Animate", exact: true }).click();
  const play = editor.getByRole("button", { name: "Play page animation" });
  await play.click();
  const panels = art.locator(".scene-wing");
  await expect(panels.first()).toHaveCSS("animation-name", "scene-open");
  await expect(panels.last()).toHaveCSS("animation-name", "scene-open-right");
  await expect(panels.first()).toHaveCSS("animation-iteration-count", "1");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await play.click();
  await expect(panels.first()).toBeHidden();
  await expect(art.locator("img")).toBeVisible();
});

test("detail choices mix the first row, combine with occasions and survive Back", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/cards?occasion=Retirement");
  const tiles = page.locator(".template-tile");
  await expect(tiles.first()).toBeVisible();
  expect(await tiles.evaluateAll(list => list.slice(0, 3).map(tile => tile.getAttribute("data-detail"))))
    .toEqual(["Balanced", "Intricate", "Simple"]);
  await page.getByRole("button", { name: "Detail", exact: true }).click();
  const panel = page.getByRole("region", { name: "Detail filters" });
  await panel.getByRole("checkbox", { name: "Intricate" }).check();
  await page.keyboard.press("Escape");
  await expect(tiles).toHaveCount(1);
  const atlas = page.getByRole("button", { name: "The Open Atlas", exact: true });
  await atlas.click();
  await expect(page.locator(".editor-stage .scene-print img")).toHaveAttribute("src", "/templates/studio/press-atlas-v1.svg");
  await page.goBack();
  await expect(atlas).toBeFocused();
  await expect(page).toHaveURL(url => url.searchParams.get("detail") === "Intricate");
  await page.getByRole("button", { name: "Clear all" }).click();
  await expect(tiles).toHaveCount(24);
});

test("detail filters work in the phone sheet, invitation gallery and save-the-date gallery", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/cards?q=press%20collection");
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Filter templates" });
  await sheet.getByRole("checkbox", { name: "Simple", exact: true }).check();
  await sheet.getByRole("checkbox", { name: "Balanced", exact: true }).check();
  await sheet.getByRole("button", { name: "Show 9 designs" }).click();
  await expect(page.locator(".template-tile")).toHaveCount(9);
  await expect(page.locator('.template-tile[data-detail="Intricate"]')).toHaveCount(0);
  for (const route of ["invitations", "save-the-dates"]) {
    await page.goto("/" + route + "?detail=intricate");
    const detail = page.getByRole("combobox", { name: "Detail" });
    await expect(detail).toHaveValue("Intricate");
    await expect(page.locator(".gallery-results")).toContainText("95 designs");
    await detail.selectOption("Simple");
    await expect(page.locator(".gallery-results")).toContainText("67 designs");
    await expect(page.locator('.template-tile[data-detail="Simple"]')).toHaveCount(24);
    await page.getByRole("button", { name: "Clear filters", exact: true }).click();
    await expect(detail).toHaveValue("");
    await expect(page.locator(".gallery-results")).toContainText("320 designs");
  }
});

test("home artwork keeps the invitation form, sample and walkthrough usable", async ({ page }) => {
  for (const width of [320, 390, 444, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    const home = page.locator(".audit-home");
    const media = home.locator(".celebration-art");
    const walkthrough = media.getByRole("button", { name: "Play walkthrough" });
    await expect(walkthrough).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const qrSign = await media.locator(".home-sign").boundingBox();
    const phone = await media.locator(".home-phone").boundingBox();
    expect(phone!.x).toBeGreaterThan(qrSign!.x + qrSign!.width);
    // The framed layout puts the heading between the two illustrations.
    // Compare visible content, including both links, instead of wrapper boxes.
    const parts = await home.locator(".hero-copy > :is(h1,p), .hero-copy .celebration-actions a, .home-vault, .phone-wrap, .home-sign")
      .evaluateAll(nodes => nodes.map(node => {
        const { left, top, right, bottom } = node.getBoundingClientRect();
        return { left, top, right, bottom };
      }));
    expect(parts).toHaveLength(7);
    for (const [i, a] of parts.entries()) {
      for (const b of parts.slice(i + 1)) {
        expect(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top).toBe(true);
      }
    }
    await expect(home.locator(".hero-copy h1")).toHaveCSS("font-family", /Fraunces Display/);
    await expect(home.locator(".hero-copy p")).toHaveCSS("font-family", /Plus Jakarta Sans/);
    await expect(home.locator(".celebration-actions .primary")).toHaveCSS("background-color", "rgb(200, 40, 72)");
    await expect(home.locator(".phone-wrap .home-phone")).toHaveCSS("background-color", "rgb(250, 241, 200)");
    await expect(home.locator(".home-sign")).toHaveCSS("background-color", "rgb(252, 233, 238)");
    for (const [selector, count] of [[".step-panels article", 3], [".comparison-pair article", 2], [".trust-row article", 3]] as const) {
      const tops = await home.locator(selector).evaluateAll(items => items.map(item => Math.round(item.getBoundingClientRect().top)));
      expect(tops).toHaveLength(count);
      expect(new Set(tops).size).toBe(1);
    }
    if (width <= 444) {
      const intro = await home.locator("#two-ways").boundingBox();
      expect(intro!.y + intro!.height).toBeLessThan(585);
      expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThan(1750);
    }
    await home.getByText("Open a card box with a link or code").click();
    await home.getByLabel("Have a card box link or code?").fill("https://example.org/g/abcdef");
    await home.getByRole("button", { name: "Open", exact: true }).click();
    await expect(home.getByRole("alert")).toBeVisible();
    await expect(media.locator("video")).toHaveCount(0);
    await walkthrough.click();
    await expect(media.locator("video")).toBeVisible();
    await expect(media.getByRole("button")).toBeInViewport();
    await home.getByRole("link", { name: "See a sample card box" }).click();
    await expect(page).toHaveURL(/\/sample-card-box$/);
  }
});

test("active editors use the production layout and exit back to the site theme", async ({ page }) => {
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/cards?template=studio-black-tie-v1");
    const editor = page.getByRole("region", { name: "Personalize your design" });
    const next = editor.getByRole("link", { name: "Continue", exact: true });
    await expect(next).toHaveAttribute("href", "/send?from=studio");
    await expect(next).toHaveCSS("background-color", "rgb(52, 71, 56)");
    await expect(next).toBeInViewport({ ratio: 1 });
    const tools = editor.getByRole("navigation", { name: "Design tools" });
    const stage = editor.locator(".editor-stage");
    await page.evaluate(() => document.fonts.ready);
    const dock = (await tools.boundingBox())!;
    const art = (await stage.boundingBox())!;
    const advance = (await next.boundingBox())!;
    if (width === 390) {
      expect(advance.width).toBeGreaterThan(340);
      expect(advance.y).toBeGreaterThanOrEqual(dock.y + dock.height);
      expect(dock.y).toBeGreaterThanOrEqual(art.y + art.height - 1);
    } else {
      expect(dock.x + dock.width).toBeLessThanOrEqual(art.x);
      expect(advance.y + advance.height).toBeLessThanOrEqual(art.y);
    }
    await editor.getByRole("button", { name: "All templates", exact: true }).click();
    await expect(page.getByRole("region", { name: "Choose a template" })).toBeVisible();
    await expect(page.locator(".audit-header-actions .primary")).toHaveCSS("background-color", "rgb(200, 40, 72)");
  }
});

test("reduced motion waits for a deliberate walkthrough play and responds to the first press", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const media = page.locator(".celebration-art");
  await expect(media.locator("video")).toHaveCount(0);
  await media.getByRole("button", { name: "Play walkthrough" }).click();
  await media.getByRole("button", { name: "Pause walkthrough" }).click();
  await expect(media.locator("video")).toHaveJSProperty("paused", true);
});

test("home tabs support keyboard navigation and Card Templates jumps to the catalog", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByRole("tab", { name: "Hosting an Event" }).press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Sending a One-Off Gift" })).toBeFocused();
  await expect(page.getByRole("tabpanel")).toContainText("Individual SMS Ecards");
  await page.keyboard.press("Home");
  await expect(page.getByRole("tabpanel")).toContainText("Digital Card Box & QR Code");
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Card Templates" }).click();
  await expect(page.getByRole("heading", { name: "Milestone Card & Invite Templates" })).toBeInViewport();
});

test("the QR sign designer updates the preview and keeps the destination scannable", async ({ page }) => {
  await page.goto("/table-qr");
  await page.getByRole("button", { name: "Graduation", exact: true }).click();
  await page.getByLabel("Event Title").fill("Class of 2027");
  await page.getByRole("button", { name: "Welcome Easel" }).click();
  await page.getByRole("button", { name: "Mint", exact: true }).click();
  await page.getByRole("button", { name: /^Venmo/ }).click();
  const preview = page.getByRole("region", { name: "Live QR Sign Preview" });
  await expect(preview).toContainText("Class of 2027");
  await expect(preview).toContainText("8 × 10");
  await expect(preview).not.toContainText("Venmo");
  await expect(preview.locator("article")).toHaveCSS("background-color", "rgb(230, 244, 236)");
  const url = new URL("/sample-card-box", page.url()).href;
  await expect(page.getByLabel("QR destination")).toHaveValue(url);
  const pixels = await preview.getByRole("img").evaluate(async el => {
    const img = el as HTMLImageElement;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 400;
    const context = canvas.getContext("2d")!;
    context.drawImage(img, 0, 0, 400, 400);
    return Array.from(context.getImageData(0, 0, 400, 400).data);
  });
  expect(jsQR(new Uint8ClampedArray(pixels), 400, 400)?.data).toBe(url);
});

test("homepage routes start event boxes in the QR designer and one-off cards in Card Studio", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const create = page.getByRole("link", { name: "Create Free Card Box", exact: true });
  await expect(create).toHaveCount(2);
  for (const link of [create.first(), create.last(), page.getByRole("link", { name: "Start an Event Card Box" })]) {
    await link.click();
    await expect(page).toHaveURL(/\/table-qr$/);
    await expect(page.getByLabel("Event Title")).toBeVisible();
    await page.goBack();
  }
  await page.getByRole("link", { name: "Send a One-Off Card" }).click();
  await expect(page).toHaveURL(/\/cards$/);
  await expect(page.getByLabel("Card Headline")).toBeVisible();
});

test("the sample organizer combines search and milestones, opens the reader and returns to the selected card", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("link", { name: "Explore the sample Card Vault" }).click();
  const list = page.getByRole("region", { name: "Saved keepsake cards" });
  const rows = list.getByRole("button");
  await expect(rows).toHaveCount(4);
  const search = page.getByRole("searchbox");
  await search.fill("2027");
  await expect(rows).toHaveCount(1);
  await page.getByRole("button", { name: "Weddings (1)" }).click();
  await expect(rows).toHaveCount(0);
  await expect(list.getByRole("status")).toHaveText("0 cards shown");
  await search.fill("uncle");
  await expect(rows).toHaveCount(1);
  await rows.first().press("Enter");
  const reader = page.getByRole("region", { name: "Selected keepsake card" });
  await expect(reader).toBeFocused();
  await expect(reader).toContainText("Wishing you a lifetime of joy!");
  await expect(reader.getByRole("heading")).toHaveText("Botanical Wedding Wishes");
  await expect(reader.locator("img")).toHaveJSProperty("complete", true);
  await reader.getByRole("button", { name: "Open full screen" }).click();
  const viewer = page.getByRole("dialog", { name: "From Uncle Marcus & Aunt Bea" });
  await expect(viewer).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(viewer).not.toBeVisible();
  await expect(reader).toBeVisible();
  await reader.getByRole("button", { name: "Close card preview" }).click();
  await expect(rows.first()).toBeFocused();
  await page.getByRole("button", { name: "All (4)" }).click();
  await search.clear();
  await expect(rows).toHaveCount(4);
  const audit = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(audit.violations).toEqual([]);
  await page.getByRole("link", { name: "Inbox", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Jennifer Carlson");
  await expect(page.getByText("Text-message preferences")).toHaveCount(0);
  await page.getByRole("link", { name: "Open Vault" }).click();
  await page.getByRole("link", { name: "QR Sign" }).click();
  await expect(page.getByLabel("QR destination")).toHaveValue(/\/sample-card-box$/);
});
