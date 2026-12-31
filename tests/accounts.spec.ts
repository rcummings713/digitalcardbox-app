import { createDesign } from "../src/modules/design/contracts";
import { seedHostSession } from "./helpers/host-session";
import { spacingReport } from "./helpers/layout-checks";
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { DatabaseSync } from "node:sqlite";
import { createHash, randomBytes } from "node:crypto";
import jsQR from "jsqr";

test("DEV Studio authenticator QR code uses the product name for the account", async ({ page, context }) => {
  await seedHostSession(context);
  await page.route("**/api/session", async (route) => {
    const response = await route.fetch();
    const session = await response.json();
    await route.fulfill({ json: { ...session, account: { ...session.account, adminRole: "studio-admin" } } });
  });
  const secret = "JBSWY3DPEHPK3PXP";
  await page.route("**/api/admin/mfa", (route) => route.fulfill({
    json: route.request().method() === "POST"
      ? { factorId: "fixture-factor", secret }
      : { role: "studio-admin", verified: false, factors: [] },
  }));

  await page.goto("/admin");
  await page.getByRole("button", { name: "Set up an authenticator" }).click();
  const qr = page.getByAltText("Authenticator setup for DEV Studio");
  await expect(qr).toBeVisible();
  const pixels = await qr.evaluate(async (image: HTMLImageElement) => {
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 220;
    const drawing = canvas.getContext("2d")!;
    drawing.drawImage(image, 0, 0);
    return Array.from(drawing.getImageData(0, 0, 220, 220).data);
  });
  const decoded = jsQR(new Uint8ClampedArray(pixels), 220, 220)?.data;
  expect(decoded).toBe(`otpauth://totp/TheDigitalCardBox%20DEV:TheDigitalCardBox?issuer=TheDigitalCardBox%20DEV&secret=${secret}`);
  await page.getByText("Enter the setup key manually").click();
  await expect(page.getByText("Add a time-based account named TheDigitalCardBox.", { exact: true })).toBeVisible();
});

