import {checkBulkLayout} from "./helpers/bulk-layout";
import { unzipSync, strFromU8 } from "fflate";
import { readFileSync } from "node:fs";
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFile } from "node:fs/promises";
import { emptyBilling } from "../src/modules/billing/public";
import { initialStore } from "../src/ui/model";

// Browser-only status fixtures exercise presentation. The API suite separately
// proves that production endpoints reject forged paid state and provider events.
test("mobile purchase receipt stays pending until server-confirmed access, downloads both editions, and handles refund", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const id = "ed99829c-5795-4d66-b142-a67e1e4e9284";
  let entitled = false,
    status = "pending";
  await page.route("**/api/billing/orders/" + id, async (route) =>
    route.fulfill({
      json: {
        order: {
          id,
          product: "event-book",
          targetId: "private-event",
          eventId: "private-event",
          amountMinor: 1499,
          currency: "usd",
          status,
          entitled,
          refundedMinor: status === "refunded" ? 1499 : 0,
          testMode: true,
          snapshot: {
            included_count: 1,
            revision: 1,
            preview: 1,
            cutoff_at: "2026-11-06T12:00:00Z",
          },
        },
      },
    }),
  );
  await page.route("**/api/billing/orders/" + id + "/book", async (route) =>
    route.fulfill({
      json: {
        event: {
          title: "A keepsake & a promise",
          hosts: "Jamie & Riley",
          date: "2026-11-12",
        },
        entries: [
          {
            id: "note-1",
            name: "A loving guest",
            note: "A full note. <script>never execute</script>",
            style: "little-star",
            gif: "cosmic",
            consent: true,
            premium: true,
          },
          {
            id: "note-2",
            name: "Another guest",
            note: "Our warmest wishes.",
            style: "botanical",
            gif: "hearts",
            consent: true,
          },
        ],
      },
    }),
  );
  await page.goto("/checkout/return?order=" + id + "&paid=true");
  await expect(
    page.locator(".purchase-panel").getByRole("status"),
  ).toContainText("We haven’t confirmed a payment yet");
  await expect(
    page.getByRole("button", { name: /Download digital keepsake|Download keepsake archive/ }),
  ).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  entitled = true;
  status = "paid";
  await page.getByRole("button", { name: "Refresh payment status" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Your keepsake is ready.",
  );
  for (const layout of ["editorial", "collage"]) {
    await page.getByLabel("Edition style").selectOption(layout);
    const event = page.waitForEvent("download");
    await page
      .getByRole("button", { name: /Download digital keepsake/ })
      .click();
    const download = await event;
    expect(download.suggestedFilename()).toContain(layout);
    const html = await readFile((await download.path())!, "utf8");
    expect(html).toContain(
      "A full note. &lt;script&gt;never execute&lt;/script&gt;",
    );
    expect(html).toContain('src="data:image/');
    expect(html).toContain('srcset="data:image/svg+xml;base64,');
    expect(html).toContain("Content-Security-Policy");
    expect(html).not.toContain("<script>");
    expect(html).toContain('class="' + layout + '"');
  }
  const archiveDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: /Download keepsake archive/ }).click();
  const archive = await archiveDownload;
  expect(archive.suggestedFilename()).toMatch(/collage-keepsake\.zip$/);
  const files = unzipSync(await readFile((await archive.path())!));
  expect(strFromU8(files["keepsake.html"])).toContain("A keepsake &amp; a promise");
  expect(JSON.parse(strFromU8(files["cards.json"])).cards).toMatchObject([
    { name: "A loving guest", note: "A full note. <script>never execute</script>" },
    { name: "Another guest", note: "Our warmest wishes." },
  ]);
  expect(Object.keys(files).some(path => path.startsWith("artwork/"))).toBe(true);
  entitled = false;
  status = "refunded";
  await page.getByRole("button", { name: "Refresh payment status" }).click();
  await expect(
    page.locator(".purchase-panel").getByRole("status"),
  ).toContainText("fully refunded");
  await expect(
    page.getByRole("button", {
      name: /Download digital keepsake|Download keepsake archive|Return to checkout/,
    }),
  ).toHaveCount(0);
});

