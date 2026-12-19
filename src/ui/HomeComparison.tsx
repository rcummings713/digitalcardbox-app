import { createDesign } from "../modules/design/contracts";
import { DesignCanvas } from "./DesignEditor";

const vaultTemplates = ["scene-card-rosewater-v2", "studio-porcelain-v1", "studio-ribbon-v1", "studio-black-tie-v1"] as const;

export function HomeComparison() {
  return <div className="home-comparison">
    {/* TODO: Replace with a matched shoot at 1200 × 1500 in
        public/images/compare-before.webp and public/images/compare-after.webp. */}
    <figure>
      <div className="comparison-frame">
        <img src="/images/paper-card-box.webp" loading="lazy" width="496" height="530" alt="A box full of greeting card envelopes" />
      </div>
      <figcaption>Before: boxes to carry, shelves to fill.</figcaption>
    </figure>
    <figure>
      <div className="comparison-frame comparison-vault">
        <div className="comparison-phone">
          <strong>Card Vault</strong>
          <span>Maya &amp; Alex · 12 cards</span>
          <div className="comparison-vault-grid" aria-hidden="true" inert>
            {vaultTemplates.map(template => <DesignCanvas key={template} face="front" value={createDesign("card", "Wedding", template)} still />)}
          </div>
        </div>
      </div>
      <figcaption>After: every card in one private place.</figcaption>
    </figure>
  </div>;
}
