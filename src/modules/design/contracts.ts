import { pressInvitations, reissuedInvitations, sceneHeading, sceneInvitation, sceneInvitations } from "../media/scene-collection.ts";
import { findCardConcept } from "../media/card-concepts.ts";
import { cardCategory, cardOccasions } from "../media/card-occasions.ts";
import { letteringCover, letteringPresets, printedSentimentSize } from "./lettering.ts";
import { refreshedCardCopy, studioCardCopy } from "../media/studio-card-copy.ts";
import { fontChoices } from "./fonts.ts";
export { fontChoices } from "./fonts.ts";
import { foldCard, validateLayerPlacement, validatePanels, validateElements } from "./folded-card.ts";
import type { CardPanels, Envelope, PanelName } from "./folded-card.ts";
import { studioCollection } from "../media/studio-collection.ts";
import { studioCover, studioTextBlocks } from "./studio-presets.ts";
import { premiumEditions } from "../cards/premium.ts";
import type { PremiumEdition } from "../cards/premium.ts";
import { templates, findGif } from "../media/catalog.ts";
import type { TemplateId } from "../media/catalog.ts";
import { eventTypes } from "../events/occasions.ts";
export type DesignKind = "card" | "invitation";
export const palettes = {
  blush: {
    name: "Blush & copper",
    paper: "#f9eeea",
    ink: "#573d39",
    accent: "#ac756a",
  },
  ivory: {
    name: "Ivory & gold",
    paper: "#fff9ed",
    ink: "#51422f",
    accent: "#ac884e",
  },
  sage: {
    name: "Sage garden",
    paper: "#edf0e7",
    ink: "#354b3d",
    accent: "#6e8769",
  },
  midnight: {
    name: "Midnight sky",
    paper: "#263b50",
    ink: "#fff5de",
    accent: "#d9bc79",
  },
  pine: {
    name: "Evergreen",
    paper: "#223e34",
    ink: "#f2f9ed",
    accent: "#bbce9b",
  },
  plum: {
    name: "Deep plum",
    paper: "#492a45",
    ink: "#fff1f8",
    accent: "#e0b5ce",
  },
  lilac: {
    name: "Soft lilac",
    paper: "#f0e7f3",
    ink: "#553d5d",
    accent: "#a57ba9",
  },
  ocean: {
    name: "Coastal blue",
    paper: "#e7eef1",
    ink: "#354e60",
    accent: "#738c9d",
  },
} as const;
export const motionChoices = {
  none: "Still",
  fade: "Soft fade",
  rise: "Gentle rise",
  zoom: "Slow zoom",
  stagger: "One after another",
  drift: "Paper float",
} as const;
export type DesignMotion = keyof typeof motionChoices;
export const motionSpeeds = {
  quick: { label: "Quick", duration: 1600, stagger: 180 },
  standard: { label: "Standard", duration: 2600, stagger: 300 },
  slow: { label: "Slow", duration: 4400, stagger: 500 },
  relaxed: { label: "Very slow", duration: 7200, stagger: 970 },
} as const;
export type MotionSpeed = keyof typeof motionSpeeds;
export type DesignVariant = "save-the-date";
export const photoLibrary = {
  flowers: { label: "Pink flowers", url: "/images/flowers.jpg" },
  celebration: { label: "Candlelit celebration", url: "/images/celebration.jpg" },
  tea: { label: "A quiet moment", url: "/images/tea.jpg" },
  weddingTable: { label: "Wedding table", url: "/images/occasion-wedding.webp" },
  graduationCap: { label: "Graduation setting", url: "/images/occasion-graduation.webp" },
  birthdayCake: { label: "Birthday scene", url: "/images/occasion-birthday.webp" },
  bridalFlowers: { label: "Bridal shower flowers", url: "/images/occasion-bridal-shower.webp" },
  babyDetails: { label: "Baby shower details", url: "/images/occasion-baby-shower.webp" },
  summer2006V2: { label: "Summer 2006", url: "/images/studio/throwback-summer.webp", focusY: 20 },
  gradePicnicV2: { label: "2nd Grade Picnic", url: "/images/studio/throwback-picnic.webp", focusY: 15 },
  birthday1996V2: { label: "1996 Birthday", url: "/images/studio/throwback-birthday.webp", focusY: 40 },
} as const;

