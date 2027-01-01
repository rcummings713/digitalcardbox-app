import { initialStore, STORAGE_KEY } from "../src/ui/model";
import { decodeSign } from "./helpers/sign";
import { readFile } from "node:fs/promises";
import { test, expect } from "@playwright/test";
import jsQR from "jsqr";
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
    "/cards",
    "/invitations",
    "/save-the-dates",
    "/media-credits.html",
    "/pricing",
    "/about",
    "/contact",
    "/privacy",
    "/terms",
    "/accessibility",
  ]) {
    await page.goto(route);
    await expect(page.locator("main h1").first()).toBeVisible();
    const header = page.getByRole("banner");
    await expect(header).toBeVisible();
    await expect(header.getByRole("navigation", { name: "Main navigation" }).getByRole("link"))
      .toHaveText(["How It Works", "Event QR Boxes", "Send a Digital Card", "Pricing"]);
    await expect(header.getByRole("link", { name: "Log In" })).toHaveAttribute("href", "/auth/sign-in");
    await expect(header.getByRole("link", { name: "Create Free Card Box" })).toBeVisible();
    const logo = page.locator("header").getByRole("link", {
      name: "TheDigitalCardBox home",
      exact: true,
    });
    await expect(logo).toHaveAttribute("href", "/");
    await expect(logo.locator(".site-brand")).toHaveText("TheDigitalCardBox");
    await expect(logo.locator('[data-symbol="mail"]')).toBeVisible();
    await expect(page.locator('a[href^="/g/"]')).toHaveCount(0);
    const footer = page.locator(".site-footer.footer-redesign");
    const footerLogo = footer.getByRole("link", { name: "TheDigitalCardBox home", exact: true });
    await expect(footerLogo).toBeVisible();
    await expect(footerLogo).toHaveAttribute("href", "/");
    expect(await footerLogo.innerHTML()).toBe(await logo.innerHTML());
    await expect(footer.locator(".copyright")).toHaveText("© 2026 TheDigitalCardBox");
    const links = footer.getByRole("navigation", { name: "Footer navigation" });
    expect(await links.locator("a").evaluateAll(items => items.map(a => a.getAttribute("href"))))
      .toEqual(["/about", "/how-it-works", "/pricing", "/cards#studio-templates", "/contact", "/feedback",
        "/accessibility", "/privacy", "/terms", "https://www.instagram.com/thedigitalcardbox/", "/pricing"]);
    await expect(links.getByRole("button", { name: "Share TheDigitalCardBox" })).toBeVisible();
    const horizontalPadding = (element: Element) => getComputedStyle(element).paddingInline;
    expect(await footer.evaluate(horizontalPadding)).toBe(
      await header.locator(".navigation-bar").evaluate(horizontalPadding),
    );
  }
});

test("Card Studio keeps the site navigation separate from card controls", async ({ page }) => {
  for (const width of [320, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 850 });
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    const header = page.getByRole("banner");
    const footer = page.getByRole("contentinfo");
    const measurements = async () => {
      const mark = header.locator(".site-brand");
      return [await header.boundingBox(), await mark.boundingBox(), (await footer.boundingBox())!.height];
    };
    const home = await measurements();
    await page.goto("/cards");
    await expect(page.locator(".studio-title")).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    expect(await measurements(), String(width)).toEqual(home);
    await expect(page.locator(".studio-start-bar .site-brand, .studio-start-bar .audit-design-nav")).toHaveCount(0);
    expect((await page.locator(".studio-start-bar").boundingBox())!.y).toBeGreaterThanOrEqual((await header.boundingBox())!.height);
    if (width >= 768) {
      await expect(header.getByRole("link", { name: "Send a Digital Card" })).toHaveAttribute("aria-current", "page");
      const more = header.getByText("More", { exact: true });
      await more.click();
      await expect(header.getByRole("link", { name: "Invitations" })).toBeInViewport();
      await page.keyboard.press("Escape");
      await expect(more).toBeFocused();
    }
    await footer.getByRole("link", { name: "Templates" }).click();
    await expect(page.locator("#studio-templates")).toBeInViewport();
  }
});