test("refreshing an unfinished live card checkout keeps the same purchase available to resume", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const id = "ac99829c-5795-4d66-b142-a67e1e4e9284";
  const prefix = "/api/invitations/checkout-refresh-test-token/billing";
  const back = "/g/checkout-refresh-test-token/review";
  const order = {
    id, product: "premium-card", targetId: "private-draft", eventId: "private-event",
    amountMinor: 299, currency: "usd", status: "pending", entitled: false,
    testMode: false, provider: "stripe", attemptState: "open",
  };
  const hostedUrl = "https://checkout.stripe.com/c/pay/cs_live_Fixture123";
  let checkoutRequests = 0;
  await page.addInitScript(({ id, prefix, back }) => {
    if (!sessionStorage.getItem("dcb-purchase-" + id))
      sessionStorage.setItem("dcb-purchase-" + id, JSON.stringify({ prefix, back }));
  }, { id, prefix, back });
  await page.route("**/api/invitations/checkout-refresh-test-token", (route) =>
    route.fulfill({ json: { csrfToken: "refresh-checkout-fixture" } }));
  await page.route("**" + prefix + "/orders/" + id, (route) =>
    route.fulfill({ json: { order } }));
  await page.route("**" + prefix + "/orders/" + id + "/checkout", (route) => {
    expect(route.request().method()).toBe("POST");
    expect(route.request().headers()["x-csrf-token"]).toBe("refresh-checkout-fixture");
    expect(route.request().postDataJSON()).toEqual({ provider: "stripe" });
    checkoutRequests++;
    return route.fulfill({ json: { order, url: hostedUrl } });
  });
  await page.route(hostedUrl, (route) =>
    route.fulfill({ contentType: "text/html", body: "<h1>Hosted checkout fixture</h1>" }));

  await page.goto("/checkout/return?order=" + id + "&canceled=1");
  const panel = page.locator(".purchase-panel");
  await expect(panel.getByRole("status")).toContainText("We haven’t confirmed a payment yet");
  await page.reload();
  await expect(panel.getByRole("status")).toContainText("If you already paid, refresh");
  await expect(panel).toContainText("$2.99");
  await expect(panel).not.toContainText(/Stripe|Sandbox test mode|Checkout service/);
  await expect(panel.getByRole("link", { name: "Review and send my card", exact: false })).toHaveCount(0);
  expect(checkoutRequests).toBe(0);

  await panel.getByRole("button", { name: "Return to checkout", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Hosted checkout fixture" })).toBeVisible();
  expect(checkoutRequests).toBe(1);
});

test("an invalid or inaccessible purchase cannot reveal private content", async ({
  page,
}) => {
  await page.goto("/checkout/return?order=not-an-order&paid=true");
  await expect(page.getByRole("alert")).toContainText("not valid");
  await expect(
    page.getByRole("button", {
      name: /Download digital keepsake|Download keepsake archive|Return to checkout/,
    }),
  ).toHaveCount(0);
});

test("a paid premium draft returns through the invitation-scoped receipt to review and explicit Send", async ({
  page,
}) => {
  const id = "ad99829c-5795-4d66-b142-a67e1e4e9284",
    token = "public-premium-return-token",
    prefix = "/api/invitations/" + token + "/billing",
    back = "/g/" + token + "/review";
  await page.addInitScript(
    ({ id, prefix, back }) =>
      sessionStorage.setItem(
        "dcb-purchase-" + id,
        JSON.stringify({ prefix, back }),
      ),
    { id, prefix, back },
  );
  let paid = false;
  await page.route("**" + prefix + "/orders/" + id, (route) =>
    route.fulfill({
      json: {
        order: {
          id,
          product: "premium-card",
          targetId: "private-draft",
          eventId: "private-event",
          amountMinor: 499,
          currency: "usd",
          status: paid ? "paid" : "pending",
          entitled: paid,
          refundedMinor: 0,
          testMode: true,
        },
      },
    }),
  );
  await page.goto("/checkout/return?order=" + id + "&paid=true");
  await expect(
    page.locator(".purchase-panel").getByRole("status"),
  ).toContainText("We haven’t confirmed a payment yet");
  await expect(
    page.getByRole("link", { name: "Review and send my card ↗", exact: true }),
  ).toHaveCount(0);
  paid = true;
  await page.getByRole("button", { name: "Refresh payment status" }).click();
  await expect(
    page.getByRole("link", { name: "Review and send my card ↗", exact: true }),
  ).toHaveAttribute("href", back);
  await expect(
    page.locator(".purchase-panel").getByRole("status"),
  ).toContainText("purchase is confirmed");
  await expect(
    page.getByText("Your card is already delivered.", { exact: false }),
  ).toHaveCount(0);
});

test("portable books retain original Studio SVG and painted artwork as offline bytes", async ({
  page,
}) => {
  await page.route("**/api/host/studio-book-review", (route) =>
    route.fulfill({
      json: {
        event: {
          title: "A Studio celebration",
          hosts: "Maya & Oliver",
          date: "June 12, 2027",
        },
        entries: [
          {
            id: "review-vector",
            name: "Avery",
            note: "A note to keep.",
            style: "studio-linen-v1",
          },
          {
            id: "review-painting",
            name: "Riley",
            note: "With love, always.",
            style: "studio-rosewater-v1",
          },
        ],
      },
    }),
  );
  await page.goto("/invitations");
  const downloading = page.waitForEvent("download");
  await page.evaluate(async () => {
    const { savePaidBook } = await import("/src/ui/paid-book.ts");
    await savePaidBook("/api/host/studio-book-review", "editorial");
  });
  const download = await downloading;
  const saved = readFileSync((await download.path())!, "utf8");
  for (const file of ["linen-v1.svg", "rosewater-v1.webp"])
    expect(saved).toContain(
      readFileSync("public/templates/studio/" + file).toString("base64"),
    );
  expect(saved).toContain("data:image/svg+xml;base64,");
  expect(saved).toContain("data:image/webp;base64,");
  expect(saved).not.toContain('src="/templates/studio/');
});

test("purchase methods list available options and prevent unconfigured checkout providers", async ({ page }) => {
  let paypalReady = false;
  // This presentation fixture must not consume the shared sign-in abuse quota;
  // real buyer authorization is covered by the API and connected journey tests.
  const workspace = initialStore();
  const originalId = workspace.events[0].id;
  workspace.events[0].id = "test-baby-shower";
  workspace.entries.forEach((entry) => { if (entry.eventId === originalId) entry.eventId = "test-baby-shower"; });
  await page.route("**/api/host/workspace**", (route) => route.fulfill({ json: workspace }));
  await page.route("**/api/session", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.account = { id: "wallet-fixture-host", name: "Wallet fixture", email: "wallet@example.invalid", role: "host", reducedMotion: false };
    body.csrfToken = "wallet-csrf-fixture";
    body.configuration = {
      ...body.configuration,
      billing: {
        ...emptyBilling, configured: true, enabled: true,
        premiumCards: true, eventBooks: true, earlyBookPreview: true,
        productProviders: {
          "premium-card": { stripe: !paypalReady, paypal: paypalReady },
          "event-book": { stripe: !paypalReady, paypal: paypalReady },
        },
        checkoutProviders: { stripe: !paypalReady, paypal: paypalReady },
        methods: emptyBilling.methods.map((method) => ({
          ...method,
          configured: method.id === "paypal" ? paypalReady
            : method.id !== "amazon_pay" && !paypalReady,
        })),
      },
    };
    await route.fulfill({ response, json: body });
  });
  const id = "bd99829c-5795-4d66-b142-a67e1e4e9284";
  const order = {
    id, product: "event-book", targetId: "test-baby-shower", eventId: "test-baby-shower",
    amountMinor: 1499, currency: "usd", status: "created", entitled: false,
    refundedMinor: 0, testMode: true,
  };
  await page.route("**/api/billing/quotes", (route) => route.fulfill({ json: { order } }));
  await page.goto("/workspace/events/test-baby-shower/book");
  const purchase = page.getByRole("region", { name: "Digital keepsake purchase" });
  for (const name of ["Visa", "Mastercard", "American Express", "Discover", "Apple Pay", "Google Pay"])
    await expect(purchase.getByRole("img", { name, exact: true })).toBeVisible();
  await expect(purchase.getByRole("img", { name: /Amazon Pay|PayPal/ })).toHaveCount(0);
  await purchase.getByRole("button", { name: "Review book purchase" }).click();
  await expect(purchase).toContainText("$14.99");
  await expect(purchase.getByRole("img", { name: "Apple Pay" })).toBeVisible();
  await expect(purchase.getByRole("img", { name: /Amazon Pay|PayPal/ })).toHaveCount(0);
  await expect(purchase.getByRole("radio", { name: /^PayPal/ })).toBeDisabled();
  await expect(purchase.getByRole("button", { name: "Continue to checkout" })).toBeEnabled();
  paypalReady = true;
  await page.reload();
  await purchase.getByRole("button", { name: "Review book purchase" }).click();
  await expect(purchase.getByRole("radio", { name: /^Credit card/ })).toBeDisabled();
  await expect(purchase.getByRole("radio", { name: /^PayPal/ })).toBeChecked();
  await expect(purchase.getByRole("img", { name: "PayPal" })).toBeVisible();
  await expect(purchase.getByRole("img")).toHaveCount(1);
  let requestedProvider = "";
  await page.route("**/api/billing/orders/" + id + "/checkout", (route) => {
    requestedProvider = route.request().postDataJSON().provider;
    return route.fulfill({ json: { order: { ...order, provider: "paypal" },
      url: "https://www.sandbox.paypal.com/checkoutnow?token=TEST1111111111111" } });
  });
  await page.route("https://www.sandbox.paypal.com/**", (route) => route.fulfill({
    contentType: "text/html", body: "<h1>Intercepted PayPal sandbox</h1>",
  }));
  await purchase.getByRole("button", { name: "Continue to PayPal" }).click();
  await expect(page.getByRole("heading", { name: "Intercepted PayPal sandbox" })).toBeVisible();
  expect(requestedProvider).toBe("paypal");
});

