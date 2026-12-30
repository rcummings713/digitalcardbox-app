import { publishedCards, usePublishedCatalog } from "./editorTemplates";
import type { Edition } from "../modules/design/artist";
import { coverPhotoUrl } from "../modules/events/covers";
import { useEffect, useMemo, useRef, useState } from "react";
import { cardDesignWithNote, createDesign, reconstructStoredCard, type DesignDocument } from "../modules/design/contracts";
import { CardViewer } from "./CardViewer";
import { DesignCanvas, designArtworkUrl } from "./DesignEditor";
import { SymbolIcon as Icon } from "./HomeArtwork";
import { eventWindow, type Occasion, type Store } from "./model";
import { HomeLink, Link } from "./shared";
import { useStore } from "./state";

export interface ReceivedCard {
  deliveryChannel?: "email" | "sms";
  senderName: string;
  recipientName: string;
  design: DesignDocument;
  sentAt: string;
  artUrl?: string;
  gift: { service: string; amountMinor: number; status: string } | null;
}

type Keepsake = {
  id: string;
  sender: string;
  recipient: string;
  title: string;
  occasion: string;
  channel: string;
  note: string;
  photo?: string;
  giftNote?: string;
  sentAt?: string;
  design: DesignDocument;
  artUrl?: string;
  event?: Occasion;
};

const examples = [
  ["Birthday", "SMS", "Jennifer Carlson", "Birthday Wishes", "Still the life of every party! Treat yourself to dinner on me.", "Venmo", "Birthday", /banner and cake/i],
  ["Wedding", "QR Box", "Uncle Marcus & Aunt Bea", "Botanical Wedding Wishes", "So proud to celebrate your wedding day. Wishing you a lifetime of joy!", "Zelle", "Wedding", /flower arch/i],
  ["Holiday", "Ecard", "Sarah & Jordan", "Holidays & Cheers to 2027", "Wishing your family warmth, light, and an amazing 2027!", "PayPal", "New Year", /flutes/i],
  ["Graduation", "Card Box", "Mom & Dad", "Class of 2026 Graduation", "From kindergarten to cap and gown—we could not be prouder of you!", "Zelle", "Graduation", /owl/i],
] as const;

function sampleKeepsakes(editions: Edition[]): Keepsake[] {
  return examples.map(([occasion, channel, sender, title, note, service, category, preferred]) => {
    const cover = publishedCards(editions, category, preferred)[0];
    const design = cardDesignWithNote(cover?.design ?? createDesign("card", category, "blank"), note);
    return {
      id: occasion, sender, recipient: "Maya", title, note, occasion, channel,
      photo: !cover && occasion === "Wedding" ? "/images/occasion-wedding.webp" : undefined,
      giftNote: service + " note", design: {
        ...design, blocks: design.blocks.map(b => b.id === "signature" ? { ...b, text: sender } : b),
      },
    };
  });
}

export function exampleRecipient(editions: Edition[]): ReceivedCard {
  const card = sampleKeepsakes(editions)[0];
  return { senderName: card.sender, recipientName: card.recipient, design: card.design,
    sentAt: "2026-12-24T14:00:00Z", gift: { service: "Venmo", amountMinor: 10000, status: "unconfirmed" } };
}

function fromMessage(card: ReceivedCard): Keepsake {
  const text = (id: string) => card.design.blocks.find(block => block.id === id)?.text.trim();
  return {
    id: "message", sender: card.senderName, recipient: card.recipientName, sentAt: card.sentAt,
    design: card.design, artUrl: card.artUrl, occasion: card.design.occasion, channel: card.deliveryChannel === "email" ? "Email" : "SMS",
    title: text("cover-greeting") || card.design.occasion + " card",
    note: text("message") || card.design.pages?.insideRight.text || "",
    giftNote: card.gift ? card.gift.service + " note" : undefined,
  };
}

