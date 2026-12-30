import QRCode from "qrcode";

/** Recolor the finder centers without changing their geometry or the quiet zone.
 * Leave the center clear of branding on larger codes with alignment patterns. */
export async function signQr(url: string, plain = false) {
  const options = {
    width: 1280, margin: 4, errorCorrectionLevel: "Q" as const,
    color: { dark: plain ? "#000000" : "#1c1917", light: "#ffffff" },
  };
  const canvas = await QRCode.toCanvas(url, options);
  if (plain) return canvas;
  const ctx = canvas.getContext("2d")!;
  const { modules, version } = QRCode.create(url, options);
  const unit = canvas.width / (modules.size + 2 * options.margin);
  ctx.scale(unit, unit);
  ctx.translate(options.margin, options.margin);
  ctx.fillStyle = "#c82848";
  ctx.fillRect(2, 2, 3, 3);
  ctx.fillRect(modules.size - 5, 2, 3, 3);
  ctx.fillRect(2, modules.size - 5, 3, 3);
  if (version < 7) {
    // Keep the envelope inside seven modules on the error-corrected sign.
    ctx.translate(modules.size / 2, modules.size / 2);
    ctx.fillStyle = "white";
    ctx.fillRect(-3.5, -3.5, 7, 7);
    ctx.beginPath();
    ctx.roundRect(-2.8, -2.8, 5.6, 5.6, 1.2);
    ctx.fillStyle = "#fce9ee";
    ctx.fill();
    ctx.lineWidth = 0.45;
    ctx.strokeStyle = ctx.fillStyle = "#c82848";
    ctx.stroke();
    ctx.fillRect(-1.75, -1.3, 3.5, 2.6);
    ctx.beginPath();
    ctx.moveTo(-1.7, -1.15);
    ctx.lineTo(0, 0.1);
    ctx.lineTo(1.7, -1.15);
    ctx.strokeStyle = "white";
    ctx.stroke();
  }
  return canvas;
}
