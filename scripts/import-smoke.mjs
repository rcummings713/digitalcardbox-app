// Local owner acceptance using synthetic managed identities and an isolated review database.
import { chromium } from "@playwright/test";
import { createServer } from "vite";
import { setup } from "../server/tests/helpers.mjs";
import { authFixture } from "../server/tests/auth-fixture.mjs";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";

const cleanup = [];
const auth = authFixture({ mfa: true });
const f = await setup(
  { after: (fn) => cleanup.push(fn) },
  { ownerSubject: auth.initial.id, authOptions: auth.options },
);
process.env.VITE_DATA_MODE = "server";
process.env.DCB_API_PORT = new URL(f.base).port;
const vite = await createServer({ server: { port: 4199, strictPort: true, host: "127.0.0.1" } });
let browser;
const output = "test-results/designer";
await mkdir(output, { recursive: true });
try {
  await vite.listen();
  const baseURL = vite.resolvedUrls.local[0];
  browser = await chromium.launch(
    process.platform === "darwin"
      ? { executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" }
      : {},
  );
  let page = await browser.newPage({ baseURL, viewport: { width: 1440, height: 920 } });
  page.setDefaultTimeout(9000);
  const errors = [];
  page.on("pageerror", (e) => {
    console.error(e);
    errors.push(e.message);
  });
  page.on("dialog", (d) => d.accept());
  const button = (name) => page.getByRole("button", { name, exact: true });
  const click = (name) => button(name).first().click();
  const fill = (label, text) => page.getByLabel(label).first().fill(text);
  const post = async (path, data) => {
    const session = await (await page.request.get("/api/session")).json();
    const response = await page.request.post(path, {
      data,
      headers: {
        origin: new URL(baseURL).origin,
        "x-dcb-request": "1",
        "x-csrf-token": session.csrfToken || "",
      },
    });
    assert.ok(response.ok(), path + " " + response.status());
    return response.json();
  };
  try {
    const { email, password } = auth.initial;
    await post("/api/auth/login", { email, password });
    const enrolled = await post("/api/admin/mfa", { action: "enroll" });
    await post("/api/admin/mfa", { action: "verify", factorId: enrolled.factorId, code: "123456" });
    await page.goto("/admin");
    await click("Open Designer Studio");
    const guide = () => page.getByRole("dialog", { name: "Template upload guide" });
    const guideTopic = async (name) => {
      await guide().getByRole("button", { name, exact: true, pressed: true }).waitFor();
    };
    await click("Upload guide");
    await guideTopic("Still designs");
    await page.getByLabel("Show editable details").uncheck();
    await guide().getByText("Clean background to upload").waitFor();
    await page.keyboard.press("Escape");
    await guide().waitFor({ state: "detached" });
    assert(await button("Upload guide").evaluate(el => document.activeElement === el));
    const owner = page;
    page = await browser.newPage({ baseURL, viewport: { width: 1440, height: 920 } });
    page.setDefaultTimeout(9000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("dialog", (d) => d.accept());
    const artist = auth.add("studio@example.invalid");
    const login = await post("/api/auth/login", { email: artist.email, password: artist.password });

    const artistPage = page;
    page = owner;
    await click("Artists");
    await page.locator(".ds-access input[name=accountId]").fill(login.account.id);
    await page.locator(".ds-access input[name=email]").fill(artist.email);
    const expires = new Date(f.repo.clock().getTime() + 86400000);
    await page
      .locator(".ds-access input[name=expires]")
      .fill(new Date(expires.getTime() - expires.getTimezoneOffset() * 60000).toISOString().slice(0, 16));
    await page.locator(".ds-access input[value=card]").check();
    await click("Grant or replace access");
    await page.getByText(artist.email, { exact: true }).first().waitFor();
    page = artistPage;
    await page.goto("/admin");
    await click("Set up an authenticator");
    await fill("Six-digit code", "123456");
    await click("Verify");
    await click("Open Designer Studio");
    await click("Upload guide");
    for (const [width, height] of [[320,568], [390,844], [844,390], [768,1024], [1440,920]]) {
      await page.setViewportSize({ width, height });
      for (const name of ["Still designs", "Animation", "Text & photos", "Final checks"]) {
        await click(name);
        await guideTopic(name);
        assert(await guide().evaluate(el => [el, ...el.querySelectorAll('[role="region"]')]
          .every(node => node.scrollWidth <= node.clientWidth)), name + " overflow at " + width);
      }
    }
    await click("Start import");
    // Synthetic flattened artwork, generated in the isolated test page.
    const data = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 500;
      canvas.height = 700;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#e9e3f9";
      ctx.fillRect(0, 0, 500, 700);
      ctx.fillStyle = "#211634";
      ctx.font = "bold 38px Arial";
      ctx.fillText("HAPPY BIRTHDAY", 75, 125);
      ctx.fillStyle = "#ba3344";
      ctx.fillRect(100, 280, 300, 280);
      return canvas.toDataURL().split(",")[1];
    });
    await page
      .getByLabel("Template file")
      .setInputFiles({ name: "Celebration.png", mimeType: "image/png", buffer: Buffer.from(data, "base64") });
    await page.locator(".ds-mark").waitFor({ timeout: 45000 });
    await page.getByText("Source 500 × 700 px").waitFor();
    await page.getByText(/Fine details may look soft/).waitFor();
    assert.match(await page.getByLabel("Editable text").inputValue(), /HAPPY BIRTHDAY/i);
    const mark = page.locator('.ds-mark button[data-kind="text"]').first();
    await mark.click();
    await page.locator(".ds-correction").fill("Cancel this");
    await page.keyboard.press("Escape");
    assert.match(await page.getByLabel("Editable text").inputValue(), /HAPPY BIRTHDAY/i);
    await mark.click();
    await page.locator(".ds-correction").fill("HAPPY BIRTHDAY");
    await page.keyboard.press("Control+Enter");
    const photoBox = page.locator('.ds-mark button[data-kind="photo"]').first();
    await click("Upload guide");
    await guideTopic("Text & photos");
    const sampleFont = guide().getByLabel("Sample font");
    assert.deepEqual(await sampleFont.locator("option").allTextContents(),
      (await page.locator('.ds-area select:has([value="montserrat"]) option').allTextContents()).slice(1));
    await sampleFont.selectOption("montserrat");
    await guide().getByLabel("Sample text").fill("Preview name");
    assert.match(await guide().getByText("Preview name").evaluate(el => getComputedStyle(el).fontFamily), /Montserrat/);
    await click("Close upload guide");
    assert.equal(await page.getByLabel("Editable text").inputValue(), "HAPPY BIRTHDAY");
    await click("Photo");
    const bounds = await page.locator(".ds-mark").boundingBox();
    await page.mouse.move(bounds.x + bounds.width * 0.19, bounds.y + bounds.height * 0.39);
    await page.mouse.down();
    await page.mouse.move(bounds.x + bounds.width * 0.81, bounds.y + bounds.height * 0.81);
    await page.mouse.up();
    const originalPhoto = await photoBox.boundingBox();
    await photoBox.hover();
    await page.mouse.down();
    await page.mouse.move(bounds.x + bounds.width * .5 - 3, bounds.y + bounds.height * .6 - 6, { steps: 4 });
    await page.mouse.up();
    assert.ok((await photoBox.boundingBox()).y < originalPhoto.y - 4);
    await photoBox.locator(".ds-area-size").hover();
    await page.mouse.down();
    await page.mouse.move(originalPhoto.x + originalPhoto.width + 3, originalPhoto.y + originalPhoto.height + 3, { steps: 4 });
    await page.mouse.up();
    assert.ok((await photoBox.boundingBox()).height > originalPhoto.height + 4);
    await click("Check background");
    const clean = await page.locator(".ds-mark canvas").evaluate((canvas) => {
      const ctx = canvas.getContext("2d");
      return [ctx.getImageData(250, 420, 1, 1).data[0], ctx.getImageData(120, 110, 1, 1).data[0]];
    });
    assert.deepEqual(clean, [233, 233]);
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 860 });
      assert.ok(
        await page.locator(".ds-app").evaluate((el) => el.scrollWidth <= el.clientWidth),
        "overflow at " + width,
      );
    }
    const preserve = page.getByLabel(/Keep the original print/);
    assert.equal(await preserve.isChecked(), false);
    await preserve.check();
    await page.getByText("I checked the background", { exact: false }).click();
    await click("Create draft");
    const printed = page.locator('.ds-surface [data-printed]').first();
    await printed.waitFor({ state: "attached" });
    const textHit = page.locator('.ds-hit[role="button"]').first();
    await textHit.click();
    const field = page.locator(".ds-surface .design-inline-input");
    await field.fill("Try a new name");
    assert.equal(await page.getByLabel("Editable text").inputValue(), "Try a new name");
    await page.keyboard.press("Escape");
    await printed.waitFor({ state: "attached" });
    assert.equal(await page.getByLabel("Editable text").inputValue(), "HAPPY BIRTHDAY");
    await click("Listing");
    await fill("Public artist credit", "Test artist");
    await button("Upload guide").press("Space");
    await guideTopic("Text & photos");
    await page.keyboard.press("Escape");
    await guide().waitFor({ state: "detached" });
    assert.equal(await page.getByLabel("Public artist credit").inputValue(), "Test artist");
    await fill("Sources and originals", "Fixture review");
    await fill("License, territory and restrictions", "Test artwork for local validation");
    await page.locator(".ds-inspector input[type=checkbox]").check();
    await click("Submit for review");
    await page.getByText("In review", { exact: true }).waitFor();
    page = owner;
    await click("Library");
    await click("Refresh");
    await page
      .locator(".ds-grid article")
      .first()
      .getByRole("button", { name: "Review", exact: true })
      .click();
    await click("Approve and publish");
    await page.getByText("Published", { exact: true }).waitFor();
    const [published] = (await (await page.request.get("/api/templates")).json()).editions;
    assert.equal(published.layers.length, 1);
    assert.equal(published.design.images.length, 1);
    page = await browser.newPage({ baseURL, viewport: { width: 1440, height: 920 } });
    page.setDefaultTimeout(9000);
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/cards?template=" + published.id);
    const photo = button("Select image: Template photo 1");
    await photo.waitFor();
    const title = page.locator("button.design-text-layer[data-layer-id=cover-greeting]").first();
    assert.equal((await title.innerText()).trim(), "HAPPY BIRTHDAY");
    const original = published.layers[0].originalPrint;
    assert.equal(original.areas.length, 2);
    const art = page.locator(".design-canvas [data-art-layer] img").first();
    assert.equal(await art.getAttribute("src"), "/api/templates/art/" + original.poster);
    assert.equal(await title.getAttribute("data-printed"), "true");
    await title.click();
    await page.locator(".design-inline-input").fill("Edited greeting");
    await page.locator(".design-inline-input").press("Tab");
    await photo.click();
    await page.keyboard.press("Delete");
    await photo.waitFor({ state: "detached" });
    assert.equal(await title.textContent(), "Edited greeting");
    assert.equal((await title.innerText()).trim(), "EDITED GREETING");
    assert.equal(await art.getAttribute("src"), "/api/templates/art/" + published.layers[0].asset);
    assert.equal(await title.getAttribute("data-printed"), null);
    assert.equal(await page.locator('img[src$="' + original.poster + '"]').count(), 0);
    await page.screenshot({ path: output + "/import-personalized.png" });
    page = artistPage;
    await click("Import template");
    await page.getByLabel("Template file").setInputFiles("public/gifs/hearts.gif");
    await page.locator(".ds-mark").waitFor({ timeout: 45000 });
    await click("Upload guide");
    await guideTopic("Animation");
    await click("Close upload guide");
    await page.getByText("I checked the background", { exact: false }).click();
    await click("Create draft");
    await click("Proof");
    const sequence = page.locator(".ds-surface .edition-frame");
    await sequence.waitFor();
    const initial = await sequence.getAttribute("style");
    await page.waitForFunction(
      (style) => document.querySelector(".ds-surface .edition-frame")?.getAttribute("style") !== style,
      initial,
    );
    await sequence.waitFor({ state: "detached" });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await click("Exit proof");
    await click("Proof");
    await page.locator(".ds-surface [data-art-layer] img").first().waitFor();
    await click("Upload guide");
    await guideTopic("Final checks");
    await page.keyboard.press("Escape");
    await button("Exit proof").waitFor();
    await page.waitForTimeout(500);
    assert.equal(await sequence.count(), 0);
    // Check a high-density source through the same poster, frame, encoder
    // and import path, including a partially filled last sheet.
    const quality = await page.evaluate(async () => {
      const { surface, motionSize } = await import("/src/ui/artist/importMedia.ts");
      const { buildImport } = await import("/src/ui/artist/importLayers.ts");
      const poster = surface(1080, 1512);
      const motion = motionSize(1080, 1512);
      const frame = surface(motion.width, motion.height);
      const frames = [];
      for (let i = 0; i < 5; i++) {
        frame.fillStyle = i === 4 ? "#00ff00" : "#ff0000";
        frame.fillRect(0, 0, motion.width, motion.height);
        frames.push(await new Promise(resolve => frame.canvas.toBlob(resolve)));
      }
      const images = [];
      const draft = await buildImport({
        media: { poster: poster.canvas, motion, frames, duration: 320 },
        name: "Proof", kind: "card", digest: "f".repeat(64), filename: "proof.mp4",
        regions: [], fixed: true, reveal: 0,
      }, async encoded => {
        const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
        const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/webp" }));
        const pixel = surface(2, 1);
        pixel.drawImage(bitmap, 0, 0, 1, 1, 0, 0, 1, 1);
        pixel.drawImage(bitmap, motion.width, 0, 1, 1, 1, 0, 1, 1);
        images.push([bitmap.width, bitmap.height, ...pixel.getImageData(0, 0, 2, 1).data]);
        bitmap.close();
        return crypto.randomUUID();
      }, () => {});
      return { images, grid: draft.layers[0].sequence.grid, tiny: motionSize(300, 420) };
    });
    assert.equal(quality.grid, "2x2");
    assert.deepEqual(quality.images.map(img => img.slice(0, 2)), [[1080, 1512], [1714, 2400], [1714, 2400]]);
    assert.equal(quality.images[2][3], 255);
    assert.equal(quality.images[2][9], 0);
    assert.equal(quality.tiny.width, 300);
    assert.equal(quality.tiny.height, 420);
    assert.deepEqual(errors, []);
    console.log(
      "Upload guide, artist import, clean background, approval, editable customer text and photo deletion, GIF playback and reduced motion passed.",
    );
  } catch (e) {
    await page.screenshot({ path: output + "/failure.png" });
    console.error((await page.locator("body").innerText()).slice(-900));
    throw e;
  }
} finally {
  await browser?.close();
  await vite.close();
  for (const stop of cleanup) await stop();
}
