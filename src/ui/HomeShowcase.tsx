import { useEffect, useRef, useState } from "react";
import { previewStudioPhoto } from "./DesignImages";
import { SymbolIcon as Icon } from "./HomeArtwork";
import { useReducedMotion } from "./KeepsakeCard";
import { Link } from "./shared";
import { useStore } from "./state";
import { StudioMusic } from "./StudioMedia";

function PhotoSlot() {
  const { configuration, mode, notify } = useStore();
  const input = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState("");
  const [loading, setLoading] = useState(false);

  async function preview(file?: File) {
    if (!file || loading) return;
    setLoading(true);
    try {
      setPhoto(await previewStudioPhoto(file));
    } catch (error) {
      notify(error instanceof Error ? error.message : "Choose a different photo.");
    } finally {
      setLoading(false);
    }
  }

  if (!(configuration.studioUploads ?? (mode === "review"))) return <Link to="/cards" className="sample-slot">
    <Icon name="add_photo_alternate" />Choose a photo
  </Link>;
  return <>
    <input ref={input} type="file" hidden aria-label="Local preview photo" accept="image/jpeg,image/png,image/webp"
      onChange={e => { void preview(e.target.files?.[0]); e.target.value = ""; }} />
    <button type="button" className="sample-slot" disabled={loading}
      aria-label={photo ? "Remove preview photo" : "Choose a second photo to preview on this device"}
      onClick={() => photo ? setPhoto("") : input.current?.click()}
      onDragOver={e => e.preventDefault()}
      onDrop={e => { e.preventDefault(); void preview(e.dataTransfer.files[0]); }}>
      {photo ? <><img src={photo} alt="" /><Icon name="close" /></> :
        <><svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
          <path d="M6 3h8l5 5v13H5V3zM13 3v6h6M12 18v-7m-3 3 3-3 3 3" />
        </svg><small>{loading ? "Loading…" : "Drop 2nd photo here"}</small></>}
    </button>
  </>;
}

const stickers = [
  ["confetti", "celebration", "Confetti"], ["cake", "cake", "Cake"], ["cheers", "favorite", "Cheers"],
] as const;

// The homepage sample lives only in this component. It never creates a draft or a gift.
export function StudioExample() {
  const music = useRef<HTMLInputElement>(null);
  const [gift, setGift] = useState(75);
  const [sticker, setSticker] = useState("");
  const [animated, setAnimated] = useState(false);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (!animated) return;
    const timer = setTimeout(() => setAnimated(false), 4000);
    return () => clearTimeout(timer);
  }, [animated, sticker]);

  return <section className="studio-example" aria-labelledby="studio-example-title">
    <div className="example-copy">
      <h2 id="studio-example-title">Make every card feel unmistakably yours.</h2>
      <p>Our Canva-style multimedia builder lets you drag in throwback photos, cue up their favorite song, layer playful GIF stickers, and preview a cash gift—all in one joyful canvas.</p>
      <ul>
        <li><Icon name="photo_library" />Drag-and-drop photo slots with instant cropping</li>
        <li><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="#266d92">
          <path d="M11 3h7v5h-4v9a4.5 4.5 0 1 1-3-4.24Z" />
        </svg>24-second song previews from your device</li>
        <li><Icon name="celebration" />Animated GIF stickers &amp; custom cash gift slider</li>
      </ul>
    </div>
    <div className="studio-mini" role="group" aria-label="Try Card Studio on this device">
      <div className="between">
        <Link to="/cards"><Icon name="palette" />Card Studio</Link>
        <div><small><Icon name="add_photo_alternate" />Photos</small>
          <small><Icon name="cake" />GIF Stickers</small><small>♫ &nbsp; Soundtrack</small></div>
      </div>
      <div className="sample-tools">
        <div className="sample-paper">
          <div className="sample-photos">
            <div>
              <img src="/images/home-friends.webp" srcSet="/images/home-friends@2x.webp 2x"
                width="147" height="134" loading="lazy" alt="Two friends celebrating outdoors" />
              <small>Photo 1</small>
              {sticker && <img className="sample-sticker" alt="" src={"/gifs/" + sticker + (animated && !reduced ? ".gif" : ".svg")} />}
            </div>
            <PhotoSlot />
          </div>
          <StudioMusic input={music} showMusic={() => music.current?.click()} homePreview />
        </div>
        <div className="sample-tray">
          <div className="sample-stickers">
            <small>Tap to add GIF stickers</small>
            <div>{stickers.map(([id, icon, label]) =>
              <button type="button" key={id} aria-pressed={sticker === id} onClick={() => {
                setSticker(sticker === id ? "" : id);
                setAnimated(sticker !== id && !reduced);
              }}><Icon name={icon} /><small>{label}</small></button>)}</div>
          </div>
          <div className="sample-gift">
            <label className="between" htmlFor="gift-preview">Cash Gift<output htmlFor="gift-preview">${gift}</output></label>
            <input id="gift-preview" type="range" aria-label="Cash gift preview" min="10" max="250" step="5"
              value={gift} aria-valuetext={"$" + gift} onChange={e => setGift(e.target.valueAsNumber)}
              style={{ backgroundSize: (gift - 10) / 240 * 100 + "% 4px, 100% 4px" }} />
            <div className="between" aria-hidden="true"><b>$10</b><b>$100</b><b>$250</b></div>
          </div>
        </div>
      </div>
    </div>
  </section>;
}
