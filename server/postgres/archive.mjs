import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { open, stat, unlink } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
const magic = Buffer.from("DCBPG1");
export async function encryptArchive(input, path, key, projectUrl) {
  const nonce = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", Buffer.from(key, "hex"), nonce);
  cipher.setAAD(Buffer.from(projectUrl));
  const file = await open(path, "wx", 0o600);
  try {
    await file.write(Buffer.concat([magic, nonce]));
    await file.close();
    await pipeline(input, cipher, createWriteStream(path, { flags: "a" }));
    const end = await open(path, "a");
    try {
      await end.write(cipher.getAuthTag());
    } finally {
      await end.close();
    }
  } catch (error) {
    await file.close().catch(() => {});
    await unlink(path).catch(() => {});
    throw error;
  }
}
export async function decryptArchive(path, target, key, projectUrl) {
  const size = (await stat(path)).size;
  if (size < 34) throw new Error("invalid_archive");
  const source = await open(path, "r"),
    header = Buffer.alloc(18),
    tag = Buffer.alloc(16);
  try {
    await source.read(header, 0, 18, 0);
    await source.read(tag, 0, 16, size - 16);
  } finally {
    await source.close();
  }
  if (!header.subarray(0, 6).equals(magic)) throw new Error("invalid_archive");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    Buffer.from(key, "hex"),
    header.subarray(6),
  );
  decipher.setAAD(Buffer.from(projectUrl));
  decipher.setAuthTag(tag);
  try {
    await pipeline(
      createReadStream(path, { start: 18, end: size - 17 }),
      decipher,
      createWriteStream(target, { flags: "wx", mode: 0o600 }),
    );
  } catch (error) {
    await unlink(target).catch(() => {});
    throw error;
  }
}
