import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TermsOfService } from "./src/ui/TermsOfService";

export default defineConfig({
  plugins: [
    react(),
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
