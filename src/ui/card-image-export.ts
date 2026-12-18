import { zip } from "fflate";

function dataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("An artwork file could not be read."));
    reader.readAsDataURL(blob);
  });
}

export async function saveCardImages(faces: Array<{ canvas: HTMLElement; filename: string }>) {
  const assets = new Map<string, Promise<string>>();
  let assetBytes = 0;
  const embed = (reference: string) => {
    if (reference.startsWith("data:")) return Promise.resolve(reference);
    const url = new URL(reference, location.href);
    if (url.origin !== location.origin) throw new Error("This card uses an artwork source that cannot be downloaded.");
    let pending = assets.get(url.href);
    if (!pending) {
      pending = (async () => {
        const response = await fetch(url, { credentials: "same-origin", signal: AbortSignal.timeout(15000) });
        const file = await response.blob();
        assetBytes += file.size;
        if (!response.ok || !/^(image\/|font\/)/.test(file.type) || assetBytes > 40000000)
          throw new Error("This card archive exceeds the artwork budget or an image is unavailable.");
        return dataUrl(file);
      })();
      assets.set(url.href, pending);
    }
    return pending;
  };
  const fonts = new Map<string, string>();
  for (const sheet of document.styleSheets) {
    let rules;
    try { rules = sheet.cssRules; } catch { continue; }
    for (const rule of rules) {
      if (!(rule instanceof CSSFontFaceRule)) continue;
      const source = rule.style.getPropertyValue("src").match(/url\(["']?([^"')]+)["']?\)/);
      if (!source || fonts.has(rule.cssText)) continue;
      fonts.set(rule.cssText, rule.cssText.replace(source[0], `url("${await embed(new URL(source[1], sheet.href ?? location.href).href)}")`));
    }
  }
  const files: Record<string, Uint8Array> = {};
  let archiveBytes = 0;
  for (const { canvas, filename } of faces) {
    const width = Math.round(canvas.getBoundingClientRect().width);
    const height = Math.round(canvas.getBoundingClientRect().height);
    if (!width || !height) throw new Error("A card face could not be rendered.");
    const clone = canvas.cloneNode(true) as HTMLElement;
    const originals = [canvas, ...canvas.querySelectorAll<HTMLElement | SVGElement>("*")];
    const copies = [clone, ...clone.querySelectorAll<HTMLElement | SVGElement>("*")];
    for (const [index, original] of originals.entries()) {
      const copy = copies[index];
      const style = getComputedStyle(original);
      for (const property of style) {
        const value = style.getPropertyValue(property);
        const urls = [...value.matchAll(/url\(["']?([^"'\)]+)["']?\)/g)];
        let embedded = value;
        for (const match of urls) {
          if (!match[1].startsWith("#")) embedded = embedded.replace(match[0], `url("${await embed(match[1])}")`);
        }
        copy.style.setProperty(property, embedded);
      }
      if (original instanceof HTMLImageElement && copy instanceof HTMLImageElement) {
        copy.removeAttribute("srcset");
        copy.src = await embed(original.currentSrc || original.src);
      }
    }
    clone.style.margin = "0";
    clone.style.boxShadow = "none";
    const body = document.createElement("div");
    body.setAttribute("xmlns", "http://www.w3.org/1999/xhtml");
    const style = document.createElement("style");
    style.textContent = [...fonts.values()].join("\n");
    body.append(style, clone);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width * 2}" height="${height * 2}" viewBox="0 0 ${width} ${height}"><foreignObject width="${width}" height="${height}">${new XMLSerializer().serializeToString(body)}</foreignObject></svg>`;
    const image = new Image();
    image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    await image.decode();
    const output = document.createElement("canvas");
    output.width = width * 2;
    output.height = height * 2;
    const context = output.getContext("2d");
    if (!context) throw new Error("The browser could not create a card image.");
    context.drawImage(image, 0, 0);
    const png = await new Promise<Blob | null>(resolve => output.toBlob(resolve, "image/png"));
    if (!png) throw new Error("The browser could not save a card image.");
    archiveBytes += png.size;
    if (archiveBytes > 80000000) throw new Error("This image archive is too large to download.");
    files[filename] = new Uint8Array(await png.arrayBuffer());
  }
  const archive = await new Promise<Uint8Array>((resolve, reject) => {
    zip(files, { level: 0 }, (error, result) => error ? reject(error) : resolve(result));
  });
  const href = URL.createObjectURL(new Blob([new Uint8Array(archive)], { type: "application/zip" }));
  const link = document.createElement("a");
  link.href = href;
  link.download = "TheDigitalCardBox-card-images.zip";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(href), 1000);
}
