import { envelopeRecipientLimit, envelopeLiners, envelopeSeals, envelopeStamps } from "../modules/design/folded-card";
import type { Envelope, PanelElement } from "../modules/design/folded-card";
import { useId } from "react";
import { ElementArtwork } from "./ElementArtwork";
import { FieldLimit } from "./FieldLimit";

const names: Record<string, string> = { wax: "Wax seal", none: "None", midnight: "Midnight stars", silver: "Blue and silver", gold: "Gold" };
const nameOf = (value: string) => names[value] || value[0].toUpperCase() + value.slice(1);

export function EnvelopeOptions({ tool, value, recipient, colors, onChange }: {
  tool: string;
  value: Envelope;
  recipient?: string;
  colors: { paper: string; accent: string };
  onChange: (patch: Partial<Envelope>) => void;
}) {
  const addressId = useId();
  return <div className="envelope-options">
    {tool === "To" && <div>
      <label htmlFor={addressId}>To</label>
      <input id={addressId} type="text" maxLength={envelopeRecipientLimit} placeholder="Recipient’s name" aria-describedby={addressId + "-limit"}
        value={value.to ?? recipient ?? ""} onChange={event => onChange({ to: event.target.value })} />
      <FieldLimit id={addressId + "-limit"} value={value.to ?? recipient ?? ""} limit={envelopeRecipientLimit} />
    </div>}
    {([
      ["color", "Envelope color", colors.paper],
      ["backdrop", "Backdrop color", colors.paper],
      ["sealColor", "Seal color", colors.accent],
    ] as const).filter(([key]) => tool === (key === "sealColor" ? "Seal" : "Colors")).map(([key, label, fallback]) => (
      <fieldset key={key}>
        <legend>{label}</legend>
        <div className="envelope-swatches">
          {(key === "sealColor" ? [["Wine", "#8f3848"], ["Copper", "#a76545"], ["Forest", "#36574b"], ["Plum", "#62485e"]] : [["White", "#ffffff"], ["Blush", "#f9e7e4"], ["Sage", "#dce8d8"], ["Cream", "#fff4df"]]).map(([name, hex]) => (
            <button key={hex} type="button" className="secondary" aria-pressed={(value[key] || fallback) === hex}
              aria-label={label + ", " + name} title={name} onClick={() => onChange({ [key]: hex })}>
              <span aria-hidden="true" style={{ background: hex }} />
            </button>
          ))}
          <input type="color" aria-label={"Custom " + label.toLowerCase()} title={"Custom " + label.toLowerCase()}
            value={value[key] || fallback} onChange={event => onChange({ [key]: event.target.value })} />
        </div>
      </fieldset>
    ))}
    {([
      ["liner", "Liner", envelopeLiners],
      ["seal", "Seal", envelopeSeals],
      ["stamp", "Stamp", envelopeStamps],
    ] as const).filter(([, label]) => label === tool).map(([key, label, choices]) => (
      <fieldset key={key}>
        <legend>{label}</legend>
        <div className="envelope-option-grid">
          {choices.map(choice => <button type="button" key={choice} className="secondary"
            aria-pressed={(value[key] || "stamp") === choice} onClick={() => onChange({ [key]: choice })}>
            {key === "liner" ? <span className="liner-sample" data-liner={choice} aria-hidden="true" />
              : choice === "none" ? <span aria-hidden="true">−</span>
                : <span aria-hidden="true"><ElementArtwork type={(choice === "wax" ? "seal" : choice) as PanelElement["style"] | "snowflake"} /></span>}
            {nameOf(choice)}
          </button>)}
        </div>
      </fieldset>
    ))}
    {tool === "Stamp" && <label className="check"><input type="checkbox" checked={!!value.postmark}
      onChange={event => onChange({ postmark: event.target.checked })} /> Postmark</label>}
  </div>;
}
