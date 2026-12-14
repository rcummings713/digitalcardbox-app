import type { DesignDocument } from "./contracts.ts";

export const panelNames = ["front", "insideLeft", "insideRight", "back"] as const;
export type PanelName = (typeof panelNames)[number];
export const panelLabels: Record<PanelName, string> = {
  front: "Front", insideLeft: "Inside left", insideRight: "Inside right", back: "Back",
};
export const elementStyles = [
  "rectangle", "circle", "arch", "divider", "border", "scallop", "polaroid",
  "botanical", "balloons", "rings", "stars", "graduation", "candle",
  "seal", "ribbon", "stamp", "confetti", "flowers", "celebration", "tea",
] as const;
export const pageTextures = ["plain", "cotton", "linen", "deckled", "gradient", "stripes", "gingham"] as const;
export type PanelElement = {
  id: string;
  style: (typeof elementStyles)[number];
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  color: string;
  stroke: number;
  locked: boolean;
};
export type CardPanel = {
  paper: (typeof pageTextures)[number];
  text: string;
  elements: PanelElement[];
};
export type Envelope = {
  color?: string;
  liner: "plain" | "stripes" | "botanical";
  seal: "wax" | "stamp" | "ribbon";
};
export type CardPanels = Record<PanelName, CardPanel>;

export function foldCard(design: DesignDocument) {
  const page = (): CardPanel => ({ paper: "plain", text: "", elements: [] });
  const pages = design.pages ?? { front: page(), insideLeft: page(), insideRight: page(), back: page() };
  const note = design.blocks.find(block => block.id === "message")?.text ?? pages.insideRight.text;
  return {
    ...design,
    version: 2 as const,
    pages: { ...pages, insideRight: { ...pages.insideRight, text: note } },
    envelope: design.envelope ?? { liner: "botanical" as const, seal: "wax" as const },
  };
}

const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const color = (value: unknown): value is string => typeof value === "string" && /^#[a-f\d]{6}$/i.test(value);
const bounded = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;

export function validatePanels(pages: unknown, envelope: unknown) {
  const invalid = () => { throw new Error("Choose a valid card panel and envelope."); };
  if (!object(pages) || Object.keys(pages).length !== panelNames.length || !object(envelope) ||
      !Object.keys(envelope).every(key => ["color", "liner", "seal"].includes(key)) ||
      (envelope.color !== undefined && !color(envelope.color)) ||
      !["plain", "stripes", "botanical"].includes(String(envelope.liner)) ||
      !["wax", "stamp", "ribbon"].includes(String(envelope.seal))) return invalid();
  const cleanPanels = Object.fromEntries(panelNames.map(name => {
    const page = pages[name];
    if (!object(page) || Object.keys(page).length !== 3 ||
        !pageTextures.includes(page.paper as CardPanel["paper"]) ||
        typeof page.text !== "string" || page.text.length > (name === "insideRight" ? 5000 : 1000) ||
        !Array.isArray(page.elements) || page.elements.length > 40) return invalid();
    const ids = new Set<string>();
    for (const element of page.elements) {
      if (!object(element) || Object.keys(element).length !== 11 ||
          typeof element.id !== "string" || !/^[a-z0-9-]{1,40}$/.test(element.id) || ids.has(element.id) ||
          !elementStyles.includes(element.style as PanelElement["style"]) ||
          !bounded(element.x, 0, 100) || !bounded(element.y, 0, 100) ||
          !bounded(element.width, 1, 100 - element.x) || !bounded(element.height, 1, 100 - element.y) ||
          !bounded(element.rotation, -180, 180) || !bounded(element.opacity, 0, 1) ||
          !bounded(element.stroke, 0, 12) || !color(element.color) || typeof element.locked !== "boolean") return invalid();
      ids.add(element.id);
    }
    return [name, page];
  })) as CardPanels;
  return { pages: cleanPanels, envelope: envelope as Envelope };
}

export function splitCardNote(note: string) {
  const parts: string[] = [];
  for (let start = 0; start < note.length;) {
    let end = Math.min(note.length, start + 320);
    if (end < note.length) {
      const boundary = note.lastIndexOf(" ", end);
      if (boundary > start + 265) end = boundary + 1;
      if (/[\uD800-\uDBFF]/.test(note[end - 1])) end--;
    }
    parts.push(note.slice(start, end));
    start = end;
  }
  return parts;
}
