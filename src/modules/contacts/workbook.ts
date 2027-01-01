import { unzipSync, strFromU8 } from "fflate";

// Import only text from one sheet. Never evaluate formulas or follow links.
export async function workbookCsv(file: File) {
  if (file.size > 1048576) throw Error("Choose a workbook up to 1 MB.");
  let budget = 8 * 1024 * 1024;
  const seen = new Set<string>();
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter({ name, originalSize }) {
      if (!/^xl\/(sharedStrings|worksheets\/sheet1)\.xml$/.test(name))
        return false;
      if (seen.has(name) || (budget -= originalSize) < 0)
        throw Error("Please export this workbook as CSV.");
      seen.add(name);
      return true;
    },
  });
  function xml(path: string) {
    const bytes = files[path];
    if (!bytes)
      throw Error("Save the recipient list as the first worksheet or as CSV.");
    const source = strFromU8(bytes);
    if (/<!DOCTYPE|<!ENTITY/i.test(source))
      throw Error("Use a workbook with plain values.");
    const doc = new DOMParser().parseFromString(source, "application/xml");
    if (doc.querySelector("parsererror, f"))
      throw Error("Please paste values only and remove formulas.");
    return doc;
  }
  const shared = files["xl/sharedStrings.xml"]
    ? Array.from(
        xml("xl/sharedStrings.xml").querySelectorAll("si"),
        (node) => node.textContent || "",
      )
    : [];
  const rows = xml("xl/worksheets/sheet1.xml").querySelectorAll(
    "sheetData row",
  );
  if (rows.length > 5001) throw Error("Use up to 5,000 people.");
  let remaining = 1048576;
  return Array.from(rows, (row) => {
    const values: string[] = [];
    for (const c of Array.from(row.querySelectorAll("c"))) {
      const column = c.getAttribute("r")?.match(/^([A-Z])\d+$/)?.[1];
      if (!column) throw Error("Use columns A through Z or save as CSV.");
      const raw = c.querySelector("v")?.textContent || "";
      const type = c.getAttribute("t");
      const value =
        type === "s"
          ? shared[Number(raw)]
          : type === "inlineStr"
            ? c.querySelector("is")?.textContent || ""
            : raw;
      if (value === undefined || (remaining -= value.length) < 0)
        throw Error("Check the worksheet values or save as CSV.");
      values[column.charCodeAt(0) - 65] =
        '"' + value.replaceAll('"', '""') + '"';
    }
    return values.join(",");
  }).join("\n");
}
