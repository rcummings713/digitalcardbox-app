import { templates } from "./catalog.ts";
import { holidayNames } from "./holidays.ts";

const aliases: Record<string, string> = {
  Baby: "New baby", Thanks: "Thank you", Remembrance: "Sympathy",
  Everyday: "Thinking of you", "Just because": "Thinking of you",
};

export const cardCategory = (category: string) => aliases[category] ?? category;
export const cardOccasions = new Set([...templates.map(item => cardCategory(item.category)), ...holidayNames]);