// Only use cards and event-scoped gift states already returned to this host.
function hostKeepsakes(data: Store): Keepsake[] {
  const events = new Map(data.events.map(event => [event.id, event]));
  const gifts = new Map(data.gifts.filter(gift => gift.entryId).map(gift => [gift.entryId, gift]));
  return data.entries.flatMap((entry): Keepsake[] => {
    const event = events.get(entry.eventId);
    if (!event) return [];
    const gift = gifts.get(entry.id);
    const design = entry.design || reconstructStoredCard(event.type, entry.style === "ai-art" ? "blank" : entry.style);
    return [{
      id: entry.id, event, sender: entry.name, recipient: design.envelope?.to || event.hosts, sentAt: entry.createdAt,
      occasion: event.type, channel: "QR Box", note: entry.note, title: event.title, design,
      artUrl: entry.style === "ai-art" && entry.artId ? "/api/host/art/" + entry.artId : designArtworkUrl(design, undefined, true),
      giftNote: data.flags.gifts && gift?.eventId === event.id
        ? gift.status === "host-confirmed" ? "Host confirmed" : "Unconfirmed" : undefined,
    }];
  }).sort((a, b) => (b.sentAt || "").localeCompare(a.sentAt || ""));
}

const labels: Record<string, string> = {
  Wedding: "Weddings", Birthday: "Birthdays", Holiday: "Holidays", Graduation: "Grads",
};
const countLabel = (count: number) => count + (count === 1 ? " card" : " cards");

function excerpt(note: string) {
  const characters = Array.from(note);
  if (characters.length <= 42) return note;
  const start = characters.slice(0, 42).join("");
  return (characters[42].trim() ? start.replace(/\s+\S*$/, "") : start.trimEnd()) + "…";
}

function Cover({ card }: { card: Keepsake }) {
  return <span className="organizer-art" aria-hidden="true" inert>
    {card.photo ? <img loading="lazy" src={card.photo} alt="" /> :
      <DesignCanvas value={card.design} artUrl={card.artUrl} face="front" still thumbnail />}
  </span>;
}

function Reader({ card, close }: { card: Keepsake; close: () => void }) {
  const sheet = useRef<HTMLElement>(null);
  useEffect(() => {
    sheet.current?.focus({ preventScroll: true });
    sheet.current?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }, [card.id]);
  return <section id="vault-reader" ref={sheet} tabIndex={-1} aria-label="Selected keepsake card"
    onKeyDown={e => { if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector("dialog[open]")) close(); }}>
    <div className="organizer-line">
      <span className="organizer-badge">{card.giftNote || card.occasion}</span>
      <button type="button" className="organizer-close" aria-label="Close card preview" onClick={close}><Icon name="close" /></button>
    </div>
    <Cover card={card} />
    <div className="organizer-message">
      <h3>{card.title}</h3>
      <small>From {card.sender}</small>
      {card.note && <p>{card.note}</p>}
      <CardViewer design={card.design} artUrl={card.artUrl} sender={card.sender} recipient={card.recipient} sentAt={card.sentAt}
        note={card.note || undefined} sealed label="Open full screen" toolbarTitle={"From " + card.sender} />
      {card.event && <Link to={`/workspace/events/${card.event.id}/cards`}>Manage event cards</Link>}
    </div>
  </section>;
}