test("PayPal approval return requires an explicit CSRF-protected completion action", async ({ page }) => {
  const id = "cd99829c-5795-4d66-b142-a67e1e4e9284";
  let entitled = false, canCapture = false, captures = 0;
  await page.route("**/api/session", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), csrfToken: "capture-csrf-fixture" } });
  });
  await page.route("**/api/billing/orders/" + id, (route) => route.fulfill({ json: {
    order: { id, product: "premium-card", targetId: "private-draft", eventId: "private-event",
      amountMinor: 499, currency: "usd", status: entitled ? "paid" : "pending",
      entitled, refundedMinor: 0, testMode: true, provider: "paypal", attemptState: "open", canCapture },
  } }));
  await page.route("**/api/billing/orders/" + id + "/capture", (route) => {
    expect(route.request().method()).toBe("POST");
    expect(route.request().headers()["x-csrf-token"]).toBe("capture-csrf-fixture");
    expect(route.request().postDataJSON()).toEqual({});
    captures++;
    entitled = true;
    return route.fulfill({ json: { ok: true } });
  });
  await page.goto("/checkout/return?order=" + id + "&token=FORGEDTOKEN123&paid=true&PayerID=forged");
  await expect(page.locator(".purchase-panel").getByRole("status")).toContainText("We haven’t confirmed a payment yet");
  expect(captures).toBe(0);
  await expect(page.getByRole("button", { name: "Complete PayPal test purchase", exact: true })).toHaveCount(0);
  canCapture = true;
  await page.getByRole("button", { name: "Refresh payment status" }).click();
  await expect(page.getByRole("button", { name: "Complete PayPal test purchase", exact: true })).toBeVisible();
  expect(captures).toBe(0);
  await page.getByRole("button", { name: "Complete PayPal test purchase", exact: true }).click();
  await expect(page.locator(".purchase-panel").getByRole("status")).toContainText("purchase is confirmed");
  expect(captures).toBe(1);
});

