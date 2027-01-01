import { GoogleImport } from "./GoogleContactsCallback";
import { SavePeople, useAccount } from "./ContactForm";
import { ContactsDialog } from "./ContactsDialog";
import { useRef, useState, useId, type ReactNode } from "react";
import { parseCampaign, parseCsv } from "../modules/contacts/csv";
import { parseVcard } from "../modules/contacts/vcard";
import { parsePaste } from "../modules/contacts/paste";
import {
  collect,
  person,
  deviceContact,
  problems,
  type ParsedPerson,
  type ParseResult,
} from "../modules/contacts/public";
import { ImportGuide, rememberImport } from "./ImportGuide";
import "./direct-cards.css";
import "./recipient-picker.css";

export type Recipient = ParsedPerson & {
  note?: string;
  contactId?: string;
  guestContactId?: string;
};
const label = (p: Recipient) =>
  p.name || p.email || p.phone || "Unnamed person";
const target = (p: Recipient) => (p.channel === "sms" ? p.phone : p.email);
const score = (p: Recipient) =>
  p.problem === "no_email" ? 2 : p.problem ? 0 : 1;
export function recipientError(p: Recipient, card = false) {
  if (p.problem) return problems[p.problem];
  if (card && (p.nameOnCard || "").length > 32)
    return "Use up to 32 characters on the envelope.";
  return "";
}
type Props = {
  people: Recipient[];
  onChange: (list: Recipient[]) => void;
  limit: number;
  campaign?: boolean;
  hideSaved?: boolean;
  card?: boolean;
  extra?: (open: (r: ParseResult) => void) => ReactNode;
  children?: ReactNode;
};
export function RecipientPicker({
  people,
  onChange,
  limit,
  campaign = false,
  hideSaved = false,
  card = false,
  extra,
  children,
}: Props) {
  const signed = useAccount();
  const googleOpen = useRef(false);
  const box = useRef<HTMLTextAreaElement>(null),
    file = useRef<HTMLInputElement>(null),
    guide = useRef<HTMLDialogElement>(null),
    choose = useRef<HTMLDialogElement>(null),
    edit = useRef<HTMLDialogElement>(null);
  const [paste, setPaste] = useState(""),
    [message, setMessage] = useState(""),
    [error, setError] = useState(""),
    [search, setSearch] = useState(""),
    [show, setShow] = useState(50);
  const [imported, setImported] = useState<ParseResult>(),
    [ticks, setTicks] = useState(new Set<number>()),
    [query, setQuery] = useState(""),
    [page, setPage] = useState(50),
    [csv, setCsv] = useState(""),
    [sheet, setSheet] = useState(false);
  const [editing, setEditing] = useState(-1),
    [draft, setDraft] = useState<Recipient>(),
    [problem, setProblem] = useState(""),
    fieldId = useId();
  const remaining = limit - people.length;
  function add(result: ParseResult) {
    const combined = collect([...people, ...result.people]);
    if (combined.people.length > limit) {
      setError("Choose up to " + remaining + " more people.");
      return false;
    }
    const added = combined.people.slice(people.length),
      n = combined.duplicates + result.duplicates;
    onChange(combined.people);
    setMessage(
      added.length +
        " added, " +
        added.filter((p) => recipientError(p, card)).length +
        " need a fix." +
        (n
          ? " " +
            n +
            (n === 1 ? " person was" : " people were") +
            " already on the list."
          : ""),
    );
    setError(
      result.unread.length ? "Check the remaining lines in the box." : "",
    );
    return true;
  }
  function addText() {
    const result = parsePaste(paste);
    if (add(result)) setPaste(result.unread.join("\n"));
    box.current?.focus();
  }
  function open(result: ParseResult, all = false) {
    guide.current?.close();
    setError("");
    setPage(50);
    setQuery("");
    googleOpen.current = result.people[0]?.source === "google";
    setImported(result);
    setTicks(
      new Set(
        all && result.people.length <= remaining
          ? result.people.map((_, i) => i)
          : [],
      ),
    );
    choose.current?.showModal();
  }
  async function readFile(f: File) {
    try {
      const vcard = /\.vcf$/i.test(f.name);
      const xlsx = campaign && /\.xlsx$/i.test(f.name);
      if (!xlsx && /\.xlsx?$/i.test(f.name)) throw Error("Save it as CSV first.");
      if (f.size > (vcard ? 5 : 1) * 1048576)
        throw Error(
          vcard ? "Choose a vCard up to 5 MB." : "Choose a file up to 1 MB.",
        );
      const content = xlsx ? await (await import("../modules/contacts/workbook")).workbookCsv(f) : await f.text();
      if (vcard || /^BEGIN:VCARD/im.test(content)) open(parseVcard(content));
      else if (/\.txt$/i.test(f.name)) {
        const rows = content.split(/\r?\n/).filter((s) => s.trim());
        if (rows.length > 2000) throw Error("Choose up to 2,000 people.");
        const parsed = parsePaste(content);
        open(
          collect(
            [
              ...parsed.people.map((p) =>
                person({ name: p.name, email: p.email, source: "csv" }),
              ),
              ...parsed.unread.map((name) => person({ name, source: "csv" })),
            ],
            ["Phone numbers"],
          ),
        );
      } else {
        const parsed = campaign ? parseCampaign(content) : parseCsv(content);
        if (parsed.columns) setCsv(content);
        open(parsed, sheet && !parsed.phoneColumns?.length);
      }
      rememberImport();
    } catch (e) {
      guide.current?.close();
      setError((e as Error).message);
    }
  }
  function upload() {
    file.current?.click();
  }
  async function contacts() {
    if (
      window.isSecureContext &&
      "contacts" in navigator &&
      "ContactsManager" in window
    ) {
      try {
        const picker = navigator.contacts as {
          select: (
            keys: string[],
            opt: { multiple: boolean },
          ) => Promise<Parameters<typeof deviceContact>[0][]>;
        };
        const list = await picker.select(["name", "email"], { multiple: true });
        if (list.length) open(collect(list.map(deviceContact)));
      } catch (e) {
        if ((e as Error).name !== "AbortError") guide.current?.showModal();
      }
    } else guide.current?.showModal();
  }
  function start(p: Recipient, i: number) {
    setEditing(i);
    setDraft({ ...p });
    setProblem("");
    edit.current?.showModal();
  }
  function save() {
    if (!draft) return;
    const original = people[editing],
      manual = !!draft.phone && draft.phone !== original.phone;
    const value = {
      ...draft,
      ...person({
        ...draft,
        source: manual ? "typed" : draft.source,
        phoneOrigin: manual ? "typed" : draft.phoneOrigin,
        firstName: draft.name !== original.name ? "" : draft.firstName,
        channel: !draft.email && draft.phone ? "sms" : draft.channel,
      }),
    };
    const issue = recipientError(value, card);
    if (issue) {
      setProblem(issue);
      return;
    }
    if (people.some((p, i) => i !== editing && target(value) === target(p))) {
      setProblem("This person is already on the list.");
      return;
    }
    onChange(people.map((p, i) => (i === editing ? value : p)));
    edit.current?.close();
  }
  function filtered(list: Recipient[], q: string) {
    return list
      .map((p, i) => ({ p, i }))
      .filter(({ p }) =>
        [p.name, p.email, p.phone]
          .join(" ")
          .toLowerCase()
          .includes(q.trim().toLowerCase()),
      );
  }
  const visible = filtered(people, search).sort(
    (a, b) => score(a.p) - score(b.p),
  );
  const options = filtered(imported?.people || [], query);
  const missing = people.filter((p) => p.problem === "no_email").length;
  const ignored =
    imported?.ignoredColumns.filter(
      (c) => !imported.phoneColumns?.includes(c),
    ) || [];
  const phones = imported?.phoneColumns || [];
  const fixes = people.filter((p) => recipientError(p, card)).length;
  return (
    <div className="bulk-page bulk-stack recipient-picker">
      <section className="direct-panel bulk-fields">
        <h2>{card ? "Add people" : "Who’s it for?"}</h2>
        <label>
          Type or paste names, emails or US mobile numbers
          <textarea
            rows={3}
            ref={box}
            value={paste}
            placeholder={"Maya Lee, maya@example.test\n(202) 555-0123"}
            onChange={(e) => setPaste(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                addText();
              }
            }}
          />
        </label>
        {card && paste.trim() && <p role="status">Select Add people to include these recipients in your order.</p>}
        <div className="bulk-methods">
          <button
            type="button"
            className="secondary"
            disabled={!paste.trim()}
            onClick={addText}
          >
            Add people
          </button>
          <button type="button" className="secondary" onClick={contacts}>
            Choose from contacts
          </button>
          <button type="button" className="secondary" onClick={upload}>
            Upload a file
          </button>
          {!hideSaved && signed && <ContactsDialog add={add} />}
          {signed && (
            <GoogleImport
              open={open}
              expire={() => {
                if (googleOpen.current) {
                  choose.current?.close();
                  setError("Google contacts expired. Choose them again.");
                }
              }}
            />
          )}
          {extra?.((r) => open(r))}
        </div>
        {campaign&&<div className="bulk-fields"><button type="button" className="secondary" onClick={upload}>Upload CSV or Excel</button>
          <p>Use Name, Email and an optional Note column. For .xlsx, use plain text on the first sheet.</p></div>}
        <input
          hidden
          aria-label="Recipients file"
          type="file"
          ref={file}
          accept={campaign ? ".csv,.xlsx,.txt" : ".vcf,.csv,.txt,text/vcard,text/x-vcard,text/csv,text/plain"}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void readFile(f);
          }}
        />
        <p className="bulk-lead">
          Imported people get email only. Files stay on this device. We don’t
          keep the rest.
        </p>
        <details>
          <summary>Using your own spreadsheet?</summary>
          <label className="bulk-pick">
            <input
              type="checkbox"
              checked={sheet}
              onChange={(e) => setSheet(e.target.checked)}
            />
            I made this CSV for this send. Preselect its email list.
          </label>
        </details>
        <span role="status">{message}</span>
        {error && (
          <p role="alert" className="bulk-flag">
            ! {error}
          </p>
        )}
      </section>
      {people.length > 0 && (
        <section className="direct-panel">
          <div className="bulk-count">
            <h2>
              {people.length} {people.length === 1 ? "person" : "people"}
            </h2>
            {fixes > 0 && (
              <span className="bulk-flag">! {fixes} need a fix</span>
            )}
            <input
              type="search"
              aria-label="Search recipients"
              placeholder="Search people"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setShow(50);
              }}
            />
          </div>
          <ul className="bulk-list">
            {visible.slice(0, show).map(({ p, i }, k) => {
              const issue = recipientError(p, card);
              return (
                <li
                  key={i}
                  className={"bulk-person" + (issue ? " needs-fix" : "")}
                >
                  <div>
                    {p.problem === "no_email" &&
                      visible[k - 1]?.p.problem !== "no_email" && (
                        <strong>
                          {missing}{" "}
                          {missing === 1 ? "person has" : "people have"} no
                          email address
                        </strong>
                      )}
                    <strong>{p.name || "No name"}</strong>
                    <span>
                      {target(p)} {target(p) && "·"}{" "}
                      {p.channel === "sms" ? "Text" : "Email"}
                    </span>
                    {issue && <span className="bulk-problem">! {issue}</span>}
                    {p.suggestion && (
                      <>
                        <span>Did you mean {p.suggestion}?</span>
                        <button
                          type="button"
                          className="text-link"
                          onClick={() => {
                            const fixed = person({ ...p, email: p.suggestion });
                            onChange(
                              collect(
                                people.map((row, j) =>
                                  i === j
                                    ? { ...p, ...fixed, suggestion: undefined }
                                    : row,
                                ),
                              ).people,
                            );
                          }}
                        >
                          Use {p.suggestion.split("@")[1]}
                        </button>
                      </>
                    )}
                  </div>
                  <div className="bulk-row">
                    {!hideSaved &&
                      signed &&
                      !issue &&
                      p.name &&
                      p.source !== "guest" &&
                      p.source !== "saved" && (
                        <SavePeople key={target(p)} people={[p]} single />
                      )}
                    {p.source !== "guest" && (
                      <button
                        type="button"
                        className="text-link"
                        onClick={() => start(p, i)}
                        aria-label={
                          (issue ? "Add details for " : "Edit ") + label(p)
                        }
                      >
                        {issue ? "Add details" : "Edit"}
                      </button>
                    )}
                    <button
                      type="button"
                      className="text-link"
                      aria-label={"Remove " + label(p)}
                      onClick={() => onChange(people.filter((_, j) => i !== j))}
                    >
                      Remove
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          {visible.length > show && (
            <button
              className="secondary"
              type="button"
              onClick={() => setShow(show + 50)}
            >
              Show more
            </button>
          )}
        </section>
      )}
      {children}
      <ImportGuide dialog={guide} upload={upload} />
      <dialog
        ref={choose}
        className="contact-dialog"
        aria-label="Choose people"
        onClose={() => {
          googleOpen.current = false;
          setImported(undefined);
          setCsv("");
          setSheet(false);
        }}
      >
        {imported && (
          <div className="bulk-fields">
            <h2>Choose people</h2>
            <p className="bulk-lead">
              Only the people you choose are added. We don’t keep the rest.
            </p>
            {phones.map((c, i) => (
              <p key={i} className="bulk-lead">
                We didn’t use the {c} column. Imported people get email.
              </p>
            ))}
            {ignored.length > 0 && (
              <p className="bulk-lead">
                We didn’t use these columns — {ignored.join(", ")}.
              </p>
            )}
            {imported.hints?.size && !phones.length ? (
              <p className="bulk-lead">Imported phone numbers won’t be used.</p>
            ) : null}
            {imported.columns && (
              <form
                className="bulk-fields"
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = new FormData(e.currentTarget);
                  const name = Number(form.get("name")),
                    email = Number(form.get("email"));
                  setImported(parseCsv(csv, { email, name }));
                  setTicks(new Set());
                }}
              >
                {["name", "email"].map((key) => (
                  <label key={key}>
                    Choose the {key} column
                    <select name={key}>
                      <option value="-1">None</option>
                      {imported.columns!.map((col, i) =>
                        phones.includes(col) ? null : (
                          <option key={i} value={i}>
                            {col}
                          </option>
                        ),
                      )}
                    </select>
                  </label>
                ))}
                <button className="secondary">Use columns</button>
              </form>
            )}
            <input
              type="search"
              aria-label="Search imported people"
              placeholder="Search people"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(50);
              }}
            />
            <ul className="bulk-list">
              {options.slice(0, page).map(({ p, i }) => (
                <li key={i}>
                  <label className="bulk-pick">
                    <input
                      type="checkbox"
                      checked={ticks.has(i)}
                      disabled={ticks.size >= remaining && !ticks.has(i)}
                      onChange={(e) => {
                        const next = new Set(ticks);
                        if (e.target.checked) next.add(i);
                        else next.delete(i);
                        setTicks(next);
                      }}
                    />
                    <span>
                      <b>{label(p)}</b>
                      {p.email || "No email"} {imported.hints?.get(p)}{" "}
                      {p.problem && " · " + problems[p.problem]}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            {options.length > page && (
              <button
                className="secondary"
                type="button"
                onClick={() => setPage(page + 50)}
              >
                Show more
              </button>
            )}
            <div className="picker-actions">
              <strong role="status">{ticks.size} selected</strong>
              <button
                type="button"
                className="text-link"
                onClick={() => choose.current?.close()}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!ticks.size}
                className="primary"
                onClick={() => {
                  if (
                    add({
                      ...imported,
                      people: imported.people.filter((_, i) => ticks.has(i)),
                    })
                  )
                    choose.current?.close();
                }}
              >
                Add selected
              </button>
            </div>
          </div>
        )}
      </dialog>
      <dialog
        ref={edit}
        className="contact-dialog"
        aria-label="Edit person"
        onClose={() => setDraft(undefined)}
      >
        {draft && (
          <form
            className="bulk-fields"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <h2>Edit person</h2>
            <label>
              Name
              <input
                value={draft.name}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    name: e.target.value,
                    nameOnCard:
                      draft.nameOnCard === draft.name
                        ? e.target.value
                        : draft.nameOnCard,
                  })
                }
              />
            </label>
            {card && (
              <label>
                Name on card
                <input
                  value={draft.nameOnCard || ""}
                  onChange={(e) =>
                    setDraft({ ...draft, nameOnCard: e.target.value })
                  }
                />
              </label>
            )}
            <label>
              Email
              <input
                type="email"
                aria-describedby={fieldId}
                value={draft.email}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    email: e.target.value,
                    channel: e.target.value ? "email" : "sms",
                  })
                }
              />
            </label>
            <label>
              Enter a US mobile number
              <input
                type="tel"
                aria-describedby={fieldId}
                value={draft.phone}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    phone: e.target.value,
                    channel: e.target.value ? "sms" : "email",
                  })
                }
              />
            </label>
            {draft.phone && draft.email && (
              <label>
                Delivery
                <select
                  value={draft.channel}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      channel: e.target.value as Recipient["channel"],
                    })
                  }
                >
                  <option value="email">Email</option>
                  <option value="sms">Text</option>
                </select>
              </label>
            )}
            {card && (
              <label>
                Write a different note
                <textarea
                  maxLength={600}
                  value={draft.note || ""}
                  onChange={(e) => setDraft({ ...draft, note: e.target.value })}
                />
              </label>
            )}
            <span className="bulk-flag" role="alert" id={fieldId}>
              {problem}
            </span>
            <div className="bulk-methods">
              <button className="primary">Save details</button>
              <button
                type="button"
                className="secondary"
                onClick={() => edit.current?.close()}
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </dialog>
    </div>
  );
}
