import { fontFamily } from "../modules/design/fonts";
import { useEffect, useId, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent, PointerEvent, ReactNode } from "react";
import { palettes } from "../modules/design/contracts";
import type { DesignDocument } from "../modules/design/contracts";
import { foldCard, splitCardNote } from "../modules/design/folded-card";
import { cardFront, cardSuite, CardColophon, SuiteMotif } from "./CardSuite";
import { ElementArtwork } from "./ElementArtwork";
import { DesignCanvas } from "./DesignEditor";
import { useReducedMotion } from "./KeepsakeCard";
import { PanelDecor } from "./PanelDecor";

export function CardViewer({
  design, artUrl, fallbackArtUrl, sender, recipient, sentAt, note, children, sealed = false,
  nativeFullscreen = false, onOpen, label = "Preview your card", triggerText = label,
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
  nativeFullscreen?: boolean;
  onOpen?: () => void;
  label?: string;
  triggerText?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const scrollArea = useRef<HTMLDivElement>(null);
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const [active, setActive] = useState(false);
  const [phase, setPhase] = useState<"sealed" | "opening" | "pages">("sealed");
  const [page, setPage] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [fold, setFold] = useState<"open" | "close" | null>(null);
  const [spread, setSpread] = useState(false);
  const reduced = useReducedMotion();
  const headingId = useId();
  const card = foldCard(design);
  const palette = palettes[design.palette];
  const senderName = sender?.trim();
  const message = note ?? card.pages.insideRight.text;
  const pieces = splitCardNote(message);
  const long = pieces.length > 1;
  const panels = [
    { label: "Front", content: null },
    { label: "Inside left", content: long ? pieces[0] : card.pages.insideLeft.text || cardSuite(design).sentiment },
    { label: "Inside right", content: long ? pieces[1] : message },
    ...pieces.slice(2).map(content => ({ label: "Message continued", content })),
    { label: "Back", content: card.pages.back.text },
  ];
  useEffect(() => {
    const stage = scrollArea.current;
    if (!active || phase !== "pages" || !stage) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSpread(width >= 480 && height * 5 / 7 >= 240);
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, [active, phase]);
  useEffect(() => {
    if (phase !== "opening") return;
    const timer = window.setTimeout(() => setPhase("pages"), reduced ? 200 : 1450);
    return () => window.clearTimeout(timer);
  }, [phase, reduced]);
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
  function go(next: number) {
    const target = Math.min(Math.max(0, next), panels.length - 1);
    setFold(page === 0 && target === 1 ? "open" : target === panels.length - 1 && page > 0 && target !== page ? "close" : null);
    setPage(target);
    setZoom(false);
    scrollArea.current?.scrollTo(0, 0);
  }
  function open() {
    onOpen?.();
    go(0);
    setPhase(sealed ? "sealed" : "pages");
    dialog.current?.showModal();
    setActive(true);
  }
  function reveal() {
    if (phase === "opening") {
      setPhase("pages");
      return;
    }
    setPhase("opening");
    const element = dialog.current;
    if (nativeFullscreen && element?.requestFullscreen && document.fullscreenEnabled)
      void element.requestFullscreen().catch(() => {});
  }
  function close() {
    if (document.fullscreenElement === dialog.current) void document.exitFullscreen().catch(() => {});
    setActive(false);
    trigger.current?.focus();
  }
  function key(event: KeyboardEvent) {
    if (phase !== "pages" || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    if (event.key === "Home") go(0);
    else if (event.key === "End") go(panels.length - 1);
    else step(event.key === "ArrowRight" ? 1 : -1);
  }
  const insideSpread = spread && [1, 2].includes(page);
  function step(direction: -1 | 1) {
    go(insideSpread ? (direction < 0 ? 0 : 3) : page + direction);
  }
  function swipe(event: PointerEvent) {
    const start = pointer.current;
    pointer.current = null;
    if (!start || zoom || event.pointerType === "mouse") return;
    const delta = event.clientX - start.x;
    if (Math.abs(delta) > 45 && Math.abs(delta) > Math.abs(event.clientY - start.y)) {
      swiped.current = true;
      step(delta < 0 ? 1 : -1);
    }
  }
  function renderPanel(index: number) {
    const panel = panels[index]!;
    if (index === 0) return <div key="front" className="card-viewer-front">
      <DesignCanvas value={cardFront(design)}
        artUrl={artUrl} fallbackArtUrl={fallbackArtUrl} label="Card front" />
    </div>;
    const back = index === panels.length - 1;
    const decor = back ? card.pages.back : index === 1 ? card.pages.insideLeft : card.pages.insideRight;
    const font = design.blocks.find(block => block.id === "message")?.font || design.font;
    return <article key={panel.label + index} className="card-viewer-paper" aria-label={panel.label} style={{ "--viewer-message-font": fontFamily(font) } as CSSProperties}
      data-sentiment={index === 1 && !long}>
      <PanelDecor panel={decor} />
      <div className="card-suite-border" aria-hidden="true" />
      {!back && <SuiteMotif design={design} />}
      {panel.content && <p className="card-viewer-note">{panel.content}</p>}
      {senderName && index === (long ? panels.length - 2 : 2) && <p className="card-viewer-signature">{senderName}</p>}
      {back && <CardColophon design={design} sentAt={sentAt} />}
    </article>;
  }
  return <>
    <button ref={trigger} type="button" className="secondary card-viewer-trigger" aria-label={label} onClick={open}>{triggerText}</button>
    <dialog ref={dialog} aria-labelledby={headingId} aria-modal="true" className="card-viewer" onClose={close} onKeyDown={key}
      data-reduced={reduced} data-fold={fold || undefined} style={{ "--viewer-paper": palette.paper, "--viewer-ink": palette.ink, "--viewer-accent": palette.accent, "--viewer-envelope": card.envelope.color || palette.paper } as CSSProperties}>
      {active && <div className="card-viewer-layout" data-phase={phase}>
        <header className="card-viewer-toolbar">
          <span id={headingId}>{label}</span>
          <button ref={closeButton} type="button" autoFocus className="secondary" onClick={() => dialog.current?.close()}>Close</button>
        </header>
        {phase !== "pages" ? <div className="card-envelope-stage" data-phase={phase} data-liner={card.envelope.liner}>
          <div className="card-envelope-fit">
          {phase === "opening" && <div className="card-envelope-extract" aria-hidden="true">{renderPanel(0)}</div>}
          <button type="button" className="viewer-envelope" onClick={reveal}>
            <span className="viewer-envelope-flap" aria-hidden="true" />
            <span className="viewer-envelope-stamp" aria-hidden="true"><ElementArtwork type="stamp" /></span>
            <span className="viewer-envelope-seal" data-seal={card.envelope.seal} aria-hidden="true"><ElementArtwork type={card.envelope.seal === "wax" ? "seal" : card.envelope.seal} /></span>
            <span className="viewer-envelope-address">For {recipient || "you"}</span>
            {senderName && <span className="viewer-envelope-from">From {senderName}</span>}
            <strong className="viewer-open-prompt">Tap to open</strong>
          </button>
          </div>
          <button type="button" className="secondary viewer-skip" onClick={() => setPhase("pages")}>Skip opening</button>
        </div> : <>
          <div ref={scrollArea} className="card-viewer-scroll" data-zoom={zoom} onDoubleClick={() => setZoom(!zoom)}
            onPointerDown={event => {
              swiped.current = false;
              pointer.current = {x: event.clientX, y: event.clientY};
            }} onPointerUp={swipe}
            onClick={event => {
              if (zoom || swiped.current || event.detail !== 1 || window.getSelection()?.toString()) return;
              const bounds = event.currentTarget.getBoundingClientRect();
              const fraction = (event.clientX - bounds.left) / bounds.width;
              if (fraction < 1 / 3) step(-1);
              else if (fraction > 2 / 3) step(1);
            }}>
            <div className="card-viewer-pages" data-spread={insideSpread} key={insideSpread ? "inside" : page}>
              {insideSpread ? [renderPanel(1), renderPanel(2)] : renderPanel(page)}
              {fold && !reduced && <div className="card-turn" aria-hidden="true" inert
                onAnimationEnd={event => { if (event.target === event.currentTarget) setFold(null); }}>
                <div className="card-turn-front">{renderPanel(0)}</div>
                <div className="card-turn-reverse">{renderPanel(1)}</div>
              </div>}
            </div>
          </div>
          <nav className="card-viewer-navigation" aria-label="Card pages">
            <button type="button" className="secondary" disabled={page === 0} onClick={() => step(-1)}>Previous</button>
            <div className="card-viewer-dots">{panels.map((panel, index) => <button key={index} type="button"
              aria-label={panel.label + ", page " + (index + 1)} aria-current={page === index ? "page" : undefined}
              onClick={() => go(index)} />)}</div>
            <button type="button" className="secondary" disabled={page === panels.length - 1} onClick={() => step(1)}>Next</button>
          </nav>
          <p className="sr-only" aria-live="polite">{insideSpread ? "Inside, pages 2 and 3" : `${panels[page]!.label}, page ${page + 1} of ${panels.length}`}</p>
          <div className="card-viewer-actions">
            <button type="button" className="text-link" aria-pressed={zoom} onClick={() => setZoom(!zoom)}>{zoom ? "Fit to screen" : "Zoom"}</button>
            {sealed && page === panels.length - 1 && <>
              <button type="button" className="text-link" onClick={() => { go(0); setPhase("sealed"); }}>Replay</button>
              {children}
            </>}
          </div>
        </>}
      </div>}
    </dialog>
  </>;
}
