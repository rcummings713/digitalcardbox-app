import { useState, type ReactNode } from "react";
import { permissions } from "../modules/contacts/consent";
import { recipientError, type Recipient } from "./RecipientPicker";
export type Consent = {
  confirmed: boolean;
  terms: boolean;
  smsConsent: boolean;
};
export type Estimate = {
  emails: number;
  texts: number;
  emailsToday: number;
  textsToday: number;
  quiet: boolean;
};
type Props = {
  people: Recipient[];
  title: string;
  render: (i: number) => ReactNode;
  edit: () => void;
  issues?: string[];
  warnings?: string[];
  summary: ReactNode;
  addToCart?: (consent: Consent) => void;
  action: string;
  estimate?: Estimate;
  busy: boolean;
  card?: boolean;
  onContinue: (consent: Consent) => void;
  consent?: boolean;
  combined?: boolean;
};
export const emptyConsent = {
  confirmed: false,
  terms: false,
  smsConsent: false,
};
export function Permissions({
  sms,
  value,
  onChange,
}: {
  sms: boolean;
  value: Consent;
  onChange: (v: Consent) => void;
}) {
  return (
    <div className="bulk-fields">
      {(Object.keys(permissions) as (keyof Consent)[]).map((key) =>
        key === "smsConsent" && !sms ? null : (
          <label key={key} className="direct-check">
            <input
              type="checkbox"
              checked={value[key]}
              onChange={(e) => onChange({ ...value, [key]: e.target.checked })}
            />
            <span>{permissions[key]}</span>
          </label>
        ),
      )}
      <div className="bulk-methods">
        <a className="text-link" href="/terms" target="_blank" rel="noopener">
          Terms
        </a>
        <a className="text-link" href="/privacy" target="_blank" rel="noopener">
          Privacy notice
        </a>
      </div>
    </div>
  );
}
export function CheckEverything({
  people,
  title,
  render,
  edit,
  issues = [],
  warnings = [],
  summary,
  action,
  addToCart,
  estimate,
  busy,
  card = false,
  onContinue,
  consent = true,
  combined = false,
}: Props) {
  const SectionHeading = card ? "h2" : "h3";
  const [index, setIndex] = useState(0),
    [value, setValue] = useState(emptyConsent);
  const i = Math.min(index, people.length - 1),
    p = people[i];
  const problems = [
    ...issues,
    ...people.flatMap((person, j) => {
      const issue = recipientError(person, card);
      return issue ? ["Person " + (j + 1) + " — " + issue] : [];
    }),
  ];
  if (!people.length) problems.push("Add a person.");
  const sms = people.some((v) => v.channel === "sms");
  const missing = people.filter((v) => !(v.nameOnCard ?? v.name)).length;
  const waiting = estimate
    ? estimate.emails -
      estimate.emailsToday +
      estimate.texts -
      estimate.textsToday
    : 0;
  return (
    <div className="bulk-page bulk-stack bulk-review">
      <header>
        <h2>Check everything</h2>
        <p className="bulk-lead">Nothing is sent or charged yet.</p>
      </header>
      <div className="bulk-layout">
        <div className="bulk-stack">
          {problems.length > 0 && (
            <section className="direct-panel">
              <SectionHeading>
                Fix {problems.length}{" "}
                {problems.length === 1 ? "thing" : "things"} to continue
              </SectionHeading>
              <ul className="bulk-fixes">
                {problems.map((item, j) => (
                  <li className="bulk-person" key={j}>
                    <span className="bulk-problem">! {item}</span>
                    <button className="text-link" type="button" onClick={edit}>
                      Fix
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {p && (
            <section className="direct-panel">
              <SectionHeading>{title}</SectionHeading>
              <div className="bulk-proof">
                <div>{render(i)}</div>
                <div>
                  <div className="bulk-envelope">
                    <small>{p.channel === "email" ? "Email" : "Text"}</small>
                    <b>{p.nameOnCard || p.name || "For you"}</b>
                    {p.channel === "sms" ? p.phone : p.email}
                  </div>
                  <div className="bulk-nav">
                    <button
                      type="button"
                      className="text-link"
                      disabled={!i}
                      onClick={() => setIndex(i - 1)}
                    >
                      Previous
                    </button>
                    <span aria-live="polite">
                      {i + 1} of {people.length}
                    </span>
                    <button
                      className="text-link"
                      type="button"
                      disabled={i >= people.length - 1}
                      onClick={() => setIndex(i + 1)}
                    >
                      Next
                    </button>
                  </div>
                </div>
              </div>
            </section>
          )}
          {missing > 0 && (
            <p>
              {missing} {missing === 1 ? "person has" : "people have"} no name.{" "}
              {card
                ? "Check the greeting."
                : "The email will start with the invitation."}
            </p>
          )}
          {warnings.map((w, j) => (
            <p key={j}>{w}</p>
          ))}
          {!problems.length && (
            <section className="direct-panel">
              <SectionHeading>We checked</SectionHeading>
              <ul className="bulk-checks">
                <li>
                  ✓ <span>Everyone has a delivery address.</span>
                </li>
                <li>
                  ✓ <span>Imported contacts get email only.</span>
                </li>
              </ul>
            </section>
          )}
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={edit}
          >
            Edit recipients
          </button>
        </div>
        <aside className="direct-panel bulk-fields bulk-aside">
          {summary}
          {estimate && (
            <p>
              {estimate.emails} by email · {estimate.texts} by text
            </p>
          )}
          {waiting > 0 && (
            <p>
              {people.length - waiting} can go out today. {waiting} will wait
              until tomorrow or later.
            </p>
          )}
          {estimate?.quiet && (
            <p>Texts wait until 9 am in the event’s time zone.</p>
          )}
          {estimate && estimate.emails > 50 && (
            <p>
              We check the first 50 emails for 15 minutes before sending more.
            </p>
          )}
          {consent && (
            <Permissions sms={sms} value={value} onChange={setValue} />
          )}
          {!combined && (
            <button
              type="button"
              className="primary bulk-submit"
              disabled={
                busy ||
                !!problems.length ||
                (consent &&
                  (!value.terms ||
                    !value.confirmed ||
                    (sms && !value.smsConsent)))
              }
              onClick={() => onContinue(value)}
            >
              {action}
            </button>
          )}
          {addToCart && (
            <button
              type="button"
              className="secondary"
              disabled={
                busy ||
                !!problems.length ||
                !value.terms ||
                !value.confirmed ||
                (sms && !value.smsConsent)
              }
              onClick={() => addToCart(value)}
            >
              Add to cart
            </button>
          )}
        </aside>
      </div>
    </div>
  );
}
