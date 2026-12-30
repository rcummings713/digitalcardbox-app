import { useEffect, useRef, useState } from "react";
import { collections, type Blueprint, type Collection } from "../../modules/design/artist";
import { photoCanvas } from "../photoUpload";
import { ApiError } from "../api";
import { studioPost } from "./DesignerStudio";
import { clamp, round } from "./layers";
import { ImportFontOptions, UploadGuide } from "./UploadGuide";
import { samplePrint } from "./lettering";
import { readMedia } from "./importMedia";
import {
  buildImport,
  canPreservePrint,
  frameRegions,
  photoSuggestions,
  recognize,
  repair,
  type Analysis,
  type Box,
  type ImportPlan,
  type Region,
} from "./importLayers";
import "./import.css";

type Tool = Region["kind"];
const tools = { text: "Text", photo: "Photo", erase: "Erase" };
const blank = (box: Box, kind: Tool): Region => ({ ...box, kind, text: "", color: "#302238" });
const duration = (ms: number) => (ms / 1000).toFixed(2) + "s";

export function TemplateImport({
  scopes,
  initial,
  cancel,
  create,
}: {
  scopes: Collection[];
  initial: Collection;
  cancel: () => void;
  create: (draft: Blueprint) => Promise<boolean>;
}) {
  const [plan, setPlan] = useState<ImportPlan>();
  const [manual, setManual] = useState(false);
  const [analysis, setAnalysis] = useState<Analysis>();
  const [suggestions, setSuggestions] = useState<Box[]>([]);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [tool, setTool] = useState<Tool>("text");
  const [selected, select] = useState(0);
  const [preview, setPreview] = useState(false);
  const [confirmed, confirm] = useState(false);
  const [frame, setFrame] = useState(-1);
  const canvas = useRef<HTMLCanvasElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const [outline, setOutline] = useState<Box>();
  const active = plan?.regions[selected];
  const media = plan?.media;
  const busy = !!progress;
  const cover = !!(
    media &&
    plan &&
    frame >= 0 &&
    (media.duration * frame) / media.frames.length < plan.reveal
  );
  const update = (patch: Partial<ImportPlan>) => {
    if (plan) setPlan({ ...plan, preservePrint: false, ...patch });
    confirm(false);
    setError("");
  };
  function sample(region: Region) {
    if (region.kind !== "text" || !media || region.manualInk) return region;
    const source = samplePrint(media.poster, region, region.text.split("\n").length);
    return { ...region, color: source?.color ?? region.color };
  }
  function patchRegion(patch: Partial<Region>) {
    if (!plan || !active) return;
    const next = { ...active, ...patch };
    const measure = ["kind", "x", "y", "width", "height", "manualInk"].some(k => k in patch);
    update({ regions: plan.regions.map((r, i) => i !== selected ? r : measure ? sample(next) : next) });
  }
  function add(region: Region) {
    if (!plan) return;
    select(plan.regions.length);
    update({ regions: [...plan.regions, sample(region)] });
  }
  async function open(file?: File) {
    if (!file || busy) return;
    setError("");
    setProgress("Reading artwork…");
    try {
      const media = await readMedia(file, setProgress);
      setProgress("Finding text and photos…");
      const digest = Array.from(
        new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer())),
        (n) => n.toString(16).padStart(2, "0"),
      ).join("");
      let timer: ReturnType<typeof setTimeout> | undefined;
      const photos = photoSuggestions(media.poster);
      setManual(false);
      const result = await Promise.race([
        recognize(media.poster, photos),
        new Promise<never>((_, reject) => {
          timer = setTimeout(reject, 30000);
        }),
      ])
        .catch(() => {
          setManual(true);
          return { words: "", regions: [] as Region[] };
        })
        .finally(() => clearTimeout(timer));
      const name = file.name.slice(0, 255);
      const analysis = await studioPost<Analysis>({
        action: "analyze-import",
        evidence: {
          name,
          digest,
          words: result.words,
          duration: media.duration,
          changes: media.changes,
        },
      });
      const kind = analysis.kind && scopes.includes(analysis.kind) ? analysis.kind : initial;
      const regions = result.regions.slice(0, 24);
      if (result.regions.length > regions.length)
        setError("Showing the first 24 suggestions. Check for missed words and combine related lines.");
      setPlan({
        media,
        kind,
        digest,
        filename: name,
        name: name
          .replace(/\.[^.]+$/, "")
          .replace(/[_-]/g, " ")
          .slice(0, 90),
        fixed: true,
        reveal: analysis.reveal,
        regions,
      });
      setAnalysis(analysis);
      setSuggestions(photos);
      select(0);
      setFrame(-1);
      setPreview(false);
      confirm(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setProgress("");
    }
  }
  async function save() {
    if (!plan || !confirmed || busy) return;
    setError("");
    try {
      const draft = await buildImport(
        plan,
        async (image) => {
          for (let attempt = 0; ; attempt++) {
            try {
              return (await studioPost<{ id: string }>({ action: "upload", image })).id;
            } catch (e) {
              // A 429 is rejected before storage. Never blindly repeat a completed write.
              if (!(e instanceof ApiError) || e.status !== 429 || attempt >= 6) throw e;
              setProgress("Waiting for the next Studio upload window…");
              await new Promise(resolve => setTimeout(resolve, 15000));
            }
          }
        },
        setProgress,
      );
      setProgress("Creating your draft…");
      await create(draft);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setProgress("");
    }
  }
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!plan || !ctx) return;
    const { poster, frames } = plan.media;
    let alive = true;
    function show(source: HTMLCanvasElement | ImageBitmap) {
      if (!ctx || !alive || !plan) return;
      ctx.canvas.width = poster.width;
      ctx.canvas.height = poster.height;
      ctx.drawImage(preview && plan.clean ? plan.clean : source, 0, 0, poster.width, poster.height);
      if (preview && !plan.clean) repair(ctx, ctx.canvas, frameRegions(plan, frame));
    }
    if (frame < 0) show(poster);
    else
      void createImageBitmap(frames[frame]).then((image) => {
        show(image);
        image.close();
      });
    return () => {
      alive = false;
    };
  }, [plan, preview, frame]);
  function position(event: React.PointerEvent<HTMLDivElement>) {
    const b = event.currentTarget.getBoundingClientRect();
    return {
      x: round(clamp(((event.clientX - b.left) * 100) / b.width, 0, 100)),
      y: round(clamp(((event.clientY - b.top) * 100) / b.height, 0, 100)),
    };
  }
  function rectangle(event: React.PointerEvent<HTMLDivElement>) {
    const { x, y } = position(event),
      from = start.current!;
    return {
      x: Math.min(from.x, x),
      y: Math.min(from.y, y),
      width: Math.abs(from.x - x),
      height: Math.abs(from.y - y),
    };
  }
  return (
    <main className="ds-library ds-import">
      <div className="ds-inline">
        <button disabled={busy} onClick={cancel}>
          ← Library
        </button>
        <h1>Import template</h1>
        <UploadGuide initial={media?.duration ? "Animation" : plan ? "Text & photos" : "Still designs"} />
      </div>
      {!plan && (
        <section>
          <h2>Choose artwork to import</h2>
          <p>PNG, JPEG or WebP up to 15 MB · MP4 or GIF up to 50 MB and 30 seconds</p>
          <p>
            For the closest match, start with a clean background and add editable text and photos in the draft.
            You can also import a finished design and mark the items to separate.
          </p>
          <p>
            We’ll look for text and photos on this device. Studio uses the file name, recognized words and
            frame changes to suggest a collection. Motion is sampled without sound.
          </p>
          <label>
            Template file
            <input
              type="file"
              disabled={busy}
              accept="image/jpeg,image/png,image/webp,image/gif,video/mp4"
              onChange={(e) => {
                void open(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
        </section>
      )}
      {progress && <p role="status">{progress}</p>}
      {!plan && error && <p role="alert">{error}</p>}
      {plan && media && (
        <fieldset disabled={busy}>
          <section>
            <div className="ds-inline">
              <button aria-pressed={!preview} onClick={() => setPreview(false)}>
                Mark areas
              </button>
              <button aria-pressed={preview} onClick={() => setPreview(true)}>
                Check background
              </button>
            </div>
            <p>
              {preview
                ? "Check for leftover letters and photo edges. Adjust the boxes or fill color as needed."
                : cover
                  ? "Select a text area from the details page, then drag around the same words on the cover to link them."
                  : "Choose Text, Photo or Erase, then drag a box over the whole item. Select a box to adjust it."}
            </p>
            <div
              className="ds-mark"
              data-preview={preview}
              style={{
                aspectRatio: media.poster.width + "/" + media.poster.height,
                width: "min(100%, " + (63 * media.poster.width) / media.poster.height + "vh)",
              }}
              onPointerDown={(e) => {
                if (busy || preview || !e.isPrimary || e.button !== 0) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                start.current = position(e);
              }}
              onPointerMove={(e) => {
                if (start.current) setOutline(rectangle(e));
              }}
              onPointerCancel={() => {
                start.current = null;
                setOutline(undefined);
              }}
              onPointerUp={(e) => {
                if (!start.current) return;
                const box = rectangle(e);
                if (box.width >= 1 && box.height >= 1) {
                  if (!cover) add(blank(box, tool));
                  else if (active?.kind === "text")
                    patchRegion({ cover: { ...box, color: active.cover?.color ?? "#ffffff" } });
                  else setError("Select a text area first to repeat it on the cover.");
                }
                start.current = null;
                setOutline(undefined);
              }}
            >
              <canvas ref={canvas} aria-label="Template artwork" />
              {!preview &&
                [
                  ...plan.regions.map((r) =>
                    !cover ? r : r.kind === "text" && r.cover ? { ...r, ...r.cover } : null,
                  ),
                  ...(outline ? [blank(outline, tool)] : []),
                ].map(
                  (r, i) =>
                    r && (
                      <button
                        key={i}
                        aria-label={"Select " + tools[r.kind] + " " + (i + 1)}
                        data-current={i === selected}
                        data-kind={r.kind}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          select(i);
                        }}
                        onClick={() => select(i)}
                        style={{
                          left: r.x + "%",
                          top: r.y + "%",
                          width: r.width + "%",
                          height: r.height + "%",
                        }}
                      >
                        <span>{i + 1}</span>
                      </button>
                    ),
                )}
            </div>
            {!!media.duration && (
              <>
                <label>
                  Inspect frame ·{" "}
                  {frame < 0 ? "Poster" : duration((media.duration * frame) / media.frames.length)}
                  <input
                    type="range"
                    min="-1"
                    max={media.frames.length - 1}
                    value={frame}
                    onChange={(e) => setFrame(Number(e.target.value))}
                  />
                </label>
                <div className="ds-inline">
                  {!!plan.reveal && (
                    <button
                      aria-pressed={cover}
                      onClick={() => {
                        setFrame(0);
                        setPreview(false);
                      }}
                    >
                      Show opening cover
                    </button>
                  )}
                  <button onClick={() => setFrame(-1)}>Show poster</button>
                </div>
                {cover && (
                  <label>
                    Repeat on cover
                    <select
                      value={active?.kind === "text" ? selected : ""}
                      onChange={(e) => select(Number(e.target.value))}
                    >
                      <option value="" disabled>
                        Choose a details field
                      </option>
                      {plan.regions.map(
                        (r, i) =>
                          r.kind === "text" && (
                            <option key={i} value={i}>
                              {i + 1} · {r.text.slice(0, 50)}
                            </option>
                          ),
                      )}
                    </select>
                  </label>
                )}
                {cover && active?.cover && (
                  <div className="ds-inline">
                    <label>
                      Cover ink
                      <input
                        type="color"
                        value={active.cover.color}
                        onChange={(e) => patchRegion({ cover: { ...active.cover!, color: e.target.value } })}
                      />
                    </label>
                    <button onClick={() => patchRegion({ cover: undefined })}>Unlink cover</button>
                  </div>
                )}
                {plan.kind === "card" && (
                  <label className="ds-check">
                    <input type="checkbox" checked={!!plan.envelopeReveal}
                      onChange={e => update({envelopeReveal:e.target.checked})} />
                    This animation opens its own envelope. Skip the extra opening and empty pages.
                  </label>
                )}
                <label>
                  Show editable content and clear original areas from {duration(plan.reveal)}
                  <input
                    type="range"
                    min="0"
                    max={media.duration - 1}
                    step="10"
                    value={plan.reveal}
                    onChange={(e) => update({ reveal: Number(e.target.value) })}
                  />
                </label>
                <p>
                  Keep this at zero for a single scene. For an opening cover, link repeated names and check
                  every frame for any original text or photos.
                </p>
              </>
            )}
          </section>
          <section>
            <h2>Review the design</h2>
            {analysis?.duplicate && (
              <p role="alert">
                This file was already imported as “{analysis.duplicate}”. Saving will make another draft.
              </p>
            )}
            <label>
              Design name
              <input maxLength={90} value={plan.name} onChange={(e) => update({ name: e.target.value })} />
            </label>
            <label>
              Collection
              <select value={plan.kind} onChange={(e) => update({ kind: e.target.value as Collection })}>
                {scopes.map((k) => (
                  <option key={k} value={k}>
                    {collections[k]}
                  </option>
                ))}
              </select>
            </label>
            <p>
              {analysis?.kind
                ? "Suggested from the file · " + collections[analysis.kind]
                : "No clear match. Check the collection."}
              {analysis?.kind &&
                !scopes.includes(analysis.kind) &&
                " Your grant does not include this collection."}
            </p>
            <label className="ds-check">
              <input
                type="checkbox"
                checked={plan.fixed}
                disabled={!!media.duration}
                onChange={(e) => update({ fixed: e.target.checked })}
              />
              Keep background fixed for customers
            </label>
            {!media.duration && (
              <details>
                <summary>Use clean artwork behind the items</summary>
                <p>
                  For patterns or detailed backgrounds, supply a matching copy without the text or photos.
                </p>
                <label>
                  Clean background
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setProgress("Reading background…");
                      try {
                        update({ clean: (await photoCanvas(file, 2400)).context.canvas });
                        setPreview(true);
                      } catch (e) {
                        setError((e as Error).message);
                      } finally {
                        setProgress("");
                      }
                    }}
                  />
                </label>
                {plan.clean && (
                  <button onClick={() => update({ clean: undefined })}>Use sampled fills</button>
                )}
              </details>
            )}
            <h2>Separate items</h2>
            <p>
              Up to {plan.kind === "card" ? 18 : 16} text areas and {plan.fixed ? 4 : 3} photos. Combine
              related lines in one box.
            </p>
            {manual && (
              <p>Text recognition was unavailable. Draw a box around each line and type the words.</p>
            )}
            <p>
              Review every box. Script lettering, small print and overlapping items can be missed. Unwanted
              suggestions can be discarded.
            </p>
            <p>
              Text becomes editable. Photos can be moved or deleted. Erase removes an area without publishing
              a copy. Unmarked details stay in the artwork.
            </p>
            <div className="ds-inline">
              {(Object.keys(tools) as Tool[]).map((k) => (
                <button
                  key={k}
                  aria-pressed={tool === k}
                  onClick={() => {
                    setTool(k);
                    setPreview(false);
                  }}
                >
                  {tools[k]}
                </button>
              ))}
              <button
                onClick={() => {
                  setPreview(false);
                  add(blank({ x: 20, y: 38, width: 60, height: 20 }, tool));
                }}
              >
                ＋ Add box
              </button>
            </div>
            {!!suggestions.length && (
              <div className="ds-inline">
                {suggestions.map((box, i) => (
                  <button
                    key={i}
                    onClick={() => {
                      setPreview(false);
                      add(blank(box, "photo"));
                      setSuggestions(suggestions.filter((s) => s !== box));
                    }}
                  >
                    Use photo suggestion {i + 1}
                  </button>
                ))}
              </div>
            )}
            {plan.regions.length > 1 && (
              <button
                onClick={() => {
                  if (window.confirm("Clear all marked areas and corrections?")) {
                    update({ regions: [] });
                    select(0);
                  }
                }}
              >
                Clear boxes
              </button>
            )}
            {!plan.regions.length ? (
              <p>No areas marked. Draw boxes for any text or photos you want to separate.</p>
            ) : (
              <div className="ds-inline">
                {plan.regions.map((r, i) => (
                  <button key={i} aria-pressed={selected === i} onClick={() => select(i)}>
                    {i + 1} · {tools[r.kind]}
                  </button>
                ))}
              </div>
            )}
            {active && (
              <div className="ds-area">
                <div className="ds-inline">
                  <label>
                    Area {selected + 1}
                    <select
                      value={active.kind}
                      onChange={(e) => patchRegion({ kind: e.target.value as Tool })}
                    >
                      {(Object.keys(tools) as Tool[]).map((k) => (
                        <option key={k} value={k}>
                          {tools[k]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    onClick={() => {
                      update({ regions: plan.regions.filter((_, i) => i !== selected) });
                      select(0);
                    }}
                  >
                    Discard box
                  </button>
                </div>
                {active.kind === "text" && (
                  <>
                    <label>
                      Editable text
                      <textarea
                        value={active.text}
                        maxLength={200}
                        onChange={(e) => patchRegion({ text: e.target.value })}
                      />
                    </label>
                    {plan.kind !== "card" && (
                      <label>
                        Event field
                        <select
                          value={active.role ?? ""}
                          onChange={(e) => patchRegion({ role: e.target.value })}
                        >
                          <option value="">Automatic</option>
                          <option value="heading">Opening line</option>
                          <option value="title">Event title</option>
                          <option value="details">Date and place</option>
                          <option value="message">Message</option>
                        </select>
                      </label>
                    )}
                  </>
                )}
                <div className="ds-measure">
                  {(["x", "y", "width", "height"] as const).map((key, i) => {
                    const max = 100 - active[(["width", "height", "x", "y"] as const)[i]];
                    return (
                      <label key={key}>
                        {["Left", "Top", "Width", "Height"][i]} %
                        <input
                          type="number"
                          min={i < 2 ? 0 : 1}
                          step="0.1"
                          max={round(max)}
                          value={round(active[key])}
                          onChange={(e) =>
                            patchRegion({ [key]: clamp(Number(e.target.value), i < 2 ? 0 : 1, max) })
                          }
                        />
                      </label>
                    );
                  })}
                </div>
                <div className="ds-inline">
                  {active.kind === "text" && (
                    <>
                    <label>
                      Typeface
                      <select value={active.font ?? ""} onChange={e => patchRegion({ font: (e.target.value || undefined) as Region["font"] })}>
                        <option value="">Match artwork</option>
                        <ImportFontOptions />
                      </select>
                    </label>
                    <label>
                      Alignment
                      <select value={active.align ?? "center"} onChange={e => patchRegion({align:e.target.value as Region["align"]})}>
                        <option value="left">Left</option>
                        <option value="center">Center</option>
                        <option value="right">Right</option>
                      </select>
                    </label>
                    <label>
                      Ink
                      <input
                        type="color"
                        value={active.color}
                        onChange={(e) => patchRegion({ color: e.target.value, manualInk: true })}
                      />
                    </label>
                    {active.manualInk && <button type="button" onClick={() => patchRegion({ manualInk: false })}>Match ink</button>}
                    </>
                  )}
                  {!plan.clean && (
                    <>
                      <label>
                        Fill
                        <input
                          type="color"
                          value={active.fill ?? "#ffffff"}
                          onChange={(e) => patchRegion({ fill: e.target.value })}
                        />
                      </label>
                      <button aria-pressed={!active.fill} onClick={() => patchRegion({ fill: undefined })}>
                        Sample edges
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
            {canPreservePrint(plan) && (
              <label className="ds-check">
                <input type="checkbox" checked={!!plan.preservePrint} onChange={e => update({preservePrint:e.target.checked})} />
                Keep the original print and motion until personalized. I checked that the editable fields match
                the original and approve publishing the complete artwork, including every photo and word.
              </label>
            )}
            <label className="ds-check">
              <input type="checkbox" checked={confirmed} onChange={(e) => confirm(e.target.checked)} />I
              checked the background, words and photos. All visible artwork and selected photos can become
              public after approval.
            </label>
            <div className="ds-inline">
              <button
                className="ds-primary"
                disabled={!confirmed || !plan.name.trim()}
                onClick={() => void save()}
              >
                Create draft
              </button>
              <button onClick={() => setPlan(undefined)}>Choose another file</button>
            </div>
            {progress && <p role="status">{progress}</p>}
            {error && <p role="alert">{error}</p>}
          </section>
        </fieldset>
      )}
    </main>
  );
}
