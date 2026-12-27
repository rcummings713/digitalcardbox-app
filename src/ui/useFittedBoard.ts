import { useLayoutEffect, useRef } from "react";

/** Scale a fixed composition as one unit, preserving the reference line breaks. */
export function useFittedBoard() {
  const frame = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const viewport = frame.current!;
    const board = viewport.firstElementChild as HTMLElement;
    const fit = () => {
      const scale = viewport.getBoundingClientRect().width / board.offsetWidth;
      if (!scale) return;
      board.style.transform = `scale(${scale})`;
      board.style.setProperty("--home-tap", `${32 / scale}px`);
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
    };
  }, []);
  return frame;
}
