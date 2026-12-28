const connectedBaseURL = `http://127.0.0.1:${process.env.DCB_CONNECTED_UI_PORT || "4175"}`;
import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import jsQR from "jsqr";
import { readFile } from "node:fs/promises";
import { unzipSync } from "fflate";
import { controlRowReport } from "./helpers/layout-checks";
async function login(page: Page, email = "host@digitalcardbox.test") {
  await page.goto("/workspace");
  await page.getByLabel("Email address", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("CardBoxReview!2026");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "A little hello",
  );
}
async function sendCard(
  page: Page,
  url: string,
  name: string,
  note: string,
  consent: boolean,
  addressee?: string,
) {
  await page.goto(url);
  await page
    .getByRole("link", { name: "Write your card" })
    .click();
  await page.getByRole("button", { name: "Create blank", exact: true }).click();
  if (addressee) {
    const envelope = page.getByRole("button", { name: "Envelope", exact: true });
    const address = page.getByRole("navigation", { name: "Design tools" }).getByRole("button", { name: "To", exact: true });
    await envelope.click();
    await address.click();
    await page.getByRole("textbox", { name: "To", exact: true }).fill(addressee);
    await expect(page.getByText(/^Saved at /)).toBeVisible();
    await page.reload();
    await envelope.click();
    await address.click();
    await expect(page.getByRole("textbox", { name: "To", exact: true })).toHaveValue(addressee);
  }
  await page.getByRole("button", { name: "Inside right", exact: true }).click();
  await page.locator('.editor-stage button[data-layer-id="message"]').click();
  await page.getByLabel("Your message", { exact: true }).fill(note);
  await page.getByLabel("Your name", { exact: true }).fill(name);
  if (consent) {
    await page.getByLabel(/How do you know them/).selectOption("Friends");
    await page.getByText("Card options", { exact: true }).click();
    await page.getByRole("checkbox", { name: /keepsake book/ }).check();
  }
  await page.getByRole("button", { name: "Review my card" }).click();
  await page.getByRole("button", { name: "Send my card" }).click();
  await expect(
    page
      .getByRole("heading", { name: "Your words have a home." })
      .or(page.getByRole("link", { name: "Skip gift and finish" })),
  ).toBeVisible();
  if (
    await page.getByRole("link", { name: "Skip gift and finish" }).isVisible()
  )
    await page.getByRole("link", { name: "Skip gift and finish" }).click();
  await expect(
    page.getByRole("heading", { name: "Your words have a home." }),
  ).toBeVisible();
}

