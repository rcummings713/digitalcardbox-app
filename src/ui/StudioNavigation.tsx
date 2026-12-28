import { useEffect, useRef, useState } from "react";
import { StudioIcon } from "./StudioIcons";
import type { DesignDocument } from "../modules/design/contracts";
import { EditionArt } from "./EditionArt";
import { useEditorTemplates } from "./editorTemplates";
import { createDesign, palettes, designPhotos } from "../modules/design/contracts";
import { designPanel, panelLabels, panelNames, textPanel, paperFinish } from "../modules/design/folded-card";
import type { PanelName } from "../modules/design/folded-card";
import { TemplateArt } from "./TemplateArt";
import { CardInteriorArt } from "./CardInteriorArt";
import { PanelDecor } from "./PanelDecor";
import { fontFamily } from "../modules/design/fonts";
import { textAppearance, photoAppearance } from "./SelectionTools";

// The navigator is a small, non-interactive proof. Only the active sheet owns edit controls.
function Proof({ value, face, art }: { value: DesignDocument; face: PanelName; art?: string }) {
  const panel = designPanel(value, face);
  const palette = palettes[value.palette];
  const paper = paperFinish(panel?.paper)?.color || value.background || palette.paper;
  return <span className="sheet-proof" aria-hidden="true" style={{ background: paper, color: palette.ink }}>
    {face === "front" ? <>
      <TemplateArt id={value.template} ink={palette.ink} accent={palette.accent} paper={paper}
        thumbnail saveDate={!!value.variant} lettering={value.blocks.some(block => block.id === "lettering-hook")} />
      {art && !value.images?.some(image => image.source === "upload") && <img alt="" src={art} />}
    </> : face !== "back" && value.template !== "blank" &&
      <CardInteriorArt template={value.template} right={face === "insideRight"} paper={paper} />}
    {value.edition && <EditionArt id={value.edition} face={face} />}
    <PanelDecor panel={panel} />
    {value.images?.map(image => {
      const src = image.source === "upload" ? art : designPhotos[image.source].url;
      return !image.hidden && (image.panel || "front") === face && src && <img key={image.id} alt="" src={src}
        style={{ left: image.x + "%", top: image.y + "%", width: image.width + "%", height: image.height + "%",
          objectFit: image.fit, objectPosition: (image.focusX ?? 50) + "% " + (image.focusY ?? 50) + "%",
          rotate: (image.rotation || 0) + "deg", opacity: image.opacity, filter: photoAppearance(image), scale: (image.flipX ? -1 : 1) + " " + (image.flipY ? -1 : 1),
          zIndex: image.order ?? 2 }} />;
    })}
    {value.blocks.filter(b => !b.hidden && (value.kind !== "card" || textPanel(b) === face)).map(b =>
      <span key={b.id} style={{ left: b.x+"%", top: b.y+"%", width: b.width+"%", height: b.height+"%",
        fontFamily: fontFamily(b.font || value.font), fontSize: b.size/4+"cqw", color: b.color,
        textAlign: b.align, fontWeight: b.bold ? 700 : 400, fontStyle: b.italic ? "italic" : "normal",
        zIndex: b.order ?? 50, ...textAppearance(b) }}>{b.text}</span>)}
  </span>;
}

export function StudioPages({ value, face, art, choose, hide, grid }: {
  value: DesignDocument; face: PanelName | "envelope"; art?: string;
  choose: (name: PanelName | "envelope") => void; hide: () => void; grid: boolean;
}) {
  const card = value.kind === "card";
  return <div className="sheet-tray">
    <button className="tray-toggle" type="button" aria-label="Hide page thumbnails" onClick={hide}><StudioIcon name="Down" /></button>
    <nav className="studio-page-strip" aria-label={card ? "Card panels" : "Pages"}>
      {(card ? panelNames : ["front"] as const).map((name, index) =>
        <button key={name} type="button" title={card ? panelLabels[name] : "Page 1"}
          aria-label={card ? panelLabels[name] : "Page 1"} aria-pressed={face === name} onClick={() => choose(name)}>
          <Proof face={name} value={value} art={art} />
          <span className="sheet-count">{card ? grid ? panelLabels[name] : name === "insideLeft" ? "Left" : name === "insideRight" ? "Right" : panelLabels[name] : index + 1}</span>
        </button>)}
      {card && <button type="button" aria-pressed={face === "envelope"} title="Envelope" aria-label="Envelope" onClick={() => choose("envelope")}>
        <span className="proof-envelope" style={{ background: value.envelope?.color || palettes[value.palette].paper }}>
          <StudioIcon name="To" />
        </span>
        <span className="sheet-count">Envelope</span>
      </button>}
    </nav>
  </div>;
}

