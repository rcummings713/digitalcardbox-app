import { ElementArtwork } from "./ElementArtwork";
import { createImageLayer, LibraryPhoto } from "./DesignImages";
import { useId, useState } from "react";
import { designPhotos, maxDesignImages, palettes, photoLibrary } from "../modules/design/contracts";
import type { DesignDocument, DesignImage } from "../modules/design/contracts";
import { designPanel, withPanel, foldCard, pageTextures, paperFinish } from "../modules/design/folded-card";
import type { CardPanel, PanelElement, PanelName } from "../modules/design/folded-card";

const layouts = ["Photo on top", "Arch photo", "Full-bleed photo", "Centered type", "Border", "Photo collage"] as const;
const starterPhotos = ["bridalFlowers", "weddingTable", "birthdayCake", "babyDetails", "weddingTable", "graduationCap"] as const;
const groups = [
  ["Shapes and lines", ["rectangle", "circle", "arch", "divider", "border", "scallop", "polaroid"]],
  ["Illustrations", ["botanical", "balloons", "rings", "stars", "graduation", "candle", "cupcake", "daisy", "crescent"]],
  ["Stickers and seals", ["seal", "ribbon", "stamp", "confetti", "heart", "gift", "sparkler", "clover", "sunglasses"]],
  ["Photo decorations", ["flowers", "celebration", "tea"]],
] satisfies readonly [string, readonly PanelElement["style"][]][];

