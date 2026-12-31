import { useEffect, useRef, useState } from "react";
import type { Entry } from "./model";
import { request } from "./api";
import { useStore } from "./state";
import { Heading, Link } from "./shared";
import { AcceptedPayments, PaymentOptions } from "./PaymentOptions";
import { savePaidBook } from "./paid-book";

import { emptyBilling, hostedCheckoutUrl } from "../modules/billing/public";
import type {
  PurchaseOrder,
  BillingConfiguration,
} from "../modules/billing/public";
export const money = (amount: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
    amount / 100,
  );
interface CheckoutContext {
  prefix: string;
  back: string;
}
function context(order: string): CheckoutContext {
  try {
    const value = JSON.parse(
      sessionStorage.getItem("dcb-purchase-" + order) || "null",
    );
    if (
      value &&
      /^(?:\/api\/billing|\/api\/invitations\/[A-Za-z0-9_-]{20,100}\/billing)$/.test(
        value.prefix,
      ) &&
      /^\/(?:g\/[A-Za-z0-9_-]{20,100}\/(?:thanks|review)|workspace\/events\/[a-zA-Z0-9-]+\/book)$/.test(
        value.back,
      )
    )
      return value;
  } catch {}
  return { prefix: "/api/billing", back: "/workspace" };
}
async function csrfFor(prefix: string) {
  const token = prefix.match(
    /^\/api\/invitations\/([A-Za-z0-9_-]+)\/billing$/,
  )?.[1];
  return (
    await request<{ csrfToken: string }>(
      token ? "/api/invitations/" + token : "/api/session",
    )
  ).csrfToken;
}
async function openCheckout(
  order: PurchaseOrder,
  value: CheckoutContext,
  csrf?: string,
  provider: "stripe" | "paypal" = order.provider || "stripe",
) {
  try {
    sessionStorage.setItem("dcb-purchase-" + order.id, JSON.stringify(value));
  } catch {
    throw new Error(
      "Allow temporary browser storage before opening checkout so you can return to your purchase.",
    );
  }
  const result = await request<{ url: string; order: PurchaseOrder }>(
    value.prefix + "/orders/" + order.id + "/checkout",
    { method: "POST", body: JSON.stringify({ provider }) },
    csrf || (await csrfFor(value.prefix)),
  );
  location.assign(hostedCheckoutUrl(result.url, provider, result.order.testMode));
}
function PaymentMethods({ billing }: { billing: BillingConfiguration }) {
  return (
    <div className="purchase-methods">
      <p><strong>Buy cards and keepsakes with</strong></p>
      <ul>
        {(billing.methods || emptyBilling.methods).filter((method) => method.configured).map((method) => (
          <li key={method.id}>
            {method.label}
          </li>
        ))}
      </ul>
      <p className="small">
        Apple Pay and Google Pay appear in card checkout on compatible devices
        with an eligible wallet. Amazon Pay requires an eligible account and
        activation. PayPal opens its own checkout. Availability is checked by
        the payment service.
      </p>
    </div>
  );
}
function OrderDetails({ order }: { order: PurchaseOrder }) {
  return (
    <dl className="purchase-details">
      <div>
        <dt>Product</dt>
        <dd>
          {order.product === "premium-card"
            ? "Signature card finish"
            : "Digital keepsake book"}
        </dd>
      </div>
      {order.promotionCode && <div><dt>Promotion</dt><dd>{order.promotionCode} · −{money((order.originalAmountMinor ?? order.amountMinor) - order.amountMinor)}</dd></div>}
      <div>
        <dt>Price</dt>
        <dd>{money(order.amountMinor)} USD</dd>
      </div>
      {order.snapshot && (
        <div>
          <dt>Included cards</dt>
          <dd>
            {order.snapshot.included_count}
            {order.snapshot.preview
              ? " · provisional test edition"
              : " · finalized edition"}
          </dd>
        </div>
      )}
    </dl>
  );
}
export function PurchasePanel({
  product,
  targetId,
  prefix,
  back,
  onAccess,
  beforeSend = false,
  concise = false,
}: {
  product: PurchaseOrder["product"];
  targetId: string;
  prefix: string;
  back: string;
  onAccess?: (value: boolean) => void;
  beforeSend?: boolean;
  concise?: boolean;
}) {
  const { mode, configuration } = useStore();
  const billing = configuration.billing || emptyBilling;
  const [order, setOrder] = useState<PurchaseOrder>();
  const [access, setAccess] = useState<{ active: boolean; orderId?: string }>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);
  const [promotion, setPromotion] = useState("");
  const [provider, setProvider] = useState<"stripe" | "paypal">("stripe");
  const providers = billing.productProviders?.[product] || billing.checkoutProviders || {
    stripe: billing.configured && billing.enabled,
    paypal: false,
  };
  useEffect(() => {
    if (order?.provider) setProvider(order.provider);
    else if (!providers.stripe && providers.paypal) setProvider("paypal");
  }, [order?.provider, providers.stripe, providers.paypal]);
  const key = useRef(crypto.randomUUID());
  const callback = useRef(onAccess);
  callback.current = onAccess;
  const card = product === "premium-card";
  const enabled =
    mode === "server" && (card ? billing.premiumCards : billing.eventBooks);
  useEffect(() => {
    let active = true;
    if (mode === "server")
      request<{ active: boolean; orderId?: string; card?: Entry }>(
        prefix + "/access/" + targetId,
      )
        .then((value) => {
          if (active) {
            setAccess(value);
            callback.current?.(value.active);
          }
        })
        .catch(() => {
          /* An unavailable purchase never blocks a free card. */
        });
    return () => {
      active = false;
    };
  }, [prefix, targetId, mode]);
  async function quote() {
    setBusy(true);
    setError("");
    try {
      const value = await request<{ order: PurchaseOrder }>(
        prefix + "/quotes",
        {
          method: "POST",
          body: JSON.stringify({
            product,
            requestKey: key.current,
            ...(promotion.trim() ? { promotionCode: promotion.trim() } : {}),
            ...(card ? { cardId: targetId } : { eventId: targetId, preview }),
          }),
        },
        await csrfFor(prefix),
      );
      setOrder(value.order);
      if (value.order.amountMinor === 0) setProvider("stripe");
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className="panel purchase-panel"
      aria-label={card ? "Card purchase" : "Digital keepsake purchase"}
    >
      {!concise && <>
      <p className="eyebrow">
        {card ? "A little finishing touch" : "The digital keepsake edition"}
      </p>
      <h2>
        {card
          ? "Your Signature card, made for them."
          : access?.active ? "Your keepsake is ready." : "Keep a beautifully composed edition."}
      </h2>
      <p>
        {card
          ? beforeSend
            ? "Complete checkout, then return here and choose Send. Your card stays private until you send it."
            : "Your purchase stays with this card."
          : access?.active
            ? "Open your edition to download the Editorial or Collage layout. Both are included in your purchase."
            : billing.payToKeep
            ? order
              ? "Review the price and included cards before continuing."
              : "Download your cards and both keepsake layouts for " + money(billing.prices["event-book"]) + "."
            : "Download a self-contained digital album with complete notes, retained artwork and animations, in editorial or collage style."}
      </p>
      {(!access?.active || card) && <p className="purchase-test-label">
        {billing.testMode ? "Sandbox test mode · No real money is charged." : "Secure hosted checkout."}
      </p>}
      </>}
      {access?.active ? (
        <>
          <p role="status">
            {card
              ? beforeSend
                ? "Your card is ready to send."
                : "Your Signature edition is active."
              : "Your digital edition is available."}
          </p>
          {!card && access.orderId && (
            <Link
              className="primary"
              to={"/checkout/return?order=" + access.orderId}
            >
              Open purchased edition
            </Link>
          )}
        </>
      ) : (
        <>
          {!enabled && (
            <p className="small">
              Purchases are unavailable right now.
            </p>
          )}
          {!card && enabled && billing.earlyBookPreview && !order && (
            <label className="check-row">
              <input
                type="checkbox"
                checked={preview}
                onChange={(event) => {
                  setPreview(event.target.checked);
                  key.current = crypto.randomUUID();
                }}
              />
              Use current entries for a provisional test checkout before cards
              close
            </label>
          )}
          {order ? (
            <>
              <OrderDetails order={order} />
              <PaymentOptions
                name={"checkout-provider-" + order.id}
                methods={billing.methods}
                providers={providers}
                selected={provider}
                onChange={setProvider}
                disabled={busy}
                lockedTo={order.provider}
                complimentary={order.amountMinor === 0}
              />
              {order.provider && (
                <p className="small">
                  You already started checkout for this purchase. You can resume it below.
                </p>
              )}
              <button
                className="primary"
                disabled={busy || !enabled || order.entitled || !providers[provider]}
                onClick={async () => {
                  setBusy(true);
                  setError("");
                  try {
                    await openCheckout(order, { prefix, back }, undefined, provider);
                  } catch (error) {
                    setError((error as Error).message);
                    setBusy(false);
                  }
                }}
              >
                {busy ? "Opening checkout…" : provider === "paypal"
                  ? "Continue to PayPal" : "Continue to checkout"}
              </button>
              <button
                className="text-link"
                disabled={busy}
                onClick={() => {
                  setOrder(undefined);
                  key.current = crypto.randomUUID();
                }}
              >
                Back to product choices
              </button>
            </>
          ) : (
            <>
            {enabled && <AcceptedPayments providers={providers} methods={billing.methods} />}
            <label>Promotion code (optional)<input value={promotion} maxLength={40} onChange={event => setPromotion(event.target.value)} autoComplete="off" /></label>
            <button
              className="primary"
              disabled={busy || !enabled}
              onClick={quote}
            >
              {busy
                ? "Preparing your quote…"
                : card
                  ? concise ? promotion.trim() ? "Apply code and review" : `Pay ${money(billing.prices["premium-card"])} and send` : "Review card purchase"
                  : billing.payToKeep ? "Review keepsake purchase" : "Review book purchase"}
            </button>
            </>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
function checkoutStatus(order: PurchaseOrder) {
  if (order.entitled) {
    return order.product === "premium-card"
      ? "Your card purchase is confirmed. Return to your card review to send it if you haven’t already."
      : "Your digital keepsake is ready to download.";
  }
  switch (order.status) {
    case "refunded":
      return "This purchase was fully refunded. Your original content is still available.";
    case "disputed":
      return "Access to this purchase is paused while the payment is reviewed.";
    case "expired":
      return "This checkout expired. Return to checkout to try again.";
    case "failed":
      return "The payment didn’t go through. Return to checkout to try again.";
    case "created":
      return "This order is ready. Return to checkout to finish your purchase.";
    default:
      if (order.provider === "paypal" && order.canCapture)
        return "You approved this order in PayPal. Complete your purchase below.";
      return "We haven’t confirmed a payment yet. If you left before paying, return to checkout. If you already paid, refresh the payment status here.";
  }
}

export function CheckoutReturn() {
  const id = new URLSearchParams(location.search).get("order") || "";
  const [order, setOrder] = useState<PurchaseOrder>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [style, setStyle] = useState<"editorial" | "collage">("editorial");
  const value = context(id);
  async function refresh() {
    if (!/^[a-f0-9-]{36}$/.test(id)) {
      setError("This purchase reference is not valid.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      setOrder(
        (
          await request<{ order: PurchaseOrder }>(
            value.prefix + "/orders/" + id,
          )
        ).order,
      );
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    let attempts = 0;
    async function poll() {
      if (!/^[a-f0-9-]{36}$/.test(id)) {
        setError("This purchase reference is not valid.");
        return;
      }
      try {
        const result = await request<{ order: PurchaseOrder }>(
          value.prefix + "/orders/" + id,
        );
        if (!active) return;
        setOrder(result.order);
        setError("");
        if (
          ["pending", "created"].includes(result.order.status) &&
          ++attempts < 8
        )
          timer = setTimeout(poll, 2500);
      } catch (error) {
        if (active) setError((error as Error).message);
      }
    }
    void poll();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [id, value.prefix]);
  const canResume = order && !order.entitled && !order.canCapture &&
    ["created", "pending", "failed", "expired"].includes(order.status);
  return (
    <>
      <Heading
        eyebrow="Your purchase"
        title={
          order?.entitled
            ? order.product === "premium-card"
              ? "Your card purchase is complete."
              : "Your keepsake is ready."
            : "Checkout status"
        }
      />
      <section className="panel purchase-panel">
        {order?.testMode && (
          <p className="purchase-test-label">
            Sandbox test mode · No real money is charged.
          </p>
        )}
        {error && (
          <p role="alert">
            {error} Use the original browser and invitation or signed-in
            workspace to access this purchase.
          </p>
        )}
        {order ? (
          <>
            <p role="status">{checkoutStatus(order)}</p>
            <OrderDetails order={order} />
            {order.entitled &&
              order.product === "premium-card" &&
              value.back.endsWith("/review") && (
                <Link className="primary" to={value.back}>
                  Review and send my card ↗
                </Link>
              )}
            {order.entitled && order.product === "event-book" && (
              <div className="buttons">
                <label>
                  Edition style
                  <select
                    value={style}
                    onChange={(event) =>
                      setStyle(event.target.value as typeof style)
                    }
                  >
                    <option value="editorial">The Editorial</option>
                    <option value="collage">The Collage</option>
                  </select>
                </label>
                {(["zip", "html"] as const).map(format => <button key={format}
                  className={format === "zip" ? "primary" : "secondary"} disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    setError("");
                    try {
                      await savePaidBook(value.prefix + "/orders/" + id + "/book", style, format);
                    } catch (error) {
                      setError((error as Error).message);
                    } finally {
                      setBusy(false);
                    }
                  }}>
                  {busy ? "Preparing your edition…" : format === "zip" ? "Download keepsake archive (.zip)" : "Download digital keepsake (.html)"}
                </button>)}
              </div>
            )}
            {!order.entitled && order.provider === "paypal" && order.canCapture && (
              <button
                className="primary"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError("");
                  try {
                    await request(
                      value.prefix + "/orders/" + id + "/capture",
                      { method: "POST", body: "{}" },
                      await csrfFor(value.prefix),
                    );
                    await refresh();
                  } catch (error) {
                    setError((error as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {busy ? "Completing PayPal purchase…" : order.testMode ? "Complete PayPal test purchase" : "Complete PayPal purchase"}
              </button>
            )}
            {canResume && (
              <button
                className="primary"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError("");
                  try {
                    await openCheckout(order, value);
                  } catch (error) {
                    setError((error as Error).message);
                    setBusy(false);
                  }
                }}
              >
                Return to checkout
              </button>
            )}
          </>
        ) : (
          !error && <p role="status">Checking your saved purchase…</p>
        )}
        <div className="buttons">
          <button className="secondary" disabled={busy} onClick={refresh}>
            Refresh payment status
          </button>
          <Link className="text-link" to={value.back}>
            Return to your card or card box
          </Link>
        </div>
      </section>
    </>
  );
}
export function BillingAdmin() {
  const [value, setValue] = useState<{
    configuration: BillingConfiguration;
    orders: Array<{
      id: string;
      product: string;
      amount_minor: number;
      status: string;
    }>;
    totals: { paidMinor: number; refundedMinor: number };
  }>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    request<typeof value>("/api/admin/billing")
      .then(setValue)
      .catch((error) => setError(error.message));
  }, []);
  return (
    <section className="panel">
      <h2>Product test checkout</h2>
      <p>
        Sandbox orders are separate from guest gifts. The totals below are test
        amounts, not real revenue or profit.
      </p>
      {error && <p role="alert">{error}</p>}
      {value && (
        <>
          <p>
            Checkout configuration:{" "}
            {value.configuration.configured
              ? "Test connection configured"
              : "Awaiting private payment service test setup"}
          </p>
          <PaymentMethods billing={value.configuration} />
          <button
            className="secondary"
            role="switch"
            aria-label="Product test checkout"
            aria-checked={value.configuration.enabled}
            disabled={busy || !value.configuration.configured}
            onClick={async () => {
              setBusy(true);
              try {
                setValue(
                  await request(
                    "/api/admin/billing",
                    {
                      method: "PATCH",
                      body: JSON.stringify({
                        enabled: !value.configuration.enabled,
                      }),
                    },
                    await csrfFor("/api/billing"),
                  ),
                );
              } catch (error) {
                setError((error as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {value.configuration.enabled ? "Pause checkout" : "Enable checkout"}
          </button>
          <p>
            Test paid total: {money(value.totals.paidMinor)} · successful test
            refunds: {money(value.totals.refundedMinor)}
          </p>
          <ul className="purchase-orders">
            {value.orders.map((order) => (
              <li key={order.id}>
                <strong>
                  {order.product === "premium-card"
                    ? "Signature card"
                    : "Digital book"}
                </strong>{" "}
                · {money(order.amount_minor)} ·{" "}
                {order.amount_minor === 0 && order.status === "paid" ? "Complimentary" : order.status.replaceAll("_", " ")}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
