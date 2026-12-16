import { flushSync } from "react-dom";
import { useEffect, useId, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent, PointerEvent, ReactNode } from "react";
import { palettes } from "../modules/design/contracts";
import type { DesignDocument } from "../modules/design/contracts";
import { foldCard, panelLabels, splitCardNote } from "../modules/design/folded-card";
import type { PanelName } from "../modules/design/folded-card";
import { EnvelopeFace } from "./EnvelopeFace";
import { fontFamily } from "../modules/design/fonts";
import { DesignCanvas } from "./DesignEditor";
import { useReducedMotion } from "./KeepsakeCard";

export function CardViewer({
  design, artUrl, fallbackArtUrl, sender, recipient, sentAt, note, children, sealed = false,
  nativeFullscreen = false, onOpen, label = "Preview your card", triggerText = label, previewSender = false,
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
  previewSender?: boolean;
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
  const queuedPage = useRef<number | undefined>(undefined);
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const [active, setActive] = useState(false);
  const [previewName, setPreviewName] = useState("");
  const [phase, setPhase] = useState<"sealed" | "opening" | "pages">("sealed");
  const [page, setPage] = useState(0);
  const [zoom, setZoom] = useState(false);

  const [spread, setSpread] = useState(false);
  const reduced = useReducedMotion();
  const headingId = useId();
  const card = foldCard(design);
  const palette = palettes[design.palette];
  const senderName = sender?.trim() || (previewSender ? previewName.trim() : "");
  const message = note ?? card.pages.insideRight.text;
  const pieces = splitCardNote(message);
  const panels: { face: PanelName; label: string; content?: string }[] = [
    { face: "front", label: panelLabels.front },
    { face: "insideLeft", label: panelLabels.insideLeft },
    { face: "insideRight", label: panelLabels.insideRight, content: pieces[0] || "" },
    ...pieces.slice(1).map(content => ({ face: "insideRight" as const, label: "Message continued", content })),
    { face: "back", label: panelLabels.back },
  ];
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
    queuedPage.current = undefined;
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
  async function go(next: number) {
    const target = Math.min(Math.max(0, next), panels.length - 1);
    const leaf = stack.current;
    if (transition.current) { queuedPage.current = target; return; }
    if (target === currentPage.current) return;
    if (reduced || !leaf?.animate || zoom) return showPage(target);
    const turn = ++sequence.current;
    const direction = target > currentPage.current ? -1 : 1;
    const current = currentPage.current;
    const last = panels.length - 1;
    const outside = [0, last].includes(current) ? current : target;
    const inside = outside === current ? target : current;
    const isFold = spread && (outside === 0 || outside === last) && (inside === 1 || inside === 2);
    if (isFold) {
      const cover = leaf.children[outside];
      const lining = leaf.children[outside === 0 ? 1 : 2];
      const overlay = document.createElement("div");
      overlay.className = "viewer-hinged-leaf";
      overlay.dataset.edge = outside === 0 ? "right" : "left";
      overlay.setAttribute("aria-hidden", "true");
      overlay.inert = true;
      for (const face of [cover, lining]) {
        const copy = face.cloneNode(true) as HTMLElement;
        copy.hidden = false;
        copy.removeAttribute("aria-label");
        overlay.append(copy);
      }
      if (current === outside) flushSync(() => showPage(target));
      leaf.append(overlay);
      const end = outside === 0 ? -180 : 180;
      const motion = overlay.animate(
        [{ transform: "rotateY(0deg)" }, { transform: `rotateY(${end}deg)` }],
        { duration: 560, direction: current === outside ? "normal" : "reverse", easing: "ease-in-out", fill: "both" },
      );
      transition.current = motion;
      try {
        await motion.finished;
        if (turn === sequence.current && current !== outside) flushSync(() => showPage(target));
      } catch { /* The viewer closed while the leaf was turning. */ }
      finally {
        overlay.remove();
        if (turn === sequence.current) finishTurn();
      }
      return;
    }
    leaf.style.transformOrigin = direction < 0 ? "left center" : "right center";
    const exit = leaf.animate(
      [{ transform: "rotateY(0deg)" }, { transform: `rotateY(${direction * 90}deg)` }],
      { duration: 210, easing: "ease-in", fill: "forwards" },
    );
    transition.current = exit;
    try {
      await exit.finished;
      if (turn !== sequence.current) return;
      flushSync(() => showPage(target));
      exit.cancel();
      const enter = leaf.animate(
        [{ transform: `rotateY(${direction * -90}deg)` }, { transform: "rotateY(0deg)" }],
        { duration: 260, easing: "ease-out" },
      );
      transition.current = enter;
      await enter.finished;
    } catch { /* The viewer closed during the turn. */ }
    finally {
      if (turn === sequence.current) {
        finishTurn();
      }
    }
  }
  function finishTurn() {
    transition.current = null;
    const queued = queuedPage.current;
    queuedPage.current = undefined;
    if (queued !== undefined) void go(queued);
  }
  function open() {
    interrupt();
    onOpen?.();
    showPage(0);
    setPhase(sealed ? "sealed" : "pages");
    dialog.current?.showModal();
    setActive(true);
  }
  function skip() {
    interrupt();
    setPhase("pages");
  }
  async function reveal() {
    if (phase !== "sealed") return skip();
    const leaf = stack.current;
    const pocket = envelope.current;
    if (!leaf || !pocket) return skip();
    const opening = ++sequence.current;
    const element = dialog.current;
    if (nativeFullscreen && element?.requestFullscreen && document.fullscreenEnabled)
      void element.requestFullscreen().catch(() => {});
    await imagesReady(leaf);
    if (opening !== sequence.current) return;
    const goal = leaf.getBoundingClientRect();
    const start = pocket.getBoundingClientRect();
    if (!goal.width || reduced || !leaf.animate) {
      setPhase("pages");
      if (leaf.animate) leaf.animate([{ opacity: .3 }, { opacity: 1 }], { duration: 180 });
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
      flushSync(() => setPhase("pages"));
      motion.cancel();
    } catch { /* The viewer closed or skipped the opening. */ }
    finally { if (opening === sequence.current) transition.current = null; }
  }
  function close() {
    interrupt();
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
  const visiblePanel = (index: number) => insideSpread ? index === 1 || index === 2 : index === page;
  return <>
    <button ref={trigger} type="button" className="secondary card-viewer-trigger" aria-label={label} onClick={open}>{triggerText}</button>
    <dialog ref={dialog} aria-labelledby={headingId} aria-modal="true" className="card-viewer" onClose={close} onKeyDown={key}
      data-reduced={reduced} style={{ "--viewer-seal": card.envelope.sealColor || palette.accent,
        "--viewer-address-font": fontFamily(design.font), "--viewer-backdrop": card.envelope.backdrop || design.background || palette.paper, "--viewer-paper": design.background || palette.paper, "--viewer-ink": palette.ink, "--viewer-accent": palette.accent, "--viewer-envelope": card.envelope.color || palette.paper } as CSSProperties}>
      {active && <div className="card-viewer-layout" data-phase={phase}>
        <header className="card-viewer-toolbar">
          <span id={headingId}>{label}</span>
          {previewSender && !sender?.trim() && <label className="viewer-signed-as">Signed as<input className="viewer-preview-name"
            placeholder="Your name" maxLength={80} value={previewName} onChange={event => setPreviewName(event.target.value)} /></label>}
          <button ref={closeButton} type="button" autoFocus className="secondary" onClick={() => dialog.current?.close()}>Close</button>
        </header>
        {phase !== "pages" && <div className="card-envelope-stage" data-phase={phase} data-liner={card.envelope.liner}>
          <div className="card-envelope-fit">
          <button ref={envelope} type="button" className="viewer-envelope" onClick={() => void reveal()}>
            <EnvelopeFace envelope={card.envelope} recipient={recipient} sender={senderName} preview />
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
              if (zoom || swiped.current || event.detail !== 1 || window.getSelection()?.toString()) return;
              const bounds = event.currentTarget.getBoundingClientRect();
              const fraction = (event.clientX - bounds.left) / bounds.width;
              if (fraction < 1 / 3) step(-1);
              else if (fraction > 2 / 3) step(1);
            }}>
            <div ref={stack} className="card-viewer-pages" data-spread={insideSpread}>
              {panels.map((panel, index) => (
                <article key={index} hidden={!visiblePanel(index)} aria-label={panel.label}
                  className={index === 0 ? "card-viewer-front" : "card-viewer-face"}>
                  <DesignCanvas value={card} face={panel.face} artUrl={artUrl} fallbackArtUrl={fallbackArtUrl}
                    noteOverride={panel.content} sender={senderName} sentAt={sentAt} label={panel.label} />
                </article>
              ))}
            </div>
          </div>
          <nav inert={phase !== "pages"} className="card-viewer-navigation" aria-label="Card pages">
            <button type="button" className="secondary" disabled={page === 0} onClick={() => step(-1)}>Previous</button>
            <div className="card-viewer-dots">{panels.map((panel, index) => <button key={index} type="button"
              aria-label={panel.label + ", page " + (index + 1)} aria-current={page === index ? "page" : undefined}
              onClick={() => go(index)} />)}</div>
            <button type="button" className="secondary" disabled={page === panels.length - 1} onClick={() => step(1)}>Next</button>
          </nav>
          <p className="sr-only" aria-live="polite">{insideSpread ? "Inside, pages 2 and 3" : `${panels[page]!.label}, page ${page + 1} of ${panels.length}`}</p>
          <div inert={phase !== "pages"} className="card-viewer-actions">
            <button type="button" className="text-link" aria-pressed={zoom} onClick={() => setZoom(!zoom)}>{zoom ? "Fit to screen" : "Zoom"}</button>
            {sealed && page === panels.length - 1 && <>
              <button type="button" className="text-link" onClick={() => { interrupt(); showPage(0); setPhase("sealed"); }}>Replay</button>
              {children}
            </>}
          </div>
      </div>}
    </dialog>
  </>;
}
