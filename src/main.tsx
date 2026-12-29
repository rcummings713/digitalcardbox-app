import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";
import "./compact-mobile.css";
import "./discovery.css";
import "./media.css";

import { getEdition, rememberEdition } from "./ui/EditionArt";
import { dataMode, request } from "./ui/api";
import type { Edition } from "./modules/design/artist";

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
import "./ui/info-layout.css";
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
  const catalog = await request<{ editions: Edition[]; replaced: string[] }>("/api/templates");
  if (managed) {
    const item = catalog.editions.find(e => e.id === id);
    if (!item) throw Error("Unavailable listing");
    rememberEdition(item);
  } else {
    const kind = location.pathname === "/invitations" ? "invitation" :
      location.pathname === "/save-the-dates" ? "save-the-date" : "card";
    if (catalog.replaced.includes(kind + "/" + id)) throw Error("Unavailable listing");
  }
}
if (edition) {
  void openTemplate(edition).then(
    () => renderApp(),
    () => renderApp(location.pathname + location.search),
  );
} else renderApp();
