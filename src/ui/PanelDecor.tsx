import type { CSSProperties } from "react";
import type { DesignMotion } from "../modules/design/contracts";
import type { CardPanel, PanelElement } from "../modules/design/folded-card";
import { DesignLayer } from "./DesignLayer";
import { ElementArtwork } from "./ElementArtwork";

export type DecorationEditing = {
  selection: string;
  select: (id: string) => void;
  change: (element: PanelElement) => void;
};

export function PanelDecor({ panel, editing, motion }: {
  panel?: CardPanel;
  editing?: DecorationEditing;
  motion?: (effect: DesignMotion | undefined, index: number, id: string) => CSSProperties;
}) {
  if (!panel) return null;
  return <>
    <div className="panel-decor" data-paper={panel.paper} aria-hidden="true" />
    {panel.elements.filter(element => !element.hidden).map((element, index) => {
      const style = {
        left: `${element.x}%`, top: `${element.y}%`, width: `${element.width}%`, height: `${element.height}%`,
        opacity: element.opacity, zIndex: element.order ?? 12 + index, transform: `rotate(${element.rotation}deg)`,
        color: element.color, "--element-stroke": `${element.stroke}px`,
        ...motion?.(element.motion, index, element.id),
      } as CSSProperties;
      const art = <ElementArtwork type={element.style} weight={element.stroke} />;
      return editing ? <DesignLayer key={element.id} className="canvas-panel-artwork panel-artwork" decoration={element.style} style={style}
        geometry={element} label={element.style + " element"} locked={element.locked} selected={editing.selection === element.id}
        onSelect={() => editing.select(element.id)} onChange={geometry => editing.change({ ...element, ...geometry, rotation: geometry.rotation ?? 0 })}>{art}</DesignLayer>
        : <span key={element.id} className="canvas-panel-artwork panel-artwork" data-decoration={element.style} style={style}>{art}</span>;
    })}
  </>;
}
