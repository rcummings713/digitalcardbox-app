import { useState } from "react";
import { designPhotos } from "../modules/design/contracts";
import type { DesignDocument, LayerPlacement } from "../modules/design/contracts";
import { designPanel, withPanel, textPanel } from "../modules/design/folded-card";
import type { PanelName } from "../modules/design/folded-card";

type Kind = "Text" | "Photos" | "Decor";
type Layer = LayerPlacement & { id: string; kind: Kind; label: string; depth: number };
const symbols = { Text: "Aa", Photos: "▧", Decor: "◇" } as const;

export function designLayers(value: DesignDocument, page: PanelName): Layer[] {
  const panel = designPanel(value, page);
  return [
    ...(value.template !== "blank" && page !== "back" ? [
      { id: "$template", label: "Template artwork", kind: "Decor" as const, locked: true, depth: 0 },
    ] : []),
    ...value.blocks.filter(item => (value.kind === "invitation" || textPanel(item) === page) && !(item.id === "inside-sentiment" && item.hidden && !item.text)).map((item, index): Layer => ({
      ...item, kind: "Text", label: item.text.trim().slice(0, 32) || item.label, depth: item.order ?? 50 + index,
    })),
    ...(value.images ?? []).filter(item => (item.panel ?? "front") === page).map((item, index): Layer => ({
      ...item, kind: "Photos", label: item.alt || (item.source === "upload" ? "Uploaded picture" : designPhotos[item.source].label),
      depth: item.order ?? 2 + index,
    })),
    ...(panel?.elements ?? []).map((item, index): Layer => ({
      ...item, kind: "Decor", label: item.style, depth: item.order ?? 12 + index,
    })),
  ].sort((a, b) => b.depth - a.depth);
}

function layerActions(value: DesignDocument, page: PanelName, onChange: (next: DesignDocument) => void) {
  const card = value;
  const panel = designPanel(value, page);
  const layers = designLayers(card, page);
  const back = layers.length - (layers.at(-1)?.id === "$template" ? 2 : 1);
  function apply(updates: Map<string, LayerPlacement>, remove?: Layer) {
    const patch = <T extends LayerPlacement & { id: string }>(items: T[], kind: Kind) =>
      items.filter(item => remove?.kind !== kind || remove.id !== item.id || item.id === "inside-sentiment")
        .map(item => ({ ...item, ...updates.get(kind + item.id), ...(remove?.id === "inside-sentiment" && item.id === remove.id ? { text: "", hidden: true } : {}) }));
    onChange(withPanel({
      ...card,
      blocks: patch(card.blocks, "Text"),
      images: patch(card.images ?? [], "Photos"),
      ...(remove?.kind === "Photos" && card.images?.some(i => i.id === remove.id && i.source === "upload") ? { artId: undefined } : {}),
    }, page, { ...panel, elements: patch(panel.elements, "Decor") }));
  }
  function move(layer: Layer, to: number) {
    if (layer.locked || to < 0 || to >= layers.length || layers[to]?.id === "$template") return;
    const ordered = layers.filter(item => item !== layer);
    ordered.splice(to, 0, layer);
    apply(new Map(ordered.map((item, index) => [item.kind + item.id, { order: ordered.length - index + 1 }])));
  }
  return { layers, apply, back, move };
}

export function layerArrangement(value: DesignDocument, page: PanelName, id: string, onChange: (next: DesignDocument) => void) {
  const { layers, back, move } = layerActions(value, page, onChange);
  const index = layers.findIndex(layer => layer.id === id && layer.id !== "$template");
  const current = layers[index];
  return Object.entries({ Forward: index - 1, Backward: index + 1, "To front": 0, "To back": back })
    .map(([label, to]) => ({
      label, disabled: !current || current.locked || to < 0 || to === index || to > back,
      run: () => current && move(current, to),
    }));
}

export function DesignLayers({ value, page, onChange, onSelect }: {
  value: DesignDocument;
  page: PanelName;
  onChange: (next: DesignDocument) => void;
  onSelect: (layer: { kind: Kind; id: string }) => void;
}) {
  const [filter, setFilter] = useState<Kind | "All">("All");
  const [dragging, setDragging] = useState<Layer>();
  const { layers, back, move, apply } = layerActions(value, page, onChange);
  function toggle(layer: Layer, field: "hidden" | "locked") {
    apply(new Map([[layer.kind + layer.id, { [field]: !layer[field] }]]));
  }
  const filters = ["All", "Text", "Photos", "Decor"] as const;
  return <div className="design-layers">
    <div className="design-layer-filters" role="group" aria-label="Filter layers">
      {filters.map(item => <button className="secondary" key={item} type="button" aria-pressed={filter === item}
        onClick={() => setFilter(item)}>{item}</button>)}
    </div>
    {layers.length === 0 && <p>No layers on this panel yet.</p>}
    <ol aria-label="Layers, front to back">
      {layers.map((layer, index) => (filter === "All" || layer.kind === filter) && (
        <li key={layer.kind + layer.id} draggable={!layer.locked}
          onDragStart={event => { setDragging(layer); event.dataTransfer.setData("text/plain", layer.label); }}
          onDragEnd={() => setDragging(undefined)} onDragOver={event => event.preventDefault()}
          onDrop={event => { event.preventDefault(); if (dragging) move(dragging, index); setDragging(undefined); }}>
          {layer.id === "$template" ? <p className="design-layer-label">◇ Template artwork <small>Locked</small></p>
            : <button className="text-link design-layer-label" type="button" onClick={() => onSelect(layer)}>
            <span aria-hidden="true">{symbols[layer.kind]}</span> {layer.label}
          </button>}
          {layer.id !== "$template" && <div className="design-layer-arrange">
            <select aria-label={"Arrange " + layer.label} value="" onChange={event => move(layer, Number(event.target.value))}>
              <option value="" disabled>Arrange</option>
              {([["To front", 0], ["Forward", index - 1], ["Backward", index + 1],
                ["To back", back]] as const).map(([label, to]) =>
                <option key={label} value={to} disabled={layer.locked || to === index || to < 0 ||
                  to >= layers.length || layers[to]?.id === "$template"}>{label}</option>)}
            </select>
            <button className="secondary" type="button" title={layer.hidden ? "Show" : "Hide"}
              aria-label={(layer.hidden ? "Show " : "Hide ") + layer.label}
              disabled={layer.id === "message" || layer.locked} onClick={() => toggle(layer, "hidden")}>{layer.hidden ? "Show" : "Hide"}</button>
            <button className="secondary" type="button" title={layer.locked ? "Unlock" : "Lock"}
              aria-label={(layer.locked ? "Unlock " : "Lock ") + layer.label} onClick={() => toggle(layer, "locked")}>{layer.locked ? "Unlock" : "Lock"}</button>
            <button className="secondary" type="button" title="Delete" aria-label={"Delete " + layer.label}
              disabled={layer.locked || layer.id === "message" || (layer.kind === "Text" && value.blocks.length <= 1)} onClick={() => apply(new Map(), layer)}>Delete</button>
          </div>}
        </li>
      ))}
    </ol>
  </div>;
}
