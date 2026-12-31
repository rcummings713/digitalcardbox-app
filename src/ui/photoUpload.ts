import { maxStudioImageBytes, maxStudioImageSide } from "../modules/design/contracts";
import { request } from "./api";
import type { PhotoWebpRequest, PhotoWebpResult } from "./photo-webp.worker";

const photoQualities = [85, 68, 50, 34];
const conversionError = "The image couldn’t be prepared for upload. Try again or select another image.";

function drawPhoto(image: CanvasImageSource, width: number, height: number, maxSide: number) {
  if (width > 8_000 || height > 8_000)
    throw new Error("Choose an image no larger than 8,000 pixels on either side.");
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, maxSide / Math.max(width, height));
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Image conversion is unavailable in this browser.");
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return { context, width, height, lowResolution: Math.min(width, height) < 1500 };
}

export async function photoCanvas(file: File, maxSide: number) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 15 * 1024 * 1024)
    throw new Error("Choose a JPG, PNG or WebP image up to 15 MB.");
  const bitmap = await globalThis.createImageBitmap?.(file).catch(() => null);
  if (bitmap) {
    try {
      return drawPhoto(bitmap, bitmap.width, bitmap.height, maxSide);
    } finally {
      bitmap.close();
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("This image could not be opened."));
      image.src = url;
    });
    return drawPhoto(image, image.naturalWidth, image.naturalHeight, maxSide);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function previewStudioPhoto(file: File) {
  const { context } = await photoCanvas(file, 480);
  return context.canvas.toDataURL();
}

async function encodePhotoInWorker(context: CanvasRenderingContext2D, qualities: number[], maxBytes: number) {
  const { width, height } = context.canvas;
  const pixels = context.getImageData(0, 0, width, height);
  const worker = new Worker(new URL("./photo-webp.worker.ts", import.meta.url), { type: "module" });
  try {
    return await new Promise<ArrayBuffer | null>((resolve, reject) => {
      const failed = () => reject(new Error(conversionError));
      worker.onerror = failed;
      worker.onmessageerror = failed;
      worker.onmessage = ({ data }: MessageEvent<PhotoWebpResult>) => {
        if (data.error) failed();
        else resolve(data.image);
      };
      worker.postMessage({ pixels, qualities, maxBytes } satisfies PhotoWebpRequest, [pixels.data.buffer]);
    });
  } finally {
    worker.terminate();
  }
}

async function encodePhoto(context: CanvasRenderingContext2D, detailed: boolean, maxBytes: number) {
  // Give flat color and fine lettering a lossless pass before lossy compression.
  const qualities = detailed ? [100, 99, 96, 91, 85, 78, 68, 59, 50, 42, 34] : photoQualities;
  if (typeof context.canvas.toBlob !== "function") return encodePhotoInWorker(context, qualities, maxBytes);
  for (const quality of qualities) {
    const blob = await new Promise<Blob | null>(resolve => context.canvas.toBlob(resolve, "image/webp", quality / 100));
    if (blob?.type !== "image/webp") return encodePhotoInWorker(context, qualities, maxBytes);
    if (blob.size <= maxBytes) return blob.arrayBuffer();
  }
  return null;
}

export async function normalizePhoto(file: File, detailed = false) {
  const { context, lowResolution } = await photoCanvas(file, maxStudioImageSide);
  return { image: await encodeCanvas(context, detailed), lowResolution };
}

export async function encodeCanvas(context: CanvasRenderingContext2D, detailed = false, maxBytes = maxStudioImageBytes) {
  const encoded = await encodePhoto(context, detailed, Math.min(maxBytes, maxStudioImageBytes));
  if (!encoded) throw new Error("This image is too detailed for the preview. Try a smaller image.");
  const bytes = new Uint8Array(encoded);
  let binary = "";
  for (let index = 0; index < bytes.length; index += 8192)
    binary += String.fromCharCode(...bytes.subarray(index, index + 8192));
  return btoa(binary);
}

export async function uploadPhoto(
  kind: "card" | "invitation" | "cover",
  image: string,
  requestKey: string = crypto.randomUUID(),
  active: () => boolean = () => true,
) {
  const session = await request<{ csrfToken: string }>("/api/studio/session");
  if (!active()) return;
  const { artId } = await request<{ artId: string }>("/api/studio/photos", {
    method: "POST",
    body: JSON.stringify({ kind, image, requestKey }),
  }, session.csrfToken);
  return artId;
}
