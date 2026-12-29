import { test, expect } from "@playwright/test";
import type { Locator } from "@playwright/test";

test("guest review shows the whole card cover before scrolling", async ({ page }) => {
  const invitationPath = "/g/7a9c0e78-2da1-4dc8-a13e-68c422b479a0";
  const note = "Wishing you every happiness.";
  await page.goto(`${invitationPath}/card?template=press-card-arbour-v1`);
  await page.getByRole("button", { name: "Inside right", exact: true }).click();
  await page.locator('.editor-stage button[data-layer-id="message"]').click();
  await page.getByLabel("Your message", { exact: true }).fill(note);
  await page.getByLabel("Your name", { exact: true }).fill("Jordan");
  await page.getByRole("button", { name: "Review my card", exact: true }).click();

  await expect(page.getByRole("heading", { name: "Ready to send?" })).toBeInViewport({ ratio: 1 });
  const cover = page.locator('.guest-card-review .design-canvas[data-card-face="front"]');
  await expect(cover).toContainText(/Under the flowers/);
  await expect(cover).toBeInViewport({ ratio: 1 });
  const { width, height } = (await cover.boundingBox())!;
  expect(width).toBeGreaterThanOrEqual(140);
  expect(Math.abs(height - width * 7 / 5)).toBeLessThan(1);

  await expect(page.getByLabel("Inside the card")).toContainText(note);
  for (const action of [page.getByRole("button", { name: "Send my card" }), page.getByRole("link", { name: "Keep editing" })]) {
    await action.scrollIntoViewIfNeeded();
    await expect(action).toBeInViewport({ ratio: 1 });
  }

  await page.evaluate(path => {
    const key = "dcb-draft-" + path.split("/").at(-1);
    const draft = JSON.parse(sessionStorage.getItem(key)!);
    sessionStorage.setItem(key, JSON.stringify({ ...draft, premiumEdition: "classic" }));
  }, invitationPath);
  await page.goto(`${invitationPath}/review`);
  await expect(page.locator(".guest-card-review .premium-edition-classic")).toContainText("Signature Edition");
  await expect(cover).toBeInViewport({ ratio: 1 });
});

test("sample card tiles open a body-level viewer whose artwork fills the face", async ({ page }) => {
  await page.goto("/sample-card-box");
  await page.getByRole("button", { name: "Card Box", exact: true }).click();
  const tile = page.getByRole("button", { name: "Open card from Jordan", exact: true });
  await expect(tile.locator(".design-canvas")).toBeVisible();
  await tile.focus();
  await tile.press("Enter");
  const viewer = page.getByRole("dialog", { name: "From Jordan" });
  await expect(page.locator("body > .card-viewer[open]")).toHaveCount(1);
  await viewer.getByRole("button", { name: /Tap to open/ }).click();
  const front = viewer.getByRole("article", { name: "Front", exact: true });
  await expect(front).toBeVisible();
  const sizeDelta = await front.evaluate(face => {
    const outer = face.getBoundingClientRect();
    const canvas = face.querySelector(".design-canvas")!.getBoundingClientRect();
    return [Math.abs(outer.width - canvas.width), Math.abs(outer.height - canvas.height)];
  });
  expect(Math.max(...sizeDelta)).toBeLessThanOrEqual(2);
  await page.keyboard.press("Escape");
  await expect(tile).toBeFocused();
});

test("envelope page keeps the studio geometry and fits the recipient's full name", async ({ page }) => {
  await page.goto("/cards?template=studio-black-tie-v1");
  const editor = page.getByRole("region", { name: "Personalize your design" });
  const strip = editor.getByRole("navigation", { name: "Card panels" });
  const rail = editor.getByRole("navigation", { name: "Design tools" });
  const boxes = () => Promise.all([strip.boundingBox(), rail.boundingBox(), editor.locator(".editor-toolbar").boundingBox(), editor.locator(".editor-stage").boundingBox()]);
  const front = await boxes();
  for (const name of ["Back", "Envelope", "Front"]) {
    await strip.getByRole("button", { name, exact: true }).click();
    const after = await boxes();
    for (let index = 0; index < after.length; index++) {
      for (const dimension of ["x", "y", "width", "height"] as const)
        expect(Math.abs(after[index]![dimension] - front[index]![dimension]), `${name} ${index} ${dimension}`).toBeLessThanOrEqual(1);
    }
  }
  await strip.getByRole("button", { name: "Envelope", exact: true }).click();
  await expect(rail.locator(".design-dock-options").getByRole("button")).toHaveText(["To", "Colors", "Liner", "Seal", "Stamp"]);
  await rail.getByRole("button", { name: "To", exact: true }).click();
  const input = editor.getByRole("textbox", { name: "To", exact: true });
  await expect(input).toHaveAttribute("maxlength", "32");
  for (const name of ["Mia", "Tom Johnson", "Grandma & Grandpa Rodriguez", "W".repeat(32)]) {
    await input.fill(name);
    const address = editor.locator(".viewer-envelope-address");
    await expect(address).toHaveText("For " + name);
    await expect.poll(() => address.evaluate(line => {
      const range = document.createRange();
      range.selectNodeContents(line);
      const envelope = line.closest(".viewer-envelope")!.getBoundingClientRect();
      const seal = line.closest(".viewer-envelope")!.querySelector(".viewer-envelope-seal")!.getBoundingClientRect();
      const rects = [...range.getClientRects()];
      const rows = new Set(rects.map(rect => Math.round(rect.top)));
      return rows.size <= 2 && rects.every(rect =>
        rect.left >= envelope.left && rect.right <= envelope.right && rect.top >= seal.bottom && rect.bottom <= envelope.bottom);
    })).toBe(true);
  }
  await rail.getByRole("button", { name: "Colors", exact: true }).click();
  const stage = editor.locator(".editor-stage");
  for (const [name, rgb] of [["Sage", "rgb(220, 232, 216)"], ["Blush", "rgb(249, 231, 228)"]] as const) {
    await editor.getByRole("button", { name: `Backdrop color, ${name}`, exact: true }).click();
    await expect(stage).toHaveCSS("background-color", rgb);
  }
});

