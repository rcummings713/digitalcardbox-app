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
  { ownerSubject: auth.initial.id, authOptions: auth.options, developerStudio: true, environment: "dev" },
);
process.env.VITE_DATA_MODE = "server";
process.env.DCB_API_PORT = new URL(f.base).port;
const vite = await createServer({ server: { port: 4197, strictPort: true, host: "127.0.0.1" } });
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
    const owner = page;
    page = await browser.newPage({ baseURL, hasTouch: true, viewport: { width: 1440, height: 920 } });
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
    await click("Originals");
    assert.equal(await button("Artists").count(), 0);
    assert.equal(await button("Manage original").count(), 0);
    assert.equal(await page.getByLabel("New template collection").locator("option").count(), 1);
    await page.getByLabel("Search templates").fill("rosewater");
    await page.locator(".ds-grid article").first().getByRole("button", { name: "Copy" }).click();
    const greeting = page.locator('.ds-hit[aria-label="Edit Cover greeting"]');
    const inline = page.locator(".ds-surface .design-inline-input");
    for (const [width, height] of [[320, 568], [390, 844], [844, 390], [768, 1024]]) {
      await page.setViewportSize({ width, height });
      await fill("Design name", "Bluebell Proof");
      const panels = page.getByRole("navigation", { name: "Studio panels" });
      for (const panel of ["Layers", "Inspector", "Canvas"]) {
        await panels.getByRole("button", { name: panel }).click();
        const view = { Layers: ".ds-stack", Inspector: ".ds-inspector", Canvas: ".ds-surface" }[panel];
        await page.locator(view).waitFor();
        assert.ok(await page.locator(".ds-app").evaluate((el) => el.scrollWidth <= el.clientWidth), panel + " at " + width);
      }
      assert.ok(await page.locator(".ds-surface").evaluate((el) => el.clientWidth >= 200));
      await click("Zoom in");
      if (width === 390) {
        await greeting.tap();
        assert.ok(await inline.evaluate(el => document.activeElement === el));
        await inline.fill("Phone test");
        await page.keyboard.press("Escape");
        assert.equal(await inline.count(), 0);
      }
      await click("120%");
      await click("Proof");
      assert.equal(await greeting.count(), 0);
      await page.locator(".ds-surface").waitFor();
      await click("Exit proof");
    }
    await page.setViewportSize({ width: 1440, height: 920 });
    assert.equal(await page.getByLabel("Design name").inputValue(), "Bluebell Proof");
    const sidebar = page.getByLabel("Editable text");
    await greeting.click();
    const original = await inline.inputValue();
    assert.notEqual(original, "Phone test");
    await page.keyboard.type("A new greeting");
    assert.equal(await inline.evaluate(el => getComputedStyle(el).backgroundColor), "rgba(0, 0, 0, 0)");
    assert.equal(await sidebar.inputValue(), "A new greeting");
    await page.keyboard.press("Control+Enter");
    await click("Undo");
    assert.equal(await sidebar.inputValue(), original);
    await greeting.press("F2");
    await inline.fill("Discard this");
    await page.keyboard.press("Escape");
    await click("Redo");
    assert.equal(await sidebar.inputValue(), "A new greeting");
    await click("Undo");
    const drag = async (target, dx, dy) => {
      const box = await target.boundingBox();
      const x = box.x + box.width/2, y = box.y + box.height/2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + dx, y + dy, { steps: 8 });
      await page.mouse.up();
    };
    const bounds = await greeting.boundingBox();
    await drag(greeting, 0, 27);
    assert.equal(await inline.count(), 0);
    assert.ok((await greeting.boundingBox()).y > bounds.y + 20);
    await click("Undo");
    await greeting.click();
    await drag(greeting.locator(".ds-corner"), -32, 18);
    assert.equal(await inline.count(), 0);
    assert.ok((await greeting.boundingBox()).width < bounds.width - 20);
    await click("Undo");
    await click("Add sparkle");
    await click("Duplicate");
    await click("Undo");
    await click("Redo");
    await click("Delete");
    await page.locator(".ds-stack button").filter({ hasText: "Sparkle" }).first().click();
    await page.getByLabel("Linear gradient").check();
    await click("Grid");
    await page.locator(".ds-hit[data-active=true]").first().hover();
    await page.mouse.down();
    await page.mouse.move(735, 319, { steps: 12 });
    await page.mouse.up();
    const number = async (name, value) => {
      await fill(name, value);
      await page.keyboard.press("Enter");
    };
    await number("Width %", "9");
    await number("Height %", "6.43");
    await number("X %", "78");
    await number("Y %", "73");
    await number("Fill hex", "#edbf83");
    await click("Copy style");
    await click("Add sparkle");
    await click("Paste style");
    assert.equal(await page.getByLabel("Linear gradient").isChecked(), true);
    await number("Width %", "4");
    await number("Height %", "2.86");
    await number("X %", "86");
    await number("Y %", "71");
    await click("Grid");
    await page.locator(".ds-stack button").filter({ hasText: "Cover greeting" }).first().click();
    await page.locator(".ds-inspector").evaluate((element) => (element.scrollTop = element.scrollHeight));
    await page.screenshot({ path: output + "/studio.png" });
    await click("T Text");
    await page.locator(".ds-hit[data-active=true]").click();
    await inline.fill("With love");
    assert.equal(await sidebar.inputValue(), "With love");
    await inline.press("Control+Enter");
    const newText = page.locator('.ds-hit[aria-label="Edit Text"]');
    await click("Lock Text");
    assert.equal(await newText.count(), 0);
    await click("Unlock Text");
    await newText.press("Enter");
    assert.equal(await inline.inputValue(), "With love");
    await fill("Tracking · em", "0.08");
    await page.keyboard.press("Enter");
    await click("Inside left");
    await page
      .locator(".ds-tools input[type=file]")
      .setInputFiles("public/images/wedding-welcome-small.webp");
    await page.locator(".ds-surface img[src*='/api/admin/studio/art/']").waitFor();
    await page.getByLabel("Photo mask").selectOption("arch");
    await page.locator(".ds-surface img[style*='clip-path']").waitFor();
    await page
      .locator(".ds-inspector input[type=file]")
      .setInputFiles("public/images/wedding-welcome-small.webp");
    await page
      .locator(".ds-save")
      .getByText("Unsaved changes")
      .or(page.getByText("Unsaved changes", { exact: true }))
      .first()
      .waitFor();
    assert.equal(await page.getByLabel("Photo mask").inputValue(), "arch");
    await click("Front");
    await click("Proof");
    await click("390 px");
    await page.locator(".ds-surface").getByText("With love", { exact: true }).waitFor();
    await click("Exit proof");
    await click("Listing");
    await fill("Public artist credit", "Test artist");
    await fill("Sources and originals", "Fixture review");
    await fill("License, territory and restrictions", "Test artwork for local validation");
    await page.locator(".ds-inspector input[type=checkbox]").check();
    await click("Save draft");
    await page.getByText("Saved · r2").waitFor();
    await click("Submit for review");
    await page.getByText("In review", { exact: true }).waitFor();
    await page
      .locator(".ds-grid article")
      .first()
      .getByRole("button", { name: "Review", exact: true })
      .click();
    assert.equal(await button("Approve and publish").count(), 0);
    page = owner;
    await click("Library");
    await click("Refresh");
    await page
      .locator(".ds-grid article")
      .first()
      .getByRole("button", { name: "Review", exact: true })
      .click();
    await page.getByText("Inspect uncropped artwork").click();
    await page.getByAltText("Uncropped source").waitFor();
    await click("Envelope");
    await click("Front");
    await page.setViewportSize({ width: 390, height: 844 });
    await fill("Review comment", "Please update the listing description.");
    await page.getByLabel("Attach documents").setInputFiles({
      name: "change-request.txt", mimeType: "text/plain", buffer: Buffer.from("Private design reference"),
    });
    assert.ok(await page.locator(".ds-app").evaluate(element => element.scrollWidth <= element.clientWidth));
    await click("Request changes");
    await page.getByRole("status").filter({ hasText:"Changes requested." }).waitFor();
    page = artistPage;
    await click("Library");
    await click("Refresh");
    await click("Edit");
    await page.getByText("Review comments (1)", { exact:true }).click();
    await page.getByText("Please update the listing description.").waitFor();
    const attachment = await page.getByRole("link", { name:"change-request.txt" }).getAttribute("href");
    const download = await page.request.get(attachment);
    assert.match(download.headers()["content-disposition"], /^attachment/);
    assert.equal(await download.text(), "Private design reference");
    await click("Submit for review");
    await page.getByText("In review", { exact:true }).waitFor();
    page = owner;
    await click("Refresh");
    await page.locator(".ds-grid article").filter({ hasText: "Bluebell Proof" })
      .getByRole("button", { name: "Review", exact: true }).click();
    await click("Edit in Designer Studio");
    await page.getByRole("navigation", { name:"Studio panels" }).getByRole("button", { name:"Inspector" }).click();
    await click("Listing");
    await fill("Description", "Revised in Designer Studio.");
    await click("Save and return to review");
    await page.getByRole("heading", { name:"Bluebell Proof" }).waitFor();
    await page.getByText("Revised in Designer Studio.", { exact:true }).waitFor();
    await page.setViewportSize({ width: 1440, height: 920 });
    await click("Approve and publish");
    await page.getByText("Published", { exact: true }).waitFor();
    for (const kind of ["card", "invitation", "save-the-date"]) {
      await page.getByLabel("New template collection").selectOption(kind);
      await click("＋ New design");
      await page.getByLabel("Design name").waitFor();
      await click("← Library");
    }
    await page.getByLabel("New template collection").selectOption("card");
    await click("＋ New design");
    await fill("Design name", "Collection change proof");
    await click("Listing");
    const collection = page.getByLabel("Collection", { exact: true });
    await collection.selectOption("invitation");
    assert.equal(await collection.inputValue(), "invitation");
    await click("Undo");
    assert.equal(await collection.inputValue(), "card");
    await click("Redo");
    await click("Save draft");
    await page.getByText("Saved · r2").waitFor();
    await page.reload();
    await click("Open Designer Studio");
    await page.getByRole("button", { name: "Open Collection change proof", exact: true }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    await click("Inspector");
    await click("Listing");
    assert.equal(await collection.inputValue(), "invitation");
    await collection.selectOption("save-the-date");
    await click("Save draft");
    await page.getByText("Saved · r3").waitFor();
    await click("← Library");
    const moved = page.locator(".ds-grid article").filter({ hasText: "Collection change proof" });
    await moved.getByText(/Save the dates ·/).waitFor();
    await page.setViewportSize({ width: 1440, height: 920 });
    await click("Artists");
    await click("Bulk assign");
    await click("Preview assignment");
    await page.getByText(/listings available/).waitFor();
    await page.screenshot({ path: output + "/assignment.png" });
    await click("Confirm assignment");
    await page.getByText(/listings assigned to/).waitFor();
    page = artistPage;
    await click("Library");
    await click("Refresh");
    await page.getByLabel("Search templates").fill("rosewater");
    await click("Edit");
    await page.getByLabel("Design name").waitFor();
    await click("← Library");
    assert.equal(await button("Bulk assign").count(), 0);
    page = owner;
    await click("Edit access");
    for (const name of ["canHide","canDelete"]) {
      const option = page.locator(".ds-access input[name=" + name + "]");
      assert.equal(await option.isChecked(), false);
      await option.check();
    }
    await click("Save permissions");
    await page.getByText("Hide · Delete", {exact:true}).waitFor();
    page = artistPage;
    await click("Refresh");
    const manageBluebell = async () => {
      await page.getByLabel("Search templates").fill("Bluebell Proof");
      await page.locator(".ds-grid article").filter({hasText:"Bluebell Proof"}).getByRole("button", {name:"Manage"}).click();
    };
    await manageBluebell();
    await page.getByText("Template history", {exact:true}).click();
    await page.getByText("Uploaded artwork", {exact:true}).first().waitFor();
    const catalog = async () => (await page.request.get("/api/templates")).json();
    const published = (await catalog()).editions.find(item => item.name === "Bluebell Proof");
    assert.equal(published.description, "Revised in Designer Studio.");
    assert.ok(published.design.blocks.some(block => block.text === "With love"));
    await click("Hide from gallery");
    await page.getByRole("heading", {name:"Template library"}).waitFor();
    assert.ok(!(await catalog()).editions.some(item => item.id === published.id));
    const customer = await browser.newPage({baseURL});
    await customer.goto("/cards?template=" + published.id);
    await customer.getByText("We couldn’t open this template").waitFor({timeout:9000});
    await customer.close();
    await click("Archived");
    await manageBluebell();
    assert.equal(await button("Return to gallery").count(), 0);
    await click("Delete template");
    await page.getByLabel("Search templates").waitFor();
    assert.equal(await button("Trash").count(), 0);
    page = owner;
    await click("Trash");
    await click("Refresh");
    await manageBluebell();
    await page.getByText("Template history", {exact:true}).click();
    await page.locator(".ds-contributions").getByText(artist.email, {exact:true}).first().waitFor();
    await click("Recover template");
    await page.getByRole("heading", {name:"Hidden designs"}).waitFor();
    assert.ok(!(await catalog()).editions.some(item => item.id === published.id));
    await manageBluebell();
    await click("Return to gallery");
    await page.getByRole("heading", {name:"Template library"}).waitFor();
    assert.ok((await catalog()).editions.some(item => item.id === published.id));
    await click("Artists");
    await click("Revoke access");
    await page.getByText("Revoked", { exact: true }).waitFor();
    assert.equal((await artistPage.request.get("/api/admin/studio")).status(), 403);
    await click("Close studio ×");
    page = await browser.newPage({ baseURL, viewport: { width: 1440, height: 920 } });
    page.setDefaultTimeout(9000);
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/cards?q=Bluebell");
    await click("Bluebell Proof");
    await page.locator(".design-canvas [data-art-layer]").first().waitFor();
    assert.match(page.url(), /template=[a-f0-9-]{36}/);
    await page.reload();
    await page.locator(".design-canvas [data-art-layer]").first().waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator(".design-canvas [data-art-layer]").first().waitFor();
    await click("Templates");
    await page.getByRole("button", { name: "Bluebell Proof", exact: true, pressed: true }).waitFor();
    await page.keyboard.press("Escape");
    await page.screenshot({ path: output + "/customer.png" });
    assert.equal(await page.locator(".ds-app").count(), 0);
    assert.deepEqual(errors, []);
    console.log("Desktop approval, artwork, gallery and mobile customer reload passed.");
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
