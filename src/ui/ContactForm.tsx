import { useState, useRef, useEffect } from "react";
import { person, problems } from "../modules/contacts/public";
import { request } from "./api";
import { useStore } from "./state";
import { Link } from "./shared";
export type Details = {
  name: string;
  email: string;
  phone: string;
  nameOnCard?: string;
  source?: string;
};
export type Contact = Details & {
  id: string;
  revision: number;
  phoneOrigin?: "typed" | "pasted";
  emailOptOut: boolean;
  phoneOptOut: boolean;
};
export const listContacts = async () =>
  (await request<{ contacts: Contact[] }>("/api/contacts")).contacts;
export async function save<T>(method: string, data: object, id = "") {
  const { csrfToken } = await request<{ csrfToken: string }>("/api/session");
  return request<T>(
    "/api/contacts" + (id ? "/" + id : ""),
    { method, body: JSON.stringify(data) },
    csrfToken,
  );
}
type Result = {
  added: { index: number; id: string }[];
  existing: { index: number; id: string; revision: number }[];
  rejected: { index: number; message: string }[];
};
export async function addMany(rows: Details[]) {
  let count = 0,
    skipped = 0,
    errors: string[] = [];
  for (let i = 0; i < rows.length; i += 100) {
    const contacts = rows.slice(i, i + 100);
    const result = await save<Result>("POST", {
      contacts,
      requestKey: crypto.randomUUID(),
    });
    count += result.added.length;
    skipped += result.existing.length;
    errors.push(...result.rejected.map((r) => r.message));
  }
  return (
    count +
    " saved. " +
    skipped +
    " already saved." +
    (errors.length ? " " + errors.length + " need attention. " + errors[0] : "")
  );
}
export function useAccount() {
  const { account, mode } = useStore();
  return mode === "server" &&
    account &&
    (!account.id.startsWith("visitor-") || account.registered)
    ? account
    : null;
}
export function SavePeople({
  people,
  single = false,
}: {
  people: Details[];
  single?: boolean;
}) {
  const account = useAccount();
  const [message, set] = useState(""),
    [busy, wait] = useState(false),
    [hidden, hide] = useState(false);
  if (!people.length || hidden) return null;
  if (!account)
    return single ? null : (
      <Link className="secondary" to="/auth/sign-in">
        Sign in to save people for next time
      </Link>
    );
  async function submit() {
    wait(true);
    try {
      set(
        await addMany(
          people.map(({ name, nameOnCard, email, phone, source }) => ({
            name,
            nameOnCard,
            email,
            phone,
            source:
              source === "csv" || source === "vcard"
                ? "file"
                : source === "device" || source === "google"
                  ? source
                  : "order",
          })),
        ),
      );
    } catch (e) {
      set((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className={single ? "bulk-row" : "direct-panel bulk-stack"}>
      {message ? (
        <span role="status">{message}</span>
      ) : (
        <>
          {!single && (
            <strong>
              Save{" "}
              {people.length === 1
                ? "this person"
                : "these " + people.length + " people"}{" "}
              for next time?
            </strong>
          )}
          <button
            className="secondary"
            type="button"
            disabled={busy}
            onClick={submit}
          >
            {single ? "Save contact" : "Save people"}
          </button>
          {!single && (
            <button
              className="secondary"
              type="button"
              disabled={busy}
              onClick={() => hide(true)}
            >
              No thanks
            </button>
          )}
        </>
      )}
    </div>
  );
}
export function ContactForm({
  existing,
  done,
  cancel,
  quick = false,
}: {
  existing?: Contact;
  done: (p: Contact) => void;
  cancel: () => void;
  quick?: boolean;
}) {
  const [name, N] = useState(existing?.name || ""),
    [email, E] = useState(existing?.email || ""),
    [phone, P] = useState(existing?.phone || ""),
    [caption, C] = useState(existing?.nameOnCard),
    [error, report] = useState(""),
    [busy, B] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    field.current?.focus();
  }, []);
  const value = person({ name, email, phone });
  async function submit() {
    report("");
    B(true);
    try {
      if (value.problem)
        throw Error(
          value.suggestion
            ? "Did you mean " + value.suggestion + "?"
            : problems[value.problem],
        );
      const row = {
        name,
        email,
        phone,
        firstName: name.trim().split(/\s+/)[0],
        nameOnCard: caption ?? name.trim().split(/\s+/)[0],
      };
      let current = existing;
      if (!current) {
        const result = await save<Result>("POST", {
          contacts: [row],
          requestKey: crypto.randomUUID(),
        });
        if (result.rejected.length) throw Error(result.rejected[0].message);
        const list = await listContacts();
        if (result.added.length) {
          const added = list.find((c) => c.id === result.added[0].id);
          if (!added) throw Error("Refresh your contacts.");
          return done(added);
        }
        current = list.find((c) => c.id === result.existing[0]?.id);
        if (
          !current ||
          !confirm(current.name + " is already saved. Update their details?")
        )
          return;
      }
      done(
        await save<Contact>(
          "PATCH",
          { ...row, revision: current.revision },
          current.id,
        ),
      );
    } catch (e) {
      report((e as Error).message);
    } finally {
      B(false);
    }
  }
  return (
    <form
      className="direct-panel bulk-fields contact-form"
      onSubmit={(e) => {
        e.preventDefault();
        e.stopPropagation();
        void submit();
      }}
    >
      <h2>{existing ? "Edit contact" : "New contact"}</h2>
      <label>
        Name
        <input
          required
          ref={field}
          maxLength={80}
          value={name}
          onChange={(e) => N(e.target.value)}
        />
      </label>
      <label>
        Name on card
        <input
          maxLength={32}
          value={caption ?? name.trim().split(/\s+/)[0]}
          onChange={(e) => C(e.target.value)}
        />
      </label>
      <label>
        Email
        <input
          type="email"
          required={!phone}
          value={email}
          onChange={(e) => E(e.target.value)}
        />
      </label>
      {value.suggestion && (
        <button
          type="button"
          className="secondary"
          onClick={() => E(value.suggestion!)}
        >
          Use {value.suggestion}?
        </button>
      )}
      <label>
        US mobile number
        <input
          type="tel"
          required={!email}
          value={phone}
          onChange={(e) => P(e.target.value)}
        />
      </label>
      <p>
        Enter an email or a number. Only type numbers you have permission to
        text.
      </p>
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy}>
        {quick ? "Save and add" : "Save contact"}
      </button>
      <button type="button" className="secondary" onClick={cancel}>
        Cancel
      </button>
    </form>
  );
}
