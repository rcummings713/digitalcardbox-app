import { designPhotos } from "../design/contracts.ts";
import type { DesignDocument } from "../design/contracts.ts";
import { findGif, gifCreditText, templates } from "./catalog.ts";
interface CardRecord {
  gif?: string;
  style?: string;
  design?: Pick<DesignDocument, "template" | "images" | "artId">;
}
// A portable copy contains the actual selected media, never a provider URL alone.
export async function cardArchive<T extends CardRecord>(
  title: string,
  cards: readonly T[],
  fetcher: typeof fetch = fetch,
) {
  let total = 0;
  async function embed(path: string) {
    if (
      !path.startsWith("/gifs/") &&
      !Object.values(designPhotos).some(photo => photo.url === path) &&
      !/^\/api\/host\/studio-art\/[a-f0-9-]{36}$/.test(path) &&
      !/^\/templates\/(?:imported\/[a-z0-9-]+\.(?:png|jpg|webp)|studio\/[a-z0-9-]+\.(?:svg|webp))$/.test(
        path,
      )
    )
      throw new Error("Unknown media asset.");
    const response = await fetcher(path, {
      credentials: "same-origin",
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok)
      throw new Error("Media could not be saved. Please try again.");
    const mime = response.headers.get("Content-Type")?.split(";")[0];
    if (
      !mime ||
      ![
        "image/gif",
        "image/webp",
        "image/png",
        "image/jpeg",
        "image/svg+xml",
      ].includes(mime)
    )
      throw new Error("Media could not be saved. Please try again.");
    const bytes = new Uint8Array(await response.arrayBuffer());
    total += bytes.length;
    if (bytes.length > 5000000 || total > 40000000)
      throw new Error(
        "This media archive is too large. Please export fewer cards.",
      );
    let binary = "";
    for (let offset = 0; offset < bytes.length; offset += 0x8000)
      binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
    return `data:${mime};base64,${btoa(binary)}`;
  }
  const animations = [];
  for (const id of new Set(
    cards.map((card) => card.gif).filter((id): id is string => !!id),
  )) {
    const asset = findGif(id);
    if (!asset)
      throw new Error(
        "A saved animation is not available. Your cards have not changed.",
      );
    // Sequential reads bound memory and avoid a burst of downloads on mobile.
    animations.push({
      id,
      name: asset.name,
      creator: asset.creator,
      license: asset.license,
      licenseUrl: asset.licenseUrl,
      source: asset.sourceUrl,
      changes: asset.changes,
      credit: gifCreditText(id),
      animation: await embed(asset.url),
      poster: await embed(asset.poster),
    });
  }
  const backgrounds = [];
  for (const id of new Set(
    cards.map((card) => card.design?.template || card.style),
  )) {
    const item = templates.find((t) => t.id === id);
    if (item && "artwork" in item)
      backgrounds.push({
        id: item.id,
        credit:
          "credit" in item
            ? item.credit
            : "Original TheDigitalCardBox Studio artwork",
        licenseUrl:
          "licenseUrl" in item
            ? item.licenseUrl
            : "/templates/studio/LICENSE.txt",
        image: await embed(item.artwork),
      });
  }
  const imageLayers = new Map<string, string>();
  for (const { design } of cards) {
    for (const layer of design?.images || []) {
      const key = layer.source === "upload" ? design?.artId : layer.source;
      if (!key || imageLayers.has(key)) continue;
      const path = layer.source === "upload"
        ? "/api/host/studio-art/" + key
        : designPhotos[layer.source].url;
      imageLayers.set(key, await embed(path));
    }
  }
  return {
    ...(backgrounds.length ? { backgrounds } : {}),
    ...(imageLayers.size ? { imageLayers: Object.fromEntries(imageLayers) } : {}),
    format: "TheDigitalCardBox-card-archive",
    version: 1,
    event: title,
    cards,
    animations,
  };
}
