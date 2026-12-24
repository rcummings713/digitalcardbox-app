import { SceneArt } from "./SceneArt";
import { letteringPresets } from "../modules/design/lettering";
import { ElementArtwork } from "./ElementArtwork";
import type { PanelElement } from "../modules/design/folded-card";
import { studioArtwork } from "../modules/media/studio-art";
import { StationeryArt } from "./StationeryArt";
import { useId } from "react";
import type { TemplateId } from "../modules/media/catalog";
import { templates } from "../modules/media/catalog";

const accents: Record<string, PanelElement["style"]> = {
  "BD-06": "stars", "BD-08": "border", "BD-14": "stars", "XM-04": "heart", "XM-06": "stars",
  "NY-02": "stars", "NY-03": "rectangle", "VD-03": "heart", "MD-03": "daisy", "FD-02": "divider",
  "FD-04": "circle", "J4-02": "sparkler", "TG-02": "botanical", "HK-01": "candle", "SP-01": "clover",
  "LN-01": "balloons", "DW-01": "candle", "ED-01": "crescent", "GR-01": "graduation", "GR-04": "graduation",
  "WD-02": "rings", "WD-05": "daisy", "AN-04": "heart", "BB-03": "stars", "SY-05": "candle",
  "GW-03": "balloons", "GW-04": "stars", "EN-01": "stars", "TY-04": "botanical", "CG-02": "stars",
  "CG-03": "stars", "RT-02": "stars", "RT-03": "botanical", "FR-02": "heart", "NH-02": "stamp",
};

