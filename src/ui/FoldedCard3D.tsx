import { useLayoutEffect, useRef } from "react";
import type { CSSProperties, ReactNode } from "react";

export type LeafFace = { label: string; content: ReactNode; className?: string };

/** Keep both sides of every leaf mounted so the compositor only moves paper. */
export function FoldedCard3D({ faces, page, wide, book = false }: {
  faces: LeafFace[];
  page: number;
  wide: boolean;
  book?: boolean;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = viewport.current;
    if (!node) return;
    // A resize changes the camera's coordinate system. Lay it out before allowing
    // the next navigation to interpolate from that position.
    node.dataset.motion = "false";
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => { node.dataset.motion = "true"; });
    });
    return () => cancelAnimationFrame(frame);
  }, [wide]);
  const padded = [...faces];
  if (padded.length === 1) padded.push({ label:"", content:null });
  else if (padded.length % 2) padded.splice(padded.length - 1, 0, { label: "", content: null });
  const active = faces.length > 1 && page === faces.length - 1 ? padded.length - 1 : page;
  const count = padded.length / 2;
  const turned = Math.floor((active + 1) / 2);
  const lastTurn = useRef(turned);
  const slide = !wide && turned === lastTurn.current;
  useLayoutEffect(() => { lastTurn.current = turned; }, [turned]);
  const closed = turned === 0 || turned === count;
  const view = wide && !closed ? "spread" : active % 2 ? "left" : "right";

  return <div ref={viewport} className="card3d-viewport" data-wide={wide} data-book={book}>
    <div className="card3d" data-view={view} data-slide={slide}
      data-state={turned === 0 ? "closed-front" : turned === count ? "closed-back" : "open"}>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="card3d-leaf" data-turned={index < turned}
          style={{
            "--leaf-depth": `${(count - index) * 0.25}px`,
            "--front-stack": count - index,
            "--back-stack": index + 1,
          } as CSSProperties}>
          {padded.slice(index * 2, index * 2 + 2).map((face, side) => {
            const position = index * 2 + side;
            const visible = view === "spread" ? position === turned * 2 - 1 || position === turned * 2 : position === active;
            return <article key={side} className={`card3d-face ${face.className ?? ""}`}
              data-side={side === 0 ? "front" : "back"} aria-label={face.label || undefined}
              aria-hidden={!visible} inert={!visible}>{face.content}</article>;
          })}
        </div>
      ))}
    </div>
  </div>;
}
