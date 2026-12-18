import type { DesignBlock, DesignKind } from "./contracts.ts";
import type { StudioComposition } from "../media/studio-collection.ts";

const studioCardHeadingPositions: Record<string, Pick<DesignBlock, "x" | "y" | "width" | "height">> = {
  "studio-porcelain-v1": { x: 15, y: 64, width: 70, height: 19 },
  "studio-pearl-v1": { x: 20, y: 58, width: 58, height: 19 },
  "studio-black-tie-v1": { x: 16, y: 60, width: 68, height: 19 },
  "studio-ribbon-v1": { x: 14, y: 36, width: 72, height: 21 },
  "studio-citrus-v1": { x: 18, y: 41, width: 64, height: 20 },
  "studio-rosewater-v1": { x: 19, y: 52, width: 62, height: 21 },
  "studio-night-garden-v1": { x: 29, y: 34, width: 62, height: 25 },
};

/** Editable typography, kept separate from all decorative artwork. */
export function studioTextBlocks(
  kind: DesignKind,
  occasion: string,
  composition: StudioComposition,
  key: string,
): DesignBlock[] {
  const baby = /baby|gender reveal|sip and see/i.test(occasion);
  const wedding = /wedding|engagement|bridal/i.test(occasion);
  const birthday = /birthday|sweet 16|quince/i.test(occasion);
  const graduation = /graduation/i.test(occasion);
  const remembrance = /wake|remembrance|celebration of life/i.test(occasion);
  const editorial = composition === "editorial";
  const illustrated = composition === "illustrated";
  const floral = composition === "floral";
  const inset = composition === "arch" || composition === "framed";
  const align = editorial ? "left" : "center";
  const layer = (
    id: string,
    label: string,
    text: string,
    position: number[],
    font: DesignBlock["font"] = "serif",
  ): DesignBlock => ({
    id,
    label,
    text,
    x: position[0]!,
    y: position[1]!,
    width: position[2]!,
    height: position[3]!,
    size: position[4]!,
    align,
    font,
  });
  const typography = (blocks: DesignBlock[]) =>
    blocks.map((b) => {
      if (b.id !== (kind === "card" ? "heading" : "title")) return b;
      if (kind === "card" && key === "confetti-editorial")
        return { ...b, x: 11, y: 22, width: 70, height: 27, size: 40, font: "sans" as const, bold: true };
      if (["linen", "graduate", "confetti", "sunshine", "disco"].includes(key))
        return {
          ...b,
          font: "sans" as const,
          bold: true,
          size: Math.min(b.size, 38),
        };
      if (
        [
          "ribbon",
          "cherry",
          "rosewater",
          "noir-bow",
          "gilded-vows",
          "hydrangea-vows",
          "silk-whisper",
          "garden-collage",
          "olive-monogram",
        ].includes(key)
      )
        return { ...b, font: "script" as const };
      if (["coastal", "candle"].includes(key)) return { ...b, italic: true };
      return b;
    });
  const compose = (blocks: DesignBlock[]) => {
    const positions: Record<string, number[]> =
      composition === "photo-top"
        ? kind === "card"
          ? {
              heading: [12, 51, 76, 17, 31],
              message: [14, 69, 72, 16, 15],
              signature: [16, 86, 68, 11, 15],
            }
          : {
              heading: [12, 50, 76, 8, 12],
              title: [12, 58, 76, 17, 31],
              details: [14, 76, 72, 13, 13],
              message: [14, 89, 72, 8, 12],
            }
        : composition === "photo-split"
          ? kind === "card"
            ? {
                heading: [44, 21, 48, 22, 29],
                message: [44, 46, 48, 31, 16],
                signature: [44, 82, 48, 13, 15],
              }
            : {
                heading: [44, 16, 48, 12, 12],
                title: [44, 33, 48, 23, 30],
                details: [44, 61, 48, 19, 14],
                message: [44, 84, 48, 11, 12],
              }
          : composition === "newspaper"
            ? kind === "card"
              ? {
                  heading: [12, 58, 76, 15, 29],
                  message: [12, 74, 76, 12, 13],
                  signature: [12, 87, 76, 10, 14],
                }
              : {
                  heading: [12, 57, 76, 8, 12],
                  title: [12, 65, 76, 13, 26],
                  details: [12, 78, 76, 12, 12],
                  message: [12, 89, 76, 8, 12],
                }
            : composition === "nocturne"
              ? kind === "card"
                ? {
                    heading: [14, 39, 72, 20, 33],
                    message: [17, 61, 66, 20, 18],
                    signature: [18, 84, 64, 12, 16],
                  }
                : {
                    heading: [14, 41, 72, 8, 13],
                    title: [14, 50, 72, 20, 36],
                    details: [16, 72, 68, 15, 15],
                    message: [16, 89, 68, 8, 12],
                  }
              : {};
    if (key === "confetti-editorial" && kind === "invitation")
      return typography(blocks.map(b => ({ ...b, x: 10, width: 77, align: "left" as const,
        y: ({ heading: 8, title: 17, details: 37, message: 53 } as Record<string, number>)[b.id]!,
        height: ({ heading: 8, title: 20, details: 16, message: 9 } as Record<string, number>)[b.id]!,
      })));
    let composed = blocks.map((block) => {
      const p = positions[block.id];
      return p
        ? {
            ...block,
            x: p[0]!,
            y: p[1]!,
            width: p[2]!,
            height: p[3]!,
            size: p[4]!,
            align: "center" as const,
          }
        : block;
    });
    if (composition === "newspaper")
      composed.push(
        layer(
          "masthead",
          "Newspaper masthead",
          /wedding|engagement|bridal/i.test(occasion)
            ? "The Wedding Edit"
            : "The Celebration Edit",
          [8, 5, 84, 10, 25],
        ),
      );
    if (key === "olive-monogram")
      composed.push({
        ...layer(
          "monogram",
          "Your monogram",
          wedding ? "O & J" : "A",
          [34, 8, 32, 14, 36],
          "script",
        ),
        align: "center",
      });
    if (key === "birthday-glam")
      composed.push({
        ...layer(
          "milestone",
          "Age or initial",
          birthday ? "30" : "✦",
          [34, 5, 32, 14, 40],
          "serif",
        ),
        align: "center",
      });
    return typography(composed);
  };
  if (kind === "card") {
    const [title, message] = remembrance
      ? ["With deepest sympathy.", "Holding you close in this hard time."]
      : baby
        ? ["Welcome, little one.", "A whole world of love is waiting for you. We can’t wait to meet you."]
        : wedding
          ? ["With love, always.", "Here’s to the quiet mornings, the great adventures, and a lifetime of choosing each other."]
          : graduation
            ? ["Here’s to what’s next.", "You worked for this. Take your curiosity and courage everywhere you go."]
            : birthday
              ? ["Make a wish.", "Wishing you laughter, a little adventure, and all the people who make life beautiful."]
              : occasion === "Thanks"
                ? ["Thank you, truly.", "What you did meant more than you know."]
                : occasion === "Celebration"
                  ? ["Cheers to you.", "This moment is yours. Enjoy every second of it."]
                  : ["Thinking of you.", "Just a note to say you’re on my mind, and I’m glad you’re in my life."];
    return compose([
      layer(
        "heading",
        "Heading",
        title,
        editorial
          ? [12, 23, 76, 22, 38]
          : floral
            ? [20, 30, 60, 20, 35]
            : illustrated
              ? [15, 25, 70, 20, 36]
              : [inset ? 20 : 14, 28, inset ? 60 : 72, 22, 36],
      ),
      layer(
        "message",
        "Your message",
        message,
        editorial
          ? [12, 49, 72, 26, 19]
          : floral
            ? [23, 52, 54, 24, 18]
            : illustrated
              ? [19, 49, 62, 23, 19]
              : [inset ? 22 : 18, 53, inset ? 56 : 64, 23, 19],
      ),
      layer(
        "signature",
        "Sign-off",
        "With love,\nYour name",
        editorial
          ? [12, 87, 72, 10, 16]
          : floral
            ? [24, 77, 52, 12, 16]
            : illustrated
              ? [23, 74, 54, 12, 16]
              : [23, 80, 54, 12, 17],
        "script",
      ),
    ]);
  }
  const gratitude = occasion === "Thanks";
  const heading = gratitude ? "You made the difference" : remembrance
    ? "In loving memory"
    : wedding
      ? "Together with our families"
      : baby
        ? "A baby shower for"
        : graduation
          ? "Our graduate, our pride"
          : birthday
            ? "Save room for cake"
            : "You’re warmly invited";
  const title = gratitude ? "A toast\nto you" : key === "olive-monogram" && wedding ? "Olivia\n& James" : remembrance
    ? "Robin\nEllis"
    : wedding
      ? ["Maya\n& Alex", "Olivia\n& James", "Jordan\n& Avery", "Sam\n& Riley", "Emma\n& Noah", "Amara\n& Leo"][
          [...key].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % 6
        ]!
      : baby
        ? "Riley & Sam"
        : occasion === "Sweet 16"
          ? "Sweet\nsixteen"
          : occasion === "Quinceañera"
            ? "Mis quince\naños"
            : graduation
              ? "Jordan Lee"
              : birthday
                ? "Maya’s\nbirthday"
                : "Dinner\nat ours";
  return compose([
    layer(
      "heading",
      "Opening line",
      heading,
      editorial
        ? [12, 16, 76, 9, 14]
        : floral
          ? [20, 30, 60, 8, 13]
          : illustrated
            ? [18, 25, 64, 8, 13]
            : [inset ? 22 : 16, 24, inset ? 56 : 68, 9, 14],
      "sans",
    ),
    layer(
      "title",
      "Event title",
      title,
      editorial
        ? [11, 32, 78, 24, 40]
        : floral
          ? [20, 39, 60, 20, 38]
          : illustrated
            ? [16, 36, 68, 20, 38]
            : [inset ? 20 : 14, 37, inset ? 60 : 72, 22, 39],
    ),
    layer(
      "details",
      "Date & place",
      "June 12, 2027 · 4:00 PM\nThe Garden Room\nBrooklyn, New York",
      editorial
        ? [12, 64, 76, 17, 17]
        : floral
          ? [23, 60, 54, 16, 16]
          : illustrated
            ? [20, 58, 60, 16, 16]
            : [inset ? 22 : 18, 65, inset ? 56 : 64, 16, 16],
      "sans",
    ),
    layer(
      "message",
      "Personal invitation",
      remembrance ? "Bring a memory to share." : wedding ? "Stay for the first dance."
        : baby ? "Bring a book for bedtime." : graduation ? "Add a note to the yearbook."
        : birthday ? "We saved you a slice." : gratitude ? "Let us treat you." : "Come hungry. Stay late.",
      editorial
        ? [12, 86, 76, 8, 15]
        : floral
          ? [23, 76, 54, 8, 14]
          : illustrated
            ? [23, 74, 54, 8, 14]
            : [22, 84, 56, 8, 14],
    ),
  ]);
}

