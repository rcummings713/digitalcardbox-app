import { photoCanvas } from "../photoUpload";
import { sheetLayout, type Sequence } from "../../modules/design/artist";
import { maxStudioImageSide } from "../../modules/design/contracts";

export type Source = {
  width: number;
  height: number;
  motion?: ReturnType<typeof motionSize>;
  poster: HTMLCanvasElement;
  frames: Blob[];
  duration: number;
  changes: number[];
};
// Small GIFs already fit in the compact layout. Never interpolate extra
// pixels just to fill a sheet. Keep the poster independent of this limit.
export function motionSize(width: number, height: number) {
  const compact = sheetLayout();
  const grid: Sequence["grid"] = width * compact.columns > maxStudioImageSide ||
    height * compact.rows > maxStudioImageSide ? "2x2" : undefined;
  const { columns, rows } = sheetLayout(grid);
  const scale = Math.min(1, maxStudioImageSide / columns / width, maxStudioImageSide / rows / height);
  return { grid, width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export function surface(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Canvas is unavailable. Try another browser.");
  context.imageSmoothingQuality = "high";
  return context;
}

type Progress = (status: string) => void;
async function sample(
  width: number,
  height: number,
  duration: number,
  at: (time: number) => Promise<CanvasImageSource>,
  progress: Progress,
  rate: number,
): Promise<Source> {
  if (
    !width ||
    !height ||
    Math.max(width, height) > 4096 ||
    !Number.isFinite(duration) ||
    duration < 1 ||
    duration > 30000
  )
    throw new Error("Choose an animation up to 30 seconds and 4,096 pixels per side.");
  const count = Math.min(200, Math.ceil(duration * rate / 1000));
  const motion = motionSize(width, height);
  const frame = surface(motion.width, motion.height);
  const detail = Math.min(1, maxStudioImageSide / Math.max(width, height));
  const poster = surface(Math.max(1, Math.round(width * detail)), Math.max(1, Math.round(height * detail)));
  const frames: Blob[] = [],
    changes: number[] = [];
  const thumb = surface(24, 32);
  let last: Uint8ClampedArray | undefined;
  const stride = Math.ceil(count / 60);
  for (let i = 0; i < count; i++) {
    progress("Reading frame " + (i + 1) + " of " + count + "…");
    const source = await at((i * duration) / count);
    // Most animated stationery reveals the finished design near the end.
    if (i === Math.floor(count * 0.87))
      poster.drawImage(source, 0, 0, poster.canvas.width, poster.canvas.height);
    frame.clearRect(0, 0, frame.canvas.width, frame.canvas.height);
    frame.drawImage(source, 0, 0, frame.canvas.width, frame.canvas.height);
    if (i % stride === 0) {
      thumb.clearRect(0, 0, 24, 32);
      thumb.drawImage(frame.canvas, 0, 0, 24, 32);
      const pixels = thumb.getImageData(0, 0, 24, 32).data;
      if (last) {
        let diff = 0;
        for (let j = 0; j < pixels.length; j++) diff += Math.abs(pixels[j] - last[j]);
        changes.push(diff / pixels.length / 255);
      }
      last = pixels;
    }
    frames.push(
      await new Promise<Blob>((resolve, reject) =>
        frame.canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error("Unable to read a frame."))),
          "image/png",
        ),
      ),
    );
  }
  return { width, height, motion, frames, duration, poster: poster.canvas, changes };
}

function waitFor(video: HTMLVideoElement, event: "loadeddata" | "seeked") {
  return new Promise<void>((resolve, reject) => {
    const fail = () => {
      cleanup();
      reject(new Error("Unable to decode this MP4. Try exporting H.264."));
    };
    const done = () => {
      cleanup();
      resolve();
    };
    const timer = setTimeout(fail, 15000);
    function cleanup() {
      clearTimeout(timer);
      video.removeEventListener(event, done);
      video.removeEventListener("error", fail);
    }
    video.addEventListener(event, done);
    video.addEventListener("error", fail);
  });
}

export async function readMedia(file: File, progress: Progress, rate: 8 | 16 = 16): Promise<Source> {
  if (file.size > 50 * 1024 * 1024) throw new Error("Choose an animation up to 50 MB.");
  if (file.type === "video/mp4") {
    const video = document.createElement("video");
    video.muted = video.playsInline = true;
    video.preload = "auto";
    const url = URL.createObjectURL(file);
    try {
      const ready = waitFor(video, "loadeddata");
      video.src = url;
      await ready;
      return await sample(
        video.videoWidth,
        video.videoHeight,
        Math.round(video.duration * 1000),
        async (time) => {
          if (time > 0) {
            const seek = waitFor(video, "seeked");
            video.currentTime = time / 1000;
            await seek;
          }
          return video;
        },
        progress,
        rate,
      );
    } finally {
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
    }
  }
  if (file.type === "image/gif") {
    const { parseGIF, decompressFrame } = await import("gifuct-js");
    const gif = parseGIF(await file.arrayBuffer());
    const { width, height } = gif.lsd;
    const images = gif.frames.filter((f) => "image" in f);
    if (
      !images.length ||
      images.length > 900 ||
      width * height > 4_000_000 ||
      images.some(
        ({ image: { descriptor: d } }) =>
          !d.width || !d.height || d.width + d.left > width || d.height + d.top > height,
      )
    )
      throw new Error("Choose a smaller animation with valid frame dimensions.");
    const delays = images.map((f) => (f.gce?.delay || 10) * 10);
    const base = surface(width, height),
      patch = surface(1, 1);
    let index = 0,
      until = 0,
      dispose = () => {};
    return sample(
      width,
      height,
      delays.reduce((a, b) => a + b, 0),
      async (time) => {
        while (index < images.length && until <= time) {
          dispose();
          const f = decompressFrame(images[index], gif.gct, true);
          const { left, top, width: w, height: h } = f.dims;
          const previous = f.disposalType === 3 ? base.getImageData(left, top, w, h) : null;
          patch.canvas.width = w;
          patch.canvas.height = h;
          patch.putImageData(new ImageData(new Uint8ClampedArray(f.patch), w, h), 0, 0);
          base.drawImage(patch.canvas, left, top);
          dispose = () => {
            if (previous) base.putImageData(previous, left, top);
            else if (f.disposalType === 2) base.clearRect(left, top, w, h);
          };
          until += delays[index++];
        }
        return base.canvas;
      },
      progress,
      rate,
    );
  }
  const { context, width, height } = await photoCanvas(file, maxStudioImageSide);
  return { width, height, poster: context.canvas, duration: 0, changes: [], frames: [] };
}
