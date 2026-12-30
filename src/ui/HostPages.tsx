import { textLimits } from "../modules/limits";
import { FieldLimit } from "./FieldLimit";
import { coverPhotoUrl } from "../modules/events/covers";
import { CoverPicker, useCoverPhoto } from "./CoverPicker";
import { CardViewer } from "./CardViewer";
import { reconstructStoredCard } from "../modules/design/contracts";
import { SignDesigner } from "./EventQr";
import { EventStationery } from "./EventStationery";
import { paymentServices } from "../modules/gifts/public";
import { DesignStudio } from "./DesignStudio";
import { DesignCanvas, readDesignDraft } from "./DesignEditor";
import { cardArchive } from "../modules/media/archive";
import { validIdentifier, fictionalIdentifier } from "../modules/gifts/routing";
import { flushSync } from "react-dom";
import { useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import {
  eventTypes,
  eventWindow,
  formatDate,
  uid,
} from "./model";
import type { Destination, Entry, Occasion } from "./model";
import { request } from "./api";
import type { SessionResponse } from "./api";
import {
  Card,
  Empty,
  Heading,
  Link,
  Notice,
  QR,
  Status,
  copy,
  download,
  go,
} from "./shared";
import { useStore } from "./state";
import { EventBook } from "./EventBook";

export function Workspace({ children }: { children?: ReactNode }) {
  const { data } = useStore();
  const counts = new Map<string, number>();
  for (const entry of data.entries)
    counts.set(entry.eventId, (counts.get(entry.eventId) ?? 0) + 1);
  return (
    <div className="box-workspace">
      <Heading title="My Card Boxes" action={data.flags.newEvents &&
        <Link to="/workspace/new" className="primary">Create a card box <span aria-hidden="true">+</span></Link>
      } />
      <nav className="box-views" aria-label="My Card Boxes">
        <Link to="/workspace" aria-current={!children ? "page" : undefined}>
          All boxes <span>{data.events.length}</span>
        </Link>
        <Link to="/workspace/inbox" aria-current={children ? "page" : undefined}>
          Inbox <span>{data.entries.length}</span>
        </Link>
      </nav>
      {children ?? (data.events.length ? (
        <div className="event-grid">
          {data.events.map(event => {
            const base = `/workspace/events/${event.id}`;
            const count = counts.get(event.id) ?? 0;
            const status = eventWindow(event);
            return (
              <article className="event-tile" data-status={status} key={event.id} aria-label={event.title}>
                <Link to={base + "/overview"} aria-label={`Open ${event.title}`}>
                  <img src={coverPhotoUrl(event.cover)} loading="lazy" alt="" />
                  <div>
                    <div className="row-between">
                      <p className="eyebrow">{event.type}</p>
                      <Status>{status}</Status>
                    </div>
                    <h2 className="workspace-event-title" title={event.title}>{event.title}</h2>
                    <p>{formatDate(event.date)} · {count} {count === 1 ? "card" : "cards"}</p>
                  </div>
                </Link>
                <div className="box-actions">
                  <Link to={base + "/cards"} aria-label={`Inbox for ${event.title}`}>Inbox</Link>
                  <Link to={base + "/edit"} aria-label={`Edit ${event.title}`}>Edit</Link>
                  <Link to={base + "/share"} aria-label={`Share & QR for ${event.title}`}>Share &amp; QR</Link>
                </div>
              </article>
            );
          })}
        </div>
      ) : data.flags.newEvents ? (
        <Empty title="Create your first card box">
          <p>Choose an occasion, then share its link or QR code to start collecting cards.</p>
        </Empty>
      ) : <Empty title="New card boxes are paused"><p>Please check back later.</p></Empty>)}
    </div>
  );
}
export function EventForm({ event, startWithoutAccount = false }: { event?: Occasion; startWithoutAccount?: boolean }) {
  const { data, actions, notify, busy, account } = useStore();
  const localTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const timezones = [...new Set([localTimezone, "America/New_York", "America/Chicago",
    "America/Denver", "America/Los_Angeles", "Europe/London", "Europe/Paris",
    "Asia/Tokyo", "Australia/Sydney", "UTC", ...(event ? [event.timezone] : [])])];

  const [type, setType] = useState(
    event?.type ||
      new URLSearchParams(location.search).get("occasion") ||
      "Wedding",
  );
  const [hostNames, setHostNames] = useState(event?.hosts || "");
  const [title, setTitle] = useState(event?.title || "");
  const [eventLocation, setEventLocation] = useState(event?.location || "");
  const [welcome, setWelcome] = useState(event?.welcome ||
    "We’re so glad you’re here. Leave us a little note, a memory, or your wishes for the days ahead.");
  const [setUpGifts, setSetUpGifts] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [previewDate, setPreviewDate] = useState(event?.date || "");
  const cover = useCoverPhoto(type, event?.cover);
  const [error, setError] = useState("");
  const locked =
    !!event &&
    (!!event.locked || data.entries.some((x) => x.eventId === event.id));
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || cover.busy) return;
    const f = new FormData(e.currentTarget);
    const date = String(f.get("date") || event?.date);
    const title = String(f.get("title")).trim();
    const hosts = String(f.get("hosts")).trim();
    if (!title || !hosts) {
      setError("Add an occasion title and host name.");
      return;
    }
    if (!date || !Number.isFinite(new Date(date).getTime())) {
      setError("Choose a valid date.");
      return;
    }
    if (type === "One-off occasion" && !locked) {
      const days =
        (new Date(date + "T12:00:00Z").getTime() - Date.now()) / 86400000;
      if (days < 0 || days > 90) {
        setError("Choose a closing date within the next 90 days.");
        return;
      }
    }
    setError("");
    const selectedCover = await cover.save();
    if (!selectedCover) return;
    const created: Occasion = {
      id: event?.id || uid(),
      token: event?.token || uid(),
      title,
      hosts,
      type: locked ? event!.type : type,
      date,
      timezone: String(f.get("timezone") || event?.timezone),
      location: String(f.get("location")).trim(),
      welcome: String(f.get("welcome")).trim(),
      cover: selectedCover,
      status: event?.status || "draft",
      bookLayout: event?.bookLayout,
      destinations: event?.destinations || [],
      invitation:
        event?.invitation ||
        (new URLSearchParams(location.search).get("design") === "invitation"
          ? readDesignDraft("invitation") || undefined
          : undefined),
      saveTheDate:
        event?.saveTheDate ||
        (new URLSearchParams(location.search).get("design") === "save-the-date"
          ? readDesignDraft("invitation", "save-the-date") || undefined
          : undefined),
    };
    if (!event)
      for (const field of ["invitation", "saveTheDate"] as const) {
        const design = created[field];
        if (design)
          created[field] = {
            ...design,
            occasion: created.type,
            blocks: design.blocks.map((block) =>
              block.id === "title"
                ? { ...block, text: title }
                : block.id === "details"
                  ? {
                      ...block,
                      text:
                        formatDate(date) +
                        (created.location ? "\n" + created.location : ""),
                    }
                  : block,
            ),
          };
      }
    if (startWithoutAccount && !account && !(await actions.startReview())) return;
    const saved = await actions.saveEvent(created);
    if (!saved) return;
    notify(
      event
        ? "Your event details have been saved."
        : "Your card box is ready to make your own.",
    );
    const nextTab = created.saveTheDate && new URLSearchParams(location.search).get("design") === "save-the-date"
      ? "save-the-date"
      : created.invitation ? "invitation" : "overview";
    const base = `/workspace/events/${saved.id}`;
    if (!event && data.flags.gifts && setUpGifts) {
      go(base + "/gift-setup", { nextTab });
    } else {
      go(`${base}/${nextTab}`);
    }
  }
  if (!event && !data.flags.newEvents)
    return (
      <Empty title="New card boxes are paused">
        <p>Your existing card boxes are still here.</p>
        <Link to="/workspace" className="secondary">
          Back to my card boxes
        </Link>
      </Empty>
    );
  if (startWithoutAccount && !hasStarted) {
    return <section className="audit-reading audit-start-first">
      <Heading title="What are we celebrating?" />
      <form className="panel form-panel" onSubmit={e => {
        e.preventDefault();
        if (hostNames.trim()) { setTitle(hostNames); setHasStarted(true); }
      }}>
        {startWithoutAccount && (
          <div className="audit-filters" role="group" aria-label="Featured occasions">
            {["Wedding", "Bridal shower", "Baby shower", "Graduation", "Birthday", "Sweet 16", "Retirement", "Wake / Celebration of Life"].map(occasion => (
              <button key={occasion} type="button" aria-pressed={type === occasion} onClick={() => setType(occasion)}>
                {occasion === "Wake / Celebration of Life" ? "Celebration of life" : occasion}
              </button>
            ))}
          </div>
        )}
        <details>
          <summary>More occasions</summary>
          <label htmlFor="audit-start-type">Occasion</label>
          <select id="audit-start-type" value={type} onChange={e => setType(e.target.value)}>
            {eventTypes.map(occasion => <option key={occasion}>{occasion}</option>)}
          </select>
        </details>
        <label htmlFor="audit-start-name">Host name or names</label>
        <input id="audit-start-name" autoComplete="name" required maxLength={textLimits.hostNames} value={hostNames}
          aria-describedby="start-host-name-limit"
          onChange={e => setHostNames(e.target.value)} />
        <FieldLimit id="start-host-name-limit" limit={textLimits.hostNames} value={hostNames} />
        <button className="primary">Continue</button>
      </form>
    </section>;
  }
  return (
    <>
      <Heading
        eyebrow={event ? "Event details" : undefined}
        title={
          event || startWithoutAccount ? "Card box details" : "What are we celebrating?"
        }
      />
      <div className={startWithoutAccount ? "audit-create-layout" : undefined}>
      <form className="panel form-panel" onSubmit={submit}>

        {!event && <p>Cards cost guests $2.99. Invitations are free.</p>}
        <div className="form-grid">
          <div>
            <label htmlFor="event-type">Occasion</label>
            <select
              id="event-type"
              name="type"
              value={type}
              disabled={locked}
              onChange={(e) => setType(e.target.value)}
            >
              {eventTypes.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="event-title">Card box title</label>
            <input
              id="event-title"
              name="title"
              required
              maxLength={textLimits.eventTitle}
              value={title}
              onChange={e => setTitle(e.target.value)}
              aria-describedby="event-title-limit"
              placeholder="Alex & Maya"
            />
            <FieldLimit id="event-title-limit" value={title} limit={textLimits.eventTitle} />
          </div>
          <div>
            <label htmlFor="event-hosts">Host name or names</label>
            <input
              id="event-hosts"
              name="hosts"
              required
              maxLength={textLimits.hostNames}
              value={hostNames}
              aria-describedby="event-hosts-limit"
              onChange={e => setHostNames(e.target.value)}
              placeholder="How guests know you"
            />
            <FieldLimit id="event-hosts-limit" value={hostNames} limit={textLimits.hostNames} />
          </div>
          <div>
            <label htmlFor="event-date">
              {type === "One-off occasion" ? "Closing date" : "Event date"}
            </label>
            <input
              id="event-date"
              name="date"
              type="date"
              required
              disabled={locked}
              value={previewDate}
              onChange={e => setPreviewDate(e.target.value)}
              aria-describedby={locked ? "locked-date" : undefined}
            />
          </div>
          <div>
            <label htmlFor="event-timezone">Event time zone</label>
            <select
              id="event-timezone"
              name="timezone"
              disabled={locked}
              defaultValue={event?.timezone || localTimezone}
            >
              {timezones.map((zone) => (
                <option key={zone}>{zone}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="event-location">
              Location <span className="optional">optional</span>
            </label>
            <input
              id="event-location"
              name="location"
              maxLength={textLimits.eventLocation}
              value={eventLocation}
              onChange={e => setEventLocation(e.target.value)}
              aria-describedby="event-location-limit"
            />
            <FieldLimit id="event-location-limit" value={eventLocation} limit={textLimits.eventLocation} />
          </div>
        </div>
        {locked && (
          <p className="small" id="locked-date">
            The date and occasion are locked after the first contribution.
            Contact support for a correction.
          </p>
        )}
        <label htmlFor="event-welcome">A welcome for your guests</label>
        <textarea
          id="event-welcome"
          name="welcome"
          rows={4}
          maxLength={textLimits.welcomeNote}
          value={welcome}
          onChange={e => setWelcome(e.target.value)}
          aria-describedby="event-welcome-limit"
        />
        <FieldLimit id="event-welcome-limit" value={welcome} limit={textLimits.welcomeNote} />
        <CoverPicker cover={cover} disabled={busy}
          hasInvitation={!!event?.invitation || new URLSearchParams(location.search).get("design") === "invitation"} />
        <p className="small audit-desktop">
          {type === "One-off occasion"
            ? "Your page accepts contributions until the closing date, within 90 days of publishing."
            : "Cards and photos close 90 days after your event. " +
              (type === "Wedding"
                ? "Wedding gifts can stay open for 12 months."
                : "Gifts close with contributions.")}{" "}
          Your card box remains available to you.
        </p>
        {!event && data.flags.gifts && (
          <label className="check">
            <input type="checkbox" checked={setUpGifts} onChange={e => setSetUpGifts(e.target.checked)} />
            <span>Set up optional gifts with Cash App, Venmo, Zelle, or PayPal</span>
          </label>
        )}
        {error && (
          <p role="alert" className="field-error">
            {error}
          </p>
        )}
        <div className="buttons">
          <button className="primary" disabled={busy || cover.busy}>
            {cover.status || (busy
              ? "Saving…"
              : event
                ? "Save event details"
                : "Create card box")}
          </button>
          <Link
            className="secondary"
            to={event ? `/workspace/events/${event.id}/overview` : "/workspace"}
          >
            Cancel
          </Link>
        </div>
      </form>
      {startWithoutAccount && (
        <aside className="panel audit-create-preview" aria-label="Guest landing preview">
          <img src={cover.preview} alt="" width="450" height="240" />
          <p className="eyebrow">Leave a card for</p>
          <h2>{hostNames || "Your host names"}</h2>
          {previewDate && <p>{formatDate(previewDate)}</p>}
          <p>Cards are $2.99 each.</p>
        </aside>
      )}
      </div>
    </>
  );
}
export function EventWorkspace({ id, tab }: { id: string; tab: string }) {
  const { data } = useStore();
  const event = data.events.find((x) => x.id === id);
  if (!event)
    return (
      <Empty title="Card box not found">
        <Link to="/workspace">Back to my card boxes</Link>
      </Empty>
    );
  const base = `/workspace/events/${id}`;
  const tabs = [
    ["overview", "Overview"],
    ["edit", "Event details"],
    ["invitation", "Design template"],
    ["share", "Invite & share"],
    ["cards", "Cards & notes"],
    ["gifts", "Gift matching"],
    ["book", "Event book"],
    ["settings", "Event settings"],
  ];
  return (
    <div className="workspace-layout">
      <aside className="workspace-sidebar">
        <Link to="/workspace" className="back-link">
          ← Back to my card boxes
        </Link>
        <p className="eyebrow">{event.type}</p>
        <h2 className="workspace-event-title" title={event.title}>{event.title}</h2>
        <nav aria-label="Manage event">
          {tabs.map(([slug, title]) => (
            <Link
              key={slug}
              to={`${base}/${slug}`}
              aria-current={tab === slug ? "page" : undefined}
            >
              {title}
            </Link>
          ))}
        </nav>
        <div className="sidebar-note">
          <span aria-hidden="true">♡</span>
          <p>
            Keep the words.
            <br />
            Keep the feeling.
          </p>
        </div>
      </aside>
      <nav className="audit-phone audit-workspace-tabs" aria-label="Card box tabs">
        {([["overview", "Overview", "⌂"], ["cards", "Cards", "▤"], ["share", "Share", "↗"], ["settings", "Settings", "⚙"]] as const).map(([slug, label, icon]) => (
          <Link key={slug} to={`${base}/${slug}`} aria-current={tab === slug ? "page" : undefined}><span aria-hidden="true">{icon}</span>{label}</Link>
        ))}
      </nav>
      <div className="workspace-content">
        <details className="audit-phone audit-host-tools">
          <summary>Card box tools</summary>
          <nav aria-label="More card box tools">
            <Link to="/workspace">My Card Boxes</Link>
            {tabs.filter(([slug]) => !["overview", "cards", "share", "settings"].includes(slug)).map(([slug, title]) => (
              <Link key={slug} to={`${base}/${slug}`}>{title}</Link>
            ))}
          </nav>
        </details>
        {tab === "overview" ? (
          <Overview event={event} />
        ) : tab === "edit" ? (
          <EventForm event={event} />
        ) : tab === "invitation" ? (
          <DesignStudio key="invitation" kind="invitation" event={event} />
        ) : tab === "save-the-date" ? (
          <DesignStudio
            key="save-the-date"
            kind="invitation"
            variant="save-the-date"
            event={event}
          />
        ) : tab === "share" ? (
          <Share event={event} />
        ) : tab === "gift-setup" ? (
          <GiftSetup event={event} base={base} />
        ) : tab === "cards" ? (
          <CardsInbox event={event} />
        ) : tab === "gifts" ? (
          <Gifts event={event} />
        ) : tab === "book" ? (
          <EventBook event={event} />
        ) : tab === "settings" ? (
          <EventSettings event={event} />
        ) : (
          <Empty title="Page not found">
            <Link to={base + "/overview"}>Back to overview</Link>
          </Empty>
        )}
      </div>
    </div>
  );
}
function Overview({ event }: { event: Occasion }) {
  const { data, actions, busy } = useStore();
  const entries = data.entries.filter((x) => x.eventId === event.id);
  const gifts = data.gifts.filter((x) => x.eventId === event.id);
  const base = `/workspace/events/${event.id}`;
  return (
    <>
      <Heading
        eyebrow={event.type + " · " + formatDate(event.date)}
        title={event.title}
        action={<Status>{eventWindow(event)}</Status>}
      >
        <p className="audit-desktop">A place for all the love coming your way.</p>
      </Heading>
      <div className="stat-grid">
        <div>
          <strong>{entries.length}</strong>
          <span>Cards & notes</span>
        </div>
        <div>
          <strong>{entries.filter((x) => x.photo).length}</strong>
          <span>Photos to keep</span>
        </div>
        <div>
          <strong>
            {gifts.filter((x) => x.status === "unconfirmed").length}
          </strong>
          <span>Gifts to check</span>
        </div>
      </div>
      <div className="dashboard-split overview-panels">
        {event.status === "draft" && (
          <section className="panel overview-checklist">
            <h2>Before you publish</h2>
            <ul>
              <li>{event.welcome ? "Welcome note added" : "Add a welcome note"}</li>
              <li>{event.invitation ? "Invitation design saved" : "Choose an invitation design (optional)"}</li>
              <li>{event.destinations.some(destination => destination.enabled && destination.confirmed)
                ? "Gift service enabled" : "Gift setup is optional"}</li>
              <li><Link to="/sample-card-box">See a sample guest card</Link></li>
            </ul>
            <button type="button" className="primary" disabled={busy} onClick={async () => {
              if (await actions.updateEvent(event.id, { status: "published" })) go(base + "/share");
            }}>Publish card box</button>
          </section>
        )}
        <section className="panel">
          <h2>Manage your card box</h2>
          <div className="action-list">
            {data.flags.gifts && <Link to={base + "/gift-setup"}>Set up gift services <span aria-hidden="true">›</span></Link>}
            <Link to={base + "/edit"}>

              <div>
                <strong>Perfect the details</strong>
                <p className="audit-desktop">Edit event details</p>
              </div>

            </Link>
            <Link to={base + "/share"}>

              <div>
                <strong>Invite your people</strong>
                <p className="audit-desktop">Share your link</p>
              </div>

            </Link>
            <Link to={base + "/book"}>

              <div>
                <strong>Open your event book</strong>
                <p className="audit-desktop">View both layouts</p>
              </div>

            </Link>
          </div>
        </section>
        <section className="panel audit-desktop">
          <p className="eyebrow">The latest kind words</p>
          {entries.length ? (
            <>
              <blockquote className="featured-quote">
                “{entries[0].note}”
              </blockquote>
              <p className="small">— {entries[0].name}</p>
              <Link to={base + "/cards"} className="text-link">
                Read event cards
              </Link>
            </>
          ) : (
            <Empty title="The first note is on its way">
              <p>Share your invitation to bring your people in.</p>
            </Empty>
          )}
        </section>
      </div>
    </>
  );
}
function Share({ event }: { event: Occasion }) {
  const { actions, notify, mode, busy, configuration } = useStore();
  const url =
    (configuration.publicSiteUrl || location.origin) + "/g/" + event.token;
  async function publish() {
    if (await actions.updateEvent(event.id, { status: "published" }))
      notify(
        mode === "server"
          ? "Your guest link is ready to share."
          : "Your guest link is available in this browser.",
      );
  }
  return (
    <div className="audit-host-share">
      <Heading title="Invite & share" />
      <section className="panel">
        <h2>Guest link and QR</h2>
        <p>Cards cost guests $2.99. Invitations are free.</p>
        <Link
          to={`/workspace/events/${event.id}/invitation`}
          className="text-link"
        >
          Preview guest design
        </Link>
        <p className="audit-desktop">Share this private link directly with your guests.</p>
        {event.status === "draft" ? (
          <>
            <Notice>
              Publish to share your link.
            </Notice>
            <button className="primary" onClick={publish} disabled={busy}>
              Publish guest link
            </button>
          </>
        ) : (
          <>
            <label htmlFor="share-link">Guest invitation link</label>
            <div className="input-action">
              <input id="share-link" value={url} readOnly />
              <button className="primary" onClick={() => copy(url, notify)}>
                Copy link
              </button>
            </div>
            <div className="buttons">
              <button
                type="button"
                className="secondary"
                disabled={event.status !== "published"}
                onClick={async () => {
                  if (!navigator.share) {
                    await copy(url, notify);
                    return;
                  }
                  try {
                    await navigator.share({
                      title: event.title,
                      text: `You’re invited to ${event.title}.`,
                      url,
                    });
                  } catch (error) {
                    if (!(
                      error instanceof DOMException &&
                      error.name === "AbortError"
                    ))
                      notify(
                        "Sharing is unavailable. Copy your invitation link instead.",
                      );
                  }
                }}
              >
                Share invitation
              </button>
              <button
                className="secondary"
                onClick={() =>
                  copy(
                    `We’d love a little note from you. Join ${event.title}: ${url}`,
                    notify,
                  )
                }
              >
                Copy invitation wording
              </button>
            </div>
            <div className="share-qr">
              <SignDesigner event={event} share />
              <div className="share-sign-details">
                <h3>Event QR code</h3>
                <div className="sign-actions">
                  {eventWindow(event) === "open" && <Link className="text-link qr-customize" to="/table-qr" state={{ signEvent: event.id }}>Customize QR sign</Link>}
                </div>
                <p className="audit-desktop">
                  Print or download the design shown here. It opens the same guest invitation as your link.
                </p>
                <p className="small audit-desktop">
                  {mode === "server"
                    ? configuration.hosted
                      ? "This live invitation opens on another phone or browser. The QR contains the same private guest link; it never contains a payment identifier."
                      : "Use the network address shown when the app starts for another phone on the same Wi-Fi. A localhost address cannot open on someone else’s phone."
                    : "For this design review, open the link in the same browser and device. Custom card boxes are stored on this device."}
                </p>
              </div>
            </div>
          </>
        )}
      </section>
      <EventStationery key={event.id} event={event} />
      <section className="panel save-the-date-share">
        <h2>Save the date</h2>
        <p className="audit-desktop">
          Give your guests time to plan. Your save-the-date belongs to this
          event and uses the same private, revocable invitation link.
        </p>
        <Link
          className="text-link"
          to={`/workspace/events/${event.id}/save-the-date`}
        >
          Edit save-the-date
        </Link>
        {event.saveTheDate && event.status === "published" ? (
          <>
            <label htmlFor="save-the-date-link">Save-the-date link</label>
            <div className="input-action">
              <input
                id="save-the-date-link"
                readOnly
                value={url + "/save-the-date"}
              />
              <button
                className="primary"
                onClick={() => copy(url + "/save-the-date", notify)}
              >
                Copy save-the-date link
              </button>
            </div>
            <div className="buttons">
              <Link
                className="secondary"
                to={`/g/${event.token}/save-the-date`}
              >
                Preview save-the-date
              </Link>
              <button
                type="button"
                className="secondary"
                onClick={async () => {
                  if (!navigator.share) {
                    await copy(url + "/save-the-date", notify);
                    return;
                  }
                  try {
                    await navigator.share({
                      title: event.title,
                      text: `Save the date for ${event.title}.`,
                      url: url + "/save-the-date",
                    });
                  } catch (error) {
                    if (!(
                      error instanceof DOMException &&
                      error.name === "AbortError"
                    ))
                      notify("Copy the save-the-date link to share it.");
                  }
                }}
              >
                Share save-the-date
              </button>
            </div>
            <QR
              url={url + "/save-the-date"}
              label="QR code for this event’s save-the-date"
            />
          </>
        ) : (
          <p className="small">
            Save your design and publish the card box to share a live
            save-the-date link and QR.
          </p>
        )}
      </section>
    </div>
  );
}
function CardsInbox({ event }: { event: Occasion }) {
  const { data, actions, notify, busy, mode, configuration } = useStore();
  const payToKeep = configuration.billing.payToKeep;
  const [canExport, setCanExport] = useState(false);
  useEffect(() => {
    if (!payToKeep) return;
    let active = true;
    request<{ active: boolean }>(`/api/billing/access/${event.id}`)
      .then(result => { if (active) setCanExport(result.active); })
      .catch(() => {});
    return () => { active = false; };
  }, [payToKeep, event.id]);
  const [gallery, setGallery] = useState(false);
  const [opened, setOpened] = useState("");
  const [activeCard, setActiveCard] = useState<string>();
  const vaultGrid = useRef<HTMLDivElement>(null);
  const press = useRef<{ timer: number; x: number; y: number } | null>(null);
  function cancelPress() {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
  }
  useEffect(() => () => { if (press.current) window.clearTimeout(press.current.timer); }, []);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState("newest");
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [anchor, setAnchor] = useState<string>();
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const [printCards, setPrintCards] = useState<Entry[]>([]);
  const [imagesOnly, setImagesOnly] = useState(false);
  const matches: Record<string, (entry: Entry) => boolean> = {
    all: () => true,
    unread: entry => !entry.openedAt,
    favorites: entry => !!entry.favorite,
    book: entry => entry.consent && !entry.hidden,
    hidden: entry => !!entry.hidden,
    private: entry => !entry.consent || entry.hidden,
    thanks: entry => !entry.thanked,
  };
  const entries = data.entries.filter(entry => entry.eventId === event.id && (entry.id === activeCard || (
    `${entry.name} ${entry.note}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()) &&
    matches[filter](entry)))).sort((a, b) => {
    if (sort === "name") return a.name.localeCompare(b.name);
    if (sort === "relationship") return (a.relationship ?? "").localeCompare(b.relationship ?? "") || a.name.localeCompare(b.name);
    return sort === "oldest" ? a.createdAt.localeCompare(b.createdAt) : b.createdAt.localeCompare(a.createdAt);
  });
  const design = (entry: Entry) => entry.design || reconstructStoredCard(event.type, entry.style === "ai-art" ? "blank" : entry.style);
  const artwork = (entry: Entry) => entry.artId && entry.style === "ai-art" ? `/api/host/art/${entry.artId}`
    : entry.design?.artId ? `/api/host/studio-art/${entry.design.artId}` : undefined;
  const date = (entry: Entry) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(new Date(entry.createdAt));
  const toggleSelection = (id: string, range = false) => {
    const first = entries.findIndex(entry => entry.id === anchor);
    const last = entries.findIndex(entry => entry.id === id);
    setSelected(current => range && first >= 0
      ? [...new Set([...current, ...entries.slice(Math.min(first, last), Math.max(first, last) + 1).map(entry => entry.id)])]
      : current.includes(id) ? current.filter(value => value !== id) : [...current, id]);
    setAnchor(id);
  };
  async function organize(action: "hide" | "restore" | "favorite" | "thank", description: string) {
    if (await actions.moderateCards(event.id, selected, action)) notify(`${selected.length} cards ${description}.`);
  }
  async function exportCards(format: "pdf" | "csv" | "zip" | "archive") {
    setExporting(true);
    setExportError("");
    let printing = false;
    try {
      let cards = data.entries.filter(
        (x) => x.eventId === event.id && !x.hidden,
      );
      if (mode === "server") {
        const session = await request<SessionResponse>("/api/session");
        cards = [];
        let cursor: string | null = null;
        let expected: number | undefined;
        const seen = new Set<string>();
        const cursors = new Set<string>();
        do {
          const page: { entries: Entry[]; total: number; nextCursor: string | null } =
            await request(`/api/host/events/${event.id}/export`, {
              method: "POST",
              body: JSON.stringify(cursor ? { cursor } : {}),
            }, session.csrfToken);
          if (expected !== undefined && expected !== page.total)
            throw new Error("The card box changed. Start the export again.");
          expected = page.total;
          for (const entry of page.entries) {
            if (entry.eventId !== event.id || seen.has(entry.id))
              throw new Error("Your export could not be completed. Please try again.");
            seen.add(entry.id);
            cards.push(entry);
          }
          cursor = page.nextCursor;
          if (cursor && (cursors.has(cursor) || page.entries.length === 0))
            throw new Error("Your export could not be completed. Please try again.");
          if (cursor) cursors.add(cursor);
        } while (cursor);
        if (cards.length !== expected)
          throw new Error("Your export is incomplete. Please try again.");
      }
      if (format === "archive") {
      const saved = await cardArchive(event.title, cards);
      download(
        "TheDigitalCardBox-Card-Box.json",
        JSON.stringify(saved, null, 2),
        "application/json",
      );
      notify(
        "Your cards and animations are saved together. Keep the file somewhere private.",
      );
      } else if (format === "csv") {
        const csv = (value: string) => '"' + (/^\s*[=+@-]|^[\t\r]/.test(value) ? "'" : "") + value.replaceAll('"', '""') + '"';
        const rows = cards.map(entry => [
          entry.name, entry.relationship ?? "", entry.createdAt.slice(0, 10),
          data.gifts.some(gift => gift.eventId === event.id && gift.entryId === entry.id && gift.status === "host-confirmed") ? "yes" : "no",
          entry.thanked ? "yes" : "no",
        ].map(csv).join(","));
        download("TheDigitalCardBox-thank-you-list.csv", ["Name,Relationship,Date sent,Gift recorded,Thanked", ...rows].join("\r\n"), "text/csv");
      } else {
        if (!cards.length) throw new Error("There are no cards to print.");
        flushSync(() => { setImagesOnly(format === "zip"); setPrintCards(cards); });
        await document.fonts.ready;
        await Promise.allSettled([...document.querySelectorAll<HTMLImageElement>(".vault-print img")].map(image => image.decode()));
        if (format === "pdf") {
          window.addEventListener("afterprint", () => setPrintCards([]), { once: true });
          window.print();
          printing = true;
        }
        else {
          const { saveCardImages } = await import("./card-image-export");
          const faces = [...document.querySelectorAll<HTMLElement>(".vault-print [data-export-face]")].map(face => ({
            canvas: face.querySelector<HTMLElement>(".design-canvas")!,
            filename: face.dataset.exportFace!,
          }));
          await saveCardImages(faces);
        }
      }
    } catch (error) {
      setExportError(
        error instanceof Error
          ? error.message
          : "Your cards could not be exported. Please try again.",
      );
    } finally {
      if (!printing) setPrintCards([]);
      setExporting(false);
    }
  }
  return <>
    <Heading title="Event cards">
      <p>Every card your guests sent. Open one to read it or select several to organize them.</p>
    </Heading>
    {exportError && <p role="alert">{exportError}</p>}
    <div className="buttons" role="group" aria-label="Card view">
      <button type="button" className="secondary" aria-pressed={!gallery} onClick={() => { setGallery(false); setSelecting(false); setSelected([]); }}>List</button>
      <button type="button" className="secondary" aria-pressed={gallery} onClick={() => setGallery(true)}>Gallery</button>
    </div>
    <div className="vault-toolbar">
      <input type="search" aria-label="Find a card" placeholder="Search names or words" value={query}
        onChange={event => setQuery(event.target.value)} />
      <select aria-label="Show" value={filter} onChange={event => setFilter(event.target.value)}>
        <option value="all">All</option><option value="unread">Unread</option><option value="favorites">Favorites</option>
        <option value="book">In keepsake</option><option value="private">Host only</option><option value="hidden">Hidden</option><option value="thanks">Not thanked</option>
      </select>
      <select aria-label="Sort" value={sort} onChange={event => { setSort(event.target.value); setAnchor(undefined); }}>
        <option value="newest">Newest</option><option value="oldest">Oldest</option>
        <option value="name">Name A–Z</option><option value="relationship">Relationship</option>
      </select>
      <button type="button" className="secondary" aria-pressed={selecting} onClick={() => {
        setGallery(true); setSelecting(!selecting); setSelected([]); setAnchor(undefined);
      }}>Select</button>
      {payToKeep && !canExport ? <Link className="secondary" to={`/workspace/events/${event.id}/book`}>Explore keepsake options</Link>
        : <details className="vault-download">
          <summary className="secondary" aria-label="Download"><span>Download</span><span aria-hidden="true">⋯</span></summary>
          <div>
            <button type="button" className="secondary" disabled={exporting} onClick={() => void exportCards("pdf")}>Cards (PDF)</button>
            <button type="button" className="secondary" disabled={exporting} onClick={() => void exportCards("zip")}>Card images (ZIP)</button>
            <button type="button" className="secondary" disabled={exporting} onClick={() => void exportCards("csv")}>Thank-you list (CSV)</button>
            <button type="button" className="secondary" disabled={exporting} onClick={() => void exportCards("archive")}>Cards and animations (JSON)</button>
          </div>
        </details>}
    </div>
    {entries.length && !gallery ? (
        <div className="inbox-grid">
          {entries.map((entry) => (
            <section className="inbox-item" key={entry.id}>
              <Card small entry={entry} />
              <div className="row-between">
                <h3>{entry.name}</h3>
                <Status>
                  {entry.hidden
                    ? "Hidden"
                    : entry.consent
                      ? "In event book"
                      : "Host only"}
                </Status>
              </div>
              <button
                className="text-link"
                onClick={() => setOpened(opened === entry.id ? "" : entry.id)}
                aria-expanded={opened === entry.id}
              >
                Read & manage card {opened === entry.id ? "−" : "+"}
              </button>
              {opened === entry.id && (
                <div className="card-management">
                  <p>{entry.note}</p>
                  <p className="small">
                    {entry.consent
                      ? "The sender agreed to include this card in the event book."
                      : "The sender chose host-only visibility. This card is excluded from the event book."}
                  </p>
                  <div className="buttons">
                    <CardViewer design={entry.design || reconstructStoredCard(event.type, entry.style === "ai-art" ? "blank" : entry.style)}
                      sender={entry.name} recipient={event.hosts} sentAt={entry.createdAt} note={entry.note}
                      artUrl={entry.artId && entry.style === "ai-art" ? `/api/host/art/${entry.artId}`
                        : entry.design?.artId ? `/api/host/studio-art/${entry.design.artId}` : undefined}
                      sealed label="Open full screen" />
                    <button
                      className="secondary"
                      disabled={busy}
                      onClick={() =>
                        actions.moderateCard(
                          entry.id,
                          entry.hidden ? "restore" : "hide",
                        )
                      }
                    >
                      {entry.hidden ? "Restore card" : "Keep out of the book"}
                    </button>
                    <button
                      className="text-link danger"
                      disabled={busy}
                      onClick={async () => {
                        if (
                          window.confirm(
                            "Remove this card? This cannot be undone.",
                          ) &&
                          (await actions.moderateCard(entry.id, "remove"))
                        )
                          notify("The card was removed.");
                      }}
                    >
                      Remove card
                    </button>
                  </div>
                </div>
              )}
            </section>
          ))}
        </div>
    ) : entries.length ? <div className="vault-grid" ref={vaultGrid}>
      {entries.map((entry, index) => {
        const front = <span className="vault-thumbnail" aria-hidden="true" inert>
          <DesignCanvas value={design(entry)} face="front" artUrl={artwork(entry)} still />
        </span>;
        const favorite = () => actions.moderateCard(entry.id, entry.favorite ? "unfavorite" : "favorite");
        const thanked = () => actions.moderateCard(entry.id, entry.thanked ? "unthank" : "thank");
        return <article key={entry.id} className="vault-card" data-card-id={entry.id}
          onPointerDown={event => {
            if (selecting || event.pointerType !== "touch" || !(event.target instanceof Element) ||
                !event.target.closest(".vault-cover")) return;
            const { clientX: x, clientY: y } = event;
            press.current = { x, y, timer: window.setTimeout(() => {
              setSelected([entry.id]); setAnchor(entry.id); setSelecting(true); press.current = null;
            }, 500) };
          }}
          onPointerMove={event => {
            if (press.current && Math.hypot(event.clientX - press.current.x, event.clientY - press.current.y) > 12) cancelPress();
          }}
          onPointerUp={cancelPress} onPointerCancel={cancelPress}
          onContextMenu={event => { if (press.current || selecting) event.preventDefault(); }}>
          <div className="vault-cover-controls template-tile">
            {selecting
              ? <button type="button" className="vault-cover" aria-label={`Select card from ${entry.name}`}
                  aria-pressed={selected.includes(entry.id)} onClick={event => toggleSelection(entry.id, event.shiftKey)}>
                  {front}<span className="vault-selection" aria-hidden="true">{selected.includes(entry.id) ? "✓" : ""}</span>
                </button>
              : <CardViewer design={design(entry)} artUrl={artwork(entry)} sender={entry.name} recipient={entry.design?.envelope?.to ?? event.hosts}
                  sentAt={entry.createdAt} note={entry.note} sealed={!entry.openedAt} label={`Open card from ${entry.name}`}
                  toolbarTitle={`From ${entry.name}`} tile={front}
                  onViewing={open => setActiveCard(open ? entry.id : undefined)}
                  position={{ current: index + 1, total: entries.length }}
                  onBrowse={direction => {
                    const next = entries[index + direction];
                    if (!next) return;
                    vaultGrid.current?.querySelector<HTMLButtonElement>(`[data-card-id="${CSS.escape(next.id)}"] .vault-cover`)?.click();
                  }}
                  onOpen={() => { if (!entry.openedAt) void actions.moderateCard(entry.id, "open"); }}
                  actions={<>
                    <button type="button" className="secondary" aria-pressed={!!entry.favorite} disabled={busy} onClick={favorite}>Favorite</button>
                    <button type="button" className="secondary" aria-pressed={!!entry.thanked} disabled={busy} onClick={thanked}>Thanked</button>
                    {entry.consent && <button type="button" className="secondary" disabled={busy}
                      onClick={() => actions.moderateCard(entry.id, entry.hidden ? "restore" : "hide")}>
                      {entry.hidden ? "Restore to keepsake" : "Host only"}
                    </button>}
                    <button type="button" className="text-link" onClick={() => {
                      try { sessionStorage.setItem("dcb-thank-you-name", entry.name); } catch { /* The sender can enter the name. */ }
                      go("/send?from=thank-you");
                    }}>Write a thank-you card</button>
                    <button type="button" className="text-link danger" disabled={busy} onClick={async () => {
                      if (window.confirm("Remove this card? This cannot be undone.") && await actions.moderateCard(entry.id, "remove"))
                        notify("The card was removed.");
                    }}>Remove card</button>
                  </>} />}
            {!selecting && <>
              <span className="vault-badges">
                {!entry.openedAt && <span className="vault-unread"><span className="sr-only">Unread</span></span>}
                {(!entry.consent || entry.hidden) && <span className="vault-private">Host only</span>}
              </span>
              <button type="button" className="secondary template-favorite" aria-label={`Favorite card from ${entry.name}`}
                aria-pressed={!!entry.favorite} disabled={busy} onClick={favorite} data-spacing-exempt>
                <span data-heart-circle aria-hidden="true">{entry.favorite ? "♥" : "♡"}</span>
              </button>
            </>}
          </div>
          <p className="vault-name">From {entry.name}</p>
          <p className="vault-info">{[entry.relationship, date(entry)].filter(Boolean).join(" · ")}</p>
        </article>;
      })}
    </div> : <Empty title="No cards found"><p>Try a different name or filter.</p></Empty>}
    {selecting && <div className="vault-selection-bar" aria-label="Selected cards">
      <strong aria-live="polite">{selected.length} selected</strong>
      <button type="button" className="secondary" disabled={!selected.length || busy} onClick={() => void organize("restore", "restored where guests agreed to inclusion")}>Restore</button>
      <button type="button" className="secondary" disabled={!selected.length || busy} onClick={() => void organize("hide", "set to Host only")}>Host only</button>
      <button type="button" className="secondary" disabled={!selected.length || busy} onClick={() => void organize("favorite", "favorited")}>Favorite</button>
      <button type="button" className="secondary" disabled={!selected.length || busy} onClick={() => void organize("thank", "marked thanked")}>Mark thanked</button>
      <button type="button" className="secondary" onClick={() => setSelected(entries.slice(0, 300).map(entry => entry.id))}>Select {Math.min(300, entries.length)}</button>
      <button type="button" className="secondary" onClick={() => { setSelecting(false); setSelected([]); }}>Done</button>
    </div>}
    {!!printCards.length && <div className="vault-print" aria-hidden="true">
      {printCards.map((entry, index) => <article key={entry.id}>
        <div>{(["front", "insideLeft", "insideRight", ...(imagesOnly ? ["back" as const] : [])] as const).map(face => {
          const name = entry.name.normalize("NFKD").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "guest";
          const label = { front: "front", insideLeft: "inside-left", insideRight: "inside-right", back: "back" }[face];
          return <div key={face} data-export-face={`${String(index + 1).padStart(2, "0")}-${name}-${label}.png`}>
            <DesignCanvas value={design(entry)} face={face} artUrl={artwork(entry)}
              noteOverride={face === "insideRight" ? entry.note : undefined} sender={entry.name} still />
          </div>;
        })}</div>
        <p>{["From " + entry.name, entry.relationship, date(entry)].filter(Boolean).join(" · ")}</p>
      </article>)}
    </div>}
  </>;
}
function Gifts({ event }: { event: Occasion }) {
  const { data, actions, notify } = useStore();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [checking, setChecking] = useState("");
  const [checked, setChecked] = useState(false);
  const gifts = data.gifts.filter(
    (x) =>
      x.eventId === event.id &&
      `${x.name} ${x.alias} ${x.reference}`
        .toLowerCase()
        .includes(query.toLowerCase()) &&
      (filter === "all" || x.status === filter),
  );
  return (
    <>
      <Heading
        eyebrow="Gift matching"
        title="A name. A note. A clearer connection."
      />
      <Notice>
        Check your payment app before marking a gift received.
      </Notice>
      <div className="filter-bar">
        <div>
          <label htmlFor="gift-search">Find a gift</label>
          <input
            id="gift-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Name, payment name, or reference"
          />
        </div>
        <div>
          <label htmlFor="gift-filter">Receipt status</label>
          <select
            id="gift-filter"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="all">All gifts</option>
            <option value="unconfirmed">Needs checking</option>
            <option value="host-confirmed">Host confirmed</option>
          </select>
        </div>
      </div>
      <div className="gift-list">
        {gifts.map((gift) => (
          <section className="panel gift-item" key={gift.id}>
            <div className="row-between">
              <div>
                <p className="eyebrow">
                  {gift.service} · {gift.date}
                </p>
                <h2>{gift.name}</h2>
              </div>
              <Status>
                {gift.status === "host-confirmed"
                  ? "Host confirmed"
                  : "Unconfirmed"}
              </Status>
            </div>
            <dl className="detail-grid">
              <div>
                <dt>Payment-app name</dt>
                <dd>{gift.alias || "Not provided"}</dd>
              </div>
              <div>
                <dt>Intended gift</dt>
                <dd>{gift.amount ? "$" + gift.amount : "Not specified"}</dd>
              </div>
              <div>
                <dt>Matching reference</dt>
                <dd>
                  <code>{gift.reference}</code>
                </dd>
              </div>
              <div>
                <dt>Linked card</dt>
                <dd>
                  {data.entries.find((x) => x.id === gift.entryId)?.name ||
                    "Gift without a card"}
                </dd>
              </div>
            </dl>
            {checking === gift.id ? (
              <div className="receipt-review">
                <label className="check">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => setChecked(e.target.checked)}
                  />
                  <span>
                    I checked the matching sender and amount inside my{" "}
                    {gift.service} account and received this gift.
                  </span>
                </label>
                <div className="buttons">
                  <button
                    className="primary"
                    disabled={!checked}
                    onClick={async () => {
                      if (!(await actions.confirmGift(gift.id, true))) return;
                      setChecking("");
                      notify(
                        "Recorded as host confirmed. This is your confirmation, not a provider verification.",
                      );
                    }}
                  >
                    Mark host confirmed
                  </button>
                  <button className="secondary" onClick={() => setChecking("")}>
                    Cancel
                  </button>
                </div>
              </div>
            ) : gift.status === "unconfirmed" ? (
              <button
                className="secondary"
                onClick={() => {
                  setChecking(gift.id);
                  setChecked(false);
                }}
              >
                Check receipt
              </button>
            ) : (
              <button
                className="text-link"
                onClick={() => actions.confirmGift(gift.id, false)}
              >
                Undo host confirmation
              </button>
            )}
          </section>
        ))}
        {!gifts.length && (
          <Empty title="No gifts to show">
            <p>
              A card never needs a gift. Gift details appear here when a guest
              chooses to share them.
            </p>
          </Empty>
        )}
      </div>
      <details className="panel">
        <summary>When two guests share a name</summary>
        <p>
          Compare the guest’s full name, their payment-app name, the intended
          amount and the DCB reference in the payment memo. Open their linked
          card for context.
        </p>
        <p className="small">
          Provider transaction imports are not connected. No transaction is
          automatically matched or marked received.
        </p>
      </details>
    </>
  );
}
function DestinationForm({
  event,
  destination,
}: {
  event: Occasion;
  destination: Destination;
}) {
  const { actions, notify, busy } = useStore();
  const [identifier, setIdentifier] = useState(destination.identifier);
  const [recipient, setRecipient] = useState(destination.recipient);
  const [repeat, setRepeat] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [previewOnly, setPreviewOnly] = useState(
    destination.previewOnly !== false,
  );
  const [error, setError] = useState("");
  const identifierLabel = {
    "Cash App": "Cash App $Cashtag",
    Venmo: "Venmo @username",
    Zelle: "Zelle email or U.S. mobile number",
    PayPal: "PayPal.Me handle (letters and numbers only)",
  }[destination.service];
  useEffect(() => {
    setIdentifier(destination.identifier);
    setRecipient(destination.recipient);
    setRepeat("");
    setConfirm(false);
    setPreviewOnly(destination.previewOnly !== false);
  }, [destination.identifier, destination.recipient, destination.version]);
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!identifier.trim() || identifier !== repeat) {
      setError("The two identifiers must match exactly.");
      return;
    }
    if (!validIdentifier(destination.service, identifier)) {
      setError(destination.service === "Zelle"
        ? "Enter the email enrolled in Zelle or a 10-digit U.S. mobile number, optionally prefixed with +1."
        : "Enter a valid " + identifierLabel + ".");
      return;
    }
    if (!previewOnly && fictionalIdentifier(identifier)) {
      setError("Keep fictional recipients in preview mode.");
      return;
    }
    if (!confirm) {
      setError(
        "Confirm that you checked the recipient inside the payment service.",
      );
      return;
    }
    if (
      await actions.saveDestination(
        event.id,
        {
          ...destination,
          recipient: recipient.trim(),
          identifier,
          previewOnly,
          confirmed: true,
          enabled: true,
        },
        repeat,
        confirm,
      )
    ) {
      setError("");
      notify(destination.service + " details saved and host confirmed.");
    }
  }
  return (
    <form className="panel destination-form" onSubmit={save}>
      <div className="row-between">
        <h2>{destination.service}</h2>
        <Status>
          {destination.enabled && destination.confirmed
            ? destination.previewOnly ? "Host confirmed · Preview only" : "Host confirmed"
            : destination.version ? "Paused" : "Not configured"}
        </Status>
      </div>
      <label htmlFor={"recipient-" + destination.service}>
        Recipient shown in the service
      </label>
      <input
        id={"recipient-" + destination.service}
        value={recipient}
        required
        maxLength={100}
        onChange={(e) => {
          setRecipient(e.target.value);
          setConfirm(false);
        }}
      />
      <label htmlFor={"identifier-" + destination.service}>
        {identifierLabel}
      </label>
      <input
        id={"identifier-" + destination.service}
        value={identifier}
        required
        maxLength={100}
        onChange={(e) => {
          setIdentifier(e.target.value);
          setConfirm(false);
        }}
      />
      <label htmlFor={"repeat-" + destination.service}>Enter it again</label>
      <input
        id={"repeat-" + destination.service}
        value={repeat}
        required
        onChange={(e) => setRepeat(e.target.value)}
        autoComplete="off"
      />
      <label className="check">
        <input
          type="checkbox"
          checked={confirm}
          onChange={(e) => setConfirm(e.target.checked)}
        />
        <span>
          I checked this exact recipient and identifier inside{" "}
          {destination.service}.
        </span>
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={previewOnly}
          onChange={(e) => {
            setPreviewOnly(e.target.checked);
            setConfirm(false);
          }}
        />
        <span>
          Preview only for fictional recipients.
        </span>
      </label>
      <p className="small">
        Uncheck only for your own real recipient, verified in{" "}
        {destination.service}. Guests may then open the service. No money is
        sent by this website.
      </p>
      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
      <div className="buttons">
        <button className="primary" disabled={busy}>
          Save & confirm service
        </button>
        <button
          type="button"
          className="secondary"
          disabled={busy || !destination.enabled}
          onClick={async () => {
            if (
              await actions.saveDestination(
                event.id,
                { ...destination, enabled: false },
                "",
                false,
              )
            )
              notify(
                destination.service +
                  " is paused. Other services are unchanged.",
              );
          }}
        >
          Pause service
        </button>
      </div>
      <p className="small">
        Only this service changes. Guests must review updated details again.
      </p>
    </form>
  );
}
function GiftSetup({ event, base }: { event: Occasion; base: string }) {
  const nextTab = window.history.state?.nextTab;
  const continueTo = nextTab === "save-the-date" && event.saveTheDate
    ? "save-the-date"
    : nextTab === "invitation" && event.invitation ? "invitation" : "overview";
  return (
    <>
      <Heading title="Set up gift services" />
      <GiftServices event={event} />
      <div className="buttons">
        <Link className="primary" to={`${base}/${continueTo}`}>Continue</Link>
      </div>
    </>
  );
}

function GiftServices({ event }: { event: Occasion }) {
  const { data } = useStore();
  return (
    <section className="panel host-optional-gifts">
      <h2>Optional external gifts</h2>
      <p>Save and confirm each service you want guests to see. You can leave all four off and add or change services later.</p>
      <p>Guests send money through the service they choose. Check your payment app for any gifts you receive.</p>
      {!data.flags.gifts && <Notice>Guest gift choices are currently paused.</Notice>}
      {paymentServices.map((service) => {
        const destination = event.destinations.find((item) => item.service === service);
        return (
          <details key={service} className="audit-destination">
            <summary>
              <span>{service} settings</span>
              {destination?.enabled && destination.confirmed && (
                <span className="small"> · {destination.previewOnly ? "Preview only" : "Enabled"}</span>
              )}
            </summary>
            <DestinationForm
              event={event}
              destination={destination || {
                service,
                recipient: event.hosts,
                identifier: "",
                enabled: false,
                confirmed: false,
                version: 0,
                previewOnly: true,
              }}
            />
          </details>
        );
      })}
    </section>
  );
}

function EventSettings({ event }: { event: Occasion }) {
  const { actions, notify, busy } = useStore();
  return (
    <>
      <Heading
        title="Card box settings"
      />
      <section className="panel">
        <h2>Guest access</h2>
        <p className="audit-desktop">Pause access or replace the link and QR.</p>
        <div className="buttons">
          <button
            className="secondary"
            disabled={busy}
            onClick={() =>
              actions.updateEvent(event.id, {
                status: event.status === "paused" ? "published" : "paused",
              })
            }
          >
            {event.status === "paused"
              ? "Resume invitation"
              : "Pause invitation"}
          </button>
          <button
            className="secondary"
            disabled={busy}
            onClick={async () => {
              if (
                window.confirm(
                  "Replace this guest link? The previous link and QR will stop opening this event.",
                ) &&
                (await actions.rotateLink(event.id))
              )
                notify(
                  "Your previous guest link has been replaced. Share the new invitation.",
                );
            }}
          >
            Rotate guest link
          </button>
        </div>
      </section>
      <GiftServices event={event} />
    </>
  );
}
