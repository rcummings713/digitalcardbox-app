// Studio sends bounded, local OCR results and frame differences, never the source media.
import { fail, keys } from "./domain/events.mjs";

export function analyzeImport(evidence, projects) {
  if (!evidence || typeof evidence !== "object") fail(422, "Choose a template file.");
  keys(evidence, ["name", "digest", "words", "duration", "changes"]);
  const { name, digest, words, duration, changes } = evidence;
  if (
    typeof name !== "string" ||
    name.length > 255 ||
    typeof words !== "string" ||
    words.length > 5000 ||
    typeof digest !== "string" ||
    !/^[a-f0-9]{64}$/.test(digest) ||
    !Number.isInteger(duration) ||
    duration < 0 ||
    duration > 30000 ||
    !Array.isArray(changes) ||
    changes.length > 60 ||
    changes.some((x) => !Number.isFinite(x) || x < 0 || x > 1)
  )
    fail(422, "Check the import details and choose an animation of 30 seconds or less.");
  const classify = (text) => {
    const match = text
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, " ");
    if (
      /save\s*(the\s*)?date|(?:invitation|travel details) (?:t[o0] follow|coming soon)|itinerary and packing list to come|invitacion (?:formal )?(?:proximamente|e?n camino)|reserva (la |esta )?fecha|aparta la fecha|\bstd\b/.test(
        match,
      )
    )
      return "save-the-date";
    if (
      /\binvit(?:a|e)|join us|rsvp|rsv by|reply by|confirma antes|for the wedding of|honou?r of your presence|te esperamos|acompananos|celebrate with/.test(
        match,
      )
    )
      return "invitation";
    // A day and time together are stronger evidence than a birthday heading.
    if (/\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/.test(match) &&
        /\b\d{1,2}(?: \d{2})? (?:am|pm)\b/.test(match)) return "invitation";
    if (
      /happy|merry|congrat|welcome baby|thank you|feliz|gracias|sympathy|birthday|make a wish|christmas|greeting card|just married|new years? cards?\b|valentine s day/.test(
        match,
      )
    )
      return "card";
  };
  const peak = Math.max(0, ...changes);
  const split = peak > 0.09 ? Math.round((duration * (changes.indexOf(peak) + 1)) / (changes.length + 1)) : 0;
  return {
    kind: classify(words) || classify(name) ||
      (/\bcards?\b/i.test(name) ? "card" : null),
    reveal: split,
    duplicate: projects.find((p) => p.draft.importDigest === digest)?.draft.name ?? null,
  };
}
