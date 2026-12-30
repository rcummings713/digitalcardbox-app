import { DetailLink } from "./GuestDetails";
import { SavePeople } from "./ContactForm";
import {
  CheckEverything,
  type Estimate,
  type Consent,
} from "./CheckEverything";
import {
  RecipientPicker,
  recipientError,
  type Recipient,
} from "./RecipientPicker";
import { useEffect, useRef, useState } from "react";
import type { DesignDocument } from "../modules/design/contracts";
import { DesignCanvas } from "./DesignEditor";
import { request, type SessionResponse } from "./api";
import type { Occasion } from "./model";
import { directRequest, openSession } from "./directRequest";
import { cartCount, type Cart } from "./useCart";
import { go, Link } from "./shared";
import { useStore } from "./state";

export type StationeryKind = "invitation" | "save-the-date";
export type SavedDesign = {
  id: string;
  kind: StationeryKind;
  name: string;
  design: DesignDocument;
  revision: number;
};
type Delivery = {
  designs: SavedDesign[];
  selections: {
    kind: StationeryKind;
    design_id: string;
    design_revision: number;
  }[];
  delivery: {
    emailReady: boolean;
    smsReady: boolean;
    emailMode: string;
    smsMode: string;
  };
  totals: { state: string; n: number }[];
  messages: {
    error?: string;
    id: string;
    channel: string;
    state: string;
    recipient: { name: string; address: string };
  }[];
};
const base = (id: string) => "/api/host/events/" + id + "/stationery";
export const getStationery = (id: string) => request<Delivery>(base(id));
export async function postStationery<T>(
  id: string,
  suffix: string,
  input: unknown,
) {
  const { csrfToken } = await request<SessionResponse>("/api/session");
  return request<T>(
    base(id) + suffix,
    { method: "POST", body: JSON.stringify(input) },
    csrfToken,
  );
}
const states: Record<string, string> = {
  pending: "Queued",
  sending: "Sending",
  "test-queued": "Test outbox",
  accepted: "Accepted by provider",
  delivered: "Delivered",
  failed: "Failed",
  uncertain: "Status unknown",
  cancelled: "Cancelled",
};
export function EventStationery({ event }: { event: Occasion }) {
  const { mode, actions, notify, configuration } = useStore();
  const [data, setData] = useState<Delivery>();
  const [kind, setKind] = useState<StationeryKind>("invitation");
  const [designId, setDesignId] = useState("");
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [estimate, setEstimate] = useState<Estimate>();
  const [issues, setIssues] = useState<string[]>([]);
  const [filter, setFilter] = useState("all");
  const [visible, setVisible] = useState(50);

  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [sentPeople, setSentPeople] = useState<Recipient[]>([]);
  const [sentLink, setSentLink] = useState("");
  const requestKey = useRef("");
  const active = data?.selections.find((x) => x.kind === kind);
  const selected = data?.designs.find(
    (x) => x.id === active?.design_id && x.revision === active.design_revision,
  );
  const designPath = "/workspace/events/" + event.id + "/" + kind;
  async function refresh() {
    setData(await getStationery(event.id));
  }
  useEffect(() => {
    if (mode !== "server") return;
    let active = true;
    getStationery(event.id)
      .then((value) => {
        if (active) setData(value);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [event.id, mode]);
  const statusGroup = (state: string) =>
    ["pending", "sending"].includes(state)
      ? "waiting"
      : ["delivered", "accepted", "test-queued"].includes(state)
        ? "sent"
        : state === "uncertain"
          ? "unknown"
          : "failed";
  const total = (key: string) =>
    data?.totals
      ?.filter((row) => statusGroup(row.state) === key)
      .reduce((n, row) => n + Number(row.n), 0) || 0;
  const waiting = total("waiting");
  useEffect(() => {
    if (!waiting) return;
    let ticks = 0;
    const timer = setInterval(() => {
      if (++ticks >= 24) clearInterval(timer);
      void refresh().catch(() => clearInterval(timer));
    }, 5000);
    return () => clearInterval(timer);
  }, [event.id, !!waiting]);
  if (mode !== "server") return null;
  const needsEmail = recipients.some((r) => r.channel === "email"),
    needsSms = recipients.some((r) => r.channel === "sms");
  const recordedDesign =
    kind === "invitation" ? event.invitation : event.saveTheDate;
  async function select() {
    setBusy(true);
    setError("");
    try {
      let design = data?.designs.find((x) => x.id === designId);
      if (designId === "existing" && recordedDesign) {
        const saved = await postStationery<{ id: string }>(event.id, "", {
          kind,
          design: recordedDesign,
          name:
            kind === "invitation"
              ? "Current invitation"
              : "Current save-the-date",
        });
        design = {
          id: saved.id,
          kind,
          design: recordedDesign,
          name: "Current design",
          revision: 1,
        };
      }
      if (!design) return;
      await postStationery(event.id, "/select", {
        designId: design.id,
        designRevision: design.revision,
        eventRevision: event.revision,
      });
      await actions.refresh();
      await refresh();
      setReview(false);
      setStatus("Design selected for this card box.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function payload() {
    return {
      requestKey: requestKey.current,
      designId: selected?.id,
      designRevision: selected?.revision,
      recipients: recipients.map((p) => ({
        name: p.name,
        email: p.channel === "email" ? p.email : "",
        phone: p.channel === "sms" ? p.phone : "",
        source: p.source,
        guestContactId: p.source === "guest" ? p.guestContactId : undefined,
        contactId: p.source === "saved" ? p.contactId : undefined,
        phoneOrigin: p.channel === "sms" ? p.phoneOrigin : undefined,
        smsSelected: p.channel === "sms",
        emailSelected: p.channel === "email",
      })),
    };
  }
  async function check() {
    setError("");
    setBusy(true);
    setEstimate(undefined);
    requestKey.current ||= crypto.randomUUID();
    const errors: string[] = [];
    if (
      (needsEmail && !data?.delivery.emailReady) ||
      (needsSms && !data?.delivery.smsReady)
    )
      errors.push("Your selected delivery channel is unavailable.");
    if (!errors.length && !recipients.some((p) => recipientError(p))) {
      try {
        setEstimate(
          await postStationery<Estimate>(event.id, "/check", payload()),
        );
      } catch (e) {
        errors.push((e as Error).message);
      }
    }
    setIssues(errors);
    setBusy(false);
    setReview(true);
  }
  async function addToCart(consent: Consent) {
    setBusy(true);
    setError("");
    try {
      const [sender, host] = await Promise.all([
        openSession(),
        request<SessionResponse>("/api/session"),
      ]);
      const cart = await directRequest<Cart>(
        "/cart/invitations",
        "POST",
        { eventId: event.id, batch: { ...payload(), ...consent } },
        sender.csrfToken,
        host.csrfToken,
      );
      cartCount(cart);
      go("/cart");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function send(consent: Consent) {
    if (!selected || !estimate) return;
    setBusy(true);
    setError("");
    try {
      const result = await postStationery<{ link?: string }>(
        event.id,
        "/send",
        {
          ...payload(),
          ...consent,
        },
      );
      requestKey.current = "";
      setSentPeople(recipients.filter((p) => p.source !== "guest"));
      setRecipients([]);

      setReview(false);
      setStatus("Invitation batch queued. Check delivery status below.");
      notify("Invitations queued.");
      setSentLink(result.link || "");
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel stationery-delivery">
      <h2>Send invitations</h2>
      {configuration.guestDetails &&
        event.status === "published" &&
        !review && (
          <DetailLink
            eventId={event.id}
            people={recipients}
            canAdd={!!selected && !busy}
            onChange={(people) => {
              setRecipients(people);
              requestKey.current = "";
            }}
          />
        )}
      <div className="stationery-types" role="group" aria-label="Stationery">
        {(["invitation", "save-the-date"] as const).map((k) => (
          <button
            type="button"
            className={k === kind ? "primary" : "secondary"}
            aria-pressed={k === kind}
            key={k}
            disabled={busy}
            onClick={() => {
              setKind(k);
              setDesignId("");
              setReview(false);
              requestKey.current = "";
            }}
          >
            {k === "invitation" ? "Invitation" : "Save the date"}
          </button>
        ))}
      </div>
      <div className="stationery-selection">
        <Link to={designPath} className="secondary">
          Choose an invitation design
        </Link>
        <details>
          <summary>Use a saved design</summary>
          <div className="saved-stationery-row">
            <label>
              Saved design
              <select
                aria-label="Saved design"
                value={designId}
                onChange={(e) => setDesignId(e.target.value)}
              >
                <option value="">Choose a design</option>
                {!active && recordedDesign && (
                  <option value="existing">Current event design</option>
                )}
                {data?.designs
                  .filter((d) => d.kind === kind)
                  .map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
              </select>
            </label>
            <button
              className="secondary"
              disabled={!designId || busy || review}
              onClick={select}
            >
              Use this design
            </button>
          </div>
        </details>
      </div>
      {selected ? (
        <p>
          <strong>Selected:</strong> {selected.name}
        </p>
      ) : (
        <p>Choose one design to send for this card box.</p>
      )}
      {event.status !== "published" ? (
        <p>Publish the card box to send invitations.</p>
      ) : (
        selected &&
        data && (
          <>
            {(data.delivery.emailMode === "outbox" ||
              data.delivery.smsMode === "outbox") && (
              <p className="purchase-test-label">
                Dev delivery goes to the test outbox for channels marked as
                preview.
              </p>
            )}
            {!review && (
              <RecipientPicker
                people={recipients}
                onChange={(people) => {
                  setRecipients(people);
                  requestKey.current = "";
                }}
                limit={500}
              />
            )}
            {review ? (
              <CheckEverything
                people={recipients}
                title={selected.name}
                render={() => <DesignCanvas value={selected.design} />}
                edit={() => setReview(false)}
                summary={
                  <strong>
                    {recipients.length}{" "}
                    {recipients.length === 1 ? "guest" : "guests"} · Free
                  </strong>
                }
                addToCart={configuration.bulkCart ? addToCart : undefined}
                action={
                  configuration.bulkCart
                    ? "Send free"
                    : "Send " +
                      recipients.length +
                      " " +
                      (kind === "invitation" ? "invitation" : "save-the-date") +
                      (recipients.length === 1 ? "" : "s")
                }
                issues={issues}
                estimate={estimate}
                busy={busy}
                onContinue={send}
              />
            ) : (
              <button
                type="button"
                className="primary bulk-continue"
                disabled={!recipients.length || busy}
                onClick={check}
              >
                Check everything
              </button>
            )}
          </>
        )
      )}
      {status && <p role="status">{status}</p>}
      {!!sentPeople.length && (
        <SavePeople
          key={sentPeople.map((p) => p.email || p.phone).join()}
          people={sentPeople}
        />
      )}
      {sentLink && (
        <a className="text-link" href={sentLink}>
          Open the sent design ↗
        </a>
      )}
      {error && <p role="alert">{error}</p>}
      {!!data?.messages.length && (
        <div className="stationery-history">
          <div className="section-heading">
            <h3>Delivery status</h3>
            <button
              className="text-link"
              onClick={() => refresh().catch((e) => setError(e.message))}
            >
              Refresh status
            </button>
          </div>
          <p role="status">
            {total("sent")} sent, {waiting} waiting, {total("failed")} didn’t
            arrive, {total("unknown")} unknown
          </p>
          <label>
            Filter deliveries
            <select
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value);
                setVisible(50);
              }}
            >
              {["all", "sent", "waiting", "failed", "unknown"].map((k) => (
                <option value={k} key={k}>
                  {k}
                </option>
              ))}
            </select>
          </label>
          <ul>
            {data.messages
              .filter(
                (m) => filter === "all" || statusGroup(m.state) === filter,
              )
              .slice(0, visible)
              .map((m) => (
                <li key={m.id}>
                  <span>
                    {m.recipient.name || m.recipient.address}{" "}
                    <small>· {m.channel === "sms" ? "Text" : "Email"}</small>
                  </span>
                  <span>
                    {m.error === "list_review"
                      ? "Paused. Check the list."
                      : m.error === "opted_out"
                        ? "Not sent. This person has opted out."
                        : states[m.state] || m.state}
                  </span>
                </li>
              ))}
          </ul>
          {data.messages.filter(
            (m) => filter === "all" || statusGroup(m.state) === filter,
          ).length > visible && (
            <button
              className="secondary"
              onClick={() => setVisible(visible + 50)}
            >
              Show more
            </button>
          )}
        </div>
      )}
    </section>
  );
}

export function ReceivedStationery({
  token,
  delivery,
}: {
  token: string;
  delivery: string;
}) {
  const [value, setValue] = useState<{
    design: DesignDocument;
    title: string;
  }>();
  const [error, setError] = useState(false);
  const endpoint = "/api/invitations/" + token + "/stationery/" + delivery;
  useEffect(() => {
    let active = true;
    request<{ design: DesignDocument; title: string }>(endpoint)
      .then((result) => {
        if (active) setValue(result);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [endpoint]);
  return (
    <section className="received-stationery">
      {error ? (
        <>
          <h1>Invitation unavailable</h1>
          <p>Ask your host for the current invitation link.</p>
        </>
      ) : value ? (
        <>
          <h1>{value.title}</h1>
          <DesignCanvas
            value={value.design}
            artUrl={value.design.artId ? endpoint + "/artwork" : undefined}
            animate
          />
          <Link className="primary" to={"/g/" + token}>
            Open the card box ↗
          </Link>
        </>
      ) : (
        <p role="status">Opening invitation…</p>
      )}
    </section>
  );
}
