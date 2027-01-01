import { useState } from "react";
import type { Receipt } from "./OrderStatus";
import { money } from "./CartSummary";
const path = "/api/admin/direct-cards/cart-orders/";
type Details = Receipt & { buyer: { email: string; name: string } };
export function CartSupport({
  admin,
}: {
  admin: <T>(url: string, init?: RequestInit) => Promise<T>;
}) {
  const [query, type] = useState(""),
    [orders, set] =
      useState<{ id: string; status: string; amount_minor: number }[]>(),
    [detail, show] = useState<Details>(),
    [ids, select] = useState<string[]>([]),
    [error, warn] = useState(""),
    [busy, pending] = useState(false);
  async function act(work: () => Promise<void>) {
    pending(true);
    warn("");
    try {
      await work();
    } catch (e) {
      warn((e as Error).message);
    } finally {
      pending(false);
    }
  }
  async function load(id: string) {
    select([]);
    show(await admin<Details>(path + id));
  }
  return (
    <section className="bulk-stack">
      <h2>Cart orders</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void act(async () => {
            show(undefined);
            set(
              (
                await admin<{ orders: typeof orders }>(path + "search", {
                  method: "POST",
                  body: JSON.stringify({ contact: query }),
                })
              ).orders,
            );
          });
        }}
      >
        <label>
          Order reference, email or phone
          <input
            type="search"
            value={query}
            onChange={(e) => type(e.target.value)}
            required
          />
        </label>
        <button disabled={busy} className="secondary">
          Find cart orders
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      {orders?.length === 0 && <p>No orders found.</p>}
      {orders?.map((o) => (
        <button
          key={o.id}
          className="text-link"
          disabled={busy}
          onClick={() => void act(() => load(o.id))}
        >
          {o.id} · {o.status} · {money(o.amount_minor)}
        </button>
      ))}
      {detail && (
        <>
          <h3>Order {detail.order.id}</h3>
          <p>
            {detail.buyer.name} · {detail.buyer.email} · Refunded{" "}
            {money(detail.order.refundedMinor)}
          </p>
          {detail.order.refundPending && (
            <p role="status">
              Refund requested. Check provider status before retrying.
            </p>
          )}
          {detail.order.awaitingDesign &&
            detail.order.amountMinor > 0 &&
            !detail.items.length && (
              <button
                className="secondary"
                disabled={busy}
                onClick={() => {
                  const id = detail.order.id;
                  if (
                    confirm(
                      "Refund the full " +
                        money(detail.order.amountMinor) +
                        " for this unused purchase and stop delivery?",
                    )
                  )
                    void act(async () => {
                      await admin(path + id + "/refund", {
                        method: "POST",
                        body: JSON.stringify({ unused: true }),
                      });
                      await load(id);
                    });
                }}
              >
                {detail.order.refundPending
                  ? "Retry refund request"
                  : "Refund unused purchase"}
              </button>
            )}
          {detail.items.map((i) => (
            <label key={i.id} className="direct-check">
              <input
                type="checkbox"
                disabled={busy || !i.paidMinor || i.state === "refunded"}
                checked={ids.includes(i.id)}
                onChange={(e) =>
                  select(
                    e.target.checked
                      ? [...ids, i.id]
                      : ids.filter((id) => id !== i.id),
                  )
                }
              />
              {i.name} · {i.email || i.phone} · {money(i.paidMinor)} ·{" "}
              {i.refundDue ? "Refund due" : i.state}
            </label>
          ))}
          {!!detail.items.length && (
            <button
              className="secondary"
              disabled={busy || !ids.length}
              onClick={() => {
                const id = detail.order.id,
                  total = detail.items
                    .filter((i) => ids.includes(i.id))
                    .reduce((s, i) => s + i.paidMinor, 0);
                if (
                  confirm(
                    "Refund " +
                      money(total) +
                      " for " +
                      ids.length +
                      " selected cards?",
                  )
                )
                  void act(async () => {
                    await admin(path + id + "/refund", {
                      method: "POST",
                      body: JSON.stringify({ itemIds: ids }),
                    });
                    await load(id);
                  });
              }}
            >
              Refund selected cards
            </button>
          )}
        </>
      )}
    </section>
  );
}
