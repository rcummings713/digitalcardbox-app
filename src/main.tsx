import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";
import "./compact-mobile.css";
import "./discovery.css";
import "./media.css";

import { getEdition } from "./ui/EditionArt";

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

function renderApp() {
  createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
}
const edition = new URLSearchParams(location.search).get("template");
if (edition && /^[a-f0-9-]{36}$/.test(edition)) {
  void getEdition(edition).then(renderApp, () => {
    const url = new URL(location.href);
    url.searchParams.delete("template");
    createRoot(document.getElementById("root")!).render(
      <main className="panel">
        <h1>We couldn’t open this template</h1>
        <p>Try again or choose another design from the gallery.</p>
        <button type="button" onClick={() => location.reload()}>
          Try again
        </button>
        <a href={url.pathname + url.search + url.hash}>Browse templates</a>
      </main>,
    );
  });
} else renderApp();
