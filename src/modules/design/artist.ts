import { createDesign, validateDesign, type DesignDocument } from "./contracts.ts";
import { panelNames, type PanelName } from "./folded-card.ts";
import { templateDetail, detailLevels, type TemplateDetail } from "../media/template-detail.ts";
import { cardCategory, cardOccasions } from "../media/card-occasions.ts";
import { templates, cardTemplates } from "../media/catalog.ts";

export const collections = {
  card: "Greeting cards",
  invitation: "Invitations",
  "save-the-date": "Save the dates",
};
export type Collection = keyof typeof collections;
export const collectionKeys = Object.keys(collections) as Collection[];
export const shapes = [
  "rectangle",
  "ellipse",
  "arch",
  "diamond",
  "star",
  "heart",
  "petal",
  "sparkle",
  "line",
  "ink",
  "image",
] as const;
export const photoMasks = ["rectangle", "oval", "arch", "diamond", "heart", "star", "petal"] as const;
export const blends = [
  "normal",
  "multiply",
  "screen",
  "overlay",
  "darken",
  "lighten",
  "soft-light",
  "difference",
] as const;
export type Artwork = {
  id: string;
  label: string;
  shape: (typeof shapes)[number];
  panel: PanelName;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  order: number;
  fill: string;
  stroke: string;
  weight: number;
  opacity: number;
  radius: number;
  gradient?: string;
  angle?: number;
  outline?: boolean;
  flip?: boolean;
  flipY?: boolean;
  blend?: (typeof blends)[number];
  shadow?: number;
  blur?: number;
  saturation?: number;
  contrast?: number;
  brightness?: number;
  mask?: (typeof photoMasks)[number];
  asset?: string;
  fit?: "contain" | "cover";
  focusX?: number;
  focusY?: number;
  points?: number[][];
  locked?: boolean;
  hidden?: boolean;
  group?: string;
};
export const galleryTones = ["Funny", "Heartfelt", "Sweet", "Faith"] as const;
export const galleryRecipients = [
  "Anyone",
  "Partner",
  "Mom",
  "Dad",
  "Grandparent",
  "Kid",
  "Friend",
  "Coworker",
  "Sibling",
  "Teacher",
  "Couple",
  "New parents",
] as const;
export type Blueprint = {
  tone?: (typeof galleryTones)[number];
  recipient?: (typeof galleryRecipients)[number];
  name: string;
  kind: Collection;
  category: string;
  description: string;
  keywords: string;
  detail: TemplateDetail;
  credit: string;
  source: string;
  rights: string;
  cleared: boolean;
  design: DesignDocument;
  layers: Artwork[];
};
export type Edition = Omit<Blueprint, "rights" | "source" | "cleared"> & {
  id: string;
  project: string;
  edition_no: number;
};
export const stationeryCategories = [
  "Wedding",
  "Celebration",
  "Baby",
  "Birthday",
  "Everyday",
  "Graduation",
  "Remembrance",
  "Thanks",
];
export function categories(kind: Collection) {
  return kind === "card" ? [...cardOccasions].sort() : stationeryCategories;
}
export function originals(kind: Collection) {
  return (kind === "card" ? cardTemplates : templates).filter(
    (item) =>
      item.id !== "blank" &&
      (!("archived" in item) || !item.archived) &&
      (kind === "card" || "collection" in item || "artwork" in item) &&
      (!("kinds" in item) ||
        !item.kinds ||
        (item.kinds as readonly string[]).includes(kind === "card" ? "card" : "invitation")),
  );
}
const number = (value: number, min: number, max: number) =>
  Number.isFinite(value) && value >= min && value <= max;
const color = (value: string) => typeof value === "string" && /^#[a-f0-9]{6}$/i.test(value);
const fields =
  "id label shape panel x y width height rotation order fill stroke weight opacity radius gradient angle outline flip flipY blend shadow blur saturation contrast brightness mask asset fit focusX focusY points locked hidden group".split(
    " ",
  );
