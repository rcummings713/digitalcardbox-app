import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { setup } from "../server/tests/helpers.mjs";
import { stripeFixture } from "../server/tests/billing-fixture.mjs";
import { paypalFixture } from "../server/tests/paypal-fixture.mjs";
import { directPayload } from "../server/tests/direct-payment-fixture.mjs";
import { cardDesignWithNote } from "../src/modules/design/contracts";
import { checkBulkLayout } from "./helpers/bulk-layout";
import { changeDiscount } from "../server/bulk-discounts.mjs";

const cleanup: Array<() => Promise<void>> = [];
test.afterEach(async () => {
  while (cleanup.length) await cleanup.pop()!();
});
async function browserCart(page: Page, baseURL: string) {
  page.setDefaultTimeout(12000);
  const stripe = stripeFixture({ cardPriceMinor: 299 }),
    paypal = paypalFixture();
  const f = await setup(
    { after: (action: () => Promise<void>) => cleanup.push(action) },
    {
      bulkCart: true,
      smsOptions: { mode: "outbox" },
      billingOptions: {
        ...stripe.options,
        cardPriceMinor: 299,
        fetcher: stripe.fetcher,
        paypal: paypal.options,
      },
    },
  );
  const owner = f.repo.one("SELECT id FROM hosts LIMIT 1").id;
  changeDiscount(
    f.repo,
    owner,
    299,
    {
      label: "Friends and family",
      startsAt: "2026-01-01",
      steps: [{ minQuantity: 10, kind: "percent", value: 10 }],
    },
    "POST",
  );
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const result = await route.fetch({
      url: f.base + url.pathname + url.search,
      headers: {
        ...(await route.request().allHeaders()),
        origin: f.base,
        host: new URL(f.base).host,
      },
    });
    await route.fulfill({ response: result });
  });
  await page.route("https://checkout.stripe.com/**", async (route) => {
    const v = stripe.pay();
    const paid = await stripe.webhook(f.base, "checkout.session.completed", v);
    expect(paid.status).toBe(200);
    await route.fulfill({
      status: 303,
      headers: {
        location: baseURL + "/cart/checkout?order=" + v.client_reference_id,
      },
    });
  });
  page.setDefaultTimeout(12000);
  page.on("pageerror", (e) => console.error(e.message));
  async function seed(groups: number[], long = false) {
    const agent = f.host;
    agent.jar.clear();
    await agent.call("/api/direct/session");
    let id = "",
      index = 0;
    for (const size of groups) {
      const design = cardDesignWithNote(
        directPayload().design,
        "Dear {{first_name}}, happy birthday! " +
          (long ? "Have an amazing day. ".repeat(21) : ""),
      );
      design.blocks.find((b: { id: string }) => b.id === "heading")!.text =
        "Birthday " + index;
      const result = await agent.call("/api/direct/cart/lines", "POST", {
        requestKey: crypto.randomUUID(),
        design,
      });
      expect(result.status, JSON.stringify(result.data)).toBe(201);
      id = result.data.id;
      if (size) {
        const recipients = Array.from({ length: size }, () => ({
          name: (long ? "ExtraordinaryVeryLongSurname" : "Friend") + ++index,
          email:
            "person" + index + (long ? "a".repeat(50) : "") + "@example.test",
        }));
        const added = await agent.call(
          "/api/direct/cart/lines/" + id + "/recipients",
          "POST",
          { requestKey: crypto.randomUUID(), recipients },
        );
        expect(added.data.added, JSON.stringify(added.data)).toBe(size);
      }
    }
    const pair = agent.jar.get("dcb_direct/api/direct").pair;
    await page.context().addCookies([
      {
        name: "dcb_direct",
        value: pair.slice(pair.indexOf("=") + 1),
        url: baseURL + "/api/direct/session",
        httpOnly: true,
      },
    ]);
    return id;
  }
  return { f, stripe, seed };
}
const btn = (page: Page, name: string) =>
  page
    .getByRole("button", { name, exact: true })
    .filter({ visible: true })
    .first();