export function DesignElements({ value, page, onChange, selectedId, onSelect, onSelectPhoto }: {
  value: DesignDocument;
  page: PanelName;
  onChange: (next: DesignDocument) => void;
  selectedId: string;
  onSelect: (id: string) => void;
  onSelectPhoto: (id: string) => void;
}) {
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const stockPhotos = Object.entries(photoLibrary).filter(([, photo]) => photo.label.toLowerCase().includes(query));
  const selectId = useId();
  const card = value;
  const panel = designPanel(value, page);
  const selected = panel.elements.find(element => element.id === selectedId) || panel.elements.at(-1);
  function update(patch: Partial<CardPanel>) {
    onChange(withPanel(card, page, { ...panel, ...patch }));
  }
  function layer(style: PanelElement["style"], patch: Partial<PanelElement> = {}): PanelElement {
    return { id: crypto.randomUUID(), style, x: 26, y: 22, width: 48, height: 32,
      color: palettes[card.palette].accent, rotation: 0, opacity: 0.85, stroke: 2, locked: false, ...patch };
  }
  function add(style: PanelElement["style"]) {
    const next = layer(style, style === "border" ? { x: 6, y: 5, width: 88, height: 90 } : {});
    onSelect(next.id);
    update({ elements: [...panel.elements, next] });
  }
  function change(patch: Partial<PanelElement>) {
    if (selected) update({ elements: panel.elements.map(element => element.id === selected.id ? { ...element, ...patch } : element) });
  }
  function move(direction: -1 | 1) {
    if (!selected || selected.locked) return;
    const items = [...panel.elements];
    const index = items.indexOf(selected);
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    [items[index], items[target]] = [items[target]!, items[index]!];
    update({ elements: items });
  }
  function starter(index: number) {
    const existingPhotos = card.images || [];
    const source = starterPhotos[index]!;
    const photo = existingPhotos.find(image => image.source === "upload") || existingPhotos[0] || {
      source, id: "image-starter", alt: designPhotos[source].label, fit: "cover",
    } as const;
    const image = (x: number, y: number, width: number, height: number, extra: Partial<DesignImage> = {}): DesignImage =>
      ({ ...photo, x, y, width, height, frame: undefined, ...extra });
    const border = layer("border", { x: 6, y: 5, width: 88, height: 90, opacity: 1 });
    const headline = (index === 2 ? "A day to remember" : "With love");
    const typed = card.blocks.find(block => block.id === "heading");
    const otherBlocks = card.blocks.filter(block => block.id !== "heading").slice(0, 5)
      .map(block => block.id === "message" && block.text === "Tap to add your words" ? { ...block, text: "" } : block);
    const images = index === 0 ? [image(10, 8, 80, 42, {frame:"rounded"})]
      : index === 1 ? [image(18, 8, 64, 47, {frame:"arch"})]
      : index === 2 ? [image(0, 0, 100, 100)]
      : index === 5 ? [image(8, 9, 42, 33, {frame:"rounded"}),
        image(52, 9, 40, 33, {id:"image-starter-two",source:"birthdayCake",alt:designPhotos.birthdayCake.label,frame:"rounded"}),
        image(8, 45, 84, 23, {id:"image-starter-three",source:"babyDetails",alt:designPhotos.babyDetails.label,frame:"rounded"})]
      : existingPhotos;
    const paper = index === 3 ? "linen" as const : panel.paper;
    const elements = index === 4 && panel.elements.length < 40 ? [border, ...panel.elements] : panel.elements;
    onChange({ ...card, images, blocks: [...otherBlocks, {
      id:"heading", label:"Headline", text: typed?.text || headline, x: 12,
      y: index === 5 ? 72 : index < 3 ? 61 : 24,
      width: 76, height: 16, size: 28, align: "center", font: "script", color: index === 2 ? "#fffaf3" : undefined,
    }], pages: { ...foldCard(card).pages, front: { ...panel, paper, elements } } });
  }
  return <div className="studio-elements">
    <label><span className="sr-only">Search elements</span>
      <input type="search" placeholder="Search elements" value={search} onChange={event => setSearch(event.target.value)} />
    </label>
    {groups.map(([title, types], index) => {
      const matches = types.filter(type => type.includes(query));
      const showGroup = !!query || index === 0;
      return matches.length ? <details key={title} open={showGroup}><summary>{title}</summary>
        <div className="studio-elements-grid">{matches.map(type => <button key={type} type="button"
          className="secondary" disabled={panel.elements.length >= 40} onClick={() => add(type)}>
          <span className="element-thumbnail" data-decoration={type} aria-hidden="true"><ElementArtwork type={type} /></span>
          {type === "border" ? "Border shape" : type[0].toUpperCase() + type.slice(1)}
        </button>)}</div>
      </details> : null;
    })}
    {stockPhotos.length > 0 && <details open={!!query}><summary>Stock photos</summary>
      <div className="studio-image-library">
        {stockPhotos.map(([key, photo]) => (
          <button key={key} type="button" className="secondary"
            disabled={(value.images?.length || 0) >= maxDesignImages}
            onClick={() => {
              const image = createImageLayer(key as keyof typeof photoLibrary);
              if (value.kind === "card") image.panel = page;
              onChange({ ...value, images: [...(value.images || []), image] });
              onSelectPhoto(image.id);
            }}>
            <LibraryPhoto photo={photo} />{photo.label}
          </button>
        ))}
      </div>
    </details>}
    {card.kind === "card" && page === "front" && <fieldset><legend>Starter layouts</legend>
      <div className="studio-elements-grid">{layouts.map((label, index) =>
        <button key={label} type="button" className="secondary" onClick={() => starter(index)}>{label}</button>)}</div>
    </fieldset>}
    {card.kind === "card" && <label>Paper texture
      <select value={panel.paper} onChange={event => update({ paper: event.target.value as CardPanel["paper"] })}>
        {pageTextures.map(paper => <option key={paper} value={paper}>{paperFinish(paper)?.label ?? paper[0].toUpperCase() + paper.slice(1)}</option>)}
      </select>
    </label>}
    {selected && <fieldset>
      <legend>Selected element</legend>
      <label htmlFor={selectId}>Layer</label>
      <select id={selectId} value={selected.id} onChange={event => onSelect(event.target.value)}>
        {panel.elements.map((element, index) => <option key={element.id} value={element.id}>{index + 1}. {element.style}</option>)}
      </select>
      <label className="check"><input type="checkbox" checked={selected.locked} onChange={event => change({ locked: event.target.checked })} />Lock element</label>
      <fieldset disabled={selected.locked} className="studio-elements-grid">
        <legend>Appearance and position</legend>
        <label>Color<input type="color" value={selected.color} onChange={event => change({ color: event.target.value })} /></label>
        <label>Opacity<input type="range" min="0" max="1" step=".05" value={selected.opacity} onChange={event => change({ opacity: +event.target.value })} /></label>
        <label>Stroke<input type="range" min="0" max="12" value={selected.stroke} onChange={event => change({ stroke: +event.target.value })} /></label>
        <label>Rotate<input type="range" min="-180" max="180" value={selected.rotation} onChange={event => change({ rotation: +event.target.value })} /></label>
        <label>Horizontal position<input type="range" min="0" max={100 - selected.width} value={selected.x} onChange={event => change({ x: +event.target.value })} /></label>
        <label>Vertical position<input type="range" min="0" max={100 - selected.height} value={selected.y} onChange={event => change({ y: +event.target.value })} /></label>
        <label>Width<input type="range" min="1" max={100 - selected.x} value={selected.width} onChange={event => change({ width: +event.target.value })} /></label>
        <label>Height<input type="range" min="1" max={100 - selected.y} value={selected.height} onChange={event => change({ height: +event.target.value })} /></label>
        <button type="button" className="secondary" onClick={() => move(-1)}>Send backward</button>
        <button type="button" className="secondary" onClick={() => move(1)}>Bring forward</button>
        <button type="button" className="secondary" onClick={() => update({elements: panel.elements.filter(element => element.id !== selected.id)})}>Delete element</button>
      </fieldset>
    </fieldset>}
  </div>;
}
