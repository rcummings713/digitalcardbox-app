import { test, expect } from "@playwright/test";
import { overlappingCardText, sizeReport, spacingReport } from "./helpers/layout-checks";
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
async function address(page: import("@playwright/test").Page, name = "Sam", paidCollection = false, phone = "+12025550122") {
  await expect(page.locator("#direct-sender-name")).toHaveAttribute("maxlength", "40");
  await expect(page.locator("#direct-sender-name")).toHaveAttribute("aria-describedby", "direct-sender-name-limit");
  await expect(page.locator("#direct-recipient-name")).toHaveAttribute("maxlength", "32");
  await expect(page.locator("#direct-recipient-name")).toHaveAttribute("aria-describedby", "direct-recipient-name-limit");
  await page.getByLabel("Your full name", { exact: true }).fill("Alex Rivera");
  await page
    .getByLabel("Your email for customer support", { exact: true })
    .fill("alex@example.test");
  await page.getByLabel("Recipient’s name", { exact: true }).fill(name);
  await page
    .getByLabel("Recipient’s US mobile number", { exact: true })
    .fill(phone);
  if (paidCollection) {
    await page.getByLabel(/I checked their number and have permission/).check();
  } else {
    await page.getByLabel(/This is a one-time digital card/).check();
    await page.getByLabel(/I agree to the Terms and Privacy notice/).check();
  }
}
test("digital card search lines up with Filters on phones", async ({ page }) => {
  await page.goto("/send");
  const search = page.getByRole("searchbox", { name: "Search templates" });
  const filters = page.getByRole("button", { name: "Filters", exact: true });
  await expect(search).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 390, 430, 594]) {
    await page.setViewportSize({ width, height: width === 594 ? 368 : 844 });
    await expect(filters).toBeVisible();
    const input = (await search.boundingBox())!;
    const button = (await filters.boundingBox())!;
    expect(Math.abs(input.y - button.y)).toBeLessThanOrEqual(1);
    expect(input.height).toBe(button.height);
    expect(button.x - input.x - input.width).toBeGreaterThanOrEqual(8);
  }
});

