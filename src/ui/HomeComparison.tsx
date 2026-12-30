import { useRef, useState } from "react";
import { publishedCards, usePublishedCatalog } from "./editorTemplates";
import { DesignCanvas } from "./DesignEditor";

function ComparisonArtwork({ panel, keepsake }: {
  panel: "before" | "after"; keepsake?: import("../modules/design/contracts").DesignDocument;
}) {
  return panel === "before" ? (
    <img src="/images/paper-card-box.webp" loading="lazy" width="496" height="530" alt="A box full of greeting card envelopes" />
  ) : (
    <span className="comparison-digital-preview">
      <strong>Digital Card Box</strong>
      <span>Maya &amp; Alex · 12 cards</span>
      {keepsake && <DesignCanvas face="front" still value={keepsake} />}
    </span>
  );
}

export function HomeComparison() {
  const [panel, setPanel] = useState<"before" | "after">("after");
  const dialog = useRef<HTMLDialogElement>(null);
  const { catalog } = usePublishedCatalog();
  const keepsake = publishedCards(catalog.editions, "Wedding", /rings/i)[0]?.design;
  return (
    <div className="before-after-art home-comparison" data-panel={panel}>
      <div className="comparison-switch" role="group" aria-label="Compare physical and digital cards">
        <button type="button" aria-pressed={panel === "before"} onClick={() => setPanel("before")}>Before</button>
        <button type="button" aria-pressed={panel === "after"} onClick={() => setPanel("after")}>After</button>
      </div>
      <div className="comparison-feature">
        <ComparisonArtwork panel={panel} keepsake={keepsake} />
        <button type="button" className="secondary" aria-label="View the card-box comparison at full size" onClick={() => dialog.current?.showModal()}>
          View larger
        </button>
      </div>
      <p className="comparison-reading-copy" aria-live="polite">
        {panel === "before" ? "Boxes to carry. Shelves to fill." : "Your cards and memories, beautifully together."}
      </p>
      <dialog ref={dialog} className="image-lightbox audit-comparison-dialog" aria-label="The card-box comparison"
        onClick={event => { if (event.target === dialog.current) dialog.current?.close(); }}>
        <button type="button" className="secondary close-image" autoFocus onClick={() => dialog.current?.close()}>Close image</button>
        <div className="audit-product-split">
          <ComparisonArtwork panel="before" />
          <ComparisonArtwork panel="after" keepsake={keepsake} />
        </div>
      </dialog>
    </div>
  );
}