// Keep the clear type area specific to the illustration. Stored layouts bypass these defaults.
export function studioCover(id: string): Partial<DesignBlock> {
  const existing = studioCardHeadingPositions[id];
  if (existing) return { ...existing, font: /rosewater|ribbon|pearl/.test(id) ? "parisienne" : "dm-serif-display" };
  if (id.endsWith("-v4")) {
    const caption = /wedding-remote|grad-next|friendship-stuck|just-because-post|thanks-you/.test(id);
    const split = /birthday-age|retirement-plan|get-well-orders|love-small/.test(id);
    return caption ? { x: 11, width: 78, y: 67, height: 22, size: 36, font: "fraunces" }
      : split ? { x: 8, width: 54, y: 12, height: 30, size: 36, font: "dm-serif-display", align: "left" }
      : { x: 12, width: 76, y: 13, height: 26, font: "abril-fatface" };
  }
  if (/confetti|little-meadow/.test(id)) return {};
  const editorial = /linen|sage-press|graduate|candle|sunshine/.test(id);
  const compact = /fiesta|golden-hour|leopard/.test(id);
  const playful = /disco|leopard|cherry|birthday|fiesta/.test(id);
  const delicate = /moon-baby|teddy|cloud-nine|violets|evening-star/.test(id);
  return {
    x: compact ? 17 : 13, width: compact ? 66 : 74, y: compact ? 33 : 32, height: 31,
    size: compact ? 33 : 38, align: editorial ? "left" : "center",
    font: playful ? "fraunces" : editorial ? "dm-serif-display" : delicate ? "lora" : "playfair-display",
    italic: /coastal|lily|crimson|quiet-olive/.test(id),
  };
}
