import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { randomBytes, createHash } from "node:crypto";
import {
  capture,
  encryptSnapshot,
  decryptSnapshot,
  restoreSnapshot,
  writeBackup,
} from "../../worker/backup.mjs";
import {
  authorizedOperations,
  healthyBackup,
  productionConfiguration,
  storeName,
} from "../../worker/environment.mjs";
import { SqliteReviewRepository } from "../adapters/sqlite.mjs";

function storage(db = new DatabaseSync(":memory:")) {
  db.exec("PRAGMA foreign_keys=ON");
  const kv = new Map();
  return {
    db,
    sql: {
      exec(sql, ...args) {
        const rows = db.prepare(sql).all(...args);
        return {
          toArray: () => rows,
          [Symbol.iterator]: () => rows[Symbol.iterator](),
        };
      },
    },
    transactionSync(fn) {
      db.exec("BEGIN");
      try {
        const value = fn();
        db.exec("COMMIT");
        return value;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    async getCurrentBookmark() {
      return "bookmark-fixture";
    },
    async get(key) {
      return kv.get(key);
    },
    async put(key, value) {
      kv.set(key, value);
    },
    async delete(key) {
      kv.delete(key);
    },
  };
}
test("complete migrated database and private binary/Unicode data survive encrypted backup restoration", async () => {
  const repo = new SqliteReviewRepository(":memory:");
  const source = storage(repo.db),
    target = storage();
  try {
    repo.db.exec(
      "CREATE TABLE backup_probe(id TEXT PRIMARY KEY,note TEXT,media BLOB)",
    );
    repo.db
      .prepare("INSERT INTO backup_probe VALUES(?,?,?)")
      .run("private-row", "A memory ❤️", Buffer.from([0, 1, 255]));
    repo.db.exec("UPDATE backup_probe SET rowid=77");
    const key = randomBytes(32).toString("hex"),
      fingerprint = createHash("sha256").update(repo.key).digest("hex");
    const raw = capture(source, "prod", fingerprint),
      encrypted = encryptSnapshot(raw, key, "prod");
    assert(!encrypted.includes(Buffer.from("A memory")));
    const snapshot = decryptSnapshot(encrypted, key, "prod");
    assert.equal(snapshot.fieldKeyDigest, fingerprint);
    const result = restoreSnapshot(target, snapshot);
    assert(result.tables > 30);
    assert(result.rows > 10);
    assert.equal(
      target.db.prepare("SELECT note FROM backup_probe").get().note,
      "A memory ❤️",
    );
    assert.equal(
      target.db.prepare("SELECT rowid FROM backup_probe").get().rowid,
      77,
    );
    assert.deepEqual(
      Buffer.from(
        target.db.prepare("SELECT media FROM backup_probe").get().media,
      ),
      Buffer.from([0, 1, 255]),
    );
    assert.equal(
      target.db.prepare("SELECT count(*) n FROM review_schema_versions").get()
        .n,
      10,
    );
    assert.throws(() => restoreSnapshot(target, snapshot), /not_empty/);
    assert.throws(() =>
      decryptSnapshot(encrypted, randomBytes(32).toString("hex"), "prod"),
    );
    assert.throws(() => decryptSnapshot(encrypted, key, "test"));
    encrypted[encrypted.length - 1] ^= 1;
    assert.throws(() => decryptSnapshot(encrypted, key, "prod"));
  } finally {
    repo.close();
    target.db.close();
  }
});
test("a failed foreign-key restore is atomic and never leaves partial customer rows", () => {
  const source = storage(),
    target = storage();
  try {
    source.db.exec(
      "CREATE TABLE parent(id TEXT PRIMARY KEY); CREATE TABLE child(id TEXT PRIMARY KEY,parent_id TEXT REFERENCES parent(id)); INSERT INTO parent VALUES('owner'); INSERT INTO child VALUES('card','owner');",
    );
    const snapshot = JSON.parse(
      capture(source, "prod", "fingerprint").toString(),
    );
    snapshot.tables.find((t) => t.name === "parent").rows = [];
    assert.throws(() => restoreSnapshot(target, snapshot), /integrity/);
    assert.equal(
      target.db
        .prepare("SELECT count(*) n FROM sqlite_master WHERE type='table'")
        .get().n,
      0,
    );
  } finally {
    source.db.close();
    target.db.close();
  }
});
test("backup success is recorded only after private object storage accepts encrypted content", async () => {
  const source = storage();
  try {
    source.db.exec(
      "CREATE TABLE cards(id TEXT PRIMARY KEY,note TEXT); INSERT INTO cards VALUES('1','keep me');",
    );
    const env = {
      DCB_ENV: "prod",
      DCB_BACKUP_ENCRYPTION_KEY: randomBytes(32).toString("hex"),
      BACKUPS: {
        async put() {
          throw new Error("offline");
        },
      },
    };
    await assert.rejects(writeBackup(source, env, "digest"));
    assert.equal(await source.get("lastSuccessfulBackup"), undefined);
    env.BACKUPS.put = async (key, value) => {
      assert(key.startsWith("prod/"));
      assert(!Buffer.from(value).includes(Buffer.from("keep me")));
    };
    const backup = await writeBackup(source, env, "digest");
    assert.equal((await source.get("lastSuccessfulBackup")).key, backup.key);
    assert.equal(backup.bookmark, "bookmark-fixture");
  } finally {
    source.db.close();
  }
});
test("deployment preserves DEV identity and production is unavailable until isolated credentials and launch settings exist", () => {
  assert.equal(storeName("dev"), "shared-review-v1");
  assert.equal(new Set(["dev", "test", "prod"].map(storeName)).size, 3);
  assert.throws(() => storeName("staging"));
  assert.equal(productionConfiguration({}).length, 6);
  const env = {
    BACKUPS: {},
    DCB_DATA_ENCRYPTION_KEY: "aa".repeat(32),
    DCB_BACKUP_ENCRYPTION_KEY: "bb".repeat(32),
    DCB_STORAGE_OPERATIONS_TOKEN: "cc".repeat(32),
    SUPABASE_URL: "https://prod-project.supabase.co",
    SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fixture",
    DCB_PRODUCTION_DATA_ENABLED: "true",
  };
  assert.deepEqual(productionConfiguration(env), []);
  env.DCB_NONPROD_AUTH_URL = env.SUPABASE_URL;
  assert.deepEqual(productionConfiguration(env), ["production_auth"]);
  assert(!authorizedOperations(new Request("https://example.com"), env));
  assert(
    authorizedOperations(
      new Request("https://example.com", {
        headers: {
          Authorization: "Bearer " + env.DCB_STORAGE_OPERATIONS_TOKEN,
        },
      }),
      env,
    ),
  );
});
test("production mutation guard rejects stale, missing, invalid or failed backups without deleting saved data", () => {
  const now = Date.now(),
    recent = { createdAt: new Date(now).toISOString() };
  assert(healthyBackup(recent, {}, null, now));
  assert(!healthyBackup(null, {}, null, now));
  assert(!healthyBackup(recent, null, null, now));
  assert(!healthyBackup(recent, {}, { code: "backup_failed" }, now));
  assert(!healthyBackup({ createdAt: "invalid" }, {}, null, now));
  assert(
    !healthyBackup(
      { createdAt: new Date(now - 76 * 60000).toISOString() },
      {},
      null,
      now,
    ),
  );
  assert(
    !healthyBackup(
      { createdAt: new Date(now + 120000).toISOString() },
      {},
      null,
      now,
    ),
  );
});
