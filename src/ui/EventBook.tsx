import { keepsakePriceLabel } from "../modules/billing/pricing";
import { FoldedCard3D } from "./FoldedCard3D";
import { groupChapters, KeepsakeBox, KeepsakeSlideshow } from "./KeepsakeViews";
import { request, type SessionResponse } from "./api";
import { PurchasePanel } from "./Billing";
import { cardArchive } from "../modules/media/archive";
import { GifCredit } from "./GifCredit";
import { findGif, gifCreditText } from "../modules/media/catalog";
import { useState } from "react";
import { bookEntries, eventWindow, formatDate } from "./model";
import type { Occasion } from "./model";
import { Botanical, Card, Empty, Heading, download } from "./shared";
import { useStore } from "./state";

export function EventBook({ event }: { event: Occasion }) {
  const { data, actions, notify, busy, configuration } = useStore();
  const layout = event.bookLayout || "editorial";
  const [spread, setSpread] = useState(0);
  const [reading, setReading] = useState(false);
  const [box, setBox] = useState(false);
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const chapters = groupChapters(bookEntries(data, event.id), event);
  const entries = chapters.flatMap(chapter => chapter.entries);
  const privateEntries = data.entries.filter(entry => entry.eventId === event.id);
  const favoriteEntries = entries.filter(entry => entry.favorite).slice(0, 12);
  const pages = Math.ceil(entries.length / 2) + 1;
  const safeSpread = Math.min(spread, pages - 1);
  const payToKeep = configuration.billing.payToKeep;
  const closed = event.status !== "draft" &&
    ["closed", "gift-only"].includes(eventWindow({ ...event, status: "published" }));
  if (!data.flags.books)
    return (
      <Empty title="Event books are taking a little pause">
        <p>Your cards remain in your card box.</p>
      </Empty>
    );
  return (
    <>
      <Heading
        title="Event book"
      >
        <p className="audit-desktop">A keepsake from the cards your guests send.</p>
      </Heading>
      <div className="keepsake-controls">
        <button type="button" className="secondary" aria-pressed={box} onClick={() => setBox(!box)}>
          {box ? "Return to book" : "Open the box"}
        </button>
        <KeepsakeSlideshow event={event} entries={entries} />
      </div>
      {box ? <KeepsakeBox event={event} entries={privateEntries} /> : <>
      <div className="book-toolbar">
        <fieldset className="book-style-choices">
          <legend>Book layout</legend>
          <div className="book-style-options">
            {(
              [
                {
                  value: "editorial",
                  name: "The Editorial",
                  description:
                    "An elegant album with airy typography and curated photo spreads.",
                },
                {
                  value: "collage",
                  name: "The Collage",
                  description:
                    "A rich scrapbook with layered cards, notes and photographs.",
                },
              ] as const
            ).map((style) => (
              <button
                key={style.value}
                className="book-style-option"
                aria-label={style.name}
                aria-describedby={`book-style-${style.value}`}
                aria-pressed={layout === style.value}
                disabled={busy}
                onClick={() =>
                  actions.updateEvent(event.id, { bookLayout: style.value })
                }
              >
                <strong>{style.name}</strong>
                <span className="audit-desktop" id={`book-style-${style.value}`}>
                  {style.description}
                </span>
              </button>
            ))}
          </div>
        </fieldset>
        <button
          className="secondary"
          onClick={() => setReading(!reading)}
          aria-expanded={reading}
        >
          {reading ? "Return to book" : "Read as text"}
        </button>
      </div>
      {!entries.length ? (
        <Empty title="Your story is still gathering">
          <p>
            Cards appear here as guests send them.
          </p>
        </Empty>
      ) : reading ? (
        <div className="panel book-transcript">
          <h2>{event.title}</h2>
          <label>Search messages<input type="search" value={query} onChange={event => setQuery(event.target.value)} /></label>
          {entries.filter(entry => (entry.name + " " + entry.note).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())).map((entry) => (
            <article key={entry.id}>
              <h3>From {entry.name}</h3>
              <p>{entry.note}</p>
              {entry.photo && (
                <img src={entry.photo} alt={"Memory shared by " + entry.name} />
              )}
            </article>
          ))}
        </div>
      ) : (
        <section
          className={`book-stage book-${layout}`}
          aria-label="Event book"
        >
          <div className="keepsake-book-stage" aria-live="polite">
            <FoldedCard3D page={safeSpread * 2 + 1} wide book faces={[
              { label: "", content: null },
              { label: "Book cover", content:
                <div className="book-cover" key="cover">
                  <Botanical />
                  <p className="eyebrow audit-desktop">A collection of love</p>
                  <h2>{event.title}</h2>
                  <div className="cover-rule" />
                  <p>{formatDate(event.date)}</p>
                  <span className="script-accent audit-desktop">the words we’ll keep</span>
                </div>
              },
              { label: "Dedication", content:
                <div className="book-opening audit-desktop">
                  <p className="eyebrow">Our people. Our beginning.</p>
                  <h3>
                    Some days become
                    <br />
                    part of who we are.
                  </h3>
                  <p>
                    These are the words, the faces,
                    <br />
                    and the little pieces of love
                    <br />
                    we took with us.
                  </p>
                  <p className="book-dedication">
                    For {event.hosts},<br />
                    from the people who love you.
                  </p>
                  <span className="book-folio">i</span>
                </div>
              },
              ...entries.map((entry, i) => ({ label: `Book page ${i + 1}`, content:
                <div
                  className={
                    "book-page " + (!entry.photo ? "book-page-words" : "")
                  }
                  key={entry.id}
                >
                  <p className="eyebrow">
                    {chapters.find(chapter => chapter.entries.includes(entry))?.title}
                  </p>
                  {layout === "collage" ? (
                    <Card entry={entry} small />
                  ) : (
                    <>
                      {entry.photo && (
                        <div className="book-photo">
                          <img
                            src={entry.photo}
                            alt={"A memory from " + entry.name}
                          />
                          <span className="photo-tape" aria-hidden="true" />
                        </div>
                      )}
                      <blockquote>“{entry.note}”</blockquote>
                      <p className="book-signature">— {entry.name}</p>
                      {entry.gif && (
                        <img
                          className="book-sticker"
                          src={findGif(entry.gif)?.poster}
                          alt={
                            findGif(entry.gif)?.name || "A keepsake animation"
                          }
                          width="100"
                          height="100"
                        />
                      )}
                      <GifCredit id={entry.gif} />
                    </>
                  )}
                  <span className="book-folio">
                    {i + 1}
                  </span>
                </div>
              })),
              ...(entries.length % 2 ? [{ label: "", content: null }] : []),
              { label: "Back cover", content: null },
            ]} />
          </div>
          <div className="book-pagination">
            <button
              className="secondary"
              disabled={safeSpread === 0}
              onClick={() => setSpread(safeSpread - 1)}
            >
              Previous
            </button>
            <span>
              Spread {safeSpread + 1} of {pages}
            </span>
            <button
              className="secondary"
              disabled={safeSpread === pages - 1}
              onClick={() => setSpread(safeSpread + 1)}
            >
              Next
            </button>
          </div>
        </section>
      )}
      {entries.length > 0 && <details className="keepsake-index">
        <summary>Index of names</summary>
        {chapters.map(chapter => <button key={chapter.title} type="button" className="text-link"
          onClick={() => { setReading(false); setSpread(1 + Math.floor(entries.indexOf(chapter.entries[0]!) / 2)); }}>{chapter.title}</button>)}
        <ol>{[...entries].sort((a, b) => a.name.localeCompare(b.name)).map(entry => {
          const spreadNumber = 1 + Math.floor(entries.indexOf(entry) / 2);
          return <li key={entry.id}><button type="button" className="text-link" onClick={() => {
            setReading(false); setSpread(spreadNumber);
          }}>{entry.name} · Spread {spreadNumber + 1}</button></li>;
        })}</ol>
      </details>}
      {favoriteEntries.length > 0 && <details className="keepsake-index"><summary>Favorite words</summary>
        {favoriteEntries.map(entry => <blockquote key={entry.id}>{entry.note}<footer>{entry.name}</footer></blockquote>)}
      </details>}
      </>}
      <div className="book-summary">
        <section>
          <h2>Keep your cards</h2>
          <p>
            {entries.length} {entries.length === 1 ? "card" : "cards"} in your book.{" "}
            {closed
              ? "Guest submissions have closed."
              : payToKeep
              ? `Download your cards and book for ${keepsakePriceLabel} once cards close.`
              : `A digital keepsake book costs ${keepsakePriceLabel}.`}
          </p>
          {configuration.uatFixtures && event.title.startsWith("UAT ") && eventWindow(event)==="open" && entries.length>0 && (
            <div className="direct-panel">
              <p>UAT only. To test a final purchase, move this test event into the past. Guests will no longer be able to contribute. This permanently changes the test event date.</p>
              <button className="secondary" disabled={saving} onClick={async()=>{
                if (!confirm("Backdate and close “"+event.title+"” for keepsake testing? This cannot be undone.")) return;
                setSaving(true);
                setSaveError("");
                try {
                  const session=await request<SessionResponse>("/api/session");
                  await request("/api/host/events/"+event.id+"/close-test-box",{
                    method:"POST",body:JSON.stringify({revision:event.revision,confirm:event.title})
                  },session.csrfToken);
                  location.reload();
                } catch(e) {
                  setSaveError((e as Error).message);
                  setSaving(false);
                }
              }}>Close this UAT test box</button>
            </div>
          )}
          {saveError && <p role="alert">{saveError}</p>}
          {!payToKeep && <div className="buttons">
            <button
              className="secondary"
              disabled={saving}
              onClick={async () => {
                setSaving(true);
                setSaveError("");
                try {
                  const saved = await cardArchive(event.title, entries);
                  download(
                    "TheDigitalCardBox-event-book-with-animations.json",
                    JSON.stringify(saved, null, 2),
                    "application/json",
                  );
                  notify("Your book notes and animations are saved together.");
                } catch (error) {
                  setSaveError(
                    error instanceof Error
                      ? error.message
                      : "The book could not be saved. Please try again.",
                  );
                } finally {
                  setSaving(false);
                }
              }}
            >
              {saving ? "Saving animations…" : "Save book with animations ↓"}
            </button>
            <button
              className="secondary"
              onClick={() => {
                download(
                  "TheDigitalCardBox-event-book.txt",
                  `${event.title}\n${formatDate(event.date)}\n\n` +
                    entries
                      .map(
                        (x) =>
                          `From ${x.name}\n${x.note}${x.gif ? `\nAnimation: ${findGif(x.gif)?.name || x.gif}\nLocal asset: ${findGif(x.gif)?.url || ""}` : ""}${gifCreditText(x.gif) ? "\n" + gifCreditText(x.gif) : ""}`,
                      )
                      .join("\n\n"),
                );
                notify("Your readable event-book file is ready.");
              }}
            >
              Export readable book ↓
            </button>
            <button className="secondary" onClick={() => window.print()}>
              Print this view
            </button>
          </div>}
        </section>
        {(!payToKeep || closed) && <PurchasePanel
          product="event-book"
          targetId={event.id}
          prefix="/api/billing"
          back={"/workspace/events/" + event.id + "/book"}
        />}
      </div>
    </>
  );
}
