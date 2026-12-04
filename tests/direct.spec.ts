import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
async function verify(page: import("@playwright/test").Page, phone: string) {
  await page.getByLabel("Your mobile number", { exact: true }).fill(phone);
  await page
    .getByLabel(/Text me a verification code and transactional updates/)
    .check();
  await page
    .getByRole("button", { name: "Text my verification code", exact: true })
    .click();
  const outbox = page.locator(".direct-dev-texts").first();
  await expect(outbox).toContainText("verification code:");
  const body = await outbox.innerText();
  const code = body.match(/code: (\d{6})/)![1];
  await page
    .getByLabel("Six-digit verification code", { exact: true })
    .fill(code);
  await page
    .getByRole("button", { name: "Verify number", exact: true })
    .click();
  await expect(
    page.getByRole("button", {
      name: "Review my card & delivery",
      exact: true,
    }),
  ).toBeEnabled();
}
async function address(page: import("@playwright/test").Page, name = "Sam") {
  await page.getByLabel("Your full name", { exact: true }).fill("Alex Rivera");
  await page
    .getByLabel("Your email for customer support", { exact: true })
    .fill("alex@example.test");
  await page.getByLabel("Recipient’s name", { exact: true }).fill(name);
  await page
    .getByLabel("Recipient’s US mobile number", { exact: true })
    .fill("+12025550122");
  await page.getByLabel(/This is a one-time personal card/).check();
  await page.getByLabel(/I agree to the Terms and Privacy notice/).check();
}
test("account-free phone flow texts a private card, keeps gifts unconfirmed and offers signup only after sending", async ({
  page,
  browser,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/send");
  await page
    .getByRole("button", { name: "Continue to delivery details", exact: true })
    .waitFor();
  await expect(
    page.getByRole("link", { name: "Create an account", exact: true }),
  ).toHaveCount(0);
  const message = page.locator('.editor-stage [data-layer-id="message"]');
  await message.dblclick();
  const edit = page.locator(".editor-stage .design-inline-input");
  await edit.fill(
    "You bring so much happiness to our days. Happy birthday, Sam!",
  );
  await edit.press("Control+Enter");
  await expect(edit).toHaveCount(0);
  await page
    .getByRole("button", { name: "Continue to delivery details", exact: true })
    .click();
  await verify(page, "+12025550121");
  await address(page);
  await page
    .getByLabel("Include instructions for a cash gift.", { exact: true })
    .check();
  await page
    .getByRole("button", { name: "Review my card & delivery", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "One last look.", exact: true }),
  ).toBeVisible();
  await page.getByLabel(/I have checked these details/).check();
  await page
    .getByRole("button", { name: "Review Cash App handoff", exact: true })
    .click();
  await expect(page.getByText(/DEV preview/)).toBeVisible();
  await page.getByLabel(/I have reviewed this card and the recipient/).check();
  await page.getByRole("button", { name: "Text my card", exact: true }).click();
  await expect(
    page.getByRole("link", { name: "Create an account", exact: true }),
  ).toBeVisible();
  const invitation = page
    .locator(".direct-dev-texts article")
    .filter({ hasText: /^recipient/ });
  await expect(invitation).toHaveCount(1);
  const href = await invitation
    .getByRole("link", { name: "Open this private link" })
    .getAttribute("href");
  expect(href).toMatch(/^\/card\//);
  const context = await browser.newContext({
    reducedMotion: "reduce",
    viewport: { width: 375, height: 812 },
  });
  const recipient = await context.newPage();
  await recipient.goto(new URL(href!, page.url()).href);
  await expect(
    recipient.getByRole("heading", {
      name: "Sam, Alex Rivera sent you a card.",
      exact: true,
    }),
  ).toBeVisible();
  await recipient
    .getByRole("button", { name: "Open my card", exact: true })
    .click();
  await expect(
    recipient.getByRole("group", { name: "Your personal greeting card" }),
  ).toContainText("Happy birthday, Sam!");
  await expect(
    recipient.getByText(/has not confirmed a transfer/),
  ).toBeVisible();
  await expect(recipient.getByText("alex@example.test")).toHaveCount(0);
  expect(
    await recipient.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
  ).toBe(false);
  const audit = await new AxeBuilder({ page: recipient })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(audit.violations).toEqual([]);
  await context.close();
});
test("a premium standalone draft shows its price before delivery and cannot be sent without confirmed checkout", async ({
  page,
}) => {
  await page.goto("/send");
  await page
    .getByRole("button", { name: "Signature collection · $4.99", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Continue to delivery details", exact: true })
    .click();
  await verify(page, "+12025550131");
  await address(page, "Jordan");
  await page
    .getByRole("button", { name: "Review my card & delivery", exact: true })
    .click();
  await expect(
    page.getByText("Signature card · $4.99", { exact: true }),
  ).toBeVisible();
  await page.getByLabel(/I have reviewed this card and the recipient/).check();
  await expect(
    page.getByRole("button", { name: "Text my card", exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByRole("link", { name: "Create an account", exact: true }),
  ).toHaveCount(0);
  await expect(page.locator(".direct-dev-texts")).not.toContainText(
    "recipient · accepted",
  );
});