export function TemplateArt({
  id,
  accent,
  paper,
  ink,
  eager = false,
  thumbnail = false,
  saveDate = false,
  omitAccents = false,
  lettering = false,
}: {
  id: TemplateId;
  accent?: string;
  paper?: string;
  ink?: string;
  eager?: boolean;
  thumbnail?: boolean;
  saveDate?: boolean;
  omitAccents?: boolean;
  lettering?: boolean;
}) {
  const gradient = useId();
  const design = templates.find((item) => item.id === id)!;
  if (id === "blank") return null;
  if ("scene" in design)
    return <SceneArt medium={design.medium} focus={design.focus} ink={ink ?? design.ink} frame={design.frame} src={thumbnail ? design.preview : design.artwork} card={"greeting" in design} saveDate={saveDate} eager={eager} />;
  if ("concept" in design) {
    if (lettering) return <LetteringAccent id={design.concept.id} />;
    const mark = accents[design.concept.id] ?? "stars";
    return <span className="lettering-accent" aria-hidden="true">
      {["border", "rectangle", "divider", "circle"].includes(mark) ? <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="2">
        {mark === "circle" ? <circle cx="32" cy="32" r="19" /> : mark === "divider" ? <><path d="M10 32h44" /><path d="M10 32h29" strokeWidth="5" /></> : <rect x="10" y="15" width="44" height="34" rx="4" />}
      </svg> : <ElementArtwork type={mark} />}
    </span>;
  }
  if ("collection" in design && design.medium === "vector")
    return (
      <img
        className="card-art template-art studio-illustration"
        src={`data:image/svg+xml,${encodeURIComponent(
          studioArtwork(design.key, {
            paper: paper || design.paper,
            ink: ink || design.ink,
            accent: accent || design.accent,
          }, omitAccents),
        )}`}
        width={400}
        height={560}
        alt=""
        decoding="async"
      />
    );
  if ("artwork" in design)
    return (
      <img
        className="card-art template-art"
        src={design.artwork}
        width={400}
        height={560}
        alt=""
        loading={eager ? "eager" : "lazy"}
        decoding="async"
      />
    );
  if ("layout" in design)
    return (
      <StationeryArt
        motif={design.motif}
        layout={design.layout}
        paper={design.paper}
        accent={accent || design.accent}
      />
    );
  const motif = design.motif;
  const floral = [
    "flowers",
    "garden",
    "orchid",
    "rose",
    "blossom",
    "lavender",
    "bouquet",
    "olive",
  ].includes(motif);
  const sparkle = (x: number, y: number, size: number) => (
    <path
      d={`M${x} ${y - size}Q${x + 3} ${y - 3} ${x + size} ${y}Q${x + 3} ${y + 3} ${x} ${y + size}Q${x - 3} ${y + 3} ${x - size} ${y}Q${x - 3} ${y - 3} ${x} ${y - size}`}
    />
  );
  return (
    <svg
      className="card-art template-art"
      viewBox="0 0 400 520"
      fill="none"
      aria-hidden="true"
      style={{ color: accent || design.accent }}
    >
      <defs>
        <linearGradient id={gradient} x2="1" y2="1">
          <stop stopColor={design.accent} stopOpacity=".7" />
          <stop offset=".5" stopColor={design.paper} />
          <stop offset="1" stopColor={design.accent} stopOpacity=".4" />
        </linearGradient>
      </defs>
      <rect
        x="16"
        y="16"
        width="368"
        height="488"
        rx={motif === "arch" ? 160 : 3}
        stroke="currentColor"
        opacity=".45"
      />
      <rect
        x="22"
        y="22"
        width="356"
        height="476"
        rx="2"
        stroke="currentColor"
        opacity=".16"
      />
      {floral &&
        [0, 1].map((corner) => (
          <g
            key={corner}
            transform={corner ? "translate(450 585) rotate(180)" : undefined}
            stroke="currentColor"
            strokeWidth="1.4"
          >
            <path d="M25 196Q86 134 69 31M49 155Q109 116 122 38M58 145Q103 107 166 75" />
            {[0, 1, 2, 3].map((i) => (
              <g
                key={i}
                transform={`translate(${52 + i * 17} ${128 - i * 27}) rotate(${i * 17 - 25})`}
              >
                <path
                  d="M0 0Q-35-6-29-34Q-4-28 0 0ZM0-9Q36-12 31-40Q8-36 0-9Z"
                  fill="currentColor"
                  fillOpacity=".12"
                />
              </g>
            ))}
            {motif === "lavender"
              ? [0, 1, 2, 3, 4, 5].map((i) => (
                  <g key={i} transform={`translate(105 ${42 + i * 10})`}>
                    <ellipse
                      rx="5"
                      ry="9"
                      cx={i % 2 ? 4 : -4}
                      fill="currentColor"
                      fillOpacity=".4"
                    />
                  </g>
                ))
              : motif !== "olive" &&
                [0, 1, 2].map((i) => (
                  <g
                    key={i}
                    transform={`translate(${66 + i * 35} ${46 + i * 20})`}
                  >
                    {[0, 60, 120, 180, 240, 300].map((angle) => (
                      <ellipse
                        key={angle}
                        cy="-14"
                        rx={motif === "orchid" ? 12 : 8}
                        ry="20"
                        transform={`rotate(${angle})`}
                        fill={`url(#${gradient})`}
                        strokeOpacity=".65"
                      />
                    ))}
                    <circle r="5" fill="currentColor" fillOpacity=".6" />
                  </g>
                ))}
          </g>
        ))}
      {motif === "rings" && (
        <g stroke="currentColor" strokeWidth="2">
          <circle cx="179" cy="92" r="32" />
          <circle cx="222" cy="92" r="32" />
          <path d="M209 53L222 39L235 53L222 67ZM169 148Q200 170 231 148" />
        </g>
      )}
      {(motif === "arch" || motif === "garden-arch") && (
        <g stroke="currentColor" strokeWidth="1.3">
          {[0, 1, 2, 3].map((i) => (
            <path
              key={i}
              d={`M${45 + i * 15} 493V184a${155 - i * 15} ${155 - i * 15} 0 0 1 ${310 - i * 30} 0V493`}
              opacity={0.25 + i * 0.13}
            />
          ))}
          {motif === "garden-arch" && (
            <path
              d="M56 416Q9 307 61 196Q99 87 199 66M344 416Q386 294 337 197Q302 93 203 66"
              strokeWidth="4"
              strokeDasharray="4 13"
              strokeLinecap="round"
            />
          )}
        </g>
      )}
      {(motif === "graduate" || motif === "graduate-stars") && (
        <g stroke="currentColor" strokeWidth="2">
          <path
            d="M136 74L200 45L264 74L200 105ZM155 84V115Q199 141 244 115V84M257 80V126"
            fill="currentColor"
            fillOpacity=".12"
          />
          <circle cx="257" cy="130" r="4" fill="currentColor" />
          <path d="M135 448Q200 431 267 448L260 470Q200 452 140 470Z" />
          <path d="M198 439V465M205 439V465" />
          {motif === "graduate-stars" && (
            <g fill="currentColor">
              {sparkle(89, 111, 13)}
              {sparkle(307, 68, 17)}
              {sparkle(302, 411, 10)}
            </g>
          )}
        </g>
      )}
      {motif === "sixteen" && (
        <g fill="currentColor">
          <text
            x="200"
            y="127"
            textAnchor="middle"
            fontFamily="Georgia, serif"
            fontSize="88"
            opacity=".8"
          >
            16
          </text>
          {sparkle(98, 84, 19)}
          {sparkle(300, 107, 12)}
          <path
            d="M106 454Q200 433 294 454"
            fill="none"
            stroke="currentColor"
          />
        </g>
      )}
      {(motif === "stars" || motif === "moon" || motif === "baby") && (
        <g fill="currentColor">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <g key={i}>
              {sparkle(
                38 + ((i * 47) % 325),
                i % 2 ? 464 : 57,
                9 + (i % 3) * 3,
              )}
            </g>
          ))}
          {motif !== "stars" && (
            <path
              d="M216 37a43 43 0 1 0 39 55a36 36 0 0 1-39-55Z"
              fillOpacity=".4"
            />
          )}
        </g>
      )}
      {(motif === "bow" || motif === "pearls") && (
        <g stroke="currentColor" strokeWidth="1.5">
          <path
            d="M200 83Q120 9 130 70Q129 119 200 83Q278 7 269 72Q267 120 200 83ZM190 84L150 141L180 134L191 153L202 90L221 151L230 133L255 144L210 83Z"
            fill={`url(#${gradient})`}
          />
          {motif === "pearls" &&
            [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
              <g key={i}>
                <circle
                  cx="34"
                  cy={48 + i * 46}
                  r="3"
                  fill="currentColor"
                  fillOpacity=".3"
                />
                <circle
                  cx="366"
                  cy={48 + i * 46}
                  r="3"
                  fill="currentColor"
                  fillOpacity=".3"
                />
              </g>
            ))}
        </g>
      )}
      {motif === "citrus" &&
        [0, 1].map((i) => (
          <g
            key={i}
            transform={i ? "translate(400 520) rotate(180)" : undefined}
            stroke="currentColor"
          >
            <path d="M28 137Q62 62 154 31" strokeWidth="2" />
            {[0, 1, 2].map((j) => (
              <g
                key={j}
                transform={`translate(${51 + j * 33} ${101 - j * 23})`}
              >
                <circle r="17" fill="currentColor" fillOpacity=".25" />
                <path
                  d="M-4-19Q-27-44-10-45Q5-41-4-19ZM7-18Q40-31 30-10Q17 1 7-18Z"
                  fill="currentColor"
                  fillOpacity=".12"
                />
              </g>
            ))}
          </g>
        ))}
      {motif === "palm" && (
        <g stroke="currentColor" strokeWidth="1.5">
          <circle
            cx="294"
            cy="89"
            r="44"
            fill="currentColor"
            fillOpacity=".15"
            stroke="none"
          />
          {[0, 1].map((i) => (
            <g
              key={i}
              transform={i ? "translate(400 520) rotate(180)" : undefined}
            >
              <path d="M42 188Q73 120 65 55" />
              {[-2, -1, 0, 1, 2].map((j) => (
                <path
                  key={j}
                  d={`M65 55Q${82 + j * 15} ${24 + Math.abs(j) * 8} ${127 + j * 24} ${72 + j * 9}Q${83 + j * 9} ${47 + Math.abs(j) * 10} 65 55Z`}
                  fill="currentColor"
                  fillOpacity=".15"
                />
              ))}
            </g>
          ))}
        </g>
      )}
      {motif === "waves" && (
        <g stroke="currentColor" strokeWidth="1.5">
          {[0, 1, 2, 3].map((i) => (
            <g key={i}>
              <path
                d={`M24 ${53 + i * 13}Q85 ${24 + i * 13} 145 ${53 + i * 13}T267 ${53 + i * 13}T389 ${53 + i * 13}`}
                opacity={0.2 + i * 0.15}
              />
              <path
                d={`M12 ${448 + i * 13}Q73 ${417 + i * 13} 134 ${448 + i * 13}T256 ${448 + i * 13}T378 ${448 + i * 13}`}
                opacity={0.2 + i * 0.15}
              />
            </g>
          ))}
        </g>
      )}
      {motif === "confetti" && (
        <g fill="currentColor">
          {Array.from({ length: 32 }, (_, i) => (
            <rect
              key={i}
              x={31 + ((i * 83) % 336)}
              y={i % 2 ? 435 + ((i * 17) % 50) : 32 + ((i * 11) % 54)}
              width="4"
              height="12"
              rx="1"
              transform={`rotate(${i * 19} ${31 + ((i * 83) % 336)} ${i % 2 ? 454 : 50})`}
              opacity={0.25 + (i % 3) * 0.18}
            />
          ))}
        </g>
      )}
      {motif === "cake" && (
        <g stroke="currentColor" strokeWidth="1.7">
          <path
            d="M142 109H258V142H142ZM165 84H235V109H165ZM131 143H269M183 84V64M217 84V64"
            fill="currentColor"
            fillOpacity=".12"
          />
          <path
            d="M180 56Q184 42 188 56Q185 63 180 56ZM214 56Q218 42 222 56Q219 63 214 56Z"
            fill="currentColor"
          />
          {[0, 1, 2].map((i) => (
            <path key={i} d={`M${151 + i * 35} 112q8 18 17 0`} />
          ))}
        </g>
      )}
      {motif === "frame" && (
        <g stroke="currentColor" strokeWidth="1.2">
          <path d="M66 76H334V444H66ZM43 95V45H94M306 45H357V95M43 425V475H94M306 475H357V425" />
          <circle cx="200" cy="64" r="4" />
          <circle cx="200" cy="456" r="4" />
        </g>
      )}
    </svg>
  );
}

