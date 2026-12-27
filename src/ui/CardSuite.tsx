import type { DesignDocument } from "../modules/design/contracts";
import { templates } from "../modules/media/catalog";
import type { PanelElement } from "../modules/design/folded-card";
import { useEdition } from "./EditionArt";
import { ElementArtwork } from "./ElementArtwork";
import { SiteBrand } from "./HomeArtwork";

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

export function SuiteMotif({ design }: { design: DesignDocument }) {
  if (design.template === "studio-rosewater-v1") {
    return <span className="card-suite-corners" aria-hidden="true">
      <img src="/templates/inside/rosewater-peony.svg" alt="" />
      <img src="/templates/inside/rosewater-peony.svg" alt="" />
    </span>;
  }
  return <span className="card-suite-motif" aria-hidden="true">
    <ElementArtwork type={cardSuite(design).motif} />
  </span>;
}

export function CardColophon({ design, sentAt, linkHome }: { design?: DesignDocument; sentAt?: string; linkHome?: boolean }) {
  const template = templates.find(template => template.id === design?.template);
  const edition=useEdition(design?.edition);
  return <div className="card-viewer-credit">
    {linkHome ? <a className="card-colophon-brand" href="/" aria-label="TheDigitalCardBox home"><SiteBrand /></a>
      : <span className="card-colophon-brand"><SiteBrand /></span>}
    {template && "credit" in template && <span>{template.credit}</span>}
    {edition?.credit && <span>{edition.credit}</span>}
    {sentAt && <time dateTime={sentAt}>{new Date(sentAt).toLocaleDateString(undefined, { dateStyle: "medium" })}</time>}
  </div>;
}
