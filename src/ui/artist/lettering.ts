import { importedType, type DesignBlock, type LineStyle } from "../../modules/design/contracts";
import { fontChoices, type StudioFont } from "../../modules/design/fonts";
import { clamp, round } from "./layers";
import { surface } from "./importMedia";
import type { Box } from "./importLayers";

type Sample = { x: number; y: number; w: number; h: number; color: string; mask: Uint8Array };
export type Lettering = Omit<Sample, "mask"> & { rows: Sample[] };
type Choice = Pick<LineStyle, "font" | "bold" | "italic" | "uppercase">;
const hex = (rgb: number[]) => "#" + rgb.map((v) => v.toString(16).padStart(2, "0")).join("");

// Find the paper tone, then measure the cores of the strokes. Using every
// non-paper pixel would mix JPEG noise and antialiased edges into the ink.
export function samplePrint(canvas: HTMLCanvasElement, box: Box, lines = 1): Lettering | undefined {
  const x = Math.floor((box.x * canvas.width) / 100),
    y = Math.floor((box.y * canvas.height) / 100);
  const w = Math.min(canvas.width - x, Math.ceil((box.width * canvas.width) / 100));
  const h = Math.min(canvas.height - y, Math.ceil((box.height * canvas.height) / 100));
  if (w < 3 || h < 3 || x < 0 || y < 0) return;
  const data = canvas.getContext("2d")!.getImageData(x, y, w, h).data;
  const bins = new Uint32Array(4096);
  let mode = 0;
  const bucket = (i: number) => (data[i] >> 4) * 256 + (data[i + 1] >> 4) * 16 + (data[i + 2] >> 4);
  for (let i = 0; i < data.length; i += 4) {
    const key = bucket(i);
    if (++bins[key] > bins[mode]) mode = key;
  }
  const bg = [0, 0, 0];
  for (let i = 0; i < data.length; i += 4)
    if (bucket(i) === mode) for (let c = 0; c < 3; c++) bg[c] += data[i + c];
  for (let c = 0; c < 3; c++) bg[c] /= bins[mode];
  const contrast = new Uint8Array(w * h),
    counts = new Uint32Array(256);
  for (let i = 0; i < contrast.length; i++) {
    const k = i * 4;
    contrast[i] = Math.max(
      Math.abs(data[k] - bg[0]),
      Math.abs(data[k + 1] - bg[1]),
      Math.abs(data[k + 2] - bg[2]),
    );
    counts[contrast[i]]++;
  }
  function peak(hist: Uint32Array, count: number) {
    for (let v = 255; v > 0; v--) if ((count -= hist[v]) <= 0) return v;
    return 0;
  }
  const strongest = peak(counts, w * h * 0.012);
  if (strongest < 24) return;
  const density = new Uint32Array(h);
  for (let i = 0; i < contrast.length; i++) if (contrast[i] > strongest * 0.38) density[Math.floor(i / w)]++;
  // Split at the widest gaps, ignoring isolated flecks along the edges.
  const gaps: { start: number; end: number }[] = [];
  let first = -1,
    last = -1;
  const minRow = Math.max(1, w * 0.007);
  for (let r = 0; r < h; r++) {
    if (density[r] < minRow) continue;
    if (first === -1) first = r;
    if (last >= 0 && r > last + 1) gaps.push({ start: last + 1, end: r });
    last = r;
  }
  if (last - first < 2) return;
  const cuts = gaps
    .filter((g) => g.start - first >= 2 && last - g.end >= 1)
    .sort((a, b) => b.end - b.start - (a.end - a.start))
    .slice(0, Math.min(lines, 8) - 1)
    .map((g) => Math.floor((g.start + g.end) / 2))
    .sort((a, b) => a - b);
  const rows: Sample[] = [];
  let from = first;
  for (const end of [...cuts, last + 1]) {
    const values = new Uint32Array(256);
    for (let i = from * w; i < end * w; i++) values[contrast[i]]++;
    const core = peak(values, (end - from) * w * 0.012);
    if (core < 18) return;
    const rgb = [0, 0, 0];
    let left = w,
      right = -1,
      top = end,
      bottom = -1,
      n = 0;
    for (let i = from * w; i < end * w; i++) {
      if (contrast[i] < core * 0.44) continue;
      const r = Math.floor(i / w);
      if (density[r] < minRow) continue;
      left = Math.min(left, i % w);
      right = Math.max(right, i % w);
      top = Math.min(top, r);
      bottom = Math.max(bottom, r);
      if (contrast[i] >= core * 0.985) {
        for (let c = 0; c < 3; c++) rgb[c] += data[i * 4 + c];
        n++;
      }
    }
    if (n < 3 || bottom - top < 1 || right - left < 2) return;
    const width = right - left + 1,
      height = bottom - top + 1;
    const mask = new Uint8Array(width * height);
    for (let i = 0; i < mask.length; i++)
      mask[i] = Math.min(255, (255 * contrast[(top + Math.floor(i / width)) * w + left + (i % width)]) / core);
    rows.push({
      x: x + left,
      y: y + top,
      w: width,
      h: height,
      color: hex(rgb.map((v) => Math.round(v / n))),
      mask,
    });
    from = end;
  }
  const start = Math.min(...rows.map((r) => r.x)),
    top = rows[0],
    bottom = rows.at(-1)!;
  return {
    x: start,
    y: top.y,
    w: Math.max(...rows.map((r) => r.x + r.w)) - start,
    h: bottom.y + bottom.h - top.y,
    color: top.color,
    rows,
  };
}

