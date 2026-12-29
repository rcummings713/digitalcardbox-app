import { useEffect, useState } from "react";
import { dataMode, request } from "./api";
import { rememberEdition } from "./EditionArt";
import type { Edition } from "../modules/design/artist";
import type { DesignDocument } from "../modules/design/contracts";
import { cardTemplates, templates } from "../modules/media/catalog";

export function editorTemplates(value: DesignDocument, guest: boolean) {
  const card = value.kind === "card";
  return (card ? cardTemplates : templates).filter(item =>
    item.id !== "blank" && (!("archived" in item) || !item.archived) &&
    (card || "collection" in item || "artwork" in item) &&
    (!("kinds" in item) || !item.kinds || (item.kinds as readonly string[]).includes(value.kind)) &&
    !(guest && /baby|graduat|remembrance|sympathy/i.test(value.occasion) && "tone" in item && item.tone === "Cheeky"),
  );
}

export function useEditorTemplates(value: DesignDocument, guest: boolean) {
  const [catalog, setCatalog] = useState<{ editions: Edition[]; replaced: string[] }>({ editions: [], replaced: [] });
  const [catalogStatus, setCatalogStatus] = useState(dataMode === "server" ? "loading" : "ready");
  useEffect(() => {
    if (catalogStatus !== "loading") return;
    let active = true;
    void request<typeof catalog>("/api/templates").then(data => {
      if (!active) return;
      setCatalog({ ...data, editions: data.editions.map(rememberEdition) });
      setCatalogStatus("ready");
    }).catch(() => { if (active) setCatalogStatus("failed"); });
    return () => { active = false; };
  }, [catalogStatus]);
  const collection = value.variant || value.kind;
  const items = catalog.editions.filter(e => e.kind === collection &&
    !(guest && /baby|graduat|remembrance|sympathy/i.test(value.occasion) && e.tone === "Funny"));
  const options = editorTemplates(value, guest).filter(item => !catalog.replaced.includes(collection + "/" + item.id));
  return { items, options, catalogStatus, retry: () => setCatalogStatus("loading") };
}
