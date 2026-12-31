import {
  starter,
  sheetLayout,
  validateBlueprint,
  type Blueprint,
  type Collection,
  type Sequence,
} from "../../modules/design/artist";
import { maxStudioImageBytes, type DesignBlock } from "../../modules/design/contracts";
import { cardBlockLimit } from "../../modules/limits";
import { encodeCanvas } from "../photoUpload";
import { art, clamp, constrain } from "./layers";
import { fitLettering, loadTypefaces, samplePrint } from "./lettering";
import { surface, type Source } from "./importMedia";

export type Box = { x: number; y: number; width: number; height: number };
export type Region = Box & {
  kind: "text" | "photo" | "erase";
  text: string;
  role?: string;
  font?: DesignBlock["font"];
  align?: DesignBlock["align"];
  manualInk?: boolean;
  color: string;
  fill?: string;
  cover?: Box & { color: string };
};
export type Analysis = { kind: Collection | null; reveal: number; duplicate: string | null };
export type ImportPlan = {
  media: Source;
  name: string;
  kind: Collection;
  digest: string;
  filename: string;
  regions: Region[];
  reveal: number;
  fixed: boolean;
  preservePrint?: boolean;
  envelopeReveal?: boolean;
  clean?: HTMLCanvasElement;
};

export async function recognize(poster: HTMLCanvasElement, photos: Box[]) {
  const { createWorker, PSM } = await import("tesseract.js");
  const root = location.origin + "/assets/ocr";
  const worker = await createWorker("eng", 1, {
    workerPath: root + "/worker.min.js",
    corePath: root + "/core.js",
    langPath: root,
    workerBlobURL: false,
    cacheMethod: "none",
    errorHandler: () => {},
  });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
    const page = surface(poster.width, poster.height);
    page.drawImage(poster, 0, 0);
    // Faces and textures can be misread as letters. Keep photo regions out of the OCR pass.
    repair(
      page,
      poster,
      photos.map((box) => ({ ...box, kind: "erase", text: "", color: "#000000" })),
    );
    const { data } = await worker.recognize(page.canvas, {}, { blocks: true, text: true });
    const regions: Region[] = [];
    for (const block of data.blocks ?? []) {
      const { x0, x1, y0, y1 } = block.bbox;
      const text = block.text.trim();
      if (block.confidence < 55 || !/[a-z]{3}|[0-9]{3}|\b[a-z]{2} [a-z]{2}/i.test(text) || text.length > 200)
        continue;
      const x = Math.max(0, (x0 / poster.width) * 100 - 0.55);
      const y = Math.max(0, (y0 / poster.height) * 100 - 0.4);
      const region: Region = {
        kind: "text",
        text,
        x,
        y,
        color: "#302238",
        width: Math.min(100 - x, (x1 / poster.width) * 100 - x + 0.55),
        height: Math.min(100 - y, (y1 / poster.height) * 100 - y + 0.4),
      };
      if ((region.width > 90 && region.height > 40) || region.width < 4 || region.height < 1) continue;
      const [r, g, b] = edge(poster, region);
      if (r * 0.3 + g * 0.6 + b * 0.1 < 130) region.color = "#ffffff";
      region.color = samplePrint(poster, region, text.split("\n").length)?.color ?? region.color;
      regions.push(region);
    }
    return { words: data.text.slice(0, 5000), regions: regions.sort((a, b) => a.y - b.y) };
  } finally {
    await worker.terminate();
  }
}

