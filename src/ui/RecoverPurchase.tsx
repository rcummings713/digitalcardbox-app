import { useState } from "react";
import { VerifySender } from "./DirectCards";
import { Link, go } from "./shared";
import type { Cart, Store } from "./useCart";
type Purchase = { id: string; quantity: number; paid_at: string };
export function RecoverPurchase({ store }: { store: Store }) {
  const { run, busy, session, setSession, call, update } = store;
  const [orders, setOrders] = useState<Purchase[]>();
  return (
    <section className="direct-page bulk-page bulk-stack cart-page">
      <h1>Recover a purchase</h1>
      <p>
        Verify the email you used at checkout. Resuming a purchase moves that
        cart to this browser and signs the previous browser out of that cart.
      </p>
      <VerifySender channel="email" session={session} onVerified={setSession} />
      {session.verifiedEmail && (
        <button
          className="primary"
          disabled={busy}
          onClick={() =>
            void run(async () =>
              setOrders(
                (await call<{ orders: Purchase[] }>("/recover", {})).orders,
              ),
            )
          }
        >
          Find unfinished purchases
        </button>
      )}
      {orders?.length === 0 && (
        <p role="status">No unfinished purchases found for this email.</p>
      )}
      {orders?.map((o) => (
        <button
          key={o.id}
          className="secondary"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              update(await call<Cart>("/recover", { orderId: o.id }));
              go("/cart");
            })
          }
        >
          Resume {o.quantity} {o.quantity === 1 ? "card" : "cards"} ·{" "}
          {new Date(o.paid_at).toLocaleString()} · {o.id.slice(-6)}
        </button>
      ))}
      <Link to="/cart" className="text-link">
        Back to cart
      </Link>
    </section>
  );
}
