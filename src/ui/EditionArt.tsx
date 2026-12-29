import { useEffect, useId, useState } from "react";
import type { Artwork, Edition } from "../modules/design/artist";
import type { PanelName } from "../modules/design/folded-card";
import { request } from "./api";

const editions = new Map<string, Edition>();
const loading = new Map<string, Promise<Edition>>();
export const cachedEdition = (id: string) => editions.get(id);
export function rememberEdition(item: Edition) {
  editions.set(item.id, item);
  return item;
}
export function getEdition(id: string) {
  const item = cachedEdition(id);
  if (item) return Promise.resolve(item);
  const pending =
    loading.get(id) ??
    request<Edition>("/api/templates/edition/" + id)
      .then(rememberEdition)
      .finally(() => loading.delete(id));
  loading.set(id, pending);
  return pending;
}
export function useEdition(id?: string) {
  const [item, setItem] = useState<Edition>();
  useEffect(() => {
    if (!id || cachedEdition(id)) return;
    let active = true;
    void getEdition(id).then(
      (v) => {
        if (active) setItem(v);
      },
      () => {},
    );
    return () => {
      active = false;
    };
  }, [id]);
  return id ? (item?.id === id ? item : cachedEdition(id)) : undefined;
}
const paths = {
  diamond: "M50 0 100 50 50 100 0 50Z",
  arch: "M0 100V50A50 50 0 0 1 100 50V100Z",
  heart: "M50 96C44 91 1 62 1 30C1 1 36 -4 50 18C64 -4 99 1 99 30C99 62 56 91 50 96Z",
  petal: "M0 100Q-3 -3 100 0Q103 103 0 100Z",
  sparkle: "M50 0Q53 47 100 50Q53 53 50 100Q47 53 0 50Q47 47 50 0Z",
  star: "M50 0L62 35L100 36L70 58L80 95L50 73L20 95L30 58L0 36L38 35Z",
  line: "M0 50H100",
};
export function Shape({ layer: l, privateArt = false }: { layer: Artwork; privateArt?: boolean }) {
  const key = useId().replace(/[^a-z0-9]/gi, "");
  const clipping = l.mask && l.mask !== "rectangle" ? l.mask : undefined;
  const filter = [
    l.shadow && "drop-shadow(0 " + l.shadow / 12 + "cqw " + l.shadow / 6 + "cqw #24142c55)",
    l.blur && "blur(" + l.blur / 4 + "cqw)",
    l.brightness !== undefined && "brightness(" + l.brightness + "%)",
    l.contrast !== undefined && "contrast(" + l.contrast + "%)",
    l.saturation !== undefined && "saturate(" + l.saturation + "%)",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <div
      aria-hidden="true"
      data-art-layer={l.id}
      style={{
        position: "absolute",
        left: l.x + "%",
        top: l.y + "%",
        width: l.width + "%",
        height: l.height + "%",
        transform:
          "rotate(" + l.rotation + "deg) scale(" + (l.flip ? -1 : 1) + "," + (l.flipY ? -1 : 1) + ")",
        filter,
        opacity: l.opacity / 100,
        zIndex: l.order,
        pointerEvents: "none",
        mixBlendMode: l.blend,
      }}
    >
      {l.shape === "image" ? (
        <>
          {clipping && (
            <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
              <defs>
                <clipPath id={key} clipPathUnits="objectBoundingBox">
                  {clipping === "oval" ? (
                    <ellipse cx=".5" cy=".5" rx=".5" ry=".5" />
                  ) : (
                    <path d={paths[clipping]} transform="scale(.01)" />
                  )}
                </clipPath>
              </defs>
            </svg>
          )}
          <img
            alt=""
            style={{
              clipPath: clipping ? "url(#" + key + ")" : undefined,
              display: "block",
              width: "100%",
              height: "100%",
              objectFit: l.fit || "cover",
              objectPosition: (l.focusX ?? 50) + "% " + (l.focusY ?? 50) + "%",
              borderRadius: l.radius + "%",
            }}
            src={(privateArt ? "/api/admin/studio/art/" : "/api/templates/art/") + l.asset}
          />
        </>
      ) : (
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          width="100%"
          height="100%"
          style={{ overflow: "visible", display: "block" }}
        >
          {l.gradient && (
            <defs>
              <linearGradient id={key} gradientTransform={"rotate(" + (l.angle ?? 0) + " 0.5 0.5)"}>
                <stop stopColor={l.fill} />
                <stop offset="1" stopColor={l.gradient} />
              </linearGradient>
            </defs>
          )}
          <g
            fill={l.outline || l.shape === "ink" ? "none" : l.gradient ? "url(#" + key + ")" : l.fill}
            stroke={l.stroke}
            strokeWidth={l.weight}
            strokeLinejoin="round"
            strokeLinecap="round"
          >
            {l.shape === "rectangle" ? (
              <rect width="100" height="100" rx={l.radius} />
            ) : l.shape === "ellipse" ? (
              <ellipse cx="50" cy="50" rx="50" ry="50" />
            ) : l.shape === "ink" ? (
              <polyline points={l.points?.map((p) => p.join(",")).join(" ")} />
            ) : (
              <path d={paths[l.shape]} />
            )}
          </g>
        </svg>
      )}
    </div>
  );
}
export function EditionArt({ id, face, proof }: { id?: string; face: PanelName; proof?: Artwork[] }) {
  const [item, setItem] = useState<Edition>();
  const [failed, setFailed] = useState("");
  useEffect(() => {
    if (!id || proof || cachedEdition(id)) return;
    let active = true;
    void getEdition(id).then(
      (value) => {
        if (active) setItem(value);
      },
      () => {
        if (active) setFailed(id);
      },
    );
    return () => {
      active = false;
    };
  }, [id, proof]);
  const edition = id && (item?.id === id ? item : cachedEdition(id));
  if (id && failed === id && !edition)
    return <span role="alert">Artwork unavailable. Reload this design.</span>;
  const layers = proof ?? (edition ? edition.layers : []);
  return (
    <>
      {layers
        .filter((l) => l.panel === face && !l.hidden)
        .map((l) => (
          <Shape key={l.id} layer={l} privateArt={!!proof} />
        ))}
    </>
  );
}
