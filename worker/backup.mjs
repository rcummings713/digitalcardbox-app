import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  randomUUID,
} from "node:crypto";
import { configuredKey } from "./environment.mjs";

const MAX_SNAPSHOT_BYTES = 24 * 1024 * 1024;
const quote = (name) => '"' + name.replaceAll('"', '""') + '"';
const tablesSql =
  "SELECT name,sql FROM sqlite_master WHERE type='table' AND name NOT GLOB 'sqlite_*' AND name NOT GLOB '_cf_*' AND name NOT GLOB '__*' ORDER BY name";
function pack(value) {
  return value instanceof ArrayBuffer || ArrayBuffer.isView(value)
    ? {
        bytes: Buffer.from(
          value instanceof ArrayBuffer ? value : value.buffer,
          value.byteOffset || 0,
          value.byteLength,
        ).toString("base64"),
      }
    : value;
}
function unpack(value) {
  return value && typeof value === "object" && typeof value.bytes === "string"
    ? new Uint8Array(Buffer.from(value.bytes, "base64"))
    : value;
}
export function capture(storage, environment, fieldKey) {
  return storage.transactionSync(() => {
    const snapshot = {
      format: 1,
      environment,
      createdAt: new Date().toISOString(),
      fieldKeyDigest: fieldKey,
      tables: [],
      indexes: [],
    };
    let size = 0;
    for (const schema of storage.sql.exec(tablesSql).toArray()) {
      const rows = [];
      const hasRowid = !/\bWITHOUT\s+ROWID\b/i.test(schema.sql);
      for (const row of storage.sql.exec(
        "SELECT " +
          (hasRowid ? 'rowid AS "__dcb_rowid",' : "") +
          "* FROM " +
          quote(schema.name) +
          (hasRowid ? " ORDER BY rowid" : ""),
      )) {
        const packed = Object.fromEntries(
          Object.entries(row).map(([k, v]) => [k, pack(v)]),
        );
        size += Buffer.byteLength(JSON.stringify(packed));
        if (size > MAX_SNAPSHOT_BYTES)
          throw new Error("backup_capacity_exceeded");
        rows.push(packed);
      }
      snapshot.tables.push({ name: schema.name, sql: schema.sql, rows });
    }
    snapshot.indexes = storage.sql
      .exec(
        "SELECT type,sql FROM sqlite_master WHERE type IN ('index','trigger','view') AND sql IS NOT NULL AND name NOT GLOB '_cf_*' AND name NOT GLOB '__*' ORDER BY type,name",
      )
      .toArray();
    const body = Buffer.from(JSON.stringify(snapshot));
    if (body.length > MAX_SNAPSHOT_BYTES)
      throw new Error("backup_capacity_exceeded");
    return body;
  });
}
export function encryptSnapshot(body, key, environment) {
  if (!configuredKey(key)) throw new Error("backup_key_missing");
  const nonce = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", Buffer.from(key, "hex"), nonce);
  cipher.setAAD(Buffer.from("DCB-BACKUP-1:" + environment));
  const encrypted = Buffer.concat([cipher.update(body), cipher.final()]);
  return Buffer.concat([
    Buffer.from("DCB1"),
    nonce,
    cipher.getAuthTag(),
    encrypted,
  ]);
}
export function decryptSnapshot(body, key, environment) {
  const bytes = Buffer.from(body);
  if (
    !configuredKey(key) ||
    bytes.length < 32 ||
    bytes.length > MAX_SNAPSHOT_BYTES + 32 ||
    bytes.subarray(0, 4).toString() !== "DCB1"
  )
    throw new Error("invalid_backup");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    Buffer.from(key, "hex"),
    bytes.subarray(4, 16),
  );
  decipher.setAAD(Buffer.from("DCB-BACKUP-1:" + environment));
  decipher.setAuthTag(bytes.subarray(16, 32));
  const result = JSON.parse(
    Buffer.concat([
      decipher.update(bytes.subarray(32)),
      decipher.final(),
    ]).toString(),
  );
  if (
    result.format !== 1 ||
    result.environment !== environment ||
    !Array.isArray(result.tables) ||
    !Array.isArray(result.indexes)
  )
    throw new Error("invalid_backup");
  return result;
}
export function restoreSnapshot(storage, snapshot) {
  // Only the isolated RecoveryProbe class calls this; never the active store.
  if (storage.sql.exec(tablesSql).toArray().length)
    throw new Error("restore_target_not_empty");
  return storage.transactionSync(() => {
    storage.sql.exec("PRAGMA defer_foreign_keys=ON");
    for (const table of snapshot.tables) storage.sql.exec(table.sql);
    // Composite foreign keys can depend on explicit unique indexes. Install
    // these before rows; install triggers afterward to avoid replaying effects.
    for (const entry of snapshot.indexes)
      if (entry.type !== "trigger") storage.sql.exec(entry.sql);
    let rows = 0;
    for (const table of snapshot.tables)
      for (const row of table.rows) {
        const names = Object.keys(row);
        storage.sql.exec(
          "INSERT INTO " +
            quote(table.name) +
            "(" +
            names
              .map((name) => quote(name === "__dcb_rowid" ? "rowid" : name))
              .join(",") +
            ") VALUES (" +
            names.map(() => "?").join(",") +
            ")",
          ...Object.values(row).map(unpack),
        );
        rows++;
      }
    for (const entry of snapshot.indexes)
      if (entry.type === "trigger") storage.sql.exec(entry.sql);
    // Cloudflare intentionally disallows PRAGMA integrity_check. Validate the
    // authenticated export's row counts and relational constraints instead.
    if (
      storage.sql.exec("PRAGMA foreign_key_check").toArray().length ||
      snapshot.tables.some(
        (table) =>
          storage.sql
            .exec("SELECT count(*) n FROM " + quote(table.name))
            .toArray()[0].n !== table.rows.length,
      )
    )
      throw new Error("restore_integrity_failed");
    return { tables: snapshot.tables.length, rows };
  });
}
export async function writeBackup(storage, env, fieldKeyDigest) {
  if (!env.BACKUPS || !configuredKey(env.DCB_BACKUP_ENCRYPTION_KEY))
    throw new Error("backup_not_configured");
  const body = capture(storage, env.DCB_ENV, fieldKeyDigest);
  const encrypted = encryptSnapshot(
    body,
    env.DCB_BACKUP_ENCRYPTION_KEY,
    env.DCB_ENV,
  );
  const createdAt = new Date().toISOString();
  const key =
    env.DCB_ENV +
    "/" +
    createdAt.replaceAll(":", "-") +
    "-" +
    randomUUID() +
    ".dcb";
  const bookmark = await storage.getCurrentBookmark();
  await env.BACKUPS.put(key, encrypted, {
    httpMetadata: { contentType: "application/octet-stream" },
  });
  const status = {
    key,
    createdAt,
    bytes: encrypted.length,
    bookmark,
    fieldKeyDigest,
    backupKeyVersion: 1,
  };
  await storage.put("lastSuccessfulBackup", status);
  await storage.delete("lastBackupError");
  return status;
}
