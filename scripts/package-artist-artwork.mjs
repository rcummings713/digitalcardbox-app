// Materialize only the reviewed public WebP files. Do not copy storage records,
// rely on live catalog ordering, or allow newer DEV edits to change a release.
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { maxStudioImageBytes } from "../src/modules/design/contracts.ts";
import hashes from "./artist-artwork.json" with { type: "json" };

import { deploymentPlan } from "./deployment-plan.mjs";

const plan = deploymentPlan(process.env.GITHUB_REF_NAME, {
  event: process.env.GITHUB_EVENT_NAME, refType: process.env.GITHUB_REF_TYPE,
});
if (process.argv.includes("--release-only") &&
    (plan.previewName || !["TEST", "PROD"].includes(plan.environment))) process.exit(0);

const sources = [
  "https://digitalcardbox-app-test.rcummings71300.workers.dev/artist/",
  "https://thedigitalcardbox.com/artist/",
  "https://digitalcardbox-app-dev.rcummings71300.workers.dev/api/templates/art/",
];
const ids = Object.keys(hashes);
const folder = "dist/artist";
const matches = (id, bytes) => createHash("sha256").update(bytes).digest("hex") === hashes[id];

async function download(source, id) {
  // Stay below the Studio API's 600 requests per minute, including parallelism.
  const studio = source.endsWith("/art/");
  if (studio) await delay(550);
  const response = await fetch(source + id + (studio ? "" : ".webp"), {
    redirect: "error", signal: AbortSignal.timeout(30000),
  });
  if (response.status !== 200 || !response.headers.get("content-type")?.startsWith("image/webp") ||
      Number(response.headers.get("content-length")) > maxStudioImageBytes) {
    await response.body?.cancel();
    if (response.status === 429) await delay(61000);
    return false;
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!matches(id, bytes)) return false;
  await writeFile(folder + "/" + id + ".webp", bytes);
  return true;
}

async function stage(id, probe = false) {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error("Invalid artwork ID");
  const cached = await readFile(folder + "/" + id + ".webp").catch(() => null);
  if (cached && matches(id, cached)) return;
  for (let attempt = 0; attempt < 3; attempt++) {
    for (const source of sources) {
      try {
        if (await download(source, id)) {
          if (probe) sources.splice(0, sources.indexOf(source));
          return;
        }
      } catch (error) {
        console.warn(id, error.message);
      }
    }
    await delay(2000 * (attempt + 1));
  }
  throw new Error("Missing or changed published artwork: " + id);
}

await mkdir(folder, { recursive: true });
// Probe the first file to skip sites that haven't received the collection yet.
const pending = [...ids];
await stage(pending.shift(), true);
await Promise.all(Array.from({length: 4}, async () => {
  while (pending.length) await stage(pending.shift());
}));
console.log("Verified " + ids.length + " published artwork files.");