const lineAccents = {
  clock: <><circle cx="32" cy="32" r="25" /><circle cx="32" cy="32" r="22" strokeDasharray="1 5" /><path d="M32 14v18l-4-15M32 32h.01" /></>,
  filigree: <path d="M32 8C22 29 8 7 12 27s25 5 20 29c-5-24 16-9 20-29S42 29 32 8ZM9 42q8 11 16 6m30-6q-8 11-16 6" />,
  foliage: <path d="M12 54 51 11M21 45Q6 40 11 26q17 2 18 11m0 0q-4-19 11-25 4 12-3 18m0 0q14-15 20-4-3 12-26 12" />,
  books: <path d="M10 40h41v12H10zM15 28h40v12H15zm-5-12h40v12H10zm8 6h6m-4 12h25m-28 12h12" />,
  calendar: <path d="M13 18h39v33H13zM23 12v12m18-12v12M13 28h39m-31 6 6 6m0-6-6 6m13-6 6 6m0-6-6 6" />,
  menorah: <path d="M22 55h20M32 55V11M7 19v10q0 18 25 18t25-18V19M14 19v9q0 13 18 13t18-13v-9M21 19v8q0 8 11 8t11-8v-8M27 19v8q0 3 5 3t5-3v-8" />,
  lantern: <path d="M32 5v8m-8 1h16v5H24zM19 20q13-9 26 0 20 15 0 26-13 9-26 0-20-11 0-26Zm7 0q-12 14 0 26m12-26q12 14 0 26m-14 3h16m-8 0v11" />,
  rangoli: <><circle cx="32" cy="32" r="17" /><path d="M32 3q5 24 29 29-24 5-29 29-5-24-29-29 24-5 29-29ZM17 32q15 13 30 0H17zm15 0q-8-7 0-15 8 8 0 15" /></>,
  bandage: <><rect x="8" y="23" width="48" height="18" rx="8" transform="rotate(-30 32 32)" /><path d="m22 28 9 16m2-22 9 16m-14-6h.01m8 2h.01" /></>,
  sunrise: <path d="M9 44h46M17 44a15 15 0 0 1 30 0M32 12v9M12 24l6 6m34-6-6 6M19 51h26" />,
  pencil: <path d="M30 29q10-9 15 1 13-9 11 8-5 18-15 12-8 6-13-6M44 30q-1-10 7-13M9 45l3-12L35 10l8 8-23 23Zm3-12 8 8m10-26 8 8" />,
  wreath: <path d="M14 56V8h36v48zm23-12h5M37 26a5 5 0 1 1-10 0 5 5 0 1 1 10 0Z" />,
  dove: <path d="M5 37q13-3 14-11 14 11 19 2-6-5-7-16 11 1 17 12 3-5 11-1l-5 6q-9 19-30 13l-8 5-3-5Zm38 4 15 12m-4-10v7m-7 0h7" />,
  children: <><circle cx="19" cy="21" r="7" /><circle cx="45" cy="23" r="6" /><path d="M9 50V37q10-10 20 0v13M37 50V38q8-8 16 0v12M25 41l13-1" /></>,
  town: <path d="M32 5v17m-8-9h16M5 51h54m-50 0V38l10-7 10 7v13m1 0V30l8-8 8 8v21m0-10 7-6 6 6v10M16 51v-8h6v8" />,
  tool: <path d="M13 47 43 17m-30 8 26 26M8 24l6-6 6 6-6 6zm3 27 6-6m27-31 7 7m-9 30-6 6" />,
  padlock: <path d="M20 31V20a12 12 0 0 1 24 0v11M13 35q4-11 19-2 15-9 19 2 7 11-19 24-26-13-19-24Zm19 7v7" />,
};

export function LetteringAccent({ id, inside = false }: { id: string; inside?: boolean }) {
  const preset = letteringPresets[id];
  const accent = preset?.accent;
  if (!accent) return null;
  return <span className="lettering-accent" data-lettering-id={id} data-accent={accent} data-layout={preset.layout}
    data-inside={inside || undefined} aria-hidden="true">
    {Object.hasOwn(lineAccents, accent) ? <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round">{lineAccents[accent as keyof typeof lineAccents]}</svg>
      : accent === "divider" ? <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="5" y="28" width="54" height="8" rx="4" /><path d="M10 32h30" strokeWidth="4" />
      </svg> : <ElementArtwork type={accent as PanelElement["style"]} />}
  </span>;
}
