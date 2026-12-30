import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { paymentServices } from "../modules/gifts/public";
import { eventWindow, formatDate, type Occasion } from "./model";
import { copy, Link } from "./shared";
import { useStore } from "./state";
import { SymbolIcon as Icon } from "./HomeArtwork";
import { TableSign } from "./TableSign";

const examples = [
  ["Wedding", "Maya & Leo’s Wedding", "Oct 18, 2026 · The Conservatory"],
  ["Graduation", "Jordan’s Graduation", "May 21, 2027 · Alumni Hall"],
  ["Birthday", "Happy 30th, Jordan!", "June 12, 2027 · The Garden"],
  ["Bridal Shower", "Sofia’s Bridal Shower", "April 17, 2027 · The Terrace"],
];
const formats = [
  ["table_restaurant", "Table Tent", "5 × 7", 5, 7],
  ["circle", "Welcome Easel", "8 × 10", 8, 10],
  ["mail", "E-Invite Card", "4 × 6", 4, 6],
  ["mail", "Invitation Insert", "3.5 × 5", 3.5, 5],
  ["qr_code_2", "QR code only", "4 × 4", 4, 4],
] as const;
const themes = { Blush: "#fce9ee", Mint: "#e6f4ec", Sky: "#e6f1fc", Butter: "#faf1c8" };

export function TableQr() {
  const { account, data, mode } = useStore();
  const [id, setId] = useState<string>(history.state?.signEvent || "");
  const events = (account || mode === "review") ? data.events.filter(e => eventWindow(e) === "open") : [];
  const event = events.find(e => e.id === id);
  return (
    <div className="home-frame">
      <div className="qr-design home-board">
        <div className="qr-main">
          <div className="qr-intro">
            <Link to={event ? `/workspace/events/${event.id}/share` : "/"}>
              <Icon name="arrow_back" />
              {event ? "Back to Invite & share" : "Back to TheDigitalCardBox Home"}
            </Link>
            <h1>Event QR Code Generator</h1>
            <div className="between">
              <p>Customize a scannable QR sign for restaurant tables, welcome easels, or digital e-invites so guests can send cards &amp; cash gifts ahead of time.</p>
              {!!events.length && <label className="event-picker">Choose your card box
                <select value={event?.id ?? ""} onChange={e => setId(e.target.value)}>
                  <option value="">Sample card box</option>
                  {events.map(e => <option key={e.id} value={e.id}>{e.title}</option>)}
                </select>
              </label>}
              <small><Icon name="check_circle" />No account required for guests</small>
            </div>
          </div>
          <a className="qr-jump" href="#sign-preview">View live sign ↓</a>
          <SignDesigner key={event?.id ?? "sample"} event={event} />
        </div>
      </div>
    </div>
  );
}

type SignEdits = Partial<{
  occasion: string;
  title: string;
  details: string;
  message: string;
  format: number;
  theme: string;
  hidden: string[];
  showPrice: boolean;
}>;

// Keep only presentation overrides in memory. Re-read the actual guest link,
// event details and eligible services from the host's workspace on each visit.
const SignContext = createContext<{
  edits: Record<string, SignEdits>;
  change: (id: string, patch: SignEdits) => void;
} | null>(null);

export function SignProvider({ children }: { children: ReactNode }) {
  const { account } = useStore();
  const [owner, setOwner] = useState(account?.id);
  const [edits, setEdits] = useState<Record<string, SignEdits>>({});
  if (owner !== account?.id) {
    setOwner(account?.id);
    setEdits({});
  }
  function change(id: string, patch: SignEdits) {
    setEdits(current => ({ ...current, [id]: { ...current[id], ...patch } }));
  }
  return <SignContext.Provider value={{ edits, change }}>{children}</SignContext.Provider>;
}

