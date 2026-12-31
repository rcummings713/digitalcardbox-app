import { EditionArt, useEdition } from "./EditionArt";
import { useArtworkPlayback } from "./useArtworkPlayback";
import { PrintedLinesInput, printedLines } from "./PrintedLines";
import { printedAreas } from "../modules/design/print";
import type { Artwork } from "../modules/design/artist";
import { LayerHandles } from "./LayerHandles";
import { SelectionTools, textAppearance, photoAppearance } from "./SelectionTools";
import type { TextStyle } from "./SelectionTools";
import { StudioIcon } from "./StudioIcons";
import { SiteBrand } from "./HomeArtwork";
import { StudioFooter, StudioPages, TemplatePanel } from "./StudioNavigation";
import { findCardConcept } from "../modules/media/card-concepts";
import { cardBlockLimit } from "../modules/limits";
import { TemplateFavorite } from "./TemplateFavorite";
import { CardInteriorArt } from "./CardInteriorArt";
import { fontFamily, fontGroups } from "../modules/design/fonts";
import { contrastRatio } from "../modules/design/contrast";
import { DesignLayer } from "./DesignLayer";
import type { DecorationEditing } from "./PanelDecor";
import { CardColophon } from "./CardSuite";
import { DesignLayers, layerArrangement } from "./DesignLayers";
import { DesignElements } from "./DesignElements";
import { designPanel, withPanel, foldCard, pageTextures, panelLabels, panelNames, paperFinish, textPanel } from "../modules/design/folded-card";
import type { PanelName } from "../modules/design/folded-card";
import { CardViewer } from "./CardViewer";
import { EnvelopeOptions } from "./EnvelopeOptions";
import { EnvelopeFace } from "./EnvelopeFace";
import { FieldLimit } from "./FieldLimit";
import { PanelDecor } from "./PanelDecor";
import { DesignImages } from "./DesignImages";
import { useStore } from "./state";
import { TemplateCredit } from "./TemplateCredit";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, PointerEvent, ReactNode } from "react";
import {
  createDesign, importedType, styleBlock,
  photoAsset, templatePhoto, maxDesignImages,
  palettes,
  motionChoices,
  motionSpeeds,
  withDesignGif,
} from "../modules/design/contracts";
import type {
  DesignBlock,
  DesignImage,
  DesignDocument,
  DesignMotion,
  MotionSpeed,
} from "../modules/design/contracts";
import { findGif, templates } from "../modules/media/catalog";
import { LetteringAccent, TemplateArt } from "./TemplateArt";
import { readableFoil } from "../modules/design/lettering";
import { GifCredit } from "./GifCredit";
import { useReducedMotion } from "./KeepsakeCard";
export { readDesignDraft } from "../modules/design/drafts";

export function designArtworkUrl(
  value: DesignDocument,
  guestToken?: string,
  hosted = false,
) {
  if (!value.artId) return undefined;
  return guestToken
    ? `/api/invitations/${encodeURIComponent(guestToken)}/studio-art/${value.artId}`
    : hosted
      ? `/api/host/studio-art/${value.artId}`
      : `/api/studio/art/${value.artId}`;
}

function fitsCardMessage(layer: HTMLElement, block: DesignBlock, text: string) {
  const canvas = layer.closest<HTMLElement>(".design-canvas");
  if (!canvas?.clientWidth) return true;
  // Test against the same card proportions at a fixed width so switching
  // devices or opening the inspector cannot change how much a card can hold.
  const scale = 400 / canvas.clientWidth;
  const styles = getComputedStyle(layer);
  const probe = document.createElement("p");
  Object.assign(probe.style, {
    position: "absolute",
    visibility: "hidden",
    pointerEvents: "none",
    margin: "0",
    width: `${layer.clientWidth * scale}px`,
    height: `${layer.clientHeight * scale}px`,
    overflowWrap: "anywhere",
    whiteSpace: "pre-wrap",
    fontFamily: styles.fontFamily,
    fontWeight: styles.fontWeight,
    fontStyle: styles.fontStyle,
    lineHeight: String(Number.parseFloat(styles.lineHeight) / Number.parseFloat(styles.fontSize) || 1.35),
    fontSize: `${Math.min(block.size, Math.max(4, block.size * .52))}px`,
  });
  probe.textContent = text;
  canvas.append(probe);
  const fits = probe.scrollHeight <= probe.clientHeight + 1 && probe.scrollWidth <= probe.clientWidth + 1;
  probe.remove();
  return fits;
}

