import encode from "@jsquash/webp/encode.js";

export type PhotoWebpRequest = { pixels: ImageData; qualities: number[]; maxBytes: number };
export type PhotoWebpResult = { image: ArrayBuffer | null; error?: never } | { error: true };

self.addEventListener("message", async ({ data }: MessageEvent<PhotoWebpRequest>) => {
  try {
    for (const quality of data.qualities) {
      const image = await encode(data.pixels, { quality, lossless: quality === 100 ? 1 : 0 });
      if (image.byteLength <= data.maxBytes) {
        self.postMessage({ image } satisfies PhotoWebpResult, { transfer: [image] });
        return;
      }
    }
    self.postMessage({ image: null } satisfies PhotoWebpResult);
  } catch {
    self.postMessage({ error: true } satisfies PhotoWebpResult);
  }
});
