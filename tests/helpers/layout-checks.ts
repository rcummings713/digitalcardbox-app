import type { Page } from "@playwright/test";

export function tileCornerReport(page: Page) {
  return page.locator(".template-tile").evaluateAll(tiles => {
    const issues: string[] = [];
    const inset = innerWidth < 600 ? 6 : 8;
    const diameter = innerWidth < 400 ? 24 : innerWidth < 600 ? 28 : 32;
    const iconSize = innerWidth < 400 ? 14 : innerWidth < 600 ? 16 : 18;
    const intersects = (a: DOMRect, b: DOMRect, clearance = 0) =>
      a.right + clearance > b.left && a.left - clearance < b.right &&
      a.bottom + clearance > b.top && a.top - clearance < b.bottom;

    for (const [index, tile] of tiles.entries()) {
      const choice = tile.querySelector(".template-choice")!;
      const name = choice.getAttribute("aria-label");
      const card = tile.querySelector(".design-canvas")!;
      const heart = tile.querySelector(".template-favorite")!.getBoundingClientRect();
      const circleElement = tile.querySelector("[data-heart-circle]")!;
      const circle = circleElement.getBoundingClientRect();
      const cover = card.getBoundingClientRect();
      const icon = circleElement.querySelector("svg")!.getBoundingClientRect();
      if ([cover.right - circle.right, cover.bottom - circle.bottom].some(value => Math.abs(value - inset) > 0.5) ||
          circle.width !== diameter || circle.height !== diameter) issues.push(`${name}: heart circle inset or diameter`);
      if (icon.width !== iconSize || icon.height !== iconSize ||
          Math.abs(icon.x + icon.width / 2 - circle.x - circle.width / 2) > 1 ||
          Math.abs(icon.y + icon.height / 2 - circle.y - circle.height / 2) > 1) {
        issues.push(`${name}: heart icon ${icon.width}×${icon.height} at ${icon.x - circle.x}, ${icon.y - circle.y}`);
      }
      if (heart.width < 44 || heart.height < 44 ||
          tiles.some((neighbor, otherIndex) => index !== otherIndex && intersects(heart, neighbor.getBoundingClientRect()))) {
        issues.push(`${name}: heart tap target`);
      }

      for (const layer of card.querySelectorAll(".design-text-layer, [data-layer-id], .lettering-accent")) {
        const range = document.createRange();
        range.selectNodeContents(layer);
        const text = layer.textContent?.trim();
        const rects = text ? [...range.getClientRects()] : [layer.getBoundingClientRect()];
        if (rects.some(rect => rect.width > 0 && rect.height > 0 && intersects(circle, rect, 4))) {
          issues.push(`${name}: heart too close to ${text || layer.getAttribute("class")}`);
        }
      }
      for (const label of tile.querySelectorAll("*")) {
        if (card.contains(label) || label.children.length || !label.textContent?.trim() ||
            label.closest(".sr-only")) continue;
        const style = getComputedStyle(label);
        if (label.getBoundingClientRect().width > 0 && style.visibility === "visible" && Number(style.opacity) > 0) {
          issues.push(`${name}: visible tile caption`);
        }
      }
    }
    return issues;
  });
}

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
      // Compare layout width to layout font size. A transformed bounding box
      // includes the homepage scale, while getComputedStyle().fontSize does not.
      const width = text.closest(".home-board, .studio-board, .info-frame .info-board") ? text.clientWidth : text.getBoundingClientRect().width;
      const charactersPerLine = width / (parseFloat(getComputedStyle(text).fontSize) * 0.5);
      if (charactersPerLine > 75.5) issues.push(`About ${Math.round(charactersPerLine)} characters per line: ${label(text)}`);
    }
    if (innerWidth >= 768) {
      for (const button of document.querySelectorAll("main button, main a.primary, main a.secondary")) {
        if (!visible(button) || button.closest(".design-canvas, .editor-inspector, .design-bottom-tools, .studio-page-strip")) continue;
        // The two interactive media rows span the Studio card's 449px content area.
        const max = button.matches(".studio-board :is(.audio-row,.studio-photo-frame)") ? 450 : 420;
        const width = button.closest(".studio-board") ? button.clientWidth : button.getBoundingClientRect().width;
        if (width > max + 2) issues.push(`Button wider than ${max}px: ${label(button)}`);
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
        // A scrolled thumbnail outside the horizontal strip cannot overlap its collapse button.
        if (ancestor.matches(".studio-page-strip") && (rect.left < viewport.left - 1 || rect.right > viewport.right + 1)) return false;
      }
      if (el.tagName === "A" && getComputedStyle(el).display === "inline") return false;
      return true;
    });
    const name = (e: HTMLElement) => e.getAttribute("aria-label") || e.innerText.trim().slice(0, 45) || e.id || e.tagName;
    // Measure fitted pages in their desktop layout units.
    // QR pills extend their hit areas into the whitespace above and below.
    const board = document.querySelector<HTMLElement>(".home-board, .studio-board, .info-frame .info-board");
    const scale = board ? board.getBoundingClientRect().width / board.offsetWidth : 1;
    const rects = controls.map(e => ({ e, r: e.getBoundingClientRect() }));
    const gaps = rects.flatMap(({e, r}, index) => rects.slice(index + 1).flatMap(({e: b, r: s}) => {
      if (e.contains(b) || b.contains(e) || e.closest(".design-canvas") || b.closest(".design-canvas")) return [];
      // FAQ summaries are stacked full-width rows with a visible divider as their separator.
      if (e.matches(".audit-faq > details > summary") && b.matches(".audit-faq > details > summary") &&
          e.closest(".audit-faq") === b.closest(".audit-faq") && e.clientHeight >= 44 && b.clientHeight >= 44 &&
          getComputedStyle(b.parentElement!).borderTopWidth !== "0px") return [];
      const x = Math.min(r.right,s.right) - Math.max(r.left,s.left);
      const y = Math.min(r.bottom,s.bottom) - Math.max(r.top,s.top);
      const gap = x > 3 ? -y : y > 3 ? -x : Infinity;
      const onBoard = board?.contains(e) && board.contains(b);
      const studio = onBoard && board.classList.contains("studio-board");
      // The segmented switch is contiguous. Swatches and gift pills have 6px gaps.
      const minGap = studio && e.closest(".switch-pill")?.contains(b) ? 0
        : studio && e.closest(".color-options,.sign-pills")?.contains(b) ? 6 : 8;
      return gap < (minGap - .25) * (onBoard ? scale : 1) ? [`${name(e)} / ${name(b)} (${Math.round(gap)}px)`] : [];
    }));
    const namedControls = controls.filter(element => element.matches("button, summary, a") && !element.closest(".design-canvas"));
    return {
      gaps,
      clipped: namedControls.filter(element => element.scrollWidth > element.clientWidth + 1).map(name),
      smallText: namedControls.filter(element =>
        parseFloat(getComputedStyle(element).fontSize) < (element.closest(".studio-page-strip, .design-bottom-tools, .studio-board") ? 12 : 14)).map(name),
      smallTargets: innerWidth < 768 ? namedControls.filter(element => {
        if (element.closest(".studio-board")) {
          // The tool labels are 16px high, color swatches and pills at least 24px.
          const label = element.matches(".studio-title a,.canvas-label,.studio-delivery h2 button");
          return element.getBoundingClientRect().height < (label ? 15.75 : 23.75) * scale;
        }
        const hit = element.matches(".qr-controls :is(.sign-pills,.sign-url) button")
          ? getComputedStyle(element, "::after") : null;
        const extra = hit ? -parseFloat(hit.top) - parseFloat(hit.bottom) - 2 : 0;
        const height = element.getBoundingClientRect().height + extra * scale;
        return height < (board?.contains(element) ? 35.75 * scale : 43.75);
      }).map(name) : [],
      sidewaysScroll: document.documentElement.scrollWidth > innerWidth + 1,
      strayBorders: Array.from(root.querySelectorAll("details")).filter(el =>
        el.getBoundingClientRect().width > 0 && parseFloat(getComputedStyle(el).borderTopWidth) > 0 &&
        !el.closest(".audit-faq,.audit-included,[data-accordion]")).map(el => el.className),
    };
  });
}