test("the envelope keeps the selected card toolbar and all five tools in place on phones", async ({ page }) => {
  const { width } = page.viewportSize()!;
  test.skip(![320, 390, 430].includes(width), "Compare compact phone toolbars");
  await page.goto("/cards?template=studio-black-tie-v1");
  const editor = page.locator(".studio-surface");
  const tabs = editor.getByRole("navigation", { name: "Card panels" });
  const dock = editor.getByRole("navigation", { name: "Design tools" });
  const check = dock.getByRole("button", { name: "Deselect page" });
  const select = (name: string) => tabs.getByRole("button", { name, exact: true }).click();
  const appearance = () => dock.evaluate(el => {
    const style = getComputedStyle(el);
    return [style.backgroundColor, style.borderRadius, style.boxShadow];
  });
  await select("Back");
  await expect(check).toBeVisible();
  const cardStyle = await appearance();
  const checkBox = await check.boundingBox();
  await select("Envelope");
  expect(await appearance()).toEqual(cardStyle);
  expect(await check.boundingBox()).toEqual(checkBox);
  const buttons = dock.getByRole("button");
  const positions = () => buttons.evaluateAll(nodes => nodes.map(node => {
    const { left, right } = node.getBoundingClientRect();
    return { left, right };
  }));
  const initial = await positions();
  for (let i = 1; i < initial.length; i++)
    expect(initial[i].left - initial[i - 1].right).toBeGreaterThanOrEqual(7.75);
  for (const button of await buttons.all()) await expect(button).toBeInViewport({ ratio: 0.99 });
  for (const name of ["To", "Colors", "Liner", "Seal", "Stamp"]) {
    await dock.getByRole("button", { name, exact: true }).click();
    await expect(editor.getByRole("region", { name: name + " tools" })).toBeVisible();
    expect(await positions()).toEqual(initial);
    if (name === "Colors") {
      await editor.getByRole("button", { name: "Envelope color, Sage" }).click();
      await expect(dock.locator(".paper-tint")).toHaveCSS("background-color", "rgb(220, 232, 216)");
    }
  }
  await check.click();
  await expect(editor.locator(".editor-inspector")).toBeHidden();
  await expect(check).toBeHidden();
  await editor.locator(".studio-envelope-preview .viewer-envelope").click();
  await expect(check).toBeVisible();
  await dock.getByRole("button", { name: "Liner" }).click();
  await select("Back");
  await expect(editor.locator(".editor-inspector")).toBeHidden();
  await expect(dock.getByRole("button", { name: "Color", exact: true })).toBeVisible();
});