export function SignDesigner({ event, share = false }: { event?: Occasion; share?: boolean }) {
  const { account, data, configuration, notify } = useStore();
  const { edits, change } = useContext(SignContext)!;
  const id = event?.id ?? "sample";
  const update = (patch: SignEdits) => change(id, patch);
  const {
    occasion = event?.type ?? examples[0][0],
    title = event?.title ?? examples[0][1],
    details = event ? [formatDate(event.date), event.location].filter(Boolean).join(" · ") : examples[0][2],
    message = event ? "Scan to sign our digital card box" : "Scan to sign our digital card box & send a gift",
    format = 0, theme = themes.Blush, hidden = [], showPrice = true,
  } = edits[id] ?? {};
  const url = event ? (configuration.publicSiteUrl || location.origin) + "/g/" + event.token : location.origin + "/sample-card-box";
  const giftsAvailable = event && eventWindow(event) === "open" && data.flags.gifts;
  const services = event ? paymentServices.filter(service => giftsAvailable && event.destinations.some(
    d => d.service === service && d.enabled && d.confirmed
  )) : paymentServices;
  const visible = services.filter(service => !hidden.includes(service));
  const toggle = (service: string) => update({ hidden: hidden.includes(service)
    ? hidden.filter(s => s !== service) : [...hidden, service] });
  const [,formatName,dimensions,width,height] = formats[format];
  const plain = width === height;
  const methods = visible.join(" · ");
  const footer = (event ? (showPrice ? "Cards $2.99 · " : "") : "Sample only · ") + "TheDigitalCardBox";
  const sign = useMemo(() => ({
    url, width, height, theme, heading: occasion + " Card Box", title, details, message, methods, footer,
  }), [url, width, height, theme, occasion, title, details, message, methods, footer]);
  const label = share ? "QR code for this event’s guest link"
    : event ? "QR code for your private card box" : "QR code for the sample card box";
  const preview = <TableSign sign={sign} label={label} />;
  if (share) return <div className="share-sign">{preview}</div>;
  return <div className="qr-columns">
    <section aria-label="QR Sign Customizer" className="qr-controls" id="sign-fields" tabIndex={-1}>
      <div>
        <div className="between"><h2>1. Event Details</h2><small>Updates live</small></div>
        {!event && !plain && <div className="sign-pills" role="group" aria-label="Milestone type">{examples.map(([name, heading, date]) =>
          <button type="button" key={name} aria-pressed={occasion === name} onClick={() => {
            update({ occasion: name, title: heading, details: date });
          }}>{name}</button>)}</div>}
        <div className="sign-fields">
          <label>Event Title<input disabled={plain} value={title} maxLength={100} onChange={e => update({ title: e.target.value })} /></label>
          <label>Date &amp; Venue<input disabled={plain} value={details} maxLength={190} onChange={e => update({ details: e.target.value })} /></label>
          <label>Guest Sign Message<textarea disabled={plain} rows={2} value={message} maxLength={120} onChange={e => update({ message: e.target.value })} /></label>
        </div>
      </div>
      <div>
        <h2>2. Display Format</h2>
        <div className="sign-formats">{formats.map(([icon, name], i) =>
          <button key={name} type="button" aria-pressed={format === i} onClick={() => update({ format: i })}><Icon name={icon} />{name}</button>)}</div>
      </div>
      {plain ? <p>Only the black and white code will appear. Choose a sign format to restore your design.</p> : <>
      <div className="sign-options">
        <div><h3>3. Card Theme</h3><div className="color-options">{Object.entries(themes).map(([name, color]) =>
          <button type="button" key={name} aria-label={name} aria-pressed={color === theme} onClick={() => update({ theme: color })} style={{ backgroundColor: color }} />)}</div></div>
        <div><h3>4. Cash Gift Methods</h3>
          <div className="sign-pills" role="group" aria-label="Show on sign">{services.map(service => <button key={service} type="button"
            aria-pressed={visible.includes(service)} onClick={() => toggle(service)}>{service}{visible.includes(service) && " ✓"}</button>)}</div>
          {!services.length && <p>No gift methods enabled.</p>}
        </div>
      </div>
      {event && <label className="sign-price"><input type="checkbox" checked={showPrice} onChange={e => update({ showPrice: e.target.checked })} /> Include the $2.99 card price</label>}
      </>}
      <div className="sign-url"><Icon name="link" /><input aria-label="QR destination" readOnly value={url} onFocus={e => e.target.select()} />
        <button type="button" onClick={() => copy(url, notify)}>Copy Link</button></div>
    </section>
    <section className="qr-preview" id="sign-preview" tabIndex={-1} aria-label="Live QR Sign Preview">
      <div className="between">
        <small>{plain && !event && "Sample · "}{format === 0 ? "Tabletop Tent (5×7 in)" : formatName + " (" + dimensions + " in)"}</small>
        <details className="print-help" onKeyDown={e => {
          if (e.key === "Escape") {
            e.currentTarget.open = false;
            e.currentTarget.querySelector("summary")?.focus();
          }
        }}>
          <summary title="How to print your sign"><span>Ready to Print</span></summary>
          <div>
            <h3>How to print your sign</h3>
            <p>Publish your card box, select the event here and check the code on your phone before printing. Use actual size and turn off browser headers and footers. Changes here affect the sign only.</p>
            <p>Download saves the full preview as a PNG. Choose QR code only for a plain code. Your edits last until you reload or sign out.</p>
            <Link to="/workspace">Open my card boxes</Link>
            {account && data.events.length > 0 && <nav aria-label="Invite and share">
              {data.events.map(item => <Link key={item.id} to={`/workspace/events/${item.id}/share`}>{item.title}</Link>)}
            </nav>}
          </div>
        </details>
      </div>
      <a className="qr-jump" href="#sign-fields">Edit sign ↑</a>
      {preview}
      <div className="qr-actions">
        {event ? <Link className="primary" to={`/workspace/events/${event.id}/share`}>Back to Invite &amp; share</Link>
          : <Link className="primary" to={"/start?occasion=" + encodeURIComponent(occasion === "Bridal Shower" ? "Bridal shower" : occasion)}><Icon name="check_circle" />Create Event Card Box</Link>}
      </div>
    </section>
  </div>;
}