// Look for rectangular, textured insets on a relatively uniform mat.
// A proposal never removes pixels unless the artist accepts it.
export function photoSuggestions(poster: HTMLCanvasElement): Box[] {
  const size = 50,
    cell = 5,
    n = size * cell;
  const ctx = surface(n, n);
  ctx.drawImage(poster, 0, 0, n, n);
  const pixels = ctx.getImageData(0, 0, n, n).data;
  const busy = new Set<number>();
  for (let i = 0; i < size * size; i++) {
    const offset = (i % size) * cell + Math.floor(i / size) * cell * n;
    let sum = 0;
    for (let y = 0; y < cell; y++)
      for (let x = 1; x < cell; x++) {
        const k = (offset + y * n + x) * 4;
        sum += Math.abs(pixels[k + 1] - pixels[k - 3]);
      }
    // A flat edge, even a strong one, needs texture in both directions.
    let vertical = 0;
    for (let y = 1; y < cell; y++)
      for (let x = 0; x < cell; x++) {
        const k = (offset + y * n + x) * 4;
        vertical += Math.abs(pixels[k + 1] - pixels[k + 1 - 4 * n]);
      }
    if (sum > 68 && vertical > 68) busy.add(i);
  }
  // Remove thin connecting lines such as ribbons before grouping components.
  const textured = new Set(busy);
  for (const i of textured) {
    let density = 0;
    for (let u = -2; u <= 2; u++)
      for (let v = -2; v <= 2; v++) {
        const x = clamp((i % size) + u, 0, size - 1),
          y = clamp(Math.floor(i / size) + v, 0, size - 1);
        if (textured.has(x + y * size)) density++;
      }
    if (density < 14) busy.delete(i);
  }
  // Split components that touch only at one corner or through a thin border.
  const dense = new Set(busy);
  for (const i of dense) {
    const x = i % size,
      y = Math.floor(i / size);
    if (
      (x > 0 && !dense.has(i - 1)) ||
      (x < size - 1 && !dense.has(i + 1)) ||
      (y > 0 && !dense.has(i - size)) ||
      (y < size - 1 && !dense.has(i + size))
    )
      busy.delete(i);
  }
  const boxes: Box[] = [];
  for (const seed of busy) {
    const group = new Set([seed]);
    busy.delete(seed);
    let left = size,
      top = size,
      right = 0,
      bottom = 0;
    for (const i of group) {
      const x = i % size,
        y = Math.floor(i / size);
      left = Math.min(x, left);
      right = Math.max(x, right);
      top = Math.min(y, top);
      bottom = Math.max(y, bottom);
      for (const j of [i - size, i + size, x ? i - 1 : -1, x < size - 1 ? i + 1 : -1])
        if (busy.delete(j)) group.add(j);
    }
    const w = right - left + 1,
      h = bottom - top + 1;
    if (w >= 6 && h >= 5 && w * h < 1500 && group.size > 0.6 * w * h) {
      // Snap inset boundaries to straight edges, allowing a small margin for manual correction.
      const boundary = (value: number, start: number, end: number, vertical: boolean) => {
        const target = value * cell;
        let best = target,
          score = 0;
        for (let k = Math.max(1, target - 12); k < Math.min(n, target + 13); k++) {
          let diff = 0;
          for (let m = start * cell; m < end * cell; m++) {
            const pos = (vertical ? m * n + k : k * n + m) * 4;
            for (let channel = 0; channel < 3; channel++)
              diff += Math.abs(pixels[pos + channel] - pixels[pos + channel - (vertical ? 4 : 4 * n)]);
          }
          diff /= 1 + 0.14 * Math.abs(k - target);
          if (diff > score) {
            best = k;
            score = diff;
          }
        }
        return target <= 5 ? 0 : target >= n - 5 ? 100 : (best * 100) / n;
      };
      const x = boundary(left, top, bottom, true),
        y = boundary(top, left, right, false);
      const width = boundary(right + 1, top, bottom, true) - x,
        height = boundary(bottom + 1, left, right, false) - y;
      if (width >= 12 && height >= 12) boxes.push({ x, y, width, height });
    }
  }
  return boxes.slice(0, 4);
}

function pixels(canvas: HTMLCanvasElement, r: Box) {
  const x = Math.floor((r.x * canvas.width) / 100),
    y = Math.floor((r.y * canvas.height) / 100);
  return {
    x,
    y,
    w: Math.ceil(((r.x + r.width) * canvas.width) / 100) - x,
    h: Math.ceil(((r.y + r.height) * canvas.height) / 100) - y,
  };
}

