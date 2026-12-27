import { useLayoutEffect, useRef } from "react";

/** Scale a fixed composition as one unit, preserving the reference line breaks. */
export function useFittedBoard(enabled = true) {
  const frame = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!enabled) return;
    const viewport = frame.current!;
    const board = viewport.firstElementChild as HTMLElement;
    const fit = () => {
      // Pricing and How It Works can grow as disclosures open.
      viewport.style.setProperty("--board-height", String(board.offsetHeight));
      const scale = viewport.getBoundingClientRect().width / board.offsetWidth;
      if (!scale) return;
      board.style.transform = `scale(${scale})`;
      board.style.setProperty("--home-tap", `${32 / scale}px`);
      // Keep the open menu readable even when its header fits a phone screen.
      board.style.setProperty("--menu-scale", String(Math.max(1, 1 / scale)));
      viewport.style.height = `${board.offsetHeight * scale}px`;
    };
    fit();
    const observer = new ResizeObserver(fit);
    // The frame height is an output of fit(). Observing it again can trigger a
    // resize loop in WebKit when a phone rotates.
    observer.observe(board);
    window.addEventListener("resize", fit);
    return () => {
      window.removeEventListener("resize", fit);
      observer.disconnect();
      board.style.removeProperty("transform");
      board.style.removeProperty("--home-tap");
      board.style.removeProperty("--menu-scale");
      viewport.style.removeProperty("height");
      viewport.style.removeProperty("--board-height");
    };
  }, [enabled]);
  return frame;
}
