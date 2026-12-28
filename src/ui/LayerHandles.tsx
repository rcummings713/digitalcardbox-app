import { useRef } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import type { LayerGeometry } from "./DesignLayer";
import { StudioIcon } from "./StudioIcons";

const handles = ["nw", "ne", "sw", "se", "w", "e", "rotate", "move"] as const;
type Handle = typeof handles[number];
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max));
const round = (n: number) => Math.round(n * 10) / 10;

export function LayerHandles<T extends LayerGeometry>({ label, position, minimum = 1, text, preview, commit }: {
  label: string;
  position: T;
  minimum?: number;
  text?: boolean;
  preview: (position: T | null) => void;
  commit: (position: T) => void;
}) {
  const drag = useRef<{ x: number; y: number; box: DOMRect; initial: T; next?: T } | null>(null);

  function adjust(g: T, handle: Handle, dx: number, dy: number, turn = 0): T {
    const inset = text ? 3 : 0, limit = 100 - inset;
    if (handle === "rotate") return { ...g, rotation: Math.round((((g.rotation || 0) + turn) % 360 + 540) % 360 - 180) };
    if (handle === "move") return { ...g, x: clamp(round(g.x + dx), inset, limit - g.width),
      y: clamp(round(g.y + dy), inset, limit - g.height) };
    const left = handle.endsWith("w"), top = handle.startsWith("n");
    const right = g.x + g.width, bottom = g.y + g.height;
    const width = clamp(round(g.width + (left ? -dx : dx)), text ? 30 : minimum, left ? right - inset : limit - g.x);
    const height = handle.length === 1 ? g.height : clamp(round(g.height + (top ? -dy : dy)), text ? 8 : minimum,
      Math.min(text ? 70 : 100, top ? bottom - inset : limit - g.y));
    return { ...g, width, height, x: left ? round(right - width) : g.x, y: top ? round(bottom - height) : g.y };
  }

  function begin(event: PointerEvent<HTMLButtonElement>) {
    const box = event.currentTarget.closest(".design-canvas")?.getBoundingClientRect();
    if (!box?.width || !box.height || event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { box, initial: position, x: event.clientX, y: event.clientY };
  }
  function move(event: PointerEvent<HTMLButtonElement>, handle: Handle) {
    const start = drag.current;
    if (!start || !event.isPrimary) return;
    const { box, initial: g, x, y } = start;
    const dx = event.clientX - x, dy = event.clientY - y;
    if (!start.next && Math.hypot(dx, dy) < 2) return;
    const cx = box.left + (g.x + g.width / 2) * box.width / 100;
    const cy = box.top + (g.y + g.height / 2) * box.height / 100;
    const turn = (Math.atan2(event.clientY - cy, event.clientX - cx) - Math.atan2(y - cy, x - cx)) * 180 / Math.PI;
    // Resolve resize gestures along the layer axes, even on a rotated selection.
    const angle = handle === "move" ? 0 : (g.rotation || 0) * Math.PI / 180;
    const u = dx * Math.cos(angle) + dy * Math.sin(angle);
    const v = dy * Math.cos(angle) - dx * Math.sin(angle);
    start.next = adjust(g, handle, u * 100 / box.width, v * 100 / box.height, turn);
    preview(start.next);
  }
  function finish(save: boolean) {
    if (!drag.current) return;
    if (save && drag.current.next) commit(drag.current.next);
    drag.current = null;
    preview(null);
  }
  function key(event: KeyboardEvent<HTMLButtonElement>, handle: Handle) {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const step = event.shiftKey ? 5 : 1;
    const dx = event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0;
    const dy = event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0;
    if (!dx && !dy) return;
    event.preventDefault();
    commit(adjust(position, handle, dx, dy, (dx || dy) * 5));
  }
  return <div className="layer-handles" data-invert={position.y + position.height > 88} data-low={position.y + position.height > 65 && position.y > 25}>
    {handles.map(handle => {
      const control = handle === "rotate" ? "Rotate" : handle === "move" ? "Move" : undefined;
      return <button key={handle} type="button" data-grip={handle}
        aria-label={(control || (handle === "se" ? "Resize" : "Resize " + handle.toUpperCase())) + " " + label}
        tabIndex={control || handle === "se" ? 0 : -1}
        onPointerDown={begin} onPointerMove={event => move(event, handle)} onPointerUp={() => finish(true)}
        onPointerCancel={() => finish(false)} onLostPointerCapture={() => finish(false)}
        onKeyDown={event => key(event, handle)}>{control && <StudioIcon name={control} />}</button>;
    })}
  </div>;
}
