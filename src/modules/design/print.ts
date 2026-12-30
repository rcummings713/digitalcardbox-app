import type { Artwork, Blueprint, Edition, PrintedArea } from "./artist.ts";
import type { DesignDocument } from "./contracts.ts";

function equalFields(left: object | undefined, right: object | undefined): boolean {
  if (!left || !right) return false;
  const a = left as Record<string, unknown>, b = right as Record<string, unknown>;
  // Compare by value across saved drafts, including per-line typography.
  return [...Object.keys(a), ...Object.keys(b)].every(key => {
    const x = a[key], y = b[key];
    return x === y || (key === "lineStyles" && Array.isArray(x) && Array.isArray(y) &&
      x.length === y.length && x.every((line, i) => equalFields(line, y[i])));
  });
}

// Never paint a deleted or personalized item back onto the canvas. The same
// published edition is the reference for the editor, proof and recipient.
export function printedAreas(
  layer: Artwork | undefined,
  value: DesignDocument,
  edition: Edition | undefined,
  editing?: string,
  noteOverride?: string,
): PrintedArea[] {
  const print = layer?.originalPrint;
  if (!print || !edition || value.edition !== edition.id) return [];
  const original = edition.design;
  const fields = print.areas.filter(({ id }) => {
    if (editing === id) return false;
    const block = original.blocks.find(b => b.id === id);
    if (block) {
      return original.font === value.font && (id !== "message" || noteOverride === undefined || noteOverride === block.text)
        && equalFields(block, value.blocks.find(b => b.id === id));
    }
    return equalFields(original.images?.find(i => i.id === id), value.images?.find(i => i.id === id));
  });
  if (fields.length === print.areas.length) return fields;
  // Overlapping crops can contain a different field's pixels. After a photo
  // edit always use the cleaned artwork and the customer's remaining layers.
  const changed = print.areas.filter(a => !fields.includes(a));
  if (changed.some(a => original.images?.some(i => i.id === a.id))) return [];
  return fields.filter(a => !changed.some(b => a.x < b.x+b.width && a.x+a.width > b.x &&
    a.y < b.y+b.height && a.y+a.height > b.y));
}

// A studio edit changes the master itself. Invalidate the optional original
// instead of later treating new wording or a replacement photo as the source.
export function dropStalePrint(previous: Blueprint, next: Blueprint) {
  if (!next.layers.some(l => l.originalPrint)) return next;
  const artwork = (d: Blueprint) => JSON.stringify([
    d.design.font, d.design.blocks.filter(b => (b.panel ?? "front") === "front"),
    d.layers.filter(l => l.panel === "front"),
  ]);
  if (artwork(previous) === artwork(next)) return next;
  return { ...next, layers: next.layers.map(({originalPrint, ...layer}) => layer) };
}
