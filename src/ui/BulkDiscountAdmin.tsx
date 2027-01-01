import {CorporateAdmin} from "./CorporateAdmin";
import { useState, useEffect } from "react";
import { request } from "./api";
import {
  unitPrice,
  cartPrice,
  type Step,
} from "../modules/billing/cart-pricing";
import "./bulk-discounts.css";
type Discount = {
  id: string;
  label: string;
  steps: Step[];
  starts_at: string;
  ends_at: string | null;
  enabled: number;
  orders: number;
  savings: number;
};
type History = { base: number; discounts: Discount[] };
const path = "/api/admin/bulk-discounts";
const money = (n: number) => "$" + (n / 100).toFixed(2);
const local = (d: Date) =>
  new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const row = (s: Step) => ({
  minQuantity: String(s.minQuantity),
  kind: s.kind,
  value: s.kind === "percent" ? String(s.value) : (s.value / 100).toFixed(2),
});
export function BulkDiscountAdmin({
  mutate,
}: {
  mutate: <T>(path: string, body: unknown, method?: string) => Promise<T>;
}) {
  const [history, setHistory] = useState<History>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [label, setLabel] = useState("Bulk discount"),
    [start, setStart] = useState(local(new Date())),
    [end, setEnd] = useState("");
  const [rows, setRows] = useState([
    row({ minQuantity: 10, kind: "percent", value: 10 }),
  ]);
  useEffect(() => {
    let active = true;
    request<History>(path)
      .then((data) => {
        if (active) setHistory(data);
      })
      .catch((e) => setError(e.message));
    return () => {
      active = false;
    };
  }, []);
  const update = (i: number, patch: Partial<(typeof rows)[number]>) =>
    setRows(rows.map((r, j) => (i === j ? { ...r, ...patch } : r)));
  const steps: Step[] = rows.map((r) => ({
    kind: r.kind,
    minQuantity: Number(r.minQuantity),
    value: Math.round(Number(r.value) * (r.kind === "percent" ? 1 : 100)),
  }));
  const base = history?.base || 299;
  async function change(id?: string) {
    setError("");
    setBusy(true);
    try {
      setHistory(
        await mutate<History>(
          path,
          id
            ? { id, enabled: false }
            : {
                label,
                steps,
                startsAt: new Date(start).toISOString(),
                endsAt: end ? new Date(end).toISOString() : null,
              },
          id ? "PATCH" : "POST",
        ),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel bulk-stack discount-admin">
      <h2>Bulk discounts</h2>
      <p>
        Every card gets the same price once the order reaches a step. Customers
        get the better of a promotion or this discount.
      </p>
      {error && <p role="alert">{error}</p>}
      <form
        className="bulk-stack"
        onSubmit={(e) => {
          e.preventDefault();
          void change();
        }}
      >
        <label>
          Name customers see
          <input
            required
            maxLength={40}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
        </label>
        {rows.map((r, i) => {
          const s = steps[i],
            n = s.minQuantity,
            cost = unitPrice(base, s);
          const lower = Array.from(
            { length: Math.max(0, Math.min(99, n - 1)) },
            (_, j) => j + 1,
          ).find(
            (q) =>
              cartPrice(q, base, undefined, { id: "", label, steps })
                .totalMinor >
              cost * n,
          );
          return (
            <fieldset key={i}>
              <legend>Step {i + 1}</legend>
              <div className="discount-fields">
                <label>
                  A bulk order starts at
                  <input
                    required
                    type="number"
                    min={i ? steps[i - 1].minQuantity + 1 : 2}
                    max={100}
                    value={r.minQuantity}
                    onChange={(e) => update(i, { minQuantity: e.target.value })}
                  />
                </label>
                <label>
                  Discount type
                  <select
                    value={r.kind}
                    onChange={(e) =>
                      update(i, {
                        kind: e.target.value as Step["kind"],
                        value: "",
                      })
                    }
                  >
                    <option value="percent">Percent off each card</option>
                    <option value="amount">Dollars off each card</option>
                    <option value="price">Set price per card</option>
                  </select>
                </label>
                <label>
                  {r.kind === "percent" ? "Percent off" : "Dollars"}
                  <input
                    required
                    type="number"
                    min={r.kind === "percent" ? 1 : 0.01}
                    max={r.kind === "percent" ? 90 : (base - 1) / 100}
                    step={r.kind === "percent" ? 1 : 0.01}
                    value={r.value}
                    onChange={(e) => update(i, { value: e.target.value })}
                  />
                </label>
                {i > 0 && (
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => setRows(rows.filter((_, j) => i !== j))}
                  >
                    Remove step
                  </button>
                )}
              </div>
              <p aria-live="polite">
                Customers will see {n} cards × {money(base)} = {money(n * base)}
                , {label} −{money((base - cost) * n)}, total{" "}
                <strong>{money(n * cost)}</strong>.
              </p>
              {lower && (
                <p role="status">
                  {n} cards will cost less than {lower}. Customers may notice.
                </p>
              )}
            </fieldset>
          );
        })}
        {rows.length < 3 && (
          <button
            className="secondary"
            type="button"
            onClick={() =>
              setRows([
                ...rows,
                row({
                  minQuantity: Math.min(
                    100,
                    Number(rows.at(-1)?.minQuantity) + 15,
                  ),
                  kind: "percent",
                  value: 10 + rows.length * 5,
                }),
              ])
            }
          >
            Add another step
          </button>
        )}
        <div className="discount-fields">
          <label>
            Start
            <input
              required
              type="datetime-local"
              value={start}
              onChange={(e) => setStart(e.target.value)}
            />
          </label>
          <label>
            End (optional)
            <input
              type="datetime-local"
              value={end}
              onChange={(e) => setEnd(e.target.value)}
            />
          </label>
        </div>
        {history?.discounts.some((d) => d.enabled === 1) && (
          <p>
            Turning this on replaces the current discount immediately. Open
            checkouts keep their price.
          </p>
        )}
        <button className="primary" disabled={busy || !history}>
          Turn on
        </button>
      </form>
      <CorporateAdmin mutate={mutate}/>
      <h3>Current and past discounts</h3>
      {history?.discounts.map((d) => (
        <article className="bulk-stack" key={d.id}>
          <strong>
            {d.label} · {d.enabled ? "On" : "Off"}
          </strong>
          <span>
            {new Date(d.starts_at).toLocaleString()}{" "}
            {d.ends_at ? "– " + new Date(d.ends_at).toLocaleString() : "onward"}
          </span>
          <span>
            {d.steps
              .map((s) => s.minQuantity + "+ at " + money(unitPrice(base, s)))
              .join(" · ")}
          </span>
          <span>
            {d.orders} orders · {money(d.savings)} saved
          </span>
          {d.enabled === 1 && (
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() => void change(d.id)}
            >
              Turn off
            </button>
          )}
          <button
            type="button"
            className="secondary"
            onClick={() => {
              setLabel(d.label);
              setRows(d.steps.map(row));
              setStart(local(new Date()));
              setEnd("");
              document
                .querySelector(".discount-admin input")
                ?.scrollIntoView({ block: "center" });
            }}
          >
            Edit as new
          </button>
        </article>
      ))}
    </section>
  );
}
