import type { DesignDocument } from "../modules/design/contracts";
import { cardTemplates, templates } from "../modules/media/catalog";

export function editorTemplates(value: DesignDocument, guest: boolean) {
  const card = value.kind === "card";
  return (card ? cardTemplates : templates).filter(item =>
    item.id !== "blank" && (!("archived" in item) || !item.archived) &&
    (card || "collection" in item || "artwork" in item) &&
    (!("kinds" in item) || !item.kinds || (item.kinds as readonly string[]).includes(value.kind)) &&
    !(guest && /baby|graduat|remembrance|sympathy/i.test(value.occasion) && "tone" in item && item.tone === "Cheeky"),
  );
}
