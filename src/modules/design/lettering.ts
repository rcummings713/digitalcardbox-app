import type { DesignBlock, palettes } from "./contracts.ts";
import type { StudioFont } from "./fonts.ts";
import type { PanelElement } from "./folded-card.ts";
import { contrastRatio } from "./contrast.ts";

type Layout = "numeral" | "list" | "clock" | "editorial" | "script" | "display";
export type LetteringAccent = PanelElement["style"] | "clock" | "foliage" | "books" | "calendar" |
  "menorah" | "lantern" | "rangoli" | "bandage" | "sunrise" | "pencil" | "wreath" | "filigree" |
  "dove" | "children" | "town" | "tool" | "padlock";
type LetteringPreset = {
  layout: Layout; font: StudioFont; accent?: LetteringAccent; palette?: keyof typeof palettes; emphasis?: string;
};

export const letteringPresets: Record<string, LetteringPreset> = {
  "BD-06": { layout: "numeral", font: "fraunces", emphasis: "30", accent: "confetti" },
  "BD-08": { layout: "numeral", font: "cinzel", emphasis: "50", accent: "filigree", palette: "pine" },
  "BD-14": { layout: "script", font: "caveat", accent: "children", emphasis: "sister" },
  "XM-04": { layout: "list", font: "caveat", accent: "heart" },
  "XM-06": { layout: "editorial", font: "cinzel", accent: "town", palette: "midnight", emphasis: "child" },
  "NY-02": { layout: "clock", font: "fraunces", accent: "clock", palette: "midnight" },
  "NY-03": { layout: "display", font: "abril-fatface", accent: "calendar", emphasis: "365" },
  "VD-03": { layout: "script", font: "great-vibes", accent: "heart" },
  "MD-03": { layout: "editorial", font: "fraunces", accent: "daisy", emphasis: "taught" },
  "FD-02": { layout: "display", font: "work-sans", accent: "divider", emphasis: "dad joke" },
  "FD-04": { layout: "editorial", font: "dm-serif-display", accent: "tool", emphasis: "tire" },
  "J4-02": { layout: "display", font: "abril-fatface", accent: "sparkler", palette: "midnight", emphasis: "freedom" },
  "TG-02": { layout: "script", font: "dancing-script", accent: "foliage", emphasis: "thankful" },
  "HK-01": { layout: "editorial", font: "cinzel", accent: "menorah", palette: "midnight", emphasis: "Eight" },
  "SP-01": { layout: "display", font: "fraunces", accent: "clover", palette: "sage", emphasis: "luck" },
  "LN-01": { layout: "editorial", font: "dm-serif-display", accent: "lantern", emphasis: "fortune" },
  "DW-01": { layout: "display", font: "cinzel", accent: "rangoli", palette: "plum", emphasis: "light" },
  "ED-01": { layout: "script", font: "allura", accent: "crescent", palette: "midnight", emphasis: "Mubarak" },
  "GR-01": { layout: "editorial", font: "caveat", accent: "books", emphasis: "grad" },
  "GR-04": { layout: "display", font: "fraunces", accent: "botanical", emphasis: "work" },
  "WD-02": { layout: "script", font: "great-vibes", accent: "rings", emphasis: "the one" },
  "WD-05": { layout: "editorial", font: "cormorant-garamond", accent: "filigree", emphasis: "love" },
  "AN-04": { layout: "script", font: "pinyon-script", emphasis: "favorite" },
  "BB-03": { layout: "display", font: "abril-fatface", accent: "stars", emphasis: "human" },
  "SY-05": { layout: "editorial", font: "eb-garamond", accent: "dove", palette: "sage", emphasis: "Blessed" },
  "GW-03": { layout: "script", font: "caveat", accent: "balloons", emphasis: "well" },
  "GW-04": { layout: "display", font: "fraunces", accent: "bandage", emphasis: "work" },
  "EN-01": { layout: "script", font: "marck-script", emphasis: "got this" },
  "TY-04": { layout: "editorial", font: "caveat", accent: "pencil", emphasis: "Thank you" },
  "CG-02": { layout: "display", font: "abril-fatface", accent: "stars", emphasis: "achieving" },
  "CG-03": { layout: "editorial", font: "cormorant-garamond", accent: "foliage", emphasis: "work" },
  "RT-02": { layout: "display", font: "work-sans", accent: "calendar", emphasis: "retirement" },
  "RT-03": { layout: "script", font: "dancing-script", accent: "sunrise", emphasis: "worked" },
  "FR-02": { layout: "editorial", font: "fraunces", accent: "padlock", emphasis: "checking" },
  "NH-02": { layout: "display", font: "dm-serif-display", accent: "wreath", emphasis: "Home" },
  "BS-01": { layout: "script", font: "great-vibes", accent: "heart", palette: "blush" },
  "BS-02": { layout: "editorial", font: "dm-serif-display", accent: "botanical", palette: "sage" },
  "BS-03": { layout: "display", font: "fraunces", accent: "rings", palette: "lilac" },
  "BS-04": { layout: "script", font: "pinyon-script", accent: "rings", palette: "ivory" },
  "BS-05": { layout: "display", font: "cinzel", accent: "foliage", palette: "plum" },
  "BS-06": { layout: "editorial", font: "caveat", accent: "confetti", palette: "blush" },
  "BY-01": { layout: "script", font: "dancing-script", accent: "heart", palette: "blush" },
  "BY-02": { layout: "editorial", font: "fraunces", accent: "botanical", palette: "sage" },
  "BY-03": { layout: "display", font: "dm-serif-display", accent: "crescent", palette: "midnight" },
  "BY-04": { layout: "script", font: "allura", accent: "balloons", palette: "lilac" },
  "BY-05": { layout: "display", font: "cinzel", accent: "sunrise", palette: "ivory" },
  "BY-06": { layout: "editorial", font: "caveat", accent: "confetti", palette: "pine" },
  "S16-01": { layout: "script", font: "great-vibes", accent: "stars", palette: "blush" },
  "S16-02": { layout: "display", font: "fraunces", accent: "filigree", palette: "plum" },
  "S16-03": { layout: "editorial", font: "dm-serif-display", accent: "confetti", palette: "lilac" },
  "S16-04": { layout: "script", font: "dancing-script", accent: "sparkler", palette: "midnight" },
  "QU-01": { layout: "script", font: "great-vibes", accent: "filigree", palette: "ivory" },
  "QU-02": { layout: "display", font: "cinzel", accent: "stars", palette: "plum" },
  "QU-03": { layout: "script", font: "allura", accent: "botanical", palette: "blush" },
  "QU-04": { layout: "editorial", font: "fraunces", accent: "wreath", palette: "lilac" },
  "RT-04": { layout: "editorial", font: "dm-serif-display", accent: "sunrise", palette: "sage" },
  "RT-05": { layout: "display", font: "fraunces", accent: "calendar", palette: "pine" },
  "RT-06": { layout: "script", font: "pinyon-script", accent: "foliage", palette: "ivory" },
  "GR-05": { layout: "display", font: "cinzel", accent: "books", palette: "midnight" },
};

