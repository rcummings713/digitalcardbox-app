import { useEffect, useState } from "react";
import { dataMode, request } from "./api";
import { rememberEdition } from "./EditionArt";
import { originals, type Collection, type Edition } from "../modules/design/artist";
import type { DesignDocument } from "../modules/design/contracts";
import { cardCategory } from "../modules/media/card-occasions";

export type Catalog = { editions: Edition[]; replaced: string[] };
const empty: Catalog = { editions: [], replaced: [] };

export function usePublishedCatalog(enabled = true) {
  const [catalog, setCatalog] = useState(empty);
  const [catalogStatus, setCatalogStatus] = useState(dataMode === "server" && enabled ? "loading" : "ready");
  useEffect(() => {
    if (catalogStatus !== "loading") return;
    let active = true;
    void request<Catalog>("/api/templates").then(data => {
      if (!active) return;
      setCatalog({ ...data, editions: data.editions.map(rememberEdition) });
      setCatalogStatus("ready");
    }).catch(() => { if (active) setCatalogStatus("failed"); });
    return () => { active = false; };
  }, [catalogStatus]);
  return { catalog, catalogStatus, retry: () => setCatalogStatus("loading") };
}

export function availableOriginals(kind: Collection, catalog: Catalog) {
  const hidden = new Set(catalog.replaced);
  return originals(kind).filter(item => !hidden.has(kind + "/" + item.id));
}

export function useEditorTemplates(value: DesignDocument, guest: boolean) {
  const { catalog, catalogStatus, retry } = usePublishedCatalog();
  const collection = value.variant || value.kind;
  const sensitive = guest && /baby|graduat|remembrance|sympathy/i.test(value.occasion);
  const items = catalog.editions.filter(e => e.kind === collection && !(sensitive && e.tone === "Funny"));
  const options = catalogStatus === "ready" ? availableOriginals(collection, catalog).filter(item =>
    !(sensitive && "tone" in item && item.tone === "Cheeky")) : [];
  return { items, options, catalogStatus, retry };
}

// Resolve against the current publication, so corrected editions and other environments
// use their own artwork. Prefer covers without a printed sample addressee.
export function publishedCards(editions: Edition[], occasion: string, preferred?: RegExp) {
  const matches = editions.filter(e => e.kind === "card" && cardCategory(e.category) === cardCategory(occasion));
  const rank = (e: Edition) => {
    if (e.design.blocks.some(b => b.panel === "front" && b.text.trim())) return 2;
    return preferred?.test(e.name + " " + e.keywords) ? 0 : 1;
  };
  return matches.sort((a, b) => rank(a) - rank(b));
}

// The first keyword on a Studio import is the event type. Categories also
// include related events (for example, a bridal shower is filed under Wedding).
export function publishedStationery(editions: Edition[], kind: Exclude<Collection, "card">,
  prior: { category: string; description: string }) {
  const options = editions.filter(e => e.kind === kind);
  const specific = prior.description.match(/^(.+?) invitation ·/i)?.[1];
  const occasion = specific || (prior.category === "Baby" ? "Baby shower" : prior.category);
  const matches = options.filter(e => e.keywords.split(",")[0].trim().toLowerCase() === occasion.toLowerCase());
  if (matches.length) {
    const simple = matches.find(e => /formal invitation to follow/i.test(e.keywords));
    return simple ?? matches[0];
  }
  if (specific && specific !== prior.category) return undefined;
  return options.find(e => e.category === prior.category);
}
