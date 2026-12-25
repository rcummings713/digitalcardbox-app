import { useEffect, useRef, useState } from "react";
import type { DesignDocument } from "../modules/design/contracts";
import { DesignCanvas } from "./DesignEditor";
import { request, type SessionResponse } from "./api";
import type { Occasion } from "./model";
import { Link } from "./shared";
import { useStore } from "./state";

export type StationeryKind = "invitation" | "save-the-date";
export type SavedDesign = {
  id: string;
  kind: StationeryKind;
  name: string;
  design: DesignDocument;
  revision: number;
};
type Recipient = {
  name: string;
  email: string;
  phone: string;
  emailSelected: boolean;
  smsSelected: boolean;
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
  messages: {
    id: string;
    channel: string;
    state: string;
    recipient: { name: string; address: string };
  }[];
};
const emptyRecipient = (): Recipient => ({
  name: "",
  email: "",
  phone: "",
  emailSelected: false,
  smsSelected: false,
});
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
export function parseGuestCsv(source: string): Recipient[] {
  const records: string[][] = [];
  let row: string[] = [],
    field = "",
    quoted = false,
    closed = false;
  const endField = () => {
    row.push(field.trim());
    field = "";
    closed = false;
  };
  const endRow = () => {
    endField();
    if (row.some(Boolean)) records.push(row);
    row = [];
  };
  source = source.replace(/^\uFEFF/, "");
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char !== '"') field += char;
      else if (source[i + 1] === '"') {
        field += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (char === ",") endField();
    else if (char === "\n" || char === "\r") {
      endRow();
      if (char === "\r" && source[i + 1] === "\n") i++;
    } else if (char === '"' && !field && !closed) quoted = true;
    else if (!closed && char !== '"') field += char;
    else if (!closed || !/\s/.test(char))
      throw new Error("Check the quotation marks in your CSV.");
  }
  if (quoted) throw new Error("Check the quotation marks in your CSV.");
  endRow();
  const columns = records.shift()?.map((value) => value.toLowerCase()) || [];
  if (
    new Set(columns).size !== columns.length ||
    !columns.some((c) => c === "email" || c === "phone")
  )
    throw new Error(
      "Include an email or phone column. You can also include a name column.",
    );
  if (!records.length || records.length > 100)
    throw new Error("Include 1 to 100 guests in the CSV.");
  const at = (row: string[], key: string) => row[columns.indexOf(key)] || "";
  return records.map((row, i) => {
    const email = at(row, "email"),
      phone = at(row, "phone");
    if (row.length !== columns.length || (!email && !phone))
      throw new Error(
        "Check the columns and contact details on guest row " + (i + 1) + ".",
      );
    return {
      name: at(row, "name"),
      email,
      phone,
      emailSelected: !!email,
      smsSelected: !!phone,
    };
  });
}
function recipientError(guest: Recipient) {
  if (!guest.emailSelected && !guest.smsSelected)
    return "Choose email, text, or both.";
  if (
    guest.emailSelected &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guest.email.trim())
  )
    return "Enter a valid email address.";
  if (guest.smsSelected && !/^\+[1-9]\d{7,14}$/.test(guest.phone.trim()))
    return "Enter a phone number with its country code, such as +14155550123.";
  return "";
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
  const { mode, actions, notify } = useStore();
  const [data, setData] = useState<Delivery>();
  const [kind, setKind] = useState<StationeryKind>("invitation");
  const [designId, setDesignId] = useState("");
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [guest, setGuest] = useState(emptyRecipient);
  const [confirmed, setConfirmed] = useState(false);
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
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
  if (mode !== "server") return null;
  const needsEmail = recipients.some((r) => r.emailSelected),
    needsSms = recipients.some((r) => r.smsSelected);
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
  async function send() {
    if (!selected || !confirmed) return;
    setBusy(true);
    setError("");
    try {
      const result = await postStationery<{ link?: string }>(
        event.id,
        "/send",
        {
          requestKey: requestKey.current,
          designId: selected.id,
          designRevision: selected.revision,
          recipients,
          confirmed: true,
        },
      );
      setRecipients([]);
      setConfirmed(false);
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
      <div className="stationery-selection">
        <Link to={designPath} className="secondary">Choose an invitation design</Link>
        <details>
          <summary>Use a saved design</summary>
          <div className="saved-stationery-row">
            <label>
              Stationery
              <select
                value={kind}
                onChange={(e) => {
                  setKind(e.target.value as StationeryKind);
                  setDesignId("");
                  setReview(false);
                  setConfirmed(false);
                }}
              >
                <option value="invitation">Invitation</option>
                <option value="save-the-date">Save the date</option>
              </select>
            </label>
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
              <>
                <fieldset disabled={busy} className="stationery-recipient">
                  <legend>Add a guest</legend>
                  <label>
                    Name (optional)
                    <input
                      value={guest.name}
                      maxLength={80}
                      onChange={(e) =>
                        setGuest({ ...guest, name: e.target.value })
                      }
                    />
                  </label>
                  <label>
                    Email
                    <input
                      type="email"
                      value={guest.email}
                      maxLength={254}
                      onChange={(e) =>
                        setGuest({
                          ...guest,
                          email: e.target.value,
                          emailSelected: !!e.target.value,
                        })
                      }
                    />
                  </label>
                  <label>
                    Phone
                    <input
                      type="tel"
                      value={guest.phone}
                      maxLength={20}
                      placeholder="+14155550123"
                      onChange={(e) =>
                        setGuest({
                          ...guest,
                          phone: e.target.value,
                          smsSelected: !!e.target.value,
                        })
                      }
                    />
                  </label>
                  <button
                    type="button"
                    className="secondary"
                    disabled={recipients.length >= 100}
                    onClick={() => {
                      const problem = recipientError(guest);
                      setError(problem);
                      if (!problem) {
                        setRecipients([...recipients, guest]);
                        setGuest(emptyRecipient());
                      }
                    }}
                  >
                    Add guest
                  </button>
                </fieldset>
                <label className="stationery-csv">
                  Upload guest CSV
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (!file) return;
                      try {
                        if (file.size > 65536)
                          throw new Error("Choose a CSV under 64 KB.");
                        const list = parseGuestCsv(await file.text());
                        if (recipients.length + list.length > 100)
                          throw new Error("Use up to 100 guests per send.");
                        setRecipients((current) => [...current, ...list]);
                        setError("");
                      } catch (error) {
                        setError((error as Error).message);
                      }
                    }}
                  />
                </label>
                <p className="small">
                  Use columns name, email and phone. Include the + country code
                  in phone numbers.
                </p>
              </>
            )}
            {recipients.length > 0 && (
              <ul className="stationery-recipients">
                {recipients.map((r, i) => (
                  <li key={i}>
                    <div>
                      <strong>{r.name || r.email || r.phone}</strong>
                      {r.name && (
                        <small>
                          {[r.email, r.phone].filter(Boolean).join(" · ")}
                        </small>
                      )}
                    </div>
                    <div className="stationery-channels">
                      {r.email && (
                        <label>
                          <input
                            type="checkbox"
                            checked={r.emailSelected}
                            disabled={review}
                            onChange={(e) =>
                              setRecipients((list) =>
                                list.map((item, n) =>
                                  n === i
                                    ? {
                                        ...item,
                                        emailSelected: e.target.checked,
                                      }
                                    : item,
                                ),
                              )
                            }
                          />{" "}
                          Email
                          {data.delivery.emailMode === "outbox"
                            ? " (preview)"
                            : ""}
                        </label>
                      )}
                      {r.phone && (
                        <label>
                          <input
                            type="checkbox"
                            checked={r.smsSelected}
                            disabled={review}
                            onChange={(e) =>
                              setRecipients((list) =>
                                list.map((item, n) =>
                                  n === i
                                    ? { ...item, smsSelected: e.target.checked }
                                    : item,
                                ),
                              )
                            }
                          />{" "}
                          Text
                          {data.delivery.smsMode === "outbox"
                            ? " (preview)"
                            : ""}
                        </label>
                      )}
                      {!review && (
                        <button
                          type="button"
                          className="text-link"
                          onClick={() =>
                            setRecipients((list) =>
                              list.filter((_, n) => n !== i),
                            )
                          }
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {review ? (
              <>
                <p>
                  Review {recipients.length}{" "}
                  {recipients.length === 1 ? "guest" : "guests"} for{" "}
                  <strong>{selected.name}</strong>.
                </p>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(e) => setConfirmed(e.target.checked)}
                  />{" "}
                  These guests agreed to receive this event message.
                </label>
                <div className="buttons">
                  <button
                    type="button"
                    className="secondary"
                    disabled={busy}
                    onClick={() => {
                      setReview(false);
                      setConfirmed(false);
                    }}
                  >
                    Edit recipients
                  </button>
                  <button
                    type="button"
                    className="primary"
                    disabled={!confirmed || busy}
                    onClick={send}
                  >
                    Send{" "}
                    {kind === "invitation" ? "invitations" : "save-the-dates"}
                  </button>
                </div>
              </>
            ) : (
              <button
                type="button"
                className="primary"
                disabled={!recipients.length || busy}
                onClick={() => {
                  const invalid = recipients.findIndex((r) =>
                    recipientError(r),
                  );
                  if (invalid >= 0) {
                    setError(
                      "Guest " +
                        (invalid + 1) +
                        ". " +
                        recipientError(recipients[invalid]),
                    );
                    return;
                  }
                  if (
                    (needsEmail && !data.delivery.emailReady) ||
                    (needsSms && !data.delivery.smsReady)
                  ) {
                    setError(
                      "Your selected email or text channel is unavailable.",
                    );
                    return;
                  }
                  setError("");
                  requestKey.current = crypto.randomUUID();
                  setReview(true);
                }}
              >
                Review recipients
              </button>
            )}
          </>
        )
      )}
      {status && <p role="status">{status}</p>}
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
          <ul>
            {data.messages.map((m) => (
              <li key={m.id}>
                <span>
                  {m.recipient.name || m.recipient.address}{" "}
                  <small>· {m.channel === "sms" ? "Text" : "Email"}</small>
                </span>
                <span>{states[m.state] || m.state}</span>
              </li>
            ))}
          </ul>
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
