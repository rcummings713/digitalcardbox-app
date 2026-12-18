import { contrastRatio } from "../modules/design/contrast";
import { picturePosition } from "../modules/media/scene-collection";
import type { SceneFrame } from "../modules/media/scene-collection";
import "./scene-art.css";

const cornerPaths: Record<SceneFrame, string> = {
  deco: "M0 52V0H52M6 40V6H40M12 31V12H31M0 0L25 25M0 12L16 28M12 0L28 16",
  arch: "M0 44Q0 0 44 0M0 22Q0 0 22 0M0 0Q18 0 0 18ZM3 3L15 15",
  cameo: "M0 41C0 9 36 19 28 5C24-3 11 6 22 9M41 0C9 0 19 36 5 28C-3 24 6 11 9 22M0 0Q16 0 0 16Z",
  seal: "M0 48V15H30V0H0V30H15V0H48M21 21H27V27H21Z",
  ticket: "M0 26V0H26M9 20V9H20",
  stamp: "M0 36V0H36M0 12L12 0M0 22L22 0M0 32L32 0",
  tide: "M0 32Q1 9 17 12T34 0M0 40Q4 15 18 18T42 0M0 0Q14 0 0 14Z",
  alpine: "M0 32V0H32M8 24L16 9L24 24ZM14 23L23 15L30 23",
  film: "M0 25V0H25M6 6H11V11H6Z",
  folio: "M0 36V0H36M6 10V6H10",
};

export function SceneArt({ medium, focus, ink, frame, src, card, saveDate, eager }: {
  medium: "legacy" | "photo" | "print" | "paper" | "press"; focus: number; ink: string;
  frame: SceneFrame; src: string; card: boolean; saveDate: boolean; eager: boolean;
}) {
  const photo = medium === "photo";
  const position = photo || medium === "press" ? "full" : medium === "print" ? "top" : picturePosition(frame, card ? "card" : "invitation", saveDate);
  const stars = ["deco", "arch", "ticket", "film"].includes(frame);
  return <span aria-hidden="true" className="scene-mount" data-frame={frame} data-position={position}
    data-medium={medium} data-light={photo && contrastRatio(ink, "#000000") < 4.5 || undefined}>
    <span className="scene-window">
      <span className="scene-print">
        <img style={photo ? { objectPosition: `${focus}% center` } : undefined} src={src} width="504" height="333" decoding="async" loading={eager ? "eager" : "lazy"} alt="" />
        {photo && <span className="photo-shade" />}
        {stars && !photo && <span className="scene-lustre" />}
        <span className="scene-wing" /><span className="scene-wing scene-right" />
      </span>
    </span>
    {medium === "legacy" && <svg className="scene-trim" viewBox="0 0 400 560" preserveAspectRatio="none" fill="none" stroke="currentColor">
      <rect x="13" y="13" width="374" height="534" opacity=".75" strokeWidth="1.2"
        strokeDasharray={frame === "stamp" ? "1 6" : undefined} strokeLinecap="round" />
      {["translate(17 17)", "translate(383 17) scale(-1 1)", "translate(17 543) scale(1 -1)", "translate(383 543) scale(-1)"].map(transform =>
        <path transform={transform} key={transform} d={cornerPaths[frame]} strokeWidth="1.45" />)}
      {card && <g transform={`translate(200 ${position === "top" ? 504 : 56})`}>
        <path d="M-72 0H-18M18 0H72" />
        {stars ? <path fill="currentColor" d="M0-12Q1 0 12 0Q1 0 0 12Q-1 0-12 0Q-1 0 0-12Z" /> :
          <path d="M-27 0C-8-1-4-13 0-8C7 1-16 12-14 3C-10-7 12 10 14 3C16-6-6-1 0 7Q5 12 10 6L27 0" />}
      </g>}
    </svg>}
  </span>;
}
