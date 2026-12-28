// Public event contract. Keep the three original keys readable on older boxes.
export const coverPhotos = {
  celebration: { label: "Candlelit", url: "/images/celebration.jpg" },
  flowers: { label: "Soft blooms", url: "/images/flowers.jpg" },
  tea: { label: "Quiet moments", url: "/images/tea.jpg" },
  housewarming: { label: "New keys", url: "/images/occasion-housewarming.webp" },
  wedding: { label: "Wedding table", url: "/images/occasion-wedding.webp" },
  bridal: { label: "Garden tea", url: "/images/occasion-bridal-shower.webp" },
  baby: { label: "Little bunny", url: "/images/occasion-baby-shower.webp" },
  birthday: { label: "Birthday cake", url: "/images/occasion-birthday.webp" },
  milestone: { label: "Tiara", url: "/images/occasion-milestone.webp" },
  graduation: { label: "Cap & diploma", url: "/images/occasion-graduation.webp" },
  retirement: { label: "Garden gift", url: "/images/occasion-retirement.webp" },
  remembrance: { label: "Candle & lilies", url: "/images/occasion-remembrance.webp" },
  party: { label: "Balloons", url: "/images/occasion-party.webp" },
  communion: { label: "Gold cross", url: "/images/occasion-communion.webp" },
} as const;

type StockCover = keyof typeof coverPhotos;
type Suggestions = [StockCover, StockCover, StockCover];

export function suggestedCovers(occasion: string): Suggestions {
  switch (occasion) {
    case "Housewarming":
      return ["housewarming", "retirement", "tea"];
    case "Wedding":
    case "Engagement party":
    case "Rehearsal dinner":
    case "Anniversary":
      return ["wedding", "flowers", "celebration"];
    case "Bridal shower":
      return ["bridal", "flowers", "wedding"];
    case "Baby shower":
    case "Gender reveal party":
    case "Sip and see":
      return ["baby", "party", "bridal"];
    case "Baptism":
    case "First Communion / Confirmation":
      return ["communion", "flowers", "bridal"];
    case "Birthday":
      return ["birthday", "party", "flowers"];
    case "Sweet 16":
    case "Quinceañera":
      return ["milestone", "birthday", "party"];
    case "Prom / Pre-prom party":
    case "Debutante ball / Cotillion":
      return ["celebration", "milestone", "flowers"];
    case "Graduation":
    case "College Decision Day":
    case "Career promotion / Professional graduation":
      return ["graduation", "party", "celebration"];
    case "Retirement":
      return ["retirement", "party", "tea"];
    case "Wake / Celebration of Life":
      return ["remembrance", "flowers", "tea"];
    case "Bar Mitzvah":
    case "Bat Mitzvah":
    case "Bachelor / Bachelorette party":
      return ["party", "celebration", "flowers"];
    default:
      return ["celebration", "flowers", "tea"];
  }
}

export function isStockCover(value: unknown): value is StockCover {
  return typeof value === "string" && Object.hasOwn(coverPhotos, value);
}

export function coverPhotoId(value: unknown) {
  if (typeof value !== "string") return undefined;
  return /^photo:([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/.exec(value)?.[1];
}

export function coverPhotoUrl(cover: string, guestToken?: string) {
  if (isStockCover(cover)) return coverPhotos[cover].url;
  const id = coverPhotoId(cover);
  if (!id) return coverPhotos.celebration.url;
  return guestToken
    ? `/api/invitations/${encodeURIComponent(guestToken)}/studio-art/${id}`
    : `/api/host/studio-art/${id}`;
}
