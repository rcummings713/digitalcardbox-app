import { maxStudioImageBytes, maxStudioImageSide } from "../src/modules/design/contracts.ts";
import { fail } from "./domain/events.mjs";

export const maxStudioUploadRequest = Math.ceil(maxStudioImageBytes / 3) * 4 + 1024;

export function studioImageBytes(encoded) {
  const invalid = () => fail(422, "Choose a still image that can be saved in the design studio.");
  if (typeof encoded !== "string" || encoded.length > Math.ceil(maxStudioImageBytes / 3) * 4 ||
    !/^[A-Za-z0-9+/]*={0,2}$/.test(encoded) || encoded.length % 4 !== 0)
    return invalid();
  const image = Buffer.from(encoded, "base64");
  if (image.length < 26 || image.length > maxStudioImageBytes ||
    image.toString("ascii", 0, 4) !== "RIFF" || image.toString("ascii", 8, 12) !== "WEBP" ||
    image.readUInt32LE(4) + 8 !== image.length)
    return invalid();

  let canvas;
  let frame;
  let alpha = false;
  let hasProfile = false;
  let profileSeen = false;
  let hasAlphaFlag = false;
  const chunks = [];
  for (let offset = 12; offset < image.length;) {
    if (image.length - offset < 8) return invalid();
    const name = image.toString("ascii", offset, offset + 4);
    const length = image.readUInt32LE(offset + 4);
    const start = offset + 8;
    const end = start + length + (length % 2);
    if (end > image.length || (length % 2 && image[end - 1] !== 0)) return invalid();
    if (name === "VP8X" && offset === 12 && length === 10 && (image.readUInt32LE(start) & ~48) === 0) {
      hasAlphaFlag = (image[start] & 16) !== 0;
      hasProfile = (image[start] & 32) !== 0;
      canvas = [image.readUIntLE(start + 4, 3) + 1, image.readUIntLE(start + 7, 3) + 1];
      if (hasAlphaFlag) {
        const header = Buffer.from(image.subarray(offset, end));
        header[8] = 16;
        chunks.push(header);
      }
    } else if (name === "ICCP" && hasProfile && !profileSeen && !alpha && !frame && length <= 4096) {
      // Canvas encoders can include a color profile even after re-encoding.
      // Keep only the image frame and alpha data in the stored file.
      profileSeen = true;
    } else if (name === "ALPH" && hasAlphaFlag && !alpha && !frame && length > 1) {
      alpha = true;
      chunks.push(image.subarray(offset, end));
    } else if (name === "VP8 " && !frame && length >= 10 &&
      !(image[start] & 1) && image.readUIntLE(start + 3, 3) === 0x2a019d) {
      frame = [image.readUInt16LE(start + 6) & 0x3fff, image.readUInt16LE(start + 8) & 0x3fff];
      chunks.push(image.subarray(offset, end));
    } else if (name === "VP8L" && !frame && !alpha && length >= 5 && image[start] === 0x2f) {
      const dimensions = image.readUInt32LE(start + 1);
      if (dimensions >>> 29) return invalid();
      // Lossless WebP carries alpha inside VP8L, never in an ALPH chunk.
      // For an extended file the canvas flag must agree with the frame.
      if (canvas) alpha = !!(dimensions & 0x10000000);
      frame = [(dimensions & 0x3fff) + 1, ((dimensions >>> 14) & 0x3fff) + 1];
      chunks.push(image.subarray(offset, end));
    } else return invalid();
    offset = end;
  }
  if (!frame || frame.some(size => size < 1 || size > maxStudioImageSide) ||
    alpha !== hasAlphaFlag || profileSeen !== hasProfile ||
    (canvas && canvas.some((size, index) => size !== frame[index])))
    return invalid();
  if (!profileSeen) return image;
  const output = Buffer.concat([image.subarray(0, 12), ...chunks]);
  output.writeUInt32LE(output.length - 8, 4);
  return output;
}
