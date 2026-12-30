import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { signArtwork, type SignArtwork } from "./sign-artwork";
import { SymbolIcon as Icon } from "./HomeArtwork";

function useSignImage(sign: SignArtwork) {
  const [result, setResult] = useState<{ sign: SignArtwork; src: string }>();
  useEffect(() => {
    let active = true;
    let src = "";
    const frame = requestAnimationFrame(async () => {
      try {
        const canvas = await signArtwork(sign);
        if (!active) return;
        const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve));
        if (!active || !blob) throw Error("PNG unavailable");
        src = URL.createObjectURL(blob);
        const image = new Image();
        image.src = src;
        await image.decode();
        if (active) setResult({ sign, src });
      } catch {
        if (active) setResult({ sign, src: "" });
      }
    });
    return () => {
      active = false;
      cancelAnimationFrame(frame);
      if (src) URL.revokeObjectURL(src);
    };
  }, [sign]);
  // Never offer a previous event or an earlier edit while the new image renders.
  return result?.sign === sign ? result.src : undefined;
}

export function TableSign({ sign, label }: { sign: SignArtwork; label: string }) {
  const src = useSignImage(sign);
  const { width, height } = sign;
  const plain = width === height;
  const filename = plain ? "TheDigitalCardBox-event-QR.png" : "TheDigitalCardBox-event-sign.png";
  const download = plain ? "Download QR code" : "Download sign";
  return <>
    <article className="designed-sign" style={{ aspectRatio: width / height, background: plain ? "white" : sign.theme }}>
      {src ? <a className="qr-panel" href={src} download={filename} title={download}>
        <img src={src} alt={label} />
      </a> : <p role="status">{src === "" ? "QR could not load. Use the guest link instead." : "Preparing your QR code…"}</p>}
      {!plain && <span className="sr-only">{[sign.heading, sign.title, sign.details, sign.message, sign.methods, sign.footer].filter(Boolean).join(" · ")}</span>}
    </article>
    <div className="sign-actions">
      <button className="secondary" type="button" disabled={!src} onClick={() => window.print()}>
        <Icon name="print" />{plain ? "Print QR code" : "Print sign"}
      </button>
      {src && <a className="secondary" href={src} download={filename}>{download}</a>}
    </div>
    {src && createPortal(<div className="qr-print-sheet" aria-hidden="true">
      <style>{`@media print { @page { size: ${width}in ${height}in; margin: 0 } }`}</style>
      <img src={src} alt="" style={{ width: width + "in", height: height + "in" }} />
    </div>, document.body)}
  </>;
}
