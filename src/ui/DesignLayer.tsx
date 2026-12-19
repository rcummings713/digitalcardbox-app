import { useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent, PointerEvent, ReactNode } from "react";

export type LayerGeometry = { x: number; y: number; width: number; height: number; rotation?: number };
type Operation = "move" | "resize" | "rotate";
const round = (number: number) => Math.round(number * 10) / 10;
const clamp = (number: number, min: number, max: number) => Math.min(max, Math.max(min, number));
const snap = (number: number, guides: number[]) => guides.find(guide => Math.abs(guide - number) < 2) ?? number;

export function DesignLayer({
  geometry, label, selected, minimum = 1, locked, onSelect, onChange, children, style, className, frame, decoration,
}: {
  geometry: LayerGeometry;
  label: string;
  selected: boolean;
  minimum?: number;
  locked?: boolean;
  onSelect: () => void;
  onChange: (geometry: LayerGeometry) => void;
  children: ReactNode;
  style?: CSSProperties;
  className: string;
  frame?: string;
  decoration?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const gesture = useRef<{ box: DOMRect; geometry: LayerGeometry; x: number; y: number; angle: number; operation: Operation } | null>(null);
  const current = useRef<LayerGeometry | null>(null);
  const [preview, setPreview] = useState<LayerGeometry | null>(null);
  const position = preview || geometry;
  function begin(event: PointerEvent<HTMLButtonElement>, operation: Operation) {
    if (event.button !== 0) return;
    onSelect();
    const box = host.current?.closest(".design-canvas, .studio-inside-page")?.getBoundingClientRect();
    if (locked || !box?.width || !box.height) return;
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    const cx = box.left + (geometry.x + geometry.width / 2) * box.width / 100;
    const cy = box.top + (geometry.y + geometry.height / 2) * box.height / 100;
    gesture.current = { box, geometry, x: event.clientX, y: event.clientY, angle: Math.atan2(event.clientY - cy, event.clientX - cx), operation };
  }
  function move(event: PointerEvent<HTMLButtonElement>) {
    const start = gesture.current;
    if (!start) return;
    const g = start.geometry;
    const { box } = start;
    const dx = (event.clientX - start.x) / box.width * 100;
    const dy = (event.clientY - start.y) / box.height * 100;
    if (!current.current && Math.abs(dx) + Math.abs(dy) < .6) return;
    let next: LayerGeometry;
    if (start.operation === "rotate") {
      const cx = box.left + (g.x + g.width / 2) * box.width / 100;
      const cy = box.top + (g.y + g.height / 2) * box.height / 100;
      const angle = (g.rotation || 0) + (Math.atan2(event.clientY - cy, event.clientX - cx) - start.angle) * 180 / Math.PI;
      next = { ...g, rotation: Math.round(((angle % 360 + 540) % 360) - 180) };
    } else if (start.operation === "resize") {
      next = { ...g, width: clamp(round(g.width + dx), minimum, 100 - g.x), height: clamp(round(g.height + dy), minimum, 100 - g.y) };
    } else {
      next = { ...g,
        x: clamp(round(snap(g.x + dx, [8, (100 - g.width) / 2, 92 - g.width])), 0, 100 - g.width),
        y: clamp(round(snap(g.y + dy, [8, (100 - g.height) / 2, 92 - g.height])), 0, 100 - g.height),
      };
    }
    current.current = next;
    setPreview(next);
  }
  function finish(commit: boolean) {
    if (commit && current.current) onChange(current.current);
    gesture.current = null;
    current.current = null;
    setPreview(null);
  }
  function key(event: KeyboardEvent<HTMLButtonElement>, operation: Operation) {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const nudge = event.shiftKey ? 5 : 1;
    const dx = event.key === "ArrowLeft" ? -nudge : event.key === "ArrowRight" ? nudge : 0;
    const dy = event.key === "ArrowUp" ? -nudge : event.key === "ArrowDown" ? nudge : 0;
    if (locked || (!dx && !dy)) return;
    event.preventDefault();
    if (operation === "rotate") onChange({ ...geometry, rotation: clamp((geometry.rotation || 0) + (dx || dy) * 5, -180, 180) });
    else if (operation === "resize") onChange({ ...geometry, width: clamp(geometry.width + dx, minimum, 100 - geometry.x), height: clamp(geometry.height + dy, minimum, 100 - geometry.y) });
    else onChange({ ...geometry, x: clamp(geometry.x + dx, 0, 100 - geometry.width), y: clamp(geometry.y + dy, 0, 100 - geometry.height) });
  }
  function handles(operation: Operation) {
    return {
      onPointerDown: (event: PointerEvent<HTMLButtonElement>) => begin(event, operation),
      onPointerMove: move,
      onPointerUp: () => finish(true),
      onPointerCancel: () => finish(false),
      onLostPointerCapture: () => finish(false),
      onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => key(event, operation),
    };
  }
  return <div ref={host} className={className + " editable-design-layer"} data-frame={frame} data-decoration={decoration}
    data-selected={selected} style={{ ...style, left: position.x + "%", top: position.y + "%",
      width: position.width + "%", height: position.height + "%", transform: `rotate(${position.rotation || 0}deg)` }}>
    <button type="button" className="design-layer-hit" aria-label={"Select " + label} aria-pressed={selected}
      onClick={onSelect} {...handles("move")}>{children}</button>
    {selected && !locked && <>
      <button type="button" className="design-layer-resize" aria-label={"Resize " + label} {...handles("resize")} />
      <button type="button" className="design-layer-rotate" aria-label={"Rotate " + label} {...handles("rotate")} />
    </>}
  </div>;
}
