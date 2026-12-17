import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { DatabaseSync } from "node:sqlite";
import { createHash, randomBytes } from "node:crypto";

test("the account entry waits for hosted sign-in options", async ({ page }) => {
  let resume!: () => void;
  const waiting = new Promise<void>(resolve => { resume = resolve; });
  await page.route("**/api/session", async route => {
    await waiting;
    const session = await (await route.fetch()).json();
    await route.fulfill({ json: {
      ...session,
      configuration: {
        ...session.configuration,
        hosted: true, reviewSessions: false,
        auth: { configured: true, email: true, google: true, apple: true },
      },
    } });
  });
  await page.goto("/start");
  try {
    await expect(page.getByText("Loading sign-in options…", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: /continue with test host/i })).toHaveCount(0);
  } finally {
    resume();
  }
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
});

test("managed account actions fit and clear the preceding field on phones and desktops", async ({ page }) => {
  await page.route("**/api/session", async route => {
    const session = await (await route.fetch()).json();
    await route.fulfill({ json: {
      ...session,
      configuration: {
        ...session.configuration,
        hosted: true, reviewSessions: true,
        auth: { configured: true, email: true, google: true, apple: true },
      },
    } });
  });
  for (const [width, height] of [[390, 844], [768, 1024], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    for (const [path, action] of [["/workspace", "Sign in"], ["/auth/register", "Create my account"]]) {
      await page.goto(path);
      const panel = page.locator(".managed-account-panel");
      await expect(panel.getByRole("button", { name: "Continue with Google" })).toBeVisible();
      const button = panel.getByRole("button", { name: action, exact: true });
      const skip = panel.getByRole("button", { name: "Continue without signing in" });
      const password = panel.getByLabel("Password", { exact: true });
      expect((await button.boundingBox())!.width).toBeLessThanOrEqual(420);
      expect((await skip.boundingBox())!.width).toBeLessThanOrEqual(420);
      if (action === "Sign in") {
        const [field, submit] = await Promise.all([password.boundingBox(), button.boundingBox()]);
        expect(submit!.y - field!.y - field!.height).toBeGreaterThanOrEqual(7.75);
      }
    }
  }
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
  await expect(page.locator("main")).toContainText("Alex");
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
  // Ordinary sign-in has separate coverage. Give this test its own opaque
  // stale session in the isolated fixture database, keeping real password
  // confirmation and the deployment's authentication throttle unchanged.
  const token = randomBytes(32).toString("base64url");
  const db = new DatabaseSync(process.env.DCB_CONNECTED_DATABASE!);
  try {
    db.exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;");
    const host = db.prepare("SELECT id FROM hosts WHERE email=?").get("host@digitalcardbox.test") as { id: string };
    db.prepare("INSERT INTO host_sessions(token_hash,host_id,csrf_token,expires_at,authenticated_at) VALUES(?,?,?,?,?)").run(
      createHash("sha256").update(token).digest("hex"),
      host.id,
      randomBytes(32).toString("base64url"),
      new Date(Date.now() + 8 * 3600000).toISOString(),
      "2000-01-01T00:00:00Z",
    );
  } finally { db.close(); }
  await context.addCookies([{
    name: "dcb_host",
    value: token,
    domain: "127.0.0.1",
    path: "/api",
    expires: Math.floor(Date.now() / 1000) + 8 * 3600,
    httpOnly: true,
    secure: false,
    sameSite: "Strict",
  }]);
  await page.goto("/workspace");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("A little hello");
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
    const token = randomBytes(32).toString("base64url");
    const db = new DatabaseSync(process.env.DCB_CONNECTED_DATABASE!);
    try {
      const host = db.prepare("SELECT id FROM hosts WHERE email=?").get("host@digitalcardbox.test") as { id: string };
      db.prepare("INSERT INTO host_sessions(token_hash,host_id,csrf_token,expires_at,authenticated_at) VALUES(?,?,?,?,?)").run(
        createHash("sha256").update(token).digest("hex"), host.id, randomBytes(32).toString("base64url"),
        new Date(Date.now() + 8 * 3600000).toISOString(), "2000-01-01T00:00:00Z",
      );
    } finally { db.close(); }
    await context.addCookies([{
      name: "dcb_host", value: token, domain: "127.0.0.1", path: "/api", httpOnly: true, secure: false, sameSite: "Strict",
    }]);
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
  await trigger.click();
  const menu = page.getByRole("navigation", { name: "Your account" });
  for (const name of [
    "My card boxes",
    "Account & settings",
    "Help",
    "Feedback",
  ])
    await expect(menu.getByRole("link", { name })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await expect(menu).toHaveCount(0);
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
