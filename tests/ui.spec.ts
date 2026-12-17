import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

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

test("phone home and pricing introduce the offer within 50 visible words", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
  const page = await context.newPage();
  for (const route of ["/", "/pricing"]) {
    await page.goto(route);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const words = await page.locator("main").evaluate(main => {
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

test("the signed-out phone header and sample book fit on one screen width", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/sample-card-box");
  expect((await page.locator("header.site-header").boundingBox())?.height).toBeLessThanOrEqual(64);
  await page.getByRole("button", { name: "Card Vault", exact: true }).click();
  await expect(page.locator(".audit-sample-grid article")).toHaveCount(12);
  await page.getByRole("button", { name: "Keepsake book", exact: true }).click();
  await expect(page.locator(".audit-book-editorial")).toBeVisible();
  await page.getByRole("button", { name: "Collage", exact: true }).click();
  await expect(page.locator(".audit-book-collage article")).toHaveCount(4);
  await expect(page.getByText("$79", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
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

test("gallery has no quick chips and favorites appear after a save", async ({ page, browser, baseURL }) => {
  await page.clock.setFixedTime(new Date("2026-12-16T16:00:00Z"));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/cards");
  const favorites = page.getByRole("button", { name: /^Favorites \d+$/ });
  await expect(favorites).toHaveCount(0);
  for (const [width, height] of [[1440, 900], [768, 1024]]) {
    await page.setViewportSize({ width, height });
    await expect(page.getByRole("group", { name: "Quick occasions" })).toHaveCount(0);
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
  await expect(gallery.getByText("71 designs", { exact: true })).toBeVisible();
  const occasion = gallery.getByRole("button", { name: "Occasion", exact: true });
  await occasion.click();
  const occasions = gallery.getByRole("region", { name: "Occasion filters" });
  await occasions.getByRole("checkbox", { name: "Birthday", exact: true }).check();
  await expect(gallery.getByText("12 Birthday designs", { exact: true })).toBeVisible();
  await occasions.getByRole("checkbox", { name: "Christmas", exact: true }).check();
  await page.keyboard.press("Escape");
  await expect(gallery.getByText("14 designs · Birthday, Christmas", { exact: true })).toBeVisible();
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
  await expect(gallery.getByText(/designs · Christmas · Funny/)).toBeVisible();
  await page.goto("/cards?occasion=Christmas&for=Mom");
  await expect(gallery.getByText("No designs match Christmas for Mom.", { exact: true })).toBeVisible();
  await gallery.getByRole("button", { name: "Remove Mom (2 designs)" }).click();
  await expect(gallery.getByText("2 Christmas designs", { exact: true })).toBeVisible();
});

test("an oversized finished edit warns only after shrinking to the fallback size", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/cards?template=card-bd-08-v1");
  await page.getByRole("navigation", { name: "Card panels" }).getByRole("button", { name: "Inside right", exact: true }).click();
  const layer = page.locator(".editor-stage button[data-layer-id=message]");
  await layer.click();
  const message = page.getByRole("textbox", { name: "Your message", exact: true });
  await message.fill("Too much writing for one card. ".repeat(165));
  await message.press("Control+Enter");
  await expect(page.getByText("Text doesn’t fit.")).toBeVisible();
  await expect(layer).toHaveAttribute("data-overflow", "");
  const fit = await layer.evaluate(element => {
    const defaultSize = Number((element as HTMLElement).style.fontSize.match(/([\d.]+)cqw/)![1]);
    const coverWidth = element.closest(".design-canvas")!.getBoundingClientRect().width;
    return { actual: parseFloat(getComputedStyle(element).fontSize), floor: .52 * defaultSize * coverWidth / 100 };
  });
  expect(fit.actual).toBeCloseTo(fit.floor, 1);
});
