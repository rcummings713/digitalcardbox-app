import { useState } from "react";
import { validateDesign } from "../modules/design/contracts";
import type { DesignDocument } from "../modules/design/contracts";
import { download } from "./shared";
import { useStore } from "./state";

export function DesignFileTools({ value, onChange }: {
  value: DesignDocument;
  onChange: (design: DesignDocument) => void;
}) {
  const [error, setError] = useState("");
  const { notify } = useStore();
  return (
      <details className="studio-file-tools panel">
        <summary>Save or open an editable design file</summary>
        <p className="small">
          Keep a private copy of your text, layout and effects, or continue a
          file exported by this editor. Artwork availability follows its
          original library or private artwork access.
        </p>
        <button
          type="button"
          className="secondary"
          onClick={() =>
            download(
              "TheDigitalCardBox-" + (value.variant || value.kind) + ".dcb.json",
              JSON.stringify(
                {
                  format: "TheDigitalCardBox-editable-design",
                  version: 1,
                  design: value,
                },
                null,
                2,
              ),
              "application/json",
            )
          }
        >
          Export editable design
        </button>
        <label htmlFor="import-editable-design">
          Import editable design (.dcb.json)
        </label>
        <input
          id="import-editable-design"
          type="file"
          accept=".json,application/json"
          onChange={async (e) => {
            const input = e.currentTarget;
            const file = input.files?.[0];
            input.value = "";
            if (!file) return;
            try {
              if (file.size > 120000)
                throw new Error("Choose an editable design file below 120 KB.");
              const parsed = JSON.parse(await file.text());
              if (
                parsed.format !== "TheDigitalCardBox-editable-design" ||
                parsed.version !== 1
              )
                throw new Error(
                  "Choose a file exported by this editor. A Canva image does not contain editable text layers.",
                );
              const next = validateDesign(parsed.design, value.kind);
              if (next.variant !== value.variant)
                throw new Error(
                  "Open this file in its matching card, invitation or save-the-date studio.",
                );
              onChange(next);
              setError("");
              notify("Your editable design is ready.");
            } catch (error) {
              setError(
                error instanceof Error
                  ? error.message
                  : "This design could not be opened.",
              );
            }
          }}
        />
        {error && <p role="alert" className="field-error">{error}</p>}
      </details>
  );
}
