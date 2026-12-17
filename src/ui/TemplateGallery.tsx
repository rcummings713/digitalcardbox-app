import { useEffect, useLayoutEffect, useState } from "react";
import { cardTemplates, templates } from "../modules/media/catalog";
import { findCardConcept } from "../modules/media/card-concepts";
import { holidayNames, seasonalHolidays } from "../modules/media/holidays";
import { createDesign } from "../modules/design/contracts";
import type { DesignDocument, DesignVariant } from "../modules/design/contracts";
import { useTemplateFavorites } from "../modules/design/template-favorites";
import { DesignCanvas } from "./DesignEditor";
import { TemplateFavorite } from "./TemplateFavorite";
import { readGallery, saveGallery } from "./useTemplateStep";

const batch = 24;
const tones = ["Funny", "Heartfelt", "Sweet", "Faith"];
const recipients = ["Partner", "Mom", "Dad", "Grandparent", "Kid", "Friend", "Coworker", "Sibling", "Teacher", "Couple", "New parents"];
const categoryNames: Record<string, string> = { Baby: "New baby", Thanks: "Thank you", Remembrance: "Sympathy", Everyday: "Thinking of you", "Just because": "Thinking of you" };
const toneNames: Record<string, string> = { Witty: "Funny", Cheeky: "Funny", Cute: "Sweet" };
const designCount = (total: number) => `${total} design${total === 1 ? "" : "s"}`;

