import { useEffect, useId, useRef, useState } from "react";
import { designPhotos, maxDesignImages, maxStudioImageBytes, maxStudioImageSide, photoFrames, photoLibrary } from "../modules/design/contracts";
import type { DesignDocument, DesignImage } from "../modules/design/contracts";
import type { PanelName } from "../modules/design/folded-card";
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
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return { context, lowResolution: Math.min(width, height) < 1500 };
}

async function photoCanvas(file: File, maxSide: number) {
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

async function encodePhotoInWorker(context: CanvasRenderingContext2D) {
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
      worker.postMessage({ pixels, qualities: photoQualities, maxBytes: maxStudioImageBytes } satisfies PhotoWebpRequest, [pixels.data.buffer]);
    });
  } finally {
    worker.terminate();
  }
}

async function encodePhoto(context: CanvasRenderingContext2D) {
  if (typeof context.canvas.toBlob !== "function") return encodePhotoInWorker(context);
  for (const quality of photoQualities) {
    const blob = await new Promise<Blob | null>(resolve => context.canvas.toBlob(resolve, "image/webp", quality / 100));
    if (blob?.type !== "image/webp") return encodePhotoInWorker(context);
    if (blob.size <= maxStudioImageBytes) return blob.arrayBuffer();
  }
  return null;
}

export async function normalizePhoto(file: File) {
  const { context, lowResolution } = await photoCanvas(file, maxStudioImageSide);
  const encoded = await encodePhoto(context);
  if (!encoded) throw new Error("This image is too detailed for the preview. Try a smaller image.");
  const bytes = new Uint8Array(encoded);
  let binary = "";
  for (let index = 0; index < bytes.length; index += 8192)
    binary += String.fromCharCode(...bytes.subarray(index, index + 8192));
  return { image: btoa(binary), lowResolution };
}

export async function uploadStudioPhoto(file: File, kind: DesignDocument["kind"], active: () => boolean) {
  const { image, lowResolution } = await normalizePhoto(file);
  if (!active()) return;
  const session = await request<{ csrfToken: string }>("/api/studio/session");
  if (!active()) return;
  const { artId } = await request<{ artId: string }>("/api/studio/photos", {
    method: "POST",
    body: JSON.stringify({ kind, image, requestKey: crypto.randomUUID() }),
  }, session.csrfToken);
  if (active()) return { artId, lowResolution };
}

export const createImageLayer = (source: DesignImage["source"], background = false): DesignImage => ({
  id: "image-" + crypto.randomUUID().slice(0, 12),
  source,
  alt: source === "upload" ? "" : designPhotos[source].label,
  x: background ? 0 : 20,
  y: background ? 0 : 12,
  width: background ? 100 : 60,
  height: background ? 100 : 40,
  fit: "cover",
});

export function LibraryPhoto({ photo }: { photo: (typeof photoLibrary)[keyof typeof photoLibrary] }) {
  return <img src={photo.url} alt="" loading="lazy"
    style={"focusY" in photo ? { objectPosition: `50% ${photo.focusY}%` } : undefined} />;
}

