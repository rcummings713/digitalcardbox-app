import { normalizePhone } from "./phone.ts";
export { normalizePhone };
export type Channel = "email" | "sms";
export type ParsedPerson = {
  name: string;
  firstName: string;
  nameOnCard?: string;
  email: string;
  phone: string;
  channel: Channel;
  phoneOrigin?: "typed" | "pasted" | "opted_in";
  source: "typed" | "csv" | "vcard" | "device" | "google" | "saved" | "guest";
  problem?:
    | "email"
    | "phone"
    | "phone_country"
    | "name_too_long"
    | "missing"
    | "no_email"
    | "email_typo";
  suggestion?: string;
};
export type ParseResult = {
  people: ParsedPerson[];
  unread: string[];
  duplicates: number;
  ignoredColumns: string[];
  columns?: string[];
  phoneColumns?: string[];
  hints?: Map<ParsedPerson, string>;
};
export function givenName(name: string) {
  return /&|\band\b|^(?:dr|mr|mrs|ms|prof|aunt|uncle)\b/i.test(name)
    ? name
    : name.split(/\s+/)[0];
}
export function validEmail(s: string) {
  return s.length <= 254 && /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/u.test(s);
}
const typos: Record<string, string> = {
  "gmial.com": "gmail.com",
  "gmai.com": "gmail.com",
  "gmail.con": "gmail.com",
  "yaho.com": "yahoo.com",
  "hotmial.com": "hotmail.com",
  "outlok.com": "outlook.com",
};
export function person(input: Partial<ParsedPerson> = {}): ParsedPerson {
  const name = input.name?.trim() || "",
    email = input.email?.trim().toLowerCase() || "",
    source = input.source || "typed";
  const typed =
    source === "typed" ||
    ((source === "saved" || source === "guest") && !!input.phoneOrigin);
  const number = typed && input.phone ? normalizePhone(input.phone) : null;
  const channel = typed
    ? input.channel || (!email && number ? "sms" : "email")
    : "email";
  const domain = email.split("@")[1],
    correction = Object.hasOwn(typos, domain) && typos[domain];
  const problem =
    name.length > 80
      ? "name_too_long"
      : channel === "sms"
        ? number?.problem || (!number ? "missing" : undefined)
        : !email
          ? typed
            ? "missing"
            : "no_email"
          : !validEmail(email)
            ? "email"
            : correction
              ? "email_typo"
              : undefined;
  return {
    name,
    firstName: input.firstName?.trim() || givenName(name),
    nameOnCard: input.nameOnCard ?? name,
    source,
    email,
    phone: number?.phone || "",
    channel,
    problem,
    ...(number?.phone ? { phoneOrigin: input.phoneOrigin || "typed" } : {}),
    ...(correction
      ? { suggestion: email.split("@")[0] + "@" + correction }
      : {}),
  };
}
export function collect(
  rows: ParsedPerson[],
  ignoredColumns: string[] = [],
): ParseResult {
  const seen = new Set<string>(),
    people: ParsedPerson[] = [];
  for (const row of rows) {
    const key = row.channel === "sms" ? row.phone : row.email;
    if (!row.problem && key) {
      if (seen.has(key)) continue;
      seen.add(key);
    }
    people.push(row);
  }
  return {
    people,
    unread: [],
    duplicates: rows.length - people.length,
    ignoredColumns,
  };
}
export function deviceContact(c: { name?: string[]; email?: string[] }) {
  return person({
    source: "device",
    name: c.name?.[0],
    email: c.email?.find(validEmail) || c.email?.[0],
  });
}
export const problems = {
  phone_country: "Texts go to US numbers only. Add an email instead.",
  phone: "Check the US number.",
  missing: "Add an email or phone.",
  email: "Check the email address.",
  no_email: "Add an email address.",
  name_too_long: "Use up to 80 characters.",
  email_typo: "Check the email spelling.",
};
