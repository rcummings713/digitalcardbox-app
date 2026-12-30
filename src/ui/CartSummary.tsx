import type { Price } from "./useCart";
export const money = (n: number) => "$" + (n / 100).toFixed(2);
export function CartSummary({ price }: { price: Price }) {
  const {
    quantity: n,
    unitMinor,
    subtotalMinor,
    totalMinor,
    discount,
    nextStep,
  } = price;
  return (
    <>
      <h2>Order summary</h2>
      <dl className="bulk-totals">
        <div>
          <dt>
            {n} {n === 1 ? "card" : "cards"} × {money(unitMinor)}
          </dt>
          <dd>{money(subtotalMinor)}</dd>
        </div>
        {discount && (
          <div className="bulk-saving">
            <dt>{discount.label}</dt>
            <dd>−{money(discount.minor)}</dd>
          </div>
        )}
        <div className="bulk-total">
          <dt>Total</dt>
          <dd>{money(totalMinor)}</dd>
        </div>
      </dl>
      {discount && (
        <p className="cart-saving">
          You’re saving {money(discount.minor)} on this order.
        </p>
      )}
      {price.unusedCode && (
        <p>Your bulk discount already saves you more than this code.</p>
      )}
      {nextStep && nextStep.addCards <= 3 && (
        <p>
          Add {nextStep.addCards} more{" "}
          {nextStep.addCards === 1 ? "card" : "cards"} for{" "}
          {money(nextStep.unitMinor)} per card.
        </p>
      )}
    </>
  );
}
export function CartBar({
  price,
  action,
  disabled,
  click,
}: {
  price: Price;
  action: string;
  disabled: boolean;
  click: () => void;
}) {
  return (
    <div className="audit-bottom-action audit-phone cart-bottom">
      <div className="bulk-bar">
        <p>
          {money(price.totalMinor)}
          {price.discount && <small>Save {money(price.discount.minor)}</small>}
        </p>
        <button
          type="button"
          className="primary"
          disabled={disabled}
          onClick={click}
        >
          {action}
        </button>
      </div>
    </div>
  );
}
