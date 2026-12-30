import { useState, useEffect } from "react";
import {
  ContactForm,
  listContacts,
  save,
  addMany,
  type Contact,
} from "./ContactForm";
import { RecipientPicker, type Recipient } from "./RecipientPicker";
import { matches } from "./ContactsDialog";
import "./cart.css";
function download(list: Contact[]) {
  const field = (v = "") =>
    '"' + (/^\s*[=+@-]/.test(v) ? "'" : "") + v.replaceAll('"', '""') + '"';
  const csv = [
    "Name,Name on card,Email,Mobile number",
    ...list.map((p) =>
      [p.name, p.nameOnCard, p.email, p.phone].map(field).join(","),
    ),
  ].join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([csv], { type: "text/csv;charset=utf-8" }),
  );
  link.download = "contacts.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 3000);
}
export default function ContactsPage() {
  const [list, set] = useState<Contact[]>([]),
    [query, Q] = useState(""),
    [edit, F] = useState<Contact | "new" | "import">(),
    [imported, I] = useState<Recipient[]>([]),
    [error, E] = useState(""),
    [message, M] = useState(""),
    [busy, B] = useState(false);
  async function refresh() {
    try {
      set(await listContacts());
    } catch (e) {
      E((e as Error).message);
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  async function perform(action: () => Promise<string>) {
    E("");
    B(true);
    try {
      M(await action());
      F(undefined);
      I([]);
      Q("");
    } catch (e) {
      E((e as Error).message);
    } finally {
      B(false);
      await refresh();
    }
  }
  const rows = list.filter((c) => matches(c, query));
  return (
    <div className="direct-page bulk-page bulk-stack cart-page contacts-page">
      <h1>Contacts</h1>
      <div className="bulk-row">
        <button className="primary" onClick={() => F("new")}>
          New contact
        </button>
        <button className="secondary" onClick={() => F("import")}>
          Import contacts
        </button>
        {!!list.length && (
          <button className="secondary" onClick={() => download(list)}>
            Download my contacts
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      {edit === "import" && (
        <>
          <p>
            Only names and email addresses are imported. Type mobile numbers
            individually to use text.
          </p>
          <RecipientPicker
            hideSaved
            people={imported}
            onChange={I}
            limit={2000}
          />
          <div className="bulk-row">
            <button
              className="primary"
              disabled={!imported.length || busy}
              onClick={() =>
                perform(() =>
                  addMany(
                    imported.map(({ name, email }) => ({
                      name,
                      email,
                      phone: "",
                      source: "file",
                    })),
                  ),
                )
              }
            >
              Save imported contacts
            </button>
            <button
              className="secondary"
              onClick={() => {
                F(undefined);
                I([]);
              }}
            >
              Cancel
            </button>
          </div>
        </>
      )}
      <div
        className={
          "bulk-layout" +
          (!edit || edit === "import" ? " bulk-layout--one" : "")
        }
      >
        <section className="direct-panel bulk-fields">
          {list.length ? (
            <>
              <label>
                Search contacts
                <input
                  type="search"
                  value={query}
                  onChange={(e) => Q(e.target.value)}
                />
              </label>
              <ul className="bulk-list">
                {rows.map((c) => (
                  <li key={c.id} className="bulk-person">
                    <div>
                      <strong>{c.name}</strong>
                      <span>
                        {c.email}
                        {c.emailOptOut ? " · Opted out" : ""}
                      </span>
                      <span>
                        {c.phone}
                        {c.phoneOptOut ? " · Opted out" : ""}
                      </span>
                    </div>
                    <div className="bulk-row">
                      <button className="secondary" onClick={() => F(c)}>
                        Edit
                      </button>
                      <button
                        className="secondary"
                        disabled={busy}
                        onClick={() =>
                          confirm("Delete " + c.name + "?") &&
                          perform(async () => {
                            await save(
                              "DELETE",
                              { revision: c.revision },
                              c.id,
                            );
                            return "Contact deleted.";
                          })
                        }
                      >
                        Delete
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
              {!rows.length && <p>No matches.</p>}
              <button
                className="secondary"
                disabled={busy}
                onClick={() =>
                  confirm("Delete all contacts? This cannot be undone.") &&
                  perform(async () => {
                    await save("DELETE", { confirmed: true });
                    return "All contacts deleted.";
                  })
                }
              >
                Delete all contacts
              </button>
            </>
          ) : (
            <p>No contacts yet.</p>
          )}
        </section>
        {edit && edit !== "import" && (
          <ContactForm
            key={edit === "new" ? edit : edit.id}
            existing={edit === "new" ? undefined : edit}
            done={(c) => perform(async () => c.name + " saved.")}
            cancel={() => F(undefined)}
          />
        )}
      </div>
    </div>
  );
}
