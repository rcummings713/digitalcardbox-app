import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { TemplateArt } from "./TemplateArt";
import { palettes } from "../modules/design/contracts";
import { formatDate, type Occasion } from "./model";

const formats = [
  { name: "5 × 7 table card", width: 5, height: 7, style: "botanical" },
  { name: "8 × 10 welcome sign", width: 8, height: 10, style: "celebration" },
  { name: "4 × 6 place card", width: 4, height: 6, style: "quiet" },
  { name: "Invitation insert", width: 3.5, height: 5, style: "botanical" },
];

export function TableSign({ event, url }: { event: Occasion; url: string }) {
  const modal = useRef<HTMLDialogElement>(null);
  const [choice, setChoice] = useState(0);
  const [showPrice, setShowPrice] = useState(true);
  const [qr, setQr] = useState("");
  useEffect(() => {
    let active = true;
    void QRCode.toDataURL(url, { width: 720, margin: 4, errorCorrectionLevel: "M" })
      .then(value => { if (active) setQr(value); })
      .catch(() => { if (active) setQr(""); });
    return () => { active = false; };
  }, [url]);
  const format = formats[choice]!;
  const palette = event.invitation ? palettes[event.invitation.palette] : null;
  return (
    <>
      <button type="button" className="secondary" onClick={() => modal.current?.showModal()}>Print a table sign</button>
      <dialog className="table-sign-dialog" ref={modal} aria-label="Print a table sign">
        <form method="dialog" className="table-sign-controls">
          <button className="secondary" autoFocus>Close</button>
        </form>
        <div className="table-sign-controls">
          <label htmlFor="table-sign-format">Sign size</label>
          <select id="table-sign-format" value={choice} onChange={e => setChoice(Number(e.target.value))}>
            {formats.map((item, index) => <option key={item.name} value={index}>{item.name}</option>)}
          </select>
          <label className="table-price-option"><input type="checkbox" checked={showPrice} onChange={e => setShowPrice(e.target.checked)} /> Include the $2.99 card price</label>
          <button type="button" className="primary" disabled={!qr} onClick={() => window.print()}>Print or save PDF</button>
          <p>Use actual size and turn off browser headers and footers. The page includes a ⅛-inch border for trimming.</p>
        </div>
        <style>{`@media print { @page { size: ${format.width + .25}in ${format.height + .25}in; margin: 0 } }`}</style>
        <article className={`table-sign table-sign-${format.style}`} style={{ aspectRatio: `${format.width + .25} / ${format.height + .25}`, ...(palette ? { backgroundColor: palette.paper, color: palette.ink, borderColor: palette.accent } : {}) }}>
          {event.invitation && palette && event.invitation.template !== "blank" &&
            <div className="table-sign-art" aria-hidden="true"><TemplateArt id={event.invitation.template}
              paper={palette.paper} ink={palette.ink} accent={palette.accent} /></div>}
          <p>{formatDate(event.date)}</p>
          <h2>{event.hosts || event.title}</h2>
          {qr && <img src={qr} alt="QR code that opens the private event card box" width={720} height={720} />}
          <p>Scan to write a card</p>
          {showPrice && <p>Cards are $2.99 each</p>}
        </article>
      </dialog>
    </>
  );
}
