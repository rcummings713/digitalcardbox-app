import { useEffect, useRef, useState } from "react";
import type { Entry } from "./model";
import { request } from "./api";
import { useStore } from "./state";
import { Heading, Link } from "./shared";
import { savePaidBook } from "./paid-book";

import { emptyBilling } from "../modules/billing/public";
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
  const url = new URL(result.url);
  const safeOrigin = url.protocol === "https:" && !url.username &&
    !url.password && !url.port;
  const providerLink = provider === "paypal"
    ? url.hostname === (result.order.testMode ? "www.sandbox.paypal.com" : "www.paypal.com") &&
      url.pathname === "/checkoutnow" && !url.hash &&
      [...url.searchParams.keys()].length === 1 &&
      /^[A-Za-z0-9]{5,64}$/.test(url.searchParams.get("token") || "")
    : url.hostname === "checkout.stripe.com" &&
      (result.order.testMode ? /^\/(?:[cg]\/)?pay\/cs_test_[A-Za-z0-9_]+$/ : /^\/(?:[cg]\/)?pay\/cs_live_[A-Za-z0-9_]+$/).test(url.pathname);
  if (!safeOrigin || !providerLink || result.url.length > 8192)
    throw new Error("The checkout link could not be verified.");
  location.assign(url.href);
}
function PaymentMethods({ billing }: { billing: BillingConfiguration }) {
  return (
    <div className="purchase-methods">
      <p><strong>Buy cards and keepsakes with</strong></p>
      <ul>
        {(billing.methods || emptyBilling.methods).map((method) => (
          <li key={method.id}>
            {method.label}{method.configured ? "" : " · available after setup"}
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
      <div>
        <dt>Payment status</dt>
        <dd>{order.status.replaceAll("_", " ")}</dd>
      </div>
      {order.provider && (
        <div>
          <dt>Checkout service</dt>
          <dd>{order.provider === "paypal" ? "PayPal" : "Stripe"}</dd>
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
}: {
  product: PurchaseOrder["product"];
  targetId: string;
  prefix: string;
  back: string;
  onAccess?: (value: boolean) => void;
  beforeSend?: boolean;
}) {
  const { mode, configuration } = useStore();
  const billing = configuration.billing || emptyBilling;
  const [order, setOrder] = useState<PurchaseOrder>();
  const [access, setAccess] = useState<{ active: boolean; orderId?: string }>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);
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
            ...(card ? { cardId: targetId } : { eventId: targetId, preview }),
          }),
        },
        await csrfFor(prefix),
      );
      setOrder(value.order);
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className="panel purchase-panel"
      aria-label={card ? "Optional premium card" : "Digital keepsake purchase"}
    >
      <p className="eyebrow">
        {card ? "A little finishing touch" : "The digital keepsake edition"}
      </p>
      <h2>
        {card
          ? "Your Signature card, made for them."
          : "Keep a beautifully composed edition."}
      </h2>
      <p>
        {card
          ? beforeSend
            ? "Your selected edition is $4.99. Complete checkout, then return here and choose Send. Your card stays private until you send it. Free cards are always available."
            : "Your Signature purchase is $4.99. Your original words remain available with your card."
          : "Download a self-contained digital album with complete notes, retained artwork and animations, in editorial or collage style. Your basic CardVault and exports stay free. Physical printing and shipping are separate."}
      </p>
      <p className="purchase-test-label">
{billing.testMode ? "Sandbox test mode · No real money is charged." : "Secure hosted checkout."}
      </p>
      <PaymentMethods billing={billing} />
      {access?.active ? (
        <>
          <p role="status">
            {card
              ? beforeSend
                ? "Your premium card is paid and ready for you to send."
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
              Purchases are unavailable right now. Your free cards and CardVault
              are still available.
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
              <fieldset disabled={busy}>
                <legend>Choose checkout service</legend>
                <label className="check-row">
                  <input type="radio" name={"checkout-provider-" + order.id}
                    checked={provider === "stripe"}
                    disabled={!providers.stripe || (!!order.provider && order.provider !== "stripe")}
                    onChange={() => setProvider("stripe")} />
                  Credit card, Apple Pay, Google Pay or Amazon Pay through Stripe
                  {!providers.stripe && " · available after setup"}
                </label>
                <label className="check-row">
                  <input type="radio" name={"checkout-provider-" + order.id}
                    checked={provider === "paypal"}
                    disabled={!providers.paypal || (!!order.provider && order.provider !== "paypal")}
                    onChange={() => setProvider("paypal")} />
                  PayPal{!providers.paypal && " · available after setup"}
                </label>
              </fieldset>
              {order.provider && (
                <p className="small">
                  This purchase already has a {order.provider === "paypal" ? "PayPal" : "Stripe"}
                  {" checkout. Resume that checkout to avoid starting another payment."}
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
{busy ? "Opening checkout…" : provider === "paypal" ? (billing.testMode ? "Continue to PayPal test checkout" : "Continue to PayPal checkout") : (billing.testMode ? "Continue to Stripe test checkout" : "Continue to Stripe checkout")}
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
            <button
              className="primary"
              disabled={busy || !enabled}
              onClick={quote}
            >
              {busy
                ? "Preparing your quote…"
                : card
                  ? "Review $4.99 premium card"
                  : "Review book purchase"}
            </button>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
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
  return (
    <>
      <Heading
        eyebrow="Your product purchase"
        title={
          order?.entitled
            ? "Your keepsake is ready."
            : "Let’s check your purchase."
        }
      />
      <section className="panel purchase-panel">
        <p className="purchase-test-label">
{order?.testMode === false ? "Secure hosted checkout." : "Sandbox test mode · No real money is charged."}
        </p>
        <p>
          Only a payment verified with the checkout service unlocks a product. Returning here
          or closing checkout does not confirm a payment.
        </p>
        {order?.provider === "paypal" && !order.entitled && (
          <p>
            PayPal approval alone does not complete a purchase. After approving
            in PayPal, choose {order.testMode ? "Complete PayPal test purchase" : "Complete PayPal purchase"} here to request the payment.
            {order.product === "premium-card" && " Your card stays private until you explicitly send it."}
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
            <OrderDetails order={order} />
            <p role="status">
              {order.entitled
                ? order.product === "premium-card"
                  ? "Your Signature purchase is confirmed. Return to your card review to send it if you haven’t already."
                  : "Your digital keepsake is unlocked."
                : order.status === "refunded"
                  ? "This purchase was fully refunded. Paid access has been removed; original notes remain safe."
                  : order.status === "disputed"
                    ? "Paid access is paused while this payment is reviewed."
                    : "Paid access is not confirmed. Your original free content remains available."}
            </p>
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
                <button
                  className="primary"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    setError("");
                    try {
                      await savePaidBook(
                        value.prefix + "/orders/" + id + "/book",
                        style,
                      );
                    } catch (error) {
                      setError((error as Error).message);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {busy
                    ? "Preparing your edition…"
                    : "Download digital keepsake (.html)"}
                </button>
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
            {!order.entitled &&
              !order.canCapture &&
              ["created", "pending", "failed", "expired"].includes(
                order.status,
              ) && (
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await openCheckout(order, value);
                    } catch (error) {
                      setError((error as Error).message);
                      setBusy(false);
                    }
                  }}
                >
{order.provider === "paypal" ? (order.testMode ? "Return to PayPal test checkout" : "Return to PayPal checkout") : (order.testMode ? "Return to Stripe test checkout" : "Return to Stripe checkout")}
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
                {order.status.replaceAll("_", " ")}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