test.describe("host stationery on touch screens", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 669, height: 867 } });

  test("Home in Bloom keeps every editing control in view through folding and rotation", async ({ page }) => {
    await login(page);
    await page.goto("/workspace/events/test-baby-shower/invitation");
    const search = page.getByRole("searchbox", { name: "Search templates" });
    await expect(search).toHaveCSS("font-size", "16px");
    await search.fill("Home in Bloom");
    await page.getByRole("button", { name: "Home in Bloom", exact: true }).tap();
    const editor = page.getByRole("region", { name: "Personalize your design" });
    const tools = editor.getByRole("navigation", { name: "Design tools" });
    const canvas = editor.locator(".editor-stage .design-canvas");
    await expect(canvas).toBeVisible();
    await page.evaluate(() => document.fonts.ready);

    // Check before tapping. Playwright can otherwise scroll an off-screen button into view.
    const checkFit = async () => {
      await expect.poll(() => editor.evaluate(root => {
        const issues: string[] = [];
        const viewport = window.visualViewport!;
        if (document.documentElement.scrollWidth > innerWidth || scrollX) issues.push("horizontal scroll");
        const controls = root.querySelectorAll<HTMLElement>(
          ".editor-title button, .editor-toolbar-actions > button, .editor-more summary, .design-bottom-tools button, .editor-inspector:not([hidden]), .editor-stage .design-canvas",
        );
        for (const el of controls) {
          const rect = el.getBoundingClientRect();
          const label = el.getAttribute("aria-label") || el.className;
          if (rect.left < 0 || rect.right > viewport.width + 1 || rect.top < 0 || rect.bottom > viewport.height + 1 ||
              rect.width < 44 || rect.height < 44 || el.scrollWidth > el.clientWidth + 1) issues.push(label);
          for (const y of [rect.top + 3, rect.bottom - 3]) {
            if (!el.contains(document.elementFromPoint(rect.left + rect.width / 2, y))) issues.push(label + " covered");
          }
        }
        return issues;
      }), { message: JSON.stringify(page.viewportSize()) }).toEqual([]);
    };

    await expect(tools.getByRole("button")).toHaveCount(3);
    await expect(page.getByLabel("Design name", { exact: true })).toHaveCSS("font-size", "16px");
    await expect(page.getByRole("button", { name: "Save design", exact: true })).toBeInViewport({ ratio: 1 });
    await checkFit();
    const paper = (await canvas.boundingBox())!;
    const dock = (await tools.boundingBox())!;
    expect(dock.y + dock.height).toBeLessThanOrEqual(paper.y);
    await tools.getByRole("button", { name: "Text", exact: true }).tap();
    await editor.getByLabel("Text layer", { exact: true }).selectOption("heading");
    await checkFit();

    for (const [width, height] of [[382, 580], [320, 568], [390, 844], [594, 368], [585, 716], [624, 820],
      [768, 1024], [844, 390], [951, 585], [1024, 768], [1440, 900], [669, 867]]) {
      await page.setViewportSize({ width, height });
      await checkFit();
      expect((await canvas.boundingBox())!.width).toBeGreaterThanOrEqual(140);
    }
    await expect(editor.getByLabel("Text layer", { exact: true })).toHaveValue("heading");
    for (const name of ["Styles", "Animate"]) {
      await tools.getByRole("button", { name, exact: true }).tap();
      await expect(editor.getByRole("region", { name: name + " tools" })).toBeVisible();
      await checkFit();
    }
    await editor.getByRole("button", { name: "Done", exact: true }).tap();
    await checkFit();
    await editor.getByRole("button", { name: "Preview as recipient" }).tap();
    await expect(page.getByRole("dialog", { name: "Recipient preview" })).toBeVisible();
  });
});

test("workspace polling recovers from background failures without an action banner", async ({ page }) => {
  await login(page);
  await page.clock.install();
  let sessionReads = 0;
  let workspaceReads = 0;
  await page.route("**/api/session", async route => {
    if (route.request().method() === "GET") sessionReads++;
    await route.continue();
  });
  await page.route("**/api/host/workspace", async route => {
    workspaceReads++;
    if ([2, 4, 5].includes(workspaceReads)) await route.abort();
    else await route.continue();
  });
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("A little hello");
  expect(sessionReads).toBe(1);
  const notice = page.locator(".workspace-sync-status");
  const banner = page.locator("main > [role=alert]");
  for (const [delay, count] of [[30000, 2], [8000, 3], [30000, 4], [8000, 5]]) {
    await page.clock.runFor(delay);
    await expect.poll(() => workspaceReads).toBe(count);
    await expect(banner).toHaveCount(0);
    if (count < 5) await expect(notice).toBeEmpty();
  }
  await expect(notice).toContainText("Reconnecting…");
  await notice.getByRole("button", { name: "Retry" }).click();
  await expect(notice).toBeEmpty();
  await expect(banner).toHaveCount(0);
});

