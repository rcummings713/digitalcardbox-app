import {checkBulkLayout} from "./helpers/bulk-layout";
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
      await page.getByRole("button", { name: "Deselect", exact: true }).click();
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
    "My Card Boxes",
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
  await page.getByRole("link", { name: "My Card Boxes", exact: true }).click();
  await expect(page).toHaveURL(/\/workspace$/);
});

test("hosts can choose one saved version and review individual and CSV recipients", async ({page}) => {
  test.setTimeout(180000);
  await page.setViewportSize({width:390,height:844});
  await page.goto("/workspace");
  await page.getByLabel("Email address",{exact:true}).fill("host@digitalcardbox.test");
  await page.getByLabel("Password",{exact:true}).fill("CardBoxReview!2026");
  await page.getByRole("button",{name:"Sign in",exact:true}).click();
  await expect(page.getByRole("heading",{level:1})).toContainText("My Card Boxes");
  await page.goto("/workspace/events/test-baby-shower/invitation");
  await page.addInitScript(()=>Object.defineProperty(navigator,"userAgent",{value:"iPhone",configurable:true}));
  await page.evaluate(()=>Object.defineProperty(navigator,"userAgent",{value:"iPhone",configurable:true}));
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
  const choose = page.getByRole("link", { name: "Choose an invitation design", exact: true });
  await expect(choose).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const before = await choose.evaluate(link => link.getBoundingClientRect().top + scrollY);
  await page.getByText("Use a saved design", { exact: true }).click();
  await expect(page.locator(".saved-stationery-row")).toBeVisible();
  const after = await choose.evaluate(link => link.getBoundingClientRect().top + scrollY);
  expect(Math.abs(after - before)).toBeLessThanOrEqual(1);
  for (const width of [390, 1024, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    const controls = page.locator(".saved-stationery-row :is(select,button)");
    await expect(controls).toHaveCount(2);
    const sizes = await controls.evaluateAll(items => items.map(item => item.getBoundingClientRect().height));
    expect(sizes).toEqual([44, 44]);
    expect(await controlRowReport(page, ".saved-stationery-row")).toEqual([]);
    expect(await fixedBarReport(page)).toEqual([]);
  }
  await page.setViewportSize({width:390,height:844});
  await page.getByLabel("Saved design",{exact:true}).selectOption({label:"Garden version"});
  await page.getByRole("button",{name:"Use this design",exact:true}).click();
  const section=page.locator(".stationery-delivery");
  const people=section.getByRole("dialog",{name:"Choose people"});
  await section.getByRole("button",{name:"Choose from contacts"}).click();
  await expect(section.getByText("Open Contacts and tap Lists.")).toBeVisible();
  const fileChooser=page.waitForEvent("filechooser");
  await section.getByRole("button",{name:"Choose the contacts file"}).click();
  await (await fileChooser).setFiles({name:"family.vcf",mimeType:"text/vcard",buffer:Buffer.from(
   "BEGIN:VCARD\r\nVERSION:3.0\r\nFN:Maya Lee\r\nEMAIL:maya@example.test\r\nEND:VCARD\r\nBEGIN:VCARD\r\nVERSION:3.0\r\nFN:Mom\r\nTEL:2025550199\r\nEND:VCARD"
  )});
  await expect(people.locator(":checked")).toHaveCount(0);
  await checkBulkLayout(page,".contact-dialog[open]");
  await people.getByRole("checkbox",{name:/Mom/}).check();
  await people.getByRole("button",{name:"Add selected"}).click();
  await section.getByRole("button",{name:"Add details for Mom"}).click();
  const number=section.getByLabel("Enter a US mobile number");
  await expect(number).toHaveValue("");
  await number.fill("2025550198");
  await section.getByRole("button",{name:"Save details"}).click();
  await expect(section.getByText(/12025550198/)).toBeVisible();
  await section.getByRole("button",{name:"Remove Mom"}).click();
  await page.evaluate(()=>{
   Object.defineProperty(window,"ContactsManager",{value:{}});
   Object.defineProperty(navigator,"contacts",{value:{select:async(fields:string[],options:{multiple:boolean})=>{
    if(fields.join(",")!=="name,email"||!options.multiple)throw Error("Unexpected contact request");
    return [{name:["Selected on device"],email:["bad","device@example.test"],tel:["2025550101"]}];
   }}});
  });
  await section.getByRole("button",{name:"Choose from contacts"}).click();
  await expect(people.getByRole("checkbox",{name:/device@example.test/})).not.toBeChecked();
  await expect(people.getByText(/2025550101/)).toHaveCount(0);
  await people.getByRole("button",{name:"Cancel"}).click();
  await section.getByRole("textbox",{name:/Type or paste/}).fill("Alex (415) 555-0123");
  await section.getByRole("button",{name:"Add people",exact:true}).click();
  await section.getByLabel("Recipients file",{exact:true}).setInputFiles({
    name:"guests.csv",mimeType:"text/csv",buffer:Buffer.from('name,email,phone\r\n"River, Jordan",river@example.test,+14155550124\r\nSkip,skip@example.test,+14155550125\r\n'),
  });
  const dialog=section.getByRole("dialog",{name:"Choose people"});
  await expect(dialog.getByText(/didn’t use the phone/)).toBeVisible();
  await expect(dialog.locator("input:checked")).toHaveCount(0);
  await dialog.getByRole("checkbox",{name:/River/}).check();
  await dialog.getByRole("button",{name:"Add selected"}).click();
  await expect(section.getByText("skip@example.test")).toHaveCount(0);
  await checkBulkLayout(page,".recipient-picker");
  await section.getByLabel("Recipients file",{exact:true}).setInputFiles({name:"long.csv",mimeType:"text/csv",buffer:Buffer.from("name,email\n"+"Alex".repeat(20)+","+"a".repeat(60)+"@example.test")});
  await checkBulkLayout(page,".contact-dialog[open]");
  await people.getByRole("checkbox").check();
  await people.getByRole("button",{name:"Add selected"}).click();
  await checkBulkLayout(page,".recipient-picker");
  await section.getByRole("button",{name:"Check everything",exact:true}).click();
  await expect(section.getByText("Nothing is sent or charged yet.")).toBeVisible();
  await section.getByRole("button",{name:"Next",exact:true}).click();
  await section.getByRole("button",{name:"Next",exact:true}).click();
  await checkBulkLayout(page,".bulk-review");
  await section.getByRole("button",{name:"Edit recipients"}).click();
  await section.getByRole("button",{name:"Remove "+"Alex".repeat(20),exact:true}).click();
  const sent=page.waitForRequest(r=>r.url().endsWith("/stationery/send")&&r.method()==="POST");
  await section.getByRole("button",{name:"Check everything",exact:true}).click();
  await expect(section.getByText("Nothing is sent or charged yet.")).toBeVisible();
  const send=section.getByRole("button",{name:"Send 2 invitations",exact:true});
  await checkBulkLayout(page,".bulk-review");
  await expect(send).toBeDisabled();
  await section.getByRole("checkbox",{name:/I know these people/}).check();
  await section.getByRole("checkbox",{name:/I agree to the Terms/}).check();
  await expect(send).toBeDisabled();
  await section.getByRole("checkbox",{name:/Each person I.m texting/}).check();
  await send.click();
  const payload=(await sent).postData()!;
  expect(payload).not.toMatch(/skip@example|device@example|maya@example|5550199|5550124|5550125/);
  expect(payload).toContain("river@example.test");
  await expect(section.locator(".stationery-history li")).toHaveCount(2);
  await section.getByRole("link",{name:"Open the sent design ↗",exact:true}).click();
  await expect(page.getByRole("link",{name:"Open the card box ↗",exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test("blank editor adds colored text and privately imports a background image on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/invitations");
  await page.getByRole("button", { name: "Create blank", exact: true }).click();
  await page.getByRole("button", { name: "Styles", exact: true }).click();
  await page.getByLabel("Background color", { exact: true }).fill("#f4e8ff");
  await page.getByRole("button", { name: "Text", exact: true }).click();
  await page.getByRole("button", { name: "Add a text box" }).click();
  await page.getByLabel("Text style preset").selectOption("heading");
  await page.getByLabel("Text color", { exact: true }).fill("#443366");
  await page.getByLabel("Extra text", { exact: true }).fill("Editable heading");
  await page.getByRole("button", { name: "Elements", exact: true }).click();
  await page.getByRole("searchbox", { name: "Search elements" }).fill("pink flowers");
  await page.getByRole("button", { name: "Pink flowers", exact: true }).click();
  await page.getByRole("button", { name: "Uploads", exact: true }).click();
  await page.getByText("Import a background image", { exact: true }).click();
  await page.getByLabel("Choose a background image").setInputFiles("public/images/flowers.jpg");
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
  await page.getByRole("button", { name: "Elements", exact: true }).click();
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
  await viewer.getByRole("button", { name: "Skip opening" }).click();
  await viewer.getByRole("button", { name: /^Inside right, page/ }).click();
  await expect(viewer.getByRole("article", { name: "Inside right" })).toContainText("For every wonderful tomorrow.");
});

test("a photo can be dragged, resized and rotated on the card", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/cards");
  await page.getByRole("button", { name: "Create blank", exact: true }).click();
  await page.getByRole("button", { name: "Elements", exact: true }).click();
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
  const previousStyle = await layer.getAttribute("style");
  await page.getByRole("button", { name: "Replace", exact: true }).click();
  await page.getByRole("group", { name: "Replace" }).getByRole("button", { name: "A quiet moment" }).click();
  await expect(layer.locator("img")).toHaveAttribute("src", "/images/tea.jpg");
  await expect(layer).toHaveAttribute("style", previousStyle!);
  await expect(layer).toHaveAttribute("data-frame", "arch");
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
  await editor.getByRole("button", { name: "Elements", exact: true }).click();
  await editor.getByRole("searchbox", { name: "Search elements" }).fill("pink flowers");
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
  await viewer.getByRole("button", { name: "Skip opening" }).click();
  await expect(viewer.getByRole("article", { name: "Front" })).toContainText("Another year older.");
  await viewer.getByRole("button", { name: /^Inside right, page/ }).click();
  await expect(viewer.getByRole("article", { name: "Inside right" })).toContainText("the candles need their own cake");
});

test("a picture added on desktop is available only to the originating editor session", async ({ page, browser }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/cards?template=press-card-arbour-v1");
  const editor = page.getByRole("region", { name: "Personalize your design" });
  const inspector = editor.locator(".editor-inspector");
  await editor.getByRole("button", { name: "Elements", exact: true }).click();
  await expect(inspector.getByText("Shapes and lines", { exact: true })).toBeVisible();
  await expect(inspector.getByText("Illustrations", { exact: true })).toBeVisible();
  await expect(inspector.locator('input[type="file"]:visible')).toHaveCount(0);
  await editor.getByRole("button", { name: "Uploads", exact: true }).click();
  await expect(inspector.locator(".studio-elements, .studio-image-library")).toHaveCount(0);
  await expect(inspector.getByRole("searchbox")).toHaveCount(0);
  await editor.getByLabel("Upload a picture", { exact: true }).setInputFiles("public/images/flowers.jpg");
  const picture = editor.locator('.editor-stage .studio-image-layer img[src^="/api/studio/art/"]');
  await expect(picture).toBeVisible();
  await expect.poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  const src = await picture.evaluate((img: HTMLImageElement) => img.src);
  const other = await browser.newContext();
  try {
    expect((await other.request.get(src)).status()).toBe(401);
    const independent = await other.request.get(new URL("/api/studio/session", src).href);
    expect(independent.ok()).toBe(true);
    expect((await other.request.get(src)).status()).toBe(404);
  } finally {
    await other.close();
  }
});

test("a browser without bitmap decoding or canvas WebP encoding can upload to an inside panel", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "createImageBitmap", { value: undefined, configurable: true });
    const toBlob = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (callback, type, quality) {
      return toBlob.call(this, callback, type === "image/webp" ? "image/png" : type, quality);
    };
  });
  await page.setViewportSize({ width: 385, height: 571 });
  await page.goto("/cards?template=card-bd-08-v1");
  const editor = page.getByRole("region", { name: "Personalize your design" });
  await editor.getByRole("button", { name: "Inside left", exact: true }).click();
  await editor.getByRole("button", { name: "Uploads", exact: true }).click();
  const chooser = editor.getByLabel("Upload a picture", { exact: true });
  await expect(chooser).toBeInViewport({ ratio: 0.98 });
  await expect(chooser).toHaveAccessibleDescription(/Your upload appears on the selected panel/);
  await chooser.setInputFiles("public/images/flowers.jpg");
  const picture = editor.locator('.editor-stage .studio-image-layer img[src^="/api/studio/art/"]');
  await expect(picture).toBeVisible();
  await expect.poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await editor.getByRole("button", { name: "Done", exact: true }).click();
  await editor.getByRole("button", { name: "Front", exact: true }).click();
  await expect(picture).toHaveCount(0);
  await editor.getByRole("button", { name: "Inside left", exact: true }).click();
  await expect(picture).toBeVisible();
});

