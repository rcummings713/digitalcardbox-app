import { useEffect, useRef, useState, type RefObject } from "react";
import { useReducedMotion } from "./KeepsakeCard";

const icons = {
  Send: "M3 4l18 8-18 8z M3 12h10",
  Photos: "M7 3h14v14H7z M3 7v14h14 M9 14l3-4 2 3 2-2 3 3",
  GIFs: "M4 4h16v16H4z M10 10H8v4h2v-2 M13 10v4 M18 10h-2v4 M16 12h1",
  Music: "M13 16V4h5v3h-5M13 16a3.5 3.5 0 1 0 0 .1z",
  Templates: "M6 6l10-4 6 14-10 4z M4 11l-1 1 3 8h2 M10 8h.1",
  Confetti: "M3 21l5-14 9 9z M6 13l5 5 M13 10l6-6 M11 6V3 M17 12l4-1 M17 2h.2 M21 7h.2",
  Play: "M8 5v14l11-7z",
  Stop: "M6 6h12v12H6z",
  Equalizer: "M4 10v4 M8 6v12 M12 2v20 M16 5v14 M20 10v4",
};

export function StudioIcon({ name }: { name: keyof typeof icons }) {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
    <path d={icons[name]} fill={name === "Music" ? "currentColor" : "none"} />
  </svg>;
}

export const gifNames = { confetti: "Confetti Pop", cheers: "Cheers", cake: "Birthday Cake", sparkle: "Sparkle" };
type Gif = keyof typeof gifNames;
export function StudioGifs({ gif, onSelect }: { gif: Gif; onSelect: (gif: Gif) => void }) {
  const reduced = useReducedMotion();
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => setPlaying(false), 4000);
    return () => clearTimeout(timer);
  }, [playing, gif]);
  return <div className="studio-group">
    <h2>Preview GIFs</h2>
    <p>These animations play here only. They aren’t sent with your card.</p>
    <button type="button" className="gif-preview" aria-label={playing ? "Stop GIF" : "Play GIF"} onClick={() => setPlaying(!playing)}>
      <img alt="" src={"/gifs/" + gif + (playing ? ".gif" : ".svg")} />
      {playing ? "Stop" : "Play"} {gifNames[gif]}
    </button>
    <div className="sign-pills">{(Object.keys(gifNames) as Gif[]).map(id =>
      <button key={id} type="button" aria-pressed={id === gif} onClick={() => {
        onSelect(id);
        setPlaying(!reduced);
      }}>{gifNames[id]}</button>)}</div>
  </div>;
}

// Decode the selected clip in memory. It never enters the design or upload flow.
export function StudioMusic({ input, showMusic, homePreview = false }: {
  input: RefObject<HTMLInputElement | null>; showMusic: () => void; homePreview?: boolean;
}) {
  const context = useRef<AudioContext | null>(null);
  const source = useRef<AudioBufferSourceNode | null>(null);
  const [song, setSong] = useState<File>();
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => () => {
    source.current = null;
    void context.current?.close();
    context.current = null;
  }, []);
  function stop() {
    const clip = source.current;
    source.current = null;
    clip?.disconnect();
    if (clip?.buffer) clip.stop();
    setPlaying(false);
  }
  async function play(file: File) {
    stop();
    setError("");
    if (file.size > 10_000_000) {
      setError("Choose an audio file under 10 MB.");
      return;
    }
    setSong(file);
    setPlaying(true);
    let clip: AudioBufferSourceNode | undefined;
    try {
      const audio = context.current ??= new AudioContext();
      clip = audio.createBufferSource();
      source.current = clip;
      await audio.resume();
      clip.buffer = await audio.decodeAudioData(await file.arrayBuffer());
      if (source.current !== clip) return;
      clip.connect(audio.destination);
      clip.onended = () => {
        if (source.current === clip) {
          source.current = null;
          setPlaying(false);
        }
      };
      clip.start(0, 0, 24);
    } catch {
      if (clip && source.current !== clip) return;
      source.current = null;
      setSong(undefined);
      setError("Unable to play this file. Choose another audio file.");
      setPlaying(false);
    }
  }
  return <>
    <input hidden type="file" ref={input} accept="audio/*" aria-label="Local music file" onChange={e => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (file) void play(file);
    }} />
    <button type="button" className="audio-row" onClick={() => {
      if (playing) stop();
      else if (song) void play(song);
      else showMusic();
    }} title={playing ? "Stop preview" : "Preview music on this device"}>
      <StudioIcon name={playing ? "Stop" : "Play"} />
      {homePreview ? <>
        <span>{playing ? "Playing" : "Preview"}: {song?.name || "Your 2006 Throwback Song"}</span>
        {!song && <b>0:24</b>}
      </> : <>
        <span>{song?.name || "Your 2006 Throwback Song · 0:24"}</span>
        <StudioIcon name="Equalizer" />
      </>}
    </button>
    {error && <p role="alert">{error}</p>}
  </>;
}
