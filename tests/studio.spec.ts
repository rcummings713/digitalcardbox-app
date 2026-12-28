import { test, expect } from "@playwright/test";
import { controlRowReport, fixedBarReport } from "./helpers/layout-checks";
import AxeBuilder from "@axe-core/playwright";

for (const route of ["/cards", "/invitations", "/save-the-dates"]) {
  test(
    route + " offers a searchable grid with a blank canvas and fixed tools",
    async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(route);
      await expect(
        page.locator(".template-gallery :is(.blank-template, .template-choice)").first(),
      ).toHaveText(/Create blank/);
      await expect(
        page.locator(".template-gallery :is(.blank-template, .template-choice)").nth(4),
      ).toBeVisible();
      await page
        .getByLabel("Search templates", { exact: true })
        .fill("zzzz-no-matching-template");
      await expect(page.locator(".template-gallery :is(.blank-template, .template-choice)")).toHaveCount(1);
      await page.getByLabel("Search templates", { exact: true }).fill("");
      await page
        .getByRole("button", { name: "Create blank", exact: true })
        .click();
      await expect(page.locator(".design-canvas .card-art")).toHaveCount(0);
      if (route === "/cards") await page.getByRole("button", { name: "Inside right", exact: true }).click();
      await page.locator('[data-layer-id="message"]').click();
      await page
        .locator(".design-inline-input")
        .fill("Our own words on a blank design.");
      await page.locator(".design-inline-input").press("Control+Enter");
      await page.getByRole("button", { name: "Styles", exact: true }).click();
      await page.getByLabel("Typography", { exact: true }).selectOption("sans");
      if (
        await page
          .getByRole("button", { name: "Done", exact: true })
          .isVisible()
      )
        await page.getByRole("button", { name: "Done", exact: true }).click();
      await expect(page.locator(".design-canvas")).toContainText(
        "Our own words on a blank design.",
      );
      expect(
        (
          await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
            .analyze()
        ).violations,
      ).toEqual([]);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await expect(
        page.getByText("Export editable design", { exact: true }),
      ).toHaveCount(0);
      await expect(
        page.getByRole("button", { name: "Add a GIF", exact: true }),
      ).toHaveCount(0);
    },
  );
}

test("invitation category filter stays inside the host event", async ({
  page,
}) => {
  await page.goto("/workspace");
  await page
    .getByLabel("Email address", { exact: true })
    .fill("host@digitalcardbox.test");
  await page.getByLabel("Password", { exact: true }).fill("CardBoxReview!2026");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "A little hello",
  );
  await page.goto("/workspace/events/test-baby-shower/invitation");
  await expect(page.getByLabel("Design category")).toBeVisible();
  await page.getByLabel("Design category").selectOption("save-the-date");
  await page.getByRole("button", { name: "Create blank", exact: true }).click();
  await page.locator('[data-layer-id="message"]').click();
  await page.locator(".design-inline-input").fill("Save our date.");
  await page.locator(".design-inline-input").press("Control+Enter");
  if (await page.getByRole("button", { name: "Done", exact: true }).isVisible())
    await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.getByRole("button", { name: "Save design", exact: true }).click();
  await expect(page.getByRole("heading",{name:"Saved designs"})).toBeVisible();
  await expect(page.getByRole("button",{name:/Edit Save the date/})).toBeVisible();
  await page.getByRole("link", { name: "Card boxes", exact: true }).click();
  await expect(page).toHaveURL(/\/workspace$/);
});

