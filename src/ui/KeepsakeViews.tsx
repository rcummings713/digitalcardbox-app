import { relationships } from "../modules/cards/keepsake";
import type { Entry, Occasion } from "./model";

export function chapterFor(entry: Entry, event: Occasion) {
  if (entry.relationship === "Neighbours") return "Neighbors";
  if (entry.relationship) return entry.relationship;
  if (event.type === "One-off occasion") return "Messages";
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: event.timezone, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date(entry.createdAt));
  const part = (type: string) => parts.find(item => item.type === type)?.value || "";
  const date = [part("year"), part("month"), part("day")].join("-");
  return date < event.date ? "Before the event" : date === event.date ? "On the day" : "After the event";
}

export function groupChapters(entries: Entry[], event: Occasion) {
  return [...relationships.map(value => value === "Neighbours" ? "Neighbors" : value), "Before the event", "On the day", "After the event", "Messages"]
    .map(title => ({ title, entries: entries.filter(entry => chapterFor(entry, event) === title) }))
    .filter(chapter => chapter.entries.length);
}
