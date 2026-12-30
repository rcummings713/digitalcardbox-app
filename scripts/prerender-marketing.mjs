import { readFile, writeFile } from "node:fs/promises";
import { publicPages } from "../worker/site-metadata.mjs";
import about from "../src/ui/about-copy.json" with { type: "json" };

import { keepsakePriceLabel } from "../src/modules/billing/pricing.ts";

const summaries = {
  "/": ["Every card, every milestone, kept forever—zero clutter.", "Replace the physical party card box with a custom event QR code, or send a digital card with an optional gift. No apps to download."],
  "/how-it-works": ["How TheDigitalCardBox works", "Choose an occasion and create your card box. Share a free invitation, send the private link or print a table sign. Guests write and send cards from their phones.", "Return to your private card box to read the cards. Download a keepsake book in Editorial or Collage layout."],
  "/pricing": ["Pricing", "A private card box is free to open. Invitations and save-the-dates are free to send. Guest cards and digital cards cost $2.99 each.", `After cards close, download your cards and a keepsake book for ${keepsakePriceLabel} once, regardless of card count.`],
  "/sample-card-box": ["Maya & Alex", "Explore a sample wedding card box and keepsake book. Guests can send a $2.99 card without an account. The sample accepts no payments."],
  "/table-qr": ["Event QR Code Generator", "Publish your card box and open Invite & share to print a QR sign for your welcome table or guest book. Guests can scan the sign with their phone."],
};

const links = [
  ["/start", "Create a card box"],
  ["/sample-card-box", "See a sample card box"],
  ["/cards", "Send a Digital Card"],
  ["/invitations", "Invitations"],
  ["/save-the-dates", "Save-the-dates"],
  ["/pricing", "See pricing"],
];

const escape = value => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
const renderParagraphs = paragraphs => paragraphs.map(paragraph => `<p>${escape(paragraph)}</p>`).join("");
const aboutContent = `<h1>${escape(about.title)}</h1><p>${escape(about.tagline)}</p>
<article class="about-story">
  <p>${escape(about.intro)}</p>
  <h2>${escape(about.story.title)}</h2>
  ${renderParagraphs(about.story.paragraphs)}
  <h2>${escape(about.differences.title)}</h2>
  <ul>${about.differences.items.map(({ title, description }) =>
    `<li><strong>${escape(title)}:</strong> ${escape(description)}</li>`).join("")}</ul>
</article>`;
const root = new URL("../dist/", import.meta.url);
const shell = await readFile(new URL("index.html", root), "utf8");
// Keep the full attribution available even without JavaScript.
const credits = await readFile(new URL("../src/ui/media-credits.html", import.meta.url), "utf8");
await writeFile(new URL("media-credits.html", root), shell
  .replace(/<title>.*?<\/title>/, "<title>Animation credits · TheDigitalCardBox</title>")
  .replace('<div id="root"></div>', `<div id="root"><main class="audit-section audit-reading">${credits}</main></div>`));

for (const [path, [title, description]] of Object.entries(publicPages)) {
  // Policy and contact pages render from the app’s canonical copy.
  if (["/privacy", "/terms", "/contact", "/accessibility"].includes(path)) continue;
  const [heading, ...paragraphs] = summaries[path] || [title, description];
  const navigation = path === "/" ? [
    ["/table-qr", "Start an Event Card Box"],
    ["/cards", "Send a Digital Card"],
  ] : links;
  const nav = navigation.filter(([href]) => href !== path)
    .map(([href, label]) => `<li><a href="${href}">${label}</a></li>`).join("");
  const content = path === "/about" ? aboutContent : `<h1>${escape(heading)}</h1>${renderParagraphs(paragraphs)}`;
  const body = `<div id="root"><main class="audit-section audit-reading">${content}<nav aria-label="Explore TheDigitalCardBox"><ul>${nav}</ul></nav></main></div>`;
  const html = shell.replace("<div id=\"root\"></div>", body)
    .replace(/<title>.*?<\/title>/, `<title>${escape(title)} · TheDigitalCardBox</title>`)
    .replace(/(<meta name="description" content=")[^"]*"/, `$1${escape(description)}"`);
  await writeFile(new URL(path === "/" ? "index.html" : path.slice(1) + ".html", root), html);
}
