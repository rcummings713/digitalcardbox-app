import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { Readable } from "node:stream";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { PrivateArtwork } from "../artwork.mjs";
import { encryptArchive, decryptArchive } from "../archive.mjs";
import { translate } from "../sql.mjs";
test("private artwork stores encrypted objects and rejects tampering, wrong keys and cross-environment references", async () => {
  const objects = new Map(),
    bucket = {
      async put(key, value) {
        objects.set(key, Buffer.from(value));
      },
      async get(key) {
        const value = objects.get(key);
        return value
          ? { size: value.length, arrayBuffer: async () => value }
          : null;
      },
    };
  const key = randomBytes(32).toString("hex"),
    store = new PrivateArtwork(bucket, key, "prod");
  const bytes = Buffer.concat([
    Buffer.from("RIFF"),
    Buffer.alloc(4),
    Buffer.from("WEBP"),
    Buffer.alloc(100, 42),
  ]);
  const reference = await store.put(bytes);
  assert(reference.length < 400);
  assert(![...objects.values()][0].includes(bytes));
  assert.deepEqual(await store.read(reference), bytes);
  await assert.rejects(
    new PrivateArtwork(bucket, randomBytes(32).toString("hex"), "prod").read(
      reference,
    ),
  );
  await assert.rejects(new PrivateArtwork(bucket, key, "test").read(reference));
  [...objects.values()][0][30] ^= 1;
  await assert.rejects(store.read(reference));
});
test("streaming database archives exceed the old Worker snapshot limit and authenticate before restore", async () => {
  const directory = await mkdtemp(join(tmpdir(), "dcb-pg-archive-test-")),
    key = randomBytes(32).toString("hex"),
    project = "https://production-example.supabase.co";
  try {
    const archive = join(directory, "database.dcbpg"),
      output = join(directory, "verified.dump");
    const chunk = Buffer.alloc(1024 * 1024, 42);
    async function* content() {
      for (let i = 0; i < 26; i++) yield chunk;
    }
    await encryptArchive(Readable.from(content()), archive, key, project);
    await decryptArchive(archive, output, key, project);
    assert.equal((await readFile(output)).length, 26 * 1024 * 1024);
    await assert.rejects(
      decryptArchive(
        archive,
        join(directory, "wrong.dump"),
        randomBytes(32).toString("hex"),
        project,
      ),
    );
    await assert.rejects(
      decryptArchive(
        archive,
        join(directory, "cross.dump"),
        key,
        "https://other.supabase.co",
      ),
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
test("SQL adaptation preserves quoted question marks and qualifies private tables, quota upserts and actual artwork byte counts", () => {
  const query = translate(
    "SELECT '?' literal,length(image) bytes FROM studio_jobs WHERE id=? AND choices='is this ?' ",
  );
  assert.equal(query.parameters, 1);
  assert(query.text.includes("'?'"));
  assert(query.text.includes('"cards"."studio_artwork"'));
  assert(query.text.includes("platform.artwork_byte_length(image)"));
  const quota = translate(
    "INSERT INTO usage_counters VALUES(?,?,1) ON CONFLICT(scope,period) DO UPDATE SET used=used+1",
  );
  assert(quota.text.includes('used="usage_buckets".used+1'));
});
