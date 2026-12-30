import { useState, useEffect } from "react";
import { request, type SessionResponse } from "./api";
import { person, collect, problems } from "../modules/contacts/public";
import type { Recipient } from "./RecipientPicker";
import "./direct-cards.css";
import "./recipient-picker.css";
import "./cart.css";

type Guest = {
  id: string;
  name: string;
  email: string;
  phone: string;
  phoneOrigin?: "opted_in";
  added: boolean;
  emailOptOut: boolean;
  phoneOptOut: boolean;
};
type Answers = { path: string | null; revision: number; contacts: Guest[] };
export function DetailLink({
  eventId,
  people,
  onChange,
  canAdd,
}: {
  eventId: string;
  people: Recipient[];
  canAdd: boolean;
  onChange: (next: Recipient[]) => void;
}) {
  const [data, set] = useState<Answers>(),
    [error, E] = useState(""),
    [message, M] = useState(""),
    [busy, B] = useState(false),
    [query, Q] = useState("");
  const url = "/api/host/events/" + eventId + "/details";
  async function load() {
    E("");
    B(true);
    try {
      set(await request<Answers>(url));
    } catch (e) {
      E((e as Error).message);
    } finally {
      B(false);
    }
  }
  async function update(action: string, guest?: Guest, sms = false) {
    if (!data || busy) return;
    if (
      (action === "disable" || action === "replace") &&
      !confirm(
        "Stop the previous link working? Saved responses will stay with this event.",
      )
    )
      return;
    let added: Recipient[] = [];
    if (guest) {
      const entry: Recipient = {
        ...person({
          name: guest.name,
          email: sms ? "" : guest.email,
          phone: sms ? guest.phone : "",
          source: "guest",
          phoneOrigin: sms ? "opted_in" : undefined,
          channel: sms ? "sms" : "email",
        }),
        guestContactId: guest.id,
      };
      added = collect([...people, entry]).people;
      if (added.length === people.length) {
        E("That address is already on the list.");
        return;
      }
      if (added.length > 500) {
        E("Choose up to 500 guests.");
        return;
      }
    }
    E("");
    M("");
    B(true);
    try {
      const { csrfToken } = await request<SessionResponse>("/api/session");
      set(
        await request<Answers>(
          url,
          {
            method: "POST",
            body: JSON.stringify({
              action,
              revision: data.revision,
              contactId: guest?.id,
            }),
          },
          csrfToken,
        ),
      );
      if (guest) {
        onChange(added);
        M(guest.name + " added. Check the list before sending.");
      }
    } catch (e) {
      E((e as Error).message);
    } finally {
      B(false);
    }
  }
  const link = data?.path ? location.origin + data.path : "";
  const visible =
    data?.contacts.filter((c) =>
      (c.name + " " + c.email).toLowerCase().includes(query.toLowerCase()),
    ) || [];
  return (
    <details
      className="bulk-page cart-page detail-link"
      onToggle={(e) => {
        if (e.currentTarget.open) void load();
      }}
    >
      <summary>Ask people for their details</summary>
      <div className="direct-panel bulk-fields">
        <p>
          Share one private link with your guests. Responses stay in this event.
          Nobody gets an invitation until you add them and send.
        </p>
        {error && <p role="alert">{error}</p>}
        {message && <p role="status">{message}</p>}
        {busy && <p role="status">Updating…</p>}
        {data && (
          <>
            {link ? (
              <>
                <label>
                  Private details link
                  <input
                    value={link}
                    readOnly
                    onFocus={(e) => e.target.select()}
                  />
                </label>
                <div className="bulk-methods">
                  <button
                    type="button"
                    className="primary"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(link);
                        M("Private link copied.");
                      } catch {
                        E("Select and copy the link above.");
                      }
                    }}
                  >
                    Copy link
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    className="secondary"
                    onClick={() => update("replace")}
                  >
                    Replace link
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    className="secondary"
                    onClick={() => update("disable")}
                  >
                    Turn off link
                  </button>
                </div>
              </>
            ) : (
              <button
                type="button"
                className="primary"
                disabled={busy}
                onClick={() => update("create")}
              >
                Create private link
              </button>
            )}
            <div className="bulk-count">
              <h3>Guest responses ({data.contacts.length})</h3>
              <button
                type="button"
                className="secondary"
                disabled={busy}
                onClick={load}
              >
                Refresh responses
              </button>
            </div>
            {data.contacts.length > 0 && (
              <>
                {!canAdd && <p>Choose an invitation design to add guests.</p>}
                <label>
                  Search responses
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => Q(e.target.value)}
                  />
                </label>
                <ul className="bulk-list">
                  {visible.map((g) => (
                    <li key={g.id} className="bulk-person">
                      <div>
                        <strong>
                          {g.name} · {g.added ? "Added" : "New"}
                        </strong>
                        <span>
                          {g.email}
                          {g.emailOptOut ? " · Opted out" : ""}
                        </span>
                        {g.phone && (
                          <span>
                            {g.phone}
                            {g.phoneOptOut ? " · Opted out" : " · Opted in"}
                          </span>
                        )}
                      </div>
                      <div className="bulk-methods">
                        <button
                          type="button"
                          className="secondary"
                          disabled={busy || !canAdd || g.emailOptOut}
                          onClick={() => update("add", g)}
                        >
                          Add for email
                        </button>
                        {g.phoneOrigin === "opted_in" && (
                          <button
                            type="button"
                            className="secondary"
                            disabled={busy || !canAdd || g.phoneOptOut}
                            onClick={() => update("add", g, true)}
                          >
                            Add for text
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </div>
    </details>
  );
}
type PublicInfo = { title: string; hosts: string; consent: string | null; testOutbox?: boolean };
export default function GuestDetails({ token }: { token: string }) {
  const url = "/api/details/" + token;
  const [data, set] = useState<PublicInfo>(),
    [name, N] = useState(""),
    [email, E] = useState(""),
    [phone, P] = useState(""),
    [allowSms, S] = useState(false),
    [busy, B] = useState(false),
    [done, D] = useState(false),
    [error, report] = useState("");
  useEffect(() => {
    let active = true;
    request<PublicInfo>(url)
      .then((v) => {
        if (active) set(v);
      })
      .catch(() => {
        if (active)
          report(
            "This link is no longer available. Ask your host for a new one.",
          );
      });
    return () => {
      active = false;
    };
  }, [url]);
  async function send() {
    const row = person({ name, email });
    if (row.problem) {
      report(
        row.suggestion
          ? "Did you mean " + row.suggestion + "?"
          : problems[row.problem],
      );
      return;
    }
    report("");
    B(true);
    try {
      await request(url, {
        method: "POST",
        body: JSON.stringify({ name, email, phone, allowSms }),
      });
      D(true);
      P("");
      N("");
      E("");
      S(false);
    } catch (e) {
      report((e as Error).message);
    } finally {
      B(false);
    }
  }
  return (
    <div className="direct-page bulk-page bulk-stack cart-page guest-details">
      <h1>{data?.title || "Your details"}</h1>
      {error && <p role="alert">{error}</p>}
      {done ? (
        <section className="direct-panel bulk-fields">
          <h2>Thanks for sharing your details.</h2>
          <p role="status">Your host will review your response.</p>
        </section>
      ) : data ? (
        <form
          className="direct-panel bulk-fields"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <h2>Share your details with {data.hosts}</h2>
          <p>
            Only the host can see your response. They can use your email to
            invite you to this event.
          </p>
          <label>
            Your name
            <input
              required
              autoComplete="name"
              maxLength={80}
              value={name}
              onChange={(e) => N(e.target.value)}
            />
          </label>
          <label>
            Email address
            <input
              required
              autoComplete="email"
              type="email"
              maxLength={254}
              value={email}
              onChange={(e) => E(e.target.value)}
            />
          </label>
          {data.consent && (
            <>
              <label>
                US mobile number (optional)
                <input
                  type="tel"
                  required={allowSms}
                  maxLength={28}
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => P(e.target.value)}
                />
              </label>
              <label className="direct-check">
                <input
                  type="checkbox"
                  checked={allowSms}
                  onChange={(e) => S(e.target.checked)}
                />
                <span>{data.consent}</span>
              </label>
              <p>
                We only keep your number if you choose texts.
                {data.testOutbox && " This preview uses a test outbox."}
              </p>
            </>
          )}
          <button type="submit" className="primary" disabled={busy}>
            {busy ? "Sharing…" : "Share my details"}
          </button>
        </form>
      ) : (
        !error && <p role="status">Opening the invitation…</p>
      )}
    </div>
  );
}
