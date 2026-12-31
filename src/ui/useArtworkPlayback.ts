import { useEffect, useRef, useState } from "react";
import { sheetLayout, type Sequence } from "../modules/design/artist";
import motion from "../modules/design/artist-motion.json";

export const assetPrefix = (privateArt: boolean) => privateArt ? "/api/admin/studio/art/" : "/api/templates/art/";

// Only the pinned public release has video derivatives. Match the edition AND
// the selected track, so a repaired design cannot fall back to intact print.
const clips: Record<string, Record<string, string>> = motion;
function releasedClip(edition: string | undefined, sequence: Sequence) {
  const digest = edition && clips[edition]?.[sequence.sheets[0]];
  return digest ? "/artist-motion/" + digest + ".mp4" : undefined;
}

type Show = (index?: number) => void;

// Keep a short decode window even for a 200-frame proof. Hold the last
// complete frame across slow sheet boundaries instead of showing a blank.
function playSheets(sequence: Sequence, privateArt: boolean, loop: boolean, show: Show) {
  const { size } = sheetLayout(sequence.grid);
  const interval = sequence.duration / sequence.frames;
  const pending = new Map<number, Promise<HTMLImageElement | null>>();
  let active = true;
  let timer: ReturnType<typeof setTimeout>;
  let start = 0;
  function preload(number: number) {
    if (pending.has(number)) return;
    const image = new Image();
    image.src = assetPrefix(privateArt) + sequence.sheets[number];
    pending.set(number, image.decode().then(() => image, () => null));
  }
  async function step() {
    const elapsed = start ? performance.now() - start : 0;
    if (!loop && elapsed >= sequence.duration) return show();
    const time = elapsed % sequence.duration;
    const index = Math.floor(time / interval);
    const current = Math.floor(index / size);
    const count = sequence.sheets.length;
    for (const key of pending.keys())
      if ((key - current + count) % count >= 3) pending.delete(key);
    for (let n = current; n < current + 3 && (loop || n < count); n++) preload(n % count);
    const image = await pending.get(current);
    if (!active) return;
    if (!image) return show();
    start = performance.now() - elapsed;
    show(index);
    timer = setTimeout(step, (index + 1) * interval - time + 1);
  }
  void step();
  return () => {
    active = false;
    clearTimeout(timer);
    pending.clear();
  };
}

// The media clock owns the reveal, including after buffering and on loop.
// React needs a new position only when the native overlay changes.
function playClip(video: HTMLVideoElement, sequence: Sequence, show: Show, fallback: () => void) {
  let active = true;
  let covered: boolean | undefined;
  let frame = 0;
  const timeout = setTimeout(failed, 12000);
  function failed() {
    if (active) fallback();
  }
  function sync() {
    if (!active || video.ended) return;
    if (video.readyState >= 2) {
      const opening = video.currentTime * 1000 < sequence.reveal;
      if (covered !== opening) {
        covered = opening;
        show(opening ? 0 : Math.ceil(sequence.reveal * sequence.frames / sequence.duration));
      }
    }
    if (sequence.reveal) frame = requestAnimationFrame(sync);
  }
  video.onplaying = () => {
    clearTimeout(timeout);
    cancelAnimationFrame(frame);
    sync();
  };
  video.onended = () => show();
  video.onerror = failed;
  video.muted = true;
  void video.play().catch(failed);
  return () => {
    active = false;
    clearTimeout(timeout);
    cancelAnimationFrame(frame);
    video.onplaying = video.onended = video.onerror = null;
    video.pause();
  };
}

export function useArtworkPlayback(
  sequence: Sequence | undefined,
  edition: string | undefined,
  privateArt: boolean,
  playing: boolean,
  loop: boolean,
) {
  const ref = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState<string>();
  const [position, setPosition] = useState<{ track: Sequence; index?: number }>();
  const src = playing && sequence && !privateArt ? releasedClip(edition, sequence) : undefined;
  const clip = src && src !== failed ? src : undefined;
  useEffect(() => {
    if (!sequence || !playing) return;
    const show: Show = index => setPosition({ track: sequence, index });
    const stop = clip && ref.current
      ? playClip(ref.current, sequence, show, () => setFailed(clip))
      : playSheets(sequence, privateArt, loop, show);
    return () => {
      stop();
      setPosition(undefined);
    };
  }, [sequence, privateArt, playing, loop, clip]);

  const index = !playing || !sequence ? undefined : position?.track === sequence ? position.index : -1;
  return { index, video: clip && index !== undefined ? { src: clip, ref, loop } : undefined };
}
export type ArtworkVideo = ReturnType<typeof useArtworkPlayback>["video"];
