import { categories, originals, starter, validateBlueprint, type Blueprint, type Collection } from "./artist.ts";
import { createDesign, importedType } from "./contracts.ts";
import { foldCard, textPanel } from "./folded-card.ts";
import { cardCategory } from "../media/card-occasions.ts";

export function canUseCollection(draft: Blueprint, kind: Collection) {
  return draft.design.template === "blank" || originals(kind).some(item => item.id === draft.design.template);
}

export function changeCollection(draft: Blueprint, kind: Collection): Blueprint {
  if (kind === draft.kind) return draft;
  if (!canUseCollection(draft, kind))
    throw new Error("This design uses built-in artwork from a different collection.");

  const card = kind === "card";
  const wasCard = draft.kind === "card";
  const destinationCategories = categories(kind);
  const matchingCategory = card ? cardCategory(draft.category)
    : destinationCategories.find(category => cardCategory(category) === draft.category);
  const category = matchingCategory && destinationCategories.includes(matchingCategory)
    ? matchingCategory : wasCard ? "Everyday" : starter(kind).category;
  const { variant, ...base } = draft.design;
  const design = {
    ...base,
    ...(kind === "save-the-date" ? { variant: kind } : {}),
  };
  if (!card && !wasCard) return validateBlueprint({ ...draft, kind, category, design });

  const { pages, envelope, elements, ...sheet } = design;
  let layers = draft.layers;
  if (card) {
    // The printed message belongs to the cover. A card's personal message and
    // signature use reserved IDs on the inside face.
    const ids = new Set(sheet.blocks.map(block => block.id));
    const coverIds = new Map<string, string>();
    for (const id of ["message", "signature"]) {
      if (!ids.has(id)) continue;
      let coverId = "cover-" + id;
      while (ids.has(coverId)) coverId += "-1";
      coverIds.set(id, coverId);
    }
    const folded = foldCard({ ...sheet, kind: "card", occasion: category,
      blocks: sheet.blocks.map(block => ({ ...block, id: coverIds.get(block.id) ?? block.id, panel: "front" })),
    }, true);
    folded.pages.front.elements = elements ?? [];
    layers = layers.map(layer => ({
      ...layer,
      ...(layer.originalPrint ? { originalPrint: { ...layer.originalPrint,
        areas: layer.originalPrint.areas.map(area => ({ ...area, id: coverIds.get(area.id) ?? area.id })),
      } } : {}),
      ...(layer.sequence?.labels ? { sequence: { ...layer.sequence,
        labels: layer.sequence.labels.map(label => ({ ...label, block: coverIds.get(label.block) ?? label.block })),
      } } : {}),
    }));
    return validateBlueprint({ ...draft, kind, category, design: folded, layers });
  }

  const defaults = createDesign("invitation", category, "botanical", design.variant);
  const maxSize = draft.importDigest ? importedType.max : 40;
  const blocks = sheet.blocks.filter(block => textPanel(block) === "front")
    .map(({ panel, ...block }) => ({ ...block, size: Math.min(maxSize, block.size) }));
  for (const field of defaults.blocks.filter(block => ["title", "details", "message"].includes(block.id))) {
    if (!blocks.some(block => block.id === field.id)) blocks.push({ ...field, text: "" });
  }
  if (blocks.length > (draft.importDigest ? 16 : 6))
    throw new Error("Remove some cover text boxes to make room for the event fields before changing collection.");
  layers = layers.filter(layer => layer.panel === "front").map(layer => {
    if (!layer.sequence) return layer;
    const { envelopeReveal, labels, ...sequence } = layer.sequence;
    return { ...layer, sequence: { ...sequence, ...(labels ? {
      labels: labels.filter(label => blocks.some(block => block.id === label.block)),
    } : {}) } };
  });
  return validateBlueprint({ ...draft, kind, category, layers, design: {
    ...sheet, kind: "invitation", version: 1, occasion: defaults.occasion, blocks,
    ...(pages?.front.elements.length ? { elements: pages.front.elements } : {}),
  } });
}
