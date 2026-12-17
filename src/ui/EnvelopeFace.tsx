import type { Envelope } from "../modules/design/folded-card";
import { contrastRatio } from "../modules/design/contrast";
import { ElementArtwork } from "./ElementArtwork";

export function EnvelopeFace({ envelope, recipient, sender, preview = false }: {
  envelope: Envelope;
  recipient?: string;
  sender?: string;
  preview?: boolean;
}) {
  const ink = envelope.color ? (contrastRatio("#28221f", envelope.color) >= 4.5 ? "#28221f" : "#fff8ec") : undefined;
  return <>
    <span className="viewer-envelope-flap" aria-hidden="true" />
    {envelope.stamp !== "none" && <span className="viewer-envelope-stamp" style={{ color: ink }} aria-hidden="true">
      <ElementArtwork type={envelope.stamp || "stamp"} />
    </span>}
    {envelope.seal !== "none" && <span className="viewer-envelope-seal" data-seal={envelope.seal} aria-hidden="true">
      <ElementArtwork type={envelope.seal === "wax" ? "seal" : envelope.seal} />
    </span>}
    {envelope.postmark && <span className="viewer-envelope-postmark" aria-hidden="true">✦</span>}
    <span className="viewer-envelope-addresses" style={{ color: ink }}>
      <span className="viewer-envelope-address">For {recipient?.trim() || "you"}</span>
    {sender && <span className="viewer-envelope-from">From {sender}</span>}
      {preview && <strong className="viewer-open-prompt">Tap to open</strong>}
    </span>
  </>;
}
