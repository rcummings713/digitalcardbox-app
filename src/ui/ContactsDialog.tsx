import { useState, useRef } from "react";
import {
  collect,
  person,
  type Channel,
  type ParseResult,
} from "../modules/contacts/public";
import { listContacts, ContactForm, type Contact } from "./ContactForm";
export const matches = (c: Contact, q: string) =>
  [c.name, c.email, c.phone, c.nameOnCard]
    .join(" ")
    .toLowerCase()
    .includes(q.trim().toLowerCase());
export function ContactsDialog({ add }: { add: (r: ParseResult) => boolean }) {
  const dialog = useRef<HTMLDialogElement>(null),
    [list, set] = useState<Contact[]>([]),
    [query, Q] = useState(""),
    [error, E] = useState(""),
    [editing, F] = useState(false),
    [selection, S] = useState(new Map<string, Channel>());
  const rows = list.filter((c) => matches(c, query));
  function finish(entries: [Contact, Channel][]) {
    const selected = entries.map(([c, channel]) => ({
      ...person({ ...c, channel, source: "saved" }),
      contactId: c.id,
    }));
    if (add(collect(selected))) dialog.current?.close();
    else E("Choose fewer people.");
  }
  return (
    <>
      <button
        type="button"
        className="secondary"
        onClick={async () => {
          Q("");
          E("");
          F(false);
          S(new Map());
          set([]);
          dialog.current?.showModal();
          try {
            set(await listContacts());
          } catch (e) {
            E((e as Error).message);
          }
        }}
      >
        My contacts
      </button>
      <dialog ref={dialog} aria-label="My contacts" className="contact-dialog">
        <div className="bulk-stack">
          {error && <p role="alert">{error}</p>}
          {editing ? (
            <ContactForm
              quick
              cancel={() => F(false)}
              done={(c) => {
                F(false);
                set([c, ...list.filter((p) => p.id !== c.id)]);
                const channel = c.email ? "email" : "sms";
                if (channel === "email" ? c.emailOptOut : c.phoneOptOut)
                  E("Contact saved. This person opted out.");
                else finish([[c, channel]]);
              }}
            />
          ) : (
            <>
              <h2>My contacts</h2>
              <label>
                Find contacts
                <input
                  type="search"
                  value={query}
                  onChange={(e) => Q(e.target.value)}
                />
              </label>
              <div className="bulk-row">
                <button
                  type="button"
                  className="secondary"
                  onClick={() => F(true)}
                >
                  New contact
                </button>
                <button
                  type="button"
                  className="secondary"
                  onClick={() =>
                    S(
                      new Map(
                        rows
                          .filter((p) => p.email && !p.emailOptOut)
                          .map((p) => [p.id, "email"]),
                      ),
                    )
                  }
                >
                  Select all
                </button>
              </div>
              {rows.map((p) => (
                <div key={p.id}>
                  <strong>{p.name}</strong>
                  {(["email", "sms"] as const).map((c) => {
                    const address = c === "email" ? p.email : p.phone,
                      off = c === "email" ? p.emailOptOut : p.phoneOptOut;
                    return (
                      address && (
                        <label key={c} className="direct-check">
                          <input
                            type="checkbox"
                            disabled={off}
                            checked={selection.get(p.id) === c}
                            onChange={(e) => {
                              const next = new Map(selection);
                              if (e.target.checked) next.set(p.id, c);
                              else next.delete(p.id);
                              S(next);
                            }}
                          />
                          <span>
                            {c === "sms" ? "Text " : "Email "}
                            {address}
                            {off ? " · Opted out" : ""}
                          </span>
                        </label>
                      )
                    );
                  })}
                </div>
              ))}
              <div className="picker-actions">
                <button
                  type="button"
                  className="secondary"
                  onClick={() => dialog.current?.close()}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="primary"
                  disabled={!selection.size}
                  onClick={() =>
                    finish(
                      list
                        .filter((p) => selection.has(p.id))
                        .map((p) => [p, selection.get(p.id)!]),
                    )
                  }
                >
                  Add selected ({selection.size})
                </button>
              </div>
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
