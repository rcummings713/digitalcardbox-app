import { type Page, expect } from "@playwright/test";
export const bulkSizes = [
  [320, 568],
  [344, 882],
  [360, 780],
  [382, 580],
  [594, 368],
  [669, 867],
  [951, 585],
  [385, 571],
  [390, 844],
  [402, 874],
  [430, 932],
  [844, 390],
  [744, 1133],
  [768, 1024],
  [820, 1180],
  [1024, 768],
  [1280, 800],
  [1366, 768],
  [1440, 900],
  [1920, 1080],
  [2560, 1440],
];
export async function checkBulkLayout(page: Page, selector: string) {
  const root = page.locator(selector);
  await expect(root).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const issues: string[] = [];
  for (const [width, height] of bulkSizes) {
    await page.setViewportSize({ width, height });
    const errors = await root.evaluate((box) => {
      const results: string[] = [];
      if (
        document.documentElement.scrollWidth > innerWidth + 1 ||
        box.scrollWidth > box.clientWidth + 1
      )
        results.push("horizontal overflow");
      const controls = [
        ...box.querySelectorAll<HTMLElement>(
          "button,a,textarea,input:not([type=checkbox]),select,summary,label.bulk-pick,label.direct-check",
        ),
      ].filter((n) => n.offsetWidth > 0);
      for (const n of controls) {
        // The whole payment radio tile is a native clickable label.
        const target = n.matches("input[type=radio]")
          ? n.closest("label") || n
          : n;
        const r = target.getBoundingClientRect(),
          label = n.textContent?.trim().slice(0, 24) || n.tagName;
        if (r.height < 43.99 || r.width < 43.99)
          results.push("target " + label);
        if (r.right > innerWidth + 1 || r.left < -1)
          results.push("outside " + label);
        if (parseFloat(getComputedStyle(n).fontSize) < 14)
          results.push("type " + label);
        if (n.tagName === "BUTTON" && n.scrollWidth > n.clientWidth + 1)
          results.push("clipped " + label);
      }
      if (!controls.length) results.push("no controls");
      return results;
    });
    issues.push(...errors.map((e) => selector + " " + width + " " + e));
  }
  await page.setViewportSize({ width: 390, height: 844 });
  expect(issues).toEqual([]);
}