export function letteringCover(text: string, preset: LetteringPreset): DesignBlock[] {
  const block = (id: string, words: string, y: number, height: number, size: number, layout: Partial<DesignBlock> = {}): DesignBlock => ({
    id, label: id === "lettering-hook" ? "Cover greeting" : "Cover detail",
    text: words, panel: "front", x: 9, y, width: 82, height, size, font: preset.font, align: "center", ...layout,
  });
  if (preset.emphasis) {
    const offset = text.indexOf(preset.emphasis);
    const leading = text.slice(0, offset).trim();
    const after = text.slice(offset + preset.emphasis.length);
    const punctuation = after.match(/^[.,!?…:]+/)?.[0] ?? "";
    const trailing = after.slice(punctuation.length).trim();
    const align = preset.layout === "editorial" ? "left" : "center";
    const emphasis = preset.emphasis + punctuation;
    const size = preset.layout === "numeral" ? 92 : emphasis.length > 9 ? 60 : 72;
    const supportingSize = preset.layout === "numeral" ? 29 : leading.length > 30 || trailing.length > 30 ? 26 : 30;
    const ink = preset.layout === "numeral" ? {} : { font: "serif" as const };
    return [
      block("lettering-hook", leading || emphasis, leading ? 11 : 17, leading ? 18 : 29,
        leading ? supportingSize : size, leading ? { align, ...ink } : { align }),
      ...(leading ? [block("lettering-emphasis", emphasis, 29, 30, emphasis.length > 8 ? Math.min(size, 64) : size, { align })] : []),
      ...(trailing ? [block("lettering-detail", trailing, leading ? 58 : 49, 16, supportingSize, { align, ...ink })] : []),
    ];
  }
  if (preset.layout === "list") return [
    block("lettering-hook", "My Christmas list", 19, 18, 44, { x: 14, width: 72, align: "left", underline: true }),
    block("lettering-detail", "was very short this year.", 42, 25, 39, { x: 14, width: 72, align: "left" }),
  ];
  if (preset.layout === "clock") return [
    block("lettering-hook", "My resolution:", 10, 17, 45),
    block("lettering-detail", "keep the best people close.", 62, 18, 34),
  ];
  const size = text.length > 65 ? 38 : text.length > 40 ? 45 : text.length > 25 ? 50 : 58;
  if (preset.layout === "editorial")
    return [block("lettering-hook", text, 18, 39, size, { x: 14, width: 76, align: "left" })];
  if (preset.layout === "script") return [block("lettering-hook", text, 21, 43, size + 4)];
  return [block("lettering-hook", text, 24, 40, size, { bold: preset.font === "work-sans" })];
}

// The stops vary within the same luminance range. If a custom paper falls
// between those ranges, solid ink keeps even small lettering readable.
const foilColors: Record<string, { dark: string[]; light: string[] }> = {
  gold: { dark: ["#45270e", "#614015", "#74521d"], light: ["#d0ae67", "#ead08e", "#fff0bd"] },
  "rose-gold": { dark: ["#532d24", "#6b3a30", "#7a473b"], light: ["#d9a292", "#efbead", "#ffdfcc"] },
  silver: { dark: ["#343a45", "#46505e", "#545d6b"], light: ["#abbaca", "#cdd8e1", "#f5f5ef"] },
  copper: { dark: ["#542711", "#713716", "#81421d"], light: ["#da9b6b", "#edb181", "#ffc692"] },
  red: { dark: ["#531728", "#6e2033", "#882c40"], light: ["#e49891", "#f4aea4", "#ffc9bb"] },
  green: { dark: ["#243b28", "#344b30", "#445b3b"], light: ["#a9c186", "#bfd194", "#d2dfac"] },
  blue: { dark: ["#24334d", "#344a68", "#405877"], light: ["#99b9dc", "#b2d0ed", "#c8e5fc"] },
};

export function readableFoil(name: string, paper: string) {
  const finish = foilColors[name] ?? foilColors.gold;
  return [finish.dark, finish.light].find(stops => stops.every(color => contrastRatio(color, paper) >= 4.5))
    ?? Array<string>(3).fill(contrastRatio("#000000", paper) >= 4.5 ? "#000000" : "#ffffff");
}


// Keep long printed sentiments within the same inside-panel area on small cards.
export function printedSentimentSize(text: string) {
  return text.length > 88 ? 22 : 25;
}