// Saved designs reference photos by ID. Keep their original artwork out of the pickers.
export const designPhotos = {
  ...photoLibrary,
  summer2006: { label: "Summer 2006", url: "/images/studio/throwback-summer.png" },
  gradePicnic: { label: "2nd Grade Picnic", url: "/images/studio/throwback-picnic.png" },
  birthday1996: { label: "1996 Birthday", url: "/images/studio/throwback-birthday.png" },
} as const;
export function templatePhoto(source: string): source is `template-${string}` {
  return /^template-[a-f0-9-]{36}$/.test(source);
}
export function photoAsset(source: Exclude<DesignImage["source"], "upload">) {
  return templatePhoto(source)
    ? { label: "Template photo", url: "/api/templates/art/" + source.slice(9) }
    : designPhotos[source];
}
export const maxDesignImages = 4;
export const maxStudioImageBytes = 1_500_000;
export const maxStudioImageSide = 2400;
export const photoFrames = ["rectangle", "arch", "circle", "oval", "rounded", "polaroid", "torn edge", "scalloped"] as const;
export type LayerPlacement = {
  panel?: PanelName;
  order?: number;
  hidden?: boolean;
  locked?: boolean;
  motion?: DesignMotion;
};
export const photoFilters = ["Natural", "Warm", "Cool", "Vivid", "Soft", "Vintage", "Mono", "Color Pop"] as const;
export type DesignImage = LayerPlacement & {
  id: string;
  source: "upload" | keyof typeof designPhotos | `template-${string}`;
  alt: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fit: "cover" | "contain";
  frame?: (typeof photoFrames)[number];
  rotation?: number;
  focusX?: number;
  focusY?: number;
  flipX?: boolean;
  flipY?: boolean;
  brightness?: number;
  contrast?: number;
  saturation?: number;
  filter?: (typeof photoFilters)[number];
  opacity?: number;
};

// Printed stationery may bind several differently styled rows to one event field.
export type LineStyle = Partial<Pick<DesignBlock,
  "font" | "bold" | "italic" | "uppercase" | "tracking" | "color">> & { scale?: number };
export const importedType = { min: 6, max: 96, minHeight: 3 } as const;

export interface DesignBlock extends LayerPlacement {
  lineStyles?: LineStyle[];
  id: string;
  label: string;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  size: number;
  align: "left" | "center" | "right" | "justify";
  font?: keyof typeof fontChoices;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  uppercase?: boolean;
  tracking?: number;
  leading?: number;
  rotation?: number;
  opacity?: number;
  effect?: "shadow" | "lift" | "outline" | "echo" | "neon";
  color?: string;
  motion?: DesignMotion;
}
// A deliberate whole-field style choice supersedes that attribute on every row.
export function styleBlock(block: DesignBlock, patch: Partial<DesignBlock>): DesignBlock {
  const result = { ...block, ...patch };
  if (block.lineStyles && !patch.lineStyles) {
    result.lineStyles = block.lineStyles.map(line =>
      Object.fromEntries(Object.entries(line).filter(([key]) => !(key in patch))));
  }
  return result;
}
export interface DesignDocument {
  version: 1 | 2;
  edition?: string;
  pages?: CardPanels;
  elements?: CardPanels["front"]["elements"];
  envelope?: Envelope;
  kind: DesignKind;
  occasion: string;
  template: TemplateId;
  palette: keyof typeof palettes;
  font: keyof typeof fontChoices;
  blocks: DesignBlock[];
  background?: string;
  images?: DesignImage[];
  gif?: string;
  artId?: string;
  variant?: DesignVariant;
  motion?: DesignMotion;
  artworkMotion?: DesignMotion;
  motionSpeed?: MotionSpeed;
  premiumEdition?: PremiumEdition;
}
const plain = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const only = (v: Record<string, unknown>, keys: string[]) =>
  Object.keys(v).every((key) => keys.includes(key));
const hexColor = (value: unknown): value is string =>
  typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);

