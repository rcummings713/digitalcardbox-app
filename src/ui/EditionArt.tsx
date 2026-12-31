import { useEffect, useId, useState } from "react";
import { sheetColumns, sheetRows, sheetSize, type Sequence, type PrintedArea, type Artwork, type Edition } from "../modules/design/artist";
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
const assetPrefix = (privateArt: boolean) => privateArt ? "/api/admin/studio/art/" : "/api/templates/art/";

// A single finite clock keeps the cover, cleaned frames, photos and native text together.
// On slow or failed loads retain the complete still design.
export function useSequence(sequence: Sequence | undefined, privateArt: boolean, playing: boolean, loop = false) {
  const [position, setPosition] = useState<{ track: Sequence; index?: number }>();
  useEffect(() => {
    if (!sequence || !playing) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const images = sequence.sheets.map(id => {
      const image = new Image();
      image.src = assetPrefix(privateArt) + id;
      return image;
    });
    void Promise.all(images.map(image => image.decode())).then(() => {
      if (!active) return;
      const start = performance.now();
      const step = () => {
        if (!active) return;
        const time = performance.now() - start;
        const elapsed = loop ? time % sequence.duration : time;
        const interval = sequence.duration / sequence.frames;
        const index = Math.floor(elapsed / interval);
        if (index >= sequence.frames) return setPosition({track:sequence});
        setPosition({track:sequence,index});
        timer = setTimeout(step, (index+1)*interval-elapsed + 1);
      };
      step();
    }, () => { if (active) setPosition({track:sequence}); });
    return () => {
      active = false;
      clearTimeout(timer);
      setPosition(undefined);
    };
  }, [sequence, privateArt, playing, loop]);
  if (!playing || !sequence) return undefined;
  // Hold the opening frame while the other sheets load. A failed or finished
  // sequence falls back to the full poster, including on replay.
  return position?.track === sequence ? position.index : -1;
}

export function Shape({ layer: l, privateArt = false, index, covered, areas }: { areas?: PrintedArea[]; covered?: boolean; layer: Artwork; privateArt?: boolean; index?: number }) {
  const key = useId().replace(/[^a-z0-9]/gi, "");
  const print = l.originalPrint;
  const intact = print && areas?.length === print.areas.length;
  // For a single edit retain the entire surrounding print, including any
  // lettering crossing the edge of an unchanged photograph.
  const hole = print && areas?.length && areas.length === print.areas.length - 1
    ? print.areas.find(a => !areas.includes(a)) : undefined;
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
      data-covered={covered || undefined}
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
            src={assetPrefix(privateArt) + (intact ? print.poster : l.asset)}
          />
          {print && hole && index === undefined && <img alt="" src={assetPrefix(privateArt) + print.poster}
            style={{ position:"absolute", inset:0, width:"100%", height:"100%", objectFit:"contain",
              clipPath: `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0,
                ${hole.x}% ${hole.y}%, ${hole.x+hole.width}% ${hole.y}%,
                ${hole.x+hole.width}% ${hole.y+hole.height}%, ${hole.x}% ${hole.y+hole.height}%, ${hole.x}% ${hole.y}%)` }} />}
          {print && !intact && !hole && index === undefined && areas?.map(a => (
            <img key={a.id} alt="" src={assetPrefix(privateArt) + print.poster}
              style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "contain",
                clipPath: "inset(" + a.y + "% " + (100-a.x-a.width) + "% " + (100-a.y-a.height) + "% " + a.x + "%)" }} />
          ))}
          {l.sequence && index !== undefined && <div className="edition-frame" style={{
            position:"absolute", inset:0,
            backgroundImage: "url(" + assetPrefix(privateArt) + (intact ? print.sheets : l.sequence.sheets)[Math.floor(index / sheetSize)] + ")",
            backgroundSize: sheetColumns*100 + "% " + sheetRows*100 + "%",
            backgroundPosition: (index % sheetColumns)*100/(sheetColumns-1) + "% " +
              Math.floor(index % sheetSize / sheetColumns)*100/(sheetRows-1) + "%",
          }} />}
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
export function EditionArt({ id, face, proof, index, covered, areas }: { areas?: PrintedArea[]; index?: number; covered?: boolean; id?: string; face: PanelName; proof?: Artwork[] }) {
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
        .filter((l) => l.panel === face && !l.hidden && !(l.customerPhoto && areas?.some(a => a.id === l.id)))
        .map((l) => (
          <Shape key={l.id} layer={l} privateArt={!!proof} areas={areas} index={index} covered={covered && l.customerPhoto} />
        ))}
    </>
  );
}
