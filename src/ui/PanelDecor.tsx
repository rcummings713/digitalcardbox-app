import type { CSSProperties } from "react";
import { designPhotos } from "../modules/design/contracts";
import type { CardPanel, PanelElement } from "../modules/design/folded-card";

const art: Partial<Record<PanelElement["style"], string>> = {
  botanical: "❦", balloons: "❍ ◌", rings: "◯◯", stars: "✦", graduation: "▰", candle: "✧",
  seal: "✦", ribbon: "⋈", stamp: "✉", confetti: "✧ · ✦",
};

export function PanelDecor({ panel }: { panel?: CardPanel }) {
  if (!panel) return null;
  return <div className="panel-decor" data-paper={panel.paper} aria-hidden="true">
    {panel.elements.map(element => {
      const photo = designPhotos[element.style as keyof typeof designPhotos];
      const style = {
        left: `${element.x}%`, top: `${element.y}%`,
        width: `${element.width}%`, height: `${element.height}%`,
        opacity: element.opacity, transform: `rotate(${element.rotation}deg)`,
        color: element.color, "--element-stroke": `${element.stroke}px`,
      } as CSSProperties;
      return <span key={element.id} data-decoration={element.style} style={style}>
        {photo ? <img src={photo.url} alt="" /> : art[element.style]}
      </span>;
    })}
  </div>;
}
