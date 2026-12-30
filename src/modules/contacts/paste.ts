import {
  collect,
  person,
  validEmail,
  normalizePhone,
  type ParsedPerson,
} from "./public.ts";
export function parsePaste(text: string) {
  const rows: ParsedPerson[] = [],
    unread: string[] = [];
  for (const line of text
    .split(/[;\r\n]/)
    .map((v) => v.trim())
    .filter(Boolean)) {
    const fields = line.split(",").map((v) => v.trim());
    for (const entry of fields.every(
      (v) => validEmail(v) || normalizePhone(v).phone,
    )
      ? fields
      : [line]) {
      const email = entry.match(/[^\s<>,;@]+@[^\s<>,;@]+/)?.[0] || "";
      const rest = entry.replace(email, "");
      const phone = rest.match(/\+?\(?\d[\d ().-]{5,}\d/)?.[0] || "";
      if (!email && !phone) {
        unread.push(entry);
        continue;
      }
      const name = rest
        .replace(phone, "")
        .replace(/[<>,\s]+$/g, "")
        .trim();
      rows.push(person({ name, email, phone, phoneOrigin: "pasted" }));
    }
  }
  return { ...collect(rows), unread };
}