test("editor, tools, folded viewer and public pages fit the viewport", async ({ page }, info) => {
  const fitsViewport = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  const fullControl = (locator: Locator) => expect(locator).toBeInViewport({ ratio: 0.98 });
  await page.goto("/cards");
  await page.getByRole("button", { name: "Create blank", exact: true }).click();
  const editor = page.getByRole("region", { name: "Personalize your design" });
  const toolbar = editor.locator(".editor-toolbar");
  const dock = editor.getByRole("navigation", { name: "Design tools" });
  const canvas = editor.locator(".editor-stage .design-canvas");
  await fullControl(canvas);
  const tabs = editor.getByRole("navigation", { name: "Card panels" });
  await fullControl(tabs);
  await fullControl(dock);
  const viewport = page.viewportSize()!;
  if (viewport.width === 844 || (viewport.width < viewport.height && viewport.height <= 600)) {
    expect((await canvas.boundingBox())!.height).toBeGreaterThanOrEqual(200);
    await expect(page.locator(".site-header")).toBeHidden();
  }
  for (const tab of await tabs.getByRole("button").all())
    expect(await tab.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  const tabsBox = (await tabs.boundingBox())!;
  const dockBox = (await dock.boundingBox())!;
  expect(tabsBox.y + tabsBox.height <= dockBox.y + 1 ||
    tabsBox.x + tabsBox.width <= dockBox.x + 1 || dockBox.x + dockBox.width <= tabsBox.x + 1).toBe(true);
  await toolbar.scrollIntoViewIfNeeded();
  expect(await fitsViewport()).toBe(true);
  for (const control of await toolbar.locator("button:visible, summary:visible").all()) {
    expect(await control.evaluate(element => {
      const { width, height, left, right } = element.getBoundingClientRect();
      return width >= 44 && height >= 44 && left >= 0 && right <= innerWidth;
    })).toBe(true);
  }
  const toolButtons = await dock.getByRole("button").all();
  if ((await editor.boundingBox())!.width < 600 && page.viewportSize()!.height > 500) {
    const rows = await Promise.all(toolButtons.map(button => button.evaluate(el => el.offsetTop)));
    expect(new Set(rows).size).toBe(1);
  }
  await dock.getByRole("button", { name: "Text", exact: true }).click();
  const panel = editor.getByRole("region", { name: "Text tools" });
  await expect(panel).toBeVisible();
  await fullControl(canvas);
  expect((await canvas.boundingBox())!.width).toBeGreaterThanOrEqual(140);
  for (const [first, second] of [[canvas, panel], [tabs, panel], [panel, dock]]) {
    const a = (await first.boundingBox())!, b = (await second.boundingBox())!;
    expect(a.x + a.width <= b.x + 1 || b.x + b.width <= a.x + 1 ||
      a.y + a.height <= b.y + 1 || b.y + b.height <= a.y + 1).toBe(true);
  }
  const editorScreenshot = info.outputPath("editor.png");
  await page.screenshot({ path: editorScreenshot });
  await info.attach("editor", { path: editorScreenshot, contentType: "image/png" });
  await toolbar.getByRole("button", { name: "Preview as recipient" }).click();
  const viewer = page.getByRole("dialog", { name: "Preview as recipient" });
  await expect(viewer.getByRole("textbox", { name: "Signed as" })).toHaveCount(0);
  await expect(viewer.getByRole("button", { name: "Skip opening" })).toHaveCount(0);
  await expect(viewer.locator(".card-viewer-layout")).toHaveAttribute("data-phase", "sealed");
  await viewer.getByRole("button", { name: "Close", exact: true }).click();
  await expect(viewer).toBeHidden();
  await toolbar.getByRole("button", { name: "Preview as recipient" }).click();
  const envelope = viewer.getByRole("button", { name: /Tap to open/ });
  await fullControl(envelope);
  await envelope.click();
  const front = viewer.locator(".card-viewer-front");
  const next = viewer.getByRole("button", { name: "Next" });
  await fullControl(front);
  await fullControl(next);
  const scroll = viewer.locator(".card-viewer-scroll");
  const fitsStage = () => scroll.evaluate(element => element.scrollHeight <= element.clientHeight + 1 &&
    element.scrollWidth <= element.clientWidth + 1);
  expect(await fitsStage()).toBe(true);
  await next.click();
  const inside = viewer.getByRole("article", { name: "Inside right" });
  await fullControl(inside);
  expect(await fitsStage()).toBe(true);
  if (page.viewportSize()!.width === 669) {
    await expect(viewer.getByRole("article", { name: "Inside right" })).toBeVisible();
    await page.setViewportSize({ width: 382, height: 580 });
    await expect(inside).toBeHidden();
    await fullControl(viewer.getByRole("article", { name: "Inside left" }));
    await page.setViewportSize({ width: 669, height: 867 });
    await expect(viewer.getByRole("article", { name: "Inside right" })).toBeVisible();
  }
  const viewerScreenshot = info.outputPath("viewer.png");
  await page.screenshot({ path: viewerScreenshot });
  await info.attach("viewer", { path: viewerScreenshot, contentType: "image/png" });
  await viewer.getByRole("button", { name: "Close" }).click();

  for (const path of ["/", "/pricing", "/how-it-works", "/sample-card-box"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await fitsViewport()).toBe(true);
    if (path === "/") {
      await expect(page.locator(".step-panels")).toBeVisible();
      await expect(page.locator(".home-board")).toHaveCSS("transform", "none");
      const blocked = await page.locator(".home-board :is(a,button,input):visible").evaluateAll(elements => elements.filter(e => {
        e.scrollIntoView({ block: "center", behavior: "instant" });
        const b = e.getBoundingClientRect();
        return !e.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2));
      }).map(e => e.outerHTML.slice(0, 80)));
      expect(blocked).toEqual([]);
    }
    const footer = page.locator(".footer-redesign");
    expect(await footer.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
    const wrapped = await footer.locator("nav a, nav button").evaluateAll(links =>
      links.filter(link => {
        const label = document.createRange();
        // Measure the label alone, excluding any leading icon and the page's zoom.
        label.selectNodeContents(link.querySelector("span") ?? link.lastChild!);
        return label.getClientRects().length > 1;
      }).map(link => link.textContent));
    expect(wrapped, path).toEqual([]);
  }
});
