import { printedAreas } from "../design/print.ts";
import { artworkAssets, type Edition } from "../design/artist.ts";
import { designPhotos, photoAsset } from "../design/contracts.ts";
import type { DesignDocument } from "../design/contracts.ts";
import { findGif, gifCreditText, templates } from "./catalog.ts";
interface CardRecord {
  gif?: string;
  style?: string;
  design?: Pick<DesignDocument, "template" | "edition" | "images" | "artId">;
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
      !/^\/api\/templates\/art\/[a-f0-9-]{36}$/.test(path) &&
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
  const editions = new Map<string, Edition>();
  for(const {design} of cards){
    if(!design?.edition || editions.has(design.edition)) continue;
    const edition=await archiveEdition(design.edition,fetcher);
    // One shared portable edition must be safe for every card using it.
    // Omit the composite if it contains wording or a photo someone changed.
    for (const layer of edition.layers) {
      const print = layer.originalPrint;
      if (print && cards.some(({design: copy}) => copy?.edition === edition.id &&
          (!("blocks" in copy) || !Array.isArray(copy.blocks) ||
            printedAreas(layer, copy as DesignDocument, edition).length !== print.areas.length))) {
        delete layer.originalPrint;
      }
    }
    total+=new TextEncoder().encode(JSON.stringify(edition)).length;
    if(total>40000000) throw new Error("Export fewer cards at a time.");
    editions.set(edition.id,edition);
    for (const asset of edition.layers.flatMap(artworkAssets))
      if (!imageLayers.has(asset)) imageLayers.set(asset,await embed("/api/templates/art/"+asset));
  }
  for (const { design } of cards) {
    for (const layer of design?.images || []) {
      const key = layer.source === "upload" ? design?.artId : layer.source;
      if (!key || imageLayers.has(key)) continue;
      const path = layer.source === "upload"
        ? "/api/host/studio-art/" + key
        : photoAsset(layer.source).url;
      imageLayers.set(key, await embed(path));
    }
  }
  return {
    ...(editions.size ? { editions: Object.fromEntries(editions) } : {}),
    ...(backgrounds.length ? { backgrounds } : {}),
    ...(imageLayers.size ? { imageLayers: Object.fromEntries(imageLayers) } : {}),
    format: "TheDigitalCardBox-card-archive",
    version: 1,
    event: title,
    cards,
    animations,
  };
}

export async function archiveEdition(id:string,fetcher:typeof fetch=fetch):Promise<Edition> {
  if (!/^[a-f0-9-]{36}$/.test(id)) throw new Error("Unknown template edition.");
  const response=await fetcher("/api/templates/edition/"+id,{credentials:"same-origin",signal:AbortSignal.timeout(15000)});
  if (!response.ok) throw new Error("Unable to save template artwork. Try again.");
  const edition:Edition=await response.json();
  if (edition.id!==id || !Array.isArray(edition.layers)) throw new Error("Missing artwork for this edition.");
  return edition;
}
