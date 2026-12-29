import { pressDetail, pressGatherings, pressGreetings, pressScenes } from "./press-copy.ts";
import { restoredGatherings, restoredGreetings, restoredScenes } from "./studio-reissues.ts";
import { gatherings, greetings, scenes } from "./scene-copy.ts";
import sources from "./scene-sources.json" with { type: "json" };
import photos from "./scene-photos.json" with { type: "json" };
import type { DesignBlock, DesignDocument } from "../design/contracts.ts";
import type { StudioFont } from "../design/fonts.ts";

const stock = {
  night: ["midnight", "#101e35", "#fff3d9", "#e8bb6c"],
  wine: ["plum", "#53192a", "#ffeddc", "#f4bf7c"],
  rose: ["blush", "#ffe0df", "#81203c", "#b64c5e"],
  pearl: ["ivory", "#fffaef", "#503628", "#af844c"],
  mint: ["sage", "#e1efde", "#153f38", "#588e75"],
  pine: ["pine", "#073e39", "#fff7db", "#eac179"],
  blue: ["midnight", "#0e3581", "#fff9ed", "#f6cc75"],
  frost: ["ocean", "#e2f1fa", "#133965", "#6885a5"],
  coal: ["midnight", "#221f23", "#fff6e6", "#dbb785"],
  butter: ["ivory", "#fff1bc", "#7a291a", "#cd683e"],
  saffron: ["ivory", "#ffd965", "#422134", "#9e3925"],
  clay: ["blush", "#f9d8bd", "#67261a", "#b2542f"],
  vermilion: ["plum", "#9d1521", "#fff1d7", "#ffcb79"],
  lilac: ["lilac", "#ede1ff", "#462454", "#90619e"],
  plum: ["plum", "#3e154f", "#ffecf9", "#f6aada"],
} as const;
export type SceneStock = keyof typeof stock;
const faces = {
  alpine: "cormorant-garamond", deco: "cinzel", arch: "playfair-display",
  cameo: "parisienne", folio: "dm-serif-display", tide: "lora", ticket: "abril-fatface",
  stamp: "fraunces", film: "work-sans", seal: "eb-garamond",
} as const satisfies Record<string, StudioFont>;
export type SceneFrame = keyof typeof faces;

interface Source {
  medium: "photo" | "print";
  creator: string;
  source: string;
  focus: number;
  keywords: string;
}
const originals = sources as Record<string, Source>;
const cc0 = "https://creativecommons.org/publicdomain/zero/1.0/";

// Artwork belongs to the template version. A saved design must still open
// against the exact picture and layout for which its layers were positioned.
function editions(series: "original" | "current" | "reissue" | "press") {
  const press = series === "press";
  const reissue = series === "reissue";
  const archived = series === "original";
  const version = archived || press ? 1 : 2;
  const prefix = press ? "press" : "scene";
  const art = press ? pressScenes : reissue ? restoredScenes : scenes;
  const words = press ? pressGreetings : reissue ? restoredGreetings : greetings;
  const events = press ? pressGatherings : reissue ? restoredGatherings : gatherings;
  const artwork = new Map(art.map(([key, name, frame, color, keywords]) => {
    const source = archived || press ? undefined : originals[key];
    const medium = press ? "press" : archived ? "legacy" : source?.medium ?? "paper";
    const photo = medium === "photo";
    const print = medium === "print";
    const [palette, paper, ink, accent] = stock[photo ? "night" : color];
    const credit = archived ? photos[key as keyof typeof photos] : source;
    const extension = press || medium === "paper" ? "svg" : "webp";
    const artwork = `/templates/studio/${prefix}-${key}-v${version}.${extension}`;
    return [key, {
      name, frame, palette, paper, ink: photo ? "#ffffff" : ink, accent, scene: key, motif: "scene",
      medium, archived, reissue, focus: source?.focus ?? 50,
      detail: press ? pressDetail(key) : undefined,
      keywords: press ? ["Press collection", keywords] : [reissue ? "Studio collection" : "New collection", keywords, source?.keywords ?? "paper cut 3D",
        print ? "museum art prints " + source?.creator : photo ? "photography" : ""],
      artwork, preview: source ? artwork.replace(".webp", "-preview.webp") : artwork,
      ...(credit && {
        credit: print ? `${credit.creator} · Cleveland Museum of Art · CC0` : `Photo by ${credit.creator} · CC0`,
        licenseUrl: cc0, sourceUrl: credit.source,
      }),
    } as const];
  }));
  const cards = words.map(([key, category, tone, recipient, greeting, punchline]) => ({
    ...artwork.get(key)!, id: `${prefix}-card-${key}-v${version}` as const, kinds: ["card"] as const,
    category, tone, recipient, greeting, punchline, description: greeting + " " + punchline,
  }));
  const invitations = events.map(([key, category, opener, title, note, date, time, place]) => ({
    ...artwork.get(key)!, id: `${prefix}-invite-${key}-v${version}` as const, kinds: ["invitation"] as const,
    category, opener, title, note, date, time, place, description: [opener, title, note].join(" "),
  }));
  return { cards, invitations };
}

export const { cards: sceneCards, invitations: sceneInvitations } = editions("current");
export const { cards: reissuedCards, invitations: reissuedInvitations } = editions("reissue");
export const { cards: pressCards, invitations: pressInvitations } = editions("press");
const prior = editions("original");
export const archivedScenes = [...prior.cards, ...prior.invitations];

