import {CompanyConfirmation,JoinCompany} from "./CompanyOrder";
import { RecoverPurchase } from "./RecoverPurchase";
import { AssignCards } from "./AssignCards";
import { useEffect, useState } from "react";
import { SelectCards, Purchase, Allocation } from "./PurchaseCards";
import { CartDesign } from "./CartDesign";
import { CartCheckout } from "./CartCheckout";
import { People } from "./CartPeople";
import { CartSummary, CartBar, money } from "./CartSummary";
import { CheckEverything } from "./CheckEverything";
import { DesignCanvas, designArtworkUrl } from "./DesignEditor";
import { fillNote } from "../modules/contacts/personalize";
import { cartPrice } from "../modules/billing/cart-pricing";
import { go, Link } from "./shared";
import { useStore } from "./state";
import {
  useCart,
  lineUrl,
  wire,
  zone,
  type Line,
  type Quote,
  type Cart,
  type Order,
  type Store,
} from "./useCart";
import type { DeliveryPreview } from "./StudioStart";
import "./direct-cards.css";
import "./cart.css";

export default function CartPage({
  path,
  initialDelivery,
}: {
  path: string;
  initialDelivery?: DeliveryPreview;
}) {
  const store = useCart();
  const { cart, session, error } = store;
  const params = new URLSearchParams(location.search),
    id = params.get("line"),
    line = cart?.lines.find((l) => l.id === id && l.kind === "card");
  const [delivery] = useState(initialDelivery);
  const orderId = params.get("order") || cart?.orderId;
  const ready = cart && session ? { ...store, cart, session } : null;
  const step =
    path === "/cart/people"
      ? 2
      : path === "/cart/check"
        ? 3
        : path === "/cart/checkout"
          ? 4
          : 0;
  const title =
    step === 2
      ? "Who’s it for?"
      : step === 4
        ? "Checkout"
        : step === 3
          ? "Check everything"
          : "Your cards";
  return (
    <>
      {error && (
        <p
          className="notice"
          role="alert"
          ref={(el) => el?.scrollIntoView({ block: "nearest" })}
        >
          {error}
        </p>
      )}
      {session?.restricted && (
        <button
          className="secondary"
          onClick={() =>
            void store.run(async () => {
              const { directRequest } = await import("./directRequest");
              await directRequest(
                "/session/new",
                "POST",
                {},
                session.csrfToken,
              );
              location.reload();
            })
          }
        >
          Start a new sender session
        </button>
      )}
      {!ready ? (
        !error && <p role="status">Opening your cart…</p>
      ) : path === "/cart/join" ? (
        <JoinCompany store={ready}/>
      ) : orderId ? (
        <CartReturn store={ready} id={orderId} />
      ) : ready.cart.prepaid?.refunding ? (
        <p role="status">Your refund is in progress. Sending is paused.</p>
      ) : path === "/cart/recover" ? (
        <RecoverPurchase store={ready} />
      ) : path === "/cart/select" ? (
        <SelectCards store={ready} />
      ) : path === "/cart/purchase" &&
        !ready.cart.prepaid &&
        !ready.cart.quantity &&
        ready.cart.lines.length &&
        ready.cart.lines.every((l) => l.kind === "card") ? (
        <Purchase store={ready} />
      ) : path === "/cart/assign" ? (
        <AssignCards store={ready} />
      ) : path === "/send" ? (
        <CartDesign line={line} store={ready} initialDelivery={delivery} />
      ) : (
        <div className="direct-page bulk-page bulk-stack cart-page">
          <header>
            <h1>{title}</h1>
            {ready.cart.campaign&&<p>{ready.cart.campaign.company} · Email campaign</p>}
            {ready.cart.campaign && ready.cart.prepaid && path==="/cart" &&
              <Link className="text-link" to={"/cart/checkout?order="+ready.cart.prepaid.id}>Order, receipt and claim link</Link>}
            {path === "/cart" && !ready.cart.prepaid && (
              <Link className="text-link" to="/cart/recover">
                Recover a purchase
              </Link>
            )}
            {step === 2 && ready.cart.prepaid && (
              <Allocation cart={ready.cart} />
            )}
            {step === 2 ? (
              <p>
                Add one person or many. Everyone gets their own private card
                with their name on the envelope.
              </p>
            ) : step === 3 ? (
              <p>
                {ready.cart.prepaid
                  ? "Check each card, then confirm delivery. There is no additional charge."
                  : "Nothing is sent or charged yet."}
              </p>
            ) : (
              !ready.cart.prepaid &&
              ready.cart.quantity > 0 && (
                <p>
                  One payment sends {ready.cart.quantity}{" "}
                  {ready.cart.quantity === 1 ? "card" : "cards"}.
                </p>
              )
            )}
            {!!step && (
              <ol className="direct-stepper" aria-label="Send a card steps">
                {(ready.cart.prepaid
                  ? ["Customize", "People", "Check & send"]
                  : ["Design", "People", "Check", "Pay"]
                ).map((s, i) => (
                  <li
                    key={s}
                    aria-current={step === i + 1 ? "step" : undefined}
                  >
                    {i + 1}. {s}
                  </li>
                ))}
              </ol>
            )}
          </header>
          {cart?.quantity !== 0 &&
            !!cart?.lines.some((l) => l.invitationCount) && (
              <p>
                {cart.lines.reduce((n, l) => n + (l.invitationCount || 0), 0)}{" "}
                invitations included free. We’ll send them when payment is
                confirmed.
              </p>
            )}
          {step === 2 && line ? (
            <People store={ready} line={line} />
          ) : step > 2 && ready.cart.quantity ? (
            <Review store={ready} checkout={step === 4} />
          ) : (
            <CartList store={ready} />
          )}
        </div>
      )}
    </>
  );
}
function CartList({ store }: { store: Store }) {
  const { cart, run, busy, call, update } = store;
  const { configuration } = useStore();
  const [removed, remember] = useState<Line>();
  useEffect(() => {
    const timer = setTimeout(() => remember(undefined), 8000);
    return () => clearTimeout(timer);
  }, [removed]);
  const price = cartPrice(
    cart.quantity,
    cart.unitMinor,
    undefined,
    configuration.bulkDiscount
      ? { ...configuration.bulkDiscount, id: "" }
      : undefined,
  );
  if (cart.lines.some((l) => l.recipients.some((p) => p.channel === "sms")))
    price.nextStep = null;
  function undo(line: Line) {
    void run(async () => {
      const saved = await call<Line>("/lines", {
        requestKey: crypto.randomUUID(),
        design: line.design,
        fallback: line.fallback,
        gift: line.gift,
      });
      const c = await call<Cart>(
        "/lines/" + saved.id + "/recipients",
        {
          revision: saved.revision,
          recipients: line.recipients.map(wire),
          requestKey: crypto.randomUUID(),
        },
        "PATCH",
      );
      update(c);
      remember(undefined);
    });
  }
  const invitations = cart.lines.reduce(
    (n, l) => n + (l.invitationCount || 0),
    0,
  );
  const free = invitations > 0 && cart.lines.every((l) => l.kind !== "card");
  const [queued, setQueued] = useState(0);
  const purchasing = !cart.prepaid && !cart.quantity && !invitations;
  const action = purchasing
    ? cart.campaign ? "Return to checkout" : "Choose quantity"
    : free
      ? "Send " +
        invitations +
        (invitations === 1 ? " invitation" : " invitations")
      : "Check everything";
  const check = () =>
    purchasing
      ? go("/cart/purchase")
      : free
        ? void run(async () => {
            const result = await call<{ queued: number }>("/send-free", {
              revision: cart.revision,
              confirmed: true,
            });
            setQueued(result.queued);
            update(await call<Cart>(""));
          })
        : go("/cart/check");
  if (queued)
    return (
      <section className="direct-panel bulk-fields">
        <h2 role="status">{queued} invitations queued for free.</h2>
        <Link className="secondary" to="/workspace">
          Check delivery in your card box
        </Link>
      </section>
    );

  return (
    <>
      {removed && (
        <p role="status">
          Card removed.{" "}
          <button
            type="button"
            className="text-link"
            onClick={() => undo(removed)}
            disabled={busy}
          >
            Undo
          </button>
        </p>
      )}
      {!cart.prepaid && !cart.campaign && (
        <Link className="secondary" to="/cart/assign">
          Different card for each person
        </Link>
      )}
      {!cart.lines.length ? (
        <section className="direct-panel bulk-fields">
          <h2>Your cart is empty.</h2>
          <Link className="primary" to="/send">
            Choose a card
          </Link>
        </section>
      ) : (
        <>
          <div className="bulk-layout">
            <section className="direct-panel">
              {cart.lines.map((l, i) =>
                l.kind !== "card" ? (
                  <article className="bulk-line" key={l.id}>
                    <strong>Free</strong>
                    <div>
                      <h2 className="bulk-title">
                        {l.kind === "save-the-date"
                          ? "Save the date"
                          : "Invitation"}
                      </h2>
                      <p>{l.invitationCount} guests · $0.00</p>
                    </div>
                    <button
                      className="secondary"
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        run(async () => {
                          update(
                            await call<Cart>(
                              "/lines/" + l.id,
                              undefined,
                              "DELETE",
                            ),
                          );
                        })
                      }
                    >
                      Remove
                    </button>
                  </article>
                ) : (
                  <article className="bulk-line" key={l.id}>
                    <div className="cart-thumb">
                      <DesignCanvas
                        value={l.design}
                        face="front"
                        still
                        artUrl={designArtworkUrl(l.design)}
                      />
                    </div>
                    <div>
                      <h2 className="bulk-title">
                        {l.design.blocks.find(
                          (b) =>
                            b.id === "cover-greeting" || b.id === "heading",
                        )?.text ||
                          l.design.occasion ||
                          "Card " + (i + 1)}
                      </h2>
                      <p>
                        {l.recipients.length}{" "}
                        {l.recipients.length === 1 ? "person" : "people"} ·{" "}
                        {l.recipients
                          .slice(0, 3)
                          .map((p) => p.name || p.email || p.phone)
                          .join(", ")}{" "}
                        {l.recipients.length > 3 &&
                          "and " + (l.recipients.length - 3) + " more"}
                      </p>
                      {l.gift && (
                        <p>
                          Separate gift · {money(l.gift.amountMinor)} via{" "}
                          {l.gift.service} ·{" "}
                          {l.giftReviewed ? "Reviewed" : "Review required"}
                        </p>
                      )}
                    </div>
                    <div className="bulk-row">
                      <Link className="text-link" to={"/send?line=" + l.id}>
                        {cart.prepaid ? "Customize card" : "Edit card"}
                      </Link>
                      {(!cart.campaign || cart.prepaid) && <Link className="text-link" to={lineUrl(l.id)}>
                        {cart.prepaid ? "Assign recipients" : "Edit people"}
                      </Link>}
                      <button
                        className="text-link"
                        type="button"
                        aria-label={"Remove card " + (i + 1)}
                        disabled={
                          busy || (!!cart.prepaid && cart.lines.length === 1)
                        }
                        onClick={() =>
                          void run(async () => {
                            update(
                              await call<Cart>(
                                "/lines/" + l.id,
                                undefined,
                                "DELETE",
                              ),
                            );
                            if(!cart.campaign)remember(l);
                          })
                        }
                      >
                        Remove
                      </button>
                    </div>
                  </article>
                ),
              )}
            </section>
            <aside className="direct-panel bulk-fields bulk-aside">
              {cart.prepaid ? (
                <Allocation cart={cart} />
              ) : purchasing ? (
                <p>
                  Choose how many cards to buy. Add recipients after payment.
                </p>
              ) : free ? (
                <h2>Free · No payment needed</h2>
              ) : (
                <CartSummary price={price} />
              )}
              <button
                type="button"
                className="primary bulk-cta"
                onClick={check}
                disabled={
                  busy ||
                  (!!cart.prepaid && cart.quantity !== cart.prepaid.quantity)
                }
              >
                {action}
              </button>
              {(!cart.campaign || cart.prepaid) && (!cart.prepaid || cart.lines.length < cart.prepaid.quantity) && (
                <Link className="secondary" to="/send">
                  Add another card
                </Link>
              )}
            </aside>
          </div>
          {!cart.prepaid && !purchasing && (
            <CartBar
              price={price}
              action={action}
              disabled={busy}
              click={check}
            />
          )}
        </>
      )}
    </>
  );
}
function Review({ store, checkout }: { store: Store; checkout: boolean }) {
  const { cart, call, setError, busy } = store;
  const [scheduled,setScheduled]=useState("");
  const [quote, set] = useState<Quote>();
  useEffect(() => {
    void call<Quote>("/quote", { timezone: zone() })
      .then(set)
      .catch((e) => setError(e.message));
  }, []);
  if (!quote) return <p role="status">Checking your order…</p>;
  const rows = cart.lines.flatMap((line) =>
    line.recipients.map((p) => ({ line, p })),
  );
  const combined =
    !cart.prepaid && cart.quantity === 1 && !quote.mustFix.length;
  const edit = () => {
    const id = quote.mustFix.find((i) => i.lineId)?.lineId;
    go(
      id
        ? lineUrl(id)
        : cart.lines.length === 1
          ? lineUrl(cart.lines[0].id)
          : "/cart",
    );
  };
  const next = () => go("/cart/checkout");
  return (
    <>
      {(cart.prepaid || !checkout || !!quote.mustFix.length) && (
        <>
          {cart.campaign&&cart.prepaid&&<section className="direct-panel bulk-fields">
          <h2>When should we send?</h2>
          <p>From {cart.campaign.senderName || cart.campaign.company || cart.sender?.name}</p>
          <p>{cart.quantity} cards · {cart.prepaid.quantity} credits · {zone()}</p>
          <label>Schedule delivery (optional)
          <input type="datetime-local" value={scheduled} onChange={e=>setScheduled(e.target.value)}/></label>
          <p>{zone()} · Leave blank to queue now. Choose a time within 90 days. Delivery begins at or after this time, subject to available capacity.</p>
          </section>}
          <CheckEverything
            card
            consent={!!cart.prepaid}
            combined={combined}
            title="How it will look for each person"
            people={rows.map((r) => r.p)}
            busy={busy}
            action={
              cart.prepaid ? scheduled?"Schedule purchased cards":"Send purchased cards" : "Continue to checkout"
            }
            issues={quote.mustFix.map((i) => i.message)}
            warnings={quote.warnings.map((i) => i.message)}
            summary={
              cart.prepaid ? (
                <Allocation cart={cart} />
              ) : (
                <CartSummary price={quote} />
              )
            }
            edit={edit}
            onContinue={(consent) => {
              if (!cart.prepaid) return next();
              const orderId = cart.prepaid.id;
              void store.run(async () => {
                await call("/send-purchased", {
                  ...consent,
                  orderId,
                  scheduledAt: scheduled?new Date(scheduled).toISOString():undefined,
                  revision: cart.revision,
                  consentVersion: 1,
                  timezone: zone(),
                });
                go("/cart/checkout?order=" + orderId);
              });
            }}
            render={(i) => {
              const { line, p } = rows[i];
              return (
                <>
                  <DesignCanvas
                    value={line.design}
                    face="front"
                    still
                    artUrl={designArtworkUrl(line.design)}
                  />
                  <p className="cart-note">
                    {fillNote(p.note || line.note, p, line.fallback)}
                  </p>
                </>
              );
            }}
          />
          {!cart.prepaid && !combined && (
            <CartBar
              price={quote}
              action="Checkout"
              disabled={busy || !!quote.mustFix.length}
              click={next}
            />
          )}
        </>
      )}
      {!cart.prepaid && (checkout || combined) && !quote.mustFix.length && (
        <CartCheckout store={store} initial={quote} />
      )}
      <Link className="text-link" to="/cart">
        Back to cart
      </Link>
    </>
  );
}
function CartReturn({ store, id }: { store: Store; id: string }) {
  const { run, call, busy, cart, session } = store;
  const [order, set] = useState<Order>();
  const path = "-orders/" + id;
  const refresh = async () => {
    const result = await call<{ order: Order; receiptPath?: string }>(path);
    if (result.receiptPath) {
      go(result.receiptPath);
      return;
    }
    set(result.order);
  };
  useEffect(() => {
    void run(refresh);
  }, [id]);
  if (order?.awaitingDesign && !order.refundPending && cart.campaign) {
    if (cart.prepaid?.id === id) return <CompanyConfirmation store={store}/>;
    return <section className="corporate"><h1>Payment confirmed</h1>
      <button className="primary" onClick={()=>location.reload()}>Open purchased cards</button></section>;
  }
  return (
    <div className="direct-page bulk-page bulk-stack cart-page">
      <h1>Your order</h1>
      {order && (
        <section className="direct-panel bulk-fields">
          <p>
            Order {order.id} · {order.status} · {money(order.amountMinor)}
          </p>
          {order.refundPending && (
            <p role="status">Your refund is in progress. Sending is paused.</p>
          )}
          {order.awaitingDesign && !order.refundPending && (
            <section className="direct-panel bulk-fields">
              <h2>Payment confirmed</h2>
              <p>
                You purchased {order.quantity}{" "}
                {order.quantity === 1 ? "card" : "cards"}. Nothing has been
                sent. Personalize your cards and add the recipients.
              </p>
              <Link className="primary" to="/cart">
                Customize my cards
              </Link>
            </section>
          )}
          {order.canCapture && (
            <button
              type="button"
              className="primary"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  set(
                    (await call<{ order: Order }>(path + "/capture", {})).order,
                  );
                  await refresh();
                })
              }
            >
              {order.purchaseOnly
                ? "Confirm PayPal payment"
                : "Confirm PayPal payment and send"}
            </button>
          )}
          {!order.entitled && !order.canCapture && cart.orderId === id && (
            <button
              type="button"
              disabled={busy}
              className="primary"
              onClick={() =>
                void run(async () => {
                  const { hostedCheckoutUrl } =
                    await import("../modules/billing/public");
                  const result = await call<{ url: string; order: Order }>(
                    "/checkout",
                    { revision: cart.revision, provider: order.provider },
                  );
                  location.assign(
                    hostedCheckoutUrl(
                      result.url,
                      result.order.provider,
                      session.configuration.testMode,
                    ),
                  );
                })
              }
            >
              Resume checkout
            </button>
          )}
          {cart.orderId === id && !order.entitled && (
            <button
              className="secondary"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  const c = await call<Cart & { order?: Order }>(
                    "/checkout/cancel",
                    {},
                  );
                  if (c.order) set(c.order);
                  else go("/cart");
                })
              }
            >
              Cancel checkout and edit
            </button>
          )}
          <button
            className="text-link"
            disabled={busy}
            onClick={() => void run(refresh)}
          >
            Refresh status
          </button>
        </section>
      )}
    </div>
  );
}
