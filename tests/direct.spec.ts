import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
async function verify(page: import("@playwright/test").Page, phone: string, next = "Review my card & delivery") {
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
      name: next,
      exact: true,
    }),
  ).toBeEnabled();
}
async function address(page: import("@playwright/test").Page, name = "Sam", paidCollection = false) {
  await page.getByLabel("Your full name", { exact: true }).fill("Alex Rivera");
  await page
    .getByLabel("Your email for customer support", { exact: true })
    .fill("alex@example.test");
  await page.getByLabel("Recipient’s name", { exact: true }).fill(name);
  await page
    .getByLabel("Recipient’s US mobile number", { exact: true })
    .fill("+12025550122");
  if (paidCollection) {
    await page.getByLabel(/I checked their number and have permission/).check();
  } else {
    await page.getByLabel(/This is a one-time personal card/).check();
    await page.getByLabel(/I agree to the Terms and Privacy notice/).check();
  }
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
  await page.getByRole("button", { name: "Create blank", exact: true }).click();
  await page.getByRole("button", { name: "Inside right", exact: true }).click();
  const message = page.locator('.editor-stage [data-layer-id="message"]');
  await message.dblclick();
  const edit = page.locator(".editor-stage .design-inline-input");
  await edit.fill(
    "You bring so much happiness to our days. Happy birthday, Sam!",
  );
  await edit.press("Control+Enter");
  await expect(edit).toHaveCount(0);
  if (await page.getByRole("button", { name: "Done", exact: true }).isVisible()) await page.getByRole("button", { name: "Done", exact: true }).click();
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
  await expect(recipient.locator(".site-header, .site-footer")).toHaveCount(0);
  await recipient.getByRole("button", { name: /Open your card/ }).click();
  const email = page.getByRole("link", { name: "Share from my email app" });
  await expect(email).toHaveAttribute("href", /^mailto:/);
  expect(decodeURIComponent((await email.getAttribute("href"))!)).toContain(href);
  expect(decodeURIComponent((await email.getAttribute("href"))!)).not.toContain("/sent/");
  const viewer = recipient.getByRole("dialog", { name: "Open your card" });
  await viewer.getByRole("button", { name: "Skip opening" }).click();
  await viewer.getByRole("button", { name: /^Inside right, page/ }).click();
  await expect(viewer.getByRole("article", { name: "Inside right", exact: true })).toContainText("Happy birthday, Sam!");
  await viewer.getByRole("button", { name: "Close", exact: true }).click();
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
  await page.route("**/api/direct/session", async route => {
    const response = await route.fetch();
    const data = await response.json();
    data.configuration.paidCollection = true;
    await route.fulfill({ response, json: data });
  });
  await page.goto("/send");
  await page.getByRole("button", { name: "Little Meadow", exact: true }).click();
  await expect(page.getByRole("button", { name: "Front", exact: true })).toHaveAttribute("aria-pressed", "true");
  const toolbar = await page.getByRole("navigation", { name: "Design tools" }).boundingBox();
  const canvas = await page.locator(".design-editor .design-canvas").boundingBox();
  expect(toolbar!.x + toolbar!.width).toBeLessThanOrEqual(canvas!.x);
  await page.getByRole("button", { name: "Inside right", exact: true }).click();
  await page.locator('[data-layer-id="message"]').dblclick();
  await page.locator(".design-inline-input").fill("A paid private card.");
  await page.locator(".design-inline-input").press("Control+Enter");
  if (await page.getByRole("button", { name: "Done", exact: true }).isVisible()) await page.getByRole("button", { name: "Done", exact: true }).click();
  await page
    .getByRole("button", { name: /^Continue · \$/ })
    .click();
  await expect(page.getByLabel("Your mobile number", { exact: true })).toHaveCount(0);
  await address(page, "Jordan", true);
  await page.getByRole("button", { name: "Review my card", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Review your card" })).toBeVisible();
  await verify(page, "+12025550131", "Continue to checkout");
  await page.getByRole("button", { name: "Continue to checkout" }).click();
  await expect(
    page.getByText("Card · $4.99", { exact: true }),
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

test("standalone PayPal return lists all methods, requires explicit capture, and still waits for Send", async ({page}) => {
  const {createDesign}=await import("../src/modules/design/contracts");
  const id="12345678-1234-4234-8234-123456789abc";
  let captures=0;
  const card={id:"12345678-1234-4234-8234-123456789def",sender:{name:"Fixture Sender",email:"sender@example.test",phone:"+12025550121"},recipient:{name:"Fixture Recipient",phone:"+12025550122"},note:"A private fixture card",design:{...createDesign("card","Birthday","studio-cherry-v1"),premiumEdition:"gilded"},gift:null,giftRevision:1,giftReviewed:false,giftHandoffAt:null,status:"draft",createdAt:new Date().toISOString(),sentAt:null,receiptPath:"/sent/"+"x".repeat(43),cardPath:null,texts:[],refundRequestedAt:null,order:{id,status:"expired",amountMinor:499,currency:"usd",entitled:false,refundedMinor:0,testMode:true,provider:"paypal",attemptState:"expired",canCapture:false}};
  const configuration={available:true,smsMode:"outbox",smsReady:true,premiumReady:true,premiumPriceMinor:499,testMode:true,paymentProviders:{stripe:true,paypal:true},paymentMethods:[{id:"card",label:"Credit card",processor:"stripe",configured:true},{id:"apple_pay",label:"Apple Pay",processor:"stripe",configured:true},{id:"google_pay",label:"Google Pay",processor:"stripe",configured:true},{id:"amazon_pay",label:"Amazon Pay",processor:"stripe",configured:true},{id:"paypal",label:"PayPal",processor:"paypal",configured:true}]};
  await page.route("**/api/direct/**",async route=>{
    const request=route.request(),path=new URL(request.url()).pathname;
    if(path==="/api/direct/session")return route.fulfill({json:{restricted:false,csrfToken:"fixture-csrf",verifiedPhone:"+12025550121",cards:[card],configuration}});
    if(path==="/api/direct/outbox")return route.fulfill({json:{messages:[]}});
    if(path===`/api/direct/orders/${id}`)return route.fulfill({json:{card}});
    if(path===`/api/direct/orders/${id}/capture`){
      expect(request.method()).toBe("POST");expect(request.headers()["x-csrf-token"]).toBe("fixture-csrf");expect(request.postDataJSON()).toEqual({});
      captures++;return route.fulfill({json:{card:{...card,order:{...card.order,status:"paid",entitled:true,canCapture:false,attemptState:"paid"}}}});
    }
    return route.fulfill({status:404,json:{error:{message:"Unexpected fixture endpoint"}}});
  });
  await page.goto(`/send?order=${id}`);
  await page.getByRole("radio",{name:"Credit card or eligible wallet",exact:true}).check();
  await expect(page.getByRole("radio",{name:"Credit card or eligible wallet",exact:true})).toBeChecked();
  card.order.status="pending";card.order.attemptState="open";card.order.canCapture=true;
  await page.reload();
  await expect(page.getByRole("radio",{name:"Credit card or eligible wallet",exact:true})).toBeDisabled();
  await expect(page.getByRole("button",{name:"Complete PayPal purchase",exact:true})).toBeVisible();
  const methods=page.locator(".purchase-methods");
  for(const label of ["Credit card","Apple Pay","Google Pay","Amazon Pay","PayPal"])await expect(methods.getByRole("listitem").filter({hasText:label})).toBeVisible();
  expect(captures).toBe(0);
  await page.getByRole("button",{name:"Complete PayPal purchase",exact:true}).click();
  expect(captures).toBe(1);
  await expect(page.getByRole("button",{name:"Complete PayPal purchase",exact:true})).toHaveCount(0);
  await expect(page.getByRole("button",{name:"Text my card",exact:true})).toBeDisabled();
  await page.getByRole("checkbox",{name:/I have reviewed this card/}).check();
  await expect(page.getByRole("button",{name:"Text my card",exact:true})).toBeEnabled();
  await expect(page.getByText("Order status",{exact:true})).toBeVisible();
});