function validLayer(l: Artwork) {
  return (
    l &&
    Object.keys(l).every((key) => fields.includes(key)) &&
    typeof l.id === "string" &&
    /^art-[a-f0-9-]{8,36}$/.test(l.id) &&
    typeof l.label === "string" &&
    l.label.length <= 50 &&
    shapes.includes(l.shape) &&
    panelNames.includes(l.panel) &&
    number(l.x, -100, 100) &&
    number(l.y, -100, 100) &&
    number(l.width, 0.1, 200) &&
    number(l.height, 0.1, 200) &&
    number(l.rotation, -180, 180) &&
    Number.isInteger(l.order) &&
    number(l.order, 0, 100) &&
    color(l.fill) &&
    color(l.stroke) &&
    number(l.weight, 0, 30) &&
    number(l.opacity, 0, 100) &&
    number(l.radius, 0, 50) &&
    (l.gradient === undefined || color(l.gradient)) &&
    number(l.angle ?? 0, 0, 360) &&
    [l.locked, l.hidden, l.flip, l.flipY, l.outline].every(
      (v) => v === undefined || typeof v === "boolean",
    ) &&
    (!l.group || (typeof l.group === "string" && /^[a-f0-9-]{36}$/.test(l.group))) &&
    (l.blend === undefined || blends.includes(l.blend)) &&
    number(l.shadow ?? 0, 0, 40) &&
    number(l.blur ?? 0, 0, 20) &&
    [l.brightness, l.saturation, l.contrast].every((v) => v === undefined || number(v, 0, 200)) &&
    [l.focusX, l.focusY].every((v) => v === undefined || number(v, 0, 100)) &&
    (l.mask === undefined || (l.shape === "image" && photoMasks.includes(l.mask))) &&
    (l.fit === undefined || ["cover", "contain"].includes(l.fit)) &&
    (l.shape === "image"
      ? typeof l.asset === "string" && /^[a-f0-9-]{36}$/.test(l.asset)
      : l.asset === undefined) &&
    (l.shape === "ink"
      ? Array.isArray(l.points) &&
        l.points.length >= 2 &&
        l.points.length <= 512 &&
        l.points.every((p) => Array.isArray(p) && p.length === 2 && p.every((n) => number(n, 0, 100)))
      : l.points === undefined)
  );
}
export function validateBlueprint(b: Blueprint, submit = false): Blueprint {
  if (
    !b ||
    !collectionKeys.includes(b.kind) ||
    !categories(b.kind).includes(b.category) ||
    !detailLevels.includes(b.detail) ||
    (b.tone !== undefined && !galleryTones.includes(b.tone)) ||
    (b.recipient !== undefined && !galleryRecipients.includes(b.recipient)) ||
    ![b.name, b.description, b.keywords, b.credit, b.source, b.rights].every(
      (v) => typeof v === "string" && v.length <= 600 && !/[\u0000-\u0008]/.test(v),
    ) ||
    !b.name.trim() ||
    b.name.length > 90 ||
    typeof b.cleared !== "boolean" ||
    !Array.isArray(b.layers) ||
    b.layers.length > 64 ||
    !b.layers.every(validLayer) ||
    new Set(b.layers.map((l) => l.id)).size !== b.layers.length ||
    JSON.stringify(b).length > 90000
  )
    throw new Error("Check the template name, category and artwork bounds (up to 64 art layers).");
  const design = validateDesign(b.design, b.kind === "card" ? "card" : "invitation");
  if (
    design.edition ||
    design.envelope?.to ||
    b.layers.some((layer) => design.blocks.some((block) => block.id === layer.id)) ||
    design.premiumEdition ||
    design.artId ||
    design.gif ||
    design.images?.length ||
    (b.kind === "save-the-date") !== !!design.variant ||
    (b.kind === "card" && design.version !== 2) ||
    (b.kind !== "card" && b.layers.some((layer) => layer.panel !== "front")) ||
    (design.template !== "blank" && !originals(b.kind).some((item) => item.id === design.template))
  )
    throw new Error("Use the matching gallery and dedicated artwork uploads.");
  if (submit && (!b.cleared || !b.credit.trim() || !b.source.trim() || !b.rights.trim()))
    throw new Error("Record the creator, source and usage rights before submitting.");
  if (
    submit &&
    ["message", ...(b.kind === "card" ? [] : ["title", "details"])].some(
      (id) => !design.blocks.some((block) => block.id === id && !block.hidden && !block.locked),
    )
  )
    throw new Error("Keep the message and event fields visible and editable.");
  return {
    name: b.name.trim(),
    category: b.category,
    ...(b.kind === "card" ? { tone: b.tone ?? "Heartfelt", recipient: b.recipient ?? "Anyone" } : {}),
    kind: b.kind,
    description: b.description,
    keywords: b.keywords,
    detail: b.detail,
    credit: b.credit,
    source: b.source,
    rights: b.rights,
    cleared: b.cleared,
    design,
    layers: b.layers,
  };
}

type Original = ReturnType<typeof originals>[number];
export function starter(kind: Collection, item?: Original): Blueprint {
  const card = kind === "card";
  const category = item
    ? card
      ? cardCategory(item.category)
      : item.category
    : card
      ? "Birthday"
      : "Wedding";
  const design = createDesign(
    card ? "card" : "invitation",
    category,
    item?.id || (card ? "blank" : "botanical"),
    kind === "save-the-date" ? kind : undefined,
  );
  if (!item) {
    design.template = "blank";
    design.background = "#fffaf2";
    if (card)
      design.blocks = design.blocks.map((b) =>
        b.id === "cover-greeting" ? { ...b, text: "Happy birthday", font: "playfair-display" } : b,
      );
  }
  const tone = item && "tone" in item ? item.tone : "Heartfelt";
  return {
    ...(card
      ? {
          tone:
            tone === "Witty" || tone === "Cheeky"
              ? "Funny"
              : tone === "Cute"
                ? "Sweet"
                : tone === "Faith"
                  ? "Faith"
                  : "Heartfelt",
          recipient: "Anyone",
        }
      : {}),
    name: item?.name || "Untitled design",
    kind,
    category: categories(kind).includes(category) ? category : categories(kind)[0],
    description: item?.description || "",
    detail: item ? templateDetail(item) : "Balanced",
    keywords: "",
    design,
    layers: [],
    credit: item ? "TheDigitalCardBox" : "",
    source: item ? "Original catalog · " + item.id : "",
    rights: "",
    cleared: false,
  };
}
