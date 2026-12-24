// Judge the finished design at gallery size. A quiet photograph with a lot of
// open sky is different from the same layout over a busy city street.
export const detailLevels = ["Simple", "Balanced", "Intricate"] as const;
export type TemplateDetail = typeof detailLevels[number];

const simple = new Set([
  "linen", "laurel", "graduate", "golden-hour", "candle", "quiet-olive", "soft-horizon",
  "evening-star", "pressed-violets", "galentines", "crimson-toast", "birthday-glam", "noir-bow",
  "just-married", "olive-monogram", "coastal", "sage-press",
]);
const intricate = new Set(["leopard-noir", "leopard-ivory", "porcelain", "folk-fiesta", "filigree", "grand-bouquet"]);
const quietImports = new Set([
  "modern-monogram", "olive-courtyard", "champagne-supper", "petal-shower", "pearl-tea",
  "two-paths-one-table", "wild-coast-elopement", "keys-and-company", "golden-next-chapter",
  "campfire-company", "honeycomb-hello", "cloud-cradle", "tiny-sailor", "storybook-arrival",
  "neutral-nest", "little-balloon-reveal", "guess-the-little-star", "milk-and-morning",
  "peony-welcome", "birthday-sorbet", "sixteen-in-bloom", "quince-mariposa", "golden-milestone",
  "cherry-disco-birthday", "tassel-sunrise", "diploma-dispatch", "campus-laurels", "bold-class-act",
  "next-stop-celebration", "promotion-toast", "decision-day-pennants", "olive-linen", "a-life-in-photographs",
  "a-toast-of-thanks", "community-sunshine",
]);
const ornateImports = new Set([
  "vellum-orchard", "azure-arcade", "rosewater-seal", "garden-nocturne", "seaside-promise",
  "lily-portrait", "brocade-daydream", "first-door-open", "home-in-bloom", "leisure-club",
  "an-honored-career", "little-olive-blessing", "bread-and-vine", "pomegranate-joy", "before-the-dance",
  "cotillion-rose", "supper-at-ours", "neighborhood-table", "sunday-slowdown", "disco-eclipse",
  "gilded-anniversary", "a-table-for-love", "lemonade-lawn", "neon-rendezvous", "gentle-petals",
]);
const quietScenes = new Set(["cove", "sand", "plane", "basket", "tulips", "candle", "whales", "paradise", "dahlias", "mesa", "camper", "tent", "beacon"]);
const ornateScenes = new Set([
  "gondola", "arbor", "supper", "cranes", "elephant", "fox", "shell", "poppy", "lace", "library",
  "forest", "violets", "avenue", "bridge", "bamboo", "mail", "tea", "baseball", "harvest", "lion",
  "meadow", "manhattan", "lanterns", "chandelier", "mask", "phoenix", "jutti", "peony", "orchard",
  "conservatory", "pavilion", "key", "koi", "anemone", "picnic", "oysters", "collage", "gilded",
  "hydrangea", "disco", "clock", "popcorn", "carousel", "marquee", "train", "fir",
]);

export function templateDetail(item: { id: string; scene?: string; detail?: TemplateDetail }): TemplateDetail {
  if (item.detail) return item.detail;
  if (item.scene) return quietScenes.has(item.scene) ? "Simple" : ornateScenes.has(item.scene) ? "Intricate" : "Balanced";
  if (item.id.startsWith("card-")) return "Simple";
  if (item.id.startsWith("licensed-canva-")) {
    const slug = item.id.slice("licensed-canva-".length);
    return quietImports.has(slug) ? "Simple" : ornateImports.has(slug) ? "Intricate" : "Balanced";
  }
  const key = item.id.replace(/^studio-|\-v\d+$/g, "");
  return simple.has(key) ? "Simple" : intricate.has(key) ? "Intricate" : "Balanced";
}

// Lead with one of each available level. Then keep scarce styles in circulation
// through the last page while respecting editorial order within each group.
export function mixDetails<T extends { detail: TemplateDetail }>(choices: T[]): T[] {
  const groups = (["Balanced", "Intricate", "Simple"] as const)
    .map(detail => ({ tiles: choices.filter(item => item.detail === detail), used: 0 }))
    .filter(group => group.tiles.length);
  if (groups.length < 2) return choices;
  const mixed = groups.map(group => group.tiles[group.used++]);
  while (mixed.length < choices.length) {
    const score = (group: typeof groups[number]) => group.used === group.tiles.length ? -Infinity
      : (mixed.length + 1) * group.tiles.length - group.used * choices.length;
    const next = groups.reduce((a, b) => score(b) > score(a) ? b : a);
    mixed.push(next.tiles[next.used++]);
  }
  return mixed;
}
