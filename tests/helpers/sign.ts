import { expect, type Locator } from "@playwright/test";
import jsQR from "jsqr";

export async function decodeSign(image: Locator, expectedWidth: number, expectedHeight: number) {
  await expect(image).toBeVisible();
  const result = await image.evaluate(async element => {
    const img = element as HTMLImageElement;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = Math.round(canvas.width * img.naturalHeight / img.naturalWidth);
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const bytes = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    // Pass a single string across the browser boundary instead of millions of numbers.
    let raw = "";
    for (let i = 0; i < bytes.length; i += 16384)
      raw += String.fromCharCode(...bytes.subarray(i, i + 16384));
    return { pixels: btoa(raw), width: canvas.width, height: canvas.height,
      size: [img.naturalWidth, img.naturalHeight] };
  });
  expect(result.size).toEqual([expectedWidth, expectedHeight]);
  return jsQR(new Uint8ClampedArray(Buffer.from(result.pixels, "base64")), result.width, result.height)?.data;
}