// Presentation fixtures only. auth.test.mjs verifies the real backend's managed
// credentials, cookies, identity scope, PKCE, recovery and revocation handling.
test("mobile account creation, confirmed login, provider cancellation and recovery have usable customer screens", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let signedIn = false,
    submitted: Record<string, string> | undefined;
  await page.route("**/api/session", async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    const response = await route.fetch(),
      value = await response.json();
    await route.fulfill({
      json: {
        ...value,
        account: signedIn
          ? {
              id: "customer-fixture",
              name: "Alex",
              email: "alex@example.invalid",
              role: "host",
              registered: true,
            }
          : null,
        csrfToken: signedIn ? "browser-fixture-csrf" : null,
        configuration: {
          ...value.configuration,
          hosted: true,
          reviewSessions: false,
          auth: { configured: true, email: true, google: true, apple: false },
        },
      },
    });
  });
  await page.route("**/api/host/workspace", (route) =>
    route.fulfill({
      json: {
        version: 1,
        events: [],
        entries: [],
        gifts: [],
        audit: [],
        flags: {
          gifts: true,
          gifs: true,
          assistance: true,
          books: true,
          newEvents: true,
        },
        profile: {
          name: "Alex",
          email: "alex@example.invalid",
          reducedMotion: false,
        },
      },
    }),
  );
  await page.route("**/api/auth/register", async (route) => {
    submitted = route.request().postDataJSON();
    await route.fulfill({
      json: {
        message: "Check your email to confirm your account, then sign in.",
      },
    });
  });
  await page.route("**/api/auth/login", async (route) => {
    signedIn = true;
    await route.fulfill({ json: { account: { id: "customer-fixture" } } });
  });
  await page.goto("/auth/register");
  await expect(
    page.getByRole("button", { name: "Continue with Apple", exact: true }),
  ).toHaveCount(0);
  for (const provider of ["Google"]) {
    const button = page.getByRole("button", {
      name: `Continue with ${provider}`,
      exact: true,
    });
    const icon = button.locator("img[aria-hidden=true]");
    await expect(icon).toBeVisible();
    await expect.poll(() => icon.evaluate((image: HTMLImageElement) =>
      image.complete && image.naturalWidth > 0,
    )).toBe(true);
    expect(await button.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  let oauthRequest: Record<string, string> | undefined;
  await page.route("**/api/auth/oauth", async (route) => {
    oauthRequest = route.request().postDataJSON();
    await route.fulfill({ status: 503, json: { error: {
      code: "provider_unavailable", message: "Please try sign-in again.",
    } } });
  });
  await page.getByRole("button", { name: "Continue with Google", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toHaveText("Please try sign-in again.");
  expect(oauthRequest).toEqual({ provider: "google", returnTo: "/workspace" });
  await expect(page.getByRole("button", { name: "Continue with Google", exact: true })).toBeEnabled();
  await page.getByLabel("Your name", { exact: true }).fill("Alex");
  await page
    .getByLabel("Email address", { exact: true })
    .fill("alex@example.invalid");
  await page.getByLabel(/^Password/).fill("Browser fixture password!");
  await page
    .getByRole("button", { name: "Create my account", exact: true })
    .click();
  await expect(
    page.locator(".managed-account-panel").getByRole("status"),
  ).toContainText("Check your email");
  expect(submitted?.name).toBe("Alex");
  expect(
    await page.evaluate(() =>
      JSON.stringify({ ...localStorage, ...sessionStorage }),
    ),
  ).not.toContain("Browser fixture password!");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page
    .getByRole("button", { name: "I already have an account", exact: true })
    .click();
  await page
    .getByLabel("Password", { exact: true })
    .fill("Browser fixture password!");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/workspace$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("My Card Boxes");
  await expect(page.getByRole("heading", { name: "Create your first card box" })).toBeVisible();
  await page.getByRole("link", { name: "Inbox 0" }).click();
  await expect(page.getByText("Cards from your events will appear here.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Create a card box" })).toHaveAttribute("href", "/workspace/new");
  await page.getByRole("button", { name: "Account menu for Alex" }).click();
  await expect(page.getByRole("navigation", { name: "Your account" }).getByRole("link", { name: "Account & settings" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.goto("/auth/callback?error=access_denied");
  await expect(page.getByRole("alert")).toContainText("cancelled");
  expect(new URL(page.url()).search).toBe("");
  await page.goto("/auth/recover?token_hash=" + "a".repeat(40));
  await expect(page.getByLabel("New password", { exact: true })).toBeVisible();
  expect(new URL(page.url()).search).toBe("");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("stale destination edits preserve the form through password confirmation, cancellation and one authorized retry", async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seedHostSession(context, "2000-01-01T00:00:00Z");
  await page.goto("/workspace");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("My Card Boxes");
  await page.goto("/workspace/events/test-baby-shower/settings");
  await page.getByText("PayPal settings", { exact: true }).click();
  const form = page.locator(".destination-form").filter({
    has: page.getByRole("heading", { name: "PayPal", exact: true }),
  });
  await form.getByLabel("Recipient shown in the service", { exact: true }).fill("Synthetic reauthentication host");
  await form.getByLabel("PayPal.Me handle (letters and numbers only)", { exact: true }).fill("SyntheticReauth42");
  await form.getByLabel("Enter it again", { exact: true }).fill("SyntheticReauth42");
  await form.getByLabel(/I checked this exact recipient/).check();
  const originalCookie = (await context.cookies()).find((cookie) => cookie.name === "dcb_host")!;
  expect(originalCookie).toBeTruthy();
  const save = form.getByRole("button", { name: "Save & confirm service", exact: true });
  await save.click();
  const dialog = page.getByRole("dialog", { name: "Confirm it’s you." });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("host@digitalcardbox.test");
  await dialog.getByLabel("Current password", { exact: true }).fill("Incorrect password");
  expect((await spacingReport(page, "dialog.sign-in-panel")).gaps).toEqual([]);
  await dialog.getByRole("button", { name: "Confirm password", exact: true }).click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await expect(dialog.getByLabel("Current password", { exact: true })).toHaveValue("");
  await expect(form.getByLabel("Recipient shown in the service", { exact: true })).toHaveValue("Synthetic reauthentication host");
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(save).toBeEnabled();
  await save.click();
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Current password", { exact: true }).fill("CardBoxReview!2026");
  await dialog.getByRole("button", { name: "Confirm password", exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(form).toContainText("Host confirmed");
  expect((await context.cookies()).find((cookie) => cookie.name === "dcb_host")!.value).toBe(originalCookie.value);
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toContain("Incorrect password");
});

for (const provider of ["google", "apple"] as const) {
  test(`${provider} confirmation keeps the form and retries the protected action without a password`, async ({ page, context }, testInfo) => {
    const token = await seedHostSession(context, "2000-01-01T00:00:00Z");
    const state = randomBytes(32).toString("base64url");
    let confirmations = 0;
    let reject = true;
    let cancelProvider = true;
    await page.route("**/api/auth/reauthenticate", (route) => route.fulfill({ json: { method: provider } }));
    await page.route("**/api/auth/reauthenticate/oauth", (route) => route.fulfill({ json: { state, url: "https://auth.fixture.invalid/auth/v1/authorize" } }));
    await page.route("**/api/auth/reauthenticate/cancel", (route) => route.fulfill({ json: { cancelled: true } }));
    await page.route("**/api/auth/reauthenticate/callback", async (route) => {
      confirmations++;
      expect(route.request().postDataJSON()).toEqual({ state, code: "browser-fixture-code" });
      expect(route.request().headers()["x-csrf-token"]).toBeTruthy();
      if (reject) return route.fulfill({ status: 403, json: { error: { message: "Choose the same account you used to sign in." } } });
      const database = new DatabaseSync(process.env.DCB_CONNECTED_DATABASE!);
      try {
        database.prepare("UPDATE host_sessions SET authenticated_at=? WHERE token_hash=?").run(new Date().toISOString(), createHash("sha256").update(token).digest("hex"));
      } finally { database.close(); }
      await route.fulfill({ json: { authenticated: true } });
    });
    await context.route("https://auth.fixture.invalid/**", async (route) => {
      // A different origin/COOP policy severs window.opener in real providers.
      // The same-origin callback channel must still return to the retained form.
      const callback = `${new URL(page.url()).origin}/auth/callback?verification=1&state=${state}&${cancelProvider ? "error=access_denied" : "code=browser-fixture-code"}`;
      await route.fulfill({ contentType: "text/html", headers: {
        "cross-origin-opener-policy": "same-origin",
      }, body: `<!doctype html><title>Synthetic provider</title><script>location.replace(${JSON.stringify(callback)})</script>` });
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/workspace/events/test-baby-shower/settings");
  await page.getByText("PayPal settings", { exact: true }).click();
    const form = page.locator(".destination-form").filter({ has: page.getByRole("heading", { name: "PayPal", exact: true }) });
    await form.getByLabel("Recipient shown in the service", { exact: true }).fill(`Synthetic ${provider} host`);
    await form.getByLabel("PayPal.Me handle (letters and numbers only)", { exact: true }).fill(`Dcb${provider}Verify`);
    await form.getByLabel("Enter it again", { exact: true }).fill(`Dcb${provider}Verify`);
    await form.getByLabel(/I checked this exact recipient/).check();
    const save = form.getByRole("button", { name: "Save & confirm service", exact: true });
    await save.click();
    const dialog = page.getByRole("dialog", { name: "Confirm it’s you." });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel("Current password", { exact: true })).toHaveCount(0);
    await expect(dialog).not.toContainText("Forgot password");
    const button = dialog.getByRole("button", { name: `Confirm with ${provider === "google" ? "Google" : "Apple"}`, exact: true });
    await expect(button).toBeVisible();
    expect((await spacingReport(page, "dialog.sign-in-panel")).gaps).toEqual([]);
    await page.screenshot({ path: testInfo.outputPath("provider-confirmation.png") });
    const icon = await button.locator("img").boundingBox();
    const label = await button.locator(".provider-label").boundingBox();
    expect(Math.abs((icon!.y + icon!.height / 2) - (label!.y + label!.height / 2))).toBeLessThan(3);
    await button.click();
    await expect(dialog.getByRole("alert")).toContainText("Verification was cancelled");
    expect(confirmations).toBe(0);
    cancelProvider = false;
    await button.click();
    await expect(dialog.getByRole("alert")).toContainText("Choose the same account");
    await expect(form.getByLabel("Recipient shown in the service", { exact: true })).toHaveValue(`Synthetic ${provider} host`);
    expect(confirmations).toBe(1);
    reject = false;
    await button.click();
    await expect(dialog).not.toBeVisible();
    await expect(form).toContainText("Host confirmed");
    expect(confirmations).toBe(2);
    await expect.poll(() => context.pages().length).toBe(1);
    expect((await context.cookies()).find((cookie) => cookie.name === "dcb_host")!.value).toBe(token);
    expect(page.url()).toContain("/workspace/events/test-baby-shower/settings");
    expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toContain("browser-fixture-code");
  });
}

test("profile menu replaces the bottom toolbar and account billing fits mobile and desktop", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace");
  await page
    .getByLabel("Email address", { exact: true })
    .fill("host@digitalcardbox.test");
  await page.getByLabel("Password", { exact: true }).fill("CardBoxReview!2026");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  const trigger = page.getByRole("button", { name: /Account menu for/ });
  await expect(trigger).toBeVisible();
  await expect(page.locator(".workspace-reviewbar")).toHaveCount(0);
  await expect(page.locator(".site-header")).not.toContainText("Manage card boxes");
  await trigger.click();
  const menu = page.getByRole("navigation", { name: "Your account" });
  for (const name of [
    "Profile",
    "Account & settings",
    "Help",
    "Feedback",
  ])
    await expect(menu.getByRole("link", { name })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await expect(menu).toHaveCount(0);
  await page.goto("/");
  const more = page.getByRole("button", { name: "More", exact: true });
  const boxes = page.locator(".site-header").getByRole("link", { name: "My Card Boxes" });
  await expect(boxes).toBeVisible();
  await expect(boxes).toHaveAttribute("href", "/workspace");
  await more.click();
  await expect(page.getByRole("dialog").getByRole("link")).toHaveText(["Send a Digital Card", "About The Digital Card Box", "How It Works", "Create a Card Box", "Invitations", "Save-the-dates"]);
  await page.keyboard.press("Escape");
  await expect(more).toBeFocused();
  await expect(page.getByRole("dialog", { name: "Site navigation" })).toBeHidden();
  await trigger.click();
  await expect(menu).toHaveCSS("position", "absolute");
  await expect(menu).toBeInViewport({ ratio: 0.99 });
  await menu.getByRole("link", { name: "Profile", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Profile", exact: true })).toBeVisible();
  await boxes.click();
  await expect(page).toHaveURL(/\/workspace$/);
  await page.setViewportSize({ width: 1440, height: 900 });
  const mainNav = page.getByRole("navigation", { name: "Main navigation" });
  await expect(mainNav.getByRole("link")).toHaveText(["My Card Boxes", "Send a Digital Card"]);
  await mainNav.locator("summary").click();
  await expect(mainNav.getByRole("link", { name: "Save-the-dates" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 390, height: 844 });
  await trigger.click();
  await menu.getByRole("link", { name: "Account & settings" }).click();
  await expect(menu).toHaveCount(0);
  const account = page.getByRole("navigation", { name: "Account settings" });
  await expect(account.getByRole("link", { name: "Profile", exact: true })).toBeVisible();
  await account.getByRole("link", { name: "Payment methods", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Payment methods", exact: true })).toBeVisible();
  await expect(page.getByText("No saved payment methods.", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "All account settings", exact: true }).click();
  await account.getByRole("link", { name: "Purchases", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Purchases", exact: true })).toBeVisible();
  await expect(page.getByText("No purchases yet", { exact: true })).toBeVisible();
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: width === 768 ? 1024 : 900 });
    if (width === 768) {
      const nav = (await page.locator(".site-header .audit-main-nav").boundingBox())!;
      const logo = (await page.locator(".site-header .navigation-logo").boundingBox())!;
      const profile = (await trigger.boundingBox())!;
      expect(nav.y - Math.max(logo.y + logo.height, profile.y + profile.height)).toBeGreaterThanOrEqual(8);
    }
    await trigger.click();
    await expect(menu).toBeInViewport({ ratio: 0.99 });
    expect((await spacingReport(page, ".profile-dropdown")).gaps, String(width)).toEqual([]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.keyboard.press("Escape");
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    if (width !== 320)
      await page.screenshot({
        path: test.info().outputPath(`account-${width}.png`),
        fullPage: true,
      });
  }
  await page.route("**/api/billing/account", (route) =>
    route.fulfill({
      json: {
        transactions: [
          {
            id: "12345678-1234-1234-1234-123456789012",
            product: "event-book",
            amount: 1500,
            currency: "usd",
            status: "refunded",
            createdAt: "2026-12-14T12:00:00Z",
          },
        ],
        nextCursor: null,
        paymentMethodsAvailable: true,
        testMode: true,
      },
    }),
  );
  await page.route("**/api/billing/account/payment-methods", (route) =>
    route.fulfill({
      json: {
        cards: [{ brand: "visa", last4: "4242", expMonth: 12, expYear: 2030 }],
      },
    }),
  );
  await page.reload();
  await expect(page.getByText("Refunded", { exact: true })).toBeVisible();
  await account.getByRole("link", { name: "Payment methods", exact: true }).click();
  await page
    .getByRole("button", { name: "View saved cards", exact: true })
    .click();
  await expect(page.getByText("•••• 4242", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Manage payment methods ↗", exact: true }),
  ).toBeVisible();
});

test("Account shows only the signed-in user's elevated roles and permissions", async ({ page, context }) => {
  await seedHostSession(context);
  const expiresAt = "2030-04-05T16:00:00Z";
  let grants: import("../src/ui/api").AccountAccess[] = [];
  await page.route("**/api/session", async route => {
    const response = await route.fetch();
    const data = await response.json();
    await route.fulfill({ json: { ...data, account: {
      ...data.account, registered: true, adminRole: grants[0]?.role ?? null, access: grants.length ? grants : undefined,
    } } });
  });
  const url = "/workspace/account";
  const tools = page.getByRole("link", { name: "Admin tools", exact: true });
  const access = page.getByRole("region", { name: "Access & permissions" });
  await page.goto(url);
  await expect(page.getByLabel("Account ID")).toBeVisible();
  await expect(tools).toHaveCount(0);
  await expect(access).toHaveCount(0);

  grants = [{ role: "studio-admin", expiresAt }];
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(tools.locator('svg[aria-hidden="true"]').first()).toBeVisible();
  await expect(access).toContainText("DEV Studio administrator");
  await expect(access).toContainText("your own designs");
  await expect(access.locator("time")).toHaveAttribute("datetime", expiresAt);
  await expect(access).not.toContainText("Manage artist");
  await page.screenshot({ path: test.info().outputPath("studio-access.png"), fullPage: true });
  await page.route("**/api/admin/mfa", route => route.fulfill({
    json: { role: "studio-admin", studioExpiresAt: expiresAt, verified: false, factors: [] },
  }));
  await tools.click();
  await expect(page.getByRole("heading", { name: "Admin tools" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Verify your authenticator" })).toBeVisible();

  grants = [{ role: "owner", devGallery: true }];
  await page.goto(url);
  await expect(access).toContainText("Business owner");
  await expect(access).toContainText("Manage artist and developer access");
  await expect(access.locator("time")).toHaveCount(0);

  await page.setViewportSize({ width: 320, height: 660 });
  grants = [{ role: "developer", studio: true, expiresAt },
    { role: "designer", scopes: ["invitation", "save-the-date"], canHide: false, canDelete: true, expiresAt }];
  await page.goto(url);
  await expect(tools).toBeVisible();
  await page.getByRole("link", { name: "Profile", exact: true }).click();
  await expect(access).toContainText("Developer");
  await expect(access).toContainText("Artist");
  await expect(access).toContainText("Invitations, Save the dates");
  await expect(access).toContainText("Trash");
  await expect(access).not.toContainText("hide assigned");
  await expect(access).not.toContainText("publish");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: test.info().outputPath("artist-access.png"), fullPage: true });
  expect((await new AxeBuilder({ page }).include(".account-screen").analyze()).violations).toEqual([]);
  grants = [{ role: "designer", scopes: ["card"], canHide: true, canDelete: false, expiresAt }];
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(access).toContainText("hide assigned");
  await expect(access).not.toContainText("Trash");
  await expect(access).not.toContainText("Developer");
  grants = [];
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(access).toHaveCount(0);
  await expect(tools).toHaveCount(0);
});

test("Admin authenticator labels stay above their controls on desktop and mobile", async ({ page, context }) => {
  await seedHostSession(context);
  await page.route("**/api/session", async route => {
    const session = await (await route.fetch()).json();
    await route.fulfill({ json: { ...session, account: { ...session.account, adminRole: "studio-admin" } } });
  });
  await page.route("**/api/admin/mfa", route => route.fulfill({ json: {
    role: "studio-admin", verified: false,
    factors: [{ id: "first", name: "Phone" }, { id: "second", name: "Tablet" }],
  } }));
  await page.goto("/admin");
  const code = page.getByLabel("Six-digit code");
  const verify = page.getByRole("button", { name: "Verify", exact: true });
  await expect(code).toBeVisible();
  for (const width of [1414, 768, 320]) {
    await page.setViewportSize({ width, height: 850 });
    await page.evaluate(() => document.fonts.ready);
    for (const field of [code, page.getByRole("combobox", { name: "Authenticator" })]) {
      const gaps = await field.evaluate(control => {
        const label = (control as HTMLInputElement | HTMLSelectElement).labels![0];
        const box = label.getBoundingClientRect();
        const input = control.getBoundingClientRect();
        return { left: input.left - box.left, top: input.top - box.top - parseFloat(getComputedStyle(label).lineHeight) };
      });
      expect(gaps.left).toBeCloseTo(0);
      expect(gaps.top).toBeGreaterThanOrEqual(8);
    }
    const input = (await code.boundingBox())!;
    expect((await verify.boundingBox())!.y - input.y - input.height).toBeGreaterThanOrEqual(12);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test("verified account menu opens Sent Cards, previews a design and accepts only sender receipts", async ({ page, context }) => {
  await seedHostSession(context);
  await page.route("**/api/session", async route => {
    const response = await route.fetch();
    const data = await response.json();
    data.account.registered = true;
    data.configuration.sentHistory = true;
    await route.fulfill({ json: data });
  });
  const id = "aa000000-0000-0000-0000-000000000001";
  let imported = false;
  await page.route("**/api/direct/history", async route => {
    if (route.request().method() === "POST") {
      expect(route.request().headers()["x-csrf-token"]).toBeTruthy();
      const body = route.request().postDataJSON();
      if (body.receipt === "r".repeat(43)) imported = true;
      return route.fulfill({ json: { synced: true } });
    }
    return route.fulfill({ json: { cards: [
      { id, recipientName: "Sam Rivera", sentAt: "2026-12-25T12:00:00Z" },
      ...(imported ? [{ id: "older", recipientName: "Older recipient", sentAt: "2026-11-25T12:00:00Z" }] : []),
    ], next: null } });
  });
  await page.route("**/api/direct/history/" + id, route => route.fulfill({ json: {
    senderName: "Maya", design: createDesign("card", "Birthday", "studio-cherry-v1"),
  } }));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace");
  await page.getByRole("button", { name: /Account menu for/ }).click();
  await page.getByRole("navigation", { name: "Your account" }).getByRole("link", { name: "Sent Cards" }).click();
  await expect(page.locator(".sent-row time")).toHaveAttribute("datetime", "2026-12-25T12:00:00Z");
  await page.getByRole("button", { name: /To Sam Rivera/ }).click();
  await expect(page.locator(".sent-preview .design-canvas")).toBeVisible();
  await page.getByRole("button", { name: "Open full screen" }).click();
  await expect(page.getByRole("dialog", { name: "To Sam Rivera" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByText("Missing a card", { exact: false }).click();
  await page.getByLabel("Sender receipt link").fill("/card/" + "r".repeat(43));
  await page.getByRole("button", { name: "Add to Sent Cards" }).click();
  await expect(page.getByRole("alert")).toContainText("private sender receipt");
  expect(imported).toBe(false);
  await page.getByLabel("Sender receipt link").fill("/sent/" + "r".repeat(43));
  await page.getByRole("button", { name: "Add to Sent Cards" }).click();
  await expect(page.getByText("To Older recipient")).toBeVisible();
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 820 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});
