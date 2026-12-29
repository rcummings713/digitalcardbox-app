import { maxStudioImageBytes, maxStudioImageSide } from "../modules/design/contracts";
import { request } from "./api";

async function photoCanvas(file: File, maxSide: number) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 15 * 1024 * 1024)
    throw new Error("Choose a JPG, PNG or WebP image up to 15 MB.");
  const image = await createImageBitmap(file).catch(() => {
    throw new Error("This image could not be opened.");
  });
  try {
    if (image.width > 8_000 || image.height > 8_000)
      throw new Error("Choose an image no larger than 8,000 pixels on either side.");
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image conversion is unavailable in this browser.");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return { canvas, lowResolution: Math.min(image.width, image.height) < 1500 };
  } finally {
    image.close();
  }
}

// A local thumbnail doesn't need the WebP encoder required for an upload.
export async function previewStudioPhoto(file: File) {
  const { canvas } = await photoCanvas(file, 480);
  return canvas.toDataURL();
}

export async function normalizePhoto(file: File) {
  const { canvas, lowResolution } = await photoCanvas(file, maxStudioImageSide);
  for (const quality of [0.85, 0.68, 0.5, 0.34]) {
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/webp", quality));
    if (blob?.type !== "image/webp") throw new Error("This browser cannot prepare an image for upload.");
    if (blob.size <= maxStudioImageBytes) {
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let binary = "";
      for (let index = 0; index < bytes.length; index += 8192)
        binary += String.fromCharCode(...bytes.subarray(index, index + 8192));
      return { image: btoa(binary), lowResolution };
    }
  }
  throw new Error("This image is too detailed for the preview. Try a smaller image.");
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