test("the footer jumps to a filtered gallery without losing the search or card", async ({ page }) => {
  await page.goto("/cards");
  await page.getByLabel("Personal Note").fill("Congratulations!");
  const search = page.getByLabel("Search templates", { exact: true });
  await search.fill("wedding");
  await expect(page).toHaveURL(/q=wedding/);
  for (let i = 0; i < 2; i++) {
    await page.getByRole("contentinfo").getByRole("link", { name: "Templates" }).click();
    await expect(page.getByRole("heading", { name: "Milestone Card & Invite Templates" })).toBeInViewport();
    await expect(page).toHaveURL(/q=wedding.*#studio-templates$/);
    await expect(search).toHaveValue("wedding");
    await expect(page.getByLabel("Personal Note")).toHaveValue("Congratulations!");
  }
});

test("footer sharing never includes the current invitation address", async ({ page }) => {
  await page.goto("/g/private-invitation?example=1");
  await page.evaluate(() => Object.defineProperty(navigator, "share", {
    value: ({ url }: ShareData) => document.body.dataset.shared = url,
  }));
  await page.getByRole("contentinfo").getByRole("button", { name: "Share TheDigitalCardBox" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-shared", new URL("/", page.url()).href);
});

test("an unavailable template keeps site navigation and the gallery recovery link", async ({ page }) => {
  await page.route("**/api/templates/edition/*", route => route.fulfill({ status: 404, json: {} }));
  await page.goto("/cards?template=99999999-9999-9999-9999-999999999999");
  await expect(page.getByRole("heading", { name: "We couldn’t open this template" })).toBeVisible();
  await expect(page.getByRole("banner").locator(".site-brand")).toBeVisible();
  await expect(page.getByRole("contentinfo").locator(".site-brand")).toBeVisible();
  await page.getByRole("link", { name: "Browse templates" }).click();
  await expect(page.locator(".studio-title")).toBeVisible();
});

test("contact drafts use the shared inbox and keep the selected topic", async ({ page }) => {
  const address = "info@digitalcardbox.com";
  await page.goto("/contact");
  const details = page.getByRole("complementary", { name: "Contact details" });
  const emailLink = details.locator('a[href^="mailto:"]');
  await expect(emailLink).toHaveAttribute("href", `mailto:${address}`);
  await expect(details).toContainText("General information and support");

  const form = page.getByRole("form", { name: "Contact form" });
  await form.getByLabel("Your name").fill("Jordan Review");
  await form.getByLabel("Email address").fill("jordan@example.com");
  await form.getByLabel("Your message").fill("Can you help with a card?");
  const openDraft = page.getByRole("link", { name: "Open email app" });
  for (const topic of ["General question", "Support", "Hosting", "Feedback"]) {
    await form.getByLabel("What’s on your mind?").selectOption(topic);
    await form.getByRole("button", { name: "Review email draft" }).click();
    const draft = new URL((await openDraft.getAttribute("href"))!);
    expect(draft.pathname).toBe(address);
    expect(draft.searchParams.get("subject")).toBe(`TheDigitalCardBox · ${topic}`);
    await expect(page.getByText(`To: ${address}`, { exact: false })).toBeVisible();
  }

  await page.goto("/accessibility");
  const accessibilityEmail = page.getByRole("link", { name: address, exact: true });
  await expect(accessibilityEmail).toBeVisible();
  await expect(accessibilityEmail).toHaveAttribute("href", `mailto:${address}`);
});

test("site headers and footers match Home and keep the wordmark visible on phones", async ({ page }) => {
  const brand = page.locator(":is(header, .editor-brand, .received-heading) .site-brand:visible");
  const footer = page.locator(".site-footer .site-brand");
  const appearance = (logo = brand) => logo.evaluate(mark => {
    const text = getComputedStyle(mark);
    const symbol = getComputedStyle(mark.querySelector('[data-symbol="mail"]')!);
    return [text.fontFamily, text.fontWeight, text.color, text.letterSpacing,
      symbol.fontFamily, symbol.fontVariationSettings, symbol.color, symbol.backgroundColor];
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const home = await appearance();
  for (const route of ["/", "/table-qr", "/pricing", "/how-it-works", "/cards", "/cards?template=studio-black-tie-v1",
    "/card-boxes", "/card-boxes/inbox", "/workspace", "/g/7a9c0e78-2da1-4dc8-a13e-68c422b479a0", "/about"]) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(route);
    if (route.startsWith("/cards")) await expect(page.locator(route === "/cards" ? ".studio-title" : ".editor-brand")).toBeVisible();
    await expect(brand).toHaveText("TheDigitalCardBox");
    expect(await appearance(), route).toEqual(home);
    await expect(brand).toHaveCSS("font-size", "19px");
    await expect(brand.locator(".dcb-symbol")).toHaveCSS("width", "36px");
    if (await page.locator(".site-footer:visible").count()) {
      await expect(footer).toBeVisible();
      expect(await appearance(footer), route).toEqual(home);
    }
    await page.setViewportSize({ width: 320, height: 568 });
    await page.evaluate(() => document.fonts.ready);
    await expect(brand.getByText("TheDigitalCardBox", { exact: true })).toBeInViewport({ ratio: 0.99 });
    expect(await brand.evaluate(mark => mark.scrollWidth <= mark.parentElement!.clientWidth + 1), route).toBe(true);
    if (await page.locator(".site-footer:visible").count()) {
      await expect(footer).toBeVisible();
      expect(await appearance(footer), route).toEqual(await appearance());
      expect(await footer.evaluate(mark => mark.scrollWidth <= mark.parentElement!.clientWidth + 1), route).toBe(true);
    }
  }
});

test("shared typography follows the role of each heading, row and control", async ({ page }) => {
  const styles = (selector: string) => page.locator(selector).evaluateAll(nodes => nodes.map(node => {
    const style = getComputedStyle(node);
    return [style.fontFamily.split(",")[0].replaceAll('"', ""), style.fontSize, style.fontWeight,
      style.lineHeight, style.letterSpacing];
  }));
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/pricing");
    if (width === 390) await page.getByText("Pricing questions", { exact: true }).click();
    await expect(page.locator(".audit-faq:visible h2")).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const sans = width === 390 ? "Poppins" : "Plus Jakarta Sans";
    const serif = width === 390 ? "Playfair Display UI" : "Fraunces Display";
    const loaded = await page.evaluate(() => [...document.fonts].filter(font => font.status === "loaded").map(font => font.family));
    expect(loaded).toEqual(expect.arrayContaining([sans, serif]));
    expect((await styles("main h1"))[0][0]).toBe(serif);
    const [section] = await styles(".audit-faq:visible h2");
    expect(section.slice(0, 3)).toEqual(width === 390 ? [serif,"20px","600"] : [sans, "24px", "700"]);
    const rows = await styles(".audit-price-rows dt:not(:has(span)), .audit-price-rows dt span:visible, .audit-pricing summary:visible");
    expect(rows).toHaveLength(width === 390 ? 9 : 8);
    for (const row of rows) expect(row).toEqual([sans, "15px", "600", "22px", "normal"]);
    await page.goto("/birthday-cards");
    expect(await styles(".audit-faq h2")).toEqual([section]);
    await page.goto("/how-it-works");
    expect(await styles(".steps-grid h2")).toEqual([section, section, section]);
    await page.goto("/table-qr");
    const steps = await styles(".qr-controls :is(h2, h3)");
    expect(steps).toHaveLength(4);
    for (const step of steps) expect(step).toEqual(width === 390
      ? [sans, "16px", "600", "22px", "normal"] : [sans, "18px", "700", "24px", "normal"]);
    await page.goto("/card-vault");
    await expect(page.getByRole("heading", { name: "Sample Card Boxes" })).toBeVisible();
    await expect(page.locator(".organizer h1")).toHaveCSS("font-family", new RegExp(serif));
    await expect(page.locator(".organizer-list h2")).toHaveCSS("font-family", new RegExp(sans));
  }
});

test("site typography leaves the keepsake cover lettering intact", async ({ page }) => {
  await page.goto("/workspace/events/alex-maya/book");
  await expect(page.locator(".book-cover h2")).toHaveCSS("font-family", /Fraunces Display/);
  await expect(page.locator(".book-cover .script-accent")).toHaveCSS("font-family", /La Belle Aurore/);
});

test("Invite & share and the generator print and download identical event artwork", async ({ page }) => {
  await page.goto("/workspace/events/alex-maya/share");
  const url = await page.getByLabel("Guest invitation link").inputValue();
  const preview = page.locator(".designed-sign img");
  const customize = page.getByRole("link", { name: "Customize QR sign" });
  const back = page.locator(".qr-preview").getByRole("link", { name: "Back to Invite & share" });
  async function checkOutput(plain = false) {
    const action = plain ? "QR code" : "sign";
    const link = page.locator(".sign-actions").getByRole("link", { name: "Download " + action, exact: true });
    await expect(link).toBeVisible();
    const src = await preview.getAttribute("src");
    await expect(link).toHaveAttribute("href", src!);
    const download = page.waitForEvent("download");
    await link.click();
    const png = await readFile(await (await download).path());
    await page.evaluate(() => { window.print = () => document.body.dataset.printed = "yes"; });
    await page.getByRole("button", { name: "Print " + action, exact: true }).click();
    await expect(page.locator("body")).toHaveAttribute("data-printed", "yes");
    await page.evaluate(() => delete document.body.dataset.printed);
    await page.emulateMedia({ media: "print" });
    await expect(page.locator("#root")).toBeHidden();
    await expect(page.locator(".qr-print-sheet img")).toBeVisible();
    await expect(page.locator(".qr-print-sheet img")).toHaveAttribute("src", src!);
    await page.emulateMedia({ media: "screen" });
    return png;
  }
  const original = await checkOutput();
  await customize.click();
  expect((await checkOutput()).equals(original)).toBe(true);
  await page.getByLabel("Event Title").fill("Our reception");
  await page.getByRole("button", { name: "Mint", exact: true }).click();
  await page.getByRole("button", { name: "Welcome Easel" }).click();
  await page.getByLabel("Include the $2.99 card price").uncheck();
  const custom = await checkOutput();
  expect(custom.equals(original)).toBe(false);
  await back.click();
  await expect(page.locator(".share-sign")).toContainText("Our reception");
  await expect(page.locator(".share-sign")).not.toContainText("$2.99");
  expect((await checkOutput()).equals(custom)).toBe(true);
  expect(await decodeSign(preview, 2400, 3000)).toBe(url);
  await customize.click();
  await page.getByRole("button", { name: "QR code only" }).click();
  const plain = await checkOutput(true);
  await back.click();
  expect((await checkOutput(true)).equals(plain)).toBe(true);
  expect(await decodeSign(preview, 1280, 1280)).toBe(url);
  await customize.click();
  await page.getByRole("button", { name: "Welcome Easel" }).click();
  expect((await checkOutput()).equals(custom)).toBe(true);
});

test("More opens the same destinations on Home, Event QR and Card Studio", async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 320, height: 568 }, hasTouch: true });
  for (const route of ["/", "/table-qr", "/cards"]) {
    await page.goto(route);
    if (route === "/cards") await expect(page.locator(".studio-title")).toBeVisible();
    const trigger = page.getByRole("button", {name:"More", exact:true});
    const panel = page.getByRole("dialog", {name:"Site navigation"});
    await expect(trigger).toBeInViewport({ratio:.99});
    await trigger.tap();
    await expect(panel).toBeInViewport({ratio:.99});
    for (const item of [trigger, ...await panel.getByRole("link").all()]) {
      await expect(item).toHaveCSS("font-family", /Poppins/);
      expect((await item.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    expect(await panel.locator("a").evaluateAll(links => links.map(link => link.getAttribute("href"))))
      .toEqual(["/how-it-works","/table-qr","/cards","/pricing","/about","/for-guests","/card-boxes","/invitations","/save-the-dates","/auth/sign-in"]);
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await expect(panel).toBeHidden();
    await trigger.press("Enter");
    await page.keyboard.press("Tab");
    await expect(panel.getByRole("link", { name: "How it works" })).toBeFocused();
    await panel.getByRole("link", {name: "Invitations"}).tap();
    await expect(page).toHaveURL("/invitations");
    await expect(panel).toBeHidden();
  }
  await page.close();
});

test("mobile and desktop navigation offer one card link and separate event stationery", async ({ page }) => {
  for (const width of [390, 844, 1024, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/pricing");
    const mobile = width === 390;
    const menu = mobile
      ? page.getByRole("dialog", { name: "Site navigation" })
      : page.getByRole("navigation", { name: "Main navigation" });
    if (mobile) await page.getByRole("button", { name: "More", exact: true }).click();
    else await menu.getByText("More", { exact: true }).click();
    await expect(menu.getByRole("link", { name: /^(Send a card|Card Templates|Designs|Card designs)$/i })).toHaveCount(0);
    for (const [name, path] of [
      ["About The Digital Card Box", "/about"],
      ["Invitations", "/invitations"],
      ["Save-the-dates", "/save-the-dates"],
      ["Card Boxes", "/card-boxes"],
    ]) {
      await expect(menu.getByRole("link", { name, exact: true })).toHaveAttribute("href", path);
    }
    const send = menu.getByRole("link", { name: "Send a Digital Card", exact: true });
    await expect(send).toHaveAttribute("href", "/cards");
    await page.evaluate(() => document.fonts.ready);
    expect(await send.evaluate(link => {
      const text = document.createRange();
      text.selectNodeContents(link);
      return text.getClientRects().length;
    })).toBe(1);
    await send.click();
    await expect(page).toHaveURL("/cards");
    if (mobile) await expect(menu).toBeHidden();
    await expect(page.getByLabel("Card Headline")).toBeVisible();
    await expect(page.getByRole("main").getByRole("link", { name: "Templates", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Send a Digital Card", exact: true })).toBeVisible();
  }
});

test("old Designs bookmarks open Card Studio", async ({ page }) => {
  await page.goto("/pricing");
  await page.goto("/designs/?template=obsolete");
  await expect(page).toHaveURL("/cards");
  await expect(page.getByRole("button", { name: "Create blank", exact: true })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL("/pricing");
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

test("the phone homepage introduction and pricing explain the offer within 50 words", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
  const page = await context.newPage();
  for (const route of ["/", "/pricing"]) {
    await page.goto(route);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    // Check the regular phone pricing layout, where FAQs are collapsed.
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

test("How It Works and the composer use Send a Digital Card on desktop and phones", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/how-it-works");
  const digitalCard = page.locator(".steps-grid .panel").filter({
    has: page.getByRole("heading", { name: "Send a Digital Card", exact: true }),
  });
  await expect(digitalCard.getByRole("link", { name: "Send a Digital Card" })).toHaveAttribute("href", "/send");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Send a Digital Card", exact: true }).click();
  await page.getByRole("main").getByRole("link", { name: "Send a Digital Card", exact: true }).click();
  await expect(page).toHaveURL("/send");
  await expect(page.getByRole("heading", { level: 1, name: "Send a Digital Card" })).toBeVisible();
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
      await preview.getByRole("button", { name: "Skip opening" }).click();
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

test("pricing shows one keepsake price for any card count", async ({ page }) => {
  await page.goto("/pricing");
  await expect(page.locator(".audit-price-rows").first()).toContainText("$14.99");
  await expect(page.locator("main")).not.toContainText(/\$(15|30|79)\b|100–299/);
});

test("the signed-out phone header and sample book fit on one screen width", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/sample-card-box");
  expect((await page.locator("header.site-header").boundingBox())?.height).toBeLessThanOrEqual(64);
  await page.getByRole("button", { name: "Card Box", exact: true }).click();
  await expect(page.locator(".audit-sample-grid article")).toHaveCount(12);
  await page.getByRole("button", { name: "Keepsake book", exact: true }).click();
  await expect(page.locator(".audit-book-editorial")).toBeVisible();
  await page.getByRole("button", { name: "Collage", exact: true }).click();
  await expect(page.locator(".audit-book-collage article")).toHaveCount(4);
  await expect(page.getByText("$14.99 per card box, regardless of card count.", { exact: true })).toBeVisible();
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
    const signature = page.locator("#guest-name");
    await expect(signature).toHaveAttribute("maxlength", "40");
    await signature.fill("A".repeat(41));
    await expect(signature).toHaveValue("A".repeat(40));
    await expect(signature).toHaveAccessibleDescription("40/40 · Limit reached");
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

test("all six paper finishes use the same shared textures in the editor and preview", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/cards?template=studio-black-tie-v1");
  const editor = page.getByRole("region", { name: "Personalize your design" });
  await editor.getByRole("button", { name: "Styles", exact: true }).click();
  const paper = editor.getByRole("group", { name: "Paper", exact: true });
  const canvas = editor.locator(".editor-stage .design-canvas[data-card-face=front]");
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
  await editor.getByLabel("File", { exact: true }).click();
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

test("milestone filters reflect the live catalog and favorites appear after a save", async ({ page, browser, baseURL }) => {
  await page.clock.setFixedTime(new Date("2026-12-16T16:00:00Z"));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/cards");
  const favorites = page.getByRole("button", { name: /^Favorites \d+$/ });
  await expect(favorites).toHaveCount(0);
  for (const [width, height] of [[1440, 900], [768, 1024]]) {
    await page.setViewportSize({ width, height });
    const milestones = page.locator(".milestone-picker");
    const birthday = milestones.getByRole("button", { name: "Birthday (26)", exact: true });
    await birthday.click();
    await expect(birthday).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".gallery-results")).toContainText("26 Birthday designs");
    await milestones.getByRole("button", { name: "All Milestones" }).click();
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
  const summary = gallery.locator(".gallery-results > p");
  await expect(summary).toHaveText("213 designs");
  const occasion = gallery.getByRole("button", { name: "Occasion", exact: true });
  await occasion.click();
  const occasions = gallery.getByRole("region", { name: "Occasion filters" });
  await occasions.getByRole("checkbox", { name: "Birthday", exact: true }).check();
  await expect(summary).toHaveText("26 Birthday designs");
  await occasions.getByRole("checkbox", { name: "Christmas", exact: true }).check();
  await page.keyboard.press("Escape");
  await expect(summary).toHaveText("31 designs · Birthday, Christmas");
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
  await expect(summary).toHaveText(/1 design · Christmas · Funny/);
  await page.goto("/cards?occasion=Christmas&for=Mom");
  await expect(gallery.getByText("No designs match Christmas for Mom.", { exact: true })).toBeVisible();
  await gallery.getByRole("button", { name: "Remove Mom (5 designs)" }).click();
  await expect(summary).toHaveText("5 Christmas designs");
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

test("Wisteria Walk plays scene and layer effects at the slower animation speeds", async ({ page }) => {
  await page.goto("/cards?template=press-card-arbour-v1");
  const editor = page.locator(".design-editor");
  const artwork = editor.locator(".editor-stage .design-artwork-layer");
  await editor.getByRole("button", { name: "Animate", exact: true }).click();
  const speeds = editor.getByRole("group", { name: "Animation speed" });
  const play = editor.getByRole("button", { name: "Play page animation" });
  const fade = editor.getByRole("button", { name: "Soft fade", exact: true });
  const stagger = editor.getByRole("button", { name: "One after another", exact: true });

  for (const { name, duration, hinge } of [
    { name: "Quick", duration: "1.6s", hinge: "1.088s" },
    { name: "Standard", duration: "2.6s", hinge: "1.768s" },
    { name: "Slow", duration: "4.4s", hinge: "2.992s" },
  ]) {
    await speeds.getByRole("button", { name, exact: true }).click();
    await stagger.click();
    await play.click();
    await expect(artwork.locator(".scene-wing").first()).toHaveCSS("animation-duration", hinge);
    await expect(artwork.locator(".scene-print img")).toHaveCSS("animation-duration", duration);

    await fade.click();
    await expect(artwork).toHaveCSS("animation-name", "dcb-motion-fade");
    await expect(artwork).toHaveCSS("animation-duration", duration);
    await expect(fade.locator(".studio-motion-tile")).toHaveCSS("animation-duration", duration);
    await expect(fade.locator(".studio-motion-tile")).toHaveCSS("animation-iteration-count", "1");
  }

  await stagger.click();
  await editor.getByRole("button", { name: "Preview as recipient" }).click();
  const viewer = page.getByRole("dialog", { name: "Preview as recipient" });
  await viewer.getByRole("button", { name: "Skip opening" }).click();
  const scene = viewer.locator('[data-card-face="front"] .design-artwork-layer');
  await expect(scene.locator(".scene-print img")).toHaveCSS("animation-duration", "4.4s");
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

test("the homepage keeps its collage, guided steps and walkthrough at native size", async ({ page }) => {
  for (const [width, height] of [[320, 568], [390, 844], [586, 655], [844, 390], [768, 1024], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    const home = page.locator(".audit-home");
    const media = home.locator(".audit-hero-media");
    const walkthrough = media.getByRole("button", { name: "Play walkthrough" });
    await expect(walkthrough).toHaveText("Play walkthrough");
    const friends = home.getByRole("img", { name: "Two friends celebrating outdoors" });
    await friends.scrollIntoViewIfNeeded();
    await expect(friends).toHaveAttribute("src", "/images/home-friends.webp");
    const crop = await friends.evaluate(async (img: HTMLImageElement) => {
      await img.decode();
      const { width, height } = img.getBoundingClientRect();
      return { width, height, originalRatio: img.naturalWidth / img.naturalHeight };
    });
    expect(crop.width).toBeGreaterThan(100);
    expect(crop.width / crop.height).toBeCloseTo(crop.originalRatio, 2);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.evaluate(() => document.fonts.ready);
    await expect(home.locator(".step-panels article")).toHaveCount(5);
    await expect(page.locator(".home-board")).not.toContainText(/CardVault|256-bit|Apple Pay|autoplay on open/i);
    await expect(page.getByRole("contentinfo")).toContainText("TheDigitalCardBox");
    await expect(home).toHaveCSS("transform", "none");
    const title = (await home.locator("h1").boundingBox())!;
    const collage = (await media.boundingBox())!;
    if (width < 768) {
      expect(title.y + title.height).toBeLessThan(collage.y);
      await expect(home.locator("h1")).toHaveCSS("font-size","26px");
      await expect(home.locator(".step-panels article:visible")).toHaveCount(1);
      await home.getByRole("button", {name:"Next ›"}).click();
      await expect(home.locator(".step-panels article:visible")).toContainText("Guests scan");
      await home.getByRole("button", {name:"3. Card Box"}).click();
      await expect(home.locator(".step-panels article:visible")).toContainText("Keep your cards");
      const generator = home.getByRole("img", { name: /Event QR Code Generator/ });
      await expect(generator).toBeVisible();
      const ratios = await generator.evaluate(async (img: HTMLImageElement) => {
        await img.decode();
        return { displayed: img.height / img.width, original: img.naturalHeight / img.naturalWidth };
      });
      expect(ratios.displayed).toBeCloseTo(ratios.original, 2);
      await home.getByRole("button", {name:"‹ Prev"}).click();
      await expect(home.getByRole("button", {name:"2. Scan"})).toHaveAttribute("aria-pressed","true");
      const activePhoto = home.locator(".step-photo:visible");
      for (const [step, file, label] of [["4. Card", "card", "Your card"], ["5. Gift", "gift", "An optional gift"]]) {
        await home.getByRole("button", { name: step }).click();
        const photo = activePhoto.getByRole("img", { name: new RegExp(label) });
        await expect(photo).toHaveAttribute("src", "/images/hosting-" + file + ".png");
        const frame = await photo.evaluate(async (img: HTMLImageElement) => {
          await img.decode();
          return img.height / img.width - img.naturalHeight / img.naturalWidth;
        });
        expect(Math.abs(frame)).toBeLessThan(0.01);
      }
      await home.getByRole("button", { name: "Next ›" }).click();
      await expect(activePhoto.locator("span")).toHaveText("Step 1 of 5");
      await home.getByRole("button", { name: "‹ Prev" }).click();
      await expect(activePhoto.locator("span")).toHaveText("Step 5 of 5");
    } else {
      expect(title.x + title.width).toBeLessThan(collage.x);
      await expect(home.locator(".step-panels article:visible")).toHaveCount(5);
    }
    const sign = (await home.locator(".home-sign").boundingBox())!;
    expect(sign.x + sign.width).toBeLessThan((await home.locator(".phone-wrap").boundingBox())!.x);
    for (const selector of [".studio-mini",".comparison-pair",".home-gifts",".milestone-banner","footer"]) {
      const item = page.locator(selector);
      await item.scrollIntoViewIfNeeded();
      await expect(item).toBeInViewport();
      const box = (await item.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(media.locator("video")).toHaveCount(0);
    await walkthrough.click();
    await expect(media.locator("video")).toBeVisible();
    await expect(media.locator("video")).toHaveAttribute("src","/images/birthday-walkthrough.mp4");
    await expect(media.getByRole("button")).toBeInViewport();
  }
});

test("the Scan photo shows the same public sample QR on the phone and wedding sign", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "2. Scan" }).click();
  const photo = page.getByRole("img", { name: /Paul and Sasha/ });
  await expect(photo).toBeVisible();
  await expect(photo).toHaveAccessibleName(/TheDigitalCardBox/);
  const box = (await photo.boundingBox())!;
  expect(box.height / box.width).toBeCloseTo(793 / 1440, 2);
  // Decode both regions in the original photo before the browser scales it down.
  for (const [name, x, y, size] of [["phone", 418, 414, 160], ["sign", 1056, 536, 320]] as const) {
    const pixels = await photo.evaluate(async (img: HTMLImageElement, { x, y, size }) => {
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 240;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(img, x - size / 2, y - size / 2, size, size, 0, 0, 240, 240);
      return Array.from(ctx.getImageData(0, 0, 240, 240).data);
    }, { x, y, size });
    expect(jsQR(new Uint8ClampedArray(pixels), 240, 240)?.data, name).toBe(
      "https://digitalcardbox-app-dev.rcummings71300.workers.dev/sample-card-box"
    );
  }
});

test("homepage photos cover their display pixels with room for phone zoom", async ({ browser, baseURL }) => {
  for (const [width, height, deviceScaleFactor, zoom] of [
    [390, 844, 3, 1.5], [1024, 1366, 2, 1.5], [3840, 2160, 1, 1],
  ]) {
    const page = await browser.newPage({ baseURL, viewport: { width, height }, deviceScaleFactor });
    try {
      await page.goto("/");
      const photos = page.locator(".audit-home img:not(.step-photo img)");
      await expect(photos).toHaveCount(4);
      for (const photo of await photos.all()) {
        await photo.scrollIntoViewIfNeeded();
        const { url, density } = await photo.evaluate(async (img: HTMLImageElement) => {
          await img.decode();
          // Read the chosen file directly. srcset adjusts the element's naturalWidth for density.
          const source = new Image();
          source.src = img.currentSrc;
          await source.decode();
          const box = img.getBoundingClientRect();
          const density = Math.min(source.naturalWidth / box.width, source.naturalHeight / box.height);
          return { url: img.currentSrc, density };
        });
        expect(density, `${url} at ${width}px`).toBeGreaterThanOrEqual(deviceScaleFactor * zoom);
      }
    } finally {
      await page.close();
    }
  }
});

test("homepage Studio previews stay local and footer links open the existing tools", async ({ page }) => {
  const writes: string[] = [];
  page.on("request", req => {
    if (req.method() === "POST" && req.url().includes("/api/")) writes.push(req.url());
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const studioCopy = page.locator(".studio-example .example-copy");
  await expect(studioCopy).toContainText("In Card Studio, drag in throwback photos");
  await expect(studioCopy).not.toContainText(/\bCanva\b/i);
  const example = page.locator(".studio-mini");
  const range = example.getByRole("slider", { name: "Cash gift preview" });
  await expect(range).toHaveValue("75");
  await range.press("End");
  await expect(example.locator("output")).toHaveText("$250");
  await range.press("Home");
  await expect(example.locator("output")).toHaveText("$10");
  await example.getByLabel("Local preview photo").setInputFiles("public/images/home-wedding.webp");
  await expect(example.locator(".sample-slot img")).toBeVisible();
  await example.getByRole("button", { name: "Remove preview photo" }).click();
  await expect(example.locator(".sample-slot img")).toHaveCount(0);
  expect(writes).toEqual([]);
  await expect(page.locator(".vault-example")).toHaveAttribute("href", "/card-boxes");
  const footer = page.getByRole("contentinfo");
  await expect(footer.getByRole("link", { name: "Security & Fees" })).toHaveAttribute("href", "/pricing");
  await expect(footer.getByRole("button", { name: "Share TheDigitalCardBox" })).toBeVisible();
  await footer.getByRole("link", { name: "Templates" }).click();
  await expect(page.locator("#studio-templates")).toBeInViewport();
  await page.goBack();
  await expect(range).toHaveValue("75");
});

test("rotating the phone keeps the selected explanation and fits without reloading", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("tab", { name: "Send a Digital Card" }).click();
  for (const [width, height] of [[844, 390], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => page.locator(".home-board").evaluate(el =>
      Math.round(el.getBoundingClientRect().width))).toBe(width);
    await expect(page.getByRole("tabpanel")).toContainText("How to Send a Digital Card");
    await expect(page.locator(".step-panels article:visible")).toHaveCount(3);
  }
  expect(errors).toEqual([]);
});

test("guest lookup rejects outside links and still opens the sample card box", async ({ page }) => {
  await page.goto("/for-guests");
  await page.getByLabel("Have a card box link or code?").fill("https://example.org/g/abcdef");
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.getByRole("link", { name: "See a sample card box" }).click();
  await expect(page).toHaveURL(/\/sample-card-box$/);
});

test("active editors adapt their tools to the device and exit back to the site theme", async ({ page }) => {
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/cards?template=studio-black-tie-v1");
    const editor = page.getByRole("region", { name: "Personalize your design" });
    const next = editor.getByRole("link", { name: "Continue", exact: true });
    await expect(next).toHaveAttribute("href", "/send?from=studio");
    const header = editor.locator(".editor-toolbar");
    await expect(header).toHaveCSS("background-image", "none");
    await expect(header).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await expect(header.locator(".editor-back svg")).toBeVisible();
    await expect(header.getByRole("img", { name: "TheDigitalCardBox" })).toBeVisible();
    await expect(header.locator(".studio-file summary")).toHaveCSS("font-family", width === 390 ? /Poppins/ : /Plus Jakarta Sans/);
    await expect(header.locator(".editor-title strong")).toHaveCSS("font-family", width === 390 ? /Playfair Display/ : /Fraunces Display/);
    await expect(next).toHaveCSS("background-color", width === 390 ? "rgb(158, 42, 75)" : "rgb(200, 40, 72)");
    await expect(next).toHaveCSS("color", "rgb(255, 255, 255)");
    await expect(next).toHaveCSS("border-radius", "999px");
    await expect(editor.locator(".editor-stage .design-canvas")).not.toHaveCSS("font-family", width === 390 ? /Poppins/ : /Plus Jakarta Sans/);
    await expect(next).toBeInViewport({ ratio: 1 });
    const tools = editor.getByRole("navigation", { name: "Design tools" });
    await expect(tools.getByRole("button", { name: "Text", exact: true })).toHaveCSS("font-family", width === 390 ? /Poppins/ : /Plus Jakarta Sans/);
    const stage = editor.locator(".editor-stage");
    await page.evaluate(() => document.fonts.ready);
    const dock = (await tools.boundingBox())!;
    const art = (await stage.boundingBox())!;
    const advance = (await next.boundingBox())!;
    if (width === 390) {
      expect(advance.width).toBeGreaterThanOrEqual(44);
      expect(advance.y + advance.height).toBeLessThanOrEqual(art.y);
      expect(dock.y).toBeGreaterThanOrEqual(art.y + art.height - 1);
    } else {
      expect(dock.x + dock.width).toBeLessThanOrEqual(art.x);
      expect(advance.y + advance.height).toBeLessThanOrEqual(art.y);
    }
    await editor.getByRole("button", { name: "All templates", exact: true }).click();
    await expect(page.getByRole("region", { name: "Choose a template" })).toBeVisible();
    await expect(page.locator(".audit-header-actions .primary")).toHaveCSS("background-color", width === 390 ? "rgb(158, 42, 75)" : "rgb(200, 40, 72)");
  }
});

test("reduced motion waits for a deliberate walkthrough play and responds to the first press", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const media = page.locator(".audit-hero-media");
  await expect(media.locator("video")).toHaveCount(0);
  await media.getByRole("button", { name: "Play walkthrough" }).click();
  await media.getByRole("button", { name: "Pause walkthrough" }).click();
  await expect(media.locator("video")).toHaveJSProperty("paused", true);
});

test("home tabs support keyboard navigation and Send a Digital Card leads to the studio and its templates", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByRole("tab", { name: "Hosting an Event" }).press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Send a Digital Card" })).toBeFocused();
  await expect(page.getByRole("tabpanel")).toContainText("How to Send a Digital Card");
  await page.keyboard.press("Home");
  await expect(page.getByRole("tabpanel")).toContainText("Digital Card Box & QR Code");
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Send a Digital Card" }).press("Enter");
  await expect(page).toHaveURL("/cards");
  await page.getByRole("main").getByRole("link", { name: "Templates", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Milestone Card & Invite Templates" })).toBeInViewport();
});

test("reviewed Cash App gifts open the exact profile and offer the official website", async ({ page, context }) => {
  const cashtag = "$OwnerCashApp";
  await page.goto("/workspace/events/alex-maya/settings");
  await page.getByText("Cash App settings", { exact: true }).click();
  const cashApp = page.locator("form.destination-form").filter({
    has: page.getByRole("heading", { name: "Cash App", exact: true }),
  });
  await cashApp.getByLabel("Cash App $Cashtag", { exact: true }).fill(cashtag);
  await cashApp.getByLabel("Enter it again").fill(cashtag);
  await cashApp.getByLabel("Preview only for fictional recipients.").uncheck();
  await cashApp.getByLabel(/I checked this exact recipient/).check();
  await cashApp.getByRole("button", { name: "Save & confirm service" }).click();
  await expect(page.getByText("Cash App details saved and host confirmed.")).toBeVisible();

  await page.goto("/g/7a9c0e78-2da1-4dc8-a13e-68c422b479a0/gift");
  await page.getByRole("button", { name: "Cash App", exact: true }).click();
  await page.getByLabel("The name your host knows you by").fill("Cash App browser test");
  await page.getByRole("checkbox", { name: /I will check the exact recipient/ }).check();
  await page.getByRole("button", { name: "Save gift details" }).click();

  const website = "https://cash.app/send";
  const profile = "https://cash.app/" + cashtag;
  await context.route("https://cash.app/**", route => route.fulfill({ body: "Cash App destination" }));
  const fallback = page.getByRole("link", { name: /Visit the Cash App website/ });
  await expect(fallback).toHaveAttribute("href", website);
  const tab = context.waitForEvent("page");
  await fallback.click();
  const cashAppSite = await tab;
  await expect(cashAppSite).toHaveURL(website);
  await cashAppSite.close();
  await page.getByRole("button", { name: /Open Cash App/ }).click();
  await expect(page).toHaveURL(profile);
});

test("the QR sign designer updates the preview and keeps the destination scannable", async ({ page }) => {
  await page.goto("/table-qr");
  await expect(page.getByRole("link", { name: "Back to TheDigitalCardBox Home" })).toHaveAttribute("href", "/");
  await expect(page.getByRole("link", { name: "Create Free Card Box" })).toHaveAttribute("href", "/start");
  await expect(page.getByRole("link", { name: "Event QR Boxes" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("link", { name: "Download sign" })).toHaveAttribute("download", /sign.png$/);
  await page.getByRole("button", { name: "Graduation", exact: true }).click();
  await page.getByLabel("Event Title").fill("Class of 2027");
  await page.getByRole("button", { name: "Welcome Easel" }).click();
  await page.getByRole("button", { name: "Mint", exact: true }).click();
  await page.getByRole("button", { name: /^Venmo/ }).click();
  const preview = page.getByRole("region", { name: "Live QR Sign Preview" });
  const methods = page.getByRole("group", { name: "Show on sign" });
  const cashApp = methods.getByRole("button", { name: /^Cash App/ });
  await expect(cashApp).toHaveAttribute("aria-pressed", "true");
  await expect(preview).toContainText("Cash App");
  await cashApp.click();
  await expect(preview).not.toContainText("Cash App");
  await cashApp.click();
  await expect(preview).toContainText("Cash App");
  await expect(preview).toContainText("Class of 2027");
  await expect(preview).toContainText("8 × 10");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByText("Ready to Print", { exact: true }).click();
  await expect(page.getByRole("heading", { name: "How to print your sign" })).toBeVisible();
  await expect(page.locator(".home-board")).toHaveCSS("transform", "none");
  await expect(page.getByRole("button", { name: /^(Fit to screen|Use full-size controls)$/, includeHidden: true })).toHaveCount(0);
  await expect(preview).toContainText("Class of 2027");
  await expect(preview).not.toContainText("Venmo");
  await expect(preview.locator("article")).toHaveCSS("background-color", "rgb(230, 244, 236)");
  const url = new URL("/sample-card-box", page.url()).href;
  await expect(page.getByLabel("QR destination")).toHaveValue(url);
  expect(await decodeSign(preview.getByRole("img"), 2400, 3000)).toBe(url);
});

test("homepage opens the QR designer for event boxes and Card Studio for digital cards", async ({ page }) => {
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
  await page.locator(".celebration-actions").getByRole("link", { name: "Send a Digital Card", exact: true }).click();
  await expect(page).toHaveURL(/\/cards$/);
  await expect(page.getByLabel("Card Headline")).toBeVisible();
  const gift = page.getByRole("complementary", { name: "Gift and delivery" });
  const cashApp = gift.getByRole("button", { name: "Cash App", exact: true });
  await cashApp.click();
  await expect(cashApp).toHaveAttribute("aria-pressed", "true");
});

test("the sample organizer combines search and milestones, opens the reader and returns to the selected card", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("link", { name: "Explore the sample Digital Card Box" }).click();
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
  await page.getByRole("link", { name: "Open Card Box" }).click();
  await page.getByRole("link", { name: "QR Sign" }).click();
  await expect(page.getByLabel("QR destination")).toHaveValue(/\/sample-card-box$/);
});

for (const [width, height] of [[390,844], [721,883], [768,1024], [1440,900]]) {
  test(`template selection tools and page controls adapt at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/invitations?template=scene-invite-rosewater-v2");
    const root = page.locator(".studio-surface");
    const canvas = root.locator(".editor-stage .design-canvas");
    const title = canvas.locator("button[data-layer-id=title]");
    const strip = root.getByRole("toolbar", { name: "Selected element" });
    const button = (name: string) => strip.getByRole("button", { name, exact: true });
    await title.click();
    await root.locator(".design-inline-input").fill("Jamie & Morgan");
    await root.locator(".design-inline-input").press("Control+Enter");
    const bar = (await strip.boundingBox())!, sheet = (await canvas.boundingBox())!;
    if (width < 768) {
      expect(bar.y).toBeGreaterThanOrEqual(sheet.y + sheet.height);
      await expect(button("Deselect")).toBeInViewport({ ratio: 1 });
    } else expect(bar.y + bar.height).toBeLessThanOrEqual(sheet.y);
    if (width < 768) {
      await button("Font size").click();
      await root.getByRole("button", { name: "Decrease font size" }).click();
      await root.getByRole("button", { name: "Close options" }).click();
      await button("Format").click();
    }
    const format = width < 768 ? root.getByRole("group", { name: "Format" }) : strip;
    await format.getByRole("button", { name: "Bold", exact: true }).click();
    await format.getByRole("button", { name: "Strikethrough" }).click();
    if (width < 768) await format.getByRole("button", { name: "Close options" }).click();
    await expect(title).toHaveCSS("text-decoration-line", "line-through");
    await button("Effects").click();
    await root.getByRole("button", { name: "Lift", exact: true }).click();
    await root.getByRole("button", { name: "Close options" }).click();
    await expect(title).not.toHaveCSS("text-shadow", "none");
    if (width < 768) await button("More").click();
    await root.getByRole("button", { name: "Lock", exact: true }).click();
    await button("Unlock").click();
    await root.getByRole("button", { name: "Duplicate selection" }).click();
    await expect(canvas.getByText("Jamie & Morgan", { exact: true })).toHaveCount(2);
    await root.getByRole("button", { name: "Delete selection" }).click();
    await expect(canvas.getByText("Jamie & Morgan", { exact: true })).toHaveCount(1);
    await page.reload();
    await expect(title).toHaveText("Jamie & Morgan");
    await expect(title).toHaveCSS("text-decoration-line", "line-through");
    await expect(title).toHaveCSS("font-weight", "700");
    await expect(title).not.toHaveCSS("text-shadow", "none");
    await root.getByRole("button", { name: "Elements", exact: true }).click();
    await root.getByLabel("Search elements").fill("circle");
    await root.getByRole("button", { name: "Circle", exact: true }).click();
    await root.getByRole("button", { name: "Done", exact: true }).click();
    await page.reload();
    await expect(canvas.locator('[data-decoration="circle"]')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  });
}

test("change templates in place and undo without losing the card message", async ({ page }) => {
  await page.goto("/cards?template=studio-black-tie-v1");
  const root = page.locator(".studio-surface");
  const canvas = root.locator(".editor-stage .design-canvas");
  await root.getByRole("button", { name: "Inside right", exact: true }).click();
  await canvas.locator('[data-layer-id="message"]').click();
  await canvas.locator("textarea").fill("Our best wishes to you");
  await canvas.locator("textarea").press("Control+Enter");
  await root.getByRole("button", { name: "Templates", exact: true }).click();
  await root.getByRole("searchbox", { name: "Search templates" }).fill("Little Meadow");
  await root.getByRole("button", { name: "Little Meadow", exact: true }).click();
  await expect(root.locator(".editor-title strong")).toHaveText("Little Meadow");
  await root.getByRole("button", { name: "Inside right", exact: true }).click();
  await expect(canvas).toContainText("Our best wishes to you");
  await root.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(root.locator(".editor-title strong")).toHaveText("The Black Tie");
  await expect(canvas).toContainText("Our best wishes to you");
});

test("text grips resize, rotate and move a selected block and respect undo", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/cards?template=studio-black-tie-v1");
  const canvas = page.locator(".editor-stage .design-canvas");
  await canvas.locator("button.design-text-layer").first().click();
  const handles = canvas.locator(".text-grips");
  const start = (await handles.boundingBox())!;
  const side = (await handles.locator('[data-grip="w"]').boundingBox())!;
  await page.mouse.move(side.x + side.width / 2, side.y + side.height / 2);
  await page.mouse.down();
  await page.mouse.move(side.x + 26, side.y + side.height / 2, { steps: 5 });
  await page.mouse.up();
  const after = (await handles.boundingBox())!;
  expect(after.width).toBeLessThan(start.width - 10);
  expect(Math.abs(after.x + after.width - start.x - start.width)).toBeLessThan(1);
  await handles.locator('[data-grip="rotate"]').press("ArrowLeft");
  await expect(handles).toHaveCSS("rotate", "-5deg");
  const before = await handles.evaluate(e => (e as HTMLElement).style.top);
  await handles.locator('[data-grip="move"]').press("ArrowUp");
  expect(await handles.evaluate(e => (e as HTMLElement).style.top)).not.toBe(before);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  expect(await handles.evaluate(e => (e as HTMLElement).style.top)).toBe(before);
});

test("touch editor switches between selection, typing, format sheets and landscape without losing edits", async ({ browser }, info) => {
  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  try {
    const page = await context.newPage();
    await page.goto("/invitations?template=scene-invite-rosewater-v2");
    const root = page.locator(".studio-surface");
    const canvas = root.locator(".editor-stage .design-canvas");
    const title = canvas.locator("button[data-layer-id=title]");
    const strip = root.getByRole("toolbar", { name: "Selected element" });
    const tool = (name: string) => strip.getByRole("button", { name, exact: true });
    const sheet = root.locator(".selection-menu");
    const done = () => sheet.getByRole("button", { name: "Close options" }).tap();
    await root.getByRole("button", { name: "Page 1", exact: true }).tap();
    await root.getByRole("navigation", { name: "Design tools" }).getByRole("button", { name: "Color", exact: true }).tap();
    await expect(root.getByLabel("Background color", { exact: true })).toBeVisible();
    await root.getByRole("button", { name: "Done", exact: true }).tap();
    await root.getByRole("button", { name: "Deselect page" }).tap();
    await title.tap();
    await expect(canvas.locator("textarea")).toHaveCount(0);
    await expect(strip.locator(".touch-label")).toHaveText(["Edit", "Font", "Text styles", "Font size", "Color",
      "Format", "Advanced", "Effects", "Animate", "Transparency", "Layers", "Position", "Nudge", "More"]);
    await title.tap();
    const input = canvas.locator(".design-inline-input");
    await expect(input).toBeFocused();
    await input.fill("Morgan");
    await tool("Underline").tap();
    await expect(input).toBeFocused();
    await input.press("Control+Enter");
    await expect(title).toHaveCSS("text-decoration-line", "underline");
    await tool("Font").tap();
    await sheet.getByRole("searchbox").fill("inter");
    await expect(sheet.getByRole("button", { name: "Inter", exact: true })).toBeVisible();
    await done();
    await tool("Text styles").tap();
    await sheet.getByRole("button", { name: "Subtitle", exact: true }).tap();
    await done();
    await tool("Format").tap();
    const formatBox = (await sheet.boundingBox())!;
    const designBox = (await canvas.boundingBox())!;
    expect(formatBox.y).toBeGreaterThanOrEqual(designBox.y + designBox.height);
    expect(formatBox.width).toBe(390);
    await sheet.getByRole("button", { name: "Align justify" }).tap();
    await sheet.getByRole("button", { name: "Numbered list" }).tap();
    await done();
    await expect(title).toHaveText("1. Morgan");
    await tool("Advanced").tap();
    await sheet.getByRole("slider", { name: /Line spacing/ }).fill("1.5");
    await done();
    await tool("Position").tap();
    await sheet.getByRole("button", { name: "Align", exact: true }).tap();
    await sheet.getByRole("button", { name: "Left", exact: true }).tap();
    await done();
    await tool("Nudge").tap();
    const previous = (await title.boundingBox())!.x;
    await sheet.getByRole("button", { name: "Move selection right" }).tap();
    expect((await title.boundingBox())!.x - previous).toBeCloseTo(1, 1);
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(sheet).toBeHidden();
    await expect(root.locator(".studio-footer")).toBeInViewport();
    await expect(strip.getByRole("combobox", { name: "Font", exact: true })).toBeVisible();
    await expect(title).toHaveCSS("text-align", "justify");
    await page.setViewportSize({ width: 390, height: 844 });
    await tool("Deselect").tap();
    await root.getByRole("button", { name: "Elements", exact: true }).tap();
    await root.getByRole("searchbox", { name: "Search elements" }).fill("pink flowers");
    await root.getByRole("button", { name: "Pink flowers", exact: true }).tap();
    await root.getByRole("button", { name: "Done", exact: true }).tap();
    const photo = canvas.locator(".studio-image-layer");
    await photo.tap({ position: { x: 22, y: (await photo.boundingBox())!.height - 22 } });
    await tool("Adjust").tap();
    await sheet.getByRole("slider", { name: "Brightness" }).fill("20");
    await done();
    await tool("Filters").tap();
    await sheet.getByRole("button", { name: "Mono" }).tap();
    await done();
    await expect(photo.locator("img")).toHaveCSS("filter", "grayscale(1) brightness(1.2)");
    await page.reload();
    await expect(title).toHaveText("1. Morgan");
    await expect(title).toHaveCSS("text-align", "justify");
    await expect(photo.locator("img")).toHaveCSS("filter", "grayscale(1) brightness(1.2)");
  } finally {
    await context.close();
  }
});

test("Studio throwbacks keep faces in frame with enough resolution for full-size phone controls", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1024 });
  await page.goto("/cards");
  const preview = page.locator(".studio-photo-frame img");
  // Bounds in the source images leave space above the hair and include the birthday candles.
  for (const [name, top, bottom] of [
    ["Summer 2006", 100, 500], ["2nd Grade Picnic", 90, 540], ["1996 Birthday", 140, 800],
  ] as const) {
    const choice = page.getByRole("button", { name, exact: true });
    await choice.click();
    await expect(preview).toHaveAttribute("alt", name);
    await expect(preview).toHaveAttribute("src", (await choice.locator("img").getAttribute("src"))!);
    const crop = await preview.evaluate(async (img: HTMLImageElement) => {
      await img.decode();
      const box = img.getBoundingClientRect();
      const density = Math.min(img.naturalWidth / box.width, img.naturalHeight / box.height);
      const height = box.height * density;
      const y = parseFloat(getComputedStyle(img).objectPosition.split(" ")[1]) / 100;
      const top = (img.naturalHeight - height) * y;
      return { density, top, bottom: top + height };
    });
    expect(crop.density, name).toBeGreaterThanOrEqual(3);
    expect(crop.top, name).toBeLessThanOrEqual(top);
    expect(crop.bottom, name).toBeGreaterThanOrEqual(bottom);
  }
});

test("the site omits unavailable media from previews, controls and help", async ({ page }) => {
  const unavailable = /\b(?:songs?|music|soundtrack|audio|gifs?|anthem)\b|[♫♪]/i;
  for (const path of ["/", "/cards", "/privacy", "/accessibility", "/feedback"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    const main = page.getByRole("main");
    await expect(main).not.toContainText(unavailable);
    expect(await main.ariaSnapshot(), path).not.toMatch(unavailable);
    await expect(main.locator('audio, input[accept*="audio"], .sample-stickers, .gif-badge')).toHaveCount(0);
  }
});

test("Studio photo and note edits carry into the full editor", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/cards");
  await page.getByLabel("Personal Note").fill("Happy anniversary!");
  await page.locator(".studio-title button").click();
  const options = page.getByRole("dialog", { name: "Card Studio options" });
  await expect(options).toBeVisible();
  await expect(page.getByRole("button", { name: /^(Fit to screen|Use full-size controls)$/, includeHidden: true })).toHaveCount(0);
  await expect(page.locator(".studio-board")).toHaveCSS("transform", "none");
  await expect(page.locator(".card-example")).toContainText("Happy anniversary!");
  await options.getByRole("button", { name: "Open full editor" }).click();
  await expect(page.locator(".editor-stage .design-canvas img[src$='throwback-summer.webp']").first()).toBeVisible();
});

test("short phone screens keep the card and tool choices usable together", async ({ browser, baseURL }) => {
  const page = await browser.newPage({
    baseURL, viewport: { width: 385, height: 571 }, hasTouch: true, isMobile: true, reducedMotion: "reduce",
  });
  try {
    await page.goto("/cards?template=studio-black-tie-v1");
    const editor = page.locator(".studio-surface");
    const card = editor.locator(".editor-stage .design-canvas");
    const panel = editor.locator(".editor-inspector");
    const tools = editor.getByRole("navigation", { name: "Design tools" });
    const button = (name: string) => editor.getByRole("button", { name, exact: true });
    await button("Back").tap();
    for (const [name, selector] of [
      ["Templates", ".studio-templates button"],
      ["Uploads", ".studio-image-tools p"],
      ["Elements", ".studio-elements-grid button"],
    ]) {
      await tools.getByRole("button", { name, exact: true }).tap();
      await expect(panel).toBeInViewport({ ratio: .99 });
      await expect(card).toBeInViewport({ ratio: .99 });
      const sheet = (await panel.boundingBox())!;
      const canvas = (await card.boundingBox())!;
      expect(canvas.width).toBeGreaterThanOrEqual(140);
      expect(canvas.y + canvas.height).toBeLessThanOrEqual(sheet.y);
      expect(sheet.height).toBeGreaterThanOrEqual(230);
      const choices = panel.locator(selector).filter({ visible: true });
      await expect(choices.first()).toBeInViewport({ ratio: .98 });
      await button("Expand").tap();
      expect((await panel.boundingBox())!.height).toBeGreaterThan(sheet.height + 150);
      await panel.evaluate(node => node.scrollTop = node.scrollHeight);
      await expect(button("Show card")).toBeInViewport({ ratio: .99 });
      await button("Show card").tap();
      await expect(card).toBeInViewport({ ratio: .99 });
    }
    const header = (await panel.locator(".editor-inspector-dismiss").boundingBox())!;
    await page.mouse.move(header.x + header.width / 2, header.y + 8);
    await page.mouse.down();
    await page.mouse.move(header.x + header.width / 2, header.y - 54, { steps: 4 });
    await page.mouse.up();
    await expect(button("Show card")).toBeVisible();
    const search = editor.getByLabel("Search elements");
    await search.fill("circle");
    // Emulate the visual viewport shrinking while the browser keeps its layout viewport.
    await page.evaluate(() => {
      Object.defineProperty(window.visualViewport, "height", { value: 305, configurable: true });
      window.visualViewport!.dispatchEvent(new Event("resize"));
    });
    await expect(search).toBeFocused();
    await expect(button("Circle")).toBeVisible();
    expect((await panel.boundingBox())!.height).toBeGreaterThan(200);
    await page.evaluate(() => {
      Reflect.deleteProperty(window.visualViewport!, "height");
      window.visualViewport!.dispatchEvent(new Event("resize"));
    });
    await button("Circle").tap();
    await expect(card.locator('[data-decoration="circle"]')).toBeVisible();
    await expect(button("Expand")).toBeVisible();
    await expect(search).toHaveValue("circle");
    await expect(button("Back")).toHaveAttribute("aria-pressed", "true");
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(button("Expand")).toBeHidden();
    await expect(card).toBeInViewport({ ratio: .99 });
    await page.setViewportSize({ width: 320, height: 520 });
    await expect(button("Expand")).toBeVisible();
    await expect(card).toBeInViewport({ ratio: .99 });
    await expect(button("Circle")).toBeInViewport({ ratio: .98 });
    await button("Done").tap();
    await expect(panel).toBeHidden();
    await expect(card.locator('[data-decoration="circle"]')).toBeVisible();
  } finally {
    await page.close();
  }
});

test("My Card Boxes opens the right box and searches across boxes in one inbox", async ({ page }) => {
  const data = initialStore();
  const second = data.events[2];
  data.entries.push({ ...data.entries[0], id: "another", eventId: second.id, name: "Fran" });
  await page.addInitScript(({ key, data }) => localStorage.setItem(key, JSON.stringify(data)), { key: STORAGE_KEY, data });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace");
  const box = page.getByRole("article", { name: second.title });
  await expect(box).toContainText("1 card");
  for (const [label, tab] of [["Open", "overview"], ["Edit", "edit"], ["Share & QR", "share"], ["Inbox", "cards"]]) {
    await box.getByRole("link", { name: new RegExp("^" + label) }).click();
    await expect(page).toHaveURL(new RegExp("/workspace/events/" + second.id + "/" + tab + "$"));
    await page.goBack();
  }
  const views = page.getByRole("navigation", { name: "My Card Boxes" });
  await views.getByRole("link", { name: /^Inbox/ }).click();
  await expect(page).toHaveURL(/\/workspace\/inbox$/);
  await expect(page.locator(".organizer-card")).toHaveCount(data.entries.length);
  await page.getByRole("searchbox").fill(second.title);
  const match = page.locator(".organizer-card");
  await expect(match).toHaveCount(1);
  await expect(match).toContainText("From Fran");
  await match.click();
  await expect(page.getByRole("link", { name: "Manage event cards" })).toHaveAttribute("href", "/workspace/events/birthday/cards");
  await views.getByRole("link", { name: /^All boxes/ }).click();
  await expect(box).toBeVisible();
});

test("the account name limit matches profile updates and announces the boundary", async ({ page }) => {
  await page.goto("/workspace/account?section=profile");
  const profile = page.locator("#profile-name");
  await expect(profile).toHaveAttribute("maxlength", "60");
  await profile.fill("J".repeat(61));
  await expect(profile).toHaveAccessibleDescription("60/60 · Limit reached");
});

test("gallery previews follow the viewport, pause button and reduced motion", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/cards");
  const covers = page.locator(".template-choice .template-thumbnail");
  const active = (tile: typeof covers) => tile.locator('[data-motion-enabled="true"]');
  await covers.first().scrollIntoViewIfNeeded();
  await expect(active(covers.first())).toHaveCount(1);
  await expect(active(covers.last())).toHaveCount(0);
  await covers.last().scrollIntoViewIfNeeded();
  await expect(active(covers.first())).toHaveCount(0);
  await expect(active(covers.last())).toHaveCount(1);
  await page.getByRole("button", { name: "Pause animated previews" }).click();
  await covers.first().scrollIntoViewIfNeeded();
  await expect(active(covers)).toHaveCount(0);
  await page.getByRole("button", { name: "Play animated previews" }).click();
  await covers.first().scrollIntoViewIfNeeded();
  await expect(active(covers.first())).toHaveCount(1);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await covers.first().scrollIntoViewIfNeeded();
  await expect(active(covers)).toHaveCount(0);
});
