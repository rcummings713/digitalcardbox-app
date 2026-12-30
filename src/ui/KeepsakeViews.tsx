import { useEffect, useRef, useState } from "react";
import { relationships } from "../modules/cards/keepsake";
import { reconstructStoredCard } from "../modules/design/contracts";
import { CardViewer } from "./CardViewer";
import { DesignCanvas, designArtworkUrl } from "./DesignEditor";
import type { Entry, Occasion } from "./model";
import { go } from "./shared";
import { useStore } from "./state";

export function chapterFor(entry: Entry, event: Occasion) {
  if (entry.relationship === "Neighbours") return "Neighbors";
  if (entry.relationship) return entry.relationship;
  if (event.type === "One-off occasion") return "Messages";
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: event.timezone, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date(entry.createdAt));
  const part = (type: string) => parts.find(item => item.type === type)?.value || "";
  const date = [part("year"), part("month"), part("day")].join("-");
  return date < event.date ? "Before the event" : date === event.date ? "On the day" : "After the event";
}

export function groupChapters(entries: Entry[], event: Occasion) {
  return [...relationships.map(value => value === "Neighbours" ? "Neighbors" : value), "Before the event", "On the day", "After the event", "Messages"]
    .map(title => ({ title, entries: entries.filter(entry => chapterFor(entry, event) === title) }))
    .filter(chapter => chapter.entries.length);
}

function cardDesign(entry: Entry, event: Occasion) {
  return entry.design || reconstructStoredCard(event.type, entry.style === "ai-art" ? "blank" : entry.style);
}

function artwork(entry: Entry) {
  return entry.artId && entry.style === "ai-art" ? `/api/host/art/${entry.artId}`
    : entry.design ? designArtworkUrl(entry.design, undefined, true) : undefined;
}

export function KeepsakeBox({ event, entries }: { event: Occasion; entries: Entry[] }) {
  const { actions, busy } = useStore();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const visible = entries.filter(entry => {
    if (filter === "unread" && entry.openedAt) return false;
    if (filter === "favorites" && !entry.favorite) return false;
    if (!["all", "unread", "favorites"].includes(filter) && chapterFor(entry, event) !== filter) return false;
    return (entry.name + " " + entry.note).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
  });
  return <section className="keepsake-box">
    <h2>Open your cards</h2>
    <p>{entries.filter(entry => entry.openedAt).length} of {entries.length} opened</p>
    <div className="keepsake-filter">
      <label>Find a card<input type="search" value={query} onChange={event => setQuery(event.target.value)} /></label>
      <label>Show<select value={filter} onChange={event => setFilter(event.target.value)}>
        <option value="all">All cards</option><option value="unread">Unopened</option><option value="favorites">Favorites</option>
        {groupChapters(entries, event).map(chapter => <option key={chapter.title}>{chapter.title}</option>)}
      </select></label>
    </div>
    {visible.length ? <div className="keepsake-envelope-grid">
      {visible.map(entry => <article key={entry.id} className="keepsake-envelope-card" data-opened={!!entry.openedAt}>
        <CardViewer design={cardDesign(entry, event)} artUrl={artwork(entry)} note={entry.note}
          sender={entry.name} recipient={entry.design?.envelope?.to ?? event.hosts} sentAt={entry.createdAt} sealed
          label={`Open card from ${entry.name}`} onViewing={open => { if (open && !entry.openedAt) void actions.moderateCard(entry.id, "open"); }} />
        <p>{entry.openedAt ? "Opened" : "Sealed"}{entry.hidden ? " · Kept out of the book" : entry.consent ? "" : " · Host only"}</p>
        <div className="keepsake-card-options">
          <button type="button" className="secondary" disabled={busy} aria-pressed={!!entry.favorite}
            aria-label={`Favorite card from ${entry.name}`}
            onClick={() => void actions.moderateCard(entry.id, entry.favorite ? "unfavorite" : "favorite")}>Favorite</button>
          <button type="button" className="secondary" disabled={busy} aria-pressed={!!entry.thanked}
            aria-label={`Thanked ${entry.name}`}
            onClick={() => void actions.moderateCard(entry.id, entry.thanked ? "unthank" : "thank")}>Thanked</button>
          {entry.consent && <button type="button" className="text-link" disabled={busy}
            onClick={() => void actions.moderateCard(entry.id, entry.hidden ? "restore" : "hide")}>
            {entry.hidden ? "Put back in book" : "Keep out of the book"}
          </button>}
          <button type="button" className="text-link" onClick={() => {
            try { sessionStorage.setItem("dcb-thank-you-name", entry.name); } catch { /* The sender can enter the name. */ }
            go("/send?from=thank-you");
          }}>Write a thank-you card</button>
        </div>
      </article>)}
    </div> : <p>No cards match.</p>}
  </section>;
}

export function KeepsakeSlideshow({ event, entries }: { event: Occasion; entries: Entry[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [index, setIndex] = useState(0);
  const entry = entries[Math.min(index, entries.length - 1)];
  useEffect(() => {
    if (!open || !playing || entries.length < 2) return;
    const timer = window.setTimeout(() => setIndex(value => (value + 1) % entries.length), 8000);
    return () => window.clearTimeout(timer);
  }, [entries.length, index, open, playing]);
  return <>
    <button type="button" className="secondary" disabled={!entries.length} onClick={() => {
      setIndex(0); setOpen(true); setPlaying(true); dialog.current?.showModal();
    }}>Play slideshow</button>
    <dialog ref={dialog} className="keepsake-slideshow" aria-label="Keepsake slideshow" onClose={() => { setOpen(false); setPlaying(false); }}>
      {open && entry && <>
        <header><button type="button" className="secondary" autoFocus onClick={() => dialog.current?.close()}>Close</button>
          <span>{Math.min(index + 1, entries.length)} of {entries.length}</span></header>
        <article className="audit-sample-fold" aria-live="off">
          <DesignCanvas face="front" value={cardDesign(entry, event)} artUrl={artwork(entry)} />
          <div className="audit-sample-fold-inside">
            <DesignCanvas face="insideRight" value={cardDesign(entry, event)} noteOverride={entry.note} artUrl={artwork(entry)} sender={entry.name} />
            <p>From {entry.name}</p>
          </div>
        </article>
        <nav aria-label="Slideshow controls">
          <button type="button" className="secondary" onClick={() => setIndex((index + entries.length - 1) % entries.length)}>Previous</button>
          <button type="button" className="secondary" onClick={() => setPlaying(!playing)}>{playing ? "Pause" : "Play"}</button>
          <button type="button" className="secondary" onClick={() => setIndex((index + 1) % entries.length)}>Next</button>
        </nav>
      </>}
    </dialog>
  </>;
}