export function DesignCanvas({
  proof,
  studioEdit,
  value,
  selected,
  onSelect,
  onMove,
  onText,
  animate = false,
  artUrl,
  label,
  fitMessage = false,
  onImageSelect,
  selectedImage,
  onImageMove,
  decorationEditing,
  fallbackArtUrl,
  face, noteOverride, sender, sentAt, motionPreview, still = false, thumbnail = false,
}: {
  value: DesignDocument;
  proof?: Artwork[];
  studioEdit?: { id: string; original: string; height: number; finish: () => void };
  selected?: string;
  onSelect?: (id: string) => void;
  onMove?: (block: DesignBlock) => void;
  onText?: (id: string, text: string, height?: number, history?: "start" | "continue" | "cancel") => void;
  animate?: boolean;
  artUrl?: string;
  label?: string;
  fitMessage?: boolean;
  onImageSelect?: (id: string) => void;
  selectedImage?: string;
  onImageMove?: (image: DesignImage) => void;
  decorationEditing?: DecorationEditing;
  fallbackArtUrl?: string;
  face?: PanelName;
  still?: boolean;
  thumbnail?: boolean;
  noteOverride?: string;
  sender?: string;
  sentAt?: string;
  motionPreview?: { sequence: number; effect?: DesignMotion; item?: string };
}) {
  const frame = useRef<HTMLDivElement>(null),
    reduced = useReducedMotion();
  const card = face && value.kind === "card" ? foldCard(value) : null;
  const faceBlocks = card && face ? card.blocks.filter(block => textPanel(block) === face) : value.blocks;
  const isCover = !face || face === "front";
  const faceImages = (value.images || []).filter(image => !face || (image.panel ?? "front") === face);
  const panel = card && face ? card.pages[face] : value.elements ? designPanel(value, "front") : value.pages?.front;
  const layerCount = Math.max(faceBlocks.length, faceImages.length, panel?.elements.length ?? 0);
  const note = value.kind === "card" ? value.blocks.find(block => block.id === "message")?.text || "" : "";
  const [needsInside, setNeedsInside] = useState(false);
  const [overflowing, setOverflowing] = useState(false);
  const [messageFull, setMessageFull] = useState(false);
  const [localEdit, setEditing] = useState<{ id: string; original: string; height: number } | null>(null);
  const editing = studioEdit ?? localEdit;
  const editingLayer = editing?.id;
  const longNote = note.length > 180;
  const inside = !face && value.kind === "card" && fitMessage && (longNote || needsInside);
  useEffect(() => {
    const canvas = frame.current;
    if (!canvas) return;
    let active = true;
    const resize = () => {
      if (!active || !canvas.clientWidth) return;
      let messageOverflow = false;
      let editOverflow = false;
      for (const element of canvas.querySelectorAll<HTMLElement>(":is(button,p).design-text-layer, [data-studio-print] .design-inline-input")) {
        element.style.removeProperty("--tuned-size");
        let size = Number.parseFloat(getComputedStyle(element).fontSize);
        const overflows = () => element.scrollHeight > element.clientHeight + 1 || element.scrollWidth > element.clientWidth + 1;
        // Event names and addresses can fill several lines even in a small gallery tile.
        // Keep all the lettering inside its block without changing editable type sizes.
        const stationeryPreview = thumbnail && value.kind === "invitation" &&
          (element.dataset.layerId === "title" || element.dataset.layerId === "details");
        const minimumSize = stationeryPreview ? 1
          : !face && fitMessage && element.dataset.layerId === "message" ? 14 : Math.max(4, size * .52);
        const min = Math.min(size, minimumSize);
        while (size > min && overflows()) {
          size = Math.max(min, size - .5);
          element.style.setProperty("--tuned-size", `${size}px`);
        }
        const overflow = overflows();
        if (element.tagName === "BUTTON") {
          const showWarning = element.dataset.placeholder !== "true" && overflow;
          element.toggleAttribute("data-overflow", showWarning);
          editOverflow ||= showWarning;
        }
        if (element.dataset.layerId === "message") messageOverflow = overflow;
      }
      setOverflowing(editOverflow);
      setNeedsInside(messageOverflow);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    void document.fonts.ready.then(resize);
    return () => { active = false; observer.disconnect(); };
  }, [value, noteOverride, sender, face, fitMessage, motionPreview, editingLayer, thumbnail]);
  const drag = useRef<{
    block: DesignBlock;
    x: number;
    y: number;
    next?: DesignBlock;
    moved?: boolean;
  } | null>(null);
  const suppressClick = useRef(false);
  const selectOnly = useRef(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const typing = useRef(false);
  const placement = useRef<[number, number] | null>(null);
  const touchedDefaults = useRef(new Set<string>());
  const [moving, setMoving] = useState<DesignBlock | null>(null);
  const [failedArtwork, setFailedArtwork] = useState<string[]>([]),
    [motionPlaying, setMotionPlaying] = useState(animate && !still && !reduced),
    [replay, setReplay] = useState(0);
  const [speed, setSpeed] = useState<MotionSpeed>(value.motionSpeed || "standard");
  const timing = motionSpeeds[speed];
  useEffect(() => setSpeed(value.motionSpeed || "standard"), [value.motionSpeed]);
  const template = templates.find((item) => item.id === value.template)!;
  const imported = "artwork" in template;
  const concept = value.kind === "card" ? findCardConcept(value.template) : undefined;
  const finishDescription = concept && "finish" in concept ? concept.finish.toLowerCase() : "";
  const foil = finishDescription.includes("foil") ? /rose.gold|silver|copper|red|green|blue/.exec(finishDescription)?.[0].replace(" ", "-") ?? "gold" : undefined;
  const relief = /deboss|emboss/.exec(finishDescription)?.[0];
  const glitter = finishDescription.includes("glitter");
  const palette =
      imported && value.palette === template.palette
        ? {
            ...palettes[value.palette],
            paper: template.paper,
            ink: template.ink,
            accent: template.accent,
          }
        : palettes[value.palette],
    gif = findGif(value.gif),
    isEditable = !!onSelect;
  const editionForPlayback = useEdition(value.edition);
  const layers = proof || editionForPlayback?.layers;
  const printLayer = isCover ? layers?.find(l => l.originalPrint && !l.hidden) : undefined;
  const print = printLayer?.originalPrint;
  const studioPrint = isCover && value.template === "blank" && !!(value.edition || proof);
  // Show the repaired poster behind live type, even before the first keystroke.
  const originals = studioEdit ? [] : proof ? print?.areas ?? [] : printedAreas(
    printLayer, value, editionForPlayback, editingLayer || moving?.id || selectedImage, noteOverride,
  );
  const intact = !!print && originals.length === print.areas.length;
  const track = layers?.find(l => l.panel === (face || "front") && !l.hidden && l.sequence)?.sequence;
  const sequence = useMemo(() => intact && track && print
    ? { ...track, frames: print.frames, sheets: print.sheets }
    : track, [track, intact, print]);
  const { index: playback, video } = useArtworkPlayback(
    sequence, value.edition, !!proof, !still && !reduced && !isEditable && motionPlaying, thumbnail,
  );
  // A streaming clip needs its first decoded frame before it can replace the poster.
  const indexInSequence = playback === -1 ? (video ? undefined : 0) : playback;
  const areas = intact || indexInSequence === undefined ? originals : [];
  const printed = (id: string) => areas.some(a => a.id === id);
  const covered = sequence && indexInSequence !== undefined &&
    indexInSequence * sequence.duration / sequence.frames < sequence.reveal;
  // Tall envelope movies and stationery share a 5:7 editing sheet. Hide the
  // unused paper in previews only if it contains no added customer artwork.
  const trim = intact && printLayer && !isEditable &&
    (value.kind === "invitation" || track?.envelopeReveal) &&
    printLayer.rotation === 0 && printLayer.fit === "contain" &&
    layers?.filter(l => !l.hidden && !l.customerPhoto).length === 1 &&
    faceBlocks.every(b => !b.text.trim() || printed(b.id)) &&
    faceImages.every(i => printed(i.id)) && !panel?.elements.length &&
    !artUrl && !value.gif && value.background === editionForPlayback?.design.background &&
    printLayer.x >= 0 && printLayer.y >= 0 && printLayer.height === 100 &&
    Math.abs(2 * printLayer.x + printLayer.width - 100) < 0.01;
  const hasMotion = !!(sequence ||
    (value.motion && value.motion !== "none") ||
    (value.artworkMotion && value.artworkMotion !== "none") ||
    value.blocks.some((b) => b.motion && b.motion !== "none") ||
    faceImages.some(item => item.motion && item.motion !== "none") ||
    value.elements?.some(item => item.motion && item.motion !== "none") ||
    (card && face && card.pages[face].elements.some(item => item.motion && item.motion !== "none"))
  );
  useEffect(() => {
    if (!hasMotion || isEditable || reduced || still) {
      setMotionPlaying(false);
      return;
    }
    setMotionPlaying(true);
  }, [hasMotion, isEditable, reduced, replay, still, sequence]);
  useEffect(() => {
    if (!motionPlaying) return;
    // Keep the native text and poster tied to actual playback on slow links.
    if (sequence) {
      if (playback === undefined) setMotionPlaying(false);
      return;
    }
    const timer = setTimeout(
      () => thumbnail ? setReplay(r=>r+1) : setMotionPlaying(false),
      timing.duration + Math.max(0, layerCount - 1) * timing.stagger + 150,
    );
    return () => clearTimeout(timer);
  }, [motionPlaying, replay, timing, layerCount, sequence, playback, thumbnail]);
  function motionStyle(
    preset: DesignMotion | undefined,
    index = 0,
    item?: string,
  ): CSSProperties {
    const previewing = isEditable && motionPreview && (!motionPreview.item || motionPreview.item === item);
    const choice = (previewing && motionPreview.effect) || preset || value.motion || "none";
    return !reduced && (motionPlaying || previewing) && choice !== "none"
      ? {
          animationName: `dcb-motion-${choice === "stagger" ? "rise" : choice}`,
          animationDuration: `${timing.duration}ms`,
          animationTimingFunction: "ease-in-out",
          animationFillMode: "both",
          animationDelay: `${value.motion === "stagger" || choice === "stagger" ? index * timing.stagger : 0}ms`,
        }
      : {};
  }
  function start(
    event: PointerEvent<HTMLElement>,
    block: DesignBlock,
  ) {
    if (!onMove || event.button !== 0) return;
    selectOnly.current = event.pointerType === "touch" && selected !== block.id;
    onSelect?.(block.id);
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { block, x: event.clientX, y: event.clientY };
  }
  function move(event: PointerEvent<HTMLElement>) {
    const current = drag.current,
      box = frame.current?.getBoundingClientRect();
    if (!current || !box) return;
    const dx = event.clientX - current.x,
      dy = event.clientY - current.y;
    current.moved = Math.hypot(dx, dy) > 3;
    const round = (v: number) => Math.round(v * 10) / 10;
    const b = current.block;
    const next = {
      ...b,
      x: round(Math.max(3, Math.min(97 - b.width, b.x + (dx / box.width) * 100))),
      y: round(Math.max(3, Math.min(97 - b.height, b.y + (dy / box.height) * 100))),
    };
    current.next = next;
    setMoving(next);
  }
  function finish() {
    if (drag.current?.moved && drag.current.next) onMove?.(drag.current.next);
    suppressClick.current = !!drag.current?.moved;
    drag.current = null;
    setMoving(null);
  }
  const [typingHint, setTypingHint] = useState<"touch" | "mouse">();
  const hintSeen = useRef(false);
  const hint = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    const canvas = frame.current;
    const prompt = hint.current;
    if (!editing || !typingHint || !canvas || !prompt) return;

    function positionHint(canvas: HTMLElement, prompt: HTMLElement) {
      const card = canvas.getBoundingClientRect();
      const inset = parseFloat(getComputedStyle(prompt).paddingBlockStart);
      const height = prompt.getBoundingClientRect().height;
      const layers = [...canvas.querySelectorAll(".design-text-layer")]
        .map(layer => layer.getBoundingClientRect())
        .sort((a, b) => a.top - b.top);
      let top = inset;
      const gaps: { from: number; to: number }[] = [];
      for (const layer of layers) {
        const edge = layer.top - card.top - inset;
        if (edge - top >= height) gaps.push({ from: top, to: edge });
        top = Math.max(top, layer.bottom - card.top + inset);
      }
      const bottom = card.height - inset;
      if (bottom - top >= height) gaps.push({ from: top, to: bottom });

      const active = input.current?.getBoundingClientRect();
      const topFirst = active && active.top + active.height / 2 > card.top + card.height / 2;
      const gap = topFirst ? gaps[0] : gaps.at(-1);
      prompt.style.visibility = gap ? "visible" : "hidden";
      if (gap) prompt.style.insetBlockStart = `${topFirst ? gap.from : gap.to - height}px`;
    }

    positionHint(canvas, prompt);
    const observer = new ResizeObserver(() => positionHint(canvas, prompt));
    observer.observe(canvas);
    const timer = window.setTimeout(() => setTypingHint(undefined), 4000);
    return () => { observer.disconnect(); window.clearTimeout(timer); };
  }, [editing?.id, typingHint]);
  function beginEdit(block: DesignBlock, point?: { element: HTMLElement; x: number; y: number }) {
    if (!onText || block.locked) return;
    setMessageFull(false);
    typing.current = false;
    const touch = window.matchMedia("(pointer: coarse)").matches;
    const phone = touch || window.matchMedia("(max-width: 767px)").matches;
    const hintKey = "dcb:typing-hint-seen";
    let showHint = !phone || !hintSeen.current;
    if (phone) {
      try {
        showHint = sessionStorage.getItem(hintKey) !== "yes";
        sessionStorage.setItem(hintKey, "yes");
      } catch {
        // The current canvas can track the hint when browser storage is unavailable.
      }
      hintSeen.current = true;
    }
    setTypingHint(showHint ? (touch ? "touch" : "mouse") : undefined);
    let start = block.text.length;
    if (point) {
      const caret = document.caretPositionFromPoint?.(point.x, point.y);
      const range = caret ? null : document.caretRangeFromPoint?.(point.x, point.y);
      const node = caret?.offsetNode ?? range?.startContainer;
      if (node?.nodeType === Node.TEXT_NODE && point.element.contains(node) && point.element.textContent === block.text) {
        const prefix = document.createRange();
        prefix.selectNodeContents(point.element);
        prefix.setEnd(node, caret?.offset ?? range?.startOffset ?? 0);
        start = prefix.toString().length;
      }
    }
    const seed = createDesign(value.kind, value.occasion, value.template, value.variant).blocks.find(item => item.id === block.id);
    const firstDefault = (["cover-greeting", "heading", "lettering-hook"].includes(block.id)) && seed?.text === block.text && !touchedDefaults.current.has(block.id);
    if (firstDefault) touchedDefaults.current.add(block.id);
    placement.current = firstDefault ? [0, block.text.length] : [start, start];
    onSelect?.(block.id);
    setEditing({ id: block.id, original: block.text, height: block.height });
  }
  useLayoutEffect(() => {
    const field = input.current;
    if (studioEdit) {
      typing.current = false;
      field?.focus({ preventScroll: true });
      field?.select();
      const printed = frame.current?.querySelector(".design-inline-input[contenteditable]");
      if (printed) window.getSelection()?.selectAllChildren(printed);
      return;
    }
    if (!field || !placement.current) return;
    field.focus({ preventScroll: true });
    field.setSelectionRange(...placement.current);
    placement.current = null;
  }, [editing?.id]);
  function finishEdit() {
    if (studioEdit) studioEdit.finish();
    else setEditing(null);
  }
  const privateArtUrl = [artUrl, fallbackArtUrl].find(url => url && !failedArtwork.includes(url));
  const failArtwork = (url: string) => setFailedArtwork(failed => [...failed, url]);
  const selectedBlock = moving || faceBlocks.find((b) => b.id === selected);
  const coverBoxes = face === "front" ? faceBlocks.filter(block => !block.hidden && block.text.trim()) : [];
  const paperParade = value.template === "studio-confetti-v2" && face === "front";
  const sparkles = [[88, 21], [80, 32], [11, 48]].filter(([x, y]) =>
    !coverBoxes.some(block => x >= block.x - 4 && x <= block.x + block.width + 4 &&
      y >= block.y - 3 && y <= block.y + block.height + 3));
  const coverMask = useId();
  const lettering = !!concept && value.blocks.some(block => block.id === "lettering-hook");
  const selectedFinish = paperFinish(panel?.paper);
  const paper = selectedFinish?.color || value.background || palette.paper;
  const ink = selectedFinish && contrastRatio(palette.ink, paper) < 6 ? "#21170f" : palette.ink;
  const stops = foil ? readableFoil(foil, paper) : undefined;
  const artStyle = motionStyle(value.artworkMotion);
  const unfold = "scene" in template && artStyle.animationName &&
    (motionPreview?.effect || value.artworkMotion || value.motion) === "stagger";
  const protectCover = isCover && "key" in template && template.key.endsWith("-scene") && coverBoxes.length > 0;
  return (
    <div className="design-presentation">
      <div
        key={motionPreview?.sequence ?? replay}
        ref={frame}
        className={`design-canvas design-font-${value.font}${imported ? " is-imported" : ""}${"collection" in template ? " is-studio-collection" : ""}${isEditable ? " is-editable" : ""}`}
        role="group"
        data-studio-print={studioPrint || undefined}
        data-design-kind={value.kind}
        data-card-face={face}
        data-lettering={concept?.tier === "lettering" ? "" : undefined}
        data-foil={foil}
        data-relief={relief}
        data-finish={selectedFinish ? panel?.paper : undefined}
        data-trim-paper={trim || undefined}
        data-loading-sequence={playback === -1 || undefined}
        data-cover-playing={covered || undefined}
        data-motion-enabled={!still && !reduced && !isEditable || undefined}
        onPointerMove={foil && face === "front" && !isEditable && (!still || animate) && !reduced ? event => {
          const bounds = event.currentTarget.getBoundingClientRect();
          event.currentTarget.style.setProperty("--foil-light-position", `${Math.round((event.clientX - bounds.left) / bounds.width * 100)}%`);
        } : undefined}
        aria-label={
          label ||
          `${value.variant ? "Save-the-date" : value.kind === "invitation" ? "Invitation" : "Card"} design preview`
        }
        style={
          {
            ...(trim ? { clipPath: "inset(0 " + printLayer.x + "%)" } : {}),
            "--design-paper": paper,
            ...(stops ? { "--foil-dark": stops[0], "--foil-mid": stops[1], "--foil-light": stops[2] } : {}),
            "--design-ink": ink,
            "--design-accent": palette.accent,
            "--design-wash": "collection" in template && template.medium === "painted" && template.palette !== value.palette
              ? palette.paper : "transparent",
          } as CSSProperties
        }
      >
        {isCover && <div
          className="design-artwork-layer"
          data-unfold={unfold || undefined}
          style={unfold ? { "--scene-duration": artStyle.animationDuration } as CSSProperties
            : { ...artStyle, ...(protectCover ? { mask: `url(#${coverMask})` } : {}) }}
        >
          <TemplateArt
            id={value.template}
            eager={label === "Front"}
            thumbnail={thumbnail}
            saveDate={!!value.variant}
            omitAccents={paperParade}
            lettering={lettering}
            accent={palette.accent}
            paper={paper}
            ink={ink}
          />
          <span className="design-colorway-wash" aria-hidden="true" />
          {privateArtUrl && !value.images?.some(image => image.source === "upload") && (
            <img
              className="design-ai-art"
              src={privateArtUrl}
              alt="Personalized stationery artwork"
              onError={() => failArtwork(privateArtUrl)}
            />
          )}
        </div>}
        {glitter && face === "front" && <span className="lettering-sparkles" aria-hidden="true">
          {Array.from({ length: 24 }, (_, index) => <span key={index} style={{ left: `${7 + index * 17 % 88}%`, top: `${8 + index * 29 % 84}%` }}>✦</span>)}
        </span>}
        {protectCover && <svg className="cover-mask" aria-hidden="true"><defs>
          <mask id={coverMask} maskContentUnits="objectBoundingBox">
            <rect width="1" height="1" fill="white" />
            {coverBoxes.map(block => <rect key={block.id} x={(block.x - 1) / 100} y={(block.y - 1) / 100}
              width={(block.width + 2) / 100} height={(block.height + 2) / 100} rx=".027" fill="black" />)}
          </mask>
        </defs></svg>}
        {paperParade && <svg className="cover-sparkles" aria-hidden="true" viewBox="0 0 100 140">
          {sparkles.map(([x, y]) => <path key={x} d="M0-4Q.7-.7 4 0Q.7.7 0 4Q-.7.7-4 0Q-.7-.7 0-4"
            transform={`translate(${x} ${y * 1.4})`} />)}
        </svg>}
        {value.template !== "blank" && face && face !== "front" && face !== "back" && (
          lettering ? face === "insideLeft" && concept && <LetteringAccent id={concept.id} inside />
            : <CardInteriorArt template={value.template} right={face === "insideRight"} paper={palette.paper} />
        )}

        {face === "back" && <div className="canvas-colophon"><CardColophon design={value} sentAt={sentAt} linkHome={!isEditable} /></div>}
        {faceImages.filter(image => !image.hidden).map((image, index) => {
          const src = image.source === "upload" ? privateArtUrl : photoAsset(image.source).url;
          if (!src || failedArtwork.includes(src)) return null;
          const style = {
            left: `${image.x}%`, top: `${image.y}%`,
            width: `${image.width}%`, height: `${image.height}%`, zIndex: image.order ?? 2 + index, transform: `rotate(${image.rotation || 0}deg)`,
            ...motionStyle(image.motion, index, image.id),
          };
          const photo = <img src={src} alt={onImageSelect ? "" : image.alt}
            style={{ opacity: printed(image.id) ? 0 : image.opacity, filter: photoAppearance(image), transform: `scale(${image.flipX ? -1 : 1},${image.flipY ? -1 : 1})`, objectFit: image.fit, objectPosition: `${image.focusX ?? 50}% ${image.focusY ?? 50}%` }} onError={() => failArtwork(src)} />;
          return onImageSelect && onImageMove ? <DesignLayer key={image.id} className="studio-image-layer" minimum={10}
            label={`image: ${image.alt || "uploaded picture"}`} geometry={image} frame={image.frame} style={style} locked={image.locked}
            onSelect={() => onImageSelect(image.id)} selected={selectedImage === image.id}
            onChange={geometry => onImageMove({ ...image, ...geometry })}>{photo}</DesignLayer>
            : <div key={image.id} className="studio-image-layer" data-covered={covered || undefined} data-frame={image.frame} style={style}>{photo}</div>;
        })}
        {(value.edition || proof) && <EditionArt id={value.edition} face={face || "front"} proof={proof} index={indexInSequence} video={video} covered={covered} areas={areas} />}
        {covered && !intact && sequence.labels?.map((label,i) => {
          const block = faceBlocks.find(b => b.id === label.block && !b.hidden);
          if (!block) return null;
          return <span className="edition-cover-label" key={i} style={{
            left:label.x+"%",top:label.y+"%",width:label.width+"%",height:label.height+"%",
            fontFamily:fontFamily(block.font || value.font),color:label.color,
            fontSize:Math.min(label.height, label.width*1.7/Math.max(1,block.text.length))+"cqw",
            fontWeight:block.bold ? 700 : 400, fontStyle:block.italic ? "italic":"normal",
            textTransform:block.uppercase ? "uppercase" : undefined,
            letterSpacing:block.tracking === undefined ? undefined : block.tracking+"em",
          }}>{block.text}</span>;
        })}
        <PanelDecor panel={panel} editing={decorationEditing} motion={motionStyle} />
        {faceBlocks.filter(item => !item.hidden).map((original, index) => {
          const block = moving?.id === original.id ? moving : original;
          const displayText = block.id === "message" ? noteOverride ?? block.text
            : block.id === "signature" && sender && concept && block.text === concept.signoff ? `${block.text}\n${sender}`
            : block.id === "signature" && sender ? /Your name/i.test(block.text) ? block.text.replace(/Your name/gi, sender) : block.text || sender : block.id === "signature" && /Your name/i.test(block.text) ? "" : block.text;
          const style = {
            left: `${block.x}%`,
            top: `${block.y}%`,
            width: `${block.width}%`,
            height: `${block.height}%`,
            fontSize: `var(--tuned-size, ${block.size / 4}cqw)`,
            zIndex: block.order ?? 50 + index,
            textAlign: block.align,
            color: !studioPrint && selectedFinish && contrastRatio(block.color || ink, paper) < 6 ? ink : block.color,
            fontFamily: fontFamily(value.font),
            ...(block.font
              ? {
                  fontFamily:
                    "collection" in template &&
                    value.kind === "invitation" &&
                    block.id === "heading" &&
                    block.font === "sans"
                      ? "var(--font-label)"
                      : fontFamily(block.font),
                }
              : {}),
            fontWeight: block.bold ? 700 : 400,
            fontStyle: block.italic ? "italic" : "normal",
            ...textAppearance(block),
            ...(block.lineStyles ? { lineHeight: `calc(var(--tuned-size, ${block.size/4}cqw) * ${block.leading ?? 1.35})` } : {}),
            ...motionStyle(block.motion, index, block.id),
          } as CSSProperties;
          if (editing?.id === block.id && block.lineStyles) return (
            <PrintedLinesInput key={block.id} block={block} style={style} label={`Type ${block.label} on design`}
              start={placement.current?.[0] ?? block.text.length}
              limit={card ? cardBlockLimit(block.id, textPanel(block) === "front") : 200}
              change={text => {
                onText?.(block.id, text, block.height, typing.current ? "continue" : "start");
                typing.current = true;
              }}
              cancel={() => {
                if (typing.current) onText?.(block.id, editing.original, editing.height, "cancel");
                finishEdit();
              }} finish={finishEdit} />
          );
          return editing?.id === block.id ? (
            <textarea
              key={block.id}
              data-layer-id={block.id}
              data-custom-ink={block.color ? "" : undefined}
              className="design-text-layer design-inline-input"
              style={style}
              aria-label={block.id === "message" && face ? "Your message" : `Type ${block.label} on design`}
              ref={input}
              rows={1}
              maxLength={card ? cardBlockLimit(block.id, textPanel(block) === "front") : 200}
              value={block.text}
              onChange={event => {
                const text = event.target.value;
                const field = event.currentTarget;
                if (!studioEdit && card && block.id === "message" && text.length >= block.text.length && !fitsCardMessage(field, block, text)) {
                  setMessageFull(true);
                  return;
                }
                setMessageFull(false);
                setTypingHint(undefined);
                const canvasHeight = frame.current?.clientHeight || 0;
                const overflow = field.scrollHeight > field.clientHeight + 1;
                const height = !studioEdit && (!card || block.id !== "message") && overflow && canvasHeight
                  ? Math.min(70, 97 - block.y, Math.ceil((field.scrollHeight + 2) / canvasHeight * 100))
                  : block.height;
                onText?.(block.id, text, height, typing.current ? "continue" : "start");
                typing.current = true;
              }}
              onBlur={finishEdit}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.preventDefault();
                  if (typing.current) onText?.(block.id, editing.original, editing.height, "cancel");
                  // Blur before unmount so WebKit also clears the touch typing controls.
                  event.currentTarget.blur();
                }
                if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                  event.preventDefault();
                  event.currentTarget.blur();
                }
              }}
            />
          ) : onSelect ? (
            <button
              type="button"
              className={`design-text-layer${selected === block.id ? " is-selected" : ""}`}
              key={block.id}
              data-layer-id={block.id}
              data-printed={printed(block.id) || undefined}
              data-custom-ink={block.color ? "" : undefined}
              style={style}
              aria-label={`Edit ${block.label}`}
              aria-pressed={selected === block.id}
              onClick={event => {
                if (event.detail && (suppressClick.current || selectOnly.current)) {
                  selectOnly.current = false;
                  suppressClick.current = false;
                  return;
                }
                if (onText && !block.locked) beginEdit(block, event.detail ? { element: event.currentTarget, x: event.clientX, y: event.clientY } : undefined);
                else onSelect(block.id);
              }}
              data-placeholder={!displayText}
              onPointerDown={(event) => { if (!block.locked) start(event, block); }}
              onPointerMove={move}
              onPointerUp={finish}
              onPointerCancel={() => {
                drag.current = null;
                setMoving(null);
              }}
              onKeyDown={(event) => {
                if (event.metaKey || event.ctrlKey || event.altKey) return;
                if (!block.locked && (event.key === "Enter" || event.key === "F2")) {
                  event.preventDefault();
                  beginEdit(block);
                  return;
                }
                const directions: Record<string, [number, number]> = {
                  ArrowLeft: [-1, 0],
                  ArrowRight: [1, 0],
                  ArrowUp: [0, -1],
                  ArrowDown: [0, 1],
                };
                const vector = directions[event.key];
                if (vector && onMove && !block.locked) {
                  event.preventDefault();
                  onMove({
                    ...block,
                    x: Math.max(
                      3,
                      Math.min(97 - block.width, block.x + vector[0]),
                    ),
                    y: Math.max(
                      3,
                      Math.min(97 - block.height, block.y + vector[1]),
                    ),
                  });
                }
              }}
            >
              {displayText ? printedLines(block, displayText) : (block.id === "cover-greeting" ? "Add a title"
                : block.id === "signature" ? "Add a signature"
                  : block.id === "message" && face ? "Write your message" : "Tap to add your words")}
            </button>
          ) : displayText.trim() ? (
            <p
              className="design-text-layer"
              key={block.id}
              data-layer-id={block.id}
              data-custom-ink={block.color ? "" : undefined}
              data-printed={printed(block.id) || undefined}
              style={inside && block.id === "message" ? { ...style, visibility: "hidden" } : style}
              aria-hidden={inside && block.id === "message" ? true : undefined}
            >
              {printedLines(block, displayText)}
            </p>
          ) : null;
        })}
        {gif && isCover && (
          <img
            className="design-gif"
            style={
              "collection" in template && template.composition === "photo-split"
                ? { left: "5%", top: "68%", width: "28%", height: "15%" }
                : "collection" in template &&
                    ["photo-top", "newspaper", "nocturne"].includes(
                      template.composition,
                    )
                  ? { left: "68%", top: "20%", width: "22%", height: "13%" }
                  : undefined
            }
            src={(animate || motionPlaying) && !reduced ? gif.url : gif.poster}
            alt={gif.name}
            width="180"
            height="120"
          />
        )}
        {onMove && selectedBlock && !(studioPrint && editingLayer) && !selectedBlock.locked && !selectedBlock.hidden && (
          <div className="text-grips" style={{ left: selectedBlock.x + "%", top: selectedBlock.y + "%",
            width: selectedBlock.width + "%", height: selectedBlock.height + "%", rotate: (selectedBlock.rotation || 0) + "deg" }}>
            <LayerHandles label={selectedBlock.label} position={selectedBlock} text minimum={studioPrint ? importedType.minHeight : 8} preview={setMoving} commit={onMove} />
          </div>
        )}
        {editing && typingHint && <p ref={hint} className="canvas-typing-hint" role="status">
          {typingHint === "touch" ? "Tap outside the text to finish."
            : "Click outside the text to finish. Escape cancels. Control or Command plus Enter finishes."}
        </p>}
      </div>
      {isEditable && (messageFull || overflowing) && <p className="design-fit-status" role="status">
        {messageFull ? "This page is full" : "Text doesn’t fit."}
      </p>}
      {hasMotion && !still && !isEditable && !face && (
        <div className="design-motion-controls">
          {!sequence && <label>
            Preview speed
            <select
              aria-label="Preview animation speed"
              value={speed}
              disabled={reduced}
              onChange={(e) => setSpeed(e.target.value as MotionSpeed)}
            >
              {Object.entries(motionSpeeds).map(([id, item]) => (
                <option key={id} value={id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>}
          <button
            type="button"
            className="text-link"
            disabled={reduced}
            onClick={() =>
              motionPlaying ? setMotionPlaying(false) : setReplay((r) => r + 1)
            }
          >
            {reduced
              ? "Animations off · reduced motion"
              : motionPlaying
                ? "Show still design"
                : "Replay animation"}
          </button>
        </div>
      )}
      {inside && (
        <div className="card-inside-message" aria-label="Inside the card">
          <p>{note}</p>
        </div>
      )}
      {!face && !still && <TemplateCredit id={value.template} />}
      {!face && !still && <GifCredit id={value.gif} />}
      {artUrl && !privateArtUrl && (
        <p className="small" role="status">
          Your artwork could not load. Your text and template are still here.
        </p>
      )}
    </div>
  );
}

export function DesignEditor({
  value: source,
  onChange,
  artUrl,
  allowGif = true,
  onTemplates,
  sender,
  recipient,
  draftStatus,
  nextAction,
  dismissToolsOnBlur = false,
}: {
  value: DesignDocument;
  onChange: (next: DesignDocument) => void;
  artUrl?: string;
  allowGif?: boolean;
  onTemplates?: () => void;
  draftStatus?: string;
  sender?: string;
  recipient?: string;
  nextAction?: ReactNode;
  dismissToolsOnBlur?: boolean;
}) {
  const { configuration } = useStore();
  const savedTime = draftStatus?.startsWith("Saved · ") ? draftStatus.slice("Saved · ".length) : undefined;
  const folded = useMemo(() => source.kind === "card" ? foldCard(source) : null, [source]);
  const value = folded || source;
  const latest = useRef(value);
  latest.current = value;
  const [imageSelection, setImageSelection] = useState("");
  const [elementSelection, setElementSelection] = useState("");
  const [page, setPage] = useState<PanelName>("front");
  const [showEnvelope, setShowEnvelope] = useState(false);
  const panel = designPanel(value, page);
  const sheet = useRef<HTMLDivElement>(null);
  const enhanced = value.template === "blank" || !!value.images?.length;
  const studioArtUrl = designArtworkUrl(value);
  const canvasArtUrl = artUrl || studioArtUrl;
  const fallbackArtUrl = canvasArtUrl === studioArtUrl ? undefined : studioArtUrl;
  const [selected, setSelected] = useState("");
  const [inspectorMessageFull, setInspectorMessageFull] = useState(false);
  const [recipientPreview, setRecipientPreview] = useState(false);
  const recipientDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (recipientPreview && recipientDialog.current) recipientDialog.current.showModal();
  }, [recipientPreview]);
  const [viewing, setViewing] = useState(false);
  const [tool, setTool] = useState("Text");
  const [pageTools, setPageTools] = useState(false);
  const tools = showEnvelope
    ? ["To", "Colors", "Liner", "Seal", "Stamp"]
    : [...(onTemplates ? ["Templates"] : []), "Elements", "Text",
        "Images", "Styles", ...(pageTools ? ["Color"] : []), "Animate", "Layers"];
  const label = (name: string) => name === "Images" ? "Uploads" : name;
  const seen = useRef(value);
  const [history, setHistory] = useState<DesignDocument[]>([]);
  const [future, setFuture] = useState<DesignDocument[]>([]);
  const [playing, setPlaying] = useState(false);
  const [motionTarget, setMotionTarget] = useState<"page" | "item">("page");
  const [motionPreview, setMotionPreview] = useState<{ sequence: number; effect?: DesignMotion; item?: string }>();
  const [toolsOpen, setToolsOpen] = useState(false);
  const [sheetExpanded, setSheetExpanded] = useState(false);
  const sheetDrag = useRef<number | null>(null);
  const editorRef = useRef<HTMLElement>(null);
  const activeTool = useRef<HTMLButtonElement | null>(null);
  const inspectorId = useId();
  const noteInput = useRef<HTMLTextAreaElement>(null);
  const focusNewNote = useRef(false);
  useLayoutEffect(() => {
    if (window.matchMedia("(orientation: landscape) and (max-height: 500px)").matches)
      editorRef.current?.scrollIntoView({ block: "start", behavior: "instant" });
  }, []);
  useEffect(() => {
    if (!toolsOpen || !window.matchMedia("(max-width: 767px)").matches) return;
    editorRef.current?.scrollIntoView({ block: "start", behavior: "instant" });
  }, [toolsOpen]);
  // Keep the draft and the open tool mounted when switching sheet sizes.
  useLayoutEffect(() => {
    setSheetExpanded(false);
    editorRef.current?.querySelector(".editor-inspector")?.scrollTo(0, 0);
    if (toolsOpen && ["Templates", "Elements", "Text", "Images"].includes(tool))
      editorRef.current?.querySelector(".design-dock-options")?.scrollTo(0, 0);
  }, [toolsOpen, tool]);
  const template = templates.find(item => item.id === value.template);
  const edition = useEdition(value.edition);
  const selectedPalette = palettes[value.palette];
  const pageColor = (showEnvelope ? folded?.envelope.color : value.background) || selectedPalette.paper;
  const paletteOptions = (Object.keys(palettes) as (keyof typeof palettes)[])
    .filter(id => !(template && "collection" in template && template.medium === "painted") ||
      (contrastRatio("#ffffff", palettes[id].paper) >= 4.5) ===
      (contrastRatio("#ffffff", palettes[template.palette].paper) >= 4.5));
  const messageColor = value.blocks.find(block => block.id === "message")?.color || selectedPalette.ink;
  const messageContrast = contrastRatio(messageColor, paperFinish(folded?.pages[page].paper)?.color
    || value.background || selectedPalette.paper);
  function setPalette(palette: keyof typeof palettes) {
    commit({ ...value, palette, background: undefined });
  }
  const currentBlocks = folded ? value.blocks.filter(item => textPanel(item) === page) : value.blocks;
  const block = currentBlocks.find(item => item.id === selected);
  const blockTextLimit = block && folded ? cardBlockLimit(block.id, textPanel(block) === "front") : 200;
  const animatedItem = panel?.elements.find(item => item.id === elementSelection) ||
    value.images?.find(item => item.id === imageSelection) ||
    (selected ? currentBlocks.find(item => item.id === selected) : undefined);
  const blockLimit = folded ? 20 : value.edition ? 16 : 6;
  const pageAttributes = folded ? { panel: page } : {};
  const leftNoteAvailable = folded && page === "insideLeft" && currentBlocks.length === 0 && value.blocks.length < blockLimit;
  const leftPhotoAvailable = folded && page === "insideLeft" && template && "style" in template && template.style === "Photographic" &&
    !value.images?.some(image => image.panel === "insideLeft");
  useEffect(() => {
    if (JSON.stringify(seen.current) === JSON.stringify(value)) return;
    const previous = seen.current;
    seen.current = value;
    setHistory((h) => [...h.slice(-29), previous]);
    setFuture([]);
  }, [value]);
  function emit(next: DesignDocument) {
    const updated = next.kind === "card" ? foldCard(next) : next;
    seen.current = updated;
    onChange(updated);
  }
  function commit(next: DesignDocument) {
    if (viewing) return;
    const previous = latest.current;
    if (JSON.stringify(next) === JSON.stringify(previous)) return;
    setHistory((h) => [...h.slice(-29), previous]);
    setFuture([]);
    emit(next);
  }
  const decorations: DecorationEditing = {
    selection: elementSelection,
    select: selectDecor,
    change: element => commit(withPanel(value, page, {
      ...panel, elements: panel.elements.map(item => item.id === element.id ? element : item),
    })),
  };
  useLayoutEffect(() => {
    if (focusNewNote.current && noteInput.current) {
      focusNewNote.current = false;
      noteInput.current.focus({ preventScroll: true });
    }
  }, [selected, toolsOpen]);

  function addText(text: string, label: string, size = 18) {
    const id = "text-" + crypto.randomUUID().slice(0, 8);
    commit({
      ...value,
      blocks: [...value.blocks, { id, label, ...pageAttributes, text, x: 15, y: 42,
        width: 70, height: 12, size, bold: size >= 24, align: "center" }],
    });
    selectText(id);
  }

  function clearSelection() {
    setSelected("");
    setImageSelection("");
    setElementSelection("");
    setMotionTarget("page");
  }
  function switchMode(button: HTMLButtonElement, next: boolean) {
    button.closest("details")?.removeAttribute("open");
    // On compact layouts, Editing moves the switch back into File.
    requestAnimationFrame(() => {
      const root = editorRef.current;
      const mode = root?.querySelector<HTMLElement>(".studio-mode summary");
      const trigger = mode?.offsetWidth ? mode : root?.querySelector<HTMLElement>(".studio-file summary");
      trigger?.focus({ preventScroll: true });
    });
    if (viewing === next) return;
    clearSelection();
    setToolsOpen(false);
    setPageTools(false);
    setMotionPreview(undefined);
    setViewing(next);
  }
  useEffect(() => {
    const deselect = (event: globalThis.PointerEvent) => {
      if (!(event.target instanceof Element)) return;
      if (!event.target.closest(".editor-toolbar"))
        editorRef.current?.querySelectorAll(".editor-toolbar details[open]").forEach(menu => menu.removeAttribute("open"));
      if (event.target.closest(".design-text-layer,.studio-image-layer,.canvas-panel-artwork,.layer-handles,.editor-inspector,.design-bottom-tools,.studio-page-strip,.selection-tools,.selection-actions,.editor-toolbar,.studio-footer,dialog"))
        return;
      clearSelection();
      setPageTools(!viewing && !!event.target.closest(".design-canvas, .studio-envelope-preview .viewer-envelope"));
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.querySelector("dialog[open]")) clearSelection();
    };
    document.addEventListener("pointerdown", deselect);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", deselect);
      document.removeEventListener("keydown", escape);
    };
  }, [viewing]);
  function selectDecor(id: string) {
    setSheetExpanded(false);
    setElementSelection(id);
    setImageSelection("");
    setSelected("");
  }
  function selectPhoto(id: string) {
    setSheetExpanded(false);
    setImageSelection(id);
    setElementSelection("");
    setSelected("");
  }
  function selectText(id: string) {
    setSelected(id);
    setElementSelection("");
    setImageSelection("");
  }
  function setItemMotion(effect: DesignMotion) {
    if (!animatedItem || animatedItem.locked) return;
    if (elementSelection) {
      commit(withPanel(value, page, {
        ...panel, elements: panel.elements.map(item => item.id === elementSelection ? { ...item, motion: effect } : item),
      }));
    } else if (imageSelection) {
      commit({ ...value, images: value.images?.map(item => item.id === imageSelection ? { ...item, motion: effect } : item) });
    } else changeBlock({ motion: effect });
  }
  function changeBlock(patch: Partial<DesignBlock>) {
    if (!block || block.locked || (patch.text && patch.text.length > blockTextLimit)) return;
    commit({
      ...value,
      blocks: value.blocks.map((b) =>
        b.id === block.id ? styleBlock(b, patch) : b,
      ),
    });
  }
  function reorder(direction: number) {
    if (!block || block.locked) return;
    const blocks = [...value.blocks],
      index = blocks.findIndex((b) => b.id === block.id),
      next = index + direction;
    if (next < 0 || next >= blocks.length) return;
    [blocks[index], blocks[next]] = [blocks[next], blocks[index]];
    commit({ ...value, blocks });
  }
  const [templateWarning, setTemplateWarning] = useState("");
  const [zoom, setZoom] = useState(100);
  const [tray, setTray] = useState(true);
  const [grid, setGrid] = useState(false);
  useLayoutEffect(() => {
    if (!tray || grid || sheetExpanded || !matchMedia("(width < 768px)").matches) return;
    editorRef.current?.querySelector('.studio-page-strip [aria-pressed="true"]')
      ?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
  }, [toolsOpen, sheetExpanded, tray, grid, page, showEnvelope]);
  const [copy, setCopy] = useState<TextStyle>();
  const [full, setFull] = useState(false);
  const [typingOnCanvas, setTypingOnCanvas] = useState(false);
  const photo = value.images?.find(item => item.id === imageSelection);
  const element = panel?.elements.find(item => item.id === elementSelection);
  const canDelete = !animatedItem?.locked && (!block || (block.id !== "message" && value.blocks.length > 1));
  const canDuplicate = !animatedItem?.locked && (block ? value.blocks.length < blockLimit
    : photo ? photo.source !== "upload" && (value.images?.length ?? 0) < maxDesignImages
    : !!panel && panel.elements.length < 40);
  function updateImage(patch: Partial<DesignImage>) {
    if (photo) commit({ ...value,
      ...(patch.source && patch.source !== "upload" && photo.source === "upload" ? { artId: undefined } : {}),
      images: value.images?.map(item => item.id === photo.id ? { ...item, ...patch } : item) });
  }
  function changeSelection(action: "lock" | "delete" | "duplicate") {
    if (!animatedItem || (action === "delete" && !canDelete) || (action === "duplicate" && !canDuplicate)) return;
    const locked = !animatedItem.locked;
    if (block) {
      const id = "text-" + crypto.randomUUID().slice(0, 8);
      const blocks = action === "lock" ? value.blocks.map(item => item.id === block.id ? { ...item, locked } : item)
        : action === "delete" ? value.blocks.flatMap(item => item.id !== block.id ? [item]
          : item.id === "inside-sentiment" ? [{ ...item, hidden: true, text: "" }] : [])
        : [...value.blocks, { ...block, ...pageAttributes, id, label: "Copied text", size: Math.min(block.size, value.edition && value.template === "blank" ? importedType.max : 40),
          x: Math.min(97 - block.width, block.x + 2), y: Math.min(97 - block.height, block.y + 2) }];
      commit({ ...value, blocks });
      if (action === "duplicate") selectText(id);
    } else if (photo) {
      const id = "image-" + crypto.randomUUID().slice(0, 12);
      const images = value.images || [];
      commit({ ...value, images: action === "lock" ? images.map(item => item.id === photo.id ? { ...item, locked } : item)
        : action === "delete" ? images.filter(item => item.id !== photo.id)
        : [...images, { ...photo, id, x: Math.min(100 - photo.width, photo.x + 2), y: Math.min(100 - photo.height, photo.y + 2) }],
        ...(action === "delete" && photo.source === "upload" ? { artId: undefined } : {}) });
      if (action === "duplicate") selectPhoto(id);
    } else if (element) {
      const id = crypto.randomUUID();
      const elements = action === "lock" ? panel.elements.map(item => item.id === element.id ? { ...item, locked } : item)
        : action === "delete" ? panel.elements.filter(item => item.id !== element.id)
        : [...panel.elements, { ...element, id, x: Math.min(100 - element.width, element.x + 2), y: Math.min(100 - element.height, element.y + 2) }];
      commit(withPanel(value, page, { ...panel, elements }));
      if (action === "duplicate") selectDecor(id);
    }
    if (action === "delete") clearSelection();
  }
  function travel(redo = false) {
    const next = redo ? future[0] : history.at(-1);
    if (!next) return;
    setHistory(h => redo ? [...h, value] : h.slice(0,-1));
    setFuture(f => redo ? f.slice(1) : [value, ...f]);
    emit(next);
  }
  function openPanel(name: string) {
    setTool(name);
    setToolsOpen(true);
    setGrid(false);
    setPageTools(false);
    if (name === "Animate") setMotionTarget(animatedItem ? "item" : "page");
    if (name === "Text" && block) focusNewNote.current = true;
  }
  function choosePage(name: PanelName | "envelope") {
    const envelope = name === "envelope";
    const switchingTools = showEnvelope !== envelope;
    if (!envelope) setPage(name);
    if (switchingTools) {
      setTool(envelope ? "To" : "Text");
      setToolsOpen(false);
    }
    if (!viewing && (switchingTools || !toolsOpen)) setPageTools(true);
    setShowEnvelope(envelope);
    setGrid(false);
    clearSelection();
  }
  useEffect(() => {
    const viewport = window.visualViewport;
    const root = editorRef.current;
    if (!root || !viewport) return;
    const fit = () => {
      const keyboard = viewport.scale === 1 && viewport.height < innerHeight - 110 && root.contains(document.activeElement);
      if (keyboard) root.style.setProperty("--keyboard-h", viewport.height + "px");
      else root.style.removeProperty("--keyboard-h");
    };
    viewport.addEventListener("resize", fit);
    return () => viewport.removeEventListener("resize", fit);
  }, []);
  useEffect(() => {
    const root = editorRef.current;
    if (!root) return;
    const key = (event: KeyboardEvent) => {
      if (event.target instanceof Element && event.target.closest("input,textarea,select,[contenteditable],dialog")) return;
      if (document.querySelector("dialog[open]")) return;
      const mod = event.metaKey || event.ctrlKey;
      if (event.key === "Escape") {
        setSheetExpanded(false);
        setGrid(false);
        setPageTools(false);
        setFull(false);
        root.querySelectorAll("details[open]").forEach(node => node.removeAttribute("open"));
        return;
      }
      if (viewing) return;
      if (mod && event.key.toLowerCase() === "z") travel(event.shiftKey);
      else if (mod && event.key.toLowerCase() === "y") travel(true);
      else if (mod && event.key.toLowerCase() === "d" && animatedItem) changeSelection("duplicate");
      else if ((event.key === "Delete" || event.key === "Backspace") && animatedItem) changeSelection("delete");
      else return;
      event.preventDefault();
    };
    root.addEventListener("keydown", key);
    return () => root.removeEventListener("keydown", key);
  });
  return (
    <section ref={editorRef} className="design-editor studio-surface" data-grid={grid} data-expanded={full}
      data-viewing={viewing} data-sheet-expanded={toolsOpen && sheetExpanded}
      data-tray={tray} data-selection={!!animatedItem} data-page-tools={pageTools} data-design-kind={source.kind} aria-label="Personalize your design" data-tools-open={toolsOpen} data-next-action={!!nextAction}
      onFocusCapture={e => setTypingOnCanvas(e.target.matches(".design-inline-input"))}
      onBlur={event => {
        if (event.target.matches(".design-inline-input")) setTypingOnCanvas(false);
        if (dismissToolsOnBlur && toolsOpen && event.relatedTarget instanceof Node &&
            !event.currentTarget.contains(event.relatedTarget) && matchMedia("(width < 768px) and (height > 500px)").matches) {
          setToolsOpen(false);
          clearSelection();
        }
      }}>
      {recipientPreview && value.kind === "invitation" && (
        <dialog className="recipient-preview-dialog" ref={recipientDialog}
          aria-label="Recipient preview" onClose={() => setRecipientPreview(false)}>
          <button type="button" className="secondary" autoFocus onClick={() => recipientDialog.current?.close()}>Close preview</button>
          <DesignCanvas value={value} artUrl={canvasArtUrl} fallbackArtUrl={fallbackArtUrl} animate />
        </dialog>
      )}
      <div className="editor-toolbar" onBlur={e => {
        // In WebKit a button press can focus the enclosing main before the click.
        // Outside pointer presses are already handled by the document listener.
        const next = e.relatedTarget;
        if (next instanceof Node && !e.currentTarget.contains(next) && !next.contains(e.currentTarget))
          e.currentTarget.querySelectorAll("details[open]").forEach(menu => menu.removeAttribute("open"));
      }} onClick={e => {
        const target = e.target as Element;
        e.currentTarget.querySelectorAll("details[open]").forEach(menu => { if (!menu.contains(target)) menu.removeAttribute("open"); });
      }}>
        <div className="editor-title">
          {onTemplates && <button type="button" className="editor-back" aria-label="All templates" title="All templates" onClick={onTemplates}>
            <StudioIcon name="Down" />
          </button>}
          <span className="editor-brand"><SiteBrand /></span>
          <details className="studio-file">
            <summary aria-label="File" title="File"><span>File</span><StudioIcon name="More" /></summary>
            <div className="studio-file-list">
              <b>{edition?.name || template?.name || "Blank"}</b>
              {savedTime && <span>Last saved · {savedTime}</span>}
              {edition ? <TemplateFavorite id={edition.id} name={edition.name} showLabel /> : template && template.id !== "blank" && <TemplateFavorite id={template.id} name={template.name} showLabel />}
              {onTemplates && <button type="button" onClick={onTemplates}>Browse templates</button>}
              {!viewing && <button className="compact-viewing" type="button" onClick={e => switchMode(e.currentTarget, true)}>
                <StudioIcon name="Preview" /> Viewing
              </button>}
              {!viewing && <button type="button" onClick={event => {
                event.currentTarget.closest("details")?.removeAttribute("open");
                if (!window.confirm("Reset layout and typography? Your words and artwork stay. You can undo the reset.")) return;
                const base = edition?.design || createDesign(value.kind, value.occasion, value.template, value.variant);
                const reset = { ...value, palette: base.palette, background: edition?.design.background, font: base.font,
                  blocks: value.blocks.map(b => {
                    const seed = base.blocks.find(item => item.id === b.id);
                    return seed ? { ...seed, panel: b.panel, text: b.text } : b;
                  }) };
                commit(value.gif ? withDesignGif({ ...reset, gif: undefined }, value.gif) : reset);
              }}>Reset layout</button>}
              <button type="button" onClick={e => {
                e.currentTarget.closest("details")?.removeAttribute("open");
                setGrid(true); setTray(true); setToolsOpen(false); clearSelection();
              }}>Grid view</button>
              <button type="button" onClick={e => {
                e.currentTarget.closest("details")?.removeAttribute("open");
                setZoom(100);
              }}>Fit to page</button>
            </div>
          </details>
          <details className="studio-mode">
            <summary><StudioIcon name={viewing ? "Preview" : "Edit"} />{viewing ? "Viewing" : "Editing"}<StudioIcon name="Down" /></summary>
            <div className="studio-file-list">
              {(["Editing", "Viewing"] as const).map(mode => {
                const readOnly = mode === "Viewing";
                const active = viewing === readOnly;
                return <button key={mode} type="button" aria-pressed={active} onClick={e => switchMode(e.currentTarget, readOnly)}>
                  <span aria-hidden="true">{active ? "✓" : ""}</span>{mode}
                </button>;
              })}
            </div>
          </details>
          {!viewing && <>
            <button type="button" aria-label="Undo" title="Undo" disabled={!history.length} onClick={() => travel()}><StudioIcon name="Undo" /></button>
            <button type="button" aria-label="Redo" title="Redo" disabled={!future.length} onClick={() => travel(true)}><StudioIcon name="Redo" /></button>
          </>}
          {draftStatus && <small className="editor-save-status" role="status" title={savedTime ? "Saved at " + savedTime : draftStatus}>
            {savedTime ? <><StudioIcon name="Saved" /><span className="editor-save-announcement">Saved at {savedTime}</span></> : <span className="editor-status-notice">{draftStatus}</span>}
          </small>}
          <strong>{edition?.name || template?.name || "Blank"}</strong>
          {edition ? <TemplateFavorite id={edition.id} name={edition.name} /> : template && template.id !== "blank" && <TemplateFavorite id={template.id} name={template.name} />}
        </div>
        <div className="editor-toolbar-actions">
          <div className="studio-preview-action">
            <StudioIcon name="Preview" />
            {value.kind === "card"
              ? <CardViewer design={value} artUrl={canvasArtUrl} fallbackArtUrl={fallbackArtUrl} label="Preview as recipient" triggerText={<span className="studio-action-label">Preview</span>} sender={sender} recipient={folded?.envelope.to ?? recipient} previewSender sealed />
              : <button type="button" aria-label="Preview as recipient" onClick={() => setRecipientPreview(true)}><span className="studio-action-label">Preview</span></button>}
          </div>
          {nextAction && <div className="studio-next-action"><StudioIcon name="Continue" />{nextAction}</div>}
        </div>
      </div>
      <div className="editor-layout">
        <div className="editor-stage" data-envelope-preview={!!(folded && showEnvelope)}
          style={folded && showEnvelope ? { "--viewer-backdrop": folded.envelope.backdrop } as CSSProperties : undefined}>
          <div className="sheet-viewport" style={{ "--zoom": zoom / 100 } as CSSProperties}>
          <div className="editing-sheet" ref={sheet}>
          {folded && showEnvelope ? (
            <div className="design-presentation studio-envelope-preview" data-liner={folded.envelope.liner}
              role="img" aria-label="Envelope and liner preview"
              style={{
                "--viewer-envelope": pageColor,
                "--viewer-ink": selectedPalette.ink, "--viewer-accent": selectedPalette.accent,
                "--viewer-seal": folded.envelope.sealColor || selectedPalette.accent,
                "--viewer-address-font": fontFamily(value.font),
              } as CSSProperties}>
              <div className="viewer-envelope"><EnvelopeFace envelope={folded.envelope} sender={sender} recipient={folded.envelope.to ?? recipient} preview /></div>
            </div>
          ) : viewing ? (
            <DesignCanvas key={page + "-viewing"} value={value} face={folded ? page : undefined} sender={sender}
              artUrl={canvasArtUrl} fallbackArtUrl={fallbackArtUrl} animate={playing} />
          ) : <DesignCanvas
            key={page}
            value={value}
            face={folded ? page : undefined}
            sender={sender}
            selected={selected}
            onSelect={selectText}
            onText={(id, text, height, edit) => {
              const next = {
                ...latest.current,
                blocks: latest.current.blocks.map(b => b.id === id ? { ...b, text, height: height ?? b.height } : b),
              };
              if (edit === "cancel") {
                setHistory(items => items.slice(0, -1));
                emit(next);
              } else if (edit === "continue") emit(next);
              else commit(next);
            }}
            onMove={block => commit({
              ...value,
              blocks: value.blocks.map(item => item.id === block.id ? block : item),
            })}
            artUrl={canvasArtUrl}
            fallbackArtUrl={fallbackArtUrl}
            selectedImage={imageSelection}
            onImageSelect={selectPhoto}
            onImageMove={image => commit({ ...value, images: value.images?.map(item => item.id === image.id ? image : item) })}
            decorationEditing={decorations}
            animate={playing}
            motionPreview={tool === "Animate" && toolsOpen ? motionPreview : undefined}
          />}
          </div>
          </div>
          {!viewing && animatedItem && !showEnvelope && <SelectionTools
            imported={!!value.edition && value.template === "blank"}
            key={animatedItem.id} anchor={sheet.current} textLimit={blockTextLimit}
            typing={typingOnCanvas} edit={() => sheet.current?.querySelector<HTMLButtonElement>("button.design-text-layer.is-selected")?.click()}
            arrangement={layerArrangement(value, page, animatedItem.id, commit)}
            block={block} image={photo} uploadUrl={canvasArtUrl || fallbackArtUrl} element={element} font={value.font} ink={selectedPalette.ink}
            changeText={changeBlock} changeImage={updateImage}
            changeElement={patch => element && decorations?.change({ ...element, ...patch })}
            canDuplicate={canDuplicate} canDelete={canDelete}
            duplicate={() => changeSelection("duplicate")} remove={() => changeSelection("delete")} lock={() => changeSelection("lock")}
            copy={copy} setCopy={setCopy} close={() => { clearSelection(); setPageTools(false); }} openPanel={openPanel}
          />}
          {!viewing && !toolsOpen && !showEnvelope && (leftNoteAvailable || leftPhotoAvailable) && <div className="studio-left-actions">
              {leftNoteAvailable && <button type="button" className="secondary" onClick={event => {
                activeTool.current = event.currentTarget;
                focusNewNote.current = true;
                addText("", "Inside left note");
                setTool("Text");
                setToolsOpen(true);
              }}>Add a note on this page</button>}
              {leftPhotoAvailable &&
                <button type="button" className="secondary" onClick={event => {
                  activeTool.current = event.currentTarget;
                  setTool(configuration.studioUploads ? "Images" : "Elements");
                  setToolsOpen(true);
                }}>Add a photo on this page</button>}
            </div>}

          {value.gif && (
            <button
              type="button"
              className="text-link"
              onClick={() => setPlaying(!playing)}
            >
              {playing ? "Pause animation" : "Play animation"}
            </button>
          )}
        </div>
        {tray ? <StudioPages value={value} face={showEnvelope ? "envelope" : page} art={canvasArtUrl}
          choose={choosePage} grid={grid} hide={() => { setGrid(false); setTray(false); }} />
          : <button type="button" className="tray-show" aria-label="Show page thumbnails" onClick={() => setTray(true)}><StudioIcon name="Pages" /></button>}
        <StudioFooter zoom={zoom} onZoom={setZoom} tray={tray} toggleTray={() => { setGrid(false); setTray(!tray); }}
          grid={grid} toggleGrid={() => { clearSelection(); setGrid(!grid); setTray(true); }}
          number={showEnvelope ? 5 : panelNames.indexOf(page)+1} total={folded ? 5 : 1} full={() => {
            if (document.fullscreenElement) void document.exitFullscreen();
            else if (editorRef.current?.requestFullscreen) void editorRef.current.requestFullscreen().catch(() => setFull(true));
            else setFull(!full);
          }} />
      {!viewing && <nav className="design-bottom-tools" aria-label="Design tools">
        <span className="design-dock-label">Design tools</span>
        <div className="design-dock-options" data-envelope={showEnvelope}>
          {tools.map(name => (
            <button
              type="button"
              key={name}
              aria-label={label(name)}
              aria-pressed={toolsOpen && tool === name}
              aria-controls={inspectorId}
              onClick={event => {
                activeTool.current = event.currentTarget;
                setPageTools(showEnvelope || name === "Color");
                setGrid(false);
                setTool(name);
                if (toolsOpen && tool === name) {
                  clearSelection();
                  setToolsOpen(false);
                } else {
                  setToolsOpen(true);
                }
              }}
            >
              <span className="studio-tool-icon">
                {name === "Color" || name === "Colors"
                  ? <span className="paper-tint" style={{ background: pageColor }} />
                  : <StudioIcon name={name} />}
              </span>
              <span>{label(name)}</span>
            </button>
          ))}
        </div>
        {pageTools && !animatedItem && (showEnvelope || !toolsOpen) &&
          <button type="button" className="page-done" aria-label="Deselect page" onClick={() => {
            setToolsOpen(false);
            setPageTools(false);
          }}>✓</button>}
      </nav>}
        <div
          className={"editor-inspector tool-" + tool}
          id={inspectorId}
          hidden={!toolsOpen || viewing}
          aria-label={label(tool) + " tools"}
          role="region"
        >
          <div className="editor-inspector-dismiss"
            onPointerDown={event => {
              if (!event.isPrimary || (event.target as Element).closest("button") ||
                  !event.currentTarget.querySelector(".sheet-resize")?.getClientRects().length) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              sheetDrag.current = event.clientY;
            }}
            onPointerUp={event => {
              if (sheetDrag.current === null || !event.isPrimary) return;
              const distance = event.clientY - sheetDrag.current;
              sheetDrag.current = null;
              if (Math.abs(distance) >= 24) setSheetExpanded(distance < 0);
            }}
            onPointerCancel={() => { sheetDrag.current = null; }}>
            <strong>{label(tool)} {folded && !showEnvelope &&
              <span className="inspector-panel-name">· {panelLabels[page]}</span>}</strong>
            <button type="button" className="sheet-resize" aria-expanded={sheetExpanded}
              aria-controls={inspectorId} onClick={() => setSheetExpanded(!sheetExpanded)}>
              <StudioIcon name="Down" />{sheetExpanded ? "Show card" : "Expand"}
            </button>
            <button type="button" className="secondary" aria-label="Done" title="Close tools" onClick={() => {
              setToolsOpen(false);
              clearSelection();
              const target = activeTool.current?.isConnected ? activeTool.current
                : editorRef.current?.querySelector<HTMLButtonElement>(`.design-dock-options button[aria-label="${label(tool)}"]`);
              target?.focus({ preventScroll: true });
            }}>×</button>
          </div>
          {tool === "Templates" && toolsOpen && <TemplatePanel value={value} guest={dismissToolsOnBlur} choose={sample => {
            if ((sample.edition || sample.template) === (value.edition || value.template)) return;
            const original = edition?.design || createDesign(value.kind, value.occasion, value.template, value.variant);
            const changed = value.blocks.filter(b => b.text !== original.blocks.find(seed => seed.id === b.id)?.text);
            const blocks = sample.blocks.map(seed => {
              const match = changed.find(b => b.id === seed.id);
              return match ? { ...seed, text: match.text } : seed;
            });
            const extra = changed.filter(b => !blocks.some(seed => seed.id === b.id));
            const images = [...(sample.images ?? []), ...(value.images ?? []).filter(i => !templatePhoto(i.source))];
            if (images.length > maxDesignImages) {
              setTemplateWarning("Remove a photo first to make room for this template’s photos.");
              return;
            }
            if (extra.length + blocks.length > (folded ? 20 : sample.edition ? 16 : 6)) {
              setTemplateWarning("This template has too many layers to keep all your words. Remove a text box first.");
              return;
            }
            setTemplateWarning("");
            commit({ ...value, template: sample.template, edition: sample.edition, palette: sample.palette, font: sample.font,
              background: sample.background, images, blocks: [...blocks, ...extra] });
            clearSelection();
            setPage("front");
            setToolsOpen(false);
          }} />}
          {tool === "Templates" && templateWarning && <p role="alert">{templateWarning}</p>}
          {tool === "Layers" && <DesignLayers value={value} page={page} onChange={commit} onSelect={layer => {
            if (layer.kind === "Text") { selectText(layer.id); setTool("Text"); }
            else if (layer.kind === "Photos") { selectPhoto(layer.id); setTool("Images"); }
            else { selectDecor(layer.id); setTool("Elements"); }
          }} />}
          {tool === "Elements" && <DesignElements value={value} page={page} onChange={commit}
            selectedId={elementSelection} onSelect={selectDecor} onSelectPhoto={selectPhoto} />}
          {folded && showEnvelope && <EnvelopeOptions tool={tool} value={folded.envelope} recipient={recipient} colors={selectedPalette}
            onChange={patch => commit({ ...folded, envelope: { ...folded.envelope, ...patch } })} />}
          <div hidden={tool !== "Images"}>
            <DesignImages
              value={value}
              page={folded ? page : undefined}
              allowUpload={!!configuration.studioUploads}
              selectedId={imageSelection}
              onSelect={selectPhoto}
              onChange={update => commit(update(latest.current))}
            />
          </div>
          <div hidden={tool !== "Styles" && tool !== "Color"}>
            {folded && tool !== "Color" && <fieldset className="design-paper-options">
              <legend>Paper</legend>
              {pageTextures.map(texture => {
                const finish = paperFinish(texture);
                return <button type="button" className="secondary" key={texture}
                  aria-pressed={folded.pages[page].paper === texture}
                  onClick={() => commit({ ...folded, pages: {
                    ...folded.pages, [page]: { ...folded.pages[page], paper: texture },
                  } })}>
                  <span className="paper-swatch panel-decor" data-paper={texture} aria-hidden="true"
                    style={{ "--swatch-paper": finish?.color || selectedPalette.paper } as CSSProperties} />
                  {finish?.label ?? texture[0].toUpperCase() + texture.slice(1)}
                </button>;
              })}
            </fieldset>}
            <label className="studio-color">Background color
              <input type="color" value={value.background || palettes[value.palette].paper}
                onChange={e => commit({ ...value, background: e.target.value })} />
            </label>
            <div className="editor-field-row">
              <div>
                <fieldset className="design-colorways">
                  <legend>Colorways</legend>
                  {paletteOptions.map(id => <button type="button" className="secondary" key={id}
                    aria-pressed={value.palette === id} onClick={() => setPalette(id)}>
                    <span className="colorway-sample" aria-hidden="true" style={{ background: palettes[id].paper }}>
                      <i style={{ background: palettes[id].accent }} /><i style={{ background: palettes[id].ink }} />
                    </span>{palettes[id].name}
                  </button>)}
                </fieldset>
                {messageContrast < 4.5 && <p className="field-error" role="status">Message color against the paper is below 4.5:1. Choose a stronger contrast.</p>}
              </div>
              <div hidden={tool === "Color"}>
                <label htmlFor={`font-${value.kind}`}>Typography</label>
                <select
                  id={`font-${value.kind}`}
                  value={value.font}
                  onChange={(e) =>
                    commit({
                      ...value,
                      font: e.target.value as DesignDocument["font"],
                      blocks: value.blocks.map((b) => ({
                        ...b,
                        font: undefined,
                        ...(b.lineStyles ? {lineStyles: b.lineStyles.map(({font, ...line}) => line)} : {}),
                      })),
                    })
                  }
                >
                  {fontGroups.map(group => <optgroup key={group.label} label={group.label}>
                    {group.fonts.map(([id, name]) => <option value={id} key={id}>{name}</option>)}
                  </optgroup>)}
                </select>
              </div>
            </div>
          </div>
          {tool === "Animate" && toolsOpen && <div className="studio-motion-picker">
            <div role="group" aria-label="Animation target">
              <button type="button" className="secondary" aria-pressed={motionTarget === "page"} onClick={() => setMotionTarget("page")}>Page</button>
              {animatedItem && <button type="button" className="secondary" aria-pressed={motionTarget === "item"} onClick={() => setMotionTarget("item")}>Selected item</button>}
            </div>
            <div className="motion-preview-controls">
            <button type="button" className="secondary" onClick={() => setMotionPreview(previous => ({
              sequence: (previous?.sequence ?? 0) + 1,
            }))}>Play page animation</button>
              <small>Scroll for more effects and speeds</small>
            </div>
            <div className="studio-motion-grid" role="group" aria-label="Animation effect"
              style={{ "--motion-tile-duration": `${motionSpeeds[value.motionSpeed || "standard"].duration}ms` } as CSSProperties}>
              {(Object.entries(motionChoices) as [DesignMotion, string][]).map(([effect, name]) => {
                const item = motionTarget === "item" ? animatedItem : undefined;
                const play = () => setMotionPreview(previous => ({ sequence: (previous?.sequence ?? 0) + 1, effect, item: item?.id }));
                return <button key={effect} type="button" className="secondary" aria-pressed={
                  (item ? item.motion || "none" : value.motion || "none") === effect
                } onPointerEnter={event => { if (event.pointerType === "mouse") play(); }}
                  onClick={() => {
                    if (item) setItemMotion(effect);
                    else commit({ ...value, motion: effect });
                    play();
                  }}>
                  <span aria-hidden="true" data-motion={effect} className="studio-motion-tile">✦</span>{name}
                </button>;
              })}
            </div>
            <div role="group" aria-label="Animation speed">
              {(["quick", "standard", "slow"] as const).map(speed => <button key={speed} type="button" className="secondary"
                aria-pressed={(value.motionSpeed || "standard") === speed}
                onClick={() => commit({ ...value, motionSpeed: speed })}>{motionSpeeds[speed].label}</button>)}
            </div>
          </div>}
          <div hidden={tool !== "Text"}>
            {enhanced && page === "front" && <details><summary>Type pairings</summary>
              {["Script and serif", "Serif and sans"].map((name, index) =>
                <button className="secondary" type="button" key={name} onClick={() => {
                  const blocks = value.blocks.filter(block => !["lockup-title", "lockup-subtitle"].includes(block.id)).slice(0, 4);
                  commit({ ...value, blocks: [...blocks,
                    {id:"lockup-title",label:"Headline",text:"A day to remember",x:10,y:21,width:80,height:15,size:32,align:"center",font:index ? "serif" : "script"},
                    {id:"lockup-subtitle",label:"Subheading",text:"WITH LOVE",x:10,y:37,width:80,height:10,size:15,align:"center",font:index ? "sans" : "serif"},
                  ]});
                }}>{name}</button>)}
            </details>}
            <button
              type="button"
              className="secondary full"
              disabled={value.blocks.length >= blockLimit}
              onClick={() => addText("Your words here", "Extra text")}
            >
              Add a text box
            </button>
            {!block && <div className="studio-type-presets">
              <strong>Default text styles</strong>
              {["Add a heading", "Add a subheading", "Add a little bit of body text"].map((name, i) =>
                <button type="button" key={name} className="secondary" disabled={value.blocks.length >= blockLimit}
                  onClick={() => addText(name, ["Heading", "Subheading", "Body text"][i], [36,24,16][i])}>{name}</button>)}
            </div>}
            {currentBlocks.length > 0 && <label htmlFor={`layer-${value.kind}`}>Text layer</label>}
            {currentBlocks.length > 0 && <select
              id={`layer-${value.kind}`}
              value={block?.id || ""}
              onChange={(e) => selectText(e.target.value)}
            >
              <option value="">Choose a text layer</option>
              {currentBlocks.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label}
                </option>
              ))}
            </select>}
            {block && <fieldset disabled={block.locked}>
            <div className="editor-field-row">
              <div>
                <label htmlFor={`layer-font-${value.kind}`}>
                  Layer typography
                </label>
                <select
                  id={`layer-font-${value.kind}`}
                  value={block.font || ""}
                  onChange={(e) =>
                    changeBlock({
                      font: (e.target.value ||
                        undefined) as DesignBlock["font"],
                    })
                  }
                >
                  <option value="">Use design typography</option>
                  {fontGroups.map(group => <optgroup key={group.label} label={group.label}>
                    {group.fonts.map(([id, name]) => <option value={id} key={id}>{name}</option>)}
                  </optgroup>)}
                </select>
              </div>
              <div>
                <label htmlFor={`layer-motion-${value.kind}`}>
                  Text animation
                </label>
                <select
                  id={`layer-motion-${value.kind}`}
                  value={block.motion || ""}
                  onChange={(e) =>
                    changeBlock({
                      motion: (e.target.value || undefined) as
                        DesignMotion | undefined,
                    })
                  }
                >
                  <option value="">Use page animation</option>
                  {Object.entries(motionChoices).map(([id, name]) => (
                    <option value={id} key={id}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div
              className="editor-text-style"
              role="group"
              aria-label="Text formatting"
            >
              {(
                [
                  ["bold", "B", "Bold text"],
                  ["italic", "I", "Italic text"],
                  ["underline", "U", "Underline text"],
                ] as const
              ).map(([key, text, label]) => (
                <button
                  type="button"
                  className="secondary"
                  key={key}
                  aria-label={label}
                  aria-pressed={!!block[key]}
                  onClick={() => changeBlock({ [key]: !block[key] })}
                >
                  {text}
                </button>
              ))}
              <button
                type="button"
                className="secondary"
                disabled={value.blocks.length >= blockLimit}
                onClick={() => changeSelection("duplicate")}
              >
                Duplicate
              </button>
            </div>
            {enhanced && (
              <label>Text style preset
                <select value="" onChange={event => {
                  const presets = {
                    heading: { size: 36, font: "serif", bold: true },
                    body: { size: 21, font: "sans", bold: false },
                    caption: { size: 15, font: "sans", bold: false },
                    signature: { size: 28, font: "script", bold: false },
                  } as const;
                  const preset = presets[event.target.value as keyof typeof presets];
                  if (preset) changeBlock(preset);
                }}>
                  <option value="">Choose a style</option>
                  <option value="heading">Heading</option>
                  <option value="body">Body</option>
                  <option value="caption">Caption</option>
                  <option value="signature">Signature</option>
                </select>
              </label>
            )}
            {enhanced && (
              <label className="studio-color">Text color
                <input type="color" value={block.color || palettes[value.palette].ink}
                  onChange={e => changeBlock({ color: e.target.value })} />
              </label>
            )}
            <label htmlFor={`layer-text-${value.kind}`}>{block.id === "message" && folded ? "Selected message text" : block.label}</label>
            <textarea
              ref={noteInput}
              id={`layer-text-${value.kind}`}
              rows={4}
              maxLength={blockTextLimit}
              value={block.text}
              aria-describedby={inspectorId + "-text-limit"}
              onChange={event => {
                const text = event.target.value;
                const layer = editorRef.current?.querySelector<HTMLElement>('.editor-stage [data-layer-id="message"]');
                if (folded && block.id === "message" && layer && text.length >= block.text.length && !fitsCardMessage(layer, block, text)) {
                  setInspectorMessageFull(true);
                  return;
                }
                setInspectorMessageFull(false);
                changeBlock({ text });
              }}
            />
            <FieldLimit id={inspectorId + "-text-limit"} value={block.text} limit={blockTextLimit} />
            {block.id === "message" && inspectorMessageFull && <p role="status">This page is full</p>}
            <div className="editor-field-row">
              <div>
                <label htmlFor={`text-size-${value.kind}`}>Text size <output>{block.size}</output></label>
                <input
                  id={`text-size-${value.kind}`}
                  type="range"
                  min={value.edition && value.template === "blank" ? importedType.min : 12}
                  step={value.edition && value.template === "blank" ? .01 : 1}
                  max={block.id.startsWith("lettering-") ? 120 : value.edition && value.template === "blank" ? importedType.max : Math.max(40, block.size)}
                  value={block.size}
                  onChange={(e) =>
                    changeBlock({ size: Number(e.target.value) })
                  }
                />
              </div>
              <div>
                <label htmlFor={`text-align-${value.kind}`}>Alignment</label>
                <select
                  id={`text-align-${value.kind}`}
                  value={block.align}
                  onChange={(e) =>
                    changeBlock({
                      align: e.target.value as DesignBlock["align"],
                    })
                  }
                >
                  <option value="left">Left</option>
                  <option value="center">Center</option>
                  <option value="right">Right</option>
                  <option value="justify">Justify</option>
                </select>
              </div>
            </div>
            <details className="editor-position">
              <summary>Position, size & layers</summary>
              <div
                className="editor-nudges"
                role="group"
                aria-label="Move selected text"
              >
                {[
                  ["←", -1, 0, "Move text left"],
                  ["↑", 0, -1, "Move text up"],
                  ["↓", 0, 1, "Move text down"],
                  ["→", 1, 0, "Move text right"],
                ].map(([label, x, y, title]) => (
                  <button
                    type="button"
                    className="secondary"
                    key={String(title)}
                    aria-label={String(title)}
                    onClick={() =>
                      changeBlock({
                        x: Math.max(
                          3,
                          Math.min(97 - block.width, block.x + Number(x)),
                        ),
                        y: Math.max(
                          3,
                          Math.min(97 - block.height, block.y + Number(y)),
                        ),
                      })
                    }
                  >
                    {label}
                  </button>
                ))}
              </div>
              <label htmlFor={`layer-width-${value.kind}`}>Text width</label>
              <input
                id={`layer-width-${value.kind}`}
                type="range"
                min="30"
                max={97 - block.x}
                value={block.width}
                onChange={(e) => changeBlock({ width: Number(e.target.value) })}
              />
              <label htmlFor={`layer-height-${value.kind}`}>
                Text area height
              </label>
              <input
                id={`layer-height-${value.kind}`}
                type="range"
                min="8"
                max={Math.min(70, 97 - block.y)}
                value={block.height}
                onChange={(e) =>
                  changeBlock({ height: Number(e.target.value) })
                }
              />
              <div className="buttons">
                <button
                  type="button"
                  className="text-link"
                  onClick={() => reorder(-1)}
                >
                  Send backward
                </button>
                <button
                  type="button"
                  className="text-link"
                  onClick={() => reorder(1)}
                >
                  Bring forward
                </button>
                <button
                  type="button"
                  className="text-link"
                  disabled={value.blocks.length <= 1 || block.id === "message"}
                  onClick={() => {
                    commit({
                      ...value,
                      blocks: value.blocks.filter((b) => b.id !== block.id),
                    });
                    setSelected(
                      value.blocks.find((b) => b.id !== block.id)!.id,
                    );
                  }}
                >
                  Remove text
                </button>
              </div>
            </details>
            </fieldset>}
          </div>
          {allowGif && value.gif && (
            <p className="small">
              The animation has its own space below the message. Move or resize
              text to leave room for it.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
