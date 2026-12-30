import { DesignCanvas } from "./DesignEditor";
import { useEffect, useState, type FormEvent } from "react";
import type { DesignDocument } from "../modules/design/contracts";
import { request } from "./api";
import { CardViewer } from "./CardViewer";
import { Link } from "./shared";
import { useStore } from "./state";

type SentItem = { id: string; recipientName: string; sentAt: string };
type HistoryPage = { cards: SentItem[]; next: string | null };
type Preview = { senderName: string; design: DesignDocument; artUrl?: string };
const endpoint = "/api/direct/history";
const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

function SentRow({ card }: { card: SentItem }) {
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<Preview>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    request<Preview>(endpoint + "/" + card.id, { signal: controller.signal })
      .then(value => { if (!controller.signal.aborted) setPreview(value); })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [open, card.id]);
  return <li>
    <button type="button" className="sent-row" aria-expanded={open} onClick={() => {
      setPreview(undefined);
      setFailed(false);
      setOpen(!open);
    }}>
      <span><strong>To {card.recipientName}</strong>
        <time dateTime={card.sentAt}>{date.format(new Date(card.sentAt))}</time>
      </span>
      <span>{open ? "Close" : "View card"}</span>
    </button>
    {open && (preview ? <div className="sent-preview">
      <CardViewer design={preview.design} artUrl={preview.artUrl} sender={preview.senderName}
        recipient={card.recipientName} sentAt={card.sentAt} sealed
        tile={<DesignCanvas value={preview.design} artUrl={preview.artUrl} face="front" still thumbnail />}
        label="Open full screen" toolbarTitle={"To " + card.recipientName} />
      <p>{preview.design.occasion} · Open the cover to read the card.</p>
    </div> : failed ? <p role="alert">This card is unavailable. Close and reopen to retry.</p>
      : <p role="status">Loading card…</p>)}
  </li>;
}

export function SentCards() {
  const { accountCsrf } = useStore();
  const [page, setPage] = useState<HistoryPage>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setBusy(true);
    setError("");
    void (async () => {
      try {
        await request(endpoint, { method: "POST", body: "{}", signal: controller.signal }, accountCsrf);
        const data = await request<HistoryPage>(endpoint, { signal: controller.signal });
        if (!controller.signal.aborted) setPage(data);
      } catch {
        if (!controller.signal.aborted) setError("Couldn’t load your sent cards.");
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    })();
    return () => controller.abort();
  }, [accountCsrf, revision]);

  async function more() {
    if (!page?.next || busy) return;
    setBusy(true);
    setError("");
    try {
      const data = await request<HistoryPage>(endpoint + "?before=" + encodeURIComponent(page.next));
      setPage({ cards: [...page.cards, ...data.cards], next: data.next });
    } catch { setError("Couldn’t load older cards. Please try again."); }
    finally { setBusy(false); }
  }

  async function recover(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const url = new URL(String(new FormData(form).get("receipt")).trim(), location.origin);
      const receipt = url.pathname.match(/^\/sent\/([A-Za-z0-9_-]{43})$/)?.[1];
      if (!receipt || url.origin !== location.origin) throw Error();
      await request(endpoint, { method: "POST", body: JSON.stringify({ receipt }) }, accountCsrf);
      form.reset();
      setMessage("Your card is in Sent Cards.");
      setRevision(value => value + 1);
    } catch {
      setError("Check that this is your private sender receipt from this site and uses your account email.");
      setBusy(false);
    }
  }

  return <section className="panel account-card sent-cards">
    <h2>Sent Cards</h2>
    <p>Digital cards you sent directly to someone. Times are shown in your local time.</p>
    {busy && <p role="status">Loading sent cards…</p>}
    {page && (page.cards.length ? <ul>{page.cards.map(card => <SentRow key={card.id} card={card} />)}</ul>
      : <p>No sent cards yet.</p>)}
    {page?.next && <button className="secondary" disabled={busy} onClick={more}>Show older cards</button>}
    <details>
      <summary>Missing a card you sent before signing up?</summary>
      <p>Cards sent with your account email appear automatically while your original sender session is active.
        For an older card or a different device, use the private receipt sent to you.</p>
      <form onSubmit={recover}>
        <label htmlFor="sent-receipt">Sender receipt link</label>
        <input id="sent-receipt" name="receipt" type="text" inputMode="url" autoComplete="off" spellCheck={false} required maxLength={512} />
        <button className="secondary" disabled={busy}>Add to Sent Cards</button>
      </form>
    </details>
    {message && <p role="status">{message}</p>}
    {error && <p role="alert">{error}</p>}
    {!page && !busy && <button className="secondary" onClick={() => setRevision(value => value + 1)}>Try again</button>}
    <Link to="/cards">Send a Digital Card</Link>
  </section>;
}
