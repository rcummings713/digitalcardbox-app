import { signQr } from "./sign-qr";

export type SignArtwork = {
  url: string;
  width: number;
  height: number;
  theme: string;
  heading: string;
  title: string;
  details: string;
  message: string;
  methods: string;
  footer: string;
};

const headingFont = '"Fraunces Display", Georgia, serif';
const bodyFont = '"Plus Jakarta Sans", Arial, sans-serif';

// Measure complete words first and only break inside a word if it cannot fit.
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number) {
  const lines: string[] = [];
  let line = "";
  for (const word of text.trim().split(/\s+/)) {
    const next = line ? line + " " + word : word;
    if (ctx.measureText(next).width <= width) {
      line = next;
      continue;
    }
    if (line) lines.push(line);
    line = "";
    for (const character of word) {
      if (ctx.measureText(line + character).width > width) {
        lines.push(line);
        line = "";
      }
      line += character;
    }
  }
  if (line) lines.push(line);
  return lines;
}

// Draw once at print resolution. Both previews, the PNG and the print sheet
// use these pixels, independent of responsive CSS or printer backgrounds.
export async function signArtwork(sign: SignArtwork) {
  const plain = sign.width === sign.height;
  const qr = await signQr(sign.url, plain);
  if (plain) return qr;

  await Promise.allSettled([
    document.fonts.load("700 24px " + headingFont),
    document.fonts.load("400 14px " + bodyFont),
    document.fonts.load("700 14px " + bodyFont),
  ]);
  const canvas = document.createElement("canvas");
  canvas.width = sign.width * 300;
  canvas.height = sign.height * 300;
  const ctx = canvas.getContext("2d")!;
  const width = 384;
  const height = width * sign.height / sign.width;
  const center = width / 2;
  const scale = canvas.width / width;
  ctx.scale(scale, scale);
  ctx.fillStyle = sign.theme;
  ctx.fillRect(0, 0, width, height);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const ink = "#1c1917", muted = "#57534e";

  function layout(size: number) {
    function block(text: string, px: number, color: string, bold = false, family = bodyFont) {
      const font = (bold ? "700 " : "400 ") + px * size + "px " + family;
      ctx.font = font;
      const lines = wrap(ctx, text, width - 56);
      const step = px * size * 1.32;
      return { font, color, lines, step, height: lines.length * step };
    }
    const badge = block(sign.heading, 13, "#c82848", true);
    const title = block(sign.title, 25, ink, true, headingFont);
    const details = block(sign.details, 14, muted);
    const message = block(sign.message, 15, ink);
    const methods = block(sign.methods, 13, ink, true);
    const footer = block(sign.footer, 13, muted);
    const textHeight = badge.height + title.height + details.height + message.height + methods.height + footer.height;
    const gap = 16 * size;
    const fixed = textHeight + 6 * gap;
    const side = Math.min(212, height - fixed - 40);
    return { badge, title, details, message, methods, footer, gap, side, total: fixed + side };
  }

  // Reserve space for the code even when every field is at its limit.
  let size = 1;
  let rows = layout(size);
  while (rows.side < 176 && size > 0.5) rows = layout(size -= 0.04);
  const { badge, title, details, message, methods, footer, gap, side, total } = rows;
  let y = (height - total) / 2;
  function draw(block: typeof title) {
    ctx.fillStyle = block.color;
    ctx.font = block.font;
    for (const line of block.lines) {
      ctx.fillText(line, center, y + block.step / 2);
      y += block.step;
    }
  }
  ctx.font = badge.font;
  const badgeWidth = Math.max(...badge.lines.map(line => ctx.measureText(line).width)) + 24;
  ctx.fillStyle = "white";
  ctx.beginPath();
  ctx.roundRect(center - badgeWidth / 2, y - 5, badgeWidth, badge.height + 10, 16);
  ctx.fill();
  draw(badge);
  y += gap;
  draw(title);
  y += gap / 4;
  draw(details);
  y += gap;
  ctx.fillStyle = "white";
  ctx.beginPath();
  ctx.roundRect(center - side / 2, y, side, side, 16);
  ctx.fill();
  ctx.drawImage(qr, center - side / 2 + 5, y + 5, side - 10, side - 10);
  y += side + gap;
  draw(message);
  y += gap;
  ctx.fillStyle = "#1c191726";
  ctx.fillRect(28, y, width - 56, 1);
  y += gap;
  draw(methods);
  y += gap * 0.75;
  draw(footer);
  return canvas;
}
