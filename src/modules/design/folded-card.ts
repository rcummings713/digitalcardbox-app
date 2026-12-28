import { textLimits } from "../limits.ts";
import { isHumorTemplate } from "../media/studio-collection.ts";
import type { DesignBlock, DesignDocument, DesignMotion, LayerPlacement } from "./contracts.ts";

export const panelNames = ["front", "insideLeft", "insideRight", "back"] as const;
export type PanelName = (typeof panelNames)[number];
export const panelLabels: Record<PanelName, string> = {
  front: "Front", insideLeft: "Inside left", insideRight: "Inside right", back: "Back",
};
export const elementStyles = [
  "rectangle", "circle", "arch", "divider", "border", "scallop", "polaroid",
  "botanical", "balloons", "rings", "stars", "graduation", "candle",
  "seal", "ribbon", "stamp", "confetti", "flowers", "celebration", "tea",
  "heart", "gift", "cupcake", "sparkler", "daisy", "clover", "sunglasses", "crescent",
] as const;
export const paperFinishes = {
  aged: { label: "Aged", color: "#f1dfb8" },
  "burnt-edge": { label: "Burnt edge", color: "#eed8ac" },
  notebook: { label: "Notebook", color: "#fffdf8" },
  kraft: { label: "Kraft", color: "#c99e74" },
  watercolor: { label: "Watercolor", color: "#f6efea" },
  vellum: { label: "Vellum", color: "#f5efe4" },
} as const;
export type PaperFinish = keyof typeof paperFinishes;
export const pageTextures = [
  "plain", "cotton", "linen", "deckled", "gradient", "stripes", "gingham",
  "aged", "burnt-edge", "notebook", "kraft", "watercolor", "vellum",
] as const;
export function paperFinish(texture: string | undefined) {
  return texture && Object.hasOwn(paperFinishes, texture) ? paperFinishes[texture as PaperFinish] : undefined;
}
export type PanelElement = Omit<LayerPlacement, "panel"> & {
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
export const envelopeLiners = ["plain", "stripes", "botanical", "gingham", "confetti", "christmas", "midnight", "silver", "gold"] as const;
export const envelopeSeals = ["wax", "stamp", "ribbon", "none"] as const;
export const envelopeStamps = ["stamp", "botanical", "stars", "rings", "balloons", "snowflake", "heart", "none"] as const;
export const envelopeRecipientLimit = textLimits.recipient;
export type Envelope = {
  to?: string;
  color?: string;
  backdrop?: string;
  sealColor?: string;
  liner: (typeof envelopeLiners)[number];
  seal: (typeof envelopeSeals)[number];
  stamp?: (typeof envelopeStamps)[number];
  postmark?: boolean;
};
export type CardPanels = Record<PanelName, CardPanel>;

export function textPanel(block: DesignBlock): PanelName {
  return block.id === "message" || block.id === "signature" ? "insideRight" : block.panel ?? "front";
}

export function validateLayerPlacement(value: Record<string, unknown>, allowPanel: boolean) {
  if ((!allowPanel && value.panel !== undefined) ||
      (value.panel !== undefined && !panelNames.includes(value.panel as PanelName)) ||
      (value.order !== undefined && (!Number.isSafeInteger(value.order) || !bounded(value.order, 0, 100))) ||
      (value.motion !== undefined && !["none", "fade", "rise", "zoom", "stagger", "drift"].includes(String(value.motion))) ||
      ["locked", "hidden"].some(key => value[key] !== undefined && typeof value[key] !== "boolean"))
    throw new Error("Choose a valid layer placement.");
  return {
    ...(value.panel !== undefined ? { panel: value.panel as PanelName } : {}),
    ...(value.order !== undefined ? { order: value.order as number } : {}),
    ...(value.hidden ? { hidden: true } : {}),
    ...(value.locked ? { locked: true } : {}),
    ...(value.motion ? { motion: value.motion as DesignMotion } : {}),
  };
}

export function foldCard(design: DesignDocument, creating = false) {
  const page = (): CardPanel => ({ paper: "plain", text: "", elements: [] });
  const pages = design.pages ?? { front: page(), insideLeft: page(), insideRight: page(), back: page() };
  const message = design.blocks.find(block => block.id === "message");
  const needsCover = design.template === "blank" && !design.blocks.some(block => textPanel(block) === "front");
  const cover: DesignBlock = { id: "cover-greeting", label: "Title", text: "", x: 13, y: 40,
    width: 74, height: 18, size: 32, align: "center", font: "script" };
  const note = design.blocks.find(block => block.id === "message")?.text ?? pages.insideRight.text;
  const blocks = design.blocks.map(block => block.panel || !["message", "signature"].includes(block.id)
    ? block
    : block.id === "message"
      ? { ...block, panel: "insideRight" as const, x: 10, y: 22, width: 80, height: 53, size: Math.max(18, block.size), align: "center" as const }
      : { ...block, panel: "insideRight" as const, x: 12, y: 79, width: 76, height: 14, align: "center" as const });
  if (!message) blocks.push({ id: "message", label: "Message", text: note, panel: "insideRight", x: 10, y: 22,
    width: 80, height: 53, size: 20, align: "center" });
  if (!blocks.some(block => block.id === "signature")) {
    blocks.push({ id: "signature", label: "Signature", text: "", panel: "insideRight",
      x: 12, y: 79, width: 76, height: 14, size: 20, align: "center", font: "script" });
  }
  if (needsCover) blocks.push(cover);
  for (const [face, id, label] of [
    ["insideLeft", "legacy-inside", "Inside sentiment"],
    ["back", "legacy-back", "Back text"],
  ] as const) {
    if (!pages[face].text || blocks.some(block => block.id === id)) continue;
    blocks.push({ id, label, text: pages[face].text, panel: face, x: 12, y: 32,
      width: 76, height: 31, size: 24, align: "center" });
  }
  if (!creating && design.version !== 2 && design.template !== "blank" && !isHumorTemplate(design.template) && !blocks.some(block => textPanel(block) === "insideLeft")) {
    const sentiment = /wedding|anniversary/i.test(design.occasion) ? "To a lifetime of little joys, together."
      : /birthday/i.test(design.occasion) ? "Here’s to a day as wonderful as you."
      : /baby/i.test(design.occasion) ? "A little life, a whole world of love."
      : /graduat/i.test(design.occasion) ? "Here’s to how far you’ve come."
      : "Thinking of you and sending a little love.";
    blocks.push({ id: "inside-sentiment", label: "Printed sentiment", text: sentiment, panel: "insideLeft",
      x: 12, y: 36, width: 76, height: 31, size: 27, align: "center", font: "serif" });
  }
  return {
    ...design,
    blocks,
    version: 2 as const,
    pages: { ...pages, insideLeft: { ...pages.insideLeft, text: "" },
      insideRight: { ...pages.insideRight, text: note }, back: { ...pages.back, text: "" } },
    envelope: design.envelope ?? matchedEnvelope(design, creating),
  };
}

const seasonalEnvelopes: Record<string, Envelope> = {
  Christmas: { color: "#f0e3cd", liner: "christmas", seal: "ribbon", sealColor: "#8f3848", stamp: "snowflake" },
  "New Year": { color: "#263b50", liner: "midnight", seal: "stamp", sealColor: "#84612b", stamp: "stars" },
  "Valentine's Day": { color: "#f9e7e4", liner: "plain", seal: "ribbon", sealColor: "#8f3848", stamp: "heart" },
  Hanukkah: { color: "#e5ebf4", liner: "silver", seal: "stamp", sealColor: "#5a6781", stamp: "stars" },
  Diwali: { color: "#fff4df", liner: "gold", seal: "ribbon", sealColor: "#84612b", stamp: "stars" },
  Eid: { color: "#fff4df", liner: "gold", seal: "ribbon", sealColor: "#84612b", stamp: "stars" },
  "Lunar New Year": { color: "#fff4df", liner: "gold", seal: "ribbon", sealColor: "#9a3434", stamp: "stars" },
};

function matchedEnvelope(design: DesignDocument, creating: boolean): Envelope {
  if (design.template === "blank")
    return { color: "#ffffff", liner: "plain", seal: "none", stamp: "none" };
  if (creating) {
    if (/sympathy|get well|remembrance|celebration of life/i.test(design.occasion))
      return { liner: "plain", seal: "none", stamp: "none" };
    if (Object.hasOwn(seasonalEnvelopes, design.occasion)) return { ...seasonalEnvelopes[design.occasion] };
  }
  if (/birthday|baby|congratulat/i.test(design.occasion))
    return { liner: "confetti", seal: "ribbon", stamp: "balloons" };
  if (/wedding|anniversary/i.test(design.occasion))
    return { liner: "botanical", seal: "wax", stamp: "botanical" };
  if (/graduat|retire/i.test(design.occasion))
    return { liner: "stripes", seal: "stamp", stamp: "stars" };
  return { liner: "plain", seal: "wax", stamp: "stamp" };
}

const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const color = (value: unknown): value is string => typeof value === "string" && /^#[a-f\d]{6}$/i.test(value);
const bounded = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;

export function validateElements(elements: unknown) {
  const invalid = (): never => { throw new Error("Choose valid design elements."); };
  if (!Array.isArray(elements) || elements.length > 40) return invalid();
  const ids = new Set<string>();
  for (const element of elements) {
    if (!object(element) || !Object.keys(element).every(key => [
      "id", "style", "x", "y", "width", "height", "rotation", "opacity", "color", "stroke", "locked", "order", "hidden", "motion",
    ].includes(key)) ||
        typeof element.id !== "string" || !/^[a-z0-9-]{1,40}$/.test(element.id) || ids.has(element.id) ||
        !elementStyles.includes(element.style as PanelElement["style"]) ||
        !bounded(element.x, 0, 100) || !bounded(element.y, 0, 100) ||
        !bounded(element.width, 1, 100 - element.x) || !bounded(element.height, 1, 100 - element.y) ||
        !bounded(element.rotation, -180, 180) || !bounded(element.opacity, 0, 1) ||
        !bounded(element.stroke, 0, 12) || !color(element.color) || typeof element.locked !== "boolean") return invalid();
    validateLayerPlacement(element, false);
    ids.add(element.id);
  }
  return elements as PanelElement[];
}

export function designPanel(value: DesignDocument, face: PanelName): CardPanel {
  return value.pages?.[face] ?? { paper: "plain", text: "", elements: value.elements ?? [] };
}

export function withPanel(value: DesignDocument, face: PanelName, panel: CardPanel): DesignDocument {
  return value.kind === "invitation" ? { ...value, elements: panel.elements } :
    { ...value, pages: { ...foldCard(value).pages, [face]: panel } };
}

export function validatePanels(pages: unknown, envelope: unknown) {
  const invalid = () => { throw new Error("Choose a valid card panel and envelope."); };
  if (!object(pages) || Object.keys(pages).length !== panelNames.length || !object(envelope) ||
      !Object.keys(envelope).every(key => ["color", "liner", "seal", "stamp", "sealColor", "backdrop", "postmark", "to"].includes(key)) ||
      (envelope.to !== undefined && (typeof envelope.to !== "string" ||
        envelope.to.length > 40 || /[\u0000-\u001f\u007f]/.test(envelope.to))) ||
      ["color", "sealColor", "backdrop"].some(key => envelope[key] !== undefined && !color(envelope[key])) ||
      !envelopeLiners.includes(envelope.liner as Envelope["liner"]) ||
      !envelopeSeals.includes(envelope.seal as Envelope["seal"]) ||
      (envelope.stamp !== undefined && !envelopeStamps.includes(envelope.stamp as NonNullable<Envelope["stamp"]>)) ||
      (envelope.postmark !== undefined && typeof envelope.postmark !== "boolean")) return invalid();
  const cleanPanels = Object.fromEntries(panelNames.map(name => {
    const page = pages[name];
    if (!object(page) || Object.keys(page).length !== 3 ||
        !pageTextures.includes(page.paper as CardPanel["paper"]) ||
        typeof page.text !== "string" || page.text.length > (name === "insideRight" ? 5000 : 1000) ||
        !Array.isArray(page.elements) || page.elements.length > 40) return invalid();
    validateElements(page.elements);
    return [name, page];
  })) as CardPanels;
  const clean = envelope as Envelope;
  return { pages: cleanPanels, envelope: clean.to === undefined ? clean : { ...clean, to: clean.to.trim() } };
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
