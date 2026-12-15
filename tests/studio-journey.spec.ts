import { test, expect } from "@playwright/test";

test.use({ video: "on" });

test.describe("Round 11 card editor journey", () => {

  for (const [width, height] of [[390, 844], [1440, 900]]) {
    test(`restores a draft and previews every card face at ${width}px`, async ({ page }, info) => {
      await page.setViewportSize({ width, height });
      await page.goto("/cards");
      await page.getByRole("button", { name: "Create blank", exact: true }).click();
      const editor = page.getByRole("region", { name: "Personalize your design" });
      const panels = editor.getByRole("navigation", { name: "Card panels" });
      const tools = editor.getByRole("navigation", { name: "Design tools" });
      await expect(editor).toContainText("Saved");
      await expect(editor.locator(".editor-stage .design-canvas")).toHaveCSS("background-color", "rgb(255, 255, 255)");
      await expect(editor.getByText("Text doesn’t fit.")).toHaveCount(0);
      await editor.getByRole("button", { name: "Edit Title", exact: true }).click();
      await editor.locator(".design-inline-input").fill("A front cover worth keeping");
      await editor.locator(".design-inline-input").press("Control+Enter");
      await expect(page).toHaveURL(/template=blank/);
      await page.goBack();
      await expect(page.getByRole("button", { name: "Resume saved design" })).toBeVisible();
      await page.goForward();
      await expect(editor.locator(".editor-stage .design-canvas")).toContainText("A front cover worth keeping");
      await page.reload();
      await expect(editor.locator(".editor-stage .design-canvas")).toContainText("A front cover worth keeping");

      for (const panel of ["Front", "Inside left", "Inside right", "Back"]) {
        await panels.getByRole("button", { name: panel, exact: true }).click();
        for (const tool of ["Text", "Styles", "Add", "Animate", "Decor", "Layers"]) {
          await tools.getByRole("button", { name: tool, exact: true }).click();
          await expect(editor.getByRole("button", { name: "Done", exact: true })).toBeVisible();
          if (panel === "Front" && tool === "Animate") {
            await editor.getByRole("button", { name: "Gentle rise", exact: true }).click();
            await expect(editor.locator("[data-layer-id=cover-greeting]")).toHaveCSS("animation-name", "dcb-motion-rise");
          }
          await editor.getByRole("button", { name: "Done", exact: true }).click();
        }
      }
      await panels.getByRole("button", { name: "Envelope", exact: true }).click();
      await expect(editor.getByRole("img", { name: "Envelope and liner preview" })).toHaveAttribute("data-liner", "plain");
      await editor.getByRole("button", { name: "Done", exact: true }).click();
      await page.screenshot({ path: info.outputPath("round11-editor.png") });
      await editor.getByRole("button", { name: "Preview as recipient" }).click();
      const viewer = page.getByRole("dialog", { name: "Preview as recipient" });
      await viewer.getByRole("button", { name: /Tap to open/ }).click();
      await expect(viewer.getByRole("article", { name: "Front", exact: true })).toContainText("A front cover worth keeping");
      await viewer.getByRole("button", { name: "Next", exact: true }).click();
      await expect(viewer.getByRole("article", { name: "Inside left", exact: true })).toBeVisible();
      await page.screenshot({ path: info.outputPath("round11-viewer.png") });
      await viewer.getByRole("button", { name: "Close" }).click();
      await editor.getByRole("button", { name: /All templates/ }).click();
      await expect(page.getByRole("button", { name: "Paper Parade", exact: true })).toBeVisible();
      page.once("dialog", dialog => dialog.dismiss());
      await page.getByRole("button", { name: "Paper Parade", exact: true }).click();
      await expect(editor).toHaveCount(0);
      page.once("dialog", dialog => dialog.accept());
      await page.getByRole("button", { name: "Paper Parade", exact: true }).click();
      await expect(panels.getByRole("button", { name: "Front", exact: true })).toHaveAttribute("aria-pressed", "true");
      await panels.getByRole("button", { name: "Inside left", exact: true }).click();
      await editor.getByRole("button", { name: "Edit Printed sentiment", exact: true }).click();
      await editor.locator(".design-inline-input").fill("Make a wish.");
      await editor.locator(".design-inline-input").press("Control+Enter");
      await expect(editor.locator(".design-canvas")).toContainText("Make a wish.");
    });
  }
});
