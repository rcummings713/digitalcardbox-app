import { useId, useState } from "react";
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
  heading = "Templates",
  defaultOccasion = "",
  guest = false,
  eventDetails,
}: {
  value: DesignDocument;
  onChoose: (design: DesignDocument) => void;
  heading?: string;
  defaultOccasion?: string;
  guest?: boolean;
  eventDetails?: { hosts: string; date: string; location?: string };
  onVariant?: (variant?: DesignVariant) => void;
}) {
  const [query, setQuery] = useState("");
  const toneId = useId();
  const [tone, setTone] = useState("");
  const [occasion, setOccasion] = useState(defaultOccasion);
  const [limit, setLimit] = useState(24);
  const available = templates.filter(t =>
    (!("archived" in t) || !t.archived) &&
    ("collection" in t || "artwork" in t) &&
    (!("kinds" in t) || !t.kinds || (t.kinds as readonly string[]).includes(value.kind)),
  );
  const choices = available.filter(t =>
    (!occasion || t.category === occasion) &&
    (!tone || ("tone" in t ? t.tone : "Heartfelt") === tone) &&
    (!("tone" in t && t.tone === "Cheeky") || tone === "Cheeky") &&
    !(guest && /baby|graduat|remembrance|sympathy/i.test(value.occasion) && "tone" in t && t.tone === "Cheeky") &&
    (t.name + " " + t.description).toLowerCase().includes(query.trim().toLowerCase()),
  );
  function designFor(template: DesignDocument["template"], category: string) {
    const design = createDesign(value.kind, category, template, value.variant);
    if (!eventDetails) return design;
    return {
      ...design,
      blocks: design.blocks.map(block => {
        if (block.id === "title") return { ...block, text: eventDetails.hosts };
        if (block.id === "details") {
          return { ...block, text: [eventDetails.date, eventDetails.location].filter(Boolean).join("\n") };
        }
        return block;
      }),
    };
  }
  return (
    <section className="template-browser" aria-label="Choose a template">
      <h2>{heading}</h2>
      <input
        type="search"
        aria-label="Search templates"
        placeholder="Search templates"
        value={query}
        onChange={(e) => { setQuery(e.target.value); setLimit(24); }}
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
          <div className="gallery-tone">
            <label className="sr-only" htmlFor={toneId}>Tone</label>
            <select id={toneId} value={tone} onChange={e => { setTone(e.target.value); setLimit(24); }}>
              <option value="">Tone: All</option>
              {["Heartfelt", "Funny", "Witty", "Cute", "Cheeky"].filter(item =>
                item !== "Cheeky" || !guest || !/baby|graduat|remembrance|sympathy/i.test(value.occasion)
              ).map(item => <option key={item}>{item}</option>)}
            </select>
          </div>
        )}
        <div className="audit-filters" role="group" aria-label="Occasion">
          {["", ...new Set(available.map(t => t.category))].map(category => (
            <button key={category} type="button" aria-pressed={occasion === category}
              onClick={() => { setOccasion(category); setLimit(24); }}>
              {category === "Remembrance" ? "Sympathy & remembrance" : category || "All occasions"}
            </button>
          ))}
        </div>
      </div>
      <div className="template-gallery">
        <button
          type="button"
          className="blank-template"
          aria-label="Create blank"
          onClick={() => onChoose(designFor("blank", value.occasion))}
        >
          <span aria-hidden="true" className="blank-template-icon">＋</span>Create blank
        </button>
        {choices.slice(0, limit).map((t) => (
          <button type="button" key={t.id} aria-label={t.name} onClick={() => onChoose(designFor(t.id, eventDetails ? value.occasion : t.category))}>
            <span className="template-thumbnail" aria-hidden="true" inert>
              <DesignCanvas face={value.kind === "card" ? "front" : undefined} value={designFor(t.id, eventDetails ? value.occasion : t.category)} />
            </span>
            <span className="design-tile-tooltip" aria-hidden="true">{t.name}</span>
          </button>
        ))}
      </div>
      {choices.length > limit && (
        <button type="button" className="secondary template-show-more" onClick={() => setLimit(limit + 24)}>Show more</button>
      )}
      {!choices.length && (
        <p>
          No matching templates. Try another search or create a blank design.
        </p>
      )}
    </section>
  );
}
