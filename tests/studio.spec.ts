import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

for (const route of ["/cards", "/invitations", "/save-the-dates"]) {
  test(
    route + " offers a searchable grid with a blank canvas and fixed tools",
    async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(route);
      await expect(
        page.locator(".template-gallery > button").first(),
      ).toHaveText(/Create blank/);
      await expect(
        page.locator(".template-gallery > button").nth(4),
      ).toBeVisible();
      await page
        .getByLabel("Search templates", { exact: true })
        .fill("zzzz-no-matching-template");
      await expect(page.locator(".template-gallery > button")).toHaveCount(1);
      await page.getByLabel("Search templates", { exact: true }).fill("");
      await page
        .getByRole("button", { name: "Create blank", exact: true })
        .click();
      await expect(page.locator(".design-canvas .card-art")).toHaveCount(0);
      await page.locator('[data-layer-id="message"]').dblclick();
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
  await page.locator('[data-layer-id="message"]').dblclick();
  await page.locator(".design-inline-input").fill("Save our date.");
  await page.locator(".design-inline-input").press("Control+Enter");
  if (await page.getByRole("button", { name: "Done", exact: true }).isVisible())
    await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.getByRole("button", { name: "Save design", exact: true }).click();
  await expect(page).toHaveURL(/test-baby-shower\/share$/);
  await page.getByRole("link", { name: "Card boxes", exact: true }).click();
  await expect(page).toHaveURL(/\/workspace$/);
});
