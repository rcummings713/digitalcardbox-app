import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";
import "./compact-mobile.css";
import "./discovery.css";
import "./media.css";

import { getEdition, rememberEdition } from "./ui/EditionArt";
import { dataMode, request } from "./ui/api";
import { availableOriginals, publishedCards, publishedStationery, type Catalog } from "./ui/editorTemplates";
import { templates } from "./modules/media/catalog";

import "./studio.css";
import "./studio-typefaces.css";
import "./occasion.css";

import "./ui/stationery-workspace.css";

import "./website-audit.css";
import "./ui/card-finishes.css";
import "./site.css";
import "./celebration.css";
import "./organizer.css";
import "./ui/celebration-home.css";
import "./ui/event-qr.css";
import "./ui/studio-start.css";
import "./ui/template-editor.css";

function renderApp(failedTemplateRoute?: string) {
  createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <App failedTemplateRoute={failedTemplateRoute} />
    </React.StrictMode>,
  );
}
const edition = new URLSearchParams(location.search).get("template");
async function openTemplate(id: string) {
  const managed = /^[a-f0-9-]{36}$/.test(id);
  if (dataMode !== "server" || history.state?.draftId) {
    if (managed) await getEdition(id);
    return;
  }
  // New links use the current gallery. Historical reads remain available
  // for the saved document and recipient views.
  if (id === "blank") return;
  const catalog = await request<Catalog>("/api/templates");
  const path = location.pathname.replace(/\/$/, "");
  const kind = path === "/invitations" ? "invitation" :
    path === "/save-the-dates" ? "save-the-date" : "card";
  if (managed) {
    const item = catalog.editions.find(e => e.id === id && e.kind === kind);
    if (!item) throw Error("Unavailable listing");
    rememberEdition(item);
    return;
  }
  const prior = templates.find(t => t.id === id);
  if (!prior) throw Error("Unknown template");
  if (!catalog.replaced.includes(kind + "/" + id) && availableOriginals(kind, catalog).length) return;

  // Retired bookmarks should lead to the same occasion, never to archived art.
  const milestone = prior.category === "Sweet 16" || prior.category === "Quinceañera";
  const match = kind === "card"
    ? publishedCards(catalog.editions, prior.category)[0] ?? (milestone ? publishedCards(catalog.editions, "Birthday")[0] : undefined)
    : publishedStationery(catalog.editions, kind, prior);
  const url = new URL(location.href);
  if (match) {
    rememberEdition(match);
    url.searchParams.set("template", match.id);
  } else {
    url.searchParams.delete("template");
    url.searchParams.delete("occasion");
    url.searchParams.delete("category");
    if (path === "/cards") url.hash = "studio-templates";
  }
  history.replaceState(history.state, "", url);
}
if (edition) {
  void openTemplate(edition).then(
    () => renderApp(),
    () => renderApp(location.pathname + location.search),
  );
} else renderApp();
