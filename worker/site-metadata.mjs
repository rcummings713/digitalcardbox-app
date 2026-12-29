const canonicalOrigin = "https://thedigitalcardbox.com";
const brand = "TheDigitalCardBox";
export const publicPages = {
  "/": ["The card box, reimagined for your phone", "Guests scan, write and send cards. Read them in your private card box."],
  "/how-it-works": ["How it works", "Share a private link or QR sign, collect cards and keep them in one place."],
  "/pricing": ["Pricing", "Invitations are free to send. Cards cost $2.99. Hosts can unlock card downloads and a keepsake book after the event."],
  "/send": ["Send a Personal Card", "Design a $2.99 Personal Card and send a private card link by text."],
  "/invitations": ["Invitations", "Choose an occasion and design a free invitation to share with your guests."],
  "/save-the-dates": ["Save-the-dates", "Design and send a free save-the-date."],
  "/designs": ["Designs", "Browse card, invitation and save-the-date designs."],
  "/cards": ["Cards for every occasion", "Browse designs for weddings, birthdays, graduation and other occasions."],
  "/table-qr": ["Table QR signs", "Give guests a printed sign that opens your private card box."],
  "/about": ["About us", "We bring the tradition of a card box to your phone."],
  "/contact": ["Contact us", "Get help creating, sharing or using your digital card box."],
  "/accessibility": ["Accessibility", "Read our accessibility statement and contact us for assistance."],
  "/privacy": ["Privacy", "Read how TheDigitalCardBox uses and protects your information."],
  "/terms": ["Terms", "Read the terms for using TheDigitalCardBox."],
  "/sample-card-box": ["Sample card box", "Explore Maya and Alex’s sample wedding card box."],
  "/wedding-card-box": ["Wedding card boxes", "Collect cards from wedding guests with a private link or QR sign."],
  "/bridal-shower-card-box": ["Bridal shower card boxes", "Collect cards from bridal shower guests in a private card box."],
  "/baby-shower-cards": ["Baby shower cards", "Find cards and create a private card box for a baby shower."],
  "/graduation-cards": ["Graduation cards", "Send a card or collect wishes in a private graduation card box."],
  "/birthday-cards": ["Birthday cards", "Design a Personal Card or create a card box for a birthday."],
  "/milestone-birthday-cards": ["Sweet 16 and quinceañera cards", "Collect cards from friends and family at a milestone birthday."],
  "/retirement-cards": ["Retirement cards", "Collect good wishes in a private retirement card box."],
  "/sympathy-cards": ["Sympathy cards and memorial card boxes", "Share words of care in a private remembrance card box."],
};
export function sitemap() {
  const urls = Object.keys(publicPages).map(path => `<url><loc>${canonicalOrigin}${path}</loc></url>`).join("");
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`,
    { headers: { "Content-Type": "application/xml; charset=utf-8" } });
}

export function renderPageMetadata(response, url, production) {
  const path = url.pathname.replace(/\/$/, "") || "/";
  const page = Object.hasOwn(publicPages, path) ? publicPages[path] : null;
  const guest = /^\/g\//.test(path);
  const shareTitle = (page?.[0] || (guest ? "You’re invited to leave a card" : "Cards, gifts & memories")) + " · " + brand;
  const description = page?.[1] || (guest ? "Open your host’s private invitation to write a card." : "Create a card box or send a Personal Card.");
  const origin = production ? canonicalOrigin : url.origin;
  const indexable = production && !!page;
  const redesignedHome = !production && path === "/";
  const socialImage = origin + (redesignedHome
    ? "/images/home-link-preview-v1.jpg"
    : "/images/card-box-sharing.webp");
  if (!indexable) response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  if (guest) response.headers.set("Cache-Control", "private, no-store");
  if (typeof HTMLRewriter === "undefined") return response;
  return new HTMLRewriter()
    .on('meta[name="description"]', { element(element) { element.setAttribute("content", description); } })
    .on('meta[name="robots"]', { element(element) { if (indexable) element.remove(); } })
    .on("head", { element(element) {
      const pageUrl = (redesignedHome ? origin : canonicalOrigin) + path;
      const canonical = page ? `<link rel="canonical" href="${pageUrl}">` : "";
      const tags = {
        "og:site_name": brand, "og:title": shareTitle, "og:description": description,
        "og:type": "website", "og:image": socialImage, "og:image:width": "1200", "og:image:height": "630",
      };
      if (redesignedHome) {
        tags["og:url"] = pageUrl;
        tags["og:image:alt"] = "TheDigitalCardBox homepage with a sample wedding QR sign, card box and birthday card.";
      }
      const markup = Object.entries(tags).map(([property, content]) => `<meta property="${property}" content="${content.replaceAll("&", "&amp;").replaceAll('"', "&quot;")}">`).join("");
      element.append(canonical + markup + '<meta name="twitter:card" content="summary_large_image">', { html: true });
    } }).transform(response);
}