test("published artwork replaces the gallery, old bookmarks, occasion examples and sample keepsakes", async ({ page }) => {
  test.setTimeout(120000);
  const { collectionKeys, originals, starter } = await import("../src/modules/design/artist");
  const { art } = await import("../src/ui/artist/layers");
  const replaced = collectionKeys.flatMap(kind => originals(kind).map(t => kind + "/" + t.id));
  const editions = ([
    ["card", "Wedding", "Wedding rings"], ["card", "Birthday", "Birthday cake"],
    ["card", "Bridal shower", "For the bride"], ["card", "Baby shower", "Tiny clothes"],
    ["card", "Graduation", "Graduation owl"], ["card", "Sympathy", "With care"],
    ["card", "New Year", "New Year flutes"], ["invitation", "Celebration", "Retirement party"],
    ["invitation", "Birthday", "Sweet 16 party"], ["save-the-date", "Birthday", "Quinceañera"],
    ["invitation", "Wedding", "Wedding day"], ["save-the-date", "Wedding", "Save our date"],
  ] as const).map(([kind, category, name]) => {
    const id = crypto.randomUUID();
    const base = starter(kind);
    const layer = art("heart", "front", "#8b4061");
    return { ...base, name, category, id, layers: [layer], design: { ...base.design, occasion: category, edition: id } };
  });
  editions[10].keywords = "Wedding, Wedding invitations";
  editions[11].keywords = "Wedding, Wedding invitations";
  const party = { ...editions[11], id: crypto.randomUUID(), keywords: "Bachelor party, Wedding", name: "Party weekend" };
  party.design = { ...party.design, edition: party.id };
  const oldArt: string[] = [];
  page.on("request", req => { if (new URL(req.url()).pathname.startsWith("/templates/")) oldArt.push(req.url()); });
  await page.route("**/api/templates", route => route.fulfill({ json: { editions: [party, ...editions], replaced } }));
  const artwork = (index: number) => page.locator('[data-art-layer="' + editions[index].layers[0].id + '"]');
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const [path, index] of [
    ["/wedding-card-box", 0], ["/birthday-cards", 1], ["/bridal-shower-card-box", 2], ["/baby-shower-cards", 3],
    ["/graduation-cards", 4], ["/sympathy-cards", 5], ["/retirement-cards", 7], ["/milestone-birthday-cards", 9],
  ] as const) {
    await page.goto(path);
    await expect(artwork(index).first()).toBeVisible();
    await expect(page.locator(".audit-sample-grid a").filter({hasText: editions[index].name}))
      .toHaveAttribute("href", new RegExp(editions[index].id + "$"));
  }
  await page.locator(".audit-sample-grid a").filter({hasText:"Quinceañera"}).click();
  await expect(page.locator(".editor-stage [data-art-layer]")).toBeVisible();
  for (const [path, index] of [["/cards",0], ["/send",0], ["/invitations",10], ["/save-the-dates",11]] as const) {
    await page.goto(path + "?template=studio-rosewater-v1");
    await expect(page).toHaveURL(new RegExp(editions[index].id));
    await expect(artwork(index).first()).toBeVisible();
    await page.goto(path);
    await expect(page.locator(".template-choice").first()).toBeVisible();
    expect(await page.locator(".template-choice").evaluateAll(buttons => buttons.map(b => b.getAttribute("data-gallery-anchor"))))
      .toEqual(expect.arrayContaining([editions[index].id]));
    await expect(page.locator(".template-choice:not(:has([data-art-layer]))")).toHaveCount(0);
  }
  const unavailable = (route: import("@playwright/test").Route) => route.fulfill({ status: 503, json: {} });
  await page.route("**/api/templates", unavailable);
  await page.goto("/sample-card-box");
  const retry = page.getByRole("button", {name:"Retry loading wedding cards"});
  await expect(retry).toBeVisible();
  await page.unroute("**/api/templates", unavailable);
  await retry.click();
  await expect(artwork(0)).toHaveCount(3);
  await page.getByRole("button", { name: "Card Box", exact: true }).click();
  await expect(artwork(0)).toHaveCount(12);
  await page.getByRole("button", { name: "Keepsake book" }).click();
  await expect(artwork(0).first()).toBeVisible();
  await page.goto("/card-boxes");
  for (const index of [0, 1, 4, 6]) await expect(artwork(index)).toBeVisible();
  await page.getByRole("link", {name:"Inbox", exact:true}).click();
  await page.getByRole("button", {name:"Open your card"}).click();
  await expect(artwork(1).first()).toBeAttached();
  expect(oldArt).toEqual([]);
});
