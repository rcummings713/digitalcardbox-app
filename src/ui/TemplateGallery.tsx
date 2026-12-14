import { useState } from "react";
import { templates } from "../modules/media/catalog";
import { createDesign } from "../modules/design/contracts";
import type {
  DesignDocument,
  DesignVariant,
} from "../modules/design/contracts";
import { DesignCanvas } from "./DesignEditor";

export function TemplateGallery({
  value,
  onChoose,
  onVariant,
}: {
  value: DesignDocument;
  onChoose: (design: DesignDocument) => void;
  onVariant?: (variant?: DesignVariant) => void;
}) {
  const [query, setQuery] = useState("");
  const [occasion, setOccasion] = useState("");
  const choices = templates.filter(
    (t) =>
      ("collection" in t || "artwork" in t) &&
      (!("kinds" in t) ||
        !t.kinds ||
        (t.kinds as readonly string[]).includes(value.kind)) &&
      (!occasion || t.category === occasion) &&
      (t.name + " " + t.description)
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  function choose(template: DesignDocument["template"]) {
    onChoose(
      createDesign(
        value.kind,
        occasion || value.occasion,
        template,
        value.variant,
      ),
    );
  }
  return (
    <section className="template-browser" aria-label="Choose a template">
      <h1>Templates</h1>
      <input
        type="search"
        aria-label="Search templates"
        placeholder="Search templates"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="template-filters">
        {onVariant ? (
          <select
            aria-label="Design category"
            value={value.variant || "invitation"}
            onChange={(e) =>
              onVariant(
                e.target.value === "save-the-date"
                  ? "save-the-date"
                  : undefined,
              )
            }
          >
            <option value="invitation">Invitations</option>
            <option value="save-the-date">Save the dates</option>
          </select>
        ) : (
          <span>Cards</span>
        )}
        <select
          aria-label="Occasion"
          value={occasion}
          onChange={(e) => setOccasion(e.target.value)}
        >
          <option value="">All occasions</option>
          {[...new Set(templates.map((t) => t.category))].sort().map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>
      <div className="template-gallery">
        <button
          type="button"
          className="blank-template"
          onClick={() => choose("blank")}
        >
          <span aria-hidden="true">＋</span>Create blank
        </button>
        {choices.map((t) => (
          <button type="button" key={t.id} onClick={() => choose(t.id)}>
            <span className="template-thumbnail" aria-hidden="true" inert>
              <DesignCanvas value={createDesign(value.kind, value.occasion, t.id, value.variant)} />
            </span>
            <span>{t.name}</span>
          </button>
        ))}
      </div>
      {!choices.length && (
        <p>
          No matching templates. Try another search or create a blank design.
        </p>
      )}
    </section>
  );
}
