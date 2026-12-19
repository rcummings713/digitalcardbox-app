import { useLayoutEffect, useRef } from "react";
import type { Envelope } from "../modules/design/folded-card";
import { contrastRatio } from "../modules/design/contrast";
import { ElementArtwork } from "./ElementArtwork";

function fitAddress(line: HTMLElement, minimumScale: number, lines: number) {
  line.style.removeProperty("font-size");
  line.style.whiteSpace = "nowrap";
  const fullSize = Number.parseFloat(getComputedStyle(line).fontSize);
  if (!fullSize || !line.clientWidth || line.scrollWidth <= line.clientWidth) return;

  const singleLineSize = fullSize * line.clientWidth / line.scrollWidth;
  const minimum = fullSize * minimumScale;
  if (singleLineSize >= minimum || lines === 1) {
    line.style.fontSize = `${singleLineSize * .98}px`;
    return;
  }

  line.style.whiteSpace = "normal";
  const fits = (size: number) => {
    line.style.fontSize = `${size}px`;
    return line.scrollWidth <= line.clientWidth && line.scrollHeight <= Math.ceil(size * 1.12 * lines) + 1;
  };
  if (fits(minimum)) return;

  // Older cards may contain longer addresses. Measure the actual text without
  // inserting breaks within names or discarding any characters.
  let low = 0;
  let high = minimum;
  while (high - low > .1) {
    const size = (low + high) / 2;
    if (fits(size)) low = size;
    else high = size;
  }
  fits(low);
}

export function EnvelopeFace({ envelope, recipient, sender, preview = false }: {
  envelope: Envelope;
  recipient?: string;
  sender?: string;
  preview?: boolean;
}) {
  const address = useRef<HTMLSpanElement>(null);
  const from = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const line = address.current;
    const face = line?.closest(".viewer-envelope");
    if (!line || !face) return;
    let active = true;
    const fit = () => {
      if (!active) return;
      fitAddress(line, .6, 2);
      if (from.current) fitAddress(from.current, 0, 1);
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(face);
    void document.fonts.ready.then(fit);
    document.fonts.addEventListener("loadingdone", fit);
    return () => {
      active = false;
      observer.disconnect();
      document.fonts.removeEventListener("loadingdone", fit);
    };
  }, [recipient, sender]);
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
      <span ref={address} className="viewer-envelope-address">For {recipient?.trim() || "you"}</span>
      {sender && <span ref={from} className="viewer-envelope-from">From {sender}</span>}
      {preview && <strong className="viewer-open-prompt">Tap to open</strong>}
    </span>
  </>;
}
