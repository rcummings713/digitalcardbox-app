import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

test("the static production configuration applies browser security headers to root and deep links", { timeout: 60000 }, async (t) => {
  const socket = createServer();
  await new Promise((resolve) => socket.listen(0, "127.0.0.1", resolve));
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  const directory = await mkdtemp(join(tmpdir(), "dcb-static-headers-"));
  const worker = spawn(process.execPath, [
    "node_modules/wrangler/bin/wrangler.js", "dev", "--config", "wrangler.jsonc", "--env", "prod",
    "--ip", "127.0.0.1", "--port", String(port), "--inspector-port", "0", "--persist-to", directory,
  ], { env: {
    ...process.env,
    WRANGLER_SEND_METRICS: "false",
    // Static assets need no database; keep the Hyperdrive emulator local-only.
    CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE:
      "postgresql://unused:unused@127.0.0.1:1/unused",
  }, stdio: ["ignore", "pipe", "pipe"] });
  let logs = "";
  for (const stream of [worker.stdout, worker.stderr]) stream.on("data", (chunk) => { logs = (logs + chunk).slice(-3000); });
  t.after(async () => {
    if (worker.exitCode === null) {
      worker.kill("SIGTERM");
      await Promise.race([new Promise((resolve) => worker.once("exit", resolve)), delay(3000)]);
      if (worker.exitCode === null) worker.kill("SIGKILL");
    }
    await rm(directory, { recursive: true, force: true });
  });
  const base = `http://127.0.0.1:${port}`;
  let ready = false;
  for (let attempt = 0; attempt < 160; attempt++) {
    if (worker.exitCode !== null) throw new Error("Static Worker exited: " + logs);
    try { ready = (await fetch(base)).ok; } catch {}
    if (ready) break;
    await delay(150);
  }
  assert(ready, logs);
  await t.test("shared production homepages point to the redesigned preview in the initial HTML", async () => {
    const home = "https://thedigitalcardbox.com/";
    const image = "images/home-link-preview-v2.jpg";
    for (const path of ["/", "/?preview=2"]) {
      const response = await fetch(base + path);
      assert.equal(response.status, 200);
      assert.equal(response.headers.has("x-robots-tag"), false);
      const html = await response.text();
      const values = property => [...html.matchAll(/<meta property="([^"]+)" content="([^"]*)"/g)]
        .filter(match => match[1] === property).map(match => match[2]);
      assert.deepEqual(values("og:image"), [home + image]);
      assert.deepEqual(values("og:url"), [home]);
      assert.deepEqual(values("og:image:width"), ["1200"]);
      assert.deepEqual(values("og:image:height"), ["630"]);
      assert.match(values("og:image:alt")[0], /wedding QR sign/);
      assert(html.includes(`<link rel="canonical" href="${home}">`));
    }
    const preview = await fetch(base + "/" + image);
    assert.equal(preview.status, 200);
    assert.equal(preview.headers.get("content-type"), "image/jpeg");
    assert.deepEqual(Buffer.from(await preview.arrayBuffer()), await readFile("public/" + image));
  });
  await t.test("guest links keep generic artwork and omit private URLs from preview metadata", async () => {
    const response = await fetch(base + "/g/private-example?preview=2");
    assert.match(response.headers.get("x-robots-tag"), /noindex/);
    assert.match(response.headers.get("cache-control"), /no-store/);
    const html = await response.text();
    assert.match(html, /property="og:image" content="https:\/\/thedigitalcardbox\.com\/images\/card-box-sharing\.webp"/);
    assert.doesNotMatch(html, /property="og:url"|rel="canonical"|private-example/);
  });
  await t.test("legacy Designs URLs redirect to Card Studio and leave the sitemap", async () => {
    for (const path of ["/designs", "/designs/?next=https://example.org", "/designs.html"]) {
      const response = await fetch(base + path, { redirect: "manual" });
      assert.equal(response.status, 301);
      assert.equal(response.headers.get("location"), base + "/cards");
    }
    const sitemap = await (await fetch(base + "/sitemap.xml")).text();
    assert.doesNotMatch(sitemap, /\/designs/);
    for (const path of ["/cards", "/invitations", "/save-the-dates"]) {
      assert(sitemap.includes(path + "</loc>"));
    }
  });
  for (const path of ["/", "/workspace/account", "/g/closed-link", "/terms"]) {
    const response = await fetch(base + path);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-security-policy"), /frame-ancestors 'none'/);
    assert.match(response.headers.get("content-security-policy"), /script-src 'self'/);
    assert.doesNotMatch(response.headers.get("content-security-policy"), /wasm-unsafe-eval/);
    assert.equal(response.headers.get("referrer-policy"), "no-referrer");
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.equal(response.headers.get("strict-transport-security"), "max-age=31536000");
    assert.match(response.headers.get("permissions-policy"), /camera=\(\)/);
    if (path === "/terms") {
      const html = await response.text();
      assert.match(html, /<title>Terms · TheDigitalCardBox<\/title>/);
      assert.match(html, /property="og:title" content="Terms · TheDigitalCardBox"/);
      assert.match(html, /<h1>Terms of Service<\/h1>/);
      assert.match(html, /<h2>Personal Card email terms<\/h2>/);
      assert.match(html, /<h2>SMS Terms<\/h2>/);
      assert.match(html, /Message and data rates may apply\./);
    }
  }
  const recognition = await fetch(base + "/assets/ocr/worker.min.js");
  assert.equal(recognition.status,200);
  assert.match(recognition.headers.get("content-security-policy"), /wasm-unsafe-eval/);
  assert.match((await fetch(base + "/assets/ocr/core.js")).headers.get("content-type"), /javascript/);
  assert.equal((await fetch(base + "/assets/ocr/eng.traineddata.gz")).status,200);
  const encoder = (await readdir("dist/assets")).find(file => /^photo-webp\.worker-[\w-]+\.js$/.test(file));
  assert(encoder, "the build emits the photo encoder worker");
  const encoderResponse = await fetch(`${base}/assets/${encoder}`);
  assert.equal(encoderResponse.status, 200);
  assert.match(encoderResponse.headers.get("content-type"), /javascript/);
  assert.equal(encoderResponse.headers.get("content-security-policy"),
    "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'");
});
