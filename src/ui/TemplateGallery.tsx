import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { cardTemplates, templates } from "../modules/media/catalog";
import { cardCategory } from "../modules/media/card-occasions";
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
const quickOccasions = ["Birthday", "Thank you", "Sympathy", "Get well", "Wedding"];
const facetNames = { occasions: "Occasion", recipients: "For", tones: "Tone" } as const;
type Facet = keyof typeof facetNames;
const facets = Object.keys(facetNames) as Facet[];
const freshFilters = { occasions: [], recipients: [], tones: [], favorites: false };
const toneNames: Record<string, string> = { Witty: "Funny", Cheeky: "Funny", Cute: "Sweet" };
const recipientMap: Record<string, string[]> = {
  "Sister (Brother variant)": ["Sibling"],
  Grandma: ["Grandparent"],
  "New mom": ["New parents"],
  Parents: ["Mom", "Dad"],
  "From parents": ["Kid"],
  Her: ["Partner"],
  Him: ["Partner"],
  "Friend (Galentine's)": ["Friend"],
};
const recipientKeywords = new Set(["Turning 30", "Turning 40", "Turning 50", "Belated", "Pet loss", "After surgery", "New job", "Graduate"]);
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
  const [initial] = useState(() => readGallery(cardCategory(defaultOccasion)));
  const [filters, setFilters] = useState(initial);
  const [query, setQuery] = useState(initial.query);
  const favorites = useTemplateFavorites();
  const [popover, setPopover] = useState<Facet>();
  const [announcement, setAnnouncement] = useState("");
  const quickRow = useRef<HTMLDivElement>(null);
  const popoverPanel = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDialogElement>(null);
  const filterId = useId();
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
    const mappedRecipients = new Set<string>();
    const mappedKeywords = new Set<string>();
    for (const value of concept?.for ?? []) {
      if (value === "Anyone") {
        mappedRecipients.add(value);
        continue;
      }
      const aliases = recipientMap[value];
      if (aliases?.length) {
        aliases.forEach(name => mappedRecipients.add(name));
        if (value === "From parents") mappedKeywords.add(value);
        continue;
      }
      if (recipientKeywords.has(value)) {
        mappedKeywords.add(value);
        continue;
      }
      if (recipients.includes(value as typeof recipients[number])) mappedRecipients.add(value);
      else mappedKeywords.add(value);
    }
    if (!mappedRecipients.size) mappedRecipients.add("Anyone");
    const conceptKeywords =
      concept && "keywords" in concept && Array.isArray(concept.keywords)
        ? concept.keywords
        : [];
    return {
      item,
      concept,
      occasion: cardCategory(item.category),
      tone: toneNames[tone] ?? tone,
      recipients: [...mappedRecipients],
      keywords: [...new Set([...conceptKeywords, ...mappedKeywords])],
    };
  });
  const occasions = [...new Set(options.map(option => option.occasion))].sort();
  const actual = query.trim().toLowerCase();
  const searchable = options.filter(({ item, concept, keywords }) =>
    [item.name, item.description, concept?.voice, concept?.id, concept?.inside_right, concept?.front, ...keywords]
      .join(" ").toLowerCase().includes(actual));
  function results(selection: typeof filters, facet?: Facet, candidate?: string) {
    const lists = { ...selection, ...(facet && candidate ? { [facet]: [candidate] } : {}) };
    return searchable.filter(option => {
      const selectedOccasion = lists.occasions.length ? lists.occasions.includes(option.occasion)
        : lists.favorites || !holidayNames.has(option.occasion) || seasons.has(option.occasion);
      return selectedOccasion &&
        (!lists.tones.length || lists.tones.includes(option.tone)) &&
        (!lists.recipients.length || lists.recipients.some(name => option.recipients.includes(name))) &&
        (!lists.favorites || favorites.includes(option.item.id));
    });
  }
  const choices = results(filters);
  const favoriteCount = options.filter(option => favorites.includes(option.item.id)).length;
  const applied = facets.flatMap(facet => filters[facet].map(label => ({ facet, label })));
  const filterCount = applied.length + Number(filters.favorites);
  const summary = filterCount === 1 && filters.occasions.length === 1 && !actual
    ? `${choices.length} ${filters.occasions[0]} design${choices.length === 1 ? "" : "s"}`
    : [designCount(choices.length), ...facets.map(facet => filters[facet].join(", ")), filters.favorites && "Favorites",
      query.trim() && `“${query.trim()}”`].filter(Boolean).join(" · ");
  const remaining = choices.length - filters.shown;
  const groups = [
    ["Everyday", occasions.filter(occasion => !holidayNames.has(occasion))],
    ["Holidays", occasions.filter(occasion => holidayNames.has(occasion))],
  ] as const;
  const quick = [...new Set([featured?.name, ...quickOccasions])].filter((name): name is string => !!name && occasions.includes(name));
  const quickNames = quick.join("|");
  const recipientOptions = recipients.filter(name =>
    options.some(option => option.recipients.includes(name)));
  const facetVisibleCount = (facet: Facet) => {
    const names = facet === "occasions" ? occasions : facet === "tones" ? tones : recipientOptions;
    return names.filter(name => filters[facet].includes(name) || results(filters, facet, name).length > 0).length;
  };

  useEffect(() => {
    if (!popover) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setPopover(undefined);
      returnFocus.current?.focus();
    };
    const onOutside = (event: PointerEvent) => {
      const trigger = returnFocus.current;
      const panel = popoverPanel.current;
      if (event.target instanceof Node && !trigger?.contains(event.target) && !panel?.contains(event.target) &&
          !(event.target instanceof Element && event.target.closest("[data-facet-trigger]"))) setPopover(undefined);
    };
    document.addEventListener("keydown", onEscape);
    document.addEventListener("pointerdown", onOutside);
    return () => {
      document.removeEventListener("keydown", onEscape);
      document.removeEventListener("pointerdown", onOutside);
    };
  }, [popover]);

  useLayoutEffect(() => {
    const panel = popoverPanel.current;
    const bar = returnFocus.current?.closest(".gallery-filter-bar");
    if (!popover || !panel || !bar || !panel.getClientRects().length) return;

    const viewportPadding = 16;
    const header = document.querySelector(".site-header");
    const headerStyle = header && getComputedStyle(header);
    const pinnedHeader = headerStyle?.position === "fixed" || headerStyle?.position === "sticky";
    const headerBottom = pinnedHeader && header
      ? header.getBoundingClientRect().height + (parseFloat(headerStyle.top) || 0)
      : 0;
    const barTop = bar.getBoundingClientRect().top;
    if (pinnedHeader) {
      const spaceForPanel = window.innerHeight - viewportPadding - headerBottom
        - (panel.getBoundingClientRect().top - barTop);
      panel.style.setProperty("--gallery-popover-available", `${Math.max(0, spaceForPanel)}px`);
    }
    const overflow = panel.getBoundingClientRect().bottom - (window.innerHeight - viewportPadding);
    const distance = Math.min(overflow, barTop - headerBottom);
    if (distance > 0) {
      window.scrollBy({
        top: Math.ceil(distance),
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      });
    }
  }, [popover]);

  useLayoutEffect(() => {
    const row = quickRow.current;
    if (!row) return;
    const updateOverflow = () => {
      if (row.scrollLeft + row.clientWidth < row.scrollWidth - 1) row.dataset.overflow = "end";
      else delete row.dataset.overflow;
    };
    const observer = new ResizeObserver(updateOverflow);
    observer.observe(row);
    // Chip widths can change after fonts load while the row itself stays the same width.
    for (const chip of row.children) observer.observe(chip);
    row.addEventListener("scroll", updateOverflow, { passive: true });
    updateOverflow();
    return () => {
      observer.disconnect();
      row.removeEventListener("scroll", updateOverflow);
    };
  }, [card, quickNames]);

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

  function toggled(facet: Facet, label: string) {
    return filters[facet].includes(label) ? filters[facet].filter(value => value !== label) : [...filters[facet], label];
  }
  function toggle(facet: Facet, label: string) {
    setFilter({ [facet]: toggled(facet, label) });
  }
  function clear() {
    setQuery("");
    setFilter(freshFilters);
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
  function checkboxes(facet: Facet, names: readonly string[]) {
    const visible = names.filter(name => {
      if (filters[facet].includes(name)) return true;
      return results(filters, facet, name).length > 0;
    });
    return <div className="gallery-checkboxes">{visible.map(name => {
      const total = results(filters, facet, name).length;
      const checked = filters[facet].includes(name);
      return <label key={name} className="gallery-check">
        <input type="checkbox" checked={checked} disabled={!total && !checked} onChange={() => toggle(facet, name)} />
        <span>{name}</span>
      </label>;
    })}</div>;
  }

  function facetOptions(facet: Facet, mobile: boolean) {
    if (facet !== "occasions") return checkboxes(facet, facet === "tones" ? tones : recipientOptions);
    return <div className="gallery-occasion-groups">
      {groups.filter(([, names]) => names.length).map(([name, names]) =>
        mobile && name === "Holidays" ? <details key={name}><summary>Holidays</summary>{checkboxes(facet, names)}</details>
          : <div key={name} role="group" aria-label={name}><p>{name}</p>{checkboxes(facet, names)}</div>)}
    </div>;
  }

  const favoritesButton = () => (favoriteCount > 0 || filters.favorites) && <button type="button" className="secondary gallery-favorites-toggle"
    aria-pressed={filters.favorites} onClick={() => setFilter({ favorites: !filters.favorites })}>
    <span aria-hidden="true" className="gallery-favorites-heart">♥</span>
    <span>Favorites {favoriteCount}</span>
  </button>;

  return (
    <section className="template-browser" aria-label="Choose a template">
      <h2>{heading}</h2>
      <input type="search" aria-label="Search templates" placeholder="Search templates" value={query}
        onChange={event => { setQuery(event.target.value); setFilter({}); }} />
      {!card ? <div className="template-filters gallery-filters">
        {onVariant && <select aria-label="Design category" value={value.variant || "invitation"}
          onChange={event => onVariant(event.target.value === "save-the-date" ? "save-the-date" : undefined)}>
          <option value="invitation">Invitations</option><option value="save-the-date">Save the dates</option>
        </select>}
        <select aria-label="Occasion" value={filters.occasions[0] ?? ""}
          onChange={event => setFilter({ occasions: event.target.value ? [event.target.value] : [] })}>
          <option value="">All occasions</option>{occasions.map(name => <option key={name}>{name}</option>)}
        </select>
      </div> : <>
        <div className="gallery-filter-controls">
          <div className="gallery-filter-bar">
            {facets.filter(facet => facet !== "recipients" || facetVisibleCount("recipients") >= 2).map(facet => <div className="gallery-facet" key={facet}>
              <button type="button" className="secondary" data-facet-trigger aria-expanded={popover === facet} aria-controls={popover === facet ? filterId + facet : undefined}
                onClick={event => {
                  returnFocus.current = event.currentTarget;
                  setPopover(popover === facet ? undefined : facet);
                }}>{facetNames[facet]}{filters[facet].length > 0 && ` (${filters[facet].length})`} <span aria-hidden="true">▾</span></button>
              {popover === facet && <div id={filterId + facet} className="gallery-popover" data-facet={facet} role="region" aria-label={facetNames[facet] + " filters"} ref={popoverPanel}>
                <div className="gallery-facet-heading"><strong>{facetNames[facet]}</strong><button type="button" className="text-link"
                  disabled={!filters[facet].length} onClick={() => setFilter({ [facet]: [] })}>Clear</button></div>
                {facetOptions(facet, false)}
              </div>}
            </div>)}
            {favoritesButton()}
          </div>
          <div className="gallery-quick-row">
            <button type="button" className="secondary gallery-mobile-trigger" aria-haspopup="dialog" aria-controls={filterId}
              onClick={event => { returnFocus.current = event.currentTarget; sheet.current?.showModal(); }}>
              Filters{filterCount > 0 && ` (${filterCount})`}
            </button>
            <div className="audit-filters gallery-quick" role="group" aria-label="Quick occasions" ref={quickRow}>
              {quick.map(name => <button type="button" key={name} aria-pressed={filters.occasions.includes(name)}
                onClick={() => toggle("occasions", name)}>
                {name}{featured?.name === name && ` · ${new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(featured.day)}`}
              </button>)}
            </div>
          </div>
        </div>
        <dialog id={filterId} className="gallery-sheet" aria-label="Filter templates" ref={sheet} onClose={() => returnFocus.current?.focus()}>
          <header className="gallery-facet-heading"><strong>Filters</strong>
            <button type="button" className="secondary" aria-label="Close filters" onClick={() => sheet.current?.close()}>×</button>
          </header>
          <div className="gallery-sheet-content">
            {facets.filter(facet => facet !== "recipients" || facetVisibleCount("recipients") >= 2).map(facet => <section className="gallery-sheet-facet" key={facet} aria-label={facetNames[facet]}>
              <div className="gallery-facet-heading"><strong>{facetNames[facet]}</strong>
                <button type="button" className="text-link" disabled={!filters[facet].length}
                  onClick={() => setFilter({ [facet]: [] })}>Clear {facetNames[facet].toLowerCase()}</button></div>
              {facetOptions(facet, true)}
            </section>)}
            {favoritesButton()}
          </div>
          <footer className="gallery-sheet-footer"><button type="button" className="primary" onClick={() => sheet.current?.close()}>
            Show {designCount(choices.length)}
          </button></footer>
        </dialog>
      </>}
      {(card && filterCount > 0) && <div className="audit-filters gallery-applied" aria-label="Applied filters" role="group">
        {applied.map(({ facet, label }) => <button type="button" key={facet + label}
          onClick={() => toggle(facet, label)}>{label} <span aria-hidden="true">×</span></button>)}
        {filters.favorites && <button type="button" onClick={() => setFilter({ favorites: false })}>Favorites <span aria-hidden="true">×</span></button>}
        <button type="button" className="text-link" onClick={clear}>Clear all</button>
      </div>}
      <div className="gallery-results">
        <p>{summary}</p><span className="sr-only" role="status">{announcement}</span>
        {(!card && filterCount > 0 || !!actual) && <button type="button" className="text-link" onClick={clear}>Clear filters</button>}
      </div>
      {!choices.length && <div className="gallery-empty">
        <p>{filters.favorites && !favoriteCount ? "Tap the heart on any design to save it here."
          : filterCount ? `No designs match ${[
            filters.occasions.join(" or "), filters.recipients.length && "for " + filters.recipients.join(" or "),
            filters.tones.join(" or "), filters.favorites && "in Favorites",
          ].filter(Boolean).join(" ")}.` : "No matching templates. Try another search or create a blank design."}</p>
        <div className="audit-filters">
          {applied.map(({ facet, label }) => {
            const total = results({ ...filters, [facet]: toggled(facet, label) }).length;
            if (!total) return null;
            return <button type="button" key={facet + label} onClick={() => toggle(facet, label)}>
              Remove {label} ({designCount(total)})
            </button>;
          })}
          {filters.favorites && results({ ...filters, favorites: false }).length > 0 && <button type="button" onClick={() => setFilter({ favorites: false })}>
            Remove Favorites ({designCount(results({ ...filters, favorites: false }).length)})
          </button>}
        </div>
      </div>}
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
              <span className="template-name-pill" aria-hidden="true">{item.name}</span>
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
    </section>
  );
}
