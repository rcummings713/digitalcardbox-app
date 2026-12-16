import type { Page } from "@playwright/test";

export function overlappingCardText(page: Page, scope = "body") {
  return page.locator(scope).evaluate(root => [...root.querySelectorAll(".design-canvas")].flatMap(canvas => {
    if (canvas.getBoundingClientRect().width < 40) return [];
    const layers = Array.from(canvas.querySelectorAll(".design-text-layer")).flatMap(node => {
      if (!node.textContent?.trim() || getComputedStyle(node).visibility === "hidden") return [];
      const range = document.createRange();
      range.selectNodeContents(node);
      return [{ text: node.textContent.trim(), rects: Array.from(range.getClientRects()) }];
    });
    return layers.flatMap((layer, index) => layers.slice(index + 1).filter(other =>
      layer.rects.some(a => other.rects.some(b =>
        Math.min(a.right, b.right) - Math.max(a.left, b.left) > 4 &&
        Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 4))
    ).map(other => layer.text + " × " + other.text));
  }));
}

export function sizeReport(page: Page) {
  return page.evaluate(() => {
    const issues: string[] = [];
    const visible = (e: Element) => e.getBoundingClientRect().width > 2 &&
      e.getBoundingClientRect().height > 2 && getComputedStyle(e).visibility !== "hidden" &&
      !e.closest("[inert], [hidden], [aria-hidden=true]");
    if (document.documentElement.scrollWidth > innerWidth + 1) issues.push("Horizontal page overflow");
    for (const el of document.querySelectorAll("input:not([type]), input:is([type=text],[type=search],[type=email],[type=tel],[type=password]), select, textarea")) {
      if (visible(el) && el.getBoundingClientRect().width > 642) issues.push(`Oversized field: ${el.getAttribute("id")}`);
    }
    for (const el of document.querySelectorAll(".direct-review-card .design-canvas, .direct-details-preview .design-canvas, .direct-preview .design-canvas, .audit-product-split > .design-presentation .design-canvas")) {
      if (visible(el) && el.getBoundingClientRect().width > (innerWidth < 768 ? 262 : 302)) issues.push("Oversized card preview");
    }
    return issues;
  });
}

export function spacingReport(page: Page, scope: string) {
  return page.locator(scope).evaluate(root => {
    const controls = Array.from(root.querySelectorAll<HTMLElement>("button, summary, a, input:not([type=hidden]), select, textarea")).filter(el => {
      if (!el.getClientRects().length || el.closest("[inert],[hidden],[aria-hidden=true],[data-spacing-exempt]")) return false;
      const style = getComputedStyle(el);
      if (style.visibility !== "visible" || style.display === "contents") return false;
      const rect = el.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) return false;
      for (let ancestor = el.parentElement; ancestor && ancestor !== root; ancestor = ancestor.parentElement) {
        if (ancestor.matches("details:not([open])") &&
            !ancestor.querySelector(":scope > summary")?.contains(el)) return false;
        if (!/(auto|scroll|hidden|clip)/.test(getComputedStyle(ancestor).overflowY)) continue;
        const viewport = ancestor.getBoundingClientRect();
        if (rect.top < viewport.top - 1 || rect.bottom > viewport.bottom + 1) return false;
      }
      if (el.tagName === "A" && getComputedStyle(el).display === "inline") return false;
      return true;
    });
    const name = (e: HTMLElement) => e.getAttribute("aria-label") || e.innerText.trim().slice(0, 45) || e.id || e.tagName;
    const rects = controls.map(e => ({ e, r: e.getBoundingClientRect() }));
    const gaps = rects.flatMap(({e, r}, index) => rects.slice(index + 1).flatMap(({e: b, r: s}) => {
      if (e.contains(b) || b.contains(e) || e.closest(".design-canvas") || b.closest(".design-canvas")) return [];
      const x = Math.min(r.right,s.right) - Math.max(r.left,s.left);
      const y = Math.min(r.bottom,s.bottom) - Math.max(r.top,s.top);
      const gap = x > 3 ? -y : y > 3 ? -x : 8;
      return gap < 7.75 ? [`${name(e)} / ${name(b)} (${Math.round(gap)}px)`] : [];
    }));
    return {
      gaps,
      strayBorders: Array.from(root.querySelectorAll("details")).filter(el =>
        el.getBoundingClientRect().width > 0 && parseFloat(getComputedStyle(el).borderTopWidth) > 0 &&
        !el.closest(".audit-faq,.audit-included,[data-accordion]")).map(el => el.className),
    };
  });
}
