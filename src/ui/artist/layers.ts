import type { Artwork, Blueprint } from "../../modules/design/artist";
import { importedType, styleBlock, type DesignBlock } from "../../modules/design/contracts.ts";
import { textPanel, type PanelName } from "../../modules/design/folded-card.ts";

export type Layer = Artwork | DesignBlock;
export type Patch = Partial<DesignBlock & Artwork>;
export const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(n, a));
export const round = (n: number) => Math.round(n * 100) / 100;
export const isArt = (l: Layer): l is Artwork => "shape" in l;
export const required = (id: string) => ["message", "title", "details", "signature"].includes(id);
export function art(shape: Artwork["shape"], panel: PanelName, fill: string): Artwork {
  const line = shape === "line" || shape === "ink";
  return {
    id: "art-" + crypto.randomUUID(),
    label: shape[0].toUpperCase() + shape.slice(1),
    panel,
    shape,
    x: 30,
    y: 35,
    width: 40,
    height: line ? 2 : 28.57,
    order: 12,
    fill,
    stroke: line ? fill : "#352433",
    weight: line ? 2 : 0,
    opacity: 100,
    radius: 0,
    rotation: 0,
  };
}
export function pageLayers(d: Blueprint, face: PanelName) {
  return [
    ...d.layers.filter((l) => l.panel === face),
    ...d.design.blocks.filter((b) => d.kind !== "card" || textPanel(b) === face),
  ].sort((a, b) => (a.order ?? 50) - (b.order ?? 50));
}
export function constrain(layer: Layer, imported = false): Layer {
  const l = { ...layer };
  const text = !isArt(l);
  const max = text ? 97 : 100;
  l.width = round(clamp(l.width, text ? 30 : 0.1, text ? 94 : 200));
  l.height = round(clamp(l.height, text ? imported ? importedType.minHeight : 8 : 0.1, text ? 70 : 200));
  l.x = round(clamp(l.x, text ? 3 : -100, text ? max - l.width : max));
  l.y = round(clamp(l.y, text ? 3 : -100, text ? max - l.height : max));
  if (l.rotation) l.rotation = round(clamp(l.rotation, -180, 180));
  return l;
}
export function changeLayers(d: Blueprint, ids: string[], fn: (l: Layer) => Patch): Blueprint {
  const update = <T extends Layer>(l: T) => {
    if (!ids.includes(l.id)) return l;
    const patch = fn(l);
    return constrain(isArt(l) ? { ...l, ...patch } : styleBlock(l, patch), !!d.importDigest) as T;
  };
  return { ...d, layers: d.layers.map(update), design: { ...d.design, blocks: d.design.blocks.map(update) } };
}
export function stack(d: Blueprint, sorted: Layer[]) {
  return changeLayers(
    d,
    sorted.map((l) => l.id),
    (l) => ({ order: sorted.findIndex((s) => s.id === l.id) + 1 }),
  );
}
export function aligned(d: Blueprint, selected: Layer[], axis: "x" | "y", edge: number) {
  const size = axis === "x" ? "width" : "height";
  const sorted = [...selected].sort((a, b) => a[axis] - b[axis]);
  const start = sorted.length === 1 ? 3 : Math.min(...sorted.map((l) => l[axis]));
  const end = sorted.length === 1 ? 97 : Math.max(...sorted.map((l) => l[axis] + l[size]));
  const gap = (end - start - sorted.reduce((s, l) => s + l[size], 0)) / Math.max(sorted.length - 1, 1);
  return changeLayers(
    d,
    selected.map((l) => l.id),
    (l) => {
      const at = sorted.findIndex((s) => s.id === l.id);
      return {
        [axis]:
          edge === 2
            ? start + gap * at + sorted.slice(0, at).reduce((s, t) => s + t[size], 0)
            : start + (end - start - l[size]) * edge,
      };
    },
  );
}
export function inkStroke(points: number[][], face: PanelName, color: string, weight: number): Artwork {
  const xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1]);
  const x = Math.min(...xs),
    y = Math.min(...ys);
  const width = Math.max(0.1, Math.max(...xs) - x),
    height = Math.max(0.1, Math.max(...ys) - y);
  return {
    ...art("ink", face, color),
    x,
    y,
    width,
    height,
    weight,
    points: points.map(([a, b]) => [round((100 * (a - x)) / width), round((100 * (b - y)) / height)]),
  };
}
export function snapDelta(value: number, size: number, other: Layer[], axis: "x" | "y", grid: boolean) {
  const guides = [
    0,
    3,
    8,
    50,
    92,
    97,
    100,
    ...other
      .filter((l) => !l.hidden)
      .flatMap((l) => {
        const extent = l[axis === "x" ? "width" : "height"];
        return [l[axis], l[axis] + extent / 2, l[axis] + extent];
      }),
  ];
  if (grid) guides.push(...Array.from({ length: 21 }, (_, i) => i * 5));
  let delta = 0.65,
    guide: number | undefined;
  for (const target of guides)
    for (const p of [value, value + size / 2, value + size]) {
      if (Math.abs(target - p) < Math.abs(delta)) {
        delta = target - p;
        guide = target;
      }
    }
  return { delta: guide === undefined ? 0 : delta, guide };
}

// Copy appearance without transferring the source content, position, lock or asset.
export function styleFamily(layer: Layer) {
  return !isArt(layer) ? "text" : layer.shape === "image" ? "photo" : "shape";
}
export function stylePatch(source: Layer, target: Layer): Patch {
  if (styleFamily(source) !== styleFamily(target)) return {};
  if (!isArt(source)) {
    const { font, bold, italic, underline, tracking, leading, color, align, size } = source;
    const max = target.id.startsWith("lettering-") && target.panel === "front" ? 120 : 40;
    return { font, bold, italic, underline, tracking, leading, color, align, size: Math.min(size, max) };
  }
  const {
    opacity,
    shadow,
    blur,
    blend,
    radius,
    brightness,
    contrast,
    saturation,
    mask,
    fill,
    stroke,
    weight,
    outline,
    gradient,
    angle,
  } = source;
  const common = { opacity, shadow, blur, blend, radius };
  return source.shape === "image"
    ? { ...common, brightness, contrast, saturation, mask }
    : { ...common, fill, stroke, weight, outline, gradient, angle };
}
