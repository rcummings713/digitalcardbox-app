import { createDesign } from "./contracts.ts";
import { foldCard, type PanelElement } from "./folded-card.ts";

// Start from the editor's blank card. Every element remains editable.
function cover(
  category: string,
  name: string,
  title: string,
  note: string,
  background: string,
  ink: string,
  accent: string,
  motif: PanelElement["style"],
) {
  const design = foldCard(createDesign("card", category, "blank"));
  const front = design.pages!.front;
  design.background = background;
  front.paper = "linen";
  const base = {
    rotation: 0,
    locked: false,
    opacity: 1,
    stroke: 2,
    color: accent,
  };
  front.elements = [
    {
      ...base,
      id: "frame",
      style: "border",
      x: 5,
      y: 4,
      width: 90,
      height: 92,
    },
    { ...base, id: "crest", style: motif, x: 36, y: 13, width: 28, height: 20 },
    {
      ...base,
      id: "rule",
      style: "divider",
      x: 36,
      y: 78,
      width: 28,
      height: 3,
    },
  ];
  design.blocks = design.blocks.map((b) =>
    b.id === "cover-greeting"
      ? {
          ...b,
          text: title,
          font: "serif",
          size: 35,
          bold: true,
          color: ink,
          y: 39,
          height: 32,
          width: 82,
          x: 9,
        }
      : b.id === "message"
        ? { ...b, text: note }
        : b,
  );
  return { id: "company-" + motif, name, category, design: foldCard(design) };
}
export const companyCards = [
  cover(
    "New Year",
    "A bright new year",
    "Happy\nNew Year",
    "Thank you for being part of our year. Wishing you and yours a happy, healthy year ahead.",
    "#f5eee0",
    "#172f48",
    "#b67b26",
    "stars",
  ),
  cover(
    "Thank you",
    "Employee appreciation",
    "You make a\ndifference.",
    "Thank you for the care you bring to your work and the people around you. Our team is stronger because of you.",
    "#e5f1e9",
    "#17463a",
    "#407961",
    "botanical",
  ),
  cover(
    "Christmas",
    "Season’s greetings",
    "Season’s\ngreetings",
    "Warm wishes for a peaceful holiday season from all of us.",
    "#fff3eb",
    "#872a36",
    "#ad3e47",
    "ribbon",
  ),
  cover(
    "Congratulations",
    "A milestone worth celebrating",
    "Well done!",
    "Your hard work brought us here. Thank you for making this milestone possible.",
    "#f0ebfd",
    "#36236a",
    "#7756b0",
    "celebration",
  ),
  cover(
    "Thank you",
    "Client and vendor thanks",
    "With our\ngratitude",
    "Thank you for your trust and partnership. We look forward to working together in the year ahead.",
    "#fff6e3",
    "#584024",
    "#a16e22",
    "seal",
  ),
  cover(
    "Birthday",
    "Birthday wishes",
    "Happy\nbirthday!",
    "Wishing you a wonderful birthday and a year full of good things, from everyone on our team.",
    "#faeaf0",
    "#782947",
    "#b85676",
    "balloons",
  ),
];
