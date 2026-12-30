import { readFile } from "node:fs/promises";
import { unzipSync } from "fflate";
import { controlRowReport } from "./helpers/layout-checks";
import { decodeSign } from "./helpers/sign";
import { seedHostSession } from "./helpers/host-session";
const connectedBaseURL = `http://127.0.0.1:${process.env.DCB_CONNECTED_UI_PORT || "4175"}`;
import { test, expect } from "@playwright/test";
import type { Browser, Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
async function login(page: Page, email = "host@digitalcardbox.test") {
  await page.goto("/workspace");
  await page.getByLabel("Email address", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("CardBoxReview!2026");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "My Card Boxes",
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
test("workspace polling recovers from background failures without an action banner", async ({ page }) => {
  await seedHostSession(page.context());
  await page.goto("/workspace");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("My Card Boxes");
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
  await expect(page.getByRole("heading", { level: 1 })).toContainText("My Card Boxes");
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
  await seedHostSession(page.context());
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
async function verifyOptionalGiftSetup(page: Page, browser: Browser) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace/new");
  await page.getByLabel("Card box title").fill("Gift setup fixture");
  await page.getByLabel("Host name or names").fill("Gift Setup Host");
  await page.getByLabel("Event date").fill(new Date().toISOString().slice(0, 10));
  await page.getByRole("checkbox", { name: /Set up optional gifts/ }).check();
  await page.getByRole("button", { name: "Create card box", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Set up gift services" })).toBeVisible();
  await page.getByRole("link", { name: "Continue", exact: true }).click();
  await page.getByRole("button", { name: "Publish card box" }).click();
  await expect(page).toHaveURL(/\/share$/);

  const workspace = await (await page.request.get("/api/host/workspace")).json();
  const event = workspace.events.find((item: { title: string }) => item.title === "Gift setup fixture");
  const guestContext = await browser.newContext({ baseURL: connectedBaseURL });
  try {
    const guest = await guestContext.newPage();
    const invite = "/g/" + event.token;
    await guest.goto(invite);
    await expect(guest.getByRole("link", { name: "Write your card" })).toBeVisible();
    await expect(guest.getByRole("link", { name: "Leave an optional gift" })).toHaveCount(0);

    await page.goto(`/workspace/events/${event.id}/overview`);
    await page.getByRole("link", { name: "Set up gift services" }).click();
    const routes = [
      ["Cash App", "Cash App $Cashtag", "$DcbGiftFixture"],
      ["Venmo", "Venmo @username", "@dcb_gift_fixture"],
      ["Zelle", "Zelle email or U.S. mobile number", "gift@example.test"],
      ["PayPal", "PayPal.Me handle (letters and numbers only)", "DcbGiftFixture"],
    ] as const;

    for (const [service, label, identifier] of routes) {
      await page.getByText(service + " settings", { exact: true }).click();
      const form = page.locator(".destination-form").filter({
        has: page.getByRole("heading", { name: service, exact: true }),
      });
      await form.getByLabel(label, { exact: true }).fill(identifier);
      await form.getByLabel("Enter it again", { exact: true }).fill(identifier);
      await form.getByLabel(/I checked this exact recipient/).check();
      await form.getByRole("button", { name: "Save & confirm service" }).click();
      await expect(form).toContainText("Host confirmed");
      if (service === "Cash App") {
        await guest.goto(invite + "/gift");
        await expect(guest.getByRole("button", { name: "Cash App", exact: true })).toBeVisible();
        await expect(guest.getByRole("button", { name: "Venmo", exact: true })).toHaveCount(0);
      }
    }

    await guest.reload();
    for (const [service, , identifier] of routes) {
      await guest.getByRole("button", { name: service, exact: true }).click();
      await expect(guest.getByText(identifier, { exact: true })).toBeVisible();
    }

    const cashApp = page.locator(".destination-form").filter({
      has: page.getByRole("heading", { name: "Cash App", exact: true }),
    });
    await cashApp.getByRole("button", { name: "Pause service" }).click();
    await expect(cashApp.getByText("Paused", { exact: true })).toBeVisible();
    await guest.reload();
    await expect(guest.getByRole("button", { name: "Cash App", exact: true })).toHaveCount(0);
    for (const [service] of routes.slice(1)) {
      await expect(guest.getByRole("button", { name: service, exact: true })).toBeVisible();
    }
  } finally {
    await guestContext.close();
  }
}

test("Guests see only services explicitly enabled through optional gift setup", async ({page, browser}) => {
  await login(page);
  await verifyOptionalGiftSetup(page, browser);
});

test("host creates and publishes, separate guests send real cards, and the host curates both book styles", async ({
  page,
  browser,
}) => {
  await login(page);
  await page.setViewportSize({ width: 390, height: 844 });
  expect((await page.locator("header.site-header").boundingBox())?.height).toBeLessThanOrEqual(64);
  await page.setViewportSize({ width: 1440, height: 900 });
  const longNote = "The little moments will become your biggest memories. ".repeat(12).slice(0, 600);
  await page
    .getByRole("link", { name: "Create a card box", exact: true })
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
  const decoded = await decodeSign(page.getByAltText("QR code for this event’s guest link"), 1500, 2100);
  expect(decoded).toBe(invitation);
  await page.getByRole("link", { name: "Customize QR sign" }).click();
  await expect(page.getByLabel("QR destination")).toHaveValue(invitation);
  await expect(page.getByLabel("Event Title")).toHaveValue("Our end-to-end little star");
  await page.getByLabel("Event Title").fill("Only on the table sign");
  expect(await decodeSign(page.getByAltText("QR code for your private card box"), 1500, 2100)).toBe(invitation);
  const backToShare = page.locator(".qr-intro").getByRole("link", { name: "Back to Invite & share" });
  await expect(backToShare).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await backToShare.click();
  await expect(page).toHaveURL(eventBase + "/share");
  await expect(page.locator(".share-sign")).toContainText("Only on the table sign");
  await expect(page.getByLabel("Guest invitation link")).toHaveValue(invitation);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("link", { name: "Customize QR sign" }).click();
  await page.getByRole("region", { name: "Live QR Sign Preview" })
    .getByRole("link", { name: "Back to Invite & share" }).click();
  await expect(page.getByLabel("Guest invitation link")).toHaveValue(invitation);
  await expect(page.locator(".share-sign")).toContainText("Only on the table sign");
  await page.goto(eventBase + "/overview");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Our end-to-end little star");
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
    await page.goto("/workspace/card-boxes");
    await page.getByRole("searchbox").fill("Private Guest Only");
    await expect(page.locator(".organizer-card")).toHaveCount(1);
    await page.locator(".organizer-card").click();
    await expect(page.locator("#vault-reader")).toContainText("For the host’s eyes alone.");
    await privateGuest.goto("/workspace/card-boxes");
    await expect(privateGuest.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
    await expect(privateGuest.locator(".organizer-card")).toHaveCount(0);
    await expect(privateGuest.locator("main")).not.toContainText("Private Guest Only");
    await page.getByRole("link", { name: "Manage event cards" }).click();
    await expect(page).toHaveURL(eventBase + "/cards");
    await page.getByLabel("Find a card").fill("Guest Across Browsers");
    await expect(
      page.getByRole("heading", { name: "Guest Across Browsers", exact: true }),
    ).toBeVisible();
    const vaultNote = page.locator(".card-inside-message p");
    for (const [width, height] of [[1440, 900], [390, 844]]) {
      await page.setViewportSize({ width, height });
      await expect(vaultNote).toBeVisible();
      expect(await vaultNote.textContent()).toBe(longNote);
      expect(await vaultNote.evaluate(element => element.scrollHeight <= element.clientHeight && element.scrollWidth <= element.clientWidth)).toBe(true);
    }
    await page.goto(eventBase + "/book");
    await page.getByRole("button", { name: "Open the box" }).click();
    await expect(page.getByRole("button", { name: "Open card from Private Guest Only" })).toBeVisible();
    const favourite = page.getByRole("button", { name: "Favorite card from Guest Across Browsers" });
    const thanked = page.getByRole("button", { name: "Thanked Guest Across Browsers" });
    await favourite.click();
    await expect(favourite).toHaveAttribute("aria-pressed", "true");
    await thanked.click();
    await expect(thanked).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Open card from Guest Across Browsers" }).click();
    await expect(page.getByRole("dialog")).toContainText("Jamie and Morgan");
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByText("1 of 2 opened")).toBeVisible();
    await page.getByRole("button", { name: "Return to book" }).click();
    await page.getByRole("button", { name: /Next/ }).click();
    await expect(page.locator(".keepsake-book-stage .card3d-face[aria-hidden=false] blockquote")).toContainText(longNote.trim());
    await page.getByRole("button", { name: "The Collage", exact: true }).click();
    for (const [width, height] of [[390, 844], [1440, 900]]) {
      await page.setViewportSize({ width, height });
      const bookNote = page.locator(".keepsake-book-stage .card3d-face[aria-hidden=false] .card-inside-message p");
      await expect(bookNote).toBeVisible();
      expect(await bookNote.textContent()).toBe(longNote);
      expect(await bookNote.evaluate(element => element.scrollHeight <= element.clientHeight && element.scrollWidth <= element.clientWidth)).toBe(true);
    }
    await page.getByRole("button", { name: "Read as text" }).click();
    await expect(page.locator(".book-transcript")).toContainText(
      "Guest Across Browsers",
    );
    await expect(page.locator(".book-transcript")).not.toContainText(
      "Private Guest Only",
    );
    await page
      .getByRole("button", { name: "The Collage", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "The Collage", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await page.reload();
    await expect(
      page.getByRole("button", { name: "The Collage", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await page
      .getByRole("button", { name: "The Editorial", exact: true })
      .click();
    await page.goto(eventBase + "/cards");
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(page.getByRole("searchbox", { name: "Find a card" })).toBeVisible();
    expect(await controlRowReport(page, ".vault-toolbar")).toEqual([]);
    await page.setViewportSize({ width: 390, height: 844 });
    const download = page.getByLabel("Download", { exact: true });
    await download.click();
    const csvReady = page.waitForEvent("download");
    await page.getByRole("button", { name: "Thank-you list (CSV)", exact: true }).click();
    const csv = await csvReady;
    expect(await readFile((await csv.path())!, "utf8")).toContain("Guest Across Browsers");
    const archiveReady = page.waitForEvent("download", { timeout: 25000 });
    await page.getByRole("button", { name: "Cards and animations (JSON)", exact: true }).click();
    const archive = await archiveReady;
    expect(await readFile((await archive.path())!, "utf8")).toContain("Guest Across Browsers");
    const zipReady = page.waitForEvent("download", { timeout: 25000 });
    await page.getByRole("button", { name: "Card images (ZIP)", exact: true }).click();
    const zip = await zipReady;
    const files = unzipSync(await readFile((await zip.path())!));
    expect(Object.keys(files).filter(name => name.includes("Guest-Across-Browsers"))).toHaveLength(4);
    expect(Object.values(files).every(bytes => bytes[0] === 137 && bytes[1] === 80)).toBe(true);
    await download.click();
    await page.getByRole("searchbox", { name: "Find a card" }).fill("Guest Across Browsers");
    await page.getByRole("button", { name: "Gallery", exact: true }).click();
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
    await page.getByRole("button", { name: "Select", exact: true }).click();
    await tile.getByRole("button", { name: "Select card from Guest Across Browsers" }).click();
    await page.getByRole("button", { name: "Restore", exact: true }).click();
    await expect(page.locator(".toast-region")).toContainText("restored where guests agreed");
    await page.getByRole("button", { name: "Done", exact: true }).click();
    await expect(tile.getByText("Host only", { exact: true })).toHaveCount(0);
    await tile.getByRole("button", { name: "Open card from Guest Across Browsers" }).click();
    await page.getByRole("button", { name: "Write a thank-you card", exact: true }).click();
    await expect(page).toHaveURL(connectedBaseURL + "/send?from=thank-you");
    await page.getByRole("button", { name: "Create blank", exact: true }).click();
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(page.getByLabel("Recipient’s name", { exact: true })).toHaveValue("Guest Across Browsers");
    await page.goto(eventBase + "/cards");
    await page.getByLabel("Find a card").fill("Guest Across Browsers");
    await page.getByRole("button", { name: "Read & manage card" }).click();
    await page.getByRole("button", { name: "Keep out of the book" }).click();
    await expect(
      page.locator(".inbox-item .badge").filter({ hasText: /^Hidden$/ }),
    ).toBeVisible();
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
      "My Card Boxes",
    );
    await operator.goto(connectedBaseURL + "/admin/features");
    await expect(
      operator.getByRole("switch", { name: "External gift choices" }),
    ).toBeEnabled();
    await operator
      .getByRole("switch", { name: "Legacy card media", exact: true })
      .click();
    await expect(
      operator.getByRole("switch", { name: "Legacy card media", exact: true }),
    ).toHaveAttribute("aria-checked", "false");
    await operator
      .getByRole("switch", { name: "Legacy card media", exact: true })
      .click();
    await expect(
      operator.getByRole("switch", { name: "Legacy card media", exact: true }),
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
      "/table-qr",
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
      await expect(page.getByRole("button", { name: "More", exact: true })).toBeVisible();
      await expect(page.getByRole("heading", {level: 1}).first()).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const size = await page.evaluate(() => ({
        width: innerWidth,
        height: innerHeight,
        pageWidth: document.documentElement.scrollWidth,
        pageHeight: document.documentElement.scrollHeight,
      }));
      expect(size.pageWidth, route).toBeLessThanOrEqual(size.width);
      if (route === "/") expect(size.pageHeight).toBeGreaterThan(size.height);
      for (const content of await page.locator(".home-board,.studio-board").all())
        await expect(content).toHaveCSS("transform", "none");
      const footer = page.getByRole("contentinfo");
      await expect(footer.locator('a[href="https://www.instagram.com/thedigitalcardbox/"]')).toBeVisible();
      await footer.scrollIntoViewIfNeeded();
      await expect(footer).toBeInViewport({ ratio: 0.99 });
      await expect(footer.getByRole("link", { name: "Accessibility" })).toHaveAttribute("href", "/accessibility");
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      const audit = () => new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze();
      const report = await audit();
      expect(report.violations, route).toEqual([]);
    }
  }
  const aboutLink = page.getByRole("contentinfo").getByRole("link", { name: "About The Digital Card Box", exact: true });
  await aboutLink.click();
  await expect(page).toHaveURL(/\/about$/);
  const aboutHeading = page.getByRole("heading", { level: 1, name: "The Digital Card Box", exact: true });
  await expect(aboutHeading).toBeInViewport();
  await aboutLink.click();
  await expect(aboutHeading).toBeInViewport();
  await expect(page.getByText("Celebrating together, made simple.")).toBeVisible();
  const aboutStory = page.locator(".about-story");
  await expect(aboutStory.getByRole("heading", { name: "Why We Built It" })).toBeVisible();
  await expect(aboutStory.getByRole("heading", { name: "How It’s Different" })).toBeVisible();
  await expect(aboutStory.getByRole("listitem")).toHaveCount(3);
  await expect(aboutStory.getByText(/private card box after the event/)).toBeVisible();
  await expect(aboutStory.getByText(/Any transfer takes place in the chosen payment service/)).toBeVisible();
  const menu = page.getByRole("button", { name: "More", exact: true });
  await menu.click();
  await expect(page.getByRole("dialog", { name: "Site navigation" }).getByRole("link", { name: "Pricing" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Skip to content" }),
  ).toBeFocused();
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
      await expect(guest.getByRole("link", { name: /Cash App website/ })).toHaveCount(0);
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

test("host previews suggested covers and saves a private upload for guests", async ({ page, browser }, info) => {
  await seedHostSession(page.context());
  await page.goto("/workspace/new");
  const picker = page.getByRole("group", { name: "Choose a cover photo" });
  const preview = picker.getByAltText("Selected cover preview");
  const occasion = page.getByLabel("Occasion", { exact: true });
  const uploads: string[] = [];
  page.on("request", req => { if (req.url().endsWith("/api/studio/photos")) uploads.push(req.method()); });
  await expect(picker.getByRole("radio", { name: "Wedding table" })).toBeChecked();
  await occasion.selectOption("Housewarming");
  await expect(picker.getByRole("radio")).toHaveCount(3);
  await expect(preview).toHaveAttribute("src", "/images/occasion-housewarming.webp");
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await picker.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await picker.screenshot({ path: info.outputPath("cover-" + width + ".png") });
  }
  const report = await new AxeBuilder({ page }).include(".cover-picker").analyze();
  expect(report.violations).toEqual([]);
  await picker.getByRole("radio", { name: "New keys" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(picker.getByRole("radio", { name: "Garden gift" })).toBeChecked();
  await expect(preview).toHaveAttribute("src", "/images/occasion-retirement.webp");
  await occasion.selectOption("Graduation");
  await expect(picker.getByRole("radio", { name: "Cap & diploma" })).toBeVisible();
  await expect(picker.getByRole("radio", { name: "Garden gift" })).toBeChecked();
  await picker.getByRole("button", { name: "All photos" }).click();
  await expect(picker.getByRole("radio")).toHaveCount(14);
  await picker.getByText("Soft blooms").click();
  await picker.getByRole("button", { name: "Show fewer" }).click();
  await expect(preview).toHaveAttribute("src", "/images/flowers.jpg");

  const file = picker.locator('input[type="file"]');
  await file.setInputFiles({ name: "wrong.svg", mimeType: "image/svg+xml", buffer: Buffer.from("<svg/>") });
  await expect(picker.getByRole("alert")).toContainText("JPG, PNG or WebP");
  await expect(preview).toHaveAttribute("src", "/images/flowers.jpg");
  await file.setInputFiles("public/images/occasion-housewarming.webp");
  await expect(picker.getByRole("radio", { name: "Your photo" })).toBeChecked();
  await expect(preview).toHaveAttribute("src", /^data:image\/webp;base64,/);
  await occasion.selectOption("Housewarming");
  await page.getByLabel("Card box title").fill("New home vibes");
  await page.getByLabel("Host name or names").fill("Test host");
  await page.getByLabel("Event date", { exact: true }).fill(new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
  expect(uploads).toHaveLength(0);
  await page.route("**/api/studio/photos", route => route.fulfill({
    status: 503, json: { error: { message: "Upload interrupted. Try again." } },
  }), { times: 1 });
  await page.getByRole("button", { name: "Create card box", exact: true }).click();
  await expect(picker.getByRole("alert")).toContainText("Upload interrupted");
  await expect(picker.getByRole("radio", { name: "Your photo" })).toBeChecked();
  await expect(page.getByLabel("Card box title")).toHaveValue("New home vibes");
  await page.getByRole("button", { name: "Create card box", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("New home vibes");
  expect(uploads).toEqual(["POST", "POST"]);
  const base = page.url().replace(/\/overview$/, "");
  await page.goto(base + "/share");
  await page.getByRole("button", { name: "Publish guest link" }).click();
  const url = await page.getByLabel("Guest invitation link").inputValue();
  const guest = await browser.newPage({ viewport: { width: 390, height: 844 } });
  try {
    await guest.goto(url);
    const image = guest.locator(".invitation-image img");
    await expect(image).toHaveAttribute("src", /\/studio-art\//);
    await expect.poll(() => image.evaluate(el => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    await page.goto("/workspace");
    const tile = page.locator(".event-tile", { hasText: "New home vibes" }).locator("img");
    await expect(tile).toHaveAttribute("src", /^\/api\/host\/studio-art\//);
    const savedCover = await tile.getAttribute("src");
    await page.goto("/workspace/card-boxes");
    await page.getByRole("link", { name: /^All boxes/ }).click();
    await expect(tile).toHaveAttribute("src", savedCover!);
    await expect.poll(() => tile.evaluate(el => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    await page.goto(base + "/edit");
    await expect(picker.getByRole("radio", { name: "Saved photo" })).toBeChecked();
    await picker.getByText("New keys").click();
    await page.getByRole("button", { name: "Save event details" }).click();
    await expect(page).toHaveURL(base + "/overview");
    await guest.reload();
    await expect(image).toHaveAttribute("src", "/images/occasion-housewarming.webp");
  } finally {
    await guest.close();
  }
});

test("account-free setup previews a cover without uploading and the library works when uploads are paused", async ({ page }) => {
  let enabled = true;
  let sent = false;
  page.on("request", req => { if (req.url().endsWith("/api/studio/photos")) sent = true; });
  await page.route("**/api/session", async route => {
    const response = await route.fetch();
    const json = await response.json();
    json.configuration.reviewSessions = true;
    json.configuration.billing.payToKeep = true;
    json.configuration.studioUploads = enabled;
    await route.fulfill({ response, json });
  });
  async function start() {
    await page.goto("/start");
    await page.getByRole("button", { name: "Birthday", exact: true }).click();
    await page.getByLabel("Host name or names").fill("Guest preview");
    await page.getByRole("button", { name: "Continue", exact: true }).click();
  }
  await start();
  const preview = page.getByLabel("Guest landing preview").locator("img");
  await expect(preview).toHaveAttribute("src", "/images/occasion-birthday.webp");
  const picker = page.getByRole("group", { name: "Choose a cover photo" });
  await picker.locator('input[type="file"]').setInputFiles("public/images/flowers.jpg");
  await expect(preview).toHaveAttribute("src", /^data:image\/webp;base64,/);
  await page.getByRole("link", { name: "Cancel", exact: true }).click();
  expect(sent).toBe(false);
  enabled = false;
  await start();
  await expect(picker.locator('input[type="file"]')).toHaveCount(0);
  await picker.getByRole("radio", { name: "Balloons" }).check();
  await expect(preview).toHaveAttribute("src", "/images/occasion-party.webp");
});

test("opening a new card box during a slow review login keeps the form open", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/session", async route => {
    const response = await route.fetch();
    const session = await response.json();
    session.configuration.hosted = true;
    session.configuration.reviewSessions = true;
    await route.fulfill({ response, json: session });
  });
  await page.route("**/api/review/session", async route => {
    await seedHostSession(page.context());
    const session = await page.request.get("/api/session");
    await route.fulfill({ response: session });
  });
  let release!: () => void;
  const paused = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/host/workspace", async route => {
    await paused;
    await route.continue();
  });
  await page.goto("/workspace");
  await page.getByRole("button", { name: "Continue without signing in" }).click();
  const title = page.getByLabel("Card box title");
  try {
    await page.getByRole("link", { name: "Create a card box", exact: true }).click();
    await title.fill("My first card box");
  } finally {
    release();
  }
  await expect(page.getByRole("button", { name: "Create card box", exact: true })).toBeEnabled();
  await expect(page).toHaveURL(/\/workspace\/new$/);
  await expect(title).toHaveValue("My first card box");
});
