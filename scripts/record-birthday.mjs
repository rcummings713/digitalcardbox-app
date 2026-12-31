import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import QRCode from "qrcode";

const temp = await mkdtemp(join(tmpdir(), "birthday-"));
const photo =
  "data:image/webp;base64," +
  (await readFile("public/images/home-birthday@2x.webp")).toString("base64");
const qr = await QRCode.toDataURL(
  "https://thedigitalcardbox.com/how-it-works",
  { width: 360 },
);
const scenes = [
  [
    "Scan the party sign",
    "Jordan turns 30!",
    '<img class="qr" src="' + qr + '">',
    "Scan to see how it works",
  ],
  [
    "Choose a birthday card",
    "Happy 30th, Jordan!",
    '<img src="' + photo + '">',
    "Add a favorite photo",
  ],
  [
    "Write a personal note",
    "Dear Jordan,",
    "<blockquote>Still the life of every party since 1996!</blockquote>",
    "With love, Alex",
  ],
  [
    "Add an optional gift",
    "$100 birthday gift",
    "<blockquote>Choose a payment app and check the recipient there.</blockquote>",
    "Gifts are sent separately",
  ],
  [
    "Open the card box",
    "Jordan’s birthday",
    '<img src="' + photo + '">',
    "A new card from Alex",
  ],
];
const browser = await chromium.launch({
  executablePath:
    process.platform === "darwin"
      ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
      : undefined,
});
try {
  const page = await browser.newPage({
    viewport: { width: 1080, height: 800 },
  });
  for (const [i, [step, title, body, label]] of scenes.entries()) {
    await page.setContent(`<style>
 body{margin:0;text-align:center;background:#f8eee7;color:#30201e;font:600 37px Arial}
 header{padding:47px 0 28px;color:#952644}
 section{background:white;width:750px;margin:auto;border-radius:42px;padding:30px;box-shadow:0 12px 32px #54241c17}
 h1{font: bold 58px Georgia;margin:0 0 20px}
 img,blockquote{height:268px;width:590px;object-fit:cover;border-radius:24px}
 .qr{width:268px} blockquote{margin:auto;display:grid;place-items:center;font:italic 46px Georgia;background:#fff6db;padding:0 30px}
 footer{margin-top:20px;font:36px Arial}
 </style><header>${i + 1} / 5　 ${step}</header><section><h1>${title}</h1>${body}<footer>${label}</footer></section>`);
    await page.screenshot({ path: join(temp, i + ".png") });
  }
  execFileSync(process.env.DCB_WALKTHROUGH_FFMPEG || "ffmpeg", [
    "-y",
    "-loglevel",
    "error",
    "-framerate",
    "1/3",
    "-i",
    join(temp, "%d.png"),
    "-vf",
    "fps=24,format=yuv420p",
    "-c:v",
    "libx264",
    "-movflags",
    "+faststart",
    "-an",
    "public/images/birthday-walkthrough.mp4",
  ]);
} finally {
  await browser.close();
  await rm(temp, { recursive: true, force: true });
}
