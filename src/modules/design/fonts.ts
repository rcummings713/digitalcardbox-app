export const fontGroups = [
  { label: 'Serif', fonts: [
    ['serif', 'Editorial serif'],
    ['playfair-display', 'Playfair Display'],
    ['cormorant-garamond', 'Cormorant Garamond'],
    ['lora', 'Lora'],
    ['libre-baskerville', 'Libre Baskerville'],
    ['eb-garamond', 'EB Garamond'],
    ['dm-serif-display', 'DM Serif Display'],
    ['crimson-text', 'Crimson Text'],
  ] },
  { label: 'Sans serif', fonts: [
    ['josefin-sans', 'Josefin Sans'],
    ['montserrat', 'Montserrat'],
    ['nunito', 'Nunito'],
    ['sans', 'Modern sans'],
    ['inter', 'Inter'],
    ['dm-sans', 'DM Sans'],
    ['work-sans', 'Work Sans'],
    ['raleway', 'Raleway'],
    ['source-sans-3', 'Source Sans 3'],
  ] },
  { label: 'Handwriting', fonts: [
    ['script', 'Handwritten'],
    ['dancing-script', 'Dancing Script'],
    ['sacramento', 'Sacramento'],
    ['allura', 'Allura'],
    ['parisienne', 'Parisienne'],
    ['pinyon-script', 'Pinyon Script'],
    ['great-vibes', 'Great Vibes'],
    ['caveat', 'Caveat'],
    ['marck-script', 'Marck Script'],
  ] },
  { label: 'Display', fonts: [
    ['righteous', 'Righteous'],
    ['limelight', 'Limelight'],
    ['caprasimo', 'Caprasimo'],
    ['cinzel', 'Cinzel'],
    ['abril-fatface', 'Abril Fatface'],
    ['fraunces', 'Fraunces'],
  ] },
] as const;

export type StudioFont = (typeof fontGroups)[number]["fonts"][number][0];
export const fontChoices = Object.fromEntries(fontGroups.flatMap<readonly [StudioFont, string]>(({ fonts }) => fonts)) as Record<StudioFont, string>;

export function fontFamily(font: StudioFont) {
  if (font === "serif") return "var(--font-heading)";
  if (font === "sans") return "var(--font-body)";
  if (font === "script") return "var(--font-script)";
  const group = fontGroups.find(item => item.fonts.some(([key]) => key === font));
  return `"${fontChoices[font]}", ${group?.label === "Sans serif" ? "sans-serif" : "serif"}`;
}