test("a failed workspace action clears after a successful action or navigation", async ({ page }) => {
  await login(page);
  await page.goto("/workspace/account");
  let failWrite = true;
  await page.route("**/api/host/profile", async route => {
    if (failWrite) await route.abort();
    else await route.continue();
  });
  const save = page.getByRole("button", { name: "Save profile" });
  const banner = page.locator("main > [role=alert]");
  await save.click();
  await expect(banner).toContainText("Your action has not been confirmed.");
  failWrite = false;
  await save.click();
  await expect(banner).toHaveCount(0);
  failWrite = true;
  await save.click();
  await expect(banner).toBeVisible();
  await page.locator(".site-header").getByRole("link", { name: "TheDigitalCardBox home", exact: true }).click();
  await expect(banner).toHaveCount(0);
});
test("host creates and publishes, separate guests send real cards, and the host organizes their cards", async ({
  page,
  browser,
}) => {
  test.setTimeout(90000);
  await login(page);
  await page.setViewportSize({ width: 390, height: 844 });
  expect((await page.locator("header.site-header").boundingBox())?.height).toBeLessThanOrEqual(64);
  await page.setViewportSize({ width: 1440, height: 900 });
  const longNote = "The little moments will become your biggest memories. ".repeat(12).slice(0, 600);
  await page
    .getByRole("link", { name: "Create a card box +", exact: true })
    .click();
  await page
    .getByLabel("Occasion", { exact: true })
    .selectOption("Baby shower");
  await page.getByLabel("Card box title").fill("Our end-to-end little star");
  await page.getByLabel("Host name or names").fill("Jamie & Riley");
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + 7);
  await page
    .getByLabel("Event date", { exact: true })
    .fill(date.toISOString().slice(0, 10));
  await page
    .getByRole("button", { name: "Create card box", exact: true })
    .click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Our end-to-end little star",
  );
  const eventBase = page.url().replace(/\/overview$/, "");
  await page.setViewportSize({ width: 320, height: 568 });
  const tabs = page.getByRole("navigation", { name: "Card box tabs" });
  await expect(tabs.getByRole("link", { name: "Settings" })).toBeInViewport({ ratio: 0.98 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("link", { name: "Invite & share", exact: true }).click();
  await page.getByRole("button", { name: "Publish guest link" }).click();
  const invitation = await page
    .getByLabel("Guest invitation link")
    .inputValue();
  await expect(
    page.getByAltText("QR code for this event’s guest link"),
  ).toBeVisible();
  const pixels = await page
    .getByAltText("QR code for this event’s guest link")
    .evaluate((element) => {
      const image = element as HTMLImageElement;
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 640;
      const context = canvas.getContext("2d")!;
      context.drawImage(image, 0, 0, 640, 640);
      return {
        data: Array.from(context.getImageData(0, 0, 640, 640).data),
        naturalWidth: image.naturalWidth,
      };
    });
  expect(pixels.naturalWidth).toBe(1280);
  const decoded = jsQR(new Uint8ClampedArray(pixels.data), 640, 640)?.data;
  expect(decoded).toBe(invitation);
  const guestContext = await browser.newContext({
    baseURL: connectedBaseURL,
    viewport: { width: 375, height: 812 },
    reducedMotion: "reduce",
  });
  const privateContext = await browser.newContext({
    baseURL: connectedBaseURL,
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  try {
    const guest = await guestContext.newPage();
    await sendCard(
      guest,
      decoded!,
      "Guest Across Browsers",
      longNote,
      true,
      "Jamie and Morgan",
    );
    expect((await guest.request.get("/api/host/workspace")).status()).toBe(401);
    await guest.reload();
    await expect(
      guest.getByRole("heading", { name: "Your words have a home." }),
    ).toBeVisible();
    const privateGuest = await privateContext.newPage();
    await sendCard(
      privateGuest,
      invitation,
      "Private Guest Only",
      "For the host’s eyes alone.",
      false,
    );
    await page.goto(eventBase + "/cards");
    await page.getByRole("searchbox", { name: "Search names or words" }).fill("Guest Across Browsers");
    const cover = page.locator(".vault-card .design-canvas");
    for (const [width, height] of [[1440, 900], [390, 844]]) {
      await page.setViewportSize({ width, height });
      await expect(cover).toHaveAttribute("data-card-face", "front");
    }
    await page.getByRole("button", { name: "Open card from Guest Across Browsers" }).click();
    const viewer = page.getByRole("dialog", { name: "From Guest Across Browsers" });
    await expect(viewer).toContainText("Jamie and Morgan");
    await viewer.getByRole("button", { name: /Tap to open/ }).click();
    await expect(viewer.getByRole("button", { name: "Next", exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await page.getByRole("searchbox", { name: "Search names or words" }).clear();
    await expect(page.getByRole("button", { name: "Open card from Private Guest Only" })).toBeVisible();
    const favourite = page.getByRole("button", { name: "Favorite card from Guest Across Browsers" });
    await favourite.click();
    await expect(favourite).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Open card from Guest Across Browsers" }).click();
    const thanked = viewer.getByRole("button", { name: "Thanked", exact: true });
    await expect(thanked).toBeVisible();
    await thanked.click();
    await expect(thanked).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Escape");
    await page.goto(eventBase + "/book");
    await page.getByRole("button", { name: /Next/ }).click();
    await expect(page.locator(".keepsake-book-stage .card3d-face[aria-hidden=false] blockquote")).toContainText(longNote.trim());
    await expect(page.locator(".keepsake-book-stage")).toContainText("Guest Across Browsers");
    await expect(page.locator(".keepsake-book-stage")).not.toContainText("Private Guest Only");
    await expect(page.getByRole("button", { name: /The (Editorial|Collage)/ })).toHaveCount(0);
    await page.goto(eventBase + "/cards");
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(page.getByRole("searchbox", { name: "Search names or words" })).toBeVisible();
    expect(await controlRowReport(page, ".vault-toolbar")).toEqual([]);
    await page.setViewportSize({ width: 390, height: 844 });
    const download = page.getByLabel("Download", { exact: true });
    await download.click();
    const csvReady = page.waitForEvent("download");
    await page.getByRole("button", { name: "Thank-you list (CSV)", exact: true }).click();
    const csv = await csvReady;
    expect(await readFile((await csv.path())!, "utf8")).toContain("Guest Across Browsers");
    const zipReady = page.waitForEvent("download", { timeout: 25000 });
    await page.getByRole("button", { name: "Card images (ZIP)", exact: true }).click();
    const zip = await zipReady;
    const files = unzipSync(await readFile((await zip.path())!));
    expect(Object.keys(files).filter(name => name.includes("Guest-Across-Browsers"))).toHaveLength(4);
    expect(Object.values(files).every(bytes => bytes[0] === 137 && bytes[1] === 80)).toBe(true);
    await download.click();
    await page.getByRole("searchbox", { name: "Search names or words" }).fill("Guest Across Browsers");
    const tile = page.locator(".vault-card").filter({ hasText: "From Guest Across Browsers" });
    await expect(tile.locator('.design-canvas[data-card-face="front"]')).toBeVisible();
    const vaultFavorite = tile.getByRole("button", { name: "Favorite card from Guest Across Browsers" });
    await expect(vaultFavorite).toHaveAttribute("aria-pressed", "true");
    await vaultFavorite.click();
    await expect(vaultFavorite).toHaveAttribute("aria-pressed", "false");
    await vaultFavorite.click();
    await expect(vaultFavorite).toHaveAttribute("aria-pressed", "true");
    await page.getByLabel("Show", { exact: true }).selectOption("favorites");
    await expect(tile).toBeVisible();
    await page.getByRole("button", { name: "Select", exact: true }).click();
    await tile.getByRole("button", { name: "Select card from Guest Across Browsers" }).click();
    await page.getByRole("button", { name: "Host only", exact: true }).click();
    await expect(page.locator(".toast-region")).toContainText("cards set to Host only");
    await page.getByRole("button", { name: "Done", exact: true }).click();
    await expect(tile.getByText("Host only", { exact: true })).toBeVisible();
    await page.goto(eventBase + "/book");
    await expect(
      page.getByRole("heading", { name: "Your story is still gathering" }),
    ).toBeVisible();
    await page.goto(eventBase + "/settings");
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Rotate guest link" }).click();
    await expect(page.locator(".toast-region")).toContainText(
      "Your previous guest link has been replaced",
    );
    await guest.goto(invitation);
    await expect(
      guest.getByRole("heading", { name: "Your invitation is not available." }),
    ).toBeVisible();
  } finally {
    await guestContext.close();
    await privateContext.close();
  }
});
test("host and operator access are distinct; gift controls never enable money movement", async ({
  page,
  browser,
}) => {
  await login(page);
  await page.goto("/admin/features");
  await expect(
    page.getByRole("heading", { name: "Site administrator access required." }),
  ).toBeVisible();
  const operatorContext = await browser.newContext();
  try {
    const operator = await operatorContext.newPage();
    await operator.goto(connectedBaseURL + "/workspace");
    await operator
      .getByLabel("Email address", { exact: true })
      .fill("operator@digitalcardbox.test");
    await operator
      .getByLabel("Password", { exact: true })
      .fill("CardBoxReview!2026");
    await operator
      .getByRole("button", { name: "Sign in", exact: true })
      .click();
    await expect(operator.getByRole("heading", { level: 1 })).toContainText(
      "A little hello",
    );
    await operator.goto(connectedBaseURL + "/admin/features");
    await expect(
      operator.getByRole("switch", { name: "External gift choices" }),
    ).toBeEnabled();
    await operator
      .getByRole("switch", { name: "GIF library", exact: true })
      .click();
    await expect(
      operator.getByRole("switch", { name: "GIF library", exact: true }),
    ).toHaveAttribute("aria-checked", "false");
    await operator
      .getByRole("switch", { name: "GIF library", exact: true })
      .click();
    await expect(
      operator.getByRole("switch", { name: "GIF library", exact: true }),
    ).toHaveAttribute("aria-checked", "true");
    await operator.goto(connectedBaseURL + "/admin/overview");
    await expect(operator.locator("body")).not.toContainText(
      "The little moments will become your biggest memories.",
    );
    const audit = await new AxeBuilder({ page: operator })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(audit.violations).toEqual([]);
  } finally {
    await operatorContext.close();
  }
});
test("public pages reflow on phones, explain external gifts and retain Instagram, and preserve keyboard and reduced motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const height of [667, 812]) {
    await page.setViewportSize({ width: 375, height });
    for (const route of [
      "/",
      "/how-it-works",
      "/cards",
      "/invitations",
      "/save-the-dates",
      "/pricing",
      "/about",
      "/contact",
      "/feedback",
      "/privacy",
      "/terms",
      "/accessibility",
      "/start",
    ]) {
      await page.goto(route);
      // Wait for React to mount the navigation before checking its loaded fonts.
      await expect(page.getByRole("button", { name: "Menu", exact: true })).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const size = await page.evaluate(() => ({
        width: innerWidth,
        height: innerHeight,
        pageWidth: document.documentElement.scrollWidth,
        pageHeight: document.documentElement.scrollHeight,
      }));
      expect(size.pageWidth, route).toBeLessThanOrEqual(size.width);
      if (route === "/terms") {
        await expect(page.getByRole("heading", { name: "Terms of Service", level: 1 })).toBeVisible();
        await expect(page.getByRole("heading", { name: "SMS Terms", level: 2 })).toBeVisible();
      }
      await expect(
        page.locator(
          'footer a[href="https://www.instagram.com/thedigitalcardbox/"]',
        ),
      ).toBeVisible();
      const report = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(report.violations, route).toEqual([]);
    }
  }
  await page.goto("/about");
  await expect(page.locator(".about-story")).toContainText("private Card Vault");
  await expect(page.locator(".about-story")).toContainText("Any transfer takes place in the chosen payment service.");
  const menu = page.getByRole("button", { name: "Menu", exact: true });
  await menu.click();
  await expect(page.getByRole("dialog", { name: "Site navigation" }).getByRole("link", { name: "Pricing" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Skip to content" }),
  ).toBeFocused();
  await page.goto("/how-it-works");
  await page.getByText("Explore card examples", { exact: true }).click();
  await page.getByRole("button", { name: "Open wedding card example" }).click();
  const viewer = page.getByRole("dialog", { name: "Wedding card" });
  await expect(viewer.locator(".card-viewer-layout")).toHaveAttribute("data-phase", "pages");
  await expect(viewer.locator(".card-open-effect")).toHaveCount(0);
  await expect(viewer.getByRole("article", { name: "Inside right" })).toBeVisible();
});

test("a failed server send keeps the draft and never claims delivery", async ({
  page,
  browser,
}) => {
  await login(page);
  await page.goto("/workspace/events/test-baby-shower/share");
  const invitation = await page
    .getByLabel("Guest invitation link")
    .inputValue();
  const guestContext = await browser.newContext({
    baseURL: connectedBaseURL,
    reducedMotion: "reduce",
  });
  try {
    const guest = await guestContext.newPage();
    await guest.goto(invitation + "/card");
    await guest.getByRole("button", { name: "Create blank", exact: true }).click();
    await guest
      .getByLabel("Your name", { exact: true })
      .fill("Retry Without False Success");
    await guest.getByRole("button", { name: "Inside right", exact: true }).click();
    await guest.locator('.editor-stage button[data-layer-id="message"]').click();
    await guest.getByLabel("Your message", { exact: true }).fill("One little note, delivered only after confirmation.");
    await guest.getByRole("button", { name: "Review my card" }).click();
    await guest.route("**/api/invitations/*/cards", (route) =>
      route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          error: {
            code: "test_unavailable",
            message: "The test server is unavailable. Please try again.",
          },
        }),
      }),
    );
    await guest.getByRole("button", { name: "Send my card" }).click();
    await expect(guest.getByRole("alert")).toContainText(
      "The test server is unavailable",
    );
    await expect(guest).toHaveURL(/\/review$/);
    await expect(
      guest.getByRole("heading", { name: "Your words have a home." }),
    ).toHaveCount(0);
    await guest.unroute("**/api/invitations/*/cards");
    await guest.getByRole("button", { name: "Send my card" }).click();
    await expect(
      guest.getByRole("link", { name: "Skip gift and finish" }),
    ).toBeVisible();
    await guest.getByRole("link", { name: "Skip gift and finish" }).click();
    await expect(
      guest.getByRole("heading", { name: "Your words have a home." }),
    ).toBeVisible();
    const workspace = await page.request.get("/api/host/workspace");
    const value = await workspace.json();
    expect(
      value.entries.filter(
        (entry: { name: string }) =>
          entry.name === "Retry Without False Success",
      ),
    ).toHaveLength(1);
  } finally {
    await guestContext.close();
  }
});

test("an example opens through the shared sealed-card sequence and returns focus", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/how-it-works");
  await page.getByText("Explore card examples", { exact: true }).click();
  const sample = page.getByRole("button", { name: "Open new baby card example" });
  await sample.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "New baby card" });
  const stage = dialog.locator(".card-viewer-layout");
  await expect(stage).toHaveAttribute("data-phase", "opening");
  await expect(stage).toHaveAttribute("data-phase", "pages");
  await expect(dialog.getByRole("article", { name: "Inside right" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sample).toBeFocused();
});

