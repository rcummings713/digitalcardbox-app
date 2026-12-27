import { readFile, writeFile } from "node:fs/promises";
import { publicPages } from "../worker/site-metadata.mjs";

const summaries = {
  "/": ["Every card, every milestone, kept forever—zero clutter.", "Replace the physical party card box with a custom event QR code, or text a personalized multimedia card with cash in seconds. No apps to download."],
  "/how-it-works": ["How TheDigitalCardBox works", "Choose an occasion and create your card box. Share a free invitation, send the private link or print a table sign. Guests write and send cards from their phones.", "Return to your private Card Vault to read the cards. Download a keepsake book in Editorial or Collage layout."],
  "/pricing": ["Pricing", "A card box and private Card Vault are free to open. Invitations and save-the-dates are free to send. Every Guest or Personal Card costs $2.99.", "Download your cards and a keepsake book for $15 for up to 99 cards, $30 for 100–299 cards or $79 for 300 or more cards."],
  "/sample-card-box": ["Maya & Alex", "Explore a sample wedding card box, the private Card Vault and the keepsake book. Guests can send a $2.99 card without an account. The sample accepts no payments."],
  "/table-qr": ["Event QR Code Generator", "Publish your card box and open Invite & share to print a QR sign for your welcome table or guest book. Guests can scan the sign with their phone."],
  "/about": ["About TheDigitalCardBox", "We bring the card box tradition to your phone so people can send personal notes from the celebration or from afar. Hosts can revisit the cards together in a private Card Vault."],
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
const root = new URL("../dist/", import.meta.url);
const shell = await readFile(new URL("index.html", root), "utf8");
for (const [path, [title, description]] of Object.entries(publicPages)) {
  // Policy and contact pages render from the app’s canonical copy.
  if (["/privacy", "/terms", "/contact", "/accessibility"].includes(path)) continue;
  const [heading, ...paragraphs] = summaries[path] || [title, description];
  const navigation = path === "/" ? [
    ["/table-qr", "Start an Event Card Box"],
    ["/cards", "Send a One-Off Card"],
  ] : links;
  const nav = navigation.filter(([href]) => href !== path)
    .map(([href, label]) => `<li><a href="${href}">${label}</a></li>`).join("");
  const body = `<div id="root"><main class="audit-section audit-reading"><h1>${escape(heading)}</h1>${
    paragraphs.map(paragraph => `<p>${escape(paragraph)}</p>`).join("")
  }<nav aria-label="Explore TheDigitalCardBox"><ul>${nav}</ul></nav></main></div>`;
  const html = shell.replace("<div id=\"root\"></div>", body)
    .replace(/<title>.*?<\/title>/, `<title>${escape(title)} · TheDigitalCardBox</title>`)
    .replace(/(<meta name="description" content=")[^"]*"/, `$1${escape(description)}"`);
  await writeFile(new URL(path === "/" ? "index.html" : path.slice(1) + ".html", root), html);
}
