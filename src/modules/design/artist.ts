import { maxDesignImages, createDesign, validateDesign, type DesignDocument } from "./contracts.ts";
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
// Editions without a grid were published with twenty frames per sheet.
// Both renditions of a layer share the grid, but can have different frame counts.
export function sheetLayout(grid?: Sequence["grid"]) {
  return grid === "2x2"
    ? { columns: 2, rows: 2, size: 4 }
    : { columns: 5, rows: 4, size: 20 };
}
export type CoverLabel = {
  block: string;
  color: string;
  x: number;
  y: number;
  width: number;
  height: number;
};
export type Sequence = {
  grid?: "2x2";
  envelopeReveal?: boolean;
  labels?: CoverLabel[];
  sheets: string[];
  frames: number;
  duration: number;
  reveal: number;
};
// An artist can retain the approved print alongside the repaired artwork.
// Coordinates refer to the source rectangle, before it is placed on the page.
export type PrintedArea = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
};
export type OriginalPrint = {
  poster: string;
  sheets: string[];
  frames: number;
  areas: PrintedArea[];
};
export type Artwork = {
  originalPrint?: OriginalPrint;
  customerPhoto?: boolean;
  sequence?: Sequence;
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
  importDigest?: string;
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
export type Edition = Omit<Blueprint, "rights" | "source" | "cleared" | "importDigest"> & {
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
  "id label shape panel x y width height rotation order fill stroke weight opacity radius gradient angle outline flip flipY blend shadow blur saturation contrast brightness mask asset fit focusX focusY points locked hidden group customerPhoto sequence originalPrint".split(
    " ",
  );
function validSequence(s: Sequence) {
  return (
    s &&
    Object.keys(s).every((k) => ["frames", "duration", "reveal", "sheets", "labels", "envelopeReveal", "grid"].includes(k)) &&
    (s.grid === undefined || s.grid === "2x2") &&
    (s.envelopeReveal === undefined || typeof s.envelopeReveal === "boolean") &&
    (s.labels === undefined ||
      (s.reveal > 0 &&
        Array.isArray(s.labels) &&
        s.labels.length <= 20 &&
        s.labels.every(
          (l) =>
            l &&
            Object.keys(l).every((key) => ["block", "x", "y", "width", "height", "color"].includes(key)) &&
            typeof l.block === "string" &&
            /^[a-z0-9-]{1,40}$/.test(l.block) &&
            color(l.color) &&
            number(l.x, 0, 100) &&
            number(l.y, 0, 100) &&
            number(l.width, 0.1, 100 - l.x) &&
            number(l.height, 0.1, 100 - l.y),
        ))) &&
    Number.isInteger(s.frames) &&
    number(s.frames, 1, 200) &&
    Number.isInteger(s.duration) &&
    number(s.duration, 1, 30000) &&
    s.frames <= Math.ceil(s.duration * 16 / 1000) &&
    Number.isInteger(s.reveal) &&
    number(s.reveal, 0, s.duration - 1) &&
    Array.isArray(s.sheets) &&
    s.sheets.length === Math.ceil(s.frames / sheetLayout(s.grid).size) &&
    s.sheets.every((id) => typeof id === "string" && /^[a-f0-9-]{36}$/.test(id))
  );
}
const imageId = (id: unknown) => typeof id === "string" && /^[a-f0-9-]{36}$/.test(id);
function validPrint(l: Artwork) {
  const p = l.originalPrint;
  if (p === undefined) return true;
  return !!p && l.shape === "image" && !l.customerPhoto && l.panel === "front" && !!l.locked &&
    Object.keys(p).every(k => ["poster", "frames", "sheets", "areas"].includes(k)) &&
    imageId(p.poster) && Array.isArray(p.sheets) &&
    (l.sequence ? validSequence({ ...l.sequence, frames: p.frames, sheets: p.sheets })
      : p.frames === 0 && p.sheets.length === 0) &&
    Array.isArray(p.areas) && p.areas.length > 0 && p.areas.length <= 24 &&
    p.areas.every(a => a && Object.keys(a).every(k => ["id","x","y","width","height"].includes(k)) &&
      typeof a.id === "string" && /^[a-z0-9-]{1,48}$/.test(a.id) &&
      number(a.x,0,100) && number(a.y,0,100) &&
      number(a.width,0.01,100.001-a.x) && number(a.height,0.01,100.001-a.y)) &&
    new Set(p.areas.map(a => a.id)).size === p.areas.length;
}
export function artworkAssets(l: Artwork) {
  const p = l.originalPrint;
  return l.asset ? [l.asset, ...(l.sequence?.sheets ?? []), ...(p ? [p.poster, ...p.sheets] : [])] : [];
}

export function mapArtworkAssets(l: Artwork, map: (id: string) => string) {
  if (l.asset) l.asset = map(l.asset);
  if (l.sequence) l.sequence.sheets = l.sequence.sheets.map(map);
  if (l.originalPrint) {
    l.originalPrint.poster = map(l.originalPrint.poster);
    l.originalPrint.sheets = l.originalPrint.sheets.map(map);
  }
}
function validLayer(l: Artwork) {
  return (
    l &&
    Object.keys(l).every((key) => fields.includes(key)) &&
    typeof l.id === "string" &&
    /^art-[a-f0-9-]{8,36}$/.test(l.id) &&
    typeof l.label === "string" &&
    l.label.length <= 50 &&
    shapes.includes(l.shape) &&
    (l.customerPhoto === undefined || (l.shape === "image" && typeof l.customerPhoto === "boolean")) &&
    (l.sequence === undefined || (l.shape === "image" && !l.customerPhoto && validSequence(l.sequence))) &&
    validPrint(l) &&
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
    (b.importDigest !== undefined &&
      (typeof b.importDigest !== "string" || !/^[a-f0-9]{64}$/.test(b.importDigest))) ||
    b.layers.filter((l) => l.sequence).length > 1 ||
    b.layers.filter((l) => l.originalPrint).length > 1 ||
    new Set(b.layers.map((l) => l.id)).size !== b.layers.length ||
    JSON.stringify(b).length > 90000
  )
    throw new Error("Check the template name, category and artwork bounds (up to 64 art layers).");
  const photos = b.layers.filter((l) => l.customerPhoto && !l.hidden);
  if (
    photos.length > maxDesignImages ||
    photos.some(
      (l) =>
        l.width < 10 || l.height < 10 || l.x < 0 || l.y < 0 || l.x + l.width > 100 || l.y + l.height > 100,
    )
  )
    throw new Error(
      "Use up to four customer photos. Keep each inside the page and at least 10% wide and tall.",
    );
  if (
    photos.some(
      (l) =>
        (l.mask && !["rectangle", "arch", "oval"].includes(l.mask)) ||
        l.radius ||
        l.shadow ||
        l.blur ||
        (l.blend && l.blend !== "normal"),
    )
  )
    throw new Error(
      "Use a rectangle, arch or oval and remove corner, shadow, blur and blend effects for customer photos.",
    );
  const design = validateDesign(b.design, b.kind === "card" ? "card" : "invitation", !!b.importDigest);
  const print = b.layers.find(l => l.originalPrint)?.originalPrint;
  if (print && (!b.importDigest || design.template !== "blank" ||
    print.areas.some(a => !photos.some(l => l.id === a.id && l.panel === "front") &&
      !design.blocks.some(t => t.id === a.id && !t.hidden && (t.panel ?? "front") === "front"))))
    throw new Error("Keep every original print area linked to a visible imported field or photo.");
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
  if (
    submit &&
    b.layers.some(
      (l) =>
        !l.hidden &&
        l.sequence?.labels?.some(
          (label) =>
            !design.blocks.some((block) => block.id === label.block && !block.hidden && !block.locked),
        ),
    )
  )
    throw new Error("Keep the text linked to the opening cover visible and editable.");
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
    ...(b.importDigest ? { importDigest: b.importDigest } : {}),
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