test("PayPal checkout rejects foreign origins, live checkout, extra query fields and fragments", async ({ page }) => {
  const id = "dd99829c-5795-4d66-b142-a67e1e4e9284";
  const order = { id, product: "premium-card", targetId: "private-draft", eventId: "private-event",
    amountMinor: 499, currency: "usd", status: "pending", entitled: false,
    refundedMinor: 0, testMode: true, provider: "paypal" };
  let url = "";
  await page.route("**/api/billing/orders/" + id, (route) => route.fulfill({ json: { order } }));
  await page.route("**/api/billing/orders/" + id + "/checkout", (route) =>
    route.fulfill({ json: { order, url } }));
  await page.goto("/checkout/return?order=" + id);
  for (const invalid of [
    "https://www.paypal.com/checkoutnow?token=TEST1111111111111",
    "https://www.sandbox.paypal.com.evil.example/checkoutnow?token=TEST1111111111111",
    "https://www.sandbox.paypal.com/checkoutnow?token=TEST1111111111111&redirect=evil",
    "https://www.sandbox.paypal.com/checkoutnow?token=TEST1111111111111#outside",
  ]) {
    url = invalid;
    await page.getByRole("button", { name: "Return to checkout" }).click();
    await expect(page.getByRole("alert")).toContainText("link could not be verified");
    await expect(page).toHaveURL(new RegExp("/checkout/return\\?order=" + id + "$"));
  }
});

