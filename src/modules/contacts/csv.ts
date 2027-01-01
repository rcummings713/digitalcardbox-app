import { collect, person, validEmail, type ParseResult } from "./public.ts";
const phone =
  /^(phone|phonenumber|mobile|mobilephone|mobilenumber|cell|cellphone|phone\d+value|telephone|homephone|businessphone|fax)$/;
function records(source: string, sep: string, limit=2000) {
  const result: string[][] = [];
  let row: string[] = [],
    field = "",
    quoted = false;
  function finish() {
    row.push(field.trim());
    field = "";
  }
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (c === '"' && quoted && source[i + 1] === '"') {
      field += '"';
      i++;
    } else if (c === '"' && (quoted || !field.trim())) quoted = !quoted;
    else if (!quoted && c === sep) finish();
    else if (!quoted && /[\r\n]/.test(c)) {
      finish();
      if (row.some(Boolean)) result.push(row);
      row = [];
    } else field += c;
    if (result.length > limit+1) throw Error("Choose at most "+limit.toLocaleString("en-US")+" contacts.");
  }
  finish();
  if (row.some(Boolean)) result.push(row);
  return result;
}
export function parseCampaign(source:string) {
 return parse(source,undefined,5000);
}
export function parseCsv(source:string,mapping?:{email:number;name?:number}):ParseResult{
 return parse(source,mapping,2000);
}
function parse(
  source: string,
  mapping: { email: number; name?: number }|undefined, limit:number,
): ParseResult {
  if (new TextEncoder().encode(source).length > 1048576)
    throw Error("Choose a CSV up to 1 MB.");
  source = source.replace(/^\uFEFF/, "");
  const header = source.split(/\r?\n/, 1)[0];
  const sep = [",", ";", "\t"].sort(
    (a, b) =>
      (records(header, b)[0]?.length || 0) -
      (records(header, a)[0]?.length || 0),
  )[0];
  const [columns = [], ...rows] = records(source, sep,limit);
  if (!rows.length || rows.length > limit)
    throw Error("Choose a CSV with 1 to "+limit.toLocaleString("en-US")+" people.");
  const keys = columns.map((s) => s.toLowerCase().replace(/[^a-z0-9]/g, ""));
  const find = (re: RegExp) => keys.findIndex((key) => re.test(key));
  const name =
      mapping?.name ??
      find(/^(name|fullname|displayname|guest|guestname|recipient)$/),
    first = find(/^(firstname|givenname|first)$/),
    last = find(/^(lastname|familyname|surname|last)$/);
  let email =
    mapping?.email ?? find(/^(email|emailaddress|email1value|email1address)$/);
  if (email < 0)
    email = keys.findIndex(
      (key, i) =>
        !phone.test(key) &&
        rows.slice(0, 20).some((row) => validEmail(row[i] || "")),
    );
  const noteIndex = limit === 5000 ? find(/^(optionalnote|note|personalnote)$/) : -1;
  const hints = new Map();
  const people = rows.map((row) => {
    const p = person({
      source: "csv",
      name: row[name] || [row[first], row[last]].filter(Boolean).join(" "),
      firstName: row[first],
      email: row[email],
    });
    if (noteIndex>=0 && row[noteIndex]) {
      if(row[noteIndex].length > 600) throw Error("Keep each personal note to 600 characters.");
      Object.assign(p,{note:row[noteIndex]});
    }
    if (!p.email && row[find(phone)]) hints.set(p, row[find(phone)]);
    return p;
  });
  return {
    ...collect(
      people,
      columns.filter((_, i) => ![name, first, last, email, noteIndex].includes(i)),
    ),
    hints,
    phoneColumns: columns.filter((_, i) => phone.test(keys[i])),
    ...(email < 0 ? { columns } : {}),
  };
}