test("account-free phone flow texts a private card, keeps gifts unconfirmed and offers signup only after sending", async ({
  page,
  browser,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/send");
  await page
    .getByRole("button", { name: "Create blank", exact: true })
    .waitFor();
  await expect(
    page.getByRole("link", { name: "Create an account", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Create blank", exact: true }).click();
  await page.getByRole("button", { name: "Inside right", exact: true }).click();
  const message = page.locator('.editor-stage [data-layer-id="message"]');
  await message.click();
  const edit = page.locator(".editor-stage .design-inline-input");
  await edit.fill(
    "You bring so much happiness to our days. Happy birthday, Sam!",
  );
  await edit.press("Control+Enter");
  await expect(edit).toHaveCount(0);
  if (await page.getByRole("button", { name: "Done", exact: true }).isVisible()) await page.getByRole("button", { name: "Done", exact: true }).click();
  await page
    .getByRole("button", { name: "Continue", exact: true })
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
  await recipient.getByRole("link", { name: "Open Card Box" }).click();
  await expect(recipient.locator(".organizer-card")).toHaveCount(1);
  await expect(recipient.locator(".organizer-card")).toContainText("Alex Rivera");
  await expect(recipient.locator("main")).not.toContainText("Jennifer Carlson");
  await recipient.locator(".organizer-card").click();
  await expect(recipient.locator("#vault-reader")).toContainText("Happy birthday, Sam!");
  await recipient.getByRole("link", { name: "Inbox", exact: true }).click();
  await expect(recipient.getByText("Text-message preferences")).toBeVisible();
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
  await page.locator('[data-layer-id="message"]').click();
  await page.locator(".design-inline-input").fill("A paid private card.");
  await page.locator(".design-inline-input").press("Control+Enter");
  if (await page.getByRole("button", { name: "Done", exact: true }).isVisible()) await page.getByRole("button", { name: "Done", exact: true }).click();
  await page
    .getByRole("button", { name: "Continue", exact: true })
    .click();
  await expect(page.getByLabel("Your mobile number", { exact: true })).toHaveCount(0);
  await address(page, "Jordan", true, "2125550124");
  await page.getByRole("button", { name: "Review my card", exact: true }).click();
  await expect(page.locator(".direct-review-summary")).toContainText(
    "For Jordan at (212) 555-0124.",
  );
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

test("standalone PayPal return fits payment choices, requires capture before Send and offers refund help", async ({page}) => {
  const {createDesign}=await import("../src/modules/design/contracts");
  const id="12345678-1234-4234-8234-123456789abc";
  let captures=0;
  const card={id:"12345678-1234-4234-8234-123456789def",sender:{name:"Fixture Sender",email:"sender@example.test",phone:"+12025550121"},recipient:{name:"Fixture Recipient",phone:"+12025550122"},note:"A private fixture card",design:{...createDesign("card","Birthday","studio-cherry-v1"),premiumEdition:"gilded"},gift:null,giftRevision:1,giftReviewed:false,giftHandoffAt:null,status:"draft",createdAt:new Date().toISOString(),sentAt:null,receiptPath:"/sent/"+"x".repeat(43),cardPath:null,texts:[],refundRequestedAt:null,order:{id,status:"expired",amountMinor:499,currency:"usd",entitled:false,refundedMinor:0,testMode:true,provider:"paypal",attemptState:"expired",canCapture:false}};
  const configuration={available:true,smsMode:"outbox",smsReady:true,premiumReady:true,premiumPriceMinor:499,testMode:true,paymentProviders:{stripe:true,paypal:true},paymentMethods:[{id:"card",label:"Credit card",processor:"stripe",configured:true},{id:"apple_pay",label:"Apple Pay",processor:"stripe",configured:true},{id:"google_pay",label:"Google Pay",processor:"stripe",configured:true},{id:"amazon_pay",label:"Amazon Pay",processor:"stripe",configured:true},{id:"paypal",label:"PayPal",processor:"paypal",configured:true}]};
  const paidCard = {
    ...card,
    order: { ...card.order, status: "paid", entitled: true, attemptState: "paid" },
  };
  await page.route("**/api/direct/**",async route=>{
    const request=route.request(),path=new URL(request.url()).pathname;
    if(path==="/api/direct/session")return route.fulfill({json:{restricted:false,csrfToken:"fixture-csrf",verifiedPhone:"+12025550121",cards:[card],configuration}});
    if(path==="/api/direct/outbox")return route.fulfill({json:{messages:[]}});
    if(path===`/api/direct/orders/${id}`)return route.fulfill({json:{card}});
    if(path===`/api/direct/orders/${id}/capture`){
      expect(request.method()).toBe("POST");expect(request.headers()["x-csrf-token"]).toBe("fixture-csrf");expect(request.postDataJSON()).toEqual({});
      captures++;
      return route.fulfill({ json: { card: paidCard } });
    }
    if (path === `/api/direct/cards/${card.id}/refund-request`) {
      expect(request.method()).toBe("POST");
      expect(request.headers()["x-csrf-token"]).toBe("fixture-csrf");
      expect(request.postDataJSON()).toEqual({ reason: "Duplicate order" });
      return route.fulfill({ json: { card: { ...paidCard, refundRequestedAt: new Date().toISOString() } } });
    }
    return route.fulfill({status:404,json:{error:{message:"Unexpected fixture endpoint"}}});
  });
  await page.goto(`/send?order=${id}`);
  const payment = page.getByRole("group", { name: "Choose how to pay" });
  const help = page.getByText("Get help with this card purchase");
  await expect(payment.getByRole("radio")).toHaveCount(2);
  await expect(help).toHaveCount(0);
  for (const name of ["Visa", "Mastercard", "American Express", "Discover", "Apple Pay", "Google Pay", "Amazon Pay", "PayPal"]) {
    const mark = payment.getByRole("img", { name, exact: true });
    await expect(mark).toBeVisible();
    await expect(mark).toHaveAttribute("src", /^\/images\/payments\/[a-z-]+\.svg$/);
    await mark.evaluate((img: HTMLImageElement) => img.decode());
  }
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const radio of await payment.getByRole("radio").all()) {
      const box = (await radio.boundingBox())!;
      expect(box.width, `Radio at ${width}px`).toBeLessThanOrEqual(box.height + 1);
    }
    expect(await payment.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(await payment.locator("label").evaluateAll(labels => labels.every(label =>
      label.getBoundingClientRect().height >= 44 && label.scrollWidth <= label.clientWidth
    ))).toBe(true);
  }
  await page.getByRole("radio",{name:"Credit card or wallet",exact:true}).check();
  await expect(page.getByRole("radio",{name:"Credit card or wallet",exact:true})).toBeChecked();
  await payment.getByRole("img", { name: "PayPal" }).click();
  const paypal = payment.getByRole("radio", { name: "PayPal" });
  await expect(paypal).toBeChecked();
  await expect(page.getByRole("button", { name: "Continue to PayPal checkout" })).toBeEnabled();
  await paypal.press("ArrowLeft");
  await expect(page.getByRole("button", { name: "Continue to secure checkout" })).toBeEnabled();
  card.order.status="pending";card.order.attemptState="open";card.order.canCapture=true;
  await page.reload();
  await expect(page.getByRole("radio",{name:"Credit card or wallet",exact:true})).toBeDisabled();
  await expect(page.getByRole("button",{name:"Complete PayPal purchase",exact:true})).toBeVisible();
  await expect(paypal).toBeChecked();
  await expect(paypal).toBeDisabled();
  expect(captures).toBe(0);
  await page.getByRole("button",{name:"Complete PayPal purchase",exact:true}).click();
  expect(captures).toBe(1);
  await expect(page.getByRole("button",{name:"Complete PayPal purchase",exact:true})).toHaveCount(0);
  await expect(page.getByRole("button",{name:"Text my card",exact:true})).toBeDisabled();
  await page.getByRole("checkbox",{name:/I have reviewed this card/}).check();
  await expect(page.getByRole("button",{name:"Text my card",exact:true})).toBeEnabled();
  await expect(page.getByText("Order status",{exact:true})).toBeVisible();
  await help.press("Enter");
  const support = page.getByRole("link", { name: "Contact support", exact: true });
  const refund = page.getByRole("button", { name: "Request a refund", exact: true });
  await expect(support).toHaveAttribute("href", "/contact");
  await expect(refund).toBeEnabled();
  const helpPanel = page.locator(".direct-purchase-help");
  await expect(helpPanel).not.toContainText(/premium/i);
  await expect(helpPanel).toContainText("Refunds cover only your card purchase");
  for (const width of [1440, 768, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const report = await spacingReport(page, ".direct-purchase-help");
    expect(report.gaps, `Purchase help at ${width}px`).toEqual([]);
    expect((await support.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(report.smallTargets).toEqual([]);
    expect(report.sidewaysScroll).toBe(false);
  }
  await page.getByLabel(/Reason for refund/).fill("Duplicate order");
  await refund.click();
  await expect(page.getByRole("button", { name: "Refund request received" })).toBeDisabled();
  await expect(support).toBeVisible();

  // A promotion covering the full price still requires checkout before Send.
  card.order = { ...card.order, status: "created", amountMinor: 0, provider: "stripe", attemptState: "", canCapture: false };
  await page.reload();
  await expect(page.getByText(/No payment is due/)).toBeVisible();
  await expect(payment).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Continue to secure checkout" })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Text my card" })).toBeDisabled();
});

test("Details and Review show only the cover and keep the complete preview available", async ({ page }) => {
  await page.route("**/api/direct/session", async route => {
    const response = await route.fetch();
    const data = await response.json();
    data.configuration.paidCollection = true;
    await route.fulfill({ response, json: data });
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/send?template=studio-black-tie-v1");
  const editor = page.getByRole("region", { name: "Personalize your design" });
  for (const [width, height] of [[320, 568], [382, 580], [385, 571]]) {
    await page.setViewportSize({ width, height });
    const canvas = editor.locator(".editor-stage .design-canvas");
    await expect(canvas).toBeInViewport({ ratio: 0.98 });
    expect((await canvas.boundingBox())!.height).toBeGreaterThanOrEqual(200);
    await expect(editor.getByRole("navigation", { name: "Card panels" })).toBeInViewport({ ratio: 0.98 });
    await expect(editor.getByRole("navigation", { name: "Design tools" })).toBeInViewport({ ratio: 0.98 });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await editor.getByRole("button", { name: "Envelope", exact: true }).click();
  await editor.getByRole("button", { name: "To", exact: true }).click();
  await editor.getByRole("textbox", { name: "To", exact: true }).fill("Sam");
  await editor.getByRole("button", { name: "Inside right", exact: true }).click();
  await editor.locator('[data-layer-id="message"]').click();
  await editor.locator(".design-inline-input").fill("This belongs inside.");
  await editor.locator(".design-inline-input").press("Control+Enter");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByLabel("Recipient’s name", { exact: true })).toHaveValue("Sam");
  await address(page, "Jordan", true);
  const details = page.locator(".direct-details-preview .design-canvas");
  await expect(details).toHaveAttribute("data-card-face", "front");
  await expect(details).toContainText("With love, always.");
  await expect(details).not.toContainText("This belongs inside.");
  expect(await overlappingCardText(page, ".direct-details-preview")).toEqual([]);
  const detailBox = (await details.boundingBox())!;
  const totalBox = (await page.locator(".direct-details-preview > p").boundingBox())!;
  expect(Math.abs(detailBox.x - totalBox.x)).toBeLessThanOrEqual(2);
  expect(Math.abs(detailBox.width - totalBox.width)).toBeLessThanOrEqual(2);
  await page.getByRole("button", { name: "Review my card", exact: true }).click();
  const cover = page.locator(".direct-review-card .design-canvas");
  await expect(cover).toHaveAttribute("data-card-face", "front");
  await expect(cover).toContainText("With love, always.");
  await expect(cover).not.toContainText("This belongs inside.");
  for (const [width, height] of [
    [320, 568], [360, 780], [382, 580], [385, 571], [390, 844], [430, 932],
    [594, 368], [669, 867], [768, 1024], [844, 390], [951, 585], [1024, 768],
    [1280, 800], [1440, 900], [1920, 1080], [2560, 1440],
  ]) {
    await page.setViewportSize({ width, height });
    const box = (await cover.boundingBox())!;
    expect(box.width, `${width}×${height} Review width`).toBeGreaterThanOrEqual(139);
    expect(box.width).toBeLessThanOrEqual(width < 768 ? 261 : 301);
    expect(box.height).toBeLessThanOrEqual(height * 0.7 + 1);
    const summary = (await page.locator(".direct-review-summary").boundingBox())!;
    const verification = (await page.locator(".direct-review-verify").boundingBox())!;
    if (width >= 768 || width > height && height <= 500) {
      expect(box.x).toBeGreaterThanOrEqual(summary.x + summary.width);
    } else {
      expect(box.y).toBeGreaterThanOrEqual(summary.y + summary.height);
      expect(verification.y).toBeGreaterThanOrEqual(box.y + box.height);
    }
    expect(await sizeReport(page), `${width}×${height}`).toEqual([]);
    expect(await overlappingCardText(page, ".direct-review-card")).toEqual([]);
  }
  await page.getByRole("button", { name: "Preview card", exact: true }).click();
  const preview = page.getByRole("dialog", { name: "Preview card" });
  await expect(preview).toContainText("Jordan");
  await expect(preview).toContainText("Alex Rivera");
  await preview.getByRole("button", { name: "Skip opening" }).click();
  await preview.getByRole("button", { name: "Next" }).click();
  await expect(preview.getByRole("article", { name: "Inside right" })).toContainText("This belongs inside.");
  await expect(preview.getByRole("article", { name: "Inside left" })).not.toContainText("This belongs inside.");
});

test("Card Studio carries the photo card and optional delivery choices into the existing editor and review", async ({ page }) => {
  await page.route("**/api/direct/session", async route => {
    const response = await route.fetch();
    const data = await response.json();
    data.configuration.paidCollection = true;
    await route.fulfill({ response, json: data });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/cards");
  const upload = page.locator(".studio-fields .photo-upload");
  await expect(upload).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    const area = (await upload.locator("input").boundingBox())!;
    expect(area).toEqual(await upload.boundingBox());
    const firstPhoto = (await page.locator(".studio-photo").first().boundingBox())!;
    expect(firstPhoto.y - area.y - area.height).toBeGreaterThanOrEqual(8);
  }
  await expect(page.locator(".card-example .green-badge")).toHaveText("+$100 via Venmo");
  await page.getByRole("button", { name: "Send a Digital Card", exact: true }).click();
  const sample = page.getByRole("dialog", { name: "Recipient preview" });
  await expect(sample).toContainText("Nothing sent");
  await expect(sample).not.toContainText("$100");
  await expect(sample).not.toContainText(/\b(?:music|songs?|gifs?|soundtrack)\b/i);
  await sample.getByRole("button", { name: "Back" }).click();
  await page.getByLabel("Card Headline").fill("All our best, Sam!");
  await expect(page.locator(".card-example .green-badge")).toHaveCount(0);
  await page.getByLabel("Personal Note").fill("A note for the two of you.");
  await page.getByRole("button", { name: "Inside Note" }).click();
  await expect(page.locator(".studio-note")).toHaveText("A note for the two of you.");
  await page.getByRole("button", { name: "Front & Media" }).click();
  await page.getByRole("button", { name: "2nd Grade Picnic", exact: true }).click();
  await page.getByLabel("Recipient Phone").fill("+12025550122");
  await page.getByRole("button", { name: "$100", exact: true }).click();
  await page.getByRole("button", { name: "Venmo", exact: true }).click();
  const preview = page.getByRole("dialog", { name: "Recipient preview" });
  const send = page.getByRole("button", { name: "Send a Digital Card", exact: true });
  await send.click();
  await expect(preview).toContainText("Nothing sent");
  await expect(preview.locator(".received-cover")).toContainText("All our best, Sam!");
  await expect(preview).toContainText("$100.00 via Venmo");
  await expect(preview).not.toContainText("2025550122");
  await preview.getByRole("button", { name: "Open your card" }).click();
  await expect(page.locator(".card-viewer[open]")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(preview).toBeVisible();
  await preview.getByRole("button", { name: "Back" }).click();
  await expect(send).toBeFocused();
  await expect(page.getByLabel("Recipient Phone")).toHaveValue("+12025550122");
  await send.click();
  await preview.getByRole("button", { name: "Continue to Edit" }).click();
  const editor = page.getByRole("region", { name: "Personalize your design" });
  const canvas = editor.locator(".editor-stage .design-canvas");
  await expect(canvas).toContainText("All our best, Sam!");
  await expect(canvas.locator("[data-overflow]")).toHaveCount(0);
  await editor.getByRole("button", { name: "Inside right", exact: true }).click();
  await expect(canvas).toContainText("A note for the two of you.");
  await page.getByRole("link", { name: "Continue", exact: true }).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.locator(".direct-details-preview")).toContainText("All our best, Sam!");
  await expect(page.locator("#direct-recipient-phone")).toHaveValue("+12025550122");
  await expect(page.locator("#direct-gift-service")).toHaveValue("Venmo");
  await expect(page.locator("#direct-gift-amount")).toHaveValue("100");
  expect(await page.evaluate(() => location.href + JSON.stringify(history.state))).not.toContain("2025550122");
});

test("Personal Card email delivery verifies the sender, opens the private card and shows email preferences", async ({ page, browser }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/send");
  await page.getByRole("button", { name: "Create blank", exact: true }).click();
  await page.getByRole("button", { name: "Inside right", exact: true }).click();
  await page.locator('.editor-stage [data-layer-id="message"]').click();
  const edit = page.locator(".editor-stage .design-inline-input");
  await edit.fill("A little hello from email acceptance.");
  await edit.press("Control+Enter");
  if (await page.getByRole("button", { name: "Done", exact: true }).isVisible()) await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel(/Text me a verification code/).check();
  await page.getByLabel(/This is a one-time digital card/).check();
  await page.getByRole("radio", { name: "Email", exact: true }).check();
  await expect(page.getByLabel(/Email me a verification code/)).not.toBeChecked();
  await expect(page.getByLabel(/This is a one-time digital card/)).not.toBeChecked();
  await page.getByLabel("Your full name", { exact: true }).fill("Email acceptance sender");
  await page.getByLabel("Your email address", { exact: true }).fill("email-acceptance@example.test");
  await page.getByLabel("Recipient’s name", { exact: true }).fill("Email guest");
  await page.getByLabel("Recipient’s email address", { exact: true }).fill("recipient-acceptance@example.test");
  await page.getByLabel(/This is a one-time digital card/).check();
  await page.getByLabel(/I agree to the Terms and Privacy notice/).check();
  await page.getByLabel(/Email me a verification code/).check();
  await page.getByRole("button", { name: "Email my verification code" }).click();
  const outbox = page.locator(".direct-dev-texts").first();
  await expect(outbox).toContainText("verification code:");
  const code = (await outbox.innerText()).match(/code: (\d{6})/)![1];
  await page.getByLabel("Six-digit verification code", { exact: true }).fill(code);
  await page.getByRole("button", { name: "Verify email", exact: true }).click();
  await page.getByRole("button", { name: "Review my card & delivery" }).click();
  await expect(page.getByRole("heading", { name: "One last look." })).toBeVisible();
  await page.getByLabel(/I have reviewed this card and the recipient/).check();
  await page.getByRole("button", { name: "Email my card", exact: true }).click();
  await expect(page.getByText("Recipient card email")).toBeVisible();
  const link = await page.locator(".direct-dev-texts article").filter({ hasText: /^recipient/ }).getByRole("link", { name: "Open this private link" }).getAttribute("href");
  expect(link).toMatch(/^\/card\//);
  const guest = await browser.newContext();
  try {
    const received = await guest.newPage();
    await received.goto(new URL(link!, page.url()).href);
    await expect(received.getByRole("heading", { name: "Email guest, Email acceptance sender sent you a card." })).toBeVisible();
    await expect(received.getByText("email-acceptance@example.test")).toHaveCount(0);
    await received.getByText("Email preferences", { exact: true }).click();
    await expect(received.getByRole("button", { name: "Stop future card emails to my address" })).toBeVisible();
  } finally { await guest.close(); }
});
