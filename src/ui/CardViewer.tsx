import { findCardConcept } from "../modules/media/card-concepts";
import { OpenEffect, PopUpLayers } from "./OpenEffect";
import type { PopUpLayer } from "./OpenEffect";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { CSSProperties, KeyboardEvent, PointerEvent, ReactNode } from "react";
import { palettes } from "../modules/design/contracts";
import type { DesignDocument } from "../modules/design/contracts";
import { foldCard, panelLabels, splitCardNote } from "../modules/design/folded-card";
import type { PanelName } from "../modules/design/folded-card";
import { FoldedCard3D } from "./FoldedCard3D";
import { EnvelopeFace } from "./EnvelopeFace";
import { fontFamily } from "../modules/design/fonts";
import { useEdition } from "./EditionArt";
import { DesignCanvas } from "./DesignEditor";
import { useReducedMotion } from "./KeepsakeCard";

export function CardViewer({
  design, artUrl, fallbackArtUrl, sender, recipient, sentAt, note, children, sealed = false,
  previewSender = false, nativeFullscreen = false, popup, onOpen, label = "Preview your card", triggerText = label, toolbarTitle = label, tile, actions, onViewing, onBrowse, position, openFromTile = false, envelopeTile = false,
}: {
  design: DesignDocument;
  artUrl?: string;
  fallbackArtUrl?: string;
  sender?: string;
  recipient?: string;
  sentAt?: string;
  note?: string;
  children?: ReactNode;
  sealed?: boolean;
  previewSender?: boolean;
  nativeFullscreen?: boolean;
  popup?: readonly PopUpLayer[];
  onOpen?: () => void;
  label?: string;
  triggerText?: ReactNode;
  toolbarTitle?: string;
  tile?: ReactNode;
  openFromTile?: boolean;
  envelopeTile?: boolean;
  actions?: ReactNode;
  onViewing?: (open: boolean) => void;
  onBrowse?: (direction: -1 | 1) => void;
  position?: { current: number; total: number };
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const scrollArea = useRef<HTMLDivElement>(null);
  const stack = useRef<HTMLDivElement>(null);
  const envelope = useRef<HTMLButtonElement>(null);
  const transition = useRef<Animation | null>(null);
  const sequence = useRef(0);
  const currentPage = useRef(0);
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const backdropTouch = useRef<{ x: number; y: number } | null>(null);
  const [active, setActive] = useState(false);
  const [phase, setPhase] = useState<"sealed" | "opening" | "pages">("sealed");
  const [page, setPage] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [poster, setPoster] = useState(false);
  const edition = useEdition(design.edition);
  const [ready, setReady] = useState(false);
  const [settledPage, setSettledPage] = useState(-1);
  const [showEffect, setShowEffect] = useState(false);
  const effectPlayed = useRef(false);
  const concept = findCardConcept(design.template);
  const effect = concept && "on_open" in concept ? concept.on_open : "";

  const [wide, setSpread] = useState(false);
  const reduced = useReducedMotion();
  const card = foldCard(design);
  const palette = palettes[design.palette];
  const colors = {
    "--viewer-seal": card.envelope.sealColor || palette.accent,
    "--viewer-address-font": fontFamily(design.font),
    "--viewer-backdrop": card.envelope.backdrop,
    "--viewer-paper": design.background || palette.paper,
    "--viewer-ink": palette.ink,
    "--viewer-accent": palette.accent,
    "--viewer-envelope": card.envelope.color || palette.paper,
  } as CSSProperties;
  const [previewName, setPreviewName] = useState("");
  const senderName = sender?.trim() || (previewSender ? previewName.trim() : "");
  const previewOnly = label.startsWith("Preview");
  const message = note ?? card.pages.insideRight.text;
  const pieces = splitCardNote(message);
  const embedded = !!edition?.layers.some(l => l.panel === "front" && l.sequence?.envelopeReveal);
  const spread = wide && !embedded;
  const skipLeft = !embedded && !spread && !card.edition && !card.blocks.some(block => block.panel === "insideLeft" && !block.hidden && block.text.trim()) &&
    !card.images?.some(image => image.panel === "insideLeft" && !image.hidden);
  const currentNumber = (index: number) => index + 1 - (skipLeft && index > 1 ? 1 : 0);
  const panels: { face: PanelName; label: string; content?: string }[] = [
    { face: "front", label: panelLabels.front },
    { face: "insideLeft", label: panelLabels.insideLeft },
    { face: "insideRight", label: panelLabels.insideRight, content: pieces[0] || "" },
    ...pieces.slice(1).map(content => ({ face: "insideRight" as const, label: "Message continued", content })),
    { face: "back", label: panelLabels.back },
  ];
  if (embedded) {
    // Keep any content the sender added, including message continuations.
    for (let i = panels.length - 1; i > 0; i--) {
      const { face, content } = panels[i];
      if (!content?.trim() && !card.pages[face].elements.length &&
          !edition?.layers.some(l => l.panel === face) &&
          !card.images?.some(image => image.panel === face && !image.hidden) &&
          !card.blocks.some(b => b.panel === face && b.id !== "message" && !b.hidden && b.text.trim()) &&
          !(face === "insideRight" && (senderName || sentAt || popup?.length)))
        panels.splice(i, 1);
    }
  }
  const displayPage = Math.min(page,panels.length-1);
  useEffect(() => {
    if (page !== displayPage) showPage(displayPage);
    if (embedded && phase !== "pages") { interrupt(); setPhase("pages"); }
  }, [embedded, phase, displayPage, page]);
  useEffect(() => {
    const stage = scrollArea.current;
    if (!active || !stage) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSpread(width >= 480 && height * 5 / 7 >= 240);
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, [active]);
  useEffect(() => {
    if (active && phase === "pages") closeButton.current?.focus();
  }, [active, phase]);
  useEffect(() => {
    if (!active) return;
    const root = document.documentElement;
    const meta = document.querySelector('meta[name="theme-color"]');
    const previous = meta?.getAttribute("content");
    root.classList.add("card-viewer-open");
    meta?.setAttribute("content", card.envelope.color || palette.paper);
    return () => {
      root.classList.remove("card-viewer-open");
      if (previous !== null && previous !== undefined) meta?.setAttribute("content", previous);
    };
  }, [active, card.envelope.color, palette.paper]);
  function interrupt() {
    sequence.current += 1;
    transition.current?.cancel();
    transition.current = null;
  }
  async function imagesReady(node: ParentNode) {
    await Promise.allSettled(Array.from(node.querySelectorAll("img"), image => image.decode()));
  }
  function showPage(target: number) {
    currentPage.current = target;
    setPage(target);
    setZoom(false);
    scrollArea.current?.scrollTo(0, 0);
  }
  function go(next: number) {
    if (!ready || phase !== "pages") return;
    const target = Math.min(Math.max(0, next), panels.length - 1);
    if (target === currentPage.current) return;
    showPage(target);
    if (reduced) stack.current?.animate([{ opacity: .82 }, { opacity: 1 }], { duration: 150 });
  }
  useEffect(() => {
    if (!active || !stack.current) return;
    let mounted = true;
    const node = stack.current;
    for (const image of node.querySelectorAll("img")) image.loading = "eager";
    void imagesReady(node).then(() => { if (mounted) setReady(true); });
    return () => { mounted = false; };
  }, [active, design.template, artUrl, fallbackArtUrl]);
  useEffect(() => {
    if (!active || phase !== "pages") return;
    const timer = window.setTimeout(() => setSettledPage(page), reduced ? 0 : 720);
    return () => window.clearTimeout(timer);
  }, [active, phase, page, reduced]);
  useEffect(() => {
    if (reduced || !active || phase !== "pages" || page === 0 || page >= panels.length - 1 || !effect || effectPlayed.current) return;
    const timer = window.setTimeout(() => {
      effectPlayed.current = true;
      setShowEffect(true);
    }, 700);
    return () => window.clearTimeout(timer);
  }, [active, phase, page, reduced, effect, panels.length]);
  useEffect(() => {
    if (!showEffect) return;
    const timer = window.setTimeout(() => setShowEffect(false), 2350);
    return () => window.clearTimeout(timer);
  }, [showEffect]);
  function open() {
    interrupt();
    effectPlayed.current = false;
    setShowEffect(false);
    setReady(false);
    if (!sealed || embedded) onOpen?.();
    showPage(0);
    setSettledPage(embedded ? 0 : -1);
    setPhase(sealed && !embedded ? "sealed" : "pages");
    dialog.current?.showModal();
    setActive(true);
    onViewing?.(true);
  }
  function skip() {
    interrupt();
    if (phase === "sealed") onOpen?.();
    setPhase("pages");
  }
  async function reveal(openInside = false) {
    if (phase !== "sealed" || transition.current) return;
    const leaf = stack.current;
    const pocket = envelope.current;
    if (!leaf || !pocket) return skip();
    const opening = ++sequence.current;
    const element = dialog.current;
    if (nativeFullscreen && element?.requestFullscreen && document.fullscreenEnabled)
      void element.requestFullscreen().catch(() => {});
    await imagesReady(leaf);
    if (opening !== sequence.current) return;
    onOpen?.();
    const goal = (leaf.querySelector(".card-viewer-front") ?? leaf).getBoundingClientRect();
    const start = pocket.getBoundingClientRect();
    function finishOpening() {
      if (openInside) showPage(spread && !skipLeft ? 1 : 2);
      setPhase("pages");
    }
    if (!goal.width || reduced || !leaf.animate) {
      finishOpening();
      if (leaf.animate) leaf.animate([{ opacity: .3 }, { opacity: 1 }], { duration: 200 });
      return;
    }
    const scale = Math.min(.88, start.width * .60 / goal.width);
    const x = start.x + start.width / 2 - (goal.x + goal.width / 2);
    const y = start.y + start.height * .42 - (goal.y + goal.height / 2);
    leaf.style.transformOrigin = "center";
    const motion = leaf.animate([
      { transform: `translate(${x}px, ${y}px) scale(${scale})`, opacity: 0, offset: 0 },
      { transform: `translate(${x}px, ${y}px) scale(${scale})`, opacity: 0, offset: .32 },
      { transform: `translate(${x}px, ${y - 12}px) scale(${scale})`, opacity: 1, offset: .41 },
      { transform: `translate(${x}px, ${y - start.height * .38}px) scale(${scale})`, opacity: 1, offset: .60, easing: "cubic-bezier(.30,.28,.42,1)" },
      { transform: "translate(0,0) scale(1)", opacity: 1, offset: 1 },
    ], { duration: 1550, fill: "both" });
    transition.current = motion;
    setPhase("opening");
    try {
      await motion.finished;
      if (opening !== sequence.current) return;
      finishOpening();
      requestAnimationFrame(() => motion.cancel());
    } catch { /* The viewer closed during opening. */ }
    finally { if (opening === sequence.current) transition.current = null; }
  }
  useEffect(() => {
    if (!active || !sealed || embedded || !(openFromTile || envelopeTile)) return;
    let begin = 0;
    const paint = requestAnimationFrame(() => {
      begin = requestAnimationFrame(() => void reveal(true));
    });
    return () => { cancelAnimationFrame(paint); cancelAnimationFrame(begin); };
  }, [active, sealed, openFromTile, embedded, envelopeTile]);
  function close() {
    interrupt();
    if (document.fullscreenElement === dialog.current) void document.exitFullscreen().catch(() => {});
    setActive(false);
    // The native close event is queued. Preserve focus if the user has already moved on.
    if (document.activeElement === document.body || dialog.current?.contains(document.activeElement)) {
      trigger.current?.focus();
    }
    onViewing?.(false);
  }
  function browse(direction: -1 | 1) {
    if (!position || position.current + direction < 1 || position.current + direction > position.total) return;
    dialog.current?.close();
    window.setTimeout(() => onBrowse?.(direction), 0);
  }
  function key(event: KeyboardEvent) {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (onBrowse && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
      event.preventDefault();
      browse(event.key === "ArrowRight" ? 1 : -1);
      return;
    }
    if (phase !== "pages" || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    if (event.key === "Home") go(0);
    else if (event.key === "End") go(panels.length - 1);
    else step(event.key === "ArrowRight" ? 1 : -1);
  }
  const last = panels.length - 1;
  const insideSpread = spread && page > 0 && page < last;
  function visibleAtRest(index: number) {
    const left = page % 2 ? page : page - 1;
    return insideSpread ? index === left || index === left + 1 : index === page;
  }
  function step(direction: -1 | 1) {
    const current = currentPage.current;
    if (spread && current > 0 && current < last) {
      const left = current % 2 ? current : current - 1;
      go(direction < 0 ? Math.max(0, left - 2) : Math.min(last, left + 2));
    } else if (spread && direction < 0 && current === last) {
      go(last % 2 ? last - 2 : last - 1);
    } else {
      const next = current + direction;
      go(skipLeft && next === 1 ? next + direction : next);
    }
  }
  function swipe(event: PointerEvent) {
    const start = pointer.current;
    pointer.current = null;
    if (!start || zoom || event.pointerType === "mouse") return;
    const delta = event.clientX - start.x;
    if (Math.abs(delta) > 45 && Math.abs(delta) > Math.abs(event.clientY - start.y)) {
      swiped.current = true;
      if (onBrowse && (start.x < 36 || start.x > innerWidth - 36)) browse(delta < 0 ? 1 : -1);
      else step(delta < 0 ? 1 : -1);
    }
  }
  return <>
    <button ref={trigger} type="button" className={tile || envelopeTile ? "card-viewer-trigger vault-cover" : "secondary card-viewer-trigger"} aria-label={label} onClick={open}>
      {envelopeTile ? <span className="studio-envelope-preview envelope-sample" data-liner={card.envelope.liner} style={colors} aria-hidden="true">
        <span className="viewer-envelope"><EnvelopeFace envelope={card.envelope} recipient={recipient ?? card.envelope.to} preview /></span>
      </span> : tile ?? triggerText}
    </button>
    {typeof document !== "undefined" && createPortal(<dialog ref={dialog} aria-label={previewOnly ? label : toolbarTitle} aria-modal="true" className="card-viewer" onClose={close} onKeyDown={key}
      onTouchStart={event => {
        if (event.target instanceof Element && !event.target.closest("button, .card3d-face")) {
          const point = event.touches[0];
          if (point) backdropTouch.current = { x: point.clientX, y: point.clientY };
        }
      }}
      onTouchEnd={event => {
        const point = event.changedTouches[0];
        const start = backdropTouch.current;
        if (point && start && point.clientY - start.y >= 80 &&
            Math.abs(point.clientX - start.x) < point.clientY - start.y) dialog.current?.close();
        backdropTouch.current = null;
      }}
      data-reduced={reduced} style={colors}>
      {active && <div className="card-viewer-layout" data-phase={phase}>
        <header className="card-viewer-toolbar">
          <span>{toolbarTitle}</span>
          {previewSender && !sender?.trim() && <label className="viewer-signed-as">Signed as<input className="viewer-preview-name"
            placeholder="Your name" maxLength={80} value={previewName} onChange={event => setPreviewName(event.target.value)} /></label>}
          {position && <div className="vault-viewer-position">
            <button type="button" className="secondary" aria-label="Previous card" disabled={position.current === 1} onClick={() => browse(-1)}>‹</button>
            <span>Card {position.current} of {position.total}</span>
            <button type="button" className="secondary" aria-label="Next card" disabled={position.current === position.total} onClick={() => browse(1)}>›</button>
          </div>}
          <button ref={closeButton} type="button" autoFocus className="secondary" onClick={() => dialog.current?.close()}>
            <span aria-hidden="true">×</span> Close
          </button>
        </header>
        {phase !== "pages" && <div className="card-envelope-stage" data-phase={phase} data-liner={card.envelope.liner}>
          <div className="card-envelope-fit">
          <button ref={envelope} type="button" className="viewer-envelope" onClick={() => void reveal()}>
            <EnvelopeFace envelope={card.envelope} recipient={recipient ?? card.envelope.to} sender={senderName} preview />
          </button>
          </div>
          <button type="button" className="secondary viewer-skip" onClick={skip}>Skip opening</button>
        </div>}
          <div ref={scrollArea} inert={phase !== "pages"} className="card-viewer-scroll" data-zoom={zoom} onDoubleClick={() => setZoom(!zoom)}
            onPointerDown={event => {
              swiped.current = false;
              pointer.current = {x: event.clientX, y: event.clientY};
            }} onPointerUp={swipe}
            onClick={event => {
              if (zoom || swiped.current || event.detail !== 1 || window.getSelection()?.toString() ||
                (event.target instanceof Element && event.target.closest("a, button"))) return;
              const bounds = event.currentTarget.getBoundingClientRect();
              const fraction = (event.clientX - bounds.left) / bounds.width;
              if (fraction < 1 / 3) step(-1);
              else if (fraction > 2 / 3) step(1);
            }}>
            <div ref={stack} className="card-viewer-pages" data-wide={spread}>
              <FoldedCard3D page={displayPage} wide={spread} faces={panels.map((panel, index) => ({
                label: panel.label,
                className: index === 0 ? "card-viewer-front" : "card-viewer-face",
                content: <>
                  <DesignCanvas value={card} face={panel.face}
                    still={poster || phase !== "pages" || settledPage !== page || !visibleAtRest(index)}
                    animate={phase === "pages" && visibleAtRest(index)} artUrl={artUrl} fallbackArtUrl={fallbackArtUrl}
                    noteOverride={panel.content} sender={senderName} sentAt={sentAt} label={panel.label} />
                  {(embedded ? panel.face === "insideRight" && panels[index-1]?.face !== "insideRight" : index === 2) && popup && <PopUpLayers layers={popup}
                    open={phase === "pages" && visibleAtRest(index)} />}
                </>,
              }))} />
              {showEffect && !reduced && phase === "pages" && page > 0 && page < panels.length - 1 && <OpenEffect description={effect} />}
            </div>
          </div>
          <nav hidden={panels.length === 1} style={panels.length === 1 ? { visibility: "hidden" } : undefined} inert={phase !== "pages"} className="card-viewer-navigation" aria-label="Card pages">
            <button type="button" className="secondary" disabled={!ready || page === 0} onClick={() => step(-1)}>Previous</button>
            <div className="card-viewer-dots">{panels.map((panel, index) => skipLeft && index === 1 ? null : <button key={index} type="button"
              disabled={!ready} aria-label={panel.label + ", page " + currentNumber(index)} aria-current={page === index ? "page" : undefined}
              onClick={() => go(index)} />)}</div>
            <button type="button" className="secondary" disabled={!ready || page === panels.length - 1} onClick={() => step(1)}>Next</button>
          </nav>
          <p className="sr-only" aria-live="polite">{insideSpread ? "Inside spread, page " + (page + 1) : `${panels[displayPage].label}, page ${currentNumber(page)} of ${currentNumber(last)}`}</p>
          <div inert={phase !== "pages"} className="card-viewer-actions">
            {!reduced && edition?.layers.some(l => l.sequence && l.panel === panels[page]?.face) &&
              <button type="button" className="text-link" aria-pressed={poster} onClick={() => setPoster(!poster)}>
                {poster ? "Replay animation" : "Show still design"}
              </button>}
            <button type="button" className="text-link" aria-pressed={zoom} onClick={() => setZoom(!zoom)}>{zoom ? "Fit to screen" : "Zoom"}</button>
            {actions}
            {sealed && !embedded && page === panels.length - 1 && <>
              <button type="button" className="text-link" onClick={() => { interrupt(); showPage(0); setPhase("sealed"); }}>Replay</button>
              {children}
            </>}
          </div>
      </div>}
    </dialog>, document.body)}
  </>;
}