export function DesignImages({
  value, page, allowUpload, selectedId, onSelect, onChange,
}: {
  value: DesignDocument;
  page?: PanelName;
  allowUpload: boolean;
  selectedId: string;
  onSelect: (id: string) => void;
  onChange: (update: (current: DesignDocument) => DesignDocument) => void;
}) {
  const id = useId();
  const active = useRef(false);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);
  const images = (value.images || []).filter(image => !page || (image.panel ?? "front") === page);
  const selected = images.find(image => image.id === selectedId) || images[0];
  const hasUpload = (value.images || []).some(image => image.source === "upload");

  function changeImage(patch: Partial<DesignImage>) {
    if (!selected || selected.locked) return;
    onChange(current => ({
      ...current,
      images: current.images?.map(image => image.id === selected.id ? { ...image, ...patch } : image),
    }));
  }

  async function upload(file: File, asBackground: boolean) {
    setError("");
    setWarning("");
    setBusy(true);
    try {
      const result = await uploadStudioPhoto(file, value.kind, () => active.current);
      if (!result) return;
      const { artId, lowResolution } = result;
      const layer = { ...createImageLayer("upload", asBackground), ...(page ? { panel: page } : {}) };
      onChangeRef.current(current => {
        const other = (current.images || []).filter(image => image.source !== "upload");
        if (other.length >= maxDesignImages) return current;
        return { ...current, artId, images: asBackground ? [layer, ...other] : [...other, layer] };
      });
      onSelect(layer.id);
      if (asBackground && lowResolution) setWarning("This image may look soft in print. For a 5-inch-wide panel at 300 dpi, use an export at least 1,500 pixels wide.");
    } catch (err) {
      if (active.current) setError(err instanceof Error ? err.message : "The image couldn’t be added.");
    } finally {
      if (active.current) setBusy(false);
    }
  }

  function reorder(offset: number) {
    if (!selected || selected.locked) return;
    onChange(current => {
      const next = [...(current.images || [])];
      const index = next.findIndex(image => image.id === selected.id);
      const target = index + offset;
      if (index < 0 || target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target]!, next[index]!];
      return { ...current, images: next };
    });
  }

  return (
    <div className="studio-image-tools">
      {allowUpload ? (
        <fieldset disabled={busy}>
          <legend>Add an image</legend>
          <p>Your upload appears on {page ? "the selected panel" : "the design"}. Select the image to move or resize it. Each design holds one uploaded picture.</p>
          <div className="studio-upload-fields">
            <label htmlFor={id + "-photo"}>{hasUpload ? "Replace uploaded picture" : "Upload a picture"}</label>
            <input id={id + "-photo"} type="file" accept="image/jpeg,image/png,image/webp"
              disabled={!hasUpload && (value.images?.length || 0) >= maxDesignImages}
              onChange={e => {
                const file = e.currentTarget.files?.[0];
                e.currentTarget.value = "";
                if (file) void upload(file, false);
              }} />
            <details>
              <summary>Import a background image</summary>
              <a href="/templates/four-panel-design-kit.svg" download>Download the four-panel design guide</a>
              <p>Choose a PNG or JPG for the background, then add editable text and images over it.</p>
              <label htmlFor={id + "-background"}>Choose a background image</label>
              <input id={id + "-background"} type="file" accept="image/png,image/jpeg"
                disabled={!hasUpload && (value.images?.length || 0) >= maxDesignImages}
                onChange={e => {
                  const file = e.currentTarget.files?.[0];
                  e.currentTarget.value = "";
                  if (file) void upload(file, true);
                }} />
            </details>
          </div>
        </fieldset>
      ) : <p>Photo uploads are unavailable here.</p>}
      {busy && <p role="status">Preparing your image…</p>}
      {error && <p role="alert" className="field-error">{error}</p>}
      {warning && <p role="status">{warning}</p>}
      {selected && (
        <fieldset disabled={busy}>
          <legend>Image layout</legend>
          <label htmlFor={id + "-layer"}>Image layer</label>
          <select id={id + "-layer"} value={selected.id} onChange={e => onSelect(e.target.value)}>
            {images.map((image, index) => (
              <option value={image.id} key={image.id}>
                {index + 1}. {image.source === "upload" ? "Uploaded picture" : designPhotos[image.source].label}
              </option>
            ))}
          </select>
          <div className="editor-field-row">
            <label>Image width
              <input type="range" min="10" max="100" value={selected.width}
                onChange={e => {
                  const width = Number(e.target.value);
                  changeImage({ width, x: Math.min(selected.x, 100 - width) });
                }} />
            </label>
            <label>Image height
              <input type="range" min="10" max="100" value={selected.height}
                onChange={e => {
                  const height = Number(e.target.value);
                  changeImage({ height, y: Math.min(selected.y, 100 - height) });
                }} />
            </label>
            <label>Horizontal position
              <input type="range" min="0" max={100 - selected.width} value={selected.x}
                onChange={e => changeImage({ x: Number(e.target.value) })} />
            </label>
            <label>Vertical position
              <input type="range" min="0" max={100 - selected.height} value={selected.y}
                onChange={e => changeImage({ y: Number(e.target.value) })} />
            </label>
          </div>
          <label>Image rotation
            <input type="range" min="-180" max="180" value={selected.rotation ?? 0} onChange={e => changeImage({ rotation: +e.target.value })} />
          </label>
          <label>Photo frame
            <select value={selected.frame || "rectangle"} onChange={e => changeImage({ frame: e.target.value as DesignImage["frame"] })}>
              {photoFrames.map(frame => <option key={frame} value={frame}>{frame[0].toUpperCase() + frame.slice(1)}</option>)}
            </select>
          </label>
          <label>Photo crop horizontally
            <input type="range" min="0" max="100" value={selected.focusX ?? 50} onChange={e => changeImage({ focusX: +e.target.value })} />
          </label>
          <label>Photo crop vertically
            <input type="range" min="0" max="100" value={selected.focusY ?? 50} onChange={e => changeImage({ focusY: +e.target.value })} />
          </label>
          <label>Image fit
            <select value={selected.fit} onChange={e => changeImage({ fit: e.target.value as DesignImage["fit"] })}>
              <option value="cover">Fill frame</option>
              <option value="contain">Show whole image</option>
            </select>
          </label>
          <label>Image description
            <input maxLength={160} value={selected.alt} onChange={e => changeImage({ alt: e.target.value })} />
          </label>
          <div className="buttons">
            <button type="button" className="secondary" onClick={() => reorder(-1)}
              disabled={images.indexOf(selected) === 0}>Move image back</button>
            <button type="button" className="secondary" onClick={() => reorder(1)}
              disabled={images.at(-1) === selected}>Move image forward</button>
            <button type="button" className="secondary"
              onClick={() => onChange(current => ({
                ...current,
                artId: selected.source === "upload" ? undefined : current.artId,
                images: current.images?.filter(image => image.id !== selected.id),
              }))}>Remove image</button>
          </div>
        </fieldset>
      )}
    </div>
  );
}
