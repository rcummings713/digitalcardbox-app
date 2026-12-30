export function fillNote(
  note: string,
  p: { firstName?: string },
  fallback = "friend",
) {
  return note.replaceAll("{{first_name}}", () => p.firstName || fallback);
}