export function controlRowReport(page: Page, scope: string) {
  return page.locator(scope).evaluate(row => {
    const controls = [...row.querySelectorAll("input, select, button, a.primary, a.secondary")]
      .map(control => control.getBoundingClientRect()).filter(rect => rect.width > 0 && rect.height > 0);
    return controls.flatMap((a, index) => controls.slice(index + 1).flatMap(b => {
      if (Math.min(a.bottom, b.bottom) <= Math.max(a.top, b.top) || a.right > b.left) return [];
      return Math.abs(a.top - b.top) <= 1 && Math.abs(a.height - b.height) <= 1 && b.left - a.right >= 8
        ? [] : [`${Math.round(a.height)}px and ${Math.round(b.height)}px controls do not align`];
    }));
  });
}

export async function fixedBarReport(page: Page) {
  return page.evaluate(() => {
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
    const bars = [...document.querySelectorAll(".audit-workspace-tabs, .audit-bottom-action")]
      .filter(bar => getComputedStyle(bar).position === "fixed");
    return [...document.querySelectorAll("footer a, main a, main input, main select, main button, main textarea, main summary")].filter(control => {
      // Closed disclosures may still report layout boxes in Chromium.
      if (!control.checkVisibility() || control.closest("[inert], details:not([open]) > :not(summary)")) return false;
      const box = control.getBoundingClientRect();
      if (!box.width || box.y < 0 || box.bottom > innerHeight || bars.some(bar => bar.contains(control))) return false;
      const other = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      return other && bars.some(bar => bar.contains(other));
    }).map(control => control.getAttribute("aria-label") || control.textContent?.trim() || control.tagName);
  });
}
