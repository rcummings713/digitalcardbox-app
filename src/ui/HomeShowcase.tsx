import { useRef, useState } from "react";
import { previewStudioPhoto } from "./photoUpload";
import { SymbolIcon as Icon } from "./HomeArtwork";
import { Link } from "./shared";
import { useStore } from "./state";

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

// The homepage sample lives only in this component. It never creates a draft or a gift.
export function StudioExample() {
  const [gift, setGift] = useState(75);

  return <section className="studio-example" aria-labelledby="studio-example-title">
    <div className="example-copy">
      <h2 id="studio-example-title">Make every card feel unmistakably yours.</h2>
      <p>In Card Studio, drag in throwback photos and write a note about the day you took them.</p>
      <ul>
        <li><Icon name="photo_library" />Try a second photo in the preview</li>
        <li><Icon name="payments" />Move the slider to preview an optional cash gift</li>
      </ul>
    </div>
    <div className="studio-mini" role="group" aria-label="Try Card Studio on this device">
      <div className="between">
        <Link to="/cards"><Icon name="palette" />Card Studio</Link>
        <small><Icon name="add_photo_alternate" />Photos</small>
      </div>
      <div className="sample-tools">
        <div className="sample-photos">
          <div>
            <img src="/images/home-friends.webp" srcSet="/images/home-friends@2x.webp 2x"
              width="336" height="336" loading="lazy" alt="Two friends celebrating outdoors" />
            <small>Photo 1</small>
          </div>
          <PhotoSlot />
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
  </section>;
}