test("hosts can choose one saved version and review individual and CSV recipients", async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await page.goto("/workspace");
  await page.getByLabel("Email address",{exact:true}).fill("host@digitalcardbox.test");
  await page.getByLabel("Password",{exact:true}).fill("CardBoxReview!2026");
  await page.getByRole("button",{name:"Sign in",exact:true}).click();
  await expect(page.getByRole("heading",{level:1})).toContainText("A little hello");
  await page.goto("/workspace/events/test-baby-shower/invitation");
  for(const title of ["Garden version","Modern version"]) {
    await page.getByRole("button",{name:"Create blank",exact:true}).click();
    await page.getByLabel("Design name",{exact:true}).fill(title);
    const tools=page.getByRole("navigation",{name:"Design tools"});
    await tools.getByRole("button",{name:"Styles",exact:true}).click();
    await expect(tools.getByRole("button",{name:"Styles",exact:true})).toHaveAttribute("aria-pressed","true");
    await page.getByRole("region", { name: "Styles tools" }).getByRole("button", { name: "Done", exact: true }).click();
    await page.getByRole("button",{name:"Save design",exact:true}).click();
    await expect(page.getByRole("button",{name:"Edit "+title,exact:true})).toBeVisible();
  }
  await page.getByRole("link",{name:"Invite & share ↗",exact:true}).click();
  await expect(page.locator(".saved-stationery-row")).toBeVisible();
  await page.setViewportSize({width:1440,height:900});
  expect(await controlRowReport(page, ".saved-stationery-row")).toEqual([]);
  await page.setViewportSize({width:390,height:844});
  expect(await fixedBarReport(page)).toEqual([]);
  const tabs = page.getByRole("navigation", { name: "Card box tabs" });
  await expect(tabs).toHaveCSS("position", "fixed");
  await page.setViewportSize({ width: 382, height: 580 });
  await expect(tabs).toHaveCSS("position", "static");
  await expect(tabs.getByRole("link", { name: "Share", exact: true })).toHaveAttribute("aria-current", "page");
  await page.getByLabel("Saved design", { exact: true }).selectOption({ label: "Garden version" });
  const useDesign = page.getByRole("button", { name: "Use this design", exact: true });
  await useDesign.click();
  const section = page.locator(".stationery-delivery");
  const summary = section.getByText("Selected: Garden version", { exact: true });
  await expect(summary).toBeVisible();
  const buttonBox = (await useDesign.boundingBox())!;
  const summaryBox = (await summary.boundingBox())!;
  expect(summaryBox.y - (buttonBox.y + buttonBox.height)).toBeGreaterThanOrEqual(12);
  await expect(tabs).not.toBeInViewport();
  const email = section.getByRole("textbox", { name: "Email", exact: true });
  await expect(email).toHaveCSS("font-size", "16px");
  await email.click();
  await expect(email).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(382);
  await section.getByLabel("Name (optional)", { exact: true }).fill("Alex");
  await section.getByLabel("Phone",{exact:true}).fill("+14155550123");
  await section.getByRole("button",{name:"Add guest",exact:true}).click();
  await section.getByLabel("Upload guest CSV",{exact:true}).setInputFiles({
    name:"guests.csv",mimeType:"text/csv",buffer:Buffer.from('name,email,phone\r\n"River, Jordan",river@example.test,+14155550124\r\n'),
  });
  await section.getByRole("button",{name:"Review recipients",exact:true}).click();
  await expect(section.getByText("Review 2 guests for",{exact:false})).toBeVisible();
  await section.getByRole("checkbox",{name:"These guests agreed to receive this event message."}).check();
  await section.getByRole("button",{name:"Send invitations",exact:true}).click();
  await expect(section.getByText("Test outbox",{exact:true})).toHaveCount(3);
  await section.getByRole("link",{name:"Open the sent design ↗",exact:true}).click();
  await expect(page.getByRole("link",{name:"Open the card box ↗",exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test("blank editor adds colored text and privately imports a Canva-style export on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/invitations");
  await page.getByRole("button", { name: "Create blank", exact: true }).click();
  await page.getByRole("button", { name: "Styles", exact: true }).click();
  await page.getByLabel("Background color", { exact: true }).fill("#f4e8ff");
  await page.getByRole("button", { name: "Text", exact: true }).click();
  await page.getByRole("button", { name: "Add text" }).click();
  await page.getByLabel("Text style preset").selectOption("heading");
  await page.getByLabel("Text color", { exact: true }).fill("#443366");
  await page.getByLabel("Extra text", { exact: true }).fill("Editable heading");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("button", { name: "Pink flowers", exact: true }).click();
  await page.getByText("Import from Canva", { exact: true }).click();
  await page.getByLabel("Choose Canva export").setInputFiles("public/images/flowers.jpg");
  await expect(page.locator('.studio-image-layer img[src^="/api/studio/art/"]')).toHaveJSProperty("complete", true);
  await expect(page.locator('.studio-image-layer img[src^="/api/studio/art/"]')).not.toHaveJSProperty("naturalWidth", 0);
  await expect(page.locator(".studio-image-layer")).toHaveCount(2);
  await expect(page.locator(".design-canvas")).toContainText("Editable heading");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.reload();
  await expect(page.locator(".studio-image-layer")).toHaveCount(2);
  await expect(page.locator(".design-canvas")).toContainText("Editable heading");
});

test("a phone blank card can combine a photo frame, paper, border and an inside message", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/cards");
  await page.getByRole("button", { name: "Create blank", exact: true }).click();
  await page.getByRole("button", { name: "Decor", exact: true }).click();
  await page.getByRole("button", { name: "Arch photo", exact: true }).click();
  await page.getByRole("button", { name: "Border", exact: true }).click();
  await page.getByLabel("Paper texture").selectOption("linen");
  await expect(page.locator('.studio-image-layer[data-frame="arch"]')).toBeVisible();
  await expect(page.locator('.design-canvas .panel-artwork[data-decoration="border"]')).toBeVisible();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.getByRole("button", { name: "Inside right", exact: true }).click();
  await page.locator('.editor-stage button[data-layer-id="message"]').click();
  await page.getByLabel("Your message", { exact: true }).fill("For every wonderful tomorrow.");
  await page.getByRole("button", { name: "Preview as recipient", exact: true }).click();
  const viewer = page.getByRole("dialog", { name: "Preview as recipient" });
  await viewer.getByRole("button", { name: /Tap to open/ }).click();
  await viewer.getByRole("button", { name: /^Inside right, page/ }).click();
  await expect(viewer.getByRole("article", { name: "Inside right" })).toContainText("For every wonderful tomorrow.");
});

test("a photo can be dragged, resized and rotated on the card", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/cards");
  await page.getByRole("button", { name: "Create blank", exact: true }).click();
  await page.getByRole("button", { name: "Decor", exact: true }).click();
  await page.getByRole("button", { name: "Arch photo", exact: true }).click();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  const layer = page.locator(".studio-image-layer");
  const photo = page.getByRole("button", { name: /^Select image:/ });
  const previous = await layer.evaluate(node => (node as HTMLElement).style.left);
  const bounds = (await photo.boundingBox())!;
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width / 2 + 31, bounds.y + bounds.height / 2 + 13, { steps: 5 });
  await page.mouse.up();
  expect(await layer.evaluate(node => (node as HTMLElement).style.left)).not.toEqual(previous);
  const resize = page.getByRole("button", { name: /^Resize image:/ });
  const oldWidth = await layer.evaluate(node => (node as HTMLElement).style.width);
  await resize.press("ArrowRight");
  expect(await layer.evaluate(node => (node as HTMLElement).style.width)).not.toEqual(oldWidth);
  await page.getByRole("button", { name: /^Rotate image:/ }).press("ArrowRight");
  await expect(layer).toHaveCSS("transform", /matrix/);
});

