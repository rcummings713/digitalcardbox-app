import { manageCorporate } from "../server/corporate.mjs";
import { makeInvitations } from "../server/tests/mixed-fixture.mjs";
import { googleFixture } from "../server/tests/google-fixture.mjs";
import { test, expect, type Page, type Route } from "@playwright/test";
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
async function providerReturn(route: Route, url: string, status = 303) {
  // WebKit cannot fulfill intercepted requests with 3xx status codes.
  if (test.info().project.use.browserName === "webkit") {
    expect(new URL(url).origin).toBe(test.info().project.use.baseURL);
    await route.fulfill({
      contentType: "text/html",
      body: "<script>location.replace(" + JSON.stringify(url) + ")</script>",
    });
    return;
  }
  await route.fulfill({ status, headers: { location: url } });
}
async function browserCart(page: Page, baseURL: string, google = false) {
  page.setDefaultTimeout(12000);
  const stripe = stripeFixture({ cardPriceMinor: 299 }),
    paypal = paypalFixture();
  const f = await setup(
    { after: (action: () => Promise<void>) => cleanup.push(action) },
    {
      googleContacts: google ? googleFixture(baseURL) : null,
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
  await page.context().route("**/api/**", async (route) => {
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
    await providerReturn(
      route,
      baseURL + "/cart/checkout?order=" + v.client_reference_id,
    );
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
  return { f, stripe, paypal, seed };
}
const btn = (page: Page, name: string | RegExp) =>
  page
    .getByRole("button", { name, exact: true })
    .filter({ visible: true })
    .first();
async function verify(page: Page, purchase = false) {
  await page.getByLabel("Your name, shown on every card").fill("Test Sender");
  await page.getByLabel("Email for your receipt").fill("buyer@example.test");
  await verifyAddress(page);
  if (!purchase)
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
      if (groups.length !== 3) await signInForCart(page, baseURL!, f);
      await page.goto("/cart");
      await expect(page.locator(".bulk-line")).toHaveCount(groups.length);
      await expect(
        page.getByText("$26.90", { exact: true }).first(),
      ).toBeVisible();
      await btn(page, "Check everything").click();
      await expect(page.locator(".cart-note")).toContainText("Dear Friend1,");
      await btn(page, "Next").click();
      await expect(page.locator(".cart-note")).toContainText("Dear Friend2,");
      await btn(page, /^(Continue to checkout|Checkout)$/).click();
      await expect(page.locator("#checkout-details")).toBeVisible();
      await page.reload();
      await verify(page);
      await btn(page, "Pay $26.90 and send").click();
      await expect(page.getByText(/· paid ·/)).toBeVisible();
      expect(stripe.sessions.size).toBe(1);
      if (groups.length === 1) {
        await btn(page, "Save people").click();
        await expect(
          page.getByText("10 saved. 0 already saved."),
        ).toBeVisible();
        await page.reload();
        await btn(page, "Save people").click();
        await expect(
          page.getByText("0 saved. 10 already saved."),
        ).toBeVisible();
      } else if (groups.length === 10) {
        await btn(page, "No thanks").click();
        expect(f.repo.one("SELECT count(*) n FROM contacts").n).toBe(0);
      } else
        await expect(
          page.getByText("Sign in to save people for next time"),
        ).toBeVisible();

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
  await page.setViewportSize({ width: 382, height: 580 });
  await page.goto("/send?template=studio-cherry-v1");
  await btn(page, "Continue").click();
  const box = page.getByLabel(/Type or paste names/);
  await box.fill("Maya Lee, (202) 555-0122");
  await btn(page, "Add people").click();
  await page
    .getByLabel("Message", { exact: true })
    .fill("Dear {{first_name}}, have a great day!");
  await expect(
    page.getByRole("textbox", { name: "Message", exact: true }),
  ).toBeFocused();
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
async function signInForCart(
  page: Page,
  baseURL: string,
  f: Awaited<ReturnType<typeof browserCart>>["f"],
) {
  await f.host.login();
  for (const c of f.host.jar.values()) {
    const split = c.pair.indexOf("=");
    await page.context().addCookies([
      {
        name: c.pair.slice(0, split),
        value: c.pair.slice(split + 1),
        path: c.path,
        domain: new URL(baseURL).hostname,
        httpOnly: true,
      },
    ]);
  }
}
test("contact book from new entry to saved picks, email only selection and deletion", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(150000);
  const { f, seed } = await browserCart(page, baseURL!);
  const line = await seed([0]);
  await signInForCart(page, baseURL!, f);
  await page.goto("/workspace/contacts");
  await btn(page, "New contact").click();
  const fill = async (name: string, mail: string, phone: string) => {
    const form = page.locator(".contact-form");
    await form.getByLabel("Name", { exact: true }).fill(name);
    await form.getByLabel("Email", { exact: true }).fill(mail);
    await form.getByLabel("US mobile number").fill(phone);
  };
  await fill("Maya Lee", "maya@example.test", "2025550111");
  await expect(page.getByLabel("Name on card")).toHaveValue("Maya");
  await btn(page, "Save contact").click();
  await expect(page.getByText("Maya Lee saved.")).toBeVisible();
  await btn(page, "New contact").click();
  await fill("Sam", "", "2025550102");
  await checkBulkLayout(page, ".contacts-page");
  await assertAccessible(page, ".contacts-page");
  await btn(page, "Save contact").click();
  await expect(page.getByText("Sam saved.")).toBeVisible();
  await page.goto("/cart/people?line=" + line);
  await btn(page, "My contacts").click();
  const dialog = page.getByRole("dialog", { name: "My contacts" });
  await expect(dialog.getByRole("checkbox")).toHaveCount(3);
  await btn(page, "Select all").click();
  await expect(dialog.locator(":checked")).toHaveCount(1);
  await expect(dialog.getByLabel(/Email maya/)).toBeChecked();
  await btn(page, "Add selected (1)").click();
  await expect
    .poll(
      async () =>
        (await f.host.call("/api/direct/cart")).data.lines[0].recipients[0]
          ?.nameOnCard,
    )
    .toBe("Maya");
  await btn(page, "My contacts").click();
  await btn(page, "New contact").click();
  await fill("Chris", "chris@example.test", "");
  await btn(page, "Save and add").click();
  await expect
    .poll(
      async () =>
        (await f.host.call("/api/direct/cart")).data.lines[0].recipients.length,
    )
    .toBe(2);
  await page.goto("/workspace/contacts");
  page.once("dialog", (d) => d.accept());
  await btn(page, "Delete all contacts").click();
  await expect(page.getByText("No contacts yet.")).toBeVisible();
  await expect
    .poll(
      async () =>
        (await f.host.call("/api/direct/cart")).data.lines[0].recipients.length,
    )
    .toBe(2);
});
test("assign cards in one screen and group matching designs and notes", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(180000);
  const { f } = await browserCart(page, baseURL!);
  await page.goto("/cart/assign");
  await page
    .getByLabel(/Type or paste names/)
    .fill(
      Array.from(
        { length: 10 },
        (_, i) => "Friend " + i + ", friend" + i + "@example.test",
      ).join("\n"),
    );
  await btn(page, "Add people").click();
  await btn(page, "Choose cards").click();
  const rows = page.locator(".assign-line");
  await expect(rows).toHaveCount(10);
  for (let i = 0; i < 3; i++) {
    const row = rows.nth(i);
    await row.getByRole("button", { name: "Choose a card" }).click();
    await page.locator(".template-choice").nth(i).click();
    if (!(await row.locator("textarea").isVisible()))
      await row.getByRole("button", { name: "Edit note" }).click();
    await row
      .locator("textarea")
      .fill("Dear {{first_name}}, here is card " + i);
  }
  await rows
    .nth(2)
    .getByRole("button", { name: "Use this card for the rest" })
    .click();
  await expect(page.getByText("10 of 10 chosen")).toBeVisible();
  await checkBulkLayout(page, ".assign-cards");
  await assertAccessible(page, ".assign-cards");
  await btn(page, "Add cards to cart").click();
  await expect(page.locator(".bulk-line")).toHaveCount(3);
  expect(
    f.repo
      .all(
        "SELECT count(*) n FROM direct_cart_recipients GROUP BY line_id ORDER BY n",
      )
      .map((v: { n: number }) => v.n),
  ).toEqual([1, 1, 8]);
  await btn(page, "Check everything").click();
  await expect(page.locator(".cart-note")).toContainText("here is card 0");
});

test("assign cards to ten people with ten different designs and one payment", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(200000);
  const { f, stripe } = await browserCart(page, baseURL!);
  await page.goto("/cart/assign");
  await page
    .getByLabel(/Type or paste names/)
    .fill(
      Array.from(
        { length: 10 },
        (_, i) => "Friend" + i + ", friend" + i + "@example.test",
      ).join("\n"),
    );
  await btn(page, "Add people").click();
  await btn(page, "Choose cards").click();
  const rows = page.locator(".assign-line");
  await expect(rows).toHaveCount(10);
  const choices = new Set();
  for (let i = 0; i < 10; i++) {
    const row = rows.nth(i);
    await row.getByRole("button", { name: "Choose a card" }).click();
    const tile = page.locator(".template-choice").nth(i);
    choices.add(await tile.getAttribute("data-gallery-anchor"));
    await tile.click();
    if (!(await row.locator("textarea").isVisible()))
      await row.getByRole("button", { name: "Edit note" }).click();
    await row.locator("textarea").fill("Dear {{first_name}}, greeting " + i);
  }
  expect(choices.size).toBe(10);
  await btn(page, "Add cards to cart").click();
  await expect(page.locator(".bulk-line")).toHaveCount(10, { timeout: 25000 });
  await btn(page, "Check everything").click();
  for (let i = 0; i < 10; i++) {
    await expect(page.locator(".cart-note")).toContainText(
      "Dear Friend" + i + ", greeting " + i,
    );
    if (i !== 9) await btn(page, "Next").click();
  }
  await btn(page, /^(Continue to checkout|Checkout)$/).click();
  await verify(page);
  await btn(page, "Pay $26.90 and send").click();
  await expect(page.getByText(/· paid ·/)).toBeVisible();
  expect(stripe.sessions.size).toBe(1);
  expect(
    f.repo.one(
      "SELECT count(*) n FROM direct_email_outbox WHERE kind='recipient'",
    ).n,
  ).toBe(10);
});
test("Google picker returns to the original card, adds only selected email and drops the import", async ({
  page,
  baseURL,
  context,
}) => {
  test.setTimeout(90000);
  const { seed, f } = await browserCart(page, baseURL!, true);
  const line = await seed([0]);
  await signInForCart(page, baseURL!, f);
  await context.route("https://accounts.google.com/**", async (route) => {
    const params = new URL(route.request().url()).searchParams;
    const result =
      params.get("redirect_uri") +
      "?code=test-only&state=" +
      params.get("state");
    await providerReturn(route, result, 302);
  });
  await page.goto("/cart/people?line=" + line);
  await btn(page, "Google Contacts").click();
  const chooser = page.getByRole("dialog", { name: "Choose people" });
  await expect(chooser).toBeVisible({ timeout: 25000 });
  await expect(chooser.locator(":checked")).toHaveCount(0);
  await chooser.getByRole("checkbox", { name: /Maya Lee/ }).check();
  await btn(page, "Add selected").click();
  await expect
    .poll(
      async () =>
        (await f.host.call("/api/direct/cart")).data.lines[0].recipients.length,
    )
    .toBe(1);
  const saved = (await f.host.call("/api/direct/cart")).data.lines[0]
    .recipients[0];
  expect([saved.email, saved.channel, saved.phone]).toEqual([
    "maya@example.test",
    "email",
    "",
  ]);
  expect(f.repo.one("SELECT count(*) n FROM google_contact_imports").n).toBe(0);
  expect(f.repo.one("SELECT count(*) n FROM contacts").n).toBe(0);
});
for (const paid of [true, false])
  test(
    "mixed cart browser " +
      (paid
        ? "five cards and forty save-the-dates"
        : "free invitations without payment"),
    async ({ page, baseURL }) => {
      test.setTimeout(150000);
      const { seed, f, stripe } = await browserCart(page, baseURL!);
      if (paid) await seed([5]);
      const { event } = await makeInvitations(
        f.host,
        paid ? "save-the-date" : "invitation",
      );
      await signInForCart(page, baseURL!, f);
      await page.goto("/workspace/events/" + event.id + "/share");
      const panel = page.locator(".stationery-delivery");
      if (paid)
        await panel
          .getByRole("button", { name: "Save the date", exact: true })
          .click();
      await panel
        .getByLabel(/Type or paste names/)
        .fill(
          Array.from(
            { length: 40 },
            (_, i) => "Guest" + i + ", guest" + i + "@example.test",
          ).join("\n"),
        );
      await btn(page, "Add people").click();
      await btn(page, "Check everything").click();
      await expect(btn(page, "Send free")).toBeDisabled();
      await panel.getByRole("checkbox", { name: /I know these/ }).check();
      await panel.getByRole("checkbox", { name: /I agree to/ }).check();
      await btn(page, "Add to cart").click();
      await expect(page.getByText("40 guests · $0.00")).toBeVisible();
      if (paid) {
        await btn(page, "Check everything").click();
        await btn(page, /^(Continue to checkout|Checkout)$/).click();
        await verify(page);
        await btn(page, "Pay $14.95 and send").click();
        await expect(
          page.getByText(/40 invitations · Queued for free/),
        ).toBeVisible();
        expect(stripe.sessions.size).toBe(1);
      } else {
        await btn(page, "Send 40 invitations").click();
        await expect(
          page.getByText("40 invitations queued for free."),
        ).toBeVisible();
        expect(stripe.sessions.size).toBe(0);
      }
      expect(f.repo.one("SELECT count(*) n FROM invitation_messages").n).toBe(
        40,
      );
    },
  );
test("guest details private submission, revocation and explicit host selection", async ({
  page,
  baseURL,
  context,
}) => {
  test.setTimeout(160000);
  const { f } = await browserCart(page, baseURL!);
  const { event } = await makeInvitations(f.host, "invitation");
  await signInForCart(page, baseURL!, f);
  await page.goto("/workspace/events/" + event.id + "/share");
  await page.getByText("Ask people for their details", { exact: true }).click();
  await btn(page, "Create private link").click();
  const field = page.getByLabel("Private details link");
  await expect(field).toBeVisible();
  const url = await field.inputValue();
  const guest = await context.newPage();
  await guest.goto(url);
  await expect(guest.getByLabel("Your name")).toBeVisible();
  await guest.getByLabel("Your name").fill("Maya");
  await guest.getByLabel("Email address").fill("maya@example.test");
  await guest.getByLabel("US mobile number (optional)").fill("2025550101");
  const box = guest.getByRole("checkbox", { name: /Text me about this event/ });
  await expect(box).not.toBeChecked();
  await checkBulkLayout(guest, ".guest-details");
  await assertAccessible(guest, ".guest-details");
  await box.check();
  await btn(guest, "Share my details").click();
  await expect(
    guest.getByText("Your host will review your response."),
  ).toBeVisible();
  await guest.reload();
  await expect(guest.getByLabel("Your name")).toHaveValue("");
  await expect(guest.getByText("maya@example.test")).toHaveCount(0);
  await btn(page, "Refresh responses").click();
  await expect(page.getByText("Maya · New")).toBeVisible();
  await checkBulkLayout(page, ".detail-link");
  await assertAccessible(page, ".detail-link");
  await btn(page, "Add for text").click();
  await expect(page.getByText("Maya · Added")).toBeVisible();
  expect(f.repo.one("SELECT count(*) n FROM invitation_messages").n).toBe(0);
  page.once("dialog", (d) => d.accept());
  await btn(page, "Replace link").click();
  await expect(field).not.toHaveValue(url);
  await guest.goto(url);
  await expect(guest.getByText(/no longer available/)).toBeVisible();
  await guest.close();
  await btn(page, "Check everything").click();
  const panel = page.locator(".stationery-delivery");
  const permissions = panel.getByRole("checkbox");
  await expect(permissions).toHaveCount(3);
  for (const box of await permissions.all()) await box.check();
  await btn(page, "Send free").click();
  await expect
    .poll(
      () =>
        f.repo.one(
          "SELECT count(*) n FROM invitation_messages WHERE source='guest' AND phone_origin='opted_in'",
        ).n,
    )
    .toBe(1);
});

test("PayPal cart return requires capture and permits one failed guest address correction", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(180000);
  const { seed, f, paypal } = await browserCart(page, baseURL!);
  await seed([12]);
  await page.route("https://www.sandbox.paypal.com/**", async (route) => {
    const session = paypal.sessions.get(
      new URL(route.request().url()).searchParams.get("token"),
    );
    expect(session.purchase_units[0].amount.value).toBe("32.28");
    session.status = "APPROVED";
    await providerReturn(
      route,
      baseURL +
        "/cart/checkout?order=" +
        session.purchase_units[0].reference_id,
    );
  });
  await page.goto("/cart/checkout");
  await verify(page);
  await page.locator('input[name="cart-payment"][value="paypal"]').check();
  await btn(page, "Pay $32.28 and send").click();
  const confirm = btn(page, "Confirm PayPal payment and send");
  await expect(confirm).toBeVisible();
  const emails = () =>
    f.repo.one(
      "SELECT count(*) n FROM direct_email_outbox WHERE kind='recipient'",
    ).n;
  expect(emails()).toBe(0);
  await page.reload();
  await confirm.click();
  await expect(page.getByText(/· paid ·/)).toBeVisible();
  expect(emails()).toBe(12);
  const recipient = f.repo.one(
    "SELECT c.id,c.recipient_token_ciphertext FROM direct_cards c JOIN billing_cart_order_items i ON c.id=i.card_id LIMIT 1",
  );
  const token = f.repo.decrypt(recipient.recipient_token_ciphertext);
  f.repo.run(
    "UPDATE direct_email_outbox SET state='failed' WHERE card_id=? AND kind='recipient'",
    recipient.id,
  );
  await page.reload();
  await page.getByRole("button", { name: /Fix and resend for/ }).click();
  await page.getByLabel("Corrected email").fill("updated@example.test");
  await checkBulkLayout(page, ".cart-page");
  await btn(page, "Send new link").click();
  await expect(page.getByText(/New private link queued/)).toBeVisible();
  expect((await f.guest.call("/api/direct/received/" + token)).status).toBe(
    404,
  );
  expect(paypal.sessions.size).toBe(1);
});

async function assertAccessible(page: Page, selector: string) {
  const result = await new AxeBuilder({ page }).include(selector).analyze();
  expect(
    result.violations.map((v) => [
      v.id,
      v.nodes.slice(0, 3).map((n) => n.target),
    ]),
  ).toEqual([]);
}

test("a host thank-you carries the guest name only into the individual card when the cart is enabled", async ({
  page,
  baseURL,
}) => {
  await browserCart(page, baseURL!);
  await page.goto("/cards");
  await page.evaluate(() =>
    sessionStorage.setItem("dcb-thank-you-name", "Maya Lee"),
  );
  await page.goto("/send?from=thank-you");
  await btn(page, "Create blank").click();
  await btn(page, "Continue").click();
  await expect(
    page.getByLabel("Recipient’s name", { exact: true }),
  ).toHaveValue("Maya Lee");
  expect(page.url()).not.toContain("Maya");
  expect(
    await page.evaluate(() => sessionStorage.getItem("dcb-thank-you-name")),
  ).toBeNull();
  await page.goto("/send?template=studio-cherry-v1");
  await btn(page, "Continue").click();
  await expect(page.getByLabel(/Type or paste names/)).toHaveValue("");
});

test("mobile purchase first, personalize after payment and send once", async ({
  page,
  baseURL,
}) => {
  const { f, stripe } = await browserCart(page, baseURL!);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/cards");
  await page.locator(".template-choice").first().click();
  await checkBulkLayout(page, ".purchase-selection");
  await page.getByRole("spinbutton").fill("2");
  await btn(page, "Add to cart").click();
  await expect(page.getByText("Promotion code", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("spinbutton")).toHaveValue("2");
  await checkBulkLayout(page, ".cart-page");
  await expect(page.getByRole("link", { name: "Cart, 2 cards" })).toBeVisible();
  await verify(page, true);
  await btn(page, "Pay $5.98").click();
  await expect(page.getByText("Payment confirmed")).toBeVisible();
  const count = () =>
    f.repo.one(
      "SELECT count(*) n FROM direct_email_outbox WHERE kind='recipient'",
    ).n;
  expect(count()).toBe(0);
  await expect(page.getByText("Customize my cards")).toBeVisible();
  await page.context().clearCookies();
  await page.goto("/");
  await btn(page, "More").click();
  await page.getByRole("dialog").getByText("Recover a purchase").click();
  await page.locator("#direct-verify-email").fill("buyer@example.test");
  await verifyAddress(page);
  await btn(page, "Find unfinished purchases").click();
  await page.getByRole("button", { name: /Resume 2 cards/ }).click();
  await expect(page.getByText("Customize card", { exact: true })).toBeVisible();
  await page.reload();
  await page.getByText("Customize card", { exact: true }).click();
  await btn(page, "Continue").click();
  await page
    .getByLabel(/Type or paste names/)
    .fill("Alex, alex@example.test\nKai, kai@example.test");
  await btn(page, "Add people").click();
  await page
    .getByLabel("Message", { exact: true })
    .fill("Happy birthday {{first_name}}!");
  await btn(page, "Check everything").click();
  await expect(page.locator(".cart-note")).toContainText(
    "Happy birthday Alex!",
  );
  await page.getByRole("checkbox", { name: /I know these/ }).check();
  await page.getByRole("checkbox", { name: /I agree to/ }).check();
  await btn(page, "Send purchased cards").click();
  await expect(page.getByText(/· paid ·/)).toBeVisible();
  expect(count()).toBe(2);
  expect(stripe.sessions.size).toBe(1);
});

async function verifyAddress(page: Page) {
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
}

test("corporate checkout opens at 250 cards and offers Team pricing or an annual quote without collecting a directory", async ({
  page,
  baseURL,
}) => {
  const { f } = await browserCart(page, baseURL!);
  manageCorporate(
    f.repo,
    f.repo.one("SELECT id FROM hosts LIMIT 1").id,
    "POST",
    { active: true },
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/corporate");
  await expect(page.getByText("$422.50 total")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Check out now" }),
  ).toBeVisible();
  const { violations } = await new AxeBuilder({ page })
    .include(".corporate")
    .analyze();
  expect(
    violations.map(
      (v) => v.id + " " + v.nodes.map((n) => n.target.join(" ")).join(" "),
    ),
  ).toEqual([]);
  await page.screenshot({
    path: test.info().outputPath("corporate-phone.png"),
    fullPage: true,
  });
  await page
    .getByRole("button", { name: /^Choose / })
    .first()
    .click();
  await page.getByRole("button", { name: /Annual credits/ }).click();
  await page.getByLabel("Recipients in batch").fill("1250");
  await expect(page.getByText(/1337\.50 estimated total/)).toBeVisible();
  await page.getByLabel("Company name").fill("Acorn");
  await page.getByLabel("Work email").fill("owner@example.test");
  await page.getByLabel("Contact me about this quote.").check();
  await page.getByRole("button", { name: "Submit quote request" }).click();
  await expect(
    page.getByRole("heading", { name: "Quote requested" }),
  ).toBeVisible();
  expect(f.repo.one("SELECT count(*) n FROM corporate_requests").n).toBe(1);
  expect(f.repo.one("SELECT count(*) n FROM billing_cart_orders").n).toBe(0);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Check out now" }),
  ).toBeVisible();
  await expect(page.getByText("Opening templates…")).toHaveCount(0);
  await page.screenshot({
    path: test.info().outputPath("corporate.png"),
    fullPage: true,
  });
  await page
    .getByRole("button", { name: /^Choose / })
    .first()
    .click();
  await page.getByLabel("Recipients in batch").fill("25");
  await page.getByLabel("Work email").fill("buyer@example.test");
  await page.getByLabel("Company name").fill("Acorn");
  await page.getByRole("button", { name: /Continue to checkout/ }).click();
  await expect(page).toHaveURL(/cart\/purchase\?quantity=25/);
  await expect(page.getByText(/\$54\.75/).first()).toBeVisible();
});

test("company order sends once and reports only a voluntary read receipt", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(100000);
  const { f } = await browserCart(page, baseURL!);
  await page.goto("/corporate");
  await btn(page, "Choose Employee appreciation").click();
  await page.getByLabel("Recipients in batch").fill("2");
  await page.getByLabel("Company name").fill("Acorn");
  await page.getByLabel("Cost center (optional)").fill("Payroll");
  await page.getByLabel("Work email").fill("buyer@example.test");
  await page.getByRole("button", {name:/Continue to checkout/}).click();
  await page.getByLabel("Buyer name for the receipt").fill("Company Buyer");
  await page.getByLabel("Email for your receipt").fill("buyer@example.test");
  await verifyAddress(page);
  await page.getByRole("checkbox", { name: /I agree to/ }).check();
  await btn(page, "Pay $5.98").click();
  await page.getByText("Customize my cards").click();
  await page.getByText("Assign recipients", { exact: true }).click();
  await page
    .getByLabel(/Type or paste names/)
    .fill("Alex, alex@example.test\nKai, kai@example.test");
  await btn(page, "Add people").click();
  await page.getByLabel("From (sender name)").fill("Jamie at Acorn");
  await page
    .getByRole("textbox", { name: "Message", exact: true })
    .fill("Thanks for your support, {{first_name}}!");
  await btn(page, "Check everything").click();
  await expect(page.getByLabel(/Schedule delivery/)).toBeVisible();
  await expect(page.getByText("From Jamie at Acorn", { exact: true })).toBeVisible();
  await page.getByRole("checkbox", { name: /I know these/ }).check();
  await page.getByRole("checkbox", { name: /I agree to/ }).check();
  await btn(page, "Send purchased cards").click();
  await expect(page.getByText(/0 voluntary read receipts/)).toBeVisible();
  const recipient = await page.context().newPage();
  const first = f.repo.one(
    "SELECT recipient_token_ciphertext FROM direct_cards WHERE status='sent' LIMIT 1",
  );
  await recipient.goto(
    "/card/" + f.repo.decrypt(first.recipient_token_ciphertext),
  );
  await expect(recipient.getByText("Payroll")).toHaveCount(0);
  await btn(recipient, "Let Acorn know I opened this card").click();
  await expect(recipient.getByText("Read receipt shared.")).toBeVisible();
  await page.reload();
  await expect(page.getByText(/1 voluntary read receipt/)).toBeVisible();
  const download = page.waitForEvent("download");
  await btn(page, "Download delivery report (CSV)").click();
  expect((await download).suggestedFilename()).toBe("campaign-report.csv");
  expect(
    f.repo.one(
      "SELECT count(*) n FROM direct_email_outbox WHERE kind='recipient'",
    ).n,
  ).toBe(2);
});

test("corporate buyer pays for 250 first, controls the signup link and previews an Excel note", async ({page,baseURL})=>{
  const {f}=await browserCart(page,baseURL!);
  manageCorporate(f.repo,f.repo.one("SELECT id FROM hosts LIMIT 1").id,"POST",{active:true});
  await page.goto("/corporate");
  await page.getByLabel("Work email").fill("buyer@example.test");
  await page.getByRole("button",{name:/Continue to checkout/}).click();
  await expect(page.getByLabel("Email for your receipt")).toHaveValue("buyer@example.test");
  await page.getByLabel("Buyer name for the receipt").fill("Sam");
  await verifyAddress(page);
  await page.getByRole("checkbox",{name:/I agree to/}).check();
  await btn(page,"Pay $422.50").click();
  await expect(page.getByRole("heading",{name:"Order confirmed"})).toBeVisible();
  await expect(page.getByText(/250 of 250 credits available/)).toBeVisible();
  await btn(page,"View payment receipt").click();
  await expect(page.getByText(/250 digital cards × \$1.69/)).toBeVisible();
  await btn(page,"Close receipt").click();
  await page.getByText("Share a claim link").click();
  await btn(page,"Create claim link").click();
  await expect(page.getByLabel("Claim link",{exact:true})).toHaveValue(/\/cart\/join#invite=.{43}$/);
  await btn(page,"Close sign-up").click();
  await expect(page.getByLabel("Claim link",{exact:true})).toHaveCount(0);
  await page.getByText("Upload or paste recipients").click();
  const sender = page.getByLabel("From (sender name)");
  await sender.fill("Andrea in People Ops");
  const savedSender = page.waitForResponse(r => r.url().endsWith("/campaign-sender") && r.request().method() === "POST");
  await sender.blur();
  expect((await savedSender).ok()).toBe(true);
  await expect(page.getByLabel("Recipient preview")).toContainText("Andrea in People Ops");
  const {zipSync,strToU8}=await import("fflate");
  const buffer=Buffer.from(zipSync({"xl/worksheets/sheet1.xml":strToU8('<worksheet><sheetData><row><c r="A1" t="inlineStr"><is><t>Name</t></is></c><c r="B1" t="inlineStr"><is><t>Email</t></is></c><c r="C1" t="inlineStr"><is><t>Note</t></is></c></row><row><c r="A2" t="inlineStr"><is><t>Maya Lee</t></is></c><c r="B2" t="inlineStr"><is><t>maya@example.test</t></is></c><c r="C2" t="inlineStr"><is><t>Thank you, {{first_name}}!</t></is></c></row></sheetData></worksheet>')}));
  await page.getByLabel("Recipients file").setInputFiles({name:"team.xlsx",mimeType:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",buffer});
  const choice=page.getByRole("dialog").getByRole("checkbox",{name:/Maya Lee/});
  await choice.check();
  await btn(page,"Add selected").click();
  await expect(page.getByLabel("Recipient preview")).toContainText("Thank you, Maya!");
  await expect.poll(()=>f.repo.one("SELECT count(*) n FROM direct_cart_recipients").n).toBe(1);
  await page.reload();
  await expect(sender).toHaveValue("Andrea in People Ops");
  await expect(page.getByLabel("Recipient preview")).toContainText("Thank you, Maya!");
  expect(f.repo.one("SELECT count(*) n FROM direct_email_outbox WHERE kind='recipient'").n).toBe(0);
});
