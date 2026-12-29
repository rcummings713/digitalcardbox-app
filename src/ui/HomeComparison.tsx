import { useRef, useState } from "react";
import { cardDesignWithNote, createDesign } from "../modules/design/contracts";
import { DesignCanvas } from "./DesignEditor";

const keepsake = cardDesignWithNote(createDesign("card", "Wedding", "studio-rosewater-v1"),
  "Here’s to a lifetime of shared adventures.");

function ComparisonArtwork({ panel }: { panel: "before" | "after" }) {
  return panel === "before" ? (
    <img src="/images/paper-card-box.webp" loading="lazy" width="496" height="530" alt="A box full of greeting card envelopes" />
  ) : (
    <span className="comparison-digital-preview">
      <strong>Digital Card Box</strong>
      <span>Maya &amp; Alex · 12 cards</span>
      <DesignCanvas face="front" value={keepsake} />
    </span>
  );
}

export function HomeComparison() {
  const [panel, setPanel] = useState<"before" | "after">("after");
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <div className="before-after-art home-comparison" data-panel={panel}>
      <div className="comparison-switch" role="group" aria-label="Compare physical and digital cards">
        <button type="button" aria-pressed={panel === "before"} onClick={() => setPanel("before")}>Before</button>
        <button type="button" aria-pressed={panel === "after"} onClick={() => setPanel("after")}>After</button>
      </div>
      <div className="comparison-feature">
        <ComparisonArtwork panel={panel} />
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
          <ComparisonArtwork panel="after" />
        </div>
      </dialog>
    </div>
  );
}
