import { cachedEdition } from "./EditionArt";
import { detailLevels } from "../modules/media/template-detail";
import { createDesign, type DesignKind, type DesignVariant } from "../modules/design/contracts";
import { templates } from "../modules/media/catalog";
import { useEffect, useRef, useState } from "react";

export function addressedTemplate() {
  return new URLSearchParams(location.search).get("template");
}

export function designFromTemplateAddress(
  kind: DesignKind, occasion: string, variant?: DesignVariant, guest = false,
) {
  const id = addressedTemplate();
  const edition = id && cachedEdition(id);
  if (edition && edition.kind === (variant || kind)) {
    if (guest && edition.tone === "Funny" && /baby|graduat|remembrance|sympathy/i.test(occasion)) return undefined;
    return edition.design;
  }
  const template = templates.find(item => item.id === id);
  if (!template || ("kinds" in template && template.kinds && !(template.kinds as readonly string[]).includes(kind)))
    return undefined;
  if (guest && "tone" in template && template.tone === "Cheeky" && /baby|graduat|remembrance|sympathy/i.test(occasion))
    return undefined;
  return createDesign(kind, template.id === "blank" ? occasion : template.category, template.id, variant);
}

export type GallerySnapshot = {
  query: string; occasions: string[]; tones: string[]; recipients: string[]; details: string[]; favorites: boolean; shown: number;
  anchor?: string; scrollY?: number;
};

const galleryKey = () => "dcb-gallery:" + location.pathname;

type LegacyGallery = { occasion?: string; tone?: string; recipient?: string };

export function readGallery(defaultOccasion = ""): GallerySnapshot {
  const url = new URLSearchParams(location.search);
  const saved = history.state?.gallery as (GallerySnapshot & LegacyGallery) | undefined;
  const list = (key: string, fallback?: string[], legacy = "") =>
    [...new Set((url.has(key) ? url.get(key)!.split(",") : fallback ?? legacy.split(",")).filter(Boolean))];
  const requestedDetails = list("detail", saved?.details).map(name => name.toLowerCase());
  const occasions = list("occasion", saved?.occasions, saved?.occasion ?? defaultOccasion);
  return {
    details: detailLevels.filter(level => requestedDetails.includes(level.toLowerCase())),
    query: url.get("q") ?? saved?.query ?? "",
    occasions: occasions.filter(occasion => occasion !== "Favorites"),
    tones: list("tone", saved?.tones, saved?.tone),
    recipients: list("for", saved?.recipients, saved?.recipient),
    favorites: (url.has("fav") ? url.get("fav") === "1" : saved?.favorites) ?? occasions.includes("Favorites"),
    shown: saved?.shown ?? 24, anchor: saved?.anchor, scrollY: saved?.scrollY,
  };
}

export function saveGallery(snapshot: GallerySnapshot) {
  const url = new URL(location.href);
  if (url.searchParams.has("template")) return;
  for (const [key, value] of Object.entries({
    q: snapshot.query, detail: snapshot.details.join(","), occasion: snapshot.occasions.join(","), tone: snapshot.tones.join(","),
    for: snapshot.recipients.join(","), fav: snapshot.favorites ? "1" : "",
  })) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  history.replaceState({ ...history.state, gallery: snapshot }, "", url);
  try { sessionStorage.setItem(galleryKey(), JSON.stringify(snapshot)); } catch { /* History still holds the gallery. */ }
}

function currentStep(fallback: boolean) {
  return !!addressedTemplate() || (!history.state?.dcbTemplateGallery && fallback);
}

export function useTemplateStep(resume = false) {
  const [editing, setEditing] = useState(() => currentStep(resume));
  const resumable = useRef(resume);
  resumable.current = resume;
  useEffect(() => {
    const restore = () => setEditing(currentStep(resumable.current));
    const previous = history.scrollRestoration;
    history.scrollRestoration = "manual";
    addEventListener("popstate", restore);
    return () => {
      removeEventListener("popstate", restore);
      history.scrollRestoration = previous;
    };
  }, []);

  function open(template: string, draftId?: string) {
    const url = new URL(location.href);
    if (!url.searchParams.has("template")) {
      const anchor = draftId && document.querySelector(`[data-gallery-anchor="${CSS.escape(draftId)}"]`) ? draftId : template;
      saveGallery({ ...readGallery(), anchor, scrollY: Math.round(window.scrollY) });
      history.replaceState({ ...history.state, dcbTemplateGallery: true }, "");
      url.search = location.search;
      url.searchParams.set("template", template);
      history.pushState({ dcbTemplateOpened: true, draftId }, "", url);
    } else if (draftId !== history.state?.draftId || url.searchParams.get("template") !== template) {
      url.searchParams.set("template", template);
      history.replaceState({ ...history.state, draftId }, "", url);
    }
    setEditing(true);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function gallery() {
    if (history.state?.dcbTemplateOpened) {
      history.back();
      return;
    }
    const url = new URL(location.href);
    url.searchParams.delete("template");
    let saved: GallerySnapshot | undefined;
    try { saved = JSON.parse(sessionStorage.getItem(galleryKey()) ?? "null") ?? undefined; } catch { /* A new gallery is available without storage. */ }
    history.replaceState({ dcbTemplateGallery: true, gallery: saved }, "", url);
    setEditing(false);
  }

  return { editing, open, gallery, setEditing };
}
