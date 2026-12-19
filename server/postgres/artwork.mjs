import {
  createHash,
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
  randomUUID,
} from "node:crypto";
import { fail } from "../domain/events.mjs";
const marker = Buffer.from("DCB_R2_V1:");
export class PrivateArtwork {
  constructor(bucket, key, environment) {
    if (
      !bucket ||
      !/^[a-f0-9]{64}$/.test(key || "") ||
      !["dev", "test", "prod"].includes(environment)
    )
      throw new Error("private_artwork_configuration");
    this.bucket = bucket;
    this.key = Buffer.from(
      hkdfSync(
        "sha256",
        Buffer.from(key, "hex"),
        Buffer.from(environment),
        Buffer.from("dcb.private-artwork.v1"),
        32,
      ),
    );
    this.environment = environment;
  }
  prepare(value, id = randomUUID()) {
    const bytes = Buffer.from(value);
    if (
      bytes.length > 1500000 ||
      bytes.length < 16 ||
      bytes.subarray(0, 4).toString() !== "RIFF" ||
      bytes.subarray(8, 12).toString() !== "WEBP"
    )
      fail(422, "Choose supported card artwork.");
    const key = this.environment + "/artwork/" + id + ".dcb",
      iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.key, iv);
    cipher.setAAD(Buffer.from(key));
    const encrypted = Buffer.concat([cipher.update(bytes), cipher.final()]);
    const reference = Buffer.concat([
      marker,
      Buffer.from(
        JSON.stringify({
          key,
          bytes: bytes.length,
          sha256: createHash("sha256").update(bytes).digest("hex"),
        }),
      ),
    ]);
    return {
      reference,
      save: () => this.bucket.put(
        key,
        Buffer.concat([iv, cipher.getAuthTag(), encrypted]),
        {
          httpMetadata: { contentType: "application/octet-stream" },
          customMetadata: { format: "dcb-artwork-v1", createdAt: new Date().toISOString() },
        },
      ),
    };
  }
  async put(value) {
    const artwork = this.prepare(value);
    await artwork.save();
    return artwork.reference;
  }
  #reference(value) {
    const bytes = Buffer.from(value);
    if (!bytes.subarray(0, marker.length).equals(marker))
      fail(503, "This artwork needs a verified private-storage migration.");
    let reference;
    try {
      reference = JSON.parse(bytes.subarray(marker.length).toString());
    } catch {
      fail(503, "Artwork is temporarily unavailable.");
    }
    if (
      !reference || !new RegExp(
        "^" + this.environment + "/artwork/[a-f0-9-]{36}\\.dcb$",
      ).test(reference.key) ||
      !Number.isSafeInteger(reference.bytes) ||
      reference.bytes < 16 ||
      reference.bytes > 1500000 ||
      !/^[a-f0-9]{64}$/.test(reference.sha256)
    )
      fail(503, "Artwork is temporarily unavailable.");
    return reference;
  }
  async remove(value) {
    await this.bucket.delete(this.#reference(value).key);
  }
  async read(value) {
    const reference = this.#reference(value);
    const object = await this.bucket.get(reference.key);
    if (!object || object.size > 1500028)
      fail(503, "Artwork is temporarily unavailable.");
    try {
      const encrypted = Buffer.from(await object.arrayBuffer()),
        decipher = createDecipheriv(
          "aes-256-gcm",
          this.key,
          encrypted.subarray(0, 12),
        );
      decipher.setAAD(Buffer.from(reference.key));
      decipher.setAuthTag(encrypted.subarray(12, 28));
      const plain = Buffer.concat([
        decipher.update(encrypted.subarray(28)),
        decipher.final(),
      ]);
      if (
        plain.length !== reference.bytes ||
        createHash("sha256").update(plain).digest("hex") !== reference.sha256
      )
        throw new Error();
      return plain;
    } catch {
      fail(503, "Artwork is temporarily unavailable.");
    }
  }
}
