import { readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TermsOfService } from "./src/ui/TermsOfService";

// Keep recognition on the artist's device. Serve only the pinned worker, core and model.
function localRecognition(): Plugin {
  const assets = new Map([
    ["assets/ocr/worker.min.js", "tesseract.js/dist/worker.min.js"],
    ["assets/ocr/core.js", "tesseract.js-core/tesseract-core-lstm.wasm.js"],
    ["assets/ocr/eng.traineddata.gz", "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz"],
  ]);
  return {
    name: "local-recognition",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const file = assets.get(req.url?.slice(1) ?? "");
        if (!file) return next();
        res.setHeader("Content-Type", file.endsWith(".js") ? "application/javascript" : "application/gzip");
        res.end(readFileSync("node_modules/" + file));
      });
    },
    generateBundle() {
      for (const [fileName, file] of assets)
        this.emitFile({ type: "asset", fileName, source: readFileSync("node_modules/" + file) });
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    localRecognition(),
    {
      name: "public-terms-html",
      apply: "build",
      generateBundle: {
        order: "post",
        handler(_options, bundle) {
          const index = bundle["index.html"];
          const root = '<div id="root"></div>';
          if (
            index?.type !== "asset" ||
            typeof index.source !== "string" ||
            !index.source.includes(root)
          ) {
            throw new Error("The Terms page needs the built HTML app shell.");
          }
          const terms = renderToStaticMarkup(
            createElement("main", null, createElement(TermsOfService)),
          );
          this.emitFile({
            type: "asset",
            fileName: "terms.html",
            source: index.source
              .replace(
                /<title>.*?<\/title>/,
                "<title>Terms of Service · TheDigitalCardBox</title>",
              )
              .replace(/\s*<meta name="robots"[^>]*>/, "")
              .replace(root, () => `<div id="root">${terms}</div>`),
          });
        },
      },
    },
  ],
  worker: { format: "es" },
  // Keep the encoder's WebAssembly URLs relative to its own modules in dev.
  optimizeDeps: { exclude: ["@jsquash/webp"] },
  server: {
    host: "127.0.0.1",
    // The dev server exposes the project root: private API files must never be assets.
    fs: {
      strict: true,
      deny: [
        ".env",
        ".env.*",
        "*.{crt,pem}",
        "**/.git/**",
        "**/.data/**",
        "**/.codex/**",
        "**/.agents/**",
        "**/.aws/**",
        "**/server/**",
        "**/docs/**",
        "**/planning/**",
        "**/worker/**",
        "**/.dev.vars*",
        "**/*.sqlite",
        "**/*.sqlite-*",
        "**/*.key",
        "**/IMG_*.heic",
        "**/IMG_*.jpeg",
        "**/tmp.gif",
      ],
    },
    proxy: {
      "/api": {
        target: `http://127.0.0.1:${process.env.DCB_API_PORT || 8787}`,
        changeOrigin: false,
      },
    },
  },
});