export function VaultOrganizer({ sample = false, received }: { sample?: boolean; received?: ReceivedCard }) {
  const { data } = useStore();
  const { catalog, catalogStatus, retry } = usePublishedCatalog(sample);
  const cards = useMemo(() => received ? [fromMessage(received)] : sample ? sampleKeepsakes(catalog.editions)
    : hostKeepsakes(data), [data, received, sample, catalog]);
  const [search, setSearch] = useState("");
  const [milestone, setMilestone] = useState("");
  const [chosen, setChosen] = useState("");
  const trigger = useRef<HTMLButtonElement | null>(null);
  const content = useRef<HTMLDivElement>(null);
  const query = search.trim().toLowerCase();
  const counts = new Map<string, number>();
  for (const card of cards) counts.set(card.occasion, (counts.get(card.occasion) || 0) + 1);
  const milestones = [...new Set([...Object.keys(labels), ...counts.keys()])].filter(key => counts.has(key));
  const active = counts.has(milestone) ? milestone : "";
  const visible = cards.filter(card => (!active || card.occasion === active) &&
    [card.sender, card.occasion, card.title, card.note, card.channel, card.giftNote].join(" ").toLowerCase().includes(query));
  const selected = visible.find(card => card.id === chosen);
  const events = sample || received ? [] : data.events;
  const event = events.find(item => eventWindow(item) === "open") ?? events[0];
  const open = event && eventWindow(event) === "open";
  const featured = sample ? "Maya & Leo’s Wedding" : event?.title;
  const inbox = received ? location.pathname : sample ? "/card-boxes/inbox" : event ? `/workspace/events/${event.id}/cards` : "/workspace";
  const qr = open ? { signEvent: event.id } : undefined;

  if (catalogStatus === "loading") return <p role="status">Loading sample cards…</p>;
  if (catalogStatus === "failed") return <button type="button" onClick={retry}>Retry loading sample cards</button>;
  return <div className="organizer">
    <header>
      <HomeLink />
      <nav aria-label="Card box navigation">
        <button type="button" aria-current="page" onClick={() => {
          content.current?.scrollTo({ top: 0, behavior: "instant" });
          content.current?.focus({ preventScroll: true });
        }}><Icon name="inventory_2" />Card Boxes</button>
        <Link to="/table-qr" state={qr}><Icon name="qr_code_2" />Event QR</Link>
        <Link to="/cards"><Icon name="edit_square" />Studio</Link>
        <Link to={inbox}><Icon name="sms" />Inbox</Link>
      </nav>
      <Link className="organizer-new" to="/cards"><Icon name="add" />New Card</Link>
    </header>

    <div ref={content} className="organizer-content" tabIndex={-1}>
      <div className="organizer-identity">
        <h1>{received ? "Digital Card Box" : "My Card Boxes"}</h1>
        <small>{countLabel(cards.length)} · {sample ? "Sample collection" : received ? "Private link" : "Zero attic clutter"}</small>
      </div>
      <div className="organizer-tools">
        <label className="organizer-search">
          <Icon name="search" />
          <input type="search" aria-label="Search senders, milestones, notes" placeholder="Sender, milestone or note"
            value={search} onChange={e => { setSearch(e.target.value); setChosen(""); }} />
        </label>
        <div role="group" aria-label="Card box milestones" className="organizer-filters">
          {["", ...milestones].map(name =>
            <button key={name} type="button" aria-pressed={active === name}
              onClick={() => { setMilestone(name); setChosen(""); }}>
              {name ? labels[name] || name : "All"} ({name ? counts.get(name) : cards.length})
            </button>)}
        </div>
      </div>

      {featured && <section className="organizer-feature" aria-label="Featured event card box">
        <img src={event ? coverPhotoUrl(event.cover) : "/images/occasion-wedding.webp"} alt="" />
        <div>
          <small>Event Card Box · {event ? open ? "QR Active" : eventWindow(event) : "Sample QR"}</small>
          <h2>{featured}</h2>
          <p>{countLabel(cards.filter(card => event ? card.event?.id === event.id : card.occasion === "Wedding").length)}</p>
        </div>
        <Link to={event && !open ? `/workspace/events/${event.id}/share` : "/table-qr"} state={qr}><Icon name="qr_code_2" />QR Sign</Link>
      </section>}

      <section className="organizer-list" aria-label="Saved keepsake cards">
        <div className="organizer-line"><h2>Saved Keepsakes</h2>
          <small role="status">{countLabel(visible.length)} shown</small>
        </div>
        {visible.map(card =>
          <button type="button" className="organizer-card" key={card.id} aria-expanded={chosen === card.id}
            aria-controls={chosen === card.id ? "vault-reader" : undefined} onClick={e => {
              trigger.current = e.currentTarget;
              setChosen(chosen === card.id ? "" : card.id);
            }}>
            <Cover card={card} />
            <span className="organizer-details">
              <span className="organizer-line">
                <small>{card.occasion} · {card.channel}</small>
                {card.giftNote && <span className="organizer-badge">{card.giftNote}</span>}
              </span>
              <strong>From {card.sender}</strong>
              <span>{card.note ? "“" + excerpt(card.note) + "”" : card.title}</span>
            </span>
          </button>)}
        {!visible.length && <p>{cards.length ? "No cards match your search or milestone." : "Cards from your events will appear here."}</p>}
      </section>

      {selected && <Reader card={selected} close={() => { setChosen(""); trigger.current?.focus(); }} />}
      <div className="organizer-exit">
        {received && <p>Keep the original text to reopen this private card.</p>}
        <Link to={sample ? "/workspace/card-boxes" : "/workspace"}>
          {sample && <Icon name="lock" />}{sample ? "Open My Card Boxes" : "Manage card boxes"}
        </Link>
      </div>
    </div>
  </div>;
}
