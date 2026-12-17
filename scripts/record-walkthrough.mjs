import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const root = fileURLToPath(new URL("../", import.meta.url));
const origin = process.argv[2] || "http://127.0.0.1:4173";
const images = join(root, "public", "images");
const title = "The card box, reimagined for your phone.";
const closing = "Create your card box · thedigitalcardbox.com";
const wordmark = (await readFile(join(images, "wordmark.svg"))).toString("base64");
const output = join(images, "wedding-walkthrough");
const temp = await mkdtemp(join(tmpdir(), "dcb-walkthrough-"));
const browser = await chromium.launch({
  executablePath: process.env.DCB_WALKTHROUGH_CHROME || (process.platform === "darwin"
    ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : undefined),
});
try {
  const phone = await browser.newPage({ viewport: { width: 390, height: 760 }, deviceScaleFactor: 2, reducedMotion: "reduce" });
  const frame = await browser.newPage({ viewport: { width: 1080, height: 1350 } });
  const scenes = [];
  async function capture(seconds, caption, showPhone = false) {
    let screenshot = "";
    if (showPhone) {
      await phone.evaluate(async () => {
        await document.fonts.ready;
        await Promise.allSettled([...document.images].filter(image => image.loading !== "lazy").map(image => image.decode()));
      });
      screenshot = (await phone.screenshot({ animations: "disabled" })).toString("base64");
    }
    await frame.setContent(`<!doctype html><html lang="en"><meta charset="utf-8">
      <style>
        body { margin: 0; height: 100vh; display: grid; align-content: center; justify-items: center;
          gap: 30px; background: #f9f3f2; color: #344738; font: 36px Georgia, serif; }
        header img { width: ${showPhone ? 420 : 690}px; display: block; }
        .phone { width: 535px; display: block; border: 10px solid #344738; border-radius: 32px; }
        p { margin: 0; text-align: center; }
      </style>
      <header><img alt="TheDigitalCardBox" src="data:image/svg+xml;base64,${wordmark}"></header>
      ${screenshot ? `<img class="phone" alt="" src="data:image/png;base64,${screenshot}">` : ""}
      <p>${caption}</p></html>`);
    const filename = `${scenes.length}.png`;
    await frame.screenshot({ path: join(temp, filename) });
    scenes.push({ filename, seconds, caption });
  }

  await capture(1.2, title);
  await phone.goto(new URL("/sample-card-box", origin).href);
  await phone.getByRole("heading", { name: "Maya & Alex" }).waitFor();
  await capture(3, "Guests open your card box from a private link or QR code.", true);
  await phone.goto(new URL("/cards?template=studio-black-tie-v1", origin).href);
  await phone.getByRole("button", { name: "Inside right", exact: true }).click();
  const editor = phone.getByRole("region", { name: "Personalize your design" });
  await editor.locator('button[data-layer-id="message"]').click();
  await editor.locator(".design-inline-input").fill("Wishing you a lifetime of little joys, together.");
  await editor.locator(".design-inline-input").press("Control+Enter");
  const done = editor.getByRole("button", { name: "Done", exact: true });
  if (await done.isVisible()) await done.click();
  await capture(3, "Choose a design and write a personal note.", true);
  await phone.goto(new URL("/sample-card-box", origin).href);
  await phone.getByRole("button", { name: "Card Vault", exact: true }).click();
  const card = phone.getByRole("button", { name: "Open card from Jordan", exact: true });
  await card.waitFor();
  await capture(3, "Read the cards together in your private Card Vault.", true);
  await card.click();
  const viewer = phone.getByRole("dialog", { name: "From Jordan" });
  await viewer.getByRole("button", { name: /Tap to open/ }).click();
  await viewer.getByRole("button", { name: "Next", exact: true }).click();
  await viewer.getByRole("article", { name: "Inside right", exact: true }).waitFor();
  await capture(3, "Open a card to read every word.", true);
  await capture(2, closing);

  let elapsed = 0;
  const timestamp = seconds => new Date(Math.round(seconds * 1000)).toISOString().slice(11, 23);
  const captions = scenes.map(({ seconds, caption }) => {
    const start = timestamp(elapsed);
    elapsed += seconds;
    return `${start} --> ${timestamp(elapsed)}\n${caption}`;
  });
  await writeFile(`${output}.vtt`, `WEBVTT\n\n${captions.join("\n\n")}\n`);
  await writeFile(join(temp, "scenes.txt"), scenes.map(({ filename, seconds }) =>
    `file '${filename}'\nduration ${seconds}\n`).join("") + `file '${scenes.at(-1).filename}'\n`);

  const ffmpeg = (args) => execFileSync(process.env.DCB_WALKTHROUGH_FFMPEG || "ffmpeg", [
    "-y", "-hide_banner", "-loglevel", "error", ...args,
  ], { stdio: "inherit" });
  const sequence = ["-f", "concat", "-safe", "0", "-i", join(temp, "scenes.txt"),
    "-t", String(elapsed), "-vf", "fps=30,format=yuv420p", "-an"];
  ffmpeg([...sequence, "-c:v", "libx264", "-crf", "23", "-movflags", "+faststart", `${output}.mp4`]);
  ffmpeg([...sequence, "-c:v", "libvpx-vp9", "-crf", "34", "-b:v", "0", "-cpu-used", "4", "-row-mt", "1", `${output}.webm`]);
  ffmpeg(["-i", join(temp, "0.png"), "-frames:v", "1", `${output}.webp`]);
} finally {
  await browser.close();
  await rm(temp, { recursive: true, force: true });
}