export function edge(canvas: HTMLCanvasElement, region: Box) {
  const { x, y, w, h } = pixels(canvas, region);
  const context = canvas.getContext("2d")!;
  const rgb: number[][] = [[], [], []];
  for (const [left, top, width, height] of [
    [x - 1, y, 1, h],
    [x + w, y, 1, h],
    [x, y - 1, w, 1],
    [x, y + h, w, 1],
  ]) {
    if (left < 0 || top < 0 || left >= canvas.width || top >= canvas.height) continue;
    const data = context.getImageData(left, top, width, height).data;
    for (let k = 0; k < data.length; k += 4) for (let j = 0; j < 3; j++) rgb[j].push(data[k + j]);
  }
  return rgb.map((values) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 255);
}
export function repair(ctx: CanvasRenderingContext2D, original: HTMLCanvasElement, regions: Region[]) {
  for (const region of regions) {
    const { x, y, w, h } = pixels(ctx.canvas, region);
    if (region.fill || region.kind !== "text" || y < 1 || y + h >= ctx.canvas.height || w * h > 1000000) {
      ctx.fillStyle = region.fill || "rgb(" + edge(original, region).join(",") + ")";
      ctx.fillRect(x, y, w, h);
      continue;
    }
    // Interpolate from the two outer edges. Never blend the removed pixels back in.
    const top = ctx.getImageData(x, y - 1, w, 1).data,
      bottom = ctx.getImageData(x, y + h, w, 1).data;
    const patch = ctx.createImageData(w, h);
    // Sample a small neighborhood on grainy paper so individual edge pixels
    // do not turn into long streaks. The same offsets apply on every frame.
    for (let i = 0; i < w; i++) {
      const center = i * 4;
      for (let j = 0; j < h; j++) {
        const offset = clamp(i + (((i + 17) * (j + 23) * 31 + j * j * 3) % 13) - 6, 0, w - 1) * 4;
        const target = (j * w + i) * 4;
        const weight = (j + 1) / (h + 1);
        for (let c = 0; c < 4; c++) {
          const a = top[center + c],
            b = bottom[center + c];
          // Preserve sharp edges (e.g. a fold through both sides of the box).
          const low = Math.abs(a - top[offset + c]) < 18 ? top[offset + c] : a;
          const high = Math.abs(b - bottom[offset + c]) < 18 ? bottom[offset + c] : b;
          patch.data[target + c] = low + (high - low) * weight;
        }
      }
    }
    ctx.putImageData(patch, x, y);
  }
}

function textLayers(draft: Blueprint, regions: Region[], styles: Partial<DesignBlock>[]) {
  const card = draft.kind === "card";
  const defaults = draft.design.blocks;
  const roles = regions.map((r) => r.role).filter(Boolean);
  if (new Set(roles).size !== roles.length) throw new Error("Choose each event field only once.");
  const required = card ? [] : ["title", "details", "message"].filter((id) => !roles.includes(id));
  // Preserve event bindings even when a large decorative heading precedes the names.
  const automatic = regions.filter((r) => !r.role);
  const assign = (id: string, r?: Region) => {
    if (!r || roles.includes(id)) return;
    r.role = id;
    roles.push(id);
    automatic.splice(automatic.indexOf(r), 1);
  };
  if (!card) {
    assign(
      "details",
      automatic.find((r) => /\d{2}|saturday|sunday|monday|friday/i.test(r.text)),
    );
    assign(
      "title",
      automatic.find((r) => / & | and /i.test(r.text)) ??
        automatic
          .filter((r) => !/save|date|invite|wedding of|join us/i.test(r.text))
          .sort((a, b) => b.height - a.height)[0],
    );
    assign(
      "message",
      automatic.find((r) => /to follow|honou?r|celebrate|rsvp|join us/i.test(r.text)) ?? automatic.at(-1),
    );
    assign("heading", automatic[0]);
    for (const role of roles) if (role && required.includes(role)) required.splice(required.indexOf(role), 1);
  }
  const blocks = regions.map((region, i) => {
    const { x, y, width, height, color, text } = region;
    const id = card
      ? i === 0
        ? "cover-greeting"
        : "cover-" + i
      : region.role || required.shift() || "line-" + i;
    if (!text.trim() || text.length > (card ? cardBlockLimit(id, true) : 200))
      throw new Error(
        "Check the text length in area " +
          (i + 1) +
          ". Shorten long lines or split them into separate boxes.",
      );
    const label = defaults.find((b) => b.id === id)?.label ?? "Text " + (i + 1);
    return constrain({
      id,
      label,
      text,
      color,
      align: region.align ?? "center",
      ...(region.font ? { font: region.font } : {}),
      order: 50 + i,
      ...(card ? { panel: "front" as const } : {}),
      x: x + (width - Math.max(30, width)) / 2,
      y: y + (height - Math.max(8, height)) / 2,
      width,
      height,
      size: clamp(Math.round((height * 4.5) / text.split("\n").length), 12, 40),
      ...styles[i],
    }, true) as DesignBlock;
  });
  if (blocks.length + required.length > 16 && !card)
    throw new Error("Assign the event title, date and message to existing text areas.");
  const rest = defaults.filter((b) => (card ? b.id !== "cover-greeting" : required.includes(b.id)));
  // Retain event binding slots without adding fictional text on top of the imported design.
  draft.design.blocks = [...blocks, ...rest.map((b) => ({ ...b, text: "" }))];
}