function optionalNumber(value: unknown, min: number, max: number) {
  return value === undefined || typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

export function validateDesign(
  value: unknown,
  kind?: DesignKind,
  studioImport = false,
): DesignDocument {
  const invalid = () => {
    throw new Error(
      "Choose a valid design with bounded text layers and bounded layout settings.",
    );
  };
  if (
    !plain(value) ||
    !only(value, [
      "version",
      "edition",
      "pages", "elements",
      "envelope",
      "kind",
      "occasion",
      "template",
      "palette",
      "font",
      "blocks",
      "background",
      "images",
      "gif",
      "artId",
      "variant",
      "motion",
      "artworkMotion",
      "motionSpeed",
      "premiumEdition",
    ])
  )
    return invalid();
  if (
    (value.edition !== undefined && (typeof value.edition !== "string" || !/^[a-f0-9-]{36}$/.test(value.edition))) ||
    (value.version !== 1 && value.version !== 2) ||
    (value.elements !== undefined && value.kind !== "invitation") ||
    (value.version === 2 && value.kind !== "card") ||
    (value.version === 1 && (value.pages !== undefined || value.envelope !== undefined)) ||
    !["card", "invitation"].includes(String(value.kind)) ||
    (kind && value.kind !== kind) ||
    (!eventTypes.includes(String(value.occasion)) && !(value.kind === "card" && cardOccasions.has(String(value.occasion)))) ||
    !templates.some((t) => t.id === value.template) ||
    !Object.hasOwn(palettes, String(value.palette)) ||
    !Object.hasOwn(fontChoices, String(value.font)) ||
    !Array.isArray(value.blocks) ||
    value.blocks.length < 1 ||
    value.blocks.length > (value.version === 2 ? 20 : value.edition || studioImport ? 16 : 6)
  )
    return invalid();
  const ids = new Set();
  let length = 0;
  const blocks = value.blocks.map((block: unknown) => {
    if (
      !plain(block) ||
      !only(block, [
        "id",
        "label",
        "text",
        "x",
        "y",
        "width",
        "height",
        "size",
        "align",
        "font",
        "bold",
        "italic",
        "lineStyles", "underline", "strike", "uppercase", "tracking", "leading", "rotation", "opacity", "effect",
        "color",
        "motion", "panel", "order", "hidden", "locked",
      ]) ||
      typeof block.id !== "string" ||
      !/^[a-z0-9-]{1,40}$/.test(block.id) ||
      ids.has(block.id) ||
      typeof block.label !== "string" ||
      block.label.length > 40 ||
      typeof block.text !== "string" ||
      block.text.length > 5000 ||
      typeof block.align !== "string" || !["left", "center", "right", "justify"].includes(block.align)
    )
      return invalid();
    if (
      (block.color !== undefined && !hexColor(block.color)) ||
      (block.font !== undefined &&
        (typeof block.font !== "string" ||
          !Object.hasOwn(fontChoices, block.font))) ||
      (block.motion !== undefined &&
        (typeof block.motion !== "string" ||
          !Object.hasOwn(motionChoices, block.motion))) ||
      !optionalNumber(block.tracking, -0.1, 0.6) ||
      !optionalNumber(block.leading, 0.5, 3) ||
      !optionalNumber(block.rotation, -180, 180) ||
      !optionalNumber(block.opacity, 0, 1) ||
      (block.effect !== undefined && (typeof block.effect !== "string" || !["shadow", "lift", "outline", "echo", "neon"].includes(block.effect))) ||
      ["bold", "italic", "underline", "strike", "uppercase"].some(
        (key) => block[key] !== undefined && typeof block[key] !== "boolean",
      )
    )
      return invalid();
    ids.add(block.id);
    length += block.text.length;
    for (const field of ["x", "y", "width", "height", "size"])
      if (typeof block[field] !== "number" || !Number.isFinite(block[field]))
        return invalid();
    const b = block as unknown as DesignBlock;
    const imported = (studioImport || !!value.edition) && value.template === "blank";
    if (b.lineStyles !== undefined && (!imported || !Array.isArray(b.lineStyles) ||
      b.lineStyles.length < 2 || b.lineStyles.length > 8 ||
      b.lineStyles.some(line => !plain(line) ||
        !only(line, ["font", "bold", "italic", "uppercase", "tracking", "color", "scale"]) ||
        (line.font !== undefined && (typeof line.font !== "string" || !Object.hasOwn(fontChoices, line.font))) ||
        (line.color !== undefined && !hexColor(line.color)) ||
        !optionalNumber(line.scale, .25, 2) || !optionalNumber(line.tracking, -.1, .6) ||
        [line.bold, line.italic, line.uppercase].some(v => v !== undefined && typeof v !== "boolean"))))
      return invalid();
    if (
      b.x < 3 ||
      b.y < 3 ||
      b.width < 30 ||
      b.width > 94 ||
      b.height < (imported ? importedType.minHeight : 8) ||
      b.height > 70 ||
      b.x + b.width > 97.1 ||
      b.y + b.height > 97.1 ||
      b.size < (imported ? importedType.min : 12) ||
      b.size > (value.version === 2 && b.panel === "front" && b.id.startsWith("lettering-") ? 120 : imported ? importedType.max : 40)
    )
      return invalid();
    return {
      id: b.id,
      label: b.label,
      text: b.text,
      x: b.x,
      y: b.y,
      width: b.width,
      height: b.height,
      size: b.size,
      align: b.align,
      ...(b.font ? { font: b.font } : {}),
      ...(b.lineStyles ? { lineStyles: b.lineStyles.map(line => ({ ...line })) } : {}),
      ...(b.bold ? { bold: true } : {}),
      ...(b.italic ? { italic: true } : {}),
      ...(b.underline ? { underline: true } : {}),
      ...(b.strike ? { strike: true } : {}),
      ...(b.uppercase ? { uppercase: true } : {}),
      ...(b.effect ? { effect: b.effect } : {}),
      ...(b.tracking !== undefined ? { tracking: b.tracking } : {}),
      ...(b.leading !== undefined ? { leading: b.leading } : {}),
      ...(b.rotation !== undefined ? { rotation: b.rotation } : {}),
      ...(b.opacity !== undefined ? { opacity: b.opacity } : {}),
      ...(b.color ? { color: b.color } : {}),
      ...(b.motion ? { motion: b.motion } : {}),
      ...validateLayerPlacement(block, value.version === 2),
    };
  });
  if (
    (value.variant !== undefined &&
      (value.variant !== "save-the-date" || value.kind !== "invitation")) ||
    ["motion", "artworkMotion"].some(
      (key) =>
        value[key] !== undefined &&
        (typeof value[key] !== "string" ||
          !Object.hasOwn(motionChoices, String(value[key]))),
    ) ||
    (value.motionSpeed !== undefined &&
      !Object.hasOwn(motionSpeeds, String(value.motionSpeed))) ||
    (value.premiumEdition !== undefined &&
      (value.kind !== "card" ||
        !premiumEditions.some((e) => e.id === value.premiumEdition))) ||
    length > 8000 ||
    (value.gif !== undefined &&
      (typeof value.gif !== "string" || !findGif(value.gif))) ||
    (value.artId !== undefined &&
      (typeof value.artId !== "string" || !/^[a-f0-9-]{36}$/.test(value.artId)))
  )
    return invalid();
  if (value.background !== undefined && !hexColor(value.background)) return invalid();
  if (value.images !== undefined && (!Array.isArray(value.images) || value.images.length > maxDesignImages))
    return invalid();
  let hasUpload = false;
  const images = (value.images as unknown[] | undefined)?.map((image): DesignImage => {
    if (!plain(image) || !only(image, ["id", "source", "alt", "x", "y", "width", "height", "fit", "frame", "focusX", "focusY", "rotation", "opacity", "flipX", "flipY", "filter", "brightness", "contrast", "saturation", "panel", "order", "hidden", "locked", "motion"]) ||
      !optionalNumber(image.opacity, 0, 1) ||
      !optionalNumber(image.brightness, -100, 100) || !optionalNumber(image.contrast, -100, 100) ||
      !optionalNumber(image.saturation, -100, 100) ||
      (image.filter !== undefined && !photoFilters.includes(image.filter as NonNullable<DesignImage["filter"]>)) ||
      ["flipX", "flipY"].some(key => image[key] !== undefined && typeof image[key] !== "boolean") ||
      typeof image.id !== "string" || !/^image-[a-z0-9-]{1,34}$/.test(image.id) || ids.has(image.id) ||
      typeof image.alt !== "string" || image.alt.length > 160 ||
      (image.source !== "upload" && (typeof image.source !== "string" || !(value.edition && templatePhoto(image.source)) && !Object.hasOwn(designPhotos, image.source))) ||
      (image.fit !== "cover" && image.fit !== "contain"))
      return invalid();
    const { id, source, alt, x, y, width, height, fit, frame, focusX, focusY, rotation } = image;
    if (rotation !== undefined && (typeof rotation !== "number" || !Number.isFinite(rotation) || rotation < -180 || rotation > 180)) return invalid();
    if ((frame !== undefined && !photoFrames.includes(frame as DesignImage["frame"] & string)) ||
        [focusX, focusY].some(focus => focus !== undefined && (typeof focus !== "number" || !Number.isFinite(focus) || focus < 0 || focus > 100))) return invalid();
    if (typeof x !== "number" || typeof y !== "number" || typeof width !== "number" || typeof height !== "number" ||
      ![x, y, width, height].every(Number.isFinite) || x < 0 || y < 0 ||
      width < 10 || height < 10 || x + width > 100 || y + height > 100)
      return invalid();
    if (source === "upload") {
      if (hasUpload || !value.artId) return invalid();
      hasUpload = true;
    }
    ids.add(id);
    return { id, source: source as DesignImage["source"], alt, x, y, width, height, fit,
      ...(frame !== undefined ? { frame: frame as DesignImage["frame"] } : {}),
      ...(typeof rotation === "number" ? { rotation } : {}),
      ...(typeof image.opacity === "number" ? { opacity: image.opacity } : {}),
      ...(typeof image.brightness === "number" ? { brightness: image.brightness } : {}),
      ...(typeof image.contrast === "number" ? { contrast: image.contrast } : {}),
      ...(typeof image.saturation === "number" ? { saturation: image.saturation } : {}),
      ...(image.filter ? { filter: image.filter as DesignImage["filter"] } : {}),
      ...(image.flipX ? { flipX: true } : {}),
      ...(image.flipY ? { flipY: true } : {}),
      ...(typeof focusX === "number" ? { focusX } : {}), ...(typeof focusY === "number" ? { focusY } : {}),
      ...validateLayerPlacement(image, value.version === 2) };
  });
  const design: DesignDocument = {
    version: value.version,
    ...(value.edition ? { edition: String(value.edition) } : {}),
    ...(value.elements !== undefined ? { elements: validateElements(value.elements) } : {}),
    ...(value.version === 2 ? validatePanels(value.pages, value.envelope) : {}),
    kind: value.kind as DesignKind,
    occasion: String(value.occasion),
    template: value.template as TemplateId,
    palette: value.palette as DesignDocument["palette"],
    font: value.font as DesignDocument["font"],
    blocks,
    ...(value.background ? { background: value.background as string } : {}),
    ...(images?.length ? { images } : {}),
    ...(value.gif ? { gif: String(value.gif) } : {}),
    ...(value.artId ? { artId: String(value.artId) } : {}),
    ...(value.variant ? { variant: "save-the-date" as const } : {}),
    ...(value.motion ? { motion: value.motion as DesignMotion } : {}),
    ...(value.premiumEdition
      ? { premiumEdition: value.premiumEdition as PremiumEdition }
      : {}),
    ...(value.motionSpeed
      ? { motionSpeed: value.motionSpeed as MotionSpeed }
      : {}),
    ...(value.artworkMotion
      ? { artworkMotion: value.artworkMotion as DesignMotion }
      : {}),
  };
  return design.version === 2 ? foldCard(design) : design;
}
export function templatePalette(id: TemplateId): DesignDocument["palette"] {
  const item = templates.find((template) => template.id === id)!;
  if ("palette" in item) return item.palette;
  if (["little-star", "midnight", "graduation"].includes(id)) return "midnight";
  if (item.motif === "olive" || item.motif === "garden") return "sage";
  if (item.motif === "lavender" || item.motif === "orchid") return "lilac";
  if (item.category === "Baby") return "ocean";
  if (item.category === "Birthday") return "blush";
  return "ivory";
}
function createBaseDesign(
  kind: DesignKind,
  occasion = "Wedding",
  template: TemplateId = "botanical",
): DesignDocument {
  const safe = eventTypes.includes(occasion) || (kind === "card" && cardOccasions.has(occasion)) ? occasion : kind === "card" ? "Thinking of you" : "Wedding";
  const studio = studioCollection.find((item) => item.id === template);
  if (studio && kind === "invitation")
    return {
      version: 1,
      kind,
      occasion: safe,
      template,
      palette: studio.palette,
      font: "serif",
      blocks: studioTextBlocks(kind, safe, studio.composition, studio.key),
    };
  const remembrance = safe === "Wake / Celebration of Life";
  return {
    version: 1,
    kind,
    occasion: safe,
    template,
    palette:
      template === "midnight"
        ? "midnight"
        : template === "garden"
          ? "sage"
          : "ivory",
    font: "serif",
    blocks:
      kind === "invitation"
        ? [
            {
              id: "heading",
              label: "Opening line",
              text: remembrance
                ? "Together, we remember"
                : "You’re warmly invited",
              x: 10,
              y: 17,
              width: 80,
              height: 10,
              size: 17,
              align: "center",
            },
            {
              id: "title",
              label: "Event title",
              text: remembrance
                ? "A life beautifully lived"
                : safe === "Wedding"
                  ? "Alex & Jamie"
                  : safe === "Baby shower"
                    ? "A little one is on the way"
                    : safe === "Sweet 16"
                      ? "Sweet sixteen"
                      : `A special ${safe.toLowerCase()}`,
              x: 10,
              y: 29,
              width: 80,
              height: 22,
              size: 32,
              align: "center",
            },
            {
              id: "details",
              label: "Date & place",
              text: "Saturday, June 12 · 4:00 PM\nThe Garden Room\nYour venue or address",
              x: 12,
              y: 56,
              width: 76,
              height: 18,
              size: 17,
              align: "center",
            },
            {
              id: "message",
              label: "Personal invitation",
              text: remembrance
                ? "Share your memories, stories and love."
                : "Your presence will make it unforgettable.\nWe can’t wait to celebrate with you.",
              x: 12,
              y: 77,
              width: 76,
              height: 14,
              size: 16,
              align: "center",
            },
          ]
        : [
            {
              id: "heading",
              label: "Heading",
              text: "For a beautiful new chapter",
              x: 12,
              y: 26,
              width: 76,
              height: 13,
              size: 26,
              align: "center",
            },
            {
              id: "message",
              label: "Your message",
              text: "Some moments stay with us. Wishing you laughter, love, and all the little things that make life beautiful.",
              x: 13,
              y: 43,
              width: 74,
              height: 29,
              size: 19,
              align: "center",
            },
            {
              id: "signature",
              label: "Sign-off",
              text: "With love,\nYour name",
              x: 15,
              y: 78,
              width: 70,
              height: 12,
              size: 18,
              align: "center",
            },
          ],
  };
}
const originalInvitationTemplates = [
  "botanical",
  "wedding-vows",
  "moon-baby",
  "ribbon",
  "arch",
  "garden",
  "orchid",
  "citrus",
  "pearl-bow",
  "sunset-palm",
  "midnight",
  "sweet-sixteen",
  "graduation",
  "photo",
  "lavender",
  "olive",
]
  .filter((id) => templates.some((t) => t.id === id))
  .map((id) => templates.find((t) => t.id === id)!);
export const invitationTemplates = [
  ...studioCollection.filter(item => item.medium !== "painted"),
  ...reissuedInvitations,
  ...pressInvitations,
  ...originalInvitationTemplates,
  ...sceneInvitations,
  ...templates.filter((t) => "layout" in t && !("collection" in t)),
];
export const draftKey = (kind: DesignKind, variant?: DesignVariant) =>
  "dcb-design-studio-" + (variant || kind) + "-v1";

export const templateSampleOccasions: Record<string, string> = {
  Baby: "Baby shower",
  Remembrance: "Wake / Celebration of Life",
  Everyday: "Everyday",
  Thanks: "Thanks",
  Celebration: "Celebration",
};
const dateNotes: Record<string, string> = {
  Baby: "A little one is on the way.",
  Birthday: "Save room for cake.",
  Graduation: "Come cheer our graduate.",
  Remembrance: "We’ll gather in memory.",
  Everyday: "Let’s set aside the day.",
  Thanks: "A day in your honor.",
  Celebration: "Come celebrate with us.",
};
const dateNote = (category: string) => dateNotes[category] ?? "Invitation to follow.";

export function createDesign(
  kind: DesignKind,
  occasion = "Wedding",
  template: TemplateId = "botanical",
  variant?: DesignVariant,
): DesignDocument {
  return buildDesign(kind, occasion, template, variant);
}

// A submission that predates the layout payload has only its occasion and style.
export function reconstructStoredCard(occasion: string, template: TemplateId) {
  return buildDesign("card", occasion, template, undefined, true);
}

function buildDesign(kind: DesignKind, occasion: string, template: TemplateId, variant?: DesignVariant, legacyCard = false): DesignDocument {
  const sampleOccasion = templateSampleOccasions[occasion] || occasion;
  const item = templates.find((item) => item.id === template)!;
  const concept = kind === "card" ? findCardConcept(template) : undefined;
  const validOccasion = kind === "card" && !legacyCard
    ? template === "blank" ? cardCategory(occasion) : concept?.occasion ?? cardCategory(item.category)
    : eventTypes.includes(sampleOccasion) ? sampleOccasion : sampleOccasion === occasion ? "Wedding" : "Other dated event";
  let value = createBaseDesign(kind, validOccasion, template);
  value = applyTemplate(value, template);
  const recipe =
    kind === "card" ? undefined : "collection" in item
      ? studioTextBlocks(kind, sampleOccasion, item.composition, item.key)
      : "textLayouts" in item
        ? item.textLayouts?.[kind]
        : undefined;
  if (recipe)
    value = { ...value, blocks: recipe.map((block) => ({ ...block })) };
  if (kind === "invitation" && variant === "save-the-date")
    value = {
      ...value,
      variant,
      blocks: value.blocks.map((b) =>
        b.id === "heading"
          ? {
              ...b,
              text: "Save the date",
            }
          : b.id === "message"
            ? {
                ...b,
                text: recipe
                  ? dateNote(item.category)
                  : "Keep a little space for a beautiful day.\nYour invitation will follow.",
              }
            : b,
      ),
    };
  if ("scene" in item) {
    if (!/remembrance|sympathy|get well/i.test(item.category)) {
      value.motion = "stagger";
      value.motionSpeed = "slow";
    }
    if (kind === "invitation" && "opener" in item)
      return { ...value, blocks: sceneInvitation(item, !!variant) };
  }
  if (kind === "card" && template !== "blank") {
    const legacy = (!legacyCard && refreshedCardCopy[template]) || studioCardCopy[template];
    const illustrated = "greeting" in item;
    if (concept || legacy || illustrated) {
      const front = concept?.front ?? legacy?.[0] ?? (illustrated ? item.greeting : "");
      const payoff = concept?.inside_right ?? legacy?.[1] ?? (illustrated ? item.punchline : "");
      const signoff = concept?.signoff ?? "";
      const coverSize = front.length > 64 ? 28 : front.length > 42 ? 34 : 40;
      const lettering = !legacyCard && concept ? letteringPresets[concept.id] : undefined;
      value = { ...value, ...(lettering?.palette ? { palette: lettering.palette } : {}), blocks: [
        ...(lettering ? letteringCover(front, lettering) : [{
          id: "heading", label: "Cover greeting", text: front, panel: "front" as const, x: 9, y: illustrated ? 18 : 12,
          width: 82, height: 30, size: coverSize, align: "center" as const, font: "serif" as const, bold: !!concept,
          ...(!legacyCard && "collection" in item ? studioCover(template) : undefined),
          ...("scene" in item ? sceneHeading(item, front) : undefined),
        }]),
        { id: "punchline", label: "Printed sentiment", text: payoff, panel: "insideRight", x: 10, y: 22,
          width: 80, height: 24, size: printedSentimentSize(payoff), align: "center", font: "serif" },
        { id: "message", label: "Your message", text: "", panel: "insideRight", x: 10, y: 51,
          width: 80, height: 27, size: 19, align: "center" },
        { id: "signature", label: "Signature", text: signoff, panel: "insideRight", x: 12, y: 81,
          width: 76, height: 14, size: 18, align: "center", font: "script" },
      ] };
    }
  }
  if (template === "blank") value = { ...value, ...(kind === "card" ? { background: "#ffffff" } : {}), blocks: value.blocks.filter(b => b.id === "message").map(b => ({ ...b, text: "", x: 15, y: 35, width: 70, height: 30 })) };
  if (kind === "card") return legacyCard
    ? (concept || studioCardCopy[template] || "greeting" in item ? foldCard(value) : value)
    : foldCard(value, true);
  return recipe && variant ? fitAnnouncement(value) : value;
}
function fitAnnouncement(value: DesignDocument): DesignDocument {
  const titleY = value.blocks.find((block) => block.id === "title")?.y || 40;
  return {
    ...value,
    blocks: value.blocks.map((block) =>
      block.id === "heading"
        ? {
            ...block,
            size: Math.min(block.size, 22),
            height: value.template.startsWith("studio-") ? block.height : 12,
            y: value.template.startsWith("studio-")
              ? block.y
              : Math.max(3, Math.min(block.y, titleY - 14)),
          }
        : block.id === "message"
          ? {
              ...block,
              label: "Invitation note",
              size: Math.min(block.size, 14),
            }
          : block,
    ),
  };
}
export function applyTemplate(
  value: DesignDocument,
  template: TemplateId,
): DesignDocument {
  const item = templates.find((t) => t.id === template)!;
  const base = createBaseDesign(value.kind, value.occasion, template);
  const previous = templates.find((item) => item.id === value.template)!;
  const previousRecipe =
    value.kind === "invitation" && "opener" in previous ? sceneInvitation(previous, !!value.variant) :
    "collection" in previous
      ? createBaseDesign(value.kind, value.occasion, value.template).blocks
      : "textLayouts" in previous
        ? previous.textLayouts?.[value.kind]
        : undefined;
  const recipe =
    value.kind === "invitation" && "opener" in item ? sceneInvitation(item, !!value.variant) :
    "collection" in item
      ? base.blocks
      : "textLayouts" in item
        ? item.textLayouts?.[value.kind]
        : undefined;
  const previousBase = createBaseDesign(
    value.kind,
    value.occasion,
    value.template,
  );

  const layout = "layout" in item ? item.layout : "portrait";
  const positions: Record<string, number[]> =
    value.kind === "invitation"
      ? layout === "editorial"
        ? {
            heading: [10, 12, 80, 10, 16],
            title: [10, 28, 80, 24, 34],
            details: [10, 59, 80, 18, 17],
            message: [10, 81, 80, 12, 15],
          }
        : layout === "arch"
          ? {
              heading: [16, 24, 68, 9, 16],
              title: [16, 37, 68, 22, 30],
              details: [17, 63, 66, 16, 16],
              message: [17, 82, 66, 11, 15],
            }
          : layout === "postcard"
            ? {
                heading: [10, 13, 80, 10, 16],
                title: [10, 29, 80, 22, 32],
                details: [12, 58, 76, 18, 17],
                message: [12, 80, 76, 13, 15],
              }
            : {}
      : layout === "editorial"
        ? {
            heading: [10, 21, 80, 18, 32],
            message: [10, 45, 80, 30, 19],
            signature: [10, 81, 80, 12, 17],
          }
        : layout === "arch"
          ? {
              heading: [17, 30, 66, 16, 26],
              message: [17, 49, 66, 27, 18],
              signature: [17, 81, 66, 12, 17],
            }
          : layout === "postcard"
            ? {
                heading: [12, 24, 76, 17, 28],
                message: [12, 46, 76, 29, 19],
                signature: [12, 81, 76, 12, 17],
              }
            : {};
  const next = {
    ...value,
    ...(value.edition ? {edition: undefined, images: value.images?.filter(i => !templatePhoto(i.source))} : {}),
    template,
    palette: templatePalette(template),
    artId: value.images?.some(image => image.source === "upload") ? value.artId : undefined,
    blocks: value.blocks
      .filter((block) => {
        const original = previousRecipe?.find((seed) => seed.id === block.id);
        return (
          !original ||
          original.text !== block.text ||
          (recipe || base.blocks).some((seed) => seed.id === block.id)
        );
      })
      .map((b): DesignBlock => {
        const imported = recipe?.find((seed) => seed.id === b.id);
        if (imported) {
          const original =
            previousRecipe?.find((seed) => seed.id === b.id) ||
            previousBase.blocks.find((seed) => seed.id === b.id);
          if (value.variant === "save-the-date") {
            const scene = "scene" in item;
            if (b.id === "heading" && ["Save the date", "Reserva la fecha"].includes(b.text))
              return { ...imported, text: scene ? imported.text : "Save the date" };
            if (b.id === "message" && (b.text === original?.text || b.text === dateNote(previous.category) ||
              b.text === "Keep a little space for a beautiful day.\nYour invitation will follow."))
              return { ...imported, text: scene ? imported.text : dateNote(item.category) };
          }
          return { ...imported, text: b.text === original?.text ? imported.text : b.text };
        }
        const seed = base.blocks.find((seed) => seed.id === b.id);
        if (!seed) return b;
        const p = positions[b.id];
        if (value.kind === "invitation") {
          const index = ["heading", "title", "details", "message"].indexOf(
            b.id,
          );
          const ribbon = /ribbon|bow|pearls/.test(item.motif);
          const y = ribbon ? [32, 44, 68, 85] : [26, 38, 64, 83];
          const height = ribbon ? [8, 20, 13, 11] : [8, 22, 15, 11];
          const size = [16, layout === "arch" ? 29 : 32, 16, 15];
          if (index >= 0)
            return {
              ...b,
              x: layout === "arch" ? 16 : 11,
              y: y[index],
              width: layout === "arch" ? 68 : 78,
              height: height[index],
              size: size[index],
              align: layout === "editorial" ? "left" : "center",
              ...(layout === "editorial" && b.id === "details"
                ? { font: "sans" as const }
                : {}),
            };
        }
        return {
          ...b,
          ...(p
            ? { x: p[0], y: p[1], width: p[2], height: p[3], size: p[4] }
            : {
                x: seed.x,
                y: seed.y,
                width: seed.width,
                height: seed.height,
                size: seed.size,
              }),
          ...(layout !== "portrait"
            ? {
                font: (b.id === "details"
                  ? "sans"
                  : "serif") as DesignBlock["font"],
              }
            : {}),
        };
      }),
  };
  if (recipe) {
    const missing = recipe.filter(
      (seed) => !next.blocks.some((block) => block.id === seed.id),
    );
    next.blocks = [
      ...next.blocks,
      ...missing
        .slice(0, 6 - next.blocks.length)
        .map((block) => ({ ...block })),
    ];
  }
  const fitted = value.variant && recipe && !("scene" in item) ? fitAnnouncement(next) : next;
  return value.gif
    ? withDesignGif({ ...fitted, gif: undefined }, value.gif)
    : fitted;
}

export function withDesignGif(
  value: DesignDocument,
  gif?: string,
): DesignDocument {
  if (!gif) return { ...value, gif: undefined };
  if (value.gif) return { ...value, gif };
  const studioTemplate = studioCollection.find((t) => t.id === value.template);
  if (
    studioTemplate &&
    ["photo-top", "photo-split", "newspaper", "nocturne"].includes(
      studioTemplate.composition,
    )
  )
    return { ...value, gif };
  return {
    ...value,
    gif,
    blocks: value.blocks.map((b) => {
      const studio = value.template.startsWith("studio-");
      const positions = studio
        ? value.kind === "invitation"
          ? {
              heading: [25, 8, 12],
              title: [35, 18, 28],
              details: [53, 12, 13],
              message: [83, 9, 13],
            }
          : {
              heading: [26, 14, 24],
              message: [42, 20, 17],
              signature: [82, 12, 16],
            }
        : value.kind === "invitation"
          ? {
              heading: [26, 8, 14],
              title: [36, 16, 27],
              details: [55, 10, 13],
              message: [82, 10, 14],
            }
          : {
              heading: [26, 12, 24],
              message: [41, 20, 17],
              signature: [82, 10, 17],
            };
      const position = positions[b.id as keyof typeof positions];
      return position
        ? { ...b, y: position[0]!, height: position[1]!, size: position[2]! }
        : b;
    }),
  };
}

// The accepted note has one authoritative home in cards.note. Layout JSON
// stores placement/typography, and reads restore that note into its text layer.
export function storedCardDesign(
  value?: DesignDocument | null,
): DesignDocument | null {
  return value ? cardDesignWithNote(value, "") : null;
}
export function cardDesignWithNote(
  value: DesignDocument,
  note: string,
): DesignDocument {
  const design = {
    ...value,
    blocks: value.blocks.map((block) =>
      block.id === "message" ? { ...block, text: note } : block,
    ),
  };
  return design.version === 2 ? foldCard(design) : design;
}

export function designContinuation(search: string): string {
  const choice = new URLSearchParams(search).get("design");
  return choice === "invitation" || choice === "save-the-date"
    ? "&design=" + choice
    : "";
}
