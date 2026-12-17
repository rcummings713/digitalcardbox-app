const connectedBaseURL = `http://127.0.0.1:${process.env.DCB_CONNECTED_UI_PORT || "4175"}`;
import { cardTemplates as templates } from "../src/modules/media/catalog";
import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import jsQR from "jsqr";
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
) {
  await page.goto(url);
  await page
    .getByRole("link", { name: "Choose a card & leave a note" })
    .click();
  await page.getByLabel("A Little Star", { exact: true }).check();
  await expect(page.locator('.live-card img[src^="/gifs/"]')).toHaveCount(0);
  await page.getByLabel("Your name", { exact: true }).fill(name);
  await page.getByLabel("Your note", { exact: true }).fill(note);
  await page.getByRole("button", { name: "Add a GIF" }).click();
  await page.getByLabel("Find a little feeling").fill("universe");
  await expect(page.locator(".gif-grid>button")).toHaveCount(1);
  await page
    .getByRole("button", { name: "A universe of little stars", exact: true })
    .click();
  if (consent) await page.getByRole("checkbox", { name: /event book/ }).check();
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
test("host creates and publishes, separate guests send real cards, and the host curates both book styles", async ({
  page,
  browser,
}) => {
  await login(page);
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
      "The little moments will become your biggest memories.",
      true,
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
    await page.getByLabel("Find a card").fill("Guest Across Browsers");
    await expect(
      page.getByRole("heading", { name: "Guest Across Browsers", exact: true }),
    ).toBeVisible();
    await page.goto(eventBase + "/book");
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
    await page.getByLabel("Find a card").fill("Guest Across Browsers");
    await page.getByRole("button", { name: "Read & manage card" }).click();
    await page.getByRole("button", { name: "Hide from book" }).click();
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
test("public pages reflow on phones, keep exact About copy and Instagram, and preserve keyboard and reduced motion", async ({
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
      await expect(page.locator(".navigation-bar nav")).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const size = await page.evaluate(() => ({
        width: innerWidth,
        height: innerHeight,
        pageWidth: document.documentElement.scrollWidth,
        pageHeight: document.documentElement.scrollHeight,
      }));
      expect(size.pageWidth, route).toBeLessThanOrEqual(size.width);
      // Long-form content remains readable and may scroll on short screens.
      if (
        ![
          "/",
          "/cards",
          "/invitations",
          "/save-the-dates",
          "/how-it-works",
          "/privacy",
          "/terms",
        ].includes(route)
      )
        expect(size.pageHeight, route).toBeLessThanOrEqual(size.height);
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
  const exact =
    "The Digital Card box is a comprehensive digital event solutions platform that modernizes social celebrations by seamlessly integrating digital invitations, sentimental e-cards, and frictionless cash gifting into a unified web and mobile ecosystem. The platform empowers event hosts to design elegant e-invites and deploy venue-specific, custom QR codes that replace physical envelope boxes at weddings, baby showers, and milestone parties. Simultaneously, it provides guests with a secure, all-in-one portal to compose meaningful, permanently archived digital notes and directly execute secure monetary gifts. By bridging the emotional value of traditional greeting cards with the convenience of instant mobile payments, the company eliminates the logistical friction of ATMs, physical card shopping, and venue storage, offering a sustainable, highly secure, and digitally preserved gifting experience for the modern era.";
  await expect(page.locator(".about-verbatim")).toHaveText(exact);
  // Keep room for wider font metrics without clipping links or shrinking text.
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto("/contact");
  await expect(page.locator(".navigation-bar nav")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({
    content: ".public-shell .navigation-bar nav a { font-size: 9.2px; }",
  });
  const fallback = await page.evaluate(() => ({
    height: document.documentElement.scrollHeight,
    width: document.documentElement.scrollWidth,
    rows: new Set(
      [...document.querySelectorAll(".navigation-bar nav a")].map((a) =>
        Math.round(a.getBoundingClientRect().y),
      ),
    ).size,
  }));
  expect(fallback).toEqual({ height: 667, width: 375, rows: 1 });
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Skip to content" }),
  ).toBeFocused();
  await page
    .getByRole("button", { name: "Open the card", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Play GIF", exact: true }),
  ).toBeDisabled();
  await expect(page.locator('img[src$=".gif"]')).toHaveCount(0);
  await expect(
    page
      .locator('.card-carousel-slide[aria-hidden="false"]')
      .getByText("Hugs + Kisses,"),
  ).toBeVisible();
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
    await guest
      .getByLabel("Your name", { exact: true })
      .fill("Retry Without False Success");
    await guest
      .getByLabel("Your note", { exact: true })
      .fill("One little note, delivered only after confirmation.");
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

test("the home card opens once, pauses its GIF, and keeps manual controls available", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const control = page.getByRole("button", {
    name: "Close the card",
    exact: true,
  });
  await expect(control).toBeVisible();
  await expect(page.locator('img[src="/gifs/cosmic.gif"]')).toBeVisible();
  await expect(page.locator('img[src="/gifs/cosmic.gif"]')).toHaveCount(0, {
    timeout: 6000,
  });
  await control.click();
  await expect(
    page.getByRole("button", { name: "Open the card", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Open the baby card", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Close the card", exact: true }),
  ).toBeFocused();
  await expect(page.locator('img[src="/gifs/cosmic.gif"]')).toBeVisible();
  await page.getByRole("button", { name: "Pause GIF", exact: true }).click();
  await expect(page.locator('img[src="/gifs/cosmic.gif"]')).toHaveCount(0);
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

test("all four home cards open with matching GIFs and support carousel keyboard navigation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const gifs = ["cosmic", "rings", "sixteen", "graduate"];
  for (let index = 0; index < gifs.length; index++) {
    const slide = page.locator('.card-carousel-slide[aria-hidden="false"]');
    await expect(slide).toHaveAttribute(
      "aria-label",
      new RegExp(`^${index + 1} of 4`),
    );
    await expect(
      slide.locator(`img[src="/gifs/${gifs[index]}.gif"]`),
    ).toBeVisible();
    await slide.getByRole("button", { name: "Pause GIF", exact: true }).click();
    await expect(slide.locator('img[src$=".gif"]')).toHaveCount(0);
    if (index < 3)
      await page
        .getByRole("button", { name: "Next example card", exact: true })
        .click();
  }
  await page
    .getByLabel("Swipe or use arrow keys to browse example cards")
    .focus();
  await page.keyboard.press("ArrowLeft");
  await expect(
    page.locator('.card-carousel-slide[aria-hidden="false"]'),
  ).toHaveAttribute("aria-label", /^3 of 4/);
  await page
    .getByRole("button", { name: "View the card-box comparison at full size" })
    .click();
  await expect(page.getByRole("dialog")).toBeVisible();
  const image = page.getByRole("dialog").locator("img");
  expect(
    await image.evaluate(
      (element) => (element as HTMLImageElement).naturalWidth,
    ),
  ).toBe(1080);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
});

test("guest can browse the expanded templates and use the curated GIF store while AI awaits its private key", async ({
  page,
}) => {
  await login(page);
  await page.goto("/workspace/events/test-baby-shower/share");
  const invitation = await page
    .getByLabel("Guest invitation link")
    .inputValue();
  await page.goto(invitation + "/card");
  await expect(page.locator('input[name="design"]')).toHaveCount(
    templates.length,
  );
  await page
    .getByLabel(`Browse ${templates.length} designs`)
    .selectOption("Wedding");
  await page.getByLabel("Orchid Atelier", { exact: true }).check();
  await expect(page.locator(".live-card .card-orchid")).toBeVisible();
  await page
    .getByRole("button", { name: "Make a card with AI", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Create one card with AI" }),
  ).toBeDisabled();
  await expect(page.locator(".ai-card-composer")).toContainText(
    "AI artwork is temporarily unavailable",
  );
  await page.getByRole("button", { name: /^(Add|Change) a GIF/ }).click();
  await page.getByLabel("Find a little feeling").fill("wedding rings");
  await page
    .getByRole("button", { name: "Forever starts here", exact: true })
    .click();
  await expect(
    page.locator('.live-card img[src="/gifs/rings.gif"]'),
  ).toBeVisible();
  const audit = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(audit.violations).toEqual([]);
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

test("free animations can be searched, sent, kept in the host book, and exported with their actual bytes", async ({
  page,
  browser,
}) => {
  const { readFile } = await import("node:fs/promises");
  await login(page);
  await page.goto("/workspace/events/test-baby-shower/share");
  const invitation = await page
    .getByLabel("Guest invitation link")
    .inputValue();
  const context = await browser.newContext({
    baseURL: connectedBaseURL,
    viewport: { width: 375, height: 812 },
  });
  const external: string[] = [];
  context.on("request", (request) => {
    if (
      request.url().startsWith("http") &&
      new URL(request.url()).origin !== connectedBaseURL
    )
      external.push(request.url());
  });
  try {
    const guest = await context.newPage();
    await guest.goto(invitation + "/card");
    await guest
      .getByLabel("Your name", { exact: true })
      .fill("Noto Keepsake Guest");
    await guest
      .getByLabel("Your note", { exact: true })
      .fill(
        "A freely licensed little animation, kept with these words for years to come.",
      );
    await guest.getByRole("button", { name: "Add a GIF" }).click();
    await expect(guest.locator(".gif-library-heading")).toContainText("144");
    await expect(guest.locator(".gif-grid>button")).toHaveCount(24);
    await guest.getByRole("button", { name: "Next GIFs", exact: true }).click();
    await expect(guest.locator(".gif-results-count")).toContainText(
      "Page 2 of 6",
    );
    await guest.getByLabel("Find a little feeling").fill("heart face");
    await guest
      .getByRole("button", { name: "Heart Face", exact: true })
      .click();
    await expect(
      guest.locator('.live-card img[src="/gifs/noto/1f970.webp"]'),
    ).toBeVisible();
    await expect(guest.locator(".live-card .gif-credit")).toContainText(
      "CC BY 4.0",
    );
    const axe = await new AxeBuilder({ page: guest })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(axe.violations).toEqual([]);
    await guest.getByRole("button", { name: "Pause GIF", exact: true }).click();
    await expect(
      guest.locator('.live-card img[src="/gifs/noto/1f970.png"]'),
    ).toBeVisible();
    await guest.getByRole("checkbox", { name: /event book/ }).check();
    await guest.getByRole("button", { name: "Review my card" }).click();
    await guest.getByRole("button", { name: "Send my card" }).click();
    await expect(
      guest
        .getByRole("heading", { name: "Your words have a home." })
        .or(guest.getByRole("link", { name: "Skip gift and finish" })),
    ).toBeVisible();
    if (
      await guest
        .getByRole("link", { name: "Skip gift and finish" })
        .isVisible()
    )
      await guest.getByRole("link", { name: "Skip gift and finish" }).click();
    await guest.emulateMedia({ reducedMotion: "reduce" });
    await guest.reload();
    await expect(
      guest.locator('img[src="/gifs/noto/1f970.png"]'),
    ).toBeVisible();
    expect(external).toEqual([]);
    await page.goto("/workspace/events/test-baby-shower/cards");
    await page.getByLabel("Find a card").fill("Noto Keepsake Guest");
    await expect(
      page.locator('.inbox-item img[src="/gifs/noto/1f970.png"]'),
    ).toBeVisible();
    await expect(page.locator(".inbox-item .gif-credit")).toContainText(
      "Google Fonts",
    );
    await page.route("**/gifs/noto/1f970.webp", (route) =>
      route.fulfill({ status: 503, body: "Unavailable" }),
    );
    const incomplete: string[] = [];
    page.on("download", (download) =>
      incomplete.push(download.suggestedFilename()),
    );
    await page
      .getByRole("button", { name: "Export cards ↓", exact: true })
      .click();
    await expect(page.getByRole("alert")).toContainText("could not be saved");
    expect(incomplete).toEqual([]);
    await page.unroute("**/gifs/noto/1f970.webp");
    const pending = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "Export cards ↓", exact: true })
      .click();
    const download = await pending;
    const saved = JSON.parse(await readFile((await download.path())!, "utf8"));
    expect(
      saved.cards.some(
        (card: { gif: string; name: string }) =>
          card.gif === "noto-1f970" && card.name === "Noto Keepsake Guest",
      ),
    ).toBe(true);
    const asset = saved.animations.find(
      (animation: { id: string }) => animation.id === "noto-1f970",
    );
    expect(asset.license).toBe("CC BY 4.0");
    expect(asset.animation).toMatch(/^data:image\/webp;base64,/);
    expect(
      Buffer.from(asset.animation.split(",")[1], "base64")
        .subarray(0, 4)
        .toString(),
    ).toBe("RIFF");
    await page.goto("/workspace/events/test-baby-shower/book");
    await page
      .getByRole("button", { name: "The Editorial", exact: true })
      .click();
    for (
      let n = 0;
      n < 10 &&
      (await page
        .locator('.book-sticker[src="/gifs/noto/1f970.png"]')
        .count()) === 0;
      n++
    )
      await page.getByRole("button", { name: "Next →", exact: true }).click();
    await expect(
      page.locator('.book-sticker[src="/gifs/noto/1f970.png"]'),
    ).toBeVisible();
    await expect(page.locator(".book-page .gif-credit")).toContainText(
      "CC BY 4.0",
    );
    const bookPending = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "Save book with animations ↓", exact: true })
      .click();
    const book = JSON.parse(
      await readFile((await (await bookPending).path())!, "utf8"),
    );
    expect(
      book.animations.some(
        (animation: { id: string }) => animation.id === "noto-1f970",
      ),
    ).toBe(true);
  } finally {
    await context.close();
  }
});
