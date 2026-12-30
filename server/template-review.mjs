import { randomUUID } from "node:crypto";
import { unzipSync } from "fflate";
import { fail } from "./domain/events.mjs";
import { reviewFileCount, reviewFileLimit, reviewFileTypes } from "../src/modules/design/review.ts";

function validDocument(bytes, extension) {
  if (extension === "pdf")
    return /^%PDF-[12]\.\d[\r\n]/.test(bytes.subarray(0, 12).toString("latin1")) &&
      /%%EOF\s*$/.test(bytes.subarray(-1024).toString("latin1"));
  if (extension === "txt") {
    const text = bytes.toString("utf8");
    return !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffd]/.test(text);
  }
  try {
    const entries = new Set();
    // Read package metadata only. Never expand or render a submitted document.
    unzipSync(bytes, { filter: ({ name }) => {
      entries.add(name.toLowerCase());
      return false;
    } });
    return entries.has("[content_types].xml") && entries.has("_rels/.rels") &&
      entries.has("word/document.xml") && !entries.has("word/vbaproject.bin");
  } catch {
    return false;
  }
}

function documentFile(input) {
  const invalid = () => fail(422, "Attach a PDF, Word (.docx) or text document up to 450 KB.");
  const { name, encoded } = input ?? {};
  if (typeof name !== "string" || !name.trim() || name.length > 120 ||
      /[\u0000-\u001f\u007f/\\\u202a-\u202e\u2066-\u2069]/.test(name) ||
      typeof encoded !== "string" || encoded.length > Math.ceil(reviewFileLimit / 3) * 4)
    return invalid();
  const safeName = Buffer.from(name.trim()).toString("utf8");
  const extension = safeName.split(".").at(-1).toLowerCase();
  const bytes = Buffer.from(encoded, "base64");
  if (!reviewFileTypes.includes(extension) || !safeName.includes(".") ||
      !bytes.length || bytes.length > reviewFileLimit || bytes.toString("base64") !== encoded ||
      !validDocument(bytes, extension)) return invalid();
  return { name: safeName, size: bytes.length, encoded };
}

// Called inside the same transaction as the revision check and workflow change.
export function recordReviewNote(repo, project, author, kind, body, uploads = []) {
  if (typeof body !== "string" || !body.trim() || body.length > 1000 ||
      /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(body))
    fail(422, "Enter a review comment up to 1,000 characters.");
  if (!Array.isArray(uploads) || uploads.length > reviewFileCount)
    fail(422, "Attach up to three review documents.");
  const files = uploads.map(documentFile);
  const id = randomUUID();
  repo.run("INSERT INTO template_review_notes VALUES(?,?,?,?,?,?,?)",
    id, project.id, author, project.revision, kind, body.trim(), repo.now());
  for (const file of files)
    repo.run("INSERT INTO template_review_files VALUES(?,?,?,?,?)",
      randomUUID(), id, file.name, file.size, repo.encrypt(file.encoded));
}

export function reviewNotes(repo, project, actor, owner) {
  const rows = repo.all(`SELECT n.id,n.kind,n.revision,n.body,n.created_at,n.author,h.name,h.email,
    f.id AS file_id,f.name AS file_name,f.size AS file_size
    FROM template_review_notes n JOIN hosts h ON h.id=n.author
    LEFT JOIN template_review_files f ON f.note=n.id
    WHERE n.project=? ORDER BY n.revision DESC,f.name,f.id`, project);
  const notes = new Map();
  for (const row of rows) {
    if (!notes.has(row.id)) notes.set(row.id, {
      id: row.id, kind: row.kind, revision: row.revision, text: row.body, at: row.created_at,
      author: row.author === actor ? "You" : owner ? row.email :
        row.name && row.name !== "My account" && !row.name.includes("@") ? row.name : "Reviewer",
      files: [],
    });
    if (row.file_id) notes.get(row.id).files.push({ id: row.file_id, name: row.file_name, size: row.file_size });
  }
  return [...notes.values()];
}
