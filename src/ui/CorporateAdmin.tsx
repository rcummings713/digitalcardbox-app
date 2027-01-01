import { useState, useEffect } from "react";
import { request } from "./api";
import type { Enquiry } from "../modules/billing/corporate";
type Data = { active: boolean; requests: Enquiry[] };
const path = "/api/admin/corporate";
export function CorporateAdmin({
  mutate,
}: {
  mutate: <T>(path: string, body: unknown, method?: string) => Promise<T>;
}) {
  const [data, set] = useState<Data>(),
    [busy, lock] = useState(false),
    [error, warn] = useState("");
  async function load(body?: unknown, method?: string) {
    lock(true);
    warn("");
    try {
      set(
        body
          ? await mutate<Data>(path, body, method)
          : await request<Data>(path),
      );
    } catch (e) {
      warn((e as Error).message);
    } finally {
      lock(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  return (
    <section className="bulk-stack">
      <h3>Corporate Digital Cards</h3>
      <p>
        Company orders charge $2.19 each at 25, $1.69 at 250 and $1.19 at 1,000. Delivery limits still apply. At 25 cards the total drops from $71.76 to $54.75. Personal
        carts keep their own discount.
      </p>
      {error && <p role="alert">{error}</p>}
      {data && (
        <button
          className="secondary"
          disabled={busy}
          onClick={() => {
            if (confirm("Change pricing for new company orders?"))
              void load({ active: !data.active });
          }}
        >
          {data.active ? "Disable" : "Enable"} Team Bulk
        </button>
      )}
      <h3>Corporate quote requests</h3>
      <button disabled={busy} className="text-link" onClick={() => void load()}>
        Refresh requests
      </button>
      {data?.requests.length === 0 && <p>No open requests.</p>}
      {data?.requests.map((row) => (
        <article
          key={row.id}
          className="bulk-stack"
          style={{ overflowWrap: "anywhere" }}
        >
          <h4>
            {row.company} · {row.quantity} cards · {row.state}
          </h4>
          <span>
            #{row.id.slice(0, 8)} · {new Date(row.created).toLocaleString()} ·{" "}
            {row.email}
          </span>
          <p>
            {row.annual ? "Annual" : "Batch"} · {row.date || "Flexible date"} ·{" "}
            {row.design || "Design undecided"}
          </p>
          {row.services.length > 0 && <p>{row.services.join(", ")}</p>}
          {row.state === "new" && (
            <button
              className="secondary"
              disabled={busy}
              onClick={() =>
                void load({ id: row.id, state: "reviewed" }, "PATCH")
              }
            >
              Mark reviewed
            </button>
          )}
          <button
            className="secondary"
            disabled={busy}
            onClick={() => {
              if (confirm("Close this request?"))
                void load({ id: row.id, state: "closed" }, "PATCH");
            }}
          >
            Close request
          </button>
        </article>
      ))}
    </section>
  );
}
