import editions from "./artist-editions.json" with { type: "json" };
import { artworkAssets, collectionKeys, originals } from "../src/modules/design/artist.ts";

// Only public, already released editions. Never load Studio projects or credentials
// from another environment, or use a changing upstream catalog at request time.
const release = {
  editions,
  byId: new Map(editions.map(item => [item.id, item])),
  replaced: collectionKeys.flatMap(kind => originals(kind).map(item => kind + "/" + item.id)),
  artwork: new Set(editions.flatMap(item => [
    ...item.layers.flatMap(artworkAssets),
    ...(item.design.images ?? []).map(image => image.source.slice("template-".length)),
  ])),
};

export function artistRelease(env) {
  if (["test", "prod"].includes(env.DCB_ENV) && env.DCB_ARTIST_COLLECTION === "2026-12-30")
    return release;
}

// The existing /api/templates/art/ URLs also appear in saved designs and exports.
// Other IDs still go through the environment's normal released-art check.
export async function releaseArtwork(request, env, id) {
  const url = new URL("/artist/" + id + ".webp", request.url);
  const result = await env.ASSETS.fetch(url.toString());
  if (!result.ok || !result.headers.get("Content-Type")?.startsWith("image/webp"))
    return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  return new Response(request.method === "HEAD" ? null : result.body, { headers: {
    "Content-Type": "image/webp",
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Strict-Transport-Security": "max-age=31536000",
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
  } });
}
