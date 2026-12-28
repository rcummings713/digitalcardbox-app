import { useEffect, useRef, useState } from "react";
import { coverPhotos, coverPhotoId, coverPhotoUrl, isStockCover, suggestedCovers } from "../modules/events/covers";
import { normalizePhoto, uploadPhoto } from "./photoUpload";
import { useStore } from "./state";
import "./cover-picker.css";

const localPhoto = "new-photo";

export function useCoverPhoto(occasion: string, saved?: string) {
  const [choice, setChoice] = useState<string>();
  const [pending, setPending] = useState<{ image: string; key: string }>();
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const suggestions = suggestedCovers(occasion);
  const selected = choice ?? saved ?? suggestions[0];
  const localPreview = pending && "data:image/webp;base64," + pending.image;
  const preview = selected === localPhoto && localPreview ? localPreview : coverPhotoUrl(selected);

  function select(id: string) {
    setError("");
    setChoice(id);
  }

  async function prepare(file: File) {
    setStatus("Preparing your photo…");
    setError("");
    try {
      const { image } = await normalizePhoto(file);
      setPending({ image, key: crypto.randomUUID() });
      select(localPhoto);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Choose another photo.");
    } finally {
      setStatus("");
    }
  }

  async function save() {
    if (selected !== localPhoto || !pending) return selected;
    setStatus("Uploading your photo…");
    setError("");
    try {
      const id = await uploadPhoto("cover", pending.image, pending.key, () => mounted.current);
      if (id && mounted.current) return "photo:" + id;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Your photo couldn’t be uploaded. Please try again.");
    } finally {
      setStatus("");
    }
  }

  return { saved, suggestions, selected, preview, localPreview, select, prepare, save, busy: !!status, status, error };
}

export function CoverPicker({ cover, disabled, hasInvitation }: {
  cover: ReturnType<typeof useCoverPhoto>;
  disabled: boolean;
  hasInvitation: boolean;
}) {
  const { configuration } = useStore();
  const [expanded, setExpanded] = useState(false);
  const { saved, suggestions, selected, preview, localPreview } = cover;
  const ids = new Set<string>(suggestions);
  if (saved) ids.add(saved);
  if (expanded) Object.keys(coverPhotos).forEach(id => ids.add(id));
  if (isStockCover(selected)) ids.add(selected);
  if (localPreview) ids.add(localPhoto);

  return (
    <fieldset className="cover-picker" disabled={disabled || cover.busy}>
      <legend>Choose a cover photo</legend>
      <p className="cover-help">
        {hasInvitation
          ? "You’ll see this cover in All card boxes. Guests will see your invitation design instead."
          : "You’ll see this in All card boxes. Guests see it too unless you add an invitation design."}
      </p>
      <div className="cover-layout">
        <img className="cover-preview" src={preview} alt="Selected cover preview" />
        <div>
          <div className="cover-options">
            {Array.from(ids, id => {
              const stock = isStockCover(id) ? coverPhotos[id] : undefined;
              const label = stock?.label ?? (id === localPhoto ? "Your photo" : "Saved photo");
              return (
                <label key={id}>
                  <input type="radio" name="cover" value={id} checked={selected === id}
                    onChange={() => cover.select(id)} />
                  <img src={id === localPhoto ? localPreview : coverPhotoUrl(id)} alt="" loading="lazy" />
                  <span>{label}</span>
                </label>
              );
            })}
          </div>
          <div className="cover-actions">
            {configuration.studioUploads && (
              <label className="secondary cover-upload">
                <input type="file" accept="image/jpeg,image/png,image/webp" aria-describedby="cover-types"
                  onChange={e => {
                    const file = e.currentTarget.files?.[0];
                    e.currentTarget.value = "";
                    if (file) void cover.prepare(file);
                  }} />
                <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 15V3m-5 5 5-5 5 5M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5" />
                </svg>
                {localPreview || coverPhotoId(saved) ? "Replace photo" : "Upload your own"}
              </label>
            )}
            <button type="button" className="text-link" aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}>
              {expanded ? "Show fewer" : "All photos"}
            </button>
          </div>
          {configuration.studioUploads && <p id="cover-types">JPG, PNG or WebP up to 15 MB</p>}
          {cover.status && <p role="status">{cover.status}</p>}
          {cover.error && <p className="field-error" role="alert">{cover.error}</p>}
        </div>
      </div>
    </fieldset>
  );
}
