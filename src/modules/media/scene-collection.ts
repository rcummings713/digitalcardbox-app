import { gatherings, greetings, scenes } from "./scene-copy.ts";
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

const artwork = new Map(scenes.map(([key, name, frame, color, keywords]) => {
  const [palette, paper, ink, accent] = stock[color];
  const photo = photos[key as keyof typeof photos];
  return [key, {
    name, frame, palette, paper, ink, accent, scene: key, motif: "scene",
    keywords: ["New collection", key, keywords],
    artwork: `/templates/studio/scene-${key}-v1.webp`,
    ...(photo && {
      credit: `Photo by ${photo.creator} · CC0`,
      licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
      sourceUrl: photo.source,
    }),
  } as const];
}));

export const sceneCards = greetings.map(([key, category, tone, recipient, greeting, punchline]) => ({
  ...artwork.get(key)!, id: `scene-card-${key}-v1` as const, kinds: ["card"] as const,
  category, tone, recipient, greeting, punchline, description: greeting + " " + punchline,
}));
export const sceneInvitations = gatherings.map(([key, category, opener, title, note, date, time, place]) => ({
  ...artwork.get(key)!, id: `scene-invite-${key}-v1` as const, kinds: ["invitation"] as const,
  category, opener, title, note, date, time, place, description: [opener, title, note].join(" "),
}));

// Art and live type share a reserved window. Save-the-dates move the emphasis to the date.
export function picturePosition(frame: SceneFrame, kind: DesignDocument["kind"], saveDate: boolean) {
  const below = ["tide", "stamp", "folio"].includes(frame);
  if (kind === "card") return below ? "bottom" : "top";
  if (saveDate) return below ? "top" : "bottom";
  return ["ticket", "film", "seal"].includes(frame) ? "middle" : below ? "bottom" : "top";
}

export function sceneHeading(frame: SceneFrame, text: string): Partial<DesignBlock> {
  const top = picturePosition(frame, "card", false) === "top";
  return {
    x: 10, width: 80, y: top ? 55 : 10, height: 34,
    font: faces[frame], bold: frame === "film" || frame === "alpine",
    size: text.length > 40 ? 32 : 40, align: frame === "folio" ? "left" : "center",
  };
}

const announcementNotes: Record<string, string> = {
  moraine: "We’re getting married by the lake.",
  supper: "A seat at our wedding table is yours.",
  film: "Our wedding is coming to a theater near you.",
  gondola: "Our wedding weekend in Venice.",
  ring: "Come celebrate our engagement.",
  mask: "A masked ball for the newlyweds.",
  tablescape: "Join us for our rehearsal dinner.",
  jutti: "A night of music before our wedding.",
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
  const position = picturePosition(frame, "invitation", saveDate);
  const start = position === "top" ? 44 : 5;
  const middle = position === "middle";
  const label = saveDate ? "Save the date" : opener;
  const align = frame === "folio" ? "left" : "center";
  const layer = (id: string, label: string, text: string, y: number, height: number, size: number, font: StudioFont): DesignBlock =>
    ({ id, label, text, x: 9, width: 82, y, height, size, align, font });
  const { date, time, place } = item;
  const spanish = ["dance", "castle", "butterfly"].includes(item.scene);
  const announcement = announcementNotes[item.scene] ?? (
    spanish ? "Pronto recibirás la invitación."
    : category === "Baby" ? "Join us to welcome the little one."
    : /shower/i.test(opener + title) ? "A bridal shower invitation will follow."
    : category === "Wedding" ? "Our wedding invitation will follow."
    : category === "Remembrance" ? "A gathering to remember a life we loved."
    : note
  );
  return [
    layer("heading", "Opening line", spanish && saveDate ? "Reserva la fecha" : label, start, 8, saveDate ? 20 : 15, "dm-sans"),
    { ...layer("title", "Event title", title, start + 8, 17, 38, faces[frame]), bold: frame === "film" || frame === "alpine" },
    layer("details", "Date & place", saveDate ? date : date + "  ·  " + time + "\n" + place,
      middle ? 69 : start + 26, 12, saveDate ? 26 : 17, saveDate ? "playfair-display" : "dm-sans"),
    layer("message", "Personal invitation", saveDate ? announcement : note,
      middle ? 82 : start + 39, 11, 17, "lora"),
  ];
}