test("a funny card and the recipient use the same pages, layers and envelope", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/cards");
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  const filters = page.getByRole("dialog", { name: "Filter templates" });
  await filters.getByRole("checkbox", { name: /^Funny/ }).check();
  await filters.getByRole("button", { name: /^Show .* designs/ }).click();
  const candles = page.getByRole("button", { name: "Fire Department on Standby", exact: true });
  const showMore = page.getByRole("button", { name: /^Show \d+ more$/ });
  while (!await candles.count() && await showMore.count()) await showMore.click();
  await candles.click();
  const editor = page.getByRole("region", { name: "Personalize your design" });
  const front = editor.locator('[data-card-face="front"]');
  await expect(front).toContainText("Another year older.");
  await expect(front.locator('[data-layer-id="message"], [data-layer-id="signature"]')).toHaveCount(0);
  await editor.getByRole("button", { name: "Inside right", exact: true }).click();
  await expect(editor.locator('[data-card-face="insideRight"]')).toContainText("the candles need their own cake");
  await editor.getByRole("button", { name: "Add", exact: true }).click();
  await editor.getByRole("button", { name: "Pink flowers", exact: true }).click();
  await editor.getByRole("button", { name: "Layers", exact: true }).click();
  await editor.getByLabel("Arrange Pink flowers").selectOption({ label: "To front" });
  const image = editor.locator(".studio-image-layer");
  const punchline = editor.locator('[data-layer-id="punchline"]');
  const depth = (element: Element) => Number(getComputedStyle(element).zIndex);
  expect(await image.evaluate(depth)).toBeGreaterThan(await punchline.evaluate(depth));
  await editor.getByRole("button", { name: "Done", exact: true }).click();
  await editor.getByRole("button", { name: "Envelope", exact: true }).click();
  await editor.getByRole("button", { name: "Liner", exact: true }).click();
  await editor.getByRole("group", { name: "Liner", exact: true }).getByRole("button", { name: "Gingham", exact: true }).click();
  await expect(editor.getByRole("img", { name: "Envelope and liner preview" })).toHaveAttribute("data-liner", "gingham");
  await editor.getByRole("button", { name: "Preview as recipient" }).click();
  const viewer = page.getByRole("dialog", { name: "Preview as recipient" });
  await expect(viewer.locator(".card-envelope-stage")).toHaveAttribute("data-liner", "gingham");
  await viewer.getByRole("button", { name: /Tap to open/ }).click();
  await expect(viewer.getByRole("article", { name: "Front" })).toContainText("Another year older.");
  await viewer.getByRole("button", { name: /^Inside right, page/ }).click();
  await expect(viewer.getByRole("article", { name: "Inside right" })).toContainText("the candles need their own cake");
});