test("owner promotion management and developer grants fit phone and desktop layouts", async ({ page }) => {
  const workspace = structuredClone(initialStore());
  await page.route("**/api/host/workspace**", route => route.fulfill({json:workspace}));
  await page.route("**/api/session", async route => {
    const response = await route.fetch();
    const body = await response.json();
    body.account = {id:"owner-fixture",name:"Business Owner",email:"owner@example.test",role:"host",registered:true,adminRole:"owner",reducedMotion:false};
    body.csrfToken = "owner-test-token";
    return route.fulfill({json:body});
  });
  await page.route("**/api/admin/mfa", route => route.fulfill({json:{role:"owner",verified:true,factors:[]}}));
  let promotion: Record<string,unknown> | undefined;
  await page.route("**/api/admin/promotions", route => {
    if (route.request().method()==="POST") {
      expect(route.request().headers()["x-csrf-token"]).toBe("owner-test-token");
      promotion = route.request().postDataJSON();
      expect(promotion).toMatchObject({code:"HOLIDAY2026",kind:"price",value:100,product:"premium-card",audience:"public"});
    }
    return route.fulfill({json:{promotions:promotion?[{...promotion,starts_at:promotion.startsAt,ends_at:promotion.endsAt,max_uses:promotion.maxUses,reserved:0,completed:0,gross_minor:0,enabled:1}]:[]}});
  });
  await page.route("**/api/admin/access", route => route.fulfill({json:{grants:[]}}));
  await page.setViewportSize({width:390,height:844});
  await page.goto("/admin");
  await expect(page.getByRole("heading",{name:"Create a promotion"})).toBeVisible();
  await page.getByLabel("Promotion name").fill("Holiday card offer");
  await page.getByLabel("Code",{exact:true}).fill("HOLIDAY2026");
  await page.getByRole("button",{name:"Create promotion"}).click();
  await expect(page.getByRole("heading",{name:"Holiday card offer · HOLIDAY2026"})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.getByRole("button",{name:"Developer access",exact:true}).click();
  await expect(page.getByLabel("Developer account ID")).toBeVisible();
  await expect(page.getByLabel("Verified developer email")).toBeVisible();
  await page.setViewportSize({width:1440,height:900});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test("bulk discount steps, warning and history fit all sizes", async ({ page }) => {
  const workspace = structuredClone(initialStore());
  await page.route("**/api/host/workspace**", route => route.fulfill({json:workspace}));
  await page.route("**/api/session", async route => {
    const response = await route.fetch();
    const body = await response.json();
    body.account = {id:"owner-fixture",name:"Business Owner",email:"owner@example.test",role:"host",registered:true,adminRole:"owner",reducedMotion:false};
    body.csrfToken = "owner-test-token";
    return route.fulfill({json:body});
  });
  await page.route("**/api/admin/mfa", route => route.fulfill({json:{role:"owner",verified:true,factors:[]}}));

  await page.route("**/api/admin/access", route => route.fulfill({json:{grants:[]}}));
  await page.route("**/api/admin/promotions", route => route.fulfill({json:{promotions:[]}}));
  await page.route("**/api/admin/bulk-discounts", route => route.fulfill({json:{base:299,discounts:[{id:"sample",label:"Family".repeat(6),enabled:1,orders:12,savings:360,starts_at:"2026-12-12",steps:[{kind:"percent",minQuantity:10,value:10}]}]}}));
  await page.goto("/admin");
  await page.getByRole("button",{name:"Bulk discounts"}).click();
  await expect(page.getByText("$26.90",{exact:true})).toBeVisible();
  await page.getByLabel("Percent off",{exact:true}).fill("20");
  await expect(page.getByText(/10 cards will cost less than 8/)).toBeVisible();
  await page.getByRole("button",{name:"Add another step"}).click();
  await checkBulkLayout(page,".discount-admin");
});

test("a closed, purchased keepsake reopens without an offer to buy it again", async ({page})=>{
  const workspace=initialStore();
  const event=workspace.events[0];
  event.status="published";
  event.date="2024-01-03";
  await page.route("**/api/host/workspace**",route=>route.fulfill({json:workspace}));
  await page.route("**/api/session",async route=>{
    const response=await route.fetch();
    const body=await response.json();
    body.account={id:"keepsake-buyer",name:"Test Buyer",email:"test@example.test",role:"host",reducedMotion:false};
    body.csrfToken="test-csrf";
    body.configuration={...body.configuration,billing:{...emptyBilling,enabled:true,configured:true,eventBooks:true,payToKeep:true}};
    await route.fulfill({response,json:body});
  });
  let active=false;
  await page.route("**/api/billing/access/"+event.id,route=>route.fulfill({json:{active,orderId:"fc105056-1517-4c88-aada-fb6b69d27ac7"}}));
  await page.goto("/workspace/events/"+event.id+"/book");
  const section=page.locator(".book-summary");
  await expect(section).toContainText("$14.99");
  await expect(section).toContainText("Guest submissions have closed.");
  active=true;
  await page.reload();
  await expect(section.getByRole("link",{name:"Open purchased edition"})).toBeVisible();
  await expect(section).not.toContainText("$14.99");
  await expect(section).not.toContainText("once cards close");
  await expect(section.getByRole("button",{name:"Review keepsake purchase"})).toHaveCount(0);
});
