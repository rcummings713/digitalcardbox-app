import { tables, quotedTable } from "./tables.mjs";
export function freshRead(sql) {
  return /^\s*SELECT\b/i.test(sql)
    ? "SELECT __dcb_fresh.* FROM (" +
        sql.replace(/;\s*$/, "") +
        ") AS __dcb_fresh WHERE CURRENT_TIMESTAMP IS NOT NULL"
    : sql;
}

// Tokenize rather than replacing question marks inside quoted data/identifiers.
export function translate(sql) {
  if (typeof sql !== "string" || sql.length > 32768)
    throw new Error("invalid_sql");
  const tokens =
    sql.match(
      /'(?:''|[^'])*'|"(?:""|[^"])*"|--[^\n]*|\/\*[\s\S]*?\*\/|\b[A-Za-z_][A-Za-z0-9_]*\b|\?|\s+|./g,
    ) || [];
  let parameter = 0,
    expectTable = false,
    previous = "",
    targetTable = "",
    inConflict = false;
  let ignore = false;
  const result = [];
  for (let i = 0; i < tokens.length; i++) {
    let token = tokens[i];
    if (/^\s+$/.test(token)) {
      result.push(token);
      continue;
    }
    if (
      token.startsWith("'") ||
      token.startsWith("--") ||
      token.startsWith("/*")
    ) {
      result.push(token);
      continue;
    }
    if (token === "?") token = "$" + ++parameter;
    const word = token.replace(/^"|"$/g, ""),
      upper = word.toUpperCase();
    if (
      upper === "LENGTH" &&
      /^\s*\(\s*image\s*\)/i.test(tokens.slice(i + 1).join(""))
    )
      token = "platform.artwork_byte_length";
    if (upper === "OR" && previous === "INSERT") {
      let next = i + 1;
      while (/^\s+$/.test(tokens[next] || "")) next++;
      if (tokens[next]?.toUpperCase() === "IGNORE") {
        ignore = true;
        i = next;
        continue;
      }
    }
    if (upper === "COLLATE") {
      let next = i + 1;
      while (/^\s+$/.test(tokens[next] || "")) next++;
      if (tokens[next]?.toUpperCase() === "NOCASE") {
        i = next;
        continue;
      }
    }
    if (expectTable) {
      if (previous === "INTO") targetTable = word;
      if (tables[word]) token = quotedTable(tables[word]);
      expectTable = false;
    }
    if (upper === "CONFLICT") inConflict = true;
    if (
      inConflict &&
      targetTable === "usage_counters" &&
      upper === "USED" &&
      previous === "="
    )
      token = '"usage_buckets".used';
    if (
      ["FROM", "JOIN", "UPDATE", "INTO", "REFERENCES"].includes(upper) ||
      (upper === "TABLE" && previous === "CREATE")
    )
      expectTable = true;
    previous = upper;
    result.push(token);
  }
  let query = result.join("").replace(/;\s*$/, "");
  if (ignore) query += " ON CONFLICT DO NOTHING";
  return { text: query, parameters: parameter };
}
