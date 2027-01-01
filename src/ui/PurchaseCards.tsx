import { useState, useRef, useEffect } from "react";
import { foldCard } from "../modules/design/folded-card";
import type { DesignDocument } from "../modules/design/contracts";
import { cartPrice } from "../modules/billing/cart-pricing";
import { DesignCanvas } from "./DesignEditor";
import { CartCheckout } from "./CartCheckout";
import { money } from "./CartSummary";
import { useStore } from "./state";
import { go, Link } from "./shared";
import {
  cartCount,
  type Cart,
  type Line,
  type Store,
  type Quote,
} from "./useCart";

export function Allocation({ cart }: { cart: Cart }) {
  const paid = cart.prepaid!;
  return (
    <p className="cart-saving">
      Paid {money(paid.amount)} · {cart.quantity} of {paid.quantity} assigned.{" "}
      {cart.quantity < paid.quantity
        ? "Add one recipient per purchased card."
        : cart.quantity > paid.quantity
          ? "Remove extra recipients before sending."
          : "Review your cards before sending."}
    </p>
  );
}
function Quantity({
  min,
  value,
  change,
}: {
  min: number;
  value: string;
  change: (n: string) => void;
}) {
  return (
    <label>
      Quantity
      <input
        type="number"
        min={min}
        max={100}
        step={1}
        inputMode="numeric"
        value={value}
        onChange={(e) => change(e.target.value)}
      />
      <small>{min}–100 cards · One per recipient</small>
    </label>
  );
}
function valid(n: number, min: number) {
  return Number.isInteger(n) && n >= min && n <= 100;
}
export function SelectCards({ store }: { store: Store }) {
  const { cart, call, run, busy } = store;
  const design = history.state?.selection as DesignDocument | undefined;
  const min = cart.lines.length + 1;
  const [count, set] = useState(String(min));
  const requestKey = useRef(crypto.randomUUID());
  const { configuration } = useStore();
  if (!design) return <Link to="/cards">Choose a card</Link>;
  const buying =
    !cart.prepaid &&
    !cart.quantity &&
    cart.lines.every((l) => l.kind === "card");
  const quantity = Number(count);
  const price = cartPrice(
    quantity,
    cart.unitMinor,
    undefined,
    configuration.bulkDiscount
      ? { ...configuration.bulkDiscount, id: "" }
      : undefined,
  );
  async function add() {
    const line = await call<Line>("/lines", {
      requestKey: requestKey.current,
      design: { ...foldCard(design!), premiumEdition: "gilded" },
    });
    go(
      buying ? "/cart/purchase?quantity=" + quantity : "/send?line=" + line.id,
    );
  }
  return (
    <div className="direct-page bulk-page bulk-stack cart-page purchase-selection">
      <Link to="/cards#studio-templates" className="text-link">
        ‹ All templates
      </Link>
      <h1>{buying ? "Choose your quantity" : "Add a design"}</h1>
      <section className="direct-panel bulk-fields">
        <div className="selected-cover">
          <DesignCanvas value={design} face="front" animate />
        </div>
        {buying ? (
          <>
            <Quantity min={min} value={count} change={set} />
            {valid(quantity, min) && (
              <strong aria-live="polite">
                {quantity} × {money(cart.unitMinor)} · {money(price.totalMinor)}{" "}
                total {price.discount && "after discount"}
              </strong>
            )}
            <p>
              Pay once for the whole cart. Then personalize each card, add
              people and confirm delivery.
            </p>
          </>
        ) : cart.prepaid ? (
          <Allocation cart={cart} />
        ) : (
          <p>This design will join your existing cart.</p>
        )}
        <button
          type="button"
          className="primary"
          disabled={busy || (buying && !valid(quantity, min))}
          onClick={() => void run(add)}
        >
          Add to cart
        </button>
        <Link to="/cart" className="text-link">
          View cart
        </Link>
      </section>
    </div>
  );
}
export function Purchase({ store }: { store: Store }) {
  const min = store.cart.lines.length;
  const [count, set] = useState(
    store.cart.campaign ? String(store.cart.campaign.quantity) : new URLSearchParams(location.search).get("quantity") || String(min),
  );
  const quantity = Number(count);
  const maximum = store.cart.campaign ? 5000 : 100;
  const allowed = Number.isInteger(quantity) && quantity >= min && quantity <= maximum;
  const [quote, show] = useState<Quote>();
  const { setError } = store;
  useEffect(() => {
    if (allowed) cartCount({ ...store.cart, quantity });
  }, [quantity, min, store.cart]);
  useEffect(() => {
    let active = true;
    show(undefined);
    setError("");
    if (allowed)
      void store
        .call<Quote>("/quote", { purchaseQuantity: quantity })
        .then((q) => {
          if (active) show(q);
        })
        .catch((e) => {
          if (active) setError(e.message);
        });
    return () => {
      active = false;
    };
  }, [quantity, min]);
  return (
    <div className="direct-page bulk-page bulk-stack cart-page">
      <header>
        <h1>Checkout</h1>
        <p>
          Pay once, then personalize and send all your cards together. To return
          on another device, choose “Recover a purchase” in the More menu and verify
          your checkout email.
        </p>
        <Link className="text-link" to="/cart">
          Review designs
        </Link>
      </header>
      <section className="direct-panel bulk-fields">
        {store.cart.campaign ? <>
        <h2>{store.cart.campaign.company} · {quantity} email cards</h2>
        {store.cart.campaign.logo && <img src={store.cart.campaign.logo} alt="Campaign logo" style={{maxWidth:"100%"}}/>}
        <p>After payment, you can change the sender name, review each card and schedule delivery.</p>
        </> : <Quantity
          min={min}
          value={count}
          change={(value) => {
            set(value);
            history.replaceState(
              history.state,
              "",
              "/cart/purchase?quantity=" + encodeURIComponent(value),
            );
          }}
        />}
      </section>
      {allowed && quote?.quantity === quantity ? (
        <CartCheckout
          key={quantity}
          store={store}
          initial={quote}
          purchaseQuantity={quantity}
        />
      ) : !allowed ? (
        <p role="alert">Enter a whole number from {min} to {maximum}.</p>
      ) : null}
    </div>
  );
}