export function TemplateGallery({
  value, onChoose, onVariant, heading = "Templates", defaultOccasion = "", guest = false, eventDetails,
}: {
  value: DesignDocument;
  onChoose: (design: DesignDocument) => void;
  heading?: string;
  defaultOccasion?: string;
  guest?: boolean;
  eventDetails?: { hosts: string; date: string; location?: string };
  onVariant?: (variant?: DesignVariant) => void;
}) {
  const card = value.kind === "card";
  const [initial] = useState(() => readGallery(categoryNames[defaultOccasion] ?? defaultOccasion));
  const [filters, setFilters] = useState(initial);
  const [query, setQuery] = useState(initial.query);
  const favorites = useTemplateFavorites();
  const { upcoming, featured } = seasonalHolidays();
  const seasons = new Set(upcoming.map(holiday => holiday.name));
  const options = (card ? cardTemplates : templates).filter(item =>
    item.id !== "blank" && (!("archived" in item) || !item.archived) &&
    (card || "collection" in item || "artwork" in item) &&
    (!("kinds" in item) || !item.kinds || (item.kinds as readonly string[]).includes(value.kind)) &&
    !(guest && /baby|graduat|remembrance|sympathy/i.test(value.occasion) && "tone" in item && item.tone === "Cheeky"),
  ).map(item => {
    const concept = findCardConcept(item.id);
    const tone = "tone" in item ? item.tone : "Heartfelt";
    return { item, concept, occasion: categoryNames[item.category] ?? item.category, tone: toneNames[tone] ?? tone };
  });
  const occasions = [...new Set(options.map(option => option.occasion))].sort();
  const actual = query.trim().toLowerCase();
  const matching = options.filter(({ item, concept, tone }) =>
    (!filters.tone || filters.tone === tone) &&
    (!filters.recipient || (concept?.for as readonly string[] | undefined)?.includes(filters.recipient)) &&
    [item.name, item.description, concept?.voice, concept?.id, concept?.inside_right].join(" ").toLowerCase().includes(actual),
  );
  function inOccasion(option: typeof options[number], occasion: string) {
    if (occasion === "Favorites") return favorites.includes(option.item.id);
    if (occasion) return option.occasion === occasion;
    return !holidayNames.has(option.occasion) || seasons.has(option.occasion);
  }
  const countFor = (occasion: string) => matching.filter(option => inOccasion(option, occasion)).length;
  const choices = matching.filter(option => inOccasion(option, filters.occasion));
  const favoriteCount = options.filter(option => favorites.includes(option.item.id)).length;
  const filterCount = [filters.occasion, filters.tone, filters.recipient, actual].filter(Boolean).length;
  const [announcement, setAnnouncement] = useState("");
  const summary = filterCount === 1 && filters.occasion && filters.occasion !== "Favorites"
    ? `${choices.length} ${filters.occasion} design${choices.length === 1 ? "" : "s"}`
    : [designCount(choices.length), filters.occasion, filters.recipient, filters.tone, query.trim() && `“${query.trim()}”`].filter(Boolean).join(" · ");

  useEffect(() => {
    const timer = setTimeout(() => saveGallery({ ...filters, query }), 250);
    return () => clearTimeout(timer);
  }, [filters, query]);
  useEffect(() => {
    const timer = setTimeout(() => setAnnouncement(summary), 250);
    return () => clearTimeout(timer);
  }, [summary]);
  useLayoutEffect(() => {
    if (!initial.anchor && initial.scrollY === undefined) return;
    const frame = requestAnimationFrame(() => {
      const target = initial.anchor && document.querySelector<HTMLButtonElement>(`[data-gallery-anchor="${CSS.escape(initial.anchor)}"]`);
      if (target) {
        const rect = target.getBoundingClientRect();
        const y = initial.scrollY ?? window.scrollY;
        if (rect.top + window.scrollY >= y && rect.bottom + window.scrollY <= y + innerHeight) window.scrollTo(0, y);
        else target.scrollIntoView({ block: "center" });
        target.focus({ preventScroll: true });
      } else window.scrollTo(0, initial.scrollY ?? 0);
    });
    return () => cancelAnimationFrame(frame);
  }, [initial]);

  function setFilter(patch: Partial<typeof filters>) {
    setFilters(current => ({ ...current, shown: batch, anchor: undefined, scrollY: undefined, ...patch }));
  }

  function designFor(template: DesignDocument["template"], category: string) {
    const design = createDesign(value.kind, category, template, value.variant);
    if (!eventDetails) return design;
    return {
      ...design,
      blocks: design.blocks.map(block => {
        if (block.id === "title") return { ...block, text: eventDetails.hosts };
        if (block.id === "details") return { ...block, text: [eventDetails.date, eventDetails.location].filter(Boolean).join("\n") };
        return block;
      }),
    };
  }
  function choose(design: DesignDocument) {
    saveGallery({ ...filters, query, anchor: design.template, scrollY: Math.round(window.scrollY) });
    onChoose(design);
  }
  const groups = [
    ["Everyday", occasions.filter(occasion => !holidayNames.has(occasion))],
    ["Holidays", occasions.filter(occasion => holidayNames.has(occasion))],
  ] as const;
  const remaining = choices.length - filters.shown;

  return (
    <section className="template-browser" aria-label="Choose a template">
      <h2>{heading}</h2>
      <input type="search" aria-label="Search templates" placeholder="Search templates" value={query}
        onChange={event => { setQuery(event.target.value); setFilter({}); }} />
      {card && featured && occasions.includes(featured.name) && <div className="gallery-season">
        <button type="button" className="secondary" onClick={() => setFilter({ occasion: featured.name })}>Coming up: {featured.name}</button>
      </div>}
      <div className="template-filters gallery-filters">
        {onVariant && <select aria-label="Design category" value={value.variant || "invitation"}
          onChange={event => onVariant(event.target.value === "save-the-date" ? "save-the-date" : undefined)}>
          <option value="invitation">Invitations</option><option value="save-the-date">Save the dates</option>
        </select>}
        <select aria-label="Occasion" className={card ? "gallery-occasion-select" : undefined} value={filters.occasion}
          onChange={event => setFilter({ occasion: event.target.value })}>
          <option value="">All occasions</option>
          {(favoriteCount > 0 || filters.occasion === "Favorites") && <option value="Favorites">Favorites ({favoriteCount})</option>}
          {groups.filter(([, list]) => list.length).map(([label, list]) => <optgroup key={label} label={label}>
            {list.map(occasion => <option key={occasion} value={occasion} disabled={!countFor(occasion) && filters.occasion !== occasion}>{occasion}</option>)}
          </optgroup>)}
        </select>
        {card && <>
          <select aria-label="For" value={filters.recipient} onChange={event => setFilter({ recipient: event.target.value })}>
            <option value="">For anyone</option>
            {recipients.map(recipient => <option key={recipient}>{recipient}</option>)}
          </select>
          <select aria-label="Tone" value={filters.tone} onChange={event => setFilter({ tone: event.target.value })}>
            <option value="">All tones</option>{tones.map(tone => <option key={tone}>{tone}</option>)}
          </select>
        </>}
      </div>
      {card && <div className="gallery-occasion-chips">
        <div className="audit-filters" role="group" aria-label="Occasion filters">
          {(favoriteCount > 0 || filters.occasion === "Favorites") && <button type="button" aria-pressed={filters.occasion === "Favorites"}
            onClick={() => setFilter({ occasion: "Favorites" })}>Favorites {favoriteCount}</button>}
          <button type="button" aria-pressed={!filters.occasion} onClick={() => setFilter({ occasion: "" })}>All occasions {countFor("")}</button>
        </div>
        {groups.filter(([, list]) => list.length).map(([label, list]) => <div className="audit-filters" key={label} role="group" aria-label={label}>
          {list.map(occasion => <button type="button" key={occasion} aria-pressed={filters.occasion === occasion}
            disabled={!countFor(occasion) && filters.occasion !== occasion} onClick={() => setFilter({ occasion })}>
            {occasion} {countFor(occasion)}
          </button>)}
        </div>)}
      </div>}
      <div className="gallery-results">
        <p>{summary}</p><span className="sr-only" role="status">{announcement}</span>
        {filterCount > 0 && <button type="button" className="text-link" onClick={() => {
          setQuery(""); setFilter({ occasion: "", tone: "", recipient: "" });
        }}>Clear filters</button>}
      </div>
      <ul className="template-gallery">
        <li className="template-blank-item"><button type="button" className="blank-template"
          aria-label="Create blank" data-gallery-anchor="blank" onClick={() => choose(designFor("blank", value.occasion))}>
          <span aria-hidden="true" className="blank-template-icon">＋</span>Create blank
        </button></li>
        {choices.slice(0, filters.shown).map(({ item }) => (
          <li className="template-tile" key={item.id}>
            <button type="button" className="template-choice" aria-label={item.name} data-gallery-anchor={item.id}
              onClick={() => choose(designFor(item.id, eventDetails ? value.occasion : item.category))}>
              <span className="template-thumbnail" aria-hidden="true" inert>
                <DesignCanvas face={card ? "front" : undefined} still value={designFor(item.id, eventDetails ? value.occasion : item.category)} />
              </span>
              <span className="design-tile-tooltip" aria-hidden="true">{item.name}</span>
            </button>
            <TemplateFavorite id={item.id} name={item.name} />
          </li>
        ))}
      </ul>
      {choices.length > 0 && <div className="gallery-pagination">
        <p>Showing {Math.min(filters.shown, choices.length)} of {choices.length}</p>
        {remaining > 0 && <button type="button" className="secondary template-show-more"
          onClick={() => setFilters(current => ({ ...current, shown: current.shown + batch }))}>Show {Math.min(remaining, batch)} more</button>}
      </div>}
      {!choices.length && <p>{filters.occasion === "Favorites" && !favoriteCount
        ? "Tap the heart on any design to save it here."
        : "No matching templates. Try another search or create a blank design."}</p>}
    </section>
  );
}