test("the development server never serves database files, keys or backend source", async ({
  page,
}) => {
  const database = process.env.DCB_CONNECTED_DATABASE!;
  const key = database.replace(/[^/]+$/, "review-link.key");
  for (const path of [
    "/server/index.mjs",
    "/docs/licensing/template-imports.json",
    "/planning/backlog.json",
    "/server/index.mjs?raw",
    "/worker/index.mjs",
    "/.dev.vars.example",
    "/@fs" + database,
    "/@fs" + key,
  ]) {
    const response = await page.request.get(path);
    expect(response.status(), path).toBe(403);
  }
  const gif = await page.request.get("/gifs/cosmic.gif");
  expect(gif.status()).toBe(200);
  expect(gif.headers()["content-type"]).toContain("image/gif");
  expect((await page.request.get("/api/health")).status()).toBe(200);
});

test("all three seeded gift handoffs stay private previews and appear unconfirmed in the host inbox", async ({
  page,
  browser,
}) => {
  await login(page);
  const workspace = await (
    await page.request.get("/api/host/workspace")
  ).json();
  const event = workspace.events.find(
    (e: { id: string }) => e.id === "test-baby-shower",
  );
  for (const service of ["Cash App", "Venmo", "Zelle"]) {
    const context = await browser.newContext({
      baseURL: connectedBaseURL,
      viewport: { width: 375, height: 667 },
      reducedMotion: "reduce",
    });
    try {
      const guest = await context.newPage();
      const external: string[] = [];
      guest.on("request", (request) => {
        if (!request.url().startsWith(connectedBaseURL))
          external.push(request.url());
      });
      await guest.goto("/g/" + event.token + "/gift");
      await guest
        .getByLabel("The name your host knows you by")
        .fill("Provider review " + service);
      await guest
        .getByLabel("Your name in the payment app")
        .fill("Known nickname");
      await guest.getByLabel("Intended gift amount").fill("25.50");
      await guest.getByRole("button", { name: service, exact: true }).click();
      await guest
        .getByRole("checkbox", { name: /I will check the exact recipient/ })
        .check();
      await guest.getByRole("button", { name: "Save gift details" }).click();
      await expect(
        guest.getByRole("heading", {
          name: "Continue with " + service,
          exact: true,
        }),
      ).toBeVisible();
      await expect(
        guest.getByText("Test recipient · Preview only.", { exact: false }),
      ).toBeVisible();
      const axe = await new AxeBuilder({ page: guest }).analyze();
      expect(axe.violations).toEqual([]);
      expect(
        await guest.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await guest
        .getByRole("button", {
          name:
            service === "Zelle"
              ? "Preview bank handoff"
              : "Preview " + service + " handoff",
        })
        .click();
      await guest
        .getByRole("button", { name: "Finish without sending money" })
        .click();
      await expect(guest.getByText(/Your gift is unconfirmed/)).toBeVisible();
      expect(external).toEqual([]);
      const current = await (
        await page.request.get("/api/host/workspace")
      ).json();
      const gifts = current.gifts.filter(
        (g: { name: string }) => g.name === "Provider review " + service,
      );
      expect(gifts).toHaveLength(1);
      expect(gifts[0]).toMatchObject({
        status: "unconfirmed",
        service,
        amount: "25.50",
        alias: "Known nickname",
        previewOnly: true,
      });
      await page.goto("/workspace/events/" + event.id + "/gifts");
      await page.getByLabel("Find a gift").fill("Provider review " + service);
      await expect(page.locator(".gift-item")).toContainText("Unconfirmed");
      await expect(page.locator(".gift-item")).toContainText("Known nickname");
    } finally {
      await context.close();
    }
  }
});

test("the four public template examples and comparison fit a phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/how-it-works");
  await page.getByText("Explore card examples", { exact: true }).click();
  const grid = page.getByLabel("Card examples");
  await expect(grid.locator(".design-canvas[data-card-face=front]")).toHaveCount(4);
  for (const occasion of ["Wedding", "New baby", "Graduation", "Birthday"]) {
    const tile = grid.getByRole("button", { name: `Open ${occasion.toLowerCase()} card example` });
    await tile.click();
    const viewer = page.getByRole("dialog", { name: `${occasion} card` });
    await expect(viewer.locator(".card-viewer-layout")).toHaveAttribute("data-phase", "pages");
    await expect(viewer.locator(".design-canvas[data-card-face=insideRight]")).toBeVisible();
    await viewer.getByRole("button", { name: "Close", exact: true }).click();
    await expect(tile).toBeFocused();
  }
  await expect(page.getByText("Before: boxes to carry, shelves to fill.", { exact: true })).toBeVisible();
  await expect(page.getByText("After: every card in one private place.", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
});

test("public feedback is saved and appears in the private operator inbox", async ({
  page,
  browser,
}) => {
  await page.goto("/feedback");
  await page.getByRole("radio", { name: "4 out of 5" }).check();
  await page
    .getByLabel("What would you like to share?")
    .selectOption("Card designs");
  await page
    .getByLabel("Your feedback", { exact: true })
    .fill(
      "The wedding designs are lovely. A larger preview would help me choose.",
    );
  const audit = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(audit.violations).toEqual([]);
  await page
    .getByRole("button", { name: "Send feedback", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Thank you for helping us grow." }),
  ).toBeVisible();
  const context = await browser.newContext({
    baseURL: connectedBaseURL,
  });
  try {
    const operator = await context.newPage();
    await login(operator, "operator@digitalcardbox.test");
    await operator.goto("/admin/feedback");
    await expect(operator.locator(".feedback-message")).toContainText(
      "A larger preview would help me choose.",
    );
    await operator
      .getByRole("button", { name: "Mark reviewed", exact: true })
      .click();
    await operator.getByLabel("Review status").selectOption("reviewed");
    await expect(operator.locator(".feedback-message")).toContainText(
      "A larger preview would help me choose.",
    );
  } finally {
    await context.close();
  }
});