// Art and live type share a reserved window. Save-the-dates move the emphasis to the date.
export function picturePosition(frame: SceneFrame, kind: DesignDocument["kind"], saveDate: boolean) {
  const below = ["tide", "stamp", "folio"].includes(frame);
  if (kind === "card") return below ? "bottom" : "top";
  if (saveDate) return below ? "top" : "bottom";
  return ["ticket", "film", "seal"].includes(frame) ? "middle" : below ? "bottom" : "top";
}

export function sceneHeading(item: Pick<typeof sceneCards[number], "frame" | "medium">, text: string): Partial<DesignBlock> {
  const { frame, medium } = item;
  if (medium === "press") return {
    x: 15, width: 70, y: 32, height: 36, size: text.length > 27 ? 34 : 40,
    font: faces[frame], align: "center",
  };
  if (medium === "photo") return {
    x: 8, width: 81, y: 55, height: 25, size: text.length > 30 ? 37 : 40,
    font: frame === "film" ? "work-sans" : "eb-garamond", align: "left",
  };
  if (medium === "print") return {
    x: 9, width: 82, y: 55, height: 24, size: 34,
    font: "eb-garamond", align: "center",
  };
  const top = picturePosition(frame, "card", false) === "top";
  return {
    x: 10, width: 80, y: top ? 55 : 10, height: 34,
    font: faces[frame], bold: frame === "film" || frame === "alpine",
    size: text.length > 40 ? 32 : 40, align: frame === "folio" ? "left" : "center",
  };
}

const announcementNotes: Record<string, string> = {
  hollyhock: "Please save the afternoon for a bridal tea.",
  mariposa: "Pronto recibirás la invitación.",
  nocturne: "Join us for our wedding reception.",
  citrus: "Lunch with the newlyweds.",
  moraine: "We’re getting married by the lake.",
  supper: "A seat at our wedding table is yours.",
  film: "Our wedding is coming to a theater near you.",
  gondola: "Our wedding weekend in Venice.",
  ring: "Come celebrate our engagement.",
  mask: "A masked ball for the newlyweds.",
  tablescape: "Join us for our rehearsal dinner.",
  jutti: "A night of dancing before our wedding.",
  macarons: "We’re planning a bridal tea.",
  lamb: "Please join us for the baptism.",
  calf: "A little party to meet the baby.",
  ark: "Two babies, one big welcome.",
  presents: "A surprise birthday. Keep it quiet!",
  popcorn: "A birthday at the movies.",
  rocket: "Countdown to graduation.",
  forest: "A walk together in memory.",
  candle: "A candlelight vigil in remembrance.",
  cove: "A farewell by the sea.",
};
export function sceneInvitation(item: typeof sceneInvitations[number], saveDate = false): DesignBlock[] {
  const { frame, category, opener, title, note } = item;
  const position = item.medium === "print" ? "top" : picturePosition(frame, "invitation", saveDate);
  const start = position === "top" ? 44 : 5;
  const middle = position === "middle";
  const label = saveDate ? "Save the date" : opener;
  const align = frame === "folio" ? "left" : "center";
  const layer = (id: string, label: string, text: string, y: number, height: number, size: number, font: StudioFont): DesignBlock =>
    ({ id, label, text, x: 9, width: 82, y, height, size, align, font });
  const { date, time, place } = item;
  const spanish = ["dance", "castle", "butterfly", "mariposa"].includes(item.scene);
  const announcement = announcementNotes[item.scene] ?? (
    spanish ? "Pronto recibirás la invitación."
    : category === "Baby" ? "Join us to welcome the little one."
    : /shower/i.test(opener + title) ? "A bridal shower invitation will follow."
    : category === "Wedding" ? "Our wedding invitation will follow."
    : category === "Remembrance" ? "A gathering to remember a life we loved."
    : note
  );
  if (item.medium === "press") {
    const centered = (id: string, name: string, text: string, y: number, h: number, size: number, font: StudioFont) =>
      ({ ...layer(id, name, text, y, h, size, font), x: 15, width: 70, align: "center" as const });
    return [
      centered("heading", "Opening line", spanish && saveDate ? "Reserva la fecha" : label, 25, 8, 14, "dm-sans"),
      centered("title", "Event title", title, 33, 15, 36, faces[frame]),
      centered("details", "Date & place", saveDate ? date : date + "  ·  " + time + "\n" + place,
        49, 12, saveDate ? 27 : 17, saveDate ? "eb-garamond" : "dm-sans"),
      centered("message", "Personal invitation", saveDate ? announcement : note, 62, 12, 17, "lora"),
    ];
  }
  if (item.medium === "photo") {
    const headline = frame === "film" ? "work-sans" : "eb-garamond";
    return [
      layer("heading", "Opening line", label, 5, 9, 15, "dm-sans"),
      layer("title", "Event title", title, 14, 16, 40, headline),
      layer("details", "Date & place", saveDate ? date : date + "  ·  " + time + "\n" + place,
        65, 14, saveDate ? 34 : 20, saveDate ? headline : "dm-sans"),
      layer("message", "Personal invitation", saveDate ? announcement : note, 80, 12, 18, "eb-garamond"),
    ];
  }
  return [
    layer("heading", "Opening line", spanish && saveDate ? "Reserva la fecha" : label, start, 8, saveDate ? 20 : 15, "dm-sans"),
    { ...layer("title", "Event title", title, start + 8, 17, 38, item.medium === "print" ? "eb-garamond" : faces[frame]), bold: frame === "film" || frame === "alpine" },
    layer("details", "Date & place", saveDate ? date : date + "  ·  " + time + "\n" + place,
      middle ? 69 : start + 26, 12, saveDate ? 26 : 17, saveDate ? "playfair-display" : "dm-sans"),
    layer("message", "Personal invitation", saveDate ? announcement : note,
      middle ? 82 : start + 39, 11, 17, "lora"),
  ];
}