// Compare the distribution of ink in normalized glyph cells. This works with
// differently sized raster originals without sending artwork to a font service.
function profile(width: number, height: number, at: (i: number) => number) {
  const out = new Float32Array(64 * 8);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      out[Math.floor((y * 8) / height) * 64 + Math.floor((x * 64) / width)] += at(y * width + x);
  return out.map((v) => (v * 512) / (width * height * 255));
}

const families = (Object.keys(fontChoices) as StudioFont[]).filter(
  (k) => !["sans", "serif", "script"].includes(k),
);
function css(font: StudioFont, bold: boolean, italic: boolean) {
  return (italic ? "italic " : "") + (bold ? "700 " : "") + '48px "' + fontChoices[font] + '"';
}
export async function loadTypefaces() {
  const loaded = await Promise.all(
    families.map(async (font) => {
      try {
        const normal = await document.fonts.load(css(font, false, false));
        await document.fonts.load(css(font, true, false));
        return normal.length ? font : undefined;
      } catch {
        return undefined;
      }
    }),
  );
  return loaded.filter((font): font is StudioFont => !!font);
}

function match(row: Sample, words: string, available: StudioFont[], choice: Choice) {
  const ctx = surface(1024, 96);
  const target = profile(row.w, row.h, (i) => row.mask[i]);
  let best = Infinity,
    found;
  const italic = !!choice.italic;
  const uppercase = choice.uppercase ?? (/[A-ZÀ-Þ]/.test(words) && words.toUpperCase() === words);
  const text = uppercase ? words.toUpperCase() : words;
  for (const font of choice.font ? [choice.font] : available) {
    for (const bold of choice.bold === undefined ? [false, true] : [choice.bold]) {
      ctx.font = css(font, bold, italic);
      const m = ctx.measureText(text);
      const width = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
      const height = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
      if (!width || !height) continue;
      const gaps = Math.max(1, Array.from(text).length - 1);
      const spacing = ((height * row.w) / row.h - width) / gaps / 48;
      const tracking = clamp(spacing, -0.055, 0.6);
      const size = (row.w * 48) / (width + tracking * 48 * gaps);
      const w = Math.min(1024, Math.ceil(width + tracking * 48 * gaps)),
        h = Math.min(96, Math.ceil(height));
      if (w <= 0) continue;
      ctx.clearRect(0, 0, 1024, 96);
      ctx.save();
      ctx.scale(w / (width + tracking * 48 * gaps), 1);
      ctx.letterSpacing = tracking * 48 + "px";
      ctx.fillText(text, m.actualBoundingBoxLeft, m.actualBoundingBoxAscent);
      ctx.restore();
      const ink = ctx.getImageData(0, 0, w, h).data;
      const candidate = profile(w, h, (i) => ink[i * 4 + 3]);
      let error = 0;
      for (let i = 0; i < target.length; i++) error += (target[i] - candidate[i]) ** 2;
      const score = error / target.length + Math.abs(spacing - tracking) * 0.18 + Math.abs(tracking) * 0.024;
      if (score >= best) continue;
      best = score;
      const baseline = (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2;
      found = {
        font,
        bold,
        italic,
        uppercase,
        size,
        tracking: Math.round(tracking * 1000) / 1000,
        offset: ((baseline - (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2) * size) / 48,
      };
    }
  }
  return found;
}

export function fitLettering(
  canvas: HTMLCanvasElement,
  box: Box,
  sheet: Box,
  text: string,
  available: StudioFont[],
  choices: Choice[] = [],
  ink?: string,
  align?: DesignBlock["align"],
): Partial<DesignBlock> {
  const words = text.split("\n").map((t) => t.trim());
  const lines = words.filter(Boolean);
  if (words.length > 8 || !lines.length || text.length > 200) return {};
  const print = samplePrint(canvas, box, lines.length);
  if (!print || print.rows.length !== lines.length) {
    // Overlapping script or decorations can join neighboring lines. In that
    // case measure each line separately, retaining the original field binding.
    if (lines.length < 2) return {};
    const height = box.height / words.length;
    const fits = words.map((word, i) =>
      word
        ? fitLettering(
            canvas,
            { ...box, y: box.y + i * height, height },
            sheet,
            word,
            available,
            [choices[i]],
            ink,
            align,
          )
        : {},
    );
    const base = fits.find((f) => f.font);
    if (!base?.size) return {};
    return {
      ...base,
      x: sheet.x + (box.x * sheet.width) / 100,
      y: sheet.y + (box.y * sheet.height) / 100,
      width: (box.width * sheet.width) / 100,
      height: (box.height * sheet.height) / 100,
      leading: round(clamp((height * sheet.height * 0.056) / base.size, 0.5, 3)),
    };
  }
  const fits = print.rows.map((row, i) => match(row, lines[i], available, choices[i] ?? {}));
  const first = fits[0];
  if (!first || fits.some((f) => !f)) return {};
  const unit = (4 * sheet.width) / canvas.width;
  const size = round(clamp(first.size * unit, importedType.min, importedType.max));
  const last = print.rows.at(-1)!;
  const rowStep =
    words.length < 2
      ? size * 1.2
      : ((last.y + last.h / 2 - print.y - print.rows[0].h / 2) * unit) / (words.length - 1);
  const leading = round(clamp(rowStep / size, 0.5, 3));
  const mid = sheet.x + ((print.x + print.w / 2) * unit) / 4;
  const width = clamp(Math.max((box.width * sheet.width) / 100, ((print.w * unit) / 4) * 1.09 + 1), 30, 94);
  const height = clamp((size * leading * words.length + 3) / 5.6, importedType.minHeight, 70);
  const y = sheet.y + ((print.y + print.rows[0].h / 2 - first.offset) * unit - (size * leading) / 2) / 5.6;
  const x =
    align === "left"
      ? sheet.x + (print.x * unit) / 4
      : align === "right"
        ? sheet.x + ((print.x + print.w) * unit) / 4 - width
        : mid - width / 2;
  let index = 0;
  const lineStyles: LineStyle[] = words.map((word) => {
    if (!word) return {};
    const i = index++,
      fit = fits[i]!,
      color = print.rows[i].color;
    const scale = round(clamp((fit.size * unit) / size, 0.25, 2));
    return {
      ...(!ink && color !== print.color ? { color } : {}),
      ...(fit.font !== first.font ? { font: fit.font } : {}),
      ...(fit.bold !== first.bold ? { bold: fit.bold } : {}),
      ...(fit.italic !== first.italic ? { italic: fit.italic } : {}),
      ...(fit.uppercase !== first.uppercase ? { uppercase: fit.uppercase } : {}),
      ...(fit.tracking !== first.tracking ? { tracking: fit.tracking } : {}),
      ...(scale !== 1 ? { scale } : {}),
    };
  });
  return {
    x,
    y,
    width,
    height: Math.max(height, Math.min(8, 97 - y)),
    align: align ?? "center",
    size,
    leading,
    font: first.font,
    bold: first.bold,
    italic: first.italic,
    uppercase: first.uppercase,
    tracking: first.tracking,
    color: ink ?? print.color,
    ...(words.length <= 8 && lineStyles.some((line) => Object.keys(line).length) ? { lineStyles } : {}),
  };
}
