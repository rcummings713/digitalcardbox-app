import { templates, type TemplateId } from "../modules/media/catalog";
import { illustratedGreeting } from "../modules/media/greeting-illustrations";

const flourishes = {
  stem: "M2 25Q2 8 26 3M9 15Q7 7 15 5M14 11Q21 15 26 8M5 21Q13 25 20 16",
  bloom: "M14 12C0 3 0 22 14 16C3 30 25 30 17 16C31 22 32 4 17 12C24-2 8-2 14 12ZM4 24Q11 20 14 14",
  ribbon: "M14 13C-5-4-3 24 14 13C34-6 38 24 14 13ZM12 15L7 29M17 15L26 25",
  rays: "M8 22Q12 18 21 16M13 12l8-8M22 15l6-6M4 14l5-8M20 25l10-4",
  scallop: "M3 25Q2 13 9 12Q7 4 15 7Q18 0 24 5Q28 1 31 3",
  ruled: "M3 29V4H28M8 24V9H24M13 18V14H20",
  wave: "M1 22Q7 12 14 17T29 9M1 27Q7 18 14 23T29 15",
};

export function CardInteriorArt({ template, right, paper }: { template: TemplateId; right: boolean; paper: string }) {
  const item = templates.find(entry => entry.id === template);
  const key = item && "key" in item ? item.key : template;
  const recipe = item && "composition" in item ? item.composition : "";
  const decorative = /confetti|disco|sunshine/.test(key) ? "rays"
    : /bow|ribbon|silk/.test(key) ? "ribbon"
    : /coast|ocean|water/.test(key) ? "wave"
    : /garden|leaf|botan|olive|meadow|fern/.test(key) ? "stem"
    : /flower|rose|garden|flor|bloom/.test(key) || recipe === "floral" ? "bloom"
    : recipe === "illustrated" ? "scallop" : "ruled";
  const scene = key.endsWith("-scene") ? illustratedGreeting(key.slice(0, -6), paper) : "";
  const tilt = [...key].reduce((sum, character) => sum + character.charCodeAt(0), 0) % 13 - 6;
  return <div className="card-interior-art" data-face={right ? "insideRight" : "insideLeft"} aria-hidden="true">
    <svg viewBox="0 0 400 560" className="card-interior-drawing" fill="none" stroke="currentColor" strokeLinecap="round">
      {!scene && <rect x="24" y="24" width="352" height="512" rx="2" strokeWidth=".8" opacity=".42" />}
      <g transform={right ? "translate(24 24)" : "translate(24 24) scale(1.45)"}>
        <path d={flourishes[decorative]} transform={`rotate(${tilt} 15 15)`} strokeWidth="1.5" />
      </g>
      <g transform={right ? "translate(376 536) rotate(180)" : "translate(376 536) rotate(180) scale(1.65)"}>
        <path d={flourishes[decorative]} transform={`rotate(${tilt} 15 15)`} strokeWidth="1.1" />
      </g>
    </svg>
    {scene && !right && <img className="card-interior-scene"
      src={`data:image/svg+xml,${encodeURIComponent(scene)}`} alt="" />}
  </div>;
}
