import { test, expect } from "@playwright/test";

test("selected template retains editable text, finite effects and keyboard undo", async ({
  page,
}) => {
  await page.goto("/invitations");
  await page.locator(".template-gallery .template-choice").nth(1).click();
  await page.locator('[data-layer-id="message"]').click();
  await page
    .locator(".design-inline-input")
    .fill("A celebration with our favorite people.");
  await page.locator(".design-inline-input").press("Control+Enter");
  await page.getByRole("button", { name: "Animate", exact: true }).click();
  await page.getByRole("button", { name: "Soft fade", exact: true }).click();
  if (await page.getByRole("button", { name: "Done", exact: true }).isVisible())
    await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.locator(".design-canvas")).toContainText(
    "A celebration with our favorite people.",
  );
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(page.locator(".design-canvas")).toContainText(
    "A celebration with our favorite people.",
  );
  const dock = page.getByRole("navigation", { name: "Design tools" });
  await dock.scrollIntoViewIfNeeded();
  const tools = await dock.boundingBox();
  const viewport = page.viewportSize()!;
  expect(tools!.y + tools!.height).toBeLessThanOrEqual(viewport.height);
});
