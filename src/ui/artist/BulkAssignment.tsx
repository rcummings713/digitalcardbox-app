import { useState } from "react";
import { collections, type Collection } from "../../modules/design/artist";

type Summary = {
  count: number;
  originals: number;
  designs: number;
  templateIds: number;
  existing: number;
  assigned: number;
  other: number;
  locked: number;
  preview?: string;
};

export function BulkAssignment({ email, scopes, submit, dismiss, complete }: {
  email: string;
  scopes: Collection[];
  submit: (scopes: Collection[], preview?: string) => Promise<Summary>;
  dismiss: () => void;
  complete: (count: number) => void;
}) {
  const [selected, setSelected] = useState(scopes);
  const [plan, setPlan] = useState<Summary>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run() {
    setBusy(true);
    setError("");
    try {
      const result = await submit(selected, plan?.preview);
      if (plan) complete(result.count);
      else setPlan(result);
    } catch (e) {
      setError((e as Error).message);
      setPlan(undefined);
    } finally {
      setBusy(false);
    }
  }
  return <section className="ds-bulk" aria-label="Bulk assignment">
    <h2>Assign templates to {email}</h2>
    <p>Choose collections to share with this artist. They can edit drafts and submit them for your review.</p>
    <fieldset disabled={busy}>
      <legend>Collections</legend>
      <div className="ds-inline">
        {scopes.map(kind => <label key={kind} className="ds-check">
          <input type="checkbox" checked={selected.includes(kind)} onChange={e => {
            setPlan(undefined);
            setError("");
            setSelected(e.target.checked ? [...selected, kind] : selected.filter(k => k !== kind));
          }} />{collections[kind]}
        </label>)}
      </div>
    </fieldset>
    {plan && <div className="ds-bulk-summary" role="status">
      <strong>{plan.count} {plan.count === 1 ? "listing" : "listings"} available</strong>
      <p>{plan.designs} distinct {plan.designs === 1 ? "design" : "designs"} · {plan.templateIds} template {plan.templateIds === 1 ? "ID" : "IDs"}</p>
      <p>Matching originals share one design count. Each format has its own editable listing. Pages and layers stay together.</p>
      <p>{plan.originals} {plan.originals === 1 ? "original" : "originals"} will become editable drafts. The artist will also receive {plan.existing} existing {plan.existing === 1 ? "project" : "projects"}, including source and rights notes.</p>
      <p>Skipped {plan.assigned} already assigned to this artist, {plan.other} assigned to someone else and {plan.locked} archived or in review.</p>
      <p>Live designs stay unchanged. New additions need a separate assignment.</p>
    </div>}
    {error && <p role="alert">{error}</p>}
    <div className="ds-inline">
      <button type="button" className="ds-primary" disabled={busy || !selected.length || plan?.count === 0} onClick={() => void run()}>
        {busy ? (plan ? "Assigning…" : "Checking…") : plan ? "Confirm assignment" : "Preview assignment"}
      </button>
      <button type="button" disabled={busy} onClick={dismiss}>Cancel</button>
    </div>
  </section>;
}