async function verify(page: Page) {
  await page.getByLabel("Your name, shown on every card").fill("Test Sender");
  await page.getByLabel("Email for your receipt").fill("buyer@example.test");
  await page.getByRole("checkbox", { name: /Email me a verification/ }).check();
  await btn(page, "Email my verification code").click();
  const message = page
    .locator(".direct-message-body")
    .filter({ hasText: /verification code: \d{6}/ })
    .first();
  await expect(message).toBeVisible();
  const code = (await message.textContent())!.match(/code: (\d{6})/)![1];
  await page.getByLabel("Six-digit verification code").fill(code);
  await btn(page, "Verify email").click();
  await expect(page.getByText(/Your email is verified/)).toBeVisible();
  await page.getByRole("checkbox", { name: /I know these/ }).check();
  await page.getByRole("checkbox", { name: /I agree to/ }).check();
}
for (const groups of [[10], [1, 1, 1, 1, 1, 1, 1, 1, 1, 1], [2, 3, 5]]) {
  test(
    "cart browser checkout for " + groups.join("+") + " recipients",
    async ({ page, baseURL }) => {
      test.setTimeout(90000);
      const { f, stripe, seed } = await browserCart(page, baseURL!);
      await seed(groups);
      await page.goto("/cart");
      await expect(page.locator(".bulk-line")).toHaveCount(groups.length);
      await expect(
        page.getByText("$26.90", { exact: true }).first(),
      ).toBeVisible();
      await btn(page, "Check everything").click();
      await expect(page.locator(".cart-note")).toContainText("Dear Friend1,");
      await btn(page, "Next").click();
      await expect(page.locator(".cart-note")).toContainText("Dear Friend2,");
      await btn(page, "Continue to checkout").click();
      await expect(page.locator("#checkout-details")).toBeVisible();
      await page.reload();
      await verify(page);
      await btn(page, "Pay $26.90 and send").click();
      await expect(page.getByText(/· paid ·/)).toBeVisible();
      expect(stripe.sessions.size).toBe(1);
      expect(
        f.repo.one(
          "SELECT count(*) n FROM direct_email_outbox WHERE kind='recipient'",
        ).n,
      ).toBe(10);
      expect(
        f.repo.one(
          "SELECT count(*) n FROM direct_email_outbox WHERE kind='receipt'",
        ).n,
      ).toBe(1);
    },
  );
}
test("cart browser designs a card and adds a typed text without a sender phone", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(90000);
  const { f } = await browserCart(page, baseURL!);
  await page.goto("/send?template=studio-cherry-v1");
  await btn(page, "Continue").click();
  const box = page.getByLabel(/Type or paste names/);
  await box.fill("Maya Lee, (202) 555-0122");
  await btn(page, "Add people").click();
  await page
    .getByLabel("Message", { exact: true })
    .fill("Dear {{first_name}}, have a great day!");
  await btn(page, "Check everything").click();
  await expect(page.locator(".cart-note")).toHaveText(
    "Dear Maya, have a great day!",
  );
  await verify(page);
  const pay = btn(page, "Pay $2.99 and send");
  await expect(pay).toBeDisabled();
  await page.getByRole("checkbox", { name: /Each person/ }).check();
  await pay.click();
  await expect(page.getByText(/· paid ·/)).toBeVisible();
  expect(
    f.repo.one(
      "SELECT count(*) n FROM direct_sms_outbox WHERE kind='recipient'",
    ).n,
  ).toBe(1);
});
test("cart browser sizes, accessibility and reflow", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(240000);
  const { seed } = await browserCart(page, baseURL!);
  for (const long of [false, true]) {
    const id = await seed([10], long);
    for (const [screen, path, selector] of [
      ["people", "/cart/people?line=" + id, ".recipient-picker"],
      ["cart", "/cart", ".bulk-line"],
      ["check", "/cart/check", ".bulk-review"],
      ["checkout", "/cart/checkout", "#checkout-details"],
    ]) {
      await page.goto(path);
      await expect(page.locator(selector).first()).toBeVisible();
      if (screen === "checkout") {
        await page
          .getByLabel("Your name, shown on every card")
          .fill("Keep across rotation");
      }
      await checkBulkLayout(page, ".cart-page");
      if (screen === "checkout")
        await expect(
          page.getByLabel("Your name, shown on every card"),
        ).toHaveValue("Keep across rotation");
      const axe = await new AxeBuilder({ page })
        .include(".cart-page")
        .analyze();
      expect(
        axe.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
      ).toEqual([]);
      if (!long && process.env.DCB_CAPTURE_CART)
        for (const [width, height] of [
          [390, 844],
          [1280, 800],
          [382, 580],
          [594, 368],
          [669, 867],
          [951, 585],
          [385, 571],
        ]) {
          await page.setViewportSize({ width, height });
          await page.evaluate(
            () =>
              new Promise((resolve) =>
                requestAnimationFrame(() => requestAnimationFrame(resolve)),
              ),
          );
          await page.screenshot({
            path:
              process.env.DCB_CAPTURE_CART +
              "/" +
              screen +
              "-" +
              width +
              ".png",
            fullPage: false,
          });
        }
    }
    await page.context().clearCookies();
  }
});
