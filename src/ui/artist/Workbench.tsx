import { ReviewNotes } from "./ReviewNotes";
import { UploadGuide } from "./UploadGuide";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { dropStalePrint } from "../../modules/design/print";
import { collections, shapes, validateBlueprint, type Blueprint, type Collection } from "../../modules/design/artist";
import { canUseCollection, changeCollection } from "../../modules/design/studio-collection-change";
import { importedType, palettes, type DesignBlock } from "../../modules/design/contracts";
import { panelNames, panelLabels, textPanel, type PanelName } from "../../modules/design/folded-card";
import { DesignCanvas } from "../DesignEditor";
import { EnvelopeFace } from "../EnvelopeFace";
import { normalizePhoto } from "../photoUpload";
import { studioPost, type Project } from "./DesignerStudio";
import { Color, Inspector, Paper, Publishing } from "./Inspector";
import {
  aligned,
  art,
  changeLayers,
  clamp,
  constrain,
  inkStroke,
  isArt,
  pageLayers,
  required,
  round,
  snapDelta,
  stack,
  styleFamily,
  stylePatch,
  type Layer,
  type Patch,
} from "./layers";

type Gesture = {
  pointerId: number;
  tapText?: DesignBlock;
  x: number;
  y: number;
  box: DOMRect;
  layer?: Layer;
  ids: string[];
  action: "move" | "size" | "rotate" | "ink" | "pan";
  points: number[][];
  start: Blueprint;
  scroll: number[];
};
const symbols = {
  rectangle: "▭",
  ellipse: "○",
  arch: "∩",
  diamond: "◇",
  heart: "♡",
  petal: "◒",
  star: "☆",
  sparkle: "✧",
  line: "／",
  ink: "✎",
  image: "▧",
};
const bar = ["Left", "Center X", "Right", "Space X", "Top", "Center Y", "Bottom", "Space Y"];
const label = (l: Layer) => l.label || "Untitled";
export function Workbench({
  project,
  collectionScopes,
  saving,
  reviewEnabled,
  onSave,
  onBack,
}: {
  project: Project;
  collectionScopes?: Collection[];
  saving: boolean;
  reviewEnabled: boolean;
  onSave: (d: Blueprint, submit: boolean) => Promise<boolean>;
  onBack: () => void;
}) {
  const [draft, setDraft] = useState(project.draft);
  const [before, setBefore] = useState<Blueprint[]>([]);
  const [after, setAfter] = useState<Blueprint[]>([]);
  const [face, setFace] = useState<PanelName>("front");
  const [ids, select] = useState<string[]>([]);
  const [panel, setPanel] = useState("Canvas");
  const [tab, setTab] = useState("Design");
  const [proof, setProof] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [grid, setGrid] = useState(false);
  const [safe, setSafe] = useState(true);
  const [snap, setSnap] = useState(true);
  const [pen, setPen] = useState(false);
  const [ink, setInk] = useState("#895549");
  const [weight, setWeight] = useState(1.5);
  const [guides, setGuides] = useState<{ x?: number; y?: number }>({});
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [working, setWorking] = useState<Blueprint>();
  const [typing, setTyping] = useState<{
    block: DesignBlock;
    start: Blueprint;
    before: Blueprint[];
    after: Blueprint[];
  }>();
  const [proofWidth, setProofWidth] = useState("Fit");
  const [tool, setTool] = useState<"canvas" | "envelope">("canvas");
  const [overflows, setOverflows] = useState<string[]>([]);
  const gesture = useRef<Gesture | null>(null);
  const surface = useRef<HTMLDivElement>(null),
    stage = useRef<HTMLDivElement>(null);
  const pan = useRef(false),
    file = useRef<HTMLInputElement>(null);
  const clip = useRef<Layer[]>([]);
  const replacement = useRef<HTMLInputElement>(null);
  const [sample, setSample] = useState<Layer>();
  const historyTime = useRef(0);
  const live = working || draft;
  const card = draft.kind === "card";
  const layers = pageLayers(live, face);
  const selected = layers.filter((l) => ids.includes(l.id));
  const single = selected.length === 1 ? selected[0] : undefined;
  const movable = selected.filter((l) => !l.locked);
  const canRemove = selected.length > 0 && selected.every((l) => !required(l.id) && !l.locked);
  const dirty = JSON.stringify(draft) !== JSON.stringify(project.draft);
  const busy = saving || uploading;
  const palette = palettes[draft.design.palette];
  const colors = [
    ...new Set(
      [
        palette.paper,
        palette.ink,
        palette.accent,
        draft.design.background,
        draft.design.envelope?.color,
        draft.design.envelope?.sealColor,
        ...draft.design.blocks.map((b) => b.color),
        ...draft.layers.flatMap((l) => [l.fill, l.gradient, l.stroke]),
      ].filter((c): c is string => !!c),
    ),
  ];
  const canPaste = sample && movable.some((l) => styleFamily(l) === styleFamily(sample));
  function pasteAppearance() {
    if (!sample || !canPaste) return;
    edit(
      changeLayers(
        draft,
        movable.map((l) => l.id),
        (l) => stylePatch(sample, l),
      ),
    );
  }
  function recolor(color: string) {
    if (!movable.length) {
      setInk(color);
      return;
    }
    edit(
      changeLayers(
        draft,
        movable.map((l) => l.id),
        (l) =>
          !isArt(l)
            ? { color }
            : l.shape === "image"
              ? {}
              : l.shape === "line" || l.shape === "ink" || l.outline
                ? { stroke: color }
                : { fill: color },
      ),
    );
  }

  function edit(next: Blueprint, merge: boolean | "typing" = false) {
    if (busy) return;
    if (!merge || (merge === true && Date.now() - historyTime.current > 400))
      setBefore((prev) => [...prev.slice(-79), draft]);
    historyTime.current = merge === true ? Date.now() : 0;
    setAfter([]);
    if (draft.kind === next.kind) next = dropStalePrint(draft, next);
    const newImage = next.layers.some(
      (layer) =>
        layer.asset &&
        !layer.hidden &&
        !draft.layers.some((prev) => prev.asset === layer.asset && !prev.hidden),
    );
    setDraft(newImage || draft.design.template !== next.design.template ? { ...next, cleared: false } : next);
    setError("");
  }
  function typeOnCanvas(block: DesignBlock) {
    if (busy || proof || block.hidden || block.locked) return;
    choose([block.id]);
    setTyping({ block, start: draft, before, after });
  }
  function travel(redo = false) {
    const from = redo ? after : before;
    if (!from.length || busy) return;
    (redo ? setBefore : setAfter)((prev) => [...prev, draft]);
    (redo ? setAfter : setBefore)(from.slice(0, -1));
    const next = from.at(-1)!;
    if (draft.kind !== next.kind) resetPage();
    setDraft(next);
    historyTime.current = 0;
  }
  function resetPage() {
    setFace("front");
    setTool("canvas");
    select([]);
    setPen(false);
  }
  function selectCollection(kind: Collection) {
    if (kind === draft.kind) return;
    try {
      const next = changeCollection(draft, kind);
      const hasOtherFaces = draft.layers.some(l => l.panel !== "front") ||
        draft.design.blocks.some(b => textPanel(b) !== "front" && b.text.trim()) ||
        panelNames.some(face => face !== "front" && draft.design.pages?.[face].elements.length);
      if (card && kind !== "card" && hasOtherFaces &&
          !confirm("Keep only the front of this greeting card? Invitations and save the dates use one page.")) return;
      resetPage();
      edit(next);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function choose(newIds: string[]) {
    select(newIds);
    setTab("Design");
    setPen(false);
    setTool("canvas");
  }
  function patch(p: Patch, target = ids, merge = true) {
    edit(
      changeLayers(draft, target, () => p),
      merge,
    );
  }
  function add(newLayers: Layer[]) {
    if (
      newLayers.filter(isArt).length + draft.layers.length > 64 ||
      newLayers.filter((l) => !isArt(l)).length + draft.design.blocks.length > (card ? 20 : draft.importDigest ? 16 : 6)
    ) {
      setError("This design has room for 64 artwork layers and " + (card ? 20 : draft.importDigest ? 16 : 6) + " text layers.");
      return;
    }
    const next = {
      ...draft,
      layers: [...draft.layers, ...newLayers.filter(isArt)],
      design: {
        ...draft.design,
        blocks: [...draft.design.blocks, ...newLayers.filter((l): l is DesignBlock => !isArt(l))],
      },
    };
    edit(stack(next, [...layers, ...newLayers]));
    choose(newLayers.map((l) => l.id));
  }
  function insertText() {
    add([
      {
        id: (card && face === "front" ? "lettering-" : "type-") + crypto.randomUUID().slice(0, 12),
        text: "New text",
        label: "Text",
        ...(card ? { panel: face } : {}),
        x: 12,
        y: 42,
        width: 76,
        height: 14,
        size: 24,
        align: "center",
        font: "serif",
      },
    ]);
  }
  function duplicate(source: Layer[]) {
    if (!source.length) return;
    const group = crypto.randomUUID();
    add(
      source.map((l) =>
        constrain(
          isArt(l)
            ? {
                ...l,
                id: "art-" + crypto.randomUUID(),
                panel: face,
                group: l.group ? group : undefined,
                x: l.x + 2,
                y: l.y + 2,
                locked: false,
              }
            : {
                ...l,
                id: (card && face === "front" ? "lettering-" : "type-") + crypto.randomUUID().slice(0, 12),
                ...(card ? { panel: face } : {}),
                x: l.x + 2,
                y: l.y + 2,
                size: Math.min(l.size, card && face === "front" ? 120 : draft.importDigest ? importedType.max : 40),
                locked: false,
              },
          !!draft.importDigest,
        ),
      ),
    );
  }
  function remove() {
    if (canRemove) {
      edit({
        ...draft,
        layers: draft.layers.filter((l) => !ids.includes(l.id)),
        design: { ...draft.design, blocks: draft.design.blocks.filter((l) => !ids.includes(l.id)) },
      });
      choose([]);
    }
  }
  function group() {
    if (movable.length > 0 && movable.every(isArt))
      patch({ group: movable.every((l) => l.group) ? undefined : crypto.randomUUID() }, ids, false);
  }
  function reorder(id: string, index: number) {
    const list = layers.slice(),
      l = list.splice(
        list.findIndex((item) => item.id === id),
        1,
      )[0];
    list.splice(index, 0, l);
    edit(stack(draft, list));
  }
  async function upload(f?: File, replace?: string) {
    if (!f || busy) return;
    setError("");
    setUploading(true);
    try {
      const { image } = await normalizePhoto(f, true);
      const { id } = await studioPost<{ id: string }>({ action: "upload", image, id: project.id, revision: project.revision });
      if (replace) {
        patch({ asset: id, sequence: undefined }, [replace], false);
        return;
      }
      add([
        {
          ...art("image", face, ink),
          asset: id,
          x: 10,
          y: 10,
          width: 80,
          height: 80,
          fit: "contain" as const,
          label: f.name.slice(0, 40),
        },
      ]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setUploading(false);
    }
  }
  async function save(submit = false) {
    if (busy) return;
    setTyping(undefined);
    try {
      if (submit && draft.kind !== project.kind)
        throw new Error("Save the collection change before submitting for review.");
      const clean = validateBlueprint(draft, submit);
      if (submit && !project.canReview && !confirm("Submit this revision for owner review? Editing pauses until it is reviewed."))
        return;
      if (await onSave(clean, submit)) setDraft(clean);
    } catch (e) {
      setError((e as Error).message);
      setTab("Listing");
    }
  }
  function back() {
    if (!busy && (!dirty || confirm("Leave without saving these edits?"))) onBack();
  }
  function point(e: PointerEvent, g: Gesture) {
    return [
      round(clamp(((e.clientX - g.box.left) * 100) / g.box.width, 0, 100)),
      round(clamp(((e.clientY - g.box.top) * 100) / g.box.height, 0, 100)),
    ];
  }
  function begin(e: PointerEvent, layer?: Layer, operation: Gesture["action"] = "move") {
    if (busy || proof || !e.isPrimary || gesture.current || (e.button !== 0 && e.button !== 1)) return;
    if ((e.target as Element).closest(".design-inline-input")) return;
    // Pointer capture prevents the browser's normal focus change when dragging.
    if (document.activeElement instanceof HTMLElement && document.activeElement.closest(".ds-work"))
      document.activeElement.blur();
    e.preventDefault();
    e.stopPropagation();
    const action = pan.current || e.button === 1 ? "pan" : pen ? "ink" : operation;
    const box = surface.current!.getBoundingClientRect();
    let targets = ids;
    if (!["pan", "ink"].includes(action)) {
      if (!layer) {
        choose([]);
        return;
      }
      const groupIds =
        isArt(layer) && layer.group
          ? layers.filter((l) => isArt(l) && l.group === layer.group).map((l) => l.id)
          : [layer.id];
      targets =
        e.shiftKey && operation === "move"
          ? ids.includes(layer.id)
            ? ids.filter((id) => !groupIds.includes(id))
            : [...ids, ...groupIds]
          : ids.includes(layer.id)
            ? ids
            : groupIds;
      choose(targets);
      if (layer.locked || !targets.includes(layer.id)) return;
    }
    const g: Gesture = {
      pointerId: e.pointerId,
      tapText: action === "move" && layer && !isArt(layer) && !e.shiftKey && targets.length === 1
        && e.target === e.currentTarget ? layer : undefined,
      x: e.clientX,
      y: e.clientY,
      box,
      layer,
      action,
      ids: targets,
      points: [],
      start: draft,
      scroll: [stage.current!.scrollLeft, stage.current!.scrollTop],
    };
    if (action === "ink") g.points.push(point(e, g));
    gesture.current = g;
    surface.current!.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent) {
    const g = gesture.current;
    if (!g || g.pointerId !== e.pointerId) return;
    const dx = e.clientX - g.x,
      dy = e.clientY - g.y;
    if (g.tapText) {
      if (Math.hypot(dx, dy) < 5) return;
      g.tapText = undefined;
    }
    if (g.action === "pan") {
      stage.current!.scrollTo(g.scroll[0] - dx, g.scroll[1] - dy);
      return;
    }
    if (g.action === "ink") {
      if (g.points.length >= 512) return;
      g.points.push(point(e, g));
      setWorking({ ...draft, layers: [...draft.layers, inkStroke(g.points, face, ink, weight)] });
      return;
    }
    const l = g.layer!;
    let x = (dx * 100) / g.box.width,
      y = (dy * 100) / g.box.height;
    if (g.action === "move" && snap && !e.altKey) {
      const others = layers.filter((item) => !g.ids.includes(item.id));
      const sx = snapDelta(l.x + x, l.width, others, "x", grid),
        sy = snapDelta(l.y + y, l.height, others, "y", grid);
      x += sx.delta;
      y += sy.delta;
      setGuides({ x: sx.guide, y: sy.guide });
    }
    setWorking(
      changeLayers(g.start, g.ids, (item) => {
        if (item.locked) return {};
        if (g.action === "size")
          return {
            width: item.width + x,
            height: item.height + (e.shiftKey ? (x * item.height) / item.width : y),
          };
        if (g.action === "rotate") {
          const cx = g.box.left + ((l.x + l.width / 2) * g.box.width) / 100,
            cy = g.box.top + ((l.y + l.height / 2) * g.box.height) / 100;
          const angle =
            (item.rotation || 0) +
            ((Math.atan2(e.clientY - cy, e.clientX - cx) - Math.atan2(g.y - cy, g.x - cx)) * 180) / Math.PI;
          return { rotation: (((e.shiftKey ? Math.round(angle / 15) * 15 : angle) + 540) % 360) - 180 };
        }
        return { x: item.x + x, y: item.y + y };
      }),
    );
  }
  function finish(cancel = false, pointerId?: number) {
    const g = gesture.current;
    if (!g || (pointerId !== undefined && pointerId !== g.pointerId)) return;
    if (!cancel && g.tapText) typeOnCanvas(g.tapText);
    else if (!cancel && working) {
      if (g.action === "ink") {
        add([working.layers.at(-1)!]);
        setPen(true);
        select([]);
      } else edit(working);
    }
    gesture.current = null;
    setWorking(undefined);
    setGuides({});
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      const mod = e.ctrlKey || e.metaKey,
        k = e.key.toLowerCase();
      if (mod && k === "s") {
        e.preventDefault();
        void save();
        return;
      }
      if ((e.target as Element)?.closest("input,textarea,select,[contenteditable]")) return;
      if (k === "escape") {
        setProof(false);
        choose([]);
        finish(true);
        return;
      }
      if (proof || busy) return;
      if (k === " ") {
        e.preventDefault();
        pan.current = true;
        return;
      }
      if (mod && ["z", "y", "d", "c", "v", "g", "a"].includes(k)) {
        e.preventDefault();
        if (k === "z" || k === "y") travel(k === "y" || e.shiftKey);
        if (k === "d") duplicate(selected);
        if (k === "g") group();
        if (k === "c") {
          if (e.altKey) setSample(single);
          else clip.current = selected;
        }
        if (k === "v") {
          if (e.altKey) pasteAppearance();
          else duplicate(clip.current);
        }
        if (k === "a") choose(layers.filter((l) => !l.locked && !l.hidden).map((l) => l.id));
      } else if (k === "delete" || k === "backspace") {
        e.preventDefault();
        remove();
      } else if (k.startsWith("arrow") && movable.length) {
        e.preventDefault();
        const s = e.shiftKey ? 1 : 0.1;
        edit(
          changeLayers(
            draft,
            movable.map((l) => l.id),
            (l) => ({
              x: l.x + (k === "arrowright" ? s : k === "arrowleft" ? -s : 0),
              y: l.y + (k === "arrowdown" ? s : k === "arrowup" ? -s : 0),
            }),
          ),
          true,
        );
      }
    }
    const release = () => {
      pan.current = false;
    };
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", release);
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", release);
      window.removeEventListener("beforeunload", warn);
    };
  });
  useEffect(() => {
    if (!proof) return;
    const timer = setTimeout(() => {
      const nodes = surface.current?.querySelectorAll<HTMLElement>(".design-text-layer") || [];
      setOverflows(
        [...nodes]
          .filter((n) => n.scrollHeight > n.clientHeight + 1 || n.scrollWidth > n.clientWidth + 1)
          .map((n) => n.dataset.layerId || "Text"),
      );
    }, 500);
    return () => clearTimeout(timer);
  }, [proof, proofWidth, face, tool]);
  const size =
    proof && proofWidth !== "Fit"
      ? proofWidth + "px"
      : `calc(var(--artboard-width) * ${proof ? 1 : zoom})`;
  return (
    <div className={"ds-work" + (proof ? " is-proof" : "")} data-panel={proof ? "Canvas" : panel}>
      <header className="ds-top">
        <button onClick={back}>{project.canReview ? "← Review" : "← Library"}</button>
        <input
          aria-label="Design name"
          className="ds-title"
          value={draft.name}
          maxLength={90}
          onChange={(e) => edit({ ...draft, name: e.target.value }, true)}
        />
        <span className="ds-save" role="status">
          {uploading
            ? "Uploading…"
            : saving
              ? "Saving…"
              : dirty
                ? "Unsaved changes"
                : "Saved · r" + project.revision}
        </span>
        <button aria-label="Undo" title="Undo" disabled={!before.length} onClick={() => travel()}>
          ↶
        </button>
        <button aria-label="Redo" title="Redo" disabled={!after.length} onClick={() => travel(true)}>
          ↷
        </button>
        <button
          aria-pressed={proof}
          onClick={() => {
            setProof(!proof);
            setTool("canvas");
          }}
        >
          {proof ? "Exit proof" : "Proof"}
        </button>
        <UploadGuide initial={proof ? "Final checks" : "Text & photos"} />
        <button disabled={busy} onClick={() => void save()}>
          {project.canReview ? "Save edits" : "Save draft"}
        </button>
        <button className="ds-primary" disabled={busy} onClick={() => void save(true)}>
          {project.canReview ? "Save and return to review" : "Submit for review"}
        </button>
      </header>
      {reviewEnabled && <ReviewNotes id={project.id} revision={project.revision} compact />}
      {!proof && (
        <nav className="ds-small" aria-label="Studio panels">
          {["Canvas", "Layers", "Inspector"].map((name) => (
            <button key={name} aria-pressed={panel === name} onClick={() => setPanel(name)}>
              {name}
            </button>
          ))}
        </nav>
      )}
      <div className="ds-tools">
        {proof ? (
          <>
            {["Fit", "320", "390", "600"].map((w) => (
              <button key={w} aria-pressed={proofWidth === w} onClick={() => setProofWidth(w)}>
                {w}
                {w !== "Fit" && " px"}
              </button>
            ))}
            {tool === "canvas" && (
              <span>
                {overflows.length
                  ? "Check text fit · " + overflows.join(", ")
                  : "No text overflow detected on this face"}
              </span>
            )}
          </>
        ) : (
          <>
            <button aria-pressed={!pen} onClick={() => setPen(false)}>
              ↖ Select
            </button>
            <button onClick={insertText}>T　Text</button>
            <button
              aria-pressed={pen}
              onClick={() => {
                choose([]);
                setPen(!pen);
              }}
            >
              ✎ Draw
            </button>
            <input
              hidden
              type="file"
              ref={file}
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                void upload(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <button disabled={busy} onClick={() => file.current?.click()}>
              ↑ Upload
            </button>
            <span className="ds-separator" />
            {shapes
              .filter((s) => s !== "ink" && s !== "image")
              .map((s) => (
                <button
                  key={s}
                  title={"Add " + s}
                  aria-label={"Add " + s}
                  className="ds-symbol"
                  onClick={() => add([art(s, face, ink)])}
                >
                  {symbols[s]}
                </button>
              ))}
            <span className="ds-separator" />
            <button aria-pressed={grid} onClick={() => setGrid(!grid)}>
              Grid
            </button>
            <button aria-pressed={safe} onClick={() => setSafe(!safe)}>
              Margins
            </button>
            <button aria-pressed={snap} onClick={() => setSnap(!snap)}>
              Snap
            </button>
          </>
        )}
      </div>
      <div className="ds-body">
        {!proof && (
          <aside className="ds-rail">
            <h3>Artboards</h3>
            {card ? (
              <div className="ds-pair">
                {panelNames.map((name) => (
                  <button
                    key={name}
                    aria-pressed={face === name && tool === "canvas"}
                    onClick={() => {
                      setFace(name);
                      choose([]);
                    }}
                  >
                    {panelLabels[name]}
                  </button>
                ))}
              </div>
            ) : (
              <p>{collections[draft.kind]}</p>
            )}
            <h3>Layers · {layers.length}</h3>
            <div className="ds-stack">
              {layers
                .slice()
                .reverse()
                .map((l) => (
                  <div
                    key={l.id}
                    data-current={ids.includes(l.id)}
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData("text/plain", l.id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const id = e.dataTransfer.getData("text/plain");
                      if (layers.some((l) => l.id === id)) reorder(id, layers.indexOf(l));
                    }}
                  >
                    <button
                      onClick={(e) => {
                        if (e.shiftKey)
                          choose(ids.includes(l.id) ? ids.filter((id) => id !== l.id) : [...ids, l.id]);
                        else if (isArt(l) && l.group && !e.altKey)
                          choose(layers.filter((a) => isArt(a) && a.group === l.group).map((a) => a.id));
                        else choose([l.id]);
                      }}
                    >
                      <span>{isArt(l) ? (l.group ? "❖" : symbols[l.shape]) : "T"}</span>
                      {label(l)}
                    </button>
                    <button
                      aria-label={(l.hidden ? "Show " : "Hide ") + label(l)}
                      disabled={required(l.id)}
                      onClick={() => patch({ hidden: !l.hidden }, [l.id], false)}
                    >
                      {l.hidden ? "○" : "◉"}
                    </button>
                    <button
                      aria-label={(l.locked ? "Unlock " : "Lock ") + label(l)}
                      disabled={required(l.id)}
                      onClick={() => patch({ locked: !l.locked }, [l.id], false)}
                    >
                      {l.locked ? "▣" : "□"}
                    </button>
                  </div>
                ))}
            </div>
            <p>
              Drag to reorder. Shift-click to select multiple layers. Alt-click a grouped layer here to edit
              it alone.
            </p>
            <h3>Document colors</h3>
            <div className="ds-swatches">
              {colors.map((color) => (
                <button
                  key={color}
                  title={color}
                  aria-label={"Apply " + color}
                  disabled={
                    busy || (!!selected.length && !movable.some((l) => !isArt(l) || l.shape !== "image"))
                  }
                  style={{ backgroundColor: color }}
                  onClick={() => recolor(color)}
                />
              ))}
            </div>
            <h3>Layer styles</h3>
            <div className="ds-pair">
              <button title="Ctrl / Cmd + Alt + C" disabled={!single} onClick={() => setSample(single)}>
                Copy style
              </button>
              <button title="Ctrl / Cmd + Alt + V" disabled={!canPaste} onClick={pasteAppearance}>
                Paste style
              </button>
            </div>
            <p>
              {sample
                ? "Copied " + styleFamily(sample) + " style from " + label(sample) + "."
                : "Copy effects, colors or typography between layers of the same type."}
            </p>
            {project.feedback && (
              <div className="ds-feedback">
                <b>Owner notes</b>
                <p>{project.feedback}</p>
              </div>
            )}
          </aside>
        )}
        <section className="ds-center">
          <div
            ref={stage}
            className="ds-stage"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (!proof) void upload(e.dataTransfer.files[0]);
            }}
          >
            <div style={{ width: size }} className="ds-artboard">
              {!proof && (
                <>
                  <div className="ds-ruler">
                    {Array.from({ length: 11 }, (_, i) => (
                      <span key={i}>{i * 10}</span>
                    ))}
                  </div>
                  <div className="ds-ruler vertical">
                    {Array.from({ length: 15 }, (_, i) => (
                      <span key={i}>{i * 10}</span>
                    ))}
                  </div>
                </>
              )}
              <div
                ref={surface}
                className="ds-surface"
                data-draw={pen}
                onPointerDown={(e) => begin(e)}
                onPointerMove={move}
                onPointerUp={(e) => finish(false, e.pointerId)}
                onPointerCancel={(e) => finish(true, e.pointerId)}
                onLostPointerCapture={(e) => finish(true, e.pointerId)}
              >
                {tool === "envelope" && draft.design.envelope ? (
                  <EnvelopeFace envelope={draft.design.envelope} recipient="Jordan" sender="Alex" preview />
                ) : (
                  <div inert={!typing}>
                    <DesignCanvas
                      key={proof ? "proof" : "edit"}
                      still={!proof}
                      animate={proof}
                      value={live.design}
                      studioEdit={typing && {
                        id: typing.block.id,
                        original: typing.block.text,
                        height: typing.block.height,
                        finish: () => setTyping(undefined),
                      }}
                      onText={(id, text, _height, history) => {
                        if (!typing || typing.block.id !== id) return;
                        if (history === "cancel") {
                          // Escape must restore the approved print and the redo stack too.
                          setDraft(typing.start);
                          setBefore(typing.before);
                          setAfter(typing.after);
                        } else {
                          edit(changeLayers(draft, [id], () => ({ text })), history === "continue" ? "typing" : false);
                        }
                      }}
                      proof={working ? dropStalePrint(draft, working).layers : live.layers}
                      face={card ? face : undefined}
                    />
                  </div>
                )}
                {!proof && (
                  <>
                    {grid && <i className="ds-gridlines" />}
                    {safe && <i className="ds-margins" />}
                    {guides.x !== undefined && <i className="ds-snap-x" style={{ left: guides.x + "%" }} />}
                    {guides.y !== undefined && <i className="ds-snap-y" style={{ top: guides.y + "%" }} />}
                    {!pen &&
                      layers
                        .filter((l) => !l.hidden)
                        .map((l) => (
                          <div
                            key={l.id}
                            className="ds-hit"
                            data-layer-id={l.id}
                            data-typing={typing?.block.id === l.id}
                            role={!isArt(l) && !l.locked ? "button" : undefined}
                            tabIndex={!isArt(l) && !l.locked ? 0 : undefined}
                            aria-label={!isArt(l) && !l.locked ? "Edit " + label(l) : undefined}
                            title={isArt(l) ? "Drag to move" : "Click to type or drag to move"}
                            onClick={(e) => {
                              if (!e.detail && !isArt(l)) typeOnCanvas(l);
                            }}
                            onKeyDown={(e) => {
                              if (isArt(l) || !["Enter", "F2", " "].includes(e.key)) return;
                              e.preventDefault();
                              e.stopPropagation();
                              typeOnCanvas(l);
                            }}
                            data-active={ids.includes(l.id)}
                            style={{
                              left: l.x + "%",
                              top: l.y + "%",
                              width: l.width + "%",
                              height: l.height + "%",
                              rotate: (l.rotation || 0) + "deg",
                              zIndex: l.order ?? 50,
                              pointerEvents: l.locked ? "none" : undefined,
                            }}
                            onPointerDown={(e) => begin(e, l)}
                          >
                            {single?.id === l.id && !l.locked && (
                              <>
                                {!isArt(l) && <span className="ds-move" title="Drag to move text" />}
                                <span className="ds-corner" onPointerDown={(e) => begin(e, l, "size")} />
                                <span className="ds-rotate" onPointerDown={(e) => begin(e, l, "rotate")} />
                              </>
                            )}
                          </div>
                        ))}
                  </>
                )}
              </div>
            </div>
          </div>
          <footer className="ds-footer">
            {card && (
              <div className="ds-inline">
                {panelNames.map((name) => (
                  <button
                    key={name}
                    aria-pressed={face === name && tool === "canvas"}
                    onClick={() => {
                      setFace(name);
                      choose([]);
                    }}
                  >
                    {panelLabels[name]}
                  </button>
                ))}
                {proof && (
                  <button aria-pressed={tool === "envelope"} onClick={() => setTool("envelope")}>
                    Envelope
                  </button>
                )}
              </div>
            )}
            {!proof && (
              <div className="ds-inline">
                <button aria-label="Zoom out" onClick={() => setZoom(Math.max(0.4, round(zoom - 0.2)))}>
                  −
                </button>
                <button title="Fit canvas" onClick={() => setZoom(1)}>
                  {Math.round(zoom * 100)}%
                </button>
                <button aria-label="Zoom in" onClick={() => setZoom(Math.min(4, round(zoom + 0.2)))}>
                  ＋
                </button>
              </div>
            )}
          </footer>
        </section>
        {!proof && (
          <aside className="ds-rail ds-inspector">
            <nav>
              {["Design", "Paper", "Listing"].map((t) => (
                <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
                  {t}
                </button>
              ))}
            </nav>
            <fieldset disabled={busy}>
              {tab === "Listing" ? (
                <Publishing draft={draft} edit={(d) => edit(d, true)}
                  collectionScopes={collectionScopes?.filter(kind => !project.original && canUseCollection(draft, kind))}
                  original={!!project.original}
                  live={!!project.live_id && !project.archived}
                  collectionChanged={draft.kind !== project.kind}
                  onCollection={selectCollection} />
              ) : tab === "Paper" ? (
                <Paper draft={draft} face={face} edit={edit} />
              ) : pen ? (
                <>
                  <h3>Freehand</h3>
                  <Color name="Ink" value={ink} onChange={setInk} />
                  <label>
                    Line weight · {weight}
                    <input
                      type="range"
                      min=".25"
                      max="12"
                      step=".25"
                      value={weight}
                      onChange={(e) => setWeight(+e.target.value)}
                    />
                  </label>
                  <button onClick={() => setPen(false)}>Done drawing</button>
                </>
              ) : !selected.length ? (
                <>
                  <h3>{panelLabels[face]}</h3>
                  <p>Click text to type. Drag a layer to move it, or drop an image on the canvas.</p>
                  <Color name="New shape color" value={ink} onChange={setInk} />
                  <Paper draft={draft} face={face} edit={edit} />
                </>
              ) : (
                <>
                  <h3>{single ? label(single) : selected.length + " layers selected"}</h3>
                  <div className="ds-pair">
                    <button onClick={() => duplicate(selected)}>Duplicate</button>
                    <button disabled={!canRemove} onClick={remove}>
                      Delete
                    </button>
                    {single && (
                      <>
                        <button
                          disabled={single.locked}
                          onClick={() => reorder(single.id, layers.length - 1)}
                        >
                          To front
                        </button>
                        <button disabled={single.locked} onClick={() => reorder(single.id, 0)}>
                          To back
                        </button>
                      </>
                    )}
                  </div>
                  {selected.every(isArt) && selected.length > 1 && (
                    <button disabled={movable.length !== selected.length} onClick={group}>
                      {selected.every((l) => l.group) ? "Ungroup" : "Group"}
                    </button>
                  )}
                  <div className="ds-align">
                    {bar.map((name, i) => (
                      <button
                        key={name}
                        disabled={!movable.length || (i % 4 === 3 && movable.length < 3)}
                        onClick={() =>
                          edit(aligned(draft, movable, i < 4 ? "x" : "y", [0, 0.5, 1, 2][i % 4]))
                        }
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                  {single && isArt(single) && single.shape === "image" && !single.locked && (
                    <>
                      <input
                        hidden
                        ref={replacement}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => {
                          void upload(e.target.files?.[0], single.id);
                          e.target.value = "";
                        }}
                      />
                      {!single.sequence && <label className="ds-check">
                        <input type="checkbox" checked={!!single.customerPhoto}
                          onChange={e => patch({customerPhoto:e.target.checked})} />
                        Customers can edit or delete this photo
                      </label>}
                      <button onClick={() => replacement.current?.click()}>Replace photo</button>
                    </>
                  )}
                  {single &&
                    (single.locked ? (
                      <button onClick={() => patch({ locked: false })}>Unlock layer</button>
                    ) : (
                      <Inspector draft={draft} layer={single} patch={patch} />
                    ))}
                </>
              )}
            </fieldset>
          </aside>
        )}
      </div>
      {error && (
        <div className="ds-error" role="alert">
          {error}
          <button onClick={() => setError("")}>Dismiss</button>
        </div>
      )}
    </div>
  );
}
