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
    const visible = (element: Element) => {
      const rect = element.getBoundingClientRect();
      if (rect.width <= 2 || rect.height <= 2 || getComputedStyle(element).visibility !== "visible" ||
          element.closest("[inert], [hidden], [aria-hidden=true], [data-size-exempt]")) return false;
      for (let parent = element.closest("details:not([open])"); parent; parent = parent.parentElement?.closest("details:not([open])") ?? null) {
        if (!parent.querySelector(":scope > summary")?.contains(element)) return false;
      }
      return true;
    };
    const label = (element: Element) => (element.getAttribute("aria-label") || element.getAttribute("placeholder") ||
      element.textContent?.trim() || element.id || element.tagName).slice(0, 50);
    if (document.documentElement.scrollWidth > innerWidth + 1) issues.push("Horizontal page overflow");
    for (const field of document.querySelectorAll("input:not([type=checkbox],[type=radio],[type=hidden],[type=color],[type=range],[type=file]), select, textarea")) {
      if (visible(field) && !field.closest(".editor-inspector") && field.getBoundingClientRect().width > 642) {
        issues.push(`Oversized field: ${label(field)}`);
      }
    }
    for (const card of document.querySelectorAll('.design-canvas[data-design-kind="card"]')) {
      if (!visible(card) || card.closest(".card-viewer, .draft-thumbnail")) continue;
      const { width, height } = card.getBoundingClientRect();
      if (card.closest(".editor-stage")) {
        if (width < 138) issues.push(`Editor card only ${Math.round(width)}px wide`);
        continue;
      }
      const tile = card.closest(".audit-sample-grid, .template-browser, .card-vault, .audit-sample-fold");
      if (width < (tile ? 118 : 138) || width > (innerWidth < 768 ? 262 : 302) || height > innerHeight * 0.9) {
        issues.push(`Card preview ${Math.round(width)}×${Math.round(height)}: ${label(card)}`);
      }
    }
    for (const text of document.querySelectorAll("main p, main li, main dd, dialog p")) {
      if (!visible(text) || text.closest(".design-canvas") || (text.textContent?.trim().length ?? 0) < 100) continue;
      const width = text.getBoundingClientRect().width;
      const charactersPerLine = width / (parseFloat(getComputedStyle(text).fontSize) * 0.5);
      if (charactersPerLine > 75.5) issues.push(`About ${Math.round(charactersPerLine)} characters per line: ${label(text)}`);
    }
    if (innerWidth >= 768) {
      for (const button of document.querySelectorAll("main button, main a.primary, main a.secondary")) {
        if (!visible(button) || button.closest(".design-canvas, .editor-inspector, .design-bottom-tools, .studio-page-strip")) continue;
        if (button.getBoundingClientRect().width > 422) issues.push(`Button wider than 420px: ${label(button)}`);
      }
      for (const image of document.querySelectorAll("main img, main video")) {
        if (!visible(image) || image.closest(".design-canvas") || image.getBoundingClientRect().height <= innerHeight * 0.72) continue;
        issues.push(`Media taller than 72% of the viewport: ${label(image)}`);
      }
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
      // The favorite button and its own tile share a corner by design.
      if (e.closest(".template-tile") && e.closest(".template-tile") === b.closest(".template-tile") &&
          (e.matches(".template-favorite") || b.matches(".template-favorite"))) return [];
      // FAQ summaries are stacked full-width rows with a visible divider as their separator.
      if (e.matches(".audit-faq > details > summary") && b.matches(".audit-faq > details > summary") &&
          e.closest(".audit-faq") === b.closest(".audit-faq") && r.height >= 44 && s.height >= 44 &&
          getComputedStyle(b.parentElement!).borderTopWidth !== "0px") return [];
      const x = Math.min(r.right,s.right) - Math.max(r.left,s.left);
      const y = Math.min(r.bottom,s.bottom) - Math.max(r.top,s.top);
      const gap = x > 3 ? -y : y > 3 ? -x : 8;
      return gap < 7.75 ? [`${name(e)} / ${name(b)} (${Math.round(gap)}px)`] : [];
    }));
    const namedControls = controls.filter(element => element.matches("button, summary, a") && !element.closest(".design-canvas"));
    return {
      gaps,
      clipped: namedControls.filter(element => element.scrollWidth > element.clientWidth + 1).map(name),
      smallText: namedControls.filter(element =>
        parseFloat(getComputedStyle(element).fontSize) < (element.closest(".studio-page-strip, .design-bottom-tools") ? 12 : 14)).map(name),
      smallTargets: innerWidth < 768 ? namedControls.filter(element => element.getBoundingClientRect().height < 43.75).map(name) : [],
      sidewaysScroll: document.documentElement.scrollWidth > innerWidth + 1,
      strayBorders: Array.from(root.querySelectorAll("details")).filter(el =>
        el.getBoundingClientRect().width > 0 && parseFloat(getComputedStyle(el).borderTopWidth) > 0 &&
        !el.closest(".audit-faq,.audit-included,[data-accordion]")).map(el => el.className),
    };
  });
}