export function frameRegions(plan: ImportPlan, frame: number) {
  if (frame < 0 || (plan.media.duration * frame) / plan.media.frames.length >= plan.reveal)
    return plan.regions;
  return plan.regions.flatMap((r) =>
    r.kind === "text" && r.cover ? [{ ...r, ...r.cover, fill: undefined }] : [],
  );
}

type Upload = (image: string) => Promise<string>;
async function sequence(plan: ImportPlan, upload: Upload, progress: (s: string) => void): Promise<Sequence> {
  const { frames, duration, motion } = plan.media;
  if (!motion) throw new Error("Choose an animation to save motion.");
  const { width, height, grid } = motion;
  const { columns, rows, size } = sheetLayout(grid);
  const count = Math.ceil(frames.length / size);
  // Share the original ten-file byte budget across the denser timeline.
  let remaining = 10 * maxStudioImageBytes;
  const sheet = surface(width * columns, height * rows);
  const frame = surface(width, height);
  const sheets: string[] = [];
  for (let i = 0; i < frames.length; i++) {
    const bitmap = await createImageBitmap(frames[i]);
    frame.clearRect(0, 0, width, height);
    frame.drawImage(bitmap, 0, 0);
    bitmap.close();
    repair(frame, frame.canvas, frameRegions(plan, i));
    sheet.drawImage(
      frame.canvas,
      (i % columns) * width,
      Math.floor((i % size) / columns) * height,
    );
    if ((i + 1) % size === 0 || i === frames.length - 1) {
      progress("Saving animation " + (sheets.length + 1) + " of " + count + "…");
      const encoded = await encodeCanvas(sheet, true, Math.floor(remaining / (count - sheets.length)));
      remaining -= Math.floor(encoded.replace(/=+$/, "").length * 3 / 4);
      sheets.push(await upload(encoded));
      sheet.clearRect(0, 0, sheet.canvas.width, sheet.canvas.height);
    }
  }
  return { ...(grid ? {grid} : {}), sheets, duration, frames: frames.length, reveal: plan.reveal, ...(plan.envelopeReveal && plan.kind === "card" ? {envelopeReveal:true} : {}) };
}

export function canPreservePrint(plan: ImportPlan) {
  return plan.fixed && !plan.clean && plan.regions.length > 0 &&
    plan.regions.every(r => r.kind !== "erase");
}

// Only include the intact print after explicit review. Never retain a source
// that was erased, given a replacement background or made entirely removable.
export async function preservePrint(
  draft: Blueprint,
  plan: ImportPlan,
  upload: Upload,
  progress: (s: string) => void,
) {
  if (!plan.preservePrint || !canPreservePrint(plan) || draft.importDigest !== plan.digest)
    throw new Error("Review the full original before keeping the printed appearance.");
  const layer = draft.layers[0];
  const texts = draft.design.blocks.filter(b => b.text && (b.panel ?? "front") === "front");
  const photos = draft.layers.filter(l => l.customerPhoto);
  let t = 0, p = 0;
  const areas = plan.regions.map(({ kind, x, y, width, height }) => {
    const field = kind === "text" ? texts[t++] : photos[p++];
    if (!field) throw new Error("Check the marked areas against the editable fields.");
    return { id: field.id, x, y, width, height };
  });
  if (t !== texts.length || p !== photos.length || !layer.locked || !layer.asset ||
      (layer.sequence?.duration ?? 0) !== plan.media.duration)
    throw new Error("The artwork does not match these editable fields.");
  progress("Saving original print…");
  const poster = await upload(await encodeCanvas(plan.media.poster.getContext("2d")!, true));
  const source = layer.sequence ? await sequence({ ...plan, regions: [] }, upload, progress) : undefined;
  layer.originalPrint = { poster, areas, frames: source?.frames ?? 0, sheets: source?.sheets ?? [] };
}

