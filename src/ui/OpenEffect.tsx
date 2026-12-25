import { useEffect, useRef } from "react";
import type { CSSProperties } from "react";

const effects = [
  [/snow/i, "snow", "❄"], [/firework|spark/i, "burst", "✦"], [/candl|light|glow|stamp/i, "glow", "✦"],
  [/heart/i, "float", "♥"], [/petal|bloom|flower|leaves/i, "fall", "❋"],
  [/lantern|steam|balloon|caps|rise/i, "float", "✧"], [/./, "fall", "·"],
] as const;

export function OpenEffect({ description }: { description: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const effect = effects.find(([pattern]) => pattern.test(description));
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const visibility = () => { node.dataset.paused = String(document.hidden); };
    document.addEventListener("visibilitychange", visibility);
    visibility();
    return () => document.removeEventListener("visibilitychange", visibility);
  }, []);
  if (!effect || /^none$/i.test(description)) return null;
  const [, motion, symbol] = effect;
  return <div className="card-open-effect" ref={ref} data-effect={motion} aria-hidden="true">
    {Array.from({ length: motion === "glow" ? 7 : 20 }, (_, index) =>
      <span key={index} style={{
        "--sprite-x": `${12 + (index * 23) % 76}%`,
        "--sprite-y": `${16 + (index * 17) % 64}%`,
        "--sprite-delay": `${index % 8 * 55}ms`,
        "--sprite-drift": `${(index * 13) % 50 - 25}px`,
      } as CSSProperties}>{symbol}</span>)}
  </div>;
}

export type PopUpLayer = { src: string; depth: number; anchor: "fold" | "base" };

export function PopUpLayers({ layers, open }: { layers: readonly PopUpLayer[]; open: boolean }) {
  if (layers.length < 2 || layers.length > 4) return null;
  return <div className="card-popup" data-open={open} aria-hidden="true">
    {layers.map(({src, depth, anchor}, index) => <img alt="" key={index} src={src} data-anchor={anchor}
      style={{
        "--layer-depth": Math.min(.6, Math.max(.15, depth)),
        "--layer-delay": `${index * 80}ms`,
      } as CSSProperties} />)}
  </div>;
}
