import { TemplateArt } from "./TemplateArt";
import { palettes } from "../modules/design/contracts";
import type { DesignDocument } from "../modules/design/contracts";
import { templates } from "../modules/media/catalog";
import type { PanelElement } from "../modules/design/folded-card";
import { ElementArtwork } from "./ElementArtwork";

export function cardFront(design: DesignDocument): DesignDocument {
  const blocks = design.blocks.filter(block => !["message", "signature"].includes(block.id));
  if (design.template === "blank" && !blocks.length && !design.images?.length && !design.pages?.front.elements.length) {
    blocks.push({ id: "cover-greeting", label: "Cover greeting", text: "For you", x: 13, y: 40,
      width: 74, height: 18, size: 32, align: "center", font: "script" });
  }
  return { ...design, blocks };
}

export function cardSuite(design: DesignDocument): { motif: PanelElement["style"]; sentiment: string } {
  const template = templates.find(item => item.id === design.template);
  const category = template?.category || design.occasion;
  const context = design.template === "blank" ? design.occasion : category;
  if (/wedding|engagement|bridal|anniversary/i.test(context)) {
    const detail = template?.motif || "";
    const motif = /rose|peony|citrus|garden|hydrangea|flor|orchid|botan|bouquet/i.test(detail) ? "botanical"
      : /ribbon|bow/i.test(detail) ? "ribbon" : /black-tie|champagne/i.test(detail) ? "stars" : "rings";
    return { motif, sentiment: "To a lifetime of little joys, together." };
  }
  if (/baby|baptism/i.test(context)) return { motif: "stars", sentiment: "A little life, a whole world of love." };
  if (/birthday|celebration|quince|sweet/i.test(context) && !/life/i.test(context)) return { motif: "candle", sentiment: "Here’s to a day as wonderful as you." };
  if (/graduation|promotion/i.test(context)) return { motif: "graduation", sentiment: "Here’s to how far you’ve come and all that comes next." };
  if (/remembrance|sympathy|wake|celebration of life/i.test(context)) return { motif: "botanical", sentiment: "Holding you close in thought." };
  return { motif: "botanical", sentiment: "Thinking of you and sending a little love." };
}

export function SuiteMotif({ design, artUrl }: { design: DesignDocument; artUrl?: string }) {
  const { paper, ink, accent } = palettes[design.palette];
  return <span className="card-suite-motif" aria-hidden="true">
    {artUrl ? <img src={artUrl} alt="" />
      : design.template !== "blank" ? <TemplateArt id={design.template} paper={paper} ink={ink} accent={accent} />
      : <ElementArtwork type={cardSuite(design).motif} />}
  </span>;
}

export function CardColophon({ design, sentAt }: { design?: DesignDocument; sentAt?: string }) {
  const template = templates.find(template => template.id === design?.template);
  return <div className="card-viewer-credit">
    <svg width="36" height="36" viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeWidth="1.35" aria-hidden="true">
      <path d="M7 16h22v13H7zm0 0 11 7 11-7M12 15V7h12v8m-9-5h6m-6 2h4" strokeLinejoin="round" />
    </svg>
    <strong>TheDigitalCardBox</strong>
    {template && "credit" in template && <span>{template.credit}</span>}
    {sentAt && <time dateTime={sentAt}>{new Date(sentAt).toLocaleDateString(undefined, { dateStyle: "medium" })}</time>}
  </div>;
}