export function StudioFooter({ zoom, onZoom, tray, toggleTray, grid, toggleGrid, number, total, full }: {
  zoom: number; onZoom: (zoom: number) => void; tray: boolean; toggleTray: () => void;
  grid: boolean; toggleGrid: () => void; number: number; total: number; full: () => void;
}) {
  const help = useRef<HTMLDialogElement>(null);
  const [timer, setTimer] = useState(0);
  useEffect(() => {
    if (!timer) return;
    const id = window.setTimeout(() => setTimer(s => s - 1), 1000);
    return () => clearTimeout(id);
  }, [timer]);
  return <div className="studio-footer">
    <button type="button" aria-pressed={!!timer} title={timer ? "Stop timer" : "Start five-minute timer"}
      onClick={() => setTimer(timer ? 0 : 300)}><StudioIcon name="Timer" />
      {timer ? Math.floor(timer / 60) + ":" + String(timer % 60).padStart(2,"0") : "Timer"}</button>
    <input aria-label="Zoom" type="range" min={25} max={250} value={zoom} onChange={e => onZoom(+e.target.value)} />
    <button type="button" title="Fit to page" aria-label="Fit to page" onClick={() => onZoom(100)}>{zoom}%</button>
    <button type="button" aria-pressed={tray} onClick={toggleTray}><StudioIcon name="Pages" /> Pages</button>
    <span>{number} / {total}</span>
    <button type="button" aria-label="Grid view" aria-pressed={grid} onClick={toggleGrid}><StudioIcon name="Grid" /></button>
    <button type="button" aria-label="Full screen" onClick={full}><StudioIcon name="Fullscreen" /></button>
    <button type="button" aria-label="Editing help" onClick={() => help.current?.showModal()}><StudioIcon name="Help" /></button>
    <dialog ref={help} aria-label="Editing help">
      <h2>Editing your design</h2>
      <p>Choose a page below the design. Tap text once to select it and again to type. Drag a layer to move it, or use the arrow keys to nudge it.</p>
      <p>Use Control or Command with Z to undo and Shift with Z to redo. Press Escape to cancel typing or clear the selection.</p>
      <button type="button" onClick={() => help.current?.close()}>Close</button>
    </dialog>
  </div>;
}

export function TemplatePanel({ value, guest, choose }: {
  value: DesignDocument; guest: boolean; choose: (design: DesignDocument) => void;
}) {
  const [query, setQuery] = useState("");
  const [count, setCount] = useState(12);
  const { items, options: originals, catalogStatus, retry } = useEditorTemplates(value, guest);
  if (catalogStatus === "loading") return <p role="status">Loading templates…</p>;
  if (catalogStatus === "failed") return <button type="button" onClick={retry}>Retry loading templates</button>;
  const options = [...items, ...originals].filter(item =>
    (item.name + " " + item.category).toLowerCase().includes(query.trim().toLowerCase()));
  return <>
    <input type="search" aria-label="Search templates" placeholder="Search templates" value={query}
      onChange={event => { setQuery(event.target.value); setCount(12); }} />
    <div className="studio-templates">
      {options.slice(0,count).map(item => {
        const sample = "design" in item ? item.design : createDesign(value.kind, value.occasion, item.id, value.variant);
        return <button type="button" key={item.id} title={item.name} aria-label={item.name} className="secondary"
          aria-pressed={item.id === (value.edition || value.template)} onClick={() => choose(sample)}>
          <Proof value={sample} face="front" />
          <span>{item.name}</span>
        </button>;
      })}
    </div>
    {!options.length && <p>No matching templates</p>}
    {options.length > count && <button type="button" className="secondary full" onClick={() => setCount(count+12)}>Show more</button>}
  </>;
}
