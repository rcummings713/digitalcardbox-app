import { useState } from "react";
import { useFittedBoard } from "./useFittedBoard";
import { paymentServices } from "../modules/gifts/public";
import { eventWindow, formatDate, type Occasion } from "./model";
import { copy, Link, QR } from "./shared";
import { useStore } from "./state";
import { SymbolIcon as Icon } from "./HomeArtwork";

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
] as const;
const sampleServices = ["Zelle", "Venmo", "PayPal"] as const;
const themes = { Blush: "#fce9ee", Mint: "#e6f4ec", Sky: "#e6f1fc", Butter: "#faf1c8" };

export function TableQr() {
  const { account, data, mode } = useStore();
  const [id, setId] = useState<string>(history.state?.signEvent || "");
  const events = (account || mode === "review") ? data.events.filter(e => eventWindow(e) === "open") : [];
  const event = events.find(e => e.id === id);
  const [fit, setFit] = useState(false);
  const frame = useFittedBoard(fit);
  return <>
    <div className="home-frame" ref={frame} data-fit={fit}>
      <div className="qr-design home-board">
        <div className="qr-main">
          <div className="qr-intro">
            <Link to="/"><Icon name="arrow_back" />Back to TheDigitalCardBox Home</Link>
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
    <button type="button" className="qr-zoom secondary" aria-pressed={fit} onClick={() => {
      frame.current?.querySelector("details.print-help")?.removeAttribute("open");
      setFit(!fit);
      window.scrollTo(0, 0);
    }}>{fit ? "Use full-size controls" : "Fit to screen"}</button>
  </>;
}

function SignDesigner({ event }: { event?: Occasion }) {
  const { account, data, configuration, notify } = useStore();
  const [occasion, setOccasion] = useState(event?.type ?? examples[0][0]);
  const [title, setTitle] = useState(event?.title ?? examples[0][1]);
  const [details, setDetails] = useState(event ? [formatDate(event.date), event.location].filter(Boolean).join(" · ") : examples[0][2]);
  const [message, setMessage] = useState(event ? "Scan to sign our digital card box" : "Scan to sign our digital card box & send a gift");
  const [format, setFormat] = useState(0);
  const [theme, setTheme] = useState(themes.Blush);
  const [hidden, setHidden] = useState<string[]>(event ? [] : ["Cash App"]);
  const url = event ? (configuration.publicSiteUrl || location.origin) + "/g/" + event.token : location.origin + "/sample-card-box";
  const services = event ? paymentServices.filter(service => data.flags.gifts && event.destinations.some(
    d => d.service === service && d.enabled && d.confirmed
  )) : sampleServices;
  const visible = (event ? services : [...sampleServices, "Cash App"]).filter(service => !hidden.includes(service));
  const toggle = (service: string) => setHidden(current => current.includes(service)
    ? current.filter(s => s !== service) : [...current, service]);
  const [,formatName,dimensions,w,h] = formats[format];
  return <div className="qr-columns">
    <section aria-label="QR Sign Customizer" className="qr-controls" id="sign-fields" tabIndex={-1}>
      <div>
        <div className="between"><h2>1. Event Details</h2><small>Updates live</small></div>
        {!event && <div className="sign-pills" role="group" aria-label="Milestone type">{examples.map(([name, heading, date]) =>
          <button type="button" key={name} aria-pressed={occasion === name} onClick={() => {
            setOccasion(name); setTitle(heading); setDetails(date);
          }}>{name}</button>)}</div>}
        <div className="sign-fields">
          <label>Event Title<input value={title} maxLength={100} onChange={e => setTitle(e.target.value)} /></label>
          <label>Date &amp; Venue<input value={details} maxLength={190} onChange={e => setDetails(e.target.value)} /></label>
          <label>Guest Sign Message<textarea rows={2} value={message} maxLength={120} onChange={e => setMessage(e.target.value)} /></label>
        </div>
      </div>
      <div>
        <h2>2. Display Format</h2>
        <div className="sign-formats">{formats.map(([icon, name], i) =>
          <button key={name} type="button" aria-pressed={format === i} onClick={() => setFormat(i)}><Icon name={icon} />{name}</button>)}</div>
      </div>
      <div className="sign-options">
        <div><h3>3. Card Theme</h3><div className="color-options">{Object.entries(themes).map(([name, color]) =>
          <button type="button" key={name} aria-label={name} aria-pressed={color === theme} onClick={() => setTheme(color)} style={{ backgroundColor: color }} />)}</div></div>
        <div><h3>4. Cash Gift Methods</h3>
          <div className="sign-pills" role="group" aria-label="Show on sign">{services.map(service => <button key={service} type="button"
            aria-pressed={visible.includes(service)} onClick={() => toggle(service)}>{service}{visible.includes(service) && " ✓"}</button>)}</div>
          {!services.length && <p>No gift methods enabled.</p>}
        </div>
      </div>
      <div className="sign-url"><Icon name="link" /><input aria-label="QR destination" readOnly value={url} onFocus={e => e.target.select()} />
        <button type="button" onClick={() => copy(url, notify)}>Copy Link</button></div>
    </section>
    <section className="qr-preview" id="sign-preview" tabIndex={-1} aria-label="Live QR Sign Preview">
      <div className="between">
        <small>{format === 0 ? "Tabletop Tent (5×7 in)" : formatName + " (" + dimensions + " in)"}</small>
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
            <p>Tap the QR code to download it.</p>
            {!event && <label><input type="checkbox" checked={!hidden.includes("Cash App")}
              onChange={() => toggle("Cash App")} />Show Cash App on the sample sign</label>}
            <Link to="/workspace">Open my card boxes</Link>
            {account && data.events.length > 0 && <nav aria-label="Invite and share">
              {data.events.map(item => <Link key={item.id} to={`/workspace/events/${item.id}/share`}>{item.title}</Link>)}
            </nav>}
          </div>
        </details>
      </div>
      <a className="qr-jump" href="#sign-fields">Edit sign ↑</a>
      <style>{`@media print { @page { size: ${w}in ${h}in; margin: 0 } }`}</style>
      <article className="designed-sign" data-long={title.length > 44 || details.length > 80 || message.length > 70}
        style={{ background: theme, aspectRatio: format === 0 ? undefined : w / h }}>
        <small>{occasion} Card Box</small>
        <div><h2>{title}</h2><p>{details}</p></div>
        <QR sign url={url} label={event ? "QR code for your private card box" : "QR code for the sample card box"} />
        <p>{message}</p>
        <div>{visible.length > 0 && <b>{visible.join(" · ")}</b>}<span>{event ? "Cards $2.99" : "Sample only"} · TheDigitalCardBox</span></div>
      </article>
      <div className="qr-actions">
        {event ? <Link className="primary" to={`/workspace/events/${event.id}/share`}>Back to Invite &amp; share</Link>
          : <Link className="primary" to={"/start?occasion=" + encodeURIComponent(occasion === "Bridal Shower" ? "Bridal shower" : occasion)}><Icon name="check_circle" />Create Event Card Box</Link>}
        <button className="secondary" type="button" onClick={() => window.print()}><Icon name="print" />Print-Ready Sign</button>
      </div>
    </section>
  </div>;
}