export async function buildImport(plan: ImportPlan, upload: Upload, progress: (s: string) => void) {
  const { media, regions, kind, clean, fixed } = plan;
  const draft = starter(kind);
  draft.name = plan.name;
  draft.source = plan.filename;
  draft.importDigest = plan.digest;
  // Match the 5:7 Studio sheet without stretching portrait movies or cropping the sides.
  const ratio = ((media.poster.width / media.poster.height) * 7) / 5;
  const width = Math.min(100, ratio * 100),
    height = Math.min(100, 100 / ratio);
  const bounds = { x: (100 - width) / 2, y: (100 - height) / 2, width, height };
  function place(region: Region) {
    const x = bounds.x + (region.x * width) / 100,
      y = bounds.y + (region.y * height) / 100;
    return {
      ...region,
      x,
      y,
      width: Math.min(100 - x, (region.width * width) / 100),
      height: Math.min(100 - y, (region.height * height) / 100),
    };
  }
  const sourceTexts = regions.filter((r) => r.kind === "text");
  const texts = sourceTexts.map(place);
  const photos = regions.filter((r) => r.kind === "photo");
  if (texts.length > (kind === "card" ? 18 : 16))
    throw new Error("Combine text areas or remove extra boxes before importing.");
  if (texts.length) progress("Matching lettering…");
  const fonts = texts.length ? await loadTypefaces() : [];
  const styles = sourceTexts.map(r => fitLettering(media.poster, r, bounds, r.text, fonts,
    r.text.split("\n").map(() => ({font:r.font})), r.manualInk ? r.color : undefined, r.align));
  textLayers(draft, texts, styles);
  const labels = texts.flatMap((r, i) => {
    if (!r.cover || !plan.reveal) return [];
    const { x, y, width, height, color } = place({ ...r, ...r.cover });
    return [{ x, y, width, height, color, block: draft.design.blocks[i].id }];
  });
  if (!fixed && media.duration) throw new Error("Animated backgrounds must stay fixed.");
  if (photos.length + Number(!fixed) > 4) throw new Error("Choose up to four editable pictures.");
  if (
    photos.map(place).some((p) => p.width < 10 || p.height < 10) ||
    (!fixed && Math.min(width, height) < 10)
  )
    throw new Error("Each editable photo must be at least 10% wide and tall.");
  validateBlueprint(draft);
  const { poster } = media;
  const background = surface(poster.width, poster.height);
  background.drawImage(clean ?? poster, 0, 0, poster.width, poster.height);
  if (!clean) repair(background, poster, regions);
  progress("Saving background…");
  draft.layers.push({
    ...art("image", "front", "#ffffff"),
    label: "Background",
    ...bounds,
    order: 0,
    fit: "contain",
    locked: fixed,
    customerPhoto: !fixed,
    asset: await upload(await encodeCanvas(background, true)),
    ...(media.duration
      ? { sequence: { ...(await sequence(plan, upload, progress)), ...(labels.length ? { labels } : {}) } }
      : {}),
  });
  for (const [index, region] of photos.entries()) {
    progress("Saving photo " + (index + 1) + "…");
    const { x, y, w, h } = pixels(poster, region);
    const placed = place(region);
    const crop = surface(w, h);
    crop.drawImage(poster, x, y, w, h, 0, 0, w, h);
    draft.layers.push({
      ...art("image", "front", "#ffffff"),
      label: "Photo " + (index + 1),
      x: placed.x,
      y: placed.y,
      width: placed.width,
      height: placed.height,
      order: index + 1,
      customerPhoto: true,
      asset: await upload(await encodeCanvas(crop, true)),
    });
  }
  if (plan.preservePrint) await preservePrint(draft, plan, upload, progress);
  return validateBlueprint(draft);
}
