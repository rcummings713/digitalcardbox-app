import { dataMode, request } from "./api";
import { rememberEdition } from "./EditionArt";
import type { Edition } from "../modules/design/artist";
import { SymbolIcon as Icon } from "./HomeArtwork";
import { Link } from "./shared";
import { detailLevels, mixDetails, templateDetail } from "../modules/media/template-detail";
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

// Mix the two collections on the first page, keeping saved IDs and URL ordering stable.
const featureOrder = ["moraine", "arbour", "canoe", "wish", "cake", "rosewater", "meadow", "tie", "tv", "summitview", "arcade", "moonrise", "supper", "fox", "disco", "manhattan", "skate", "arbor", "afterdark", "citrus",
  "otters", "caps", "gondola", "cassette", "bunny", "basket", "sand", "tulips", "popcorn"];
const batch = 24;
const tones = ["Funny", "Heartfelt", "Sweet", "Faith"];
const recipients = ["Partner", "Mom", "Dad", "Grandparent", "Kid", "Friend", "Coworker", "Sibling", "Teacher", "Couple", "New parents"];
const facetNames = { occasions: "Occasion", details: "Detail", recipients: "For", tones: "Tone" } as const;
type Facet = keyof typeof facetNames;
const facets = Object.keys(facetNames) as Facet[];
const freshFilters = { occasions: [], recipients: [], tones: [], details: [], favorites: false };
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
  value, onChoose, onVariant, heading = "Templates", defaultOccasion = "", guest = false, eventDetails, showcase = false,
}: {
  value: DesignDocument;
  onChoose: (design: DesignDocument) => void;
  heading?: string;
  defaultOccasion?: string;
  guest?: boolean;
  showcase?: boolean;
  eventDetails?: { hosts: string; date: string; location?: string };
  onVariant?: (variant?: DesignVariant) => void;
}) {
  const card = value.kind === "card";
  const [initial] = useState(() => {
    const gallery = readGallery(cardCategory(defaultOccasion));
    return card ? gallery : { ...gallery, details: gallery.details.slice(0, 1) };
  });
  const [filters, setFilters] = useState(initial);
  const [query, setQuery] = useState(initial.query);
  const favorites = useTemplateFavorites();
  const [popover, setPopover] = useState<Facet>();
  const [announcement, setAnnouncement] = useState("");
  const popoverPanel = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDialogElement>(null);
  const filterId = useId();
  const { upcoming } = seasonalHolidays();
  const seasons = new Set(upcoming.map(holiday => holiday.name));
  const [catalog,setCatalog] = useState<{editions:Edition[];replaced:string[]}>({editions:[],replaced:[]});
  const [catalogStatus, setCatalogStatus] = useState(dataMode === "server" ? "loading" : "ready");
  useEffect(()=>{
    if (catalogStatus !== "loading") return;
    let active=true;
    void request<typeof catalog>("/api/templates").then(data=>{
      if (!active) return;
      setCatalog({...data,editions:data.editions.map(rememberEdition)});
      setCatalogStatus("ready");
    }).catch(()=>{ if (active) setCatalogStatus("failed"); });
    return ()=>{ active=false; };
  },[catalogStatus]);
  const collection = value.variant || value.kind;
  const items = catalog.editions.filter(e=>e.kind === collection &&
    !(guest && /baby|graduat|remembrance|sympathy/i.test(value.occasion) && e.tone==="Funny"));
  const options = (card ? cardTemplates : templates).filter(item =>
    !catalog.replaced.includes(collection+"/"+item.id) && item.id !== "blank" && (!("archived" in item) || !item.archived) &&
    (card || "collection" in item || "artwork" in item) &&
    (!("kinds" in item) || !item.kinds || (item.kinds as readonly string[]).includes(value.kind)) &&
    !(guest && /baby|graduat|remembrance|sympathy/i.test(value.occasion) && "tone" in item && item.tone === "Cheeky"),
  ).map(item => {
    const concept = findCardConcept(item.id);
    const tone = "tone" in item ? item.tone : "Heartfelt";
    const mappedRecipients = new Set<string>();
    const mappedKeywords = new Set<string>();
    for (const value of concept?.for ?? ("recipient" in item ? [item.recipient] : [])) {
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
      detail: templateDetail(item),
      tone: toneNames[tone] ?? tone,
      recipients: [...mappedRecipients],
      keywords: [...new Set([...conceptKeywords, ...mappedKeywords, ...("scene" in item ? item.keywords : [])])],
    };
  });
  const featured = options.filter(({ item }) => "scene" in item && featureOrder.includes(item.scene))
    .sort((a, b) => featureOrder.indexOf("scene" in a.item ? a.item.scene : "") - featureOrder.indexOf("scene" in b.item ? b.item.scene : ""));
  const older = options.filter(({item}) => !("scene" in item));
  const recent = options.filter(option => "scene" in option.item && !featured.includes(option));
  const ordered = [...featured.slice(0, 4), ...older.slice(0, 3), ...featured.slice(4)];
  for (let i = 0; i < Math.max(older.length - 3, recent.length); i++) {
    if (older[i + 3]) ordered.push(older[i + 3]);
    if (recent[i]) ordered.push(recent[i]);
  }
  const managed = items.map(item=>({item,detail:item.detail,concept:undefined,occasion:cardCategory(item.category),
    tone:item.tone || "Heartfelt",recipients:[String(item.recipient || "Anyone")],keywords:[item.keywords]}));
  const allOptions = [...managed,...ordered];
  const occasions = [...new Set(allOptions.map(option => option.occasion))].sort();
  const actual = query.trim().toLowerCase();
  const searchable = allOptions.filter(({ item, concept, keywords, detail }) =>
    [detail, item.name, item.description, item.category, concept?.voice, concept?.id, concept?.inside_right, concept?.front, ...keywords]
      .join(" ").toLowerCase().includes(actual));
  function results(selection: typeof filters, facet?: Facet, candidate?: string) {
    const lists = { ...selection, ...(facet && candidate ? { [facet]: [candidate] } : {}) };
    return searchable.filter(option => {
      const selectedOccasion = lists.occasions.length ? lists.occasions.includes(option.occasion)
        : lists.favorites || !!actual || !holidayNames.has(option.occasion) || seasons.has(option.occasion);
      return selectedOccasion &&
        (!lists.details.length || lists.details.includes(option.detail)) &&
        (!lists.tones.length || lists.tones.includes(option.tone)) &&
        (!lists.recipients.length || lists.recipients.some(name => option.recipients.includes(name))) &&
        (!lists.favorites || favorites.includes(option.item.id));
    });
  }
  const choices = mixDetails(results(filters));
  const favoriteCount = allOptions.filter(option => favorites.includes(option.item.id)).length;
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
  const recipientOptions = recipients.filter(name =>
    allOptions.some(option => option.recipients.includes(name)));
  const facetOptionsByName = { occasions, tones, recipients: recipientOptions, details: detailLevels };
  const facetVisibleCount = (facet: Facet) => {
    const names = facetOptionsByName[facet];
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
    const header = document.querySelector(".studio-start-bar") ?? document.querySelector(".site-header");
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
        behavior: "instant",
      });
    }
  }, [popover]);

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
  }, [initial, catalogStatus]);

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

  function designFor(template: string, category: string) {
    const edition = items.find(item=>item.id === template);
    const design = edition ? {...edition.design,...(eventDetails?{occasion:value.occasion}:{})} :
      createDesign(value.kind, category, template as DesignDocument["template"], value.variant);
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
    saveGallery({ ...filters, query, anchor: design.edition || design.template, scrollY: Math.round(window.scrollY) });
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
    if (facet !== "occasions") return checkboxes(facet, facetOptionsByName[facet]);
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

  if (catalogStatus === "loading") return <p role="status">Loading templates…</p>;
  if (catalogStatus === "failed") return <section>
    <p role="alert">The template gallery could not be loaded.</p>
    <button type="button" onClick={() => setCatalogStatus("loading")}>Try again</button>
    <button type="button" onClick={() => choose(designFor("blank",value.occasion))}>Create blank</button>
  </section>;
  const search = <input type="search" aria-label="Search templates" placeholder="Try intricate, scenery or 3D" value={query}
    onChange={event => { setQuery(event.target.value); setFilter({}); }} />;

  return (
    <section id={showcase ? "studio-templates" : undefined} className="template-browser" aria-label="Choose a template">
      {showcase && <div className="milestone-library">
        <b><Icon name="auto_awesome" />{options.length} Templates</b>
        <h2>Milestone Card &amp; Invite Templates</h2>
        <p>Pick a card to open the full editor, or explore <Link to="/invitations">invitations</Link> and <Link to="/save-the-dates">save-the-dates</Link>.</p>
        {search}
        <div className="blank-callout">
          <Icon name="edit" />
          <div><h3>Create Your Own Card</h3><p>Start with a blank canvas. Upload a photo, add a headline and write your note.</p></div>
          <button type="button" className="primary" onClick={() => choose(designFor("blank", value.occasion))}>Start Custom Card</button>
        </div>
        <details className="milestone-picker" open={window.matchMedia("(min-width: 768px)").matches}>
          <summary>Browse by Milestone</summary>
          <div className="sign-pills">
            <button type="button" aria-pressed={!filters.occasions.length} onClick={() => setFilter({ occasions: [] })}>All Milestones</button>
            {occasions.map(name => {
              const count = results(filters, "occasions", name).length;
              return <button type="button" key={name} aria-pressed={filters.occasions.includes(name)}
                disabled={!count && !filters.occasions.includes(name)} onClick={() => toggle("occasions", name)}>{name} ({count})</button>;
            })}
          </div>
        </details>
      </div>}
      <h2>{heading}</h2>
      {!showcase && search}
      {!card ? <div className="template-filters gallery-filters">
        {onVariant && <select aria-label="Design category" value={value.variant || "invitation"}
          onChange={event => onVariant(event.target.value === "save-the-date" ? "save-the-date" : undefined)}>
          <option value="invitation">Invitations</option><option value="save-the-date">Save the dates</option>
        </select>}
        <select aria-label="Occasion" value={filters.occasions[0] ?? ""}
          onChange={event => setFilter({ occasions: event.target.value ? [event.target.value] : [] })}>
          <option value="">All occasions</option>{occasions.map(name => <option key={name}>{name}</option>)}
        </select>
        <select aria-label="Detail" value={filters.details[0] ?? ""}
          onChange={event => setFilter({ details: event.target.value ? [event.target.value] : [] })}>
          <option value="">All detail levels</option>
          {detailLevels.map(level => <option key={level}>{level}</option>)}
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
          <div className="gallery-mobile-controls">
            <button type="button" className="secondary gallery-mobile-trigger" aria-haspopup="dialog" aria-controls={filterId}
              onClick={event => { returnFocus.current = event.currentTarget; sheet.current?.showModal(); }}>
              Filters{filterCount > 0 && ` (${filterCount})`}
            </button>
            {favoritesButton()}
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
            filters.tones.join(" or "), filters.details.join(" or "), filters.favorites && "in Favorites",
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
        {choices.slice(0, filters.shown).map(({ item, detail }) => {
          const tile = <>
            <button type="button" className="template-choice" aria-label={item.name} aria-description={detail + " design"} data-gallery-anchor={item.id}
              onClick={() => choose(designFor(item.id, eventDetails ? value.occasion : item.category))}>
              <span className="template-thumbnail" aria-hidden="true" inert>
                <DesignCanvas face={card ? "front" : undefined} still thumbnail value={designFor(item.id, eventDetails ? value.occasion : item.category)} />
              </span>
              <span className="template-name-pill" aria-hidden="true">{item.name}</span>
            </button>
            <TemplateFavorite id={item.id} name={item.name} />
          </>;
          if (!showcase) return <li key={item.id} className="template-tile" data-detail={detail}>{tile}</li>;
          return <li key={item.id} className="studio-tile">
            <div className="template-tile" data-detail={detail}>{tile}</div>
            <div className="tile-info">
              <b>{item.name}</b><small>{item.category}</small>
              <button type="button" aria-label={"Use " + item.name} onClick={() => choose(designFor(item.id, item.category))}>Use</button>
            </div>
          </li>;
        })}
      </ul>
      {choices.length > 0 && <div className="gallery-pagination">
        <p>Showing {Math.min(filters.shown, choices.length)} of {choices.length}</p>
        {remaining > 0 && <button type="button" className="secondary template-show-more"
          onClick={() => setFilters(current => ({ ...current, shown: current.shown + batch }))}>Show {Math.min(remaining, batch)} more</button>}
      </div>}
    </section>
  );
}
