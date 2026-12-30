import { person, collect, type ParsedPerson } from "./public.ts";
function quoted(value: string, charset: string) {
  const bytes: number[] = [];
  for (const token of value.match(/=[0-9a-f]{2}|./giu) || [])
    bytes.push(
      ...(token.length === 3 && token[0] === "="
        ? [parseInt(token.slice(1), 16)]
        : new TextEncoder().encode(token)),
    );
  try {
    return new TextDecoder(charset).decode(Uint8Array.from(bytes));
  } catch {
    return new TextDecoder().decode(Uint8Array.from(bytes));
  }
}
export function parseVcard(text: string) {
  if (new TextEncoder().encode(text).length > 5242880)
    throw Error("Choose a contacts file up to 5 MB.");
  const people: ParsedPerson[] = [],
    hints = new Map<ParsedPerson, string>();
  for (const block of text
    .replace(/\r\n?/g, "\n")
    .split(/^BEGIN:VCARD\s*$/gim)
    .slice(1)) {
    if (people.length === 2000) throw Error("Choose at most 2,000 contacts.");
    const values = new Map<string, string>();
    for (const line of block
      .replace(/=\n(?=[^:\n]*(?:\n|$))/g, "")
      .replace(/\n[ \t]/g, "")
      .split("\n")) {
      const pos = line.indexOf(":");
      if (pos < 0) continue;
      const meta = line.slice(0, pos),
        key = meta.split(";")[0].split(".").pop()!.toUpperCase();
      if (!["FN", "N", "EMAIL", "TEL"].includes(key) || values.has(key))
        continue;
      let value = line.slice(pos + 1).trim();
      if (/quoted-printable/i.test(meta))
        value = quoted(value, meta.match(/charset=([^;]+)/i)?.[1] || "utf-8");
      if (value) values.set(key, value.replace(/\\([,;\\])/g, "$1"));
    }
    const [family, first] = (values.get("N") || "").split(";");
    const p = person({
      source: "vcard",
      name: values.get("FN") || [first, family].filter(Boolean).join(" "),
      firstName: first,
      email: values.get("EMAIL"),
    });
    if (!p.email && values.has("TEL")) hints.set(p, values.get("TEL")!);
    people.push(p);
  }
  if (!people.length) throw Error("Choose a vCard file with contacts.");
  return { ...collect(people), hints };
}
