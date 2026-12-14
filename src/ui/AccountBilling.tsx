import { useEffect, useRef, useState } from "react";
import { request, type SessionResponse } from "./api";
import { useStore } from "./state";
import { Link } from "./shared";
import { money } from "./Billing";

type Transaction = {
  id: string;
  product: string;
  amount: number;
  currency: string;
  status: string;
  createdAt: string;
};
type History = {
  transactions: Transaction[];
  nextCursor: string | null;
  paymentMethodsAvailable: boolean;
  testMode: boolean;
};
type Card = { brand: string; last4: string; expMonth: number; expYear: number };
const statuses: Record<string, string> = {
  created: "Not paid",
  pending: "Pending",
  paid: "Paid",
  failed: "Failed",
  expired: "Expired",
  partially_refunded: "Partially refunded",
  refunded: "Refunded",
  disputed: "Disputed",
};
export function AccountBilling() {
  const { mode, account } = useStore();
  const [history, setHistory] = useState<History | null>(null);
  const [cards, setCards] = useState<Card[] | null>(null);
  const [error, setError] = useState("");
  const [cardError, setCardError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    setHistory(null);
    setCards(null);
    setError("");
    setCardError("");
    if (mode === "server" && account)
      request<History>("/api/billing/account")
        .then((value) => {
          if (active) setHistory(value);
        })
        .catch((e) => {
          if (active) setError(e.message);
        });
    return () => {
      active = false;
    };
  }, [mode, account?.id, revision]);
  async function showCards() {
    setBusy(true);
    setCardError("");
    try {
      const value = await request<{ cards: Card[] }>(
        "/api/billing/account/payment-methods",
      );
      setCards(value.cards);
    } catch (e) {
      setCardError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const setupRequest = useRef(crypto.randomUUID());
  async function addPaymentMethod() {
    setBusy(true);
    setCardError("");
    try {
      const session = await request<SessionResponse>("/api/session");
      const value = await request<{ url: string }>(
        "/api/billing/account/setup",
        {
          method: "POST",
          body: JSON.stringify({ requestKey: setupRequest.current }),
        },
        session.csrfToken,
      );
      const url = new URL(value.url);
      if (
        url.protocol !== "https:" ||
        url.hostname !== "checkout.stripe.com" ||
        url.username ||
        url.password ||
        url.port
      )
        throw new Error("A secure payment form could not be opened.");
      location.assign(url.href);
    } catch (e) {
      setCardError((e as Error).message);
      setBusy(false);
    }
  }
  async function manage() {
    setBusy(true);
    setCardError("");
    try {
      const session = await request<SessionResponse>("/api/session");
      const value = await request<{ url: string }>(
        "/api/billing/account/portal",
        { method: "POST", body: JSON.stringify({}) },
        session.csrfToken,
      );
      const url = new URL(value.url);
      if (
        url.protocol !== "https:" ||
        url.hostname !== "billing.stripe.com" ||
        url.username ||
        url.password ||
        url.port
      )
        throw new Error("A secure payment page could not be opened.");
      location.assign(url.href);
    } catch (e) {
      setCardError((e as Error).message);
      setBusy(false);
    }
  }
  async function more() {
    if (!history?.nextCursor) return;
    setLoadingMore(true);
    setError("");
    try {
      const next = await request<History>(
        "/api/billing/account?cursor=" + encodeURIComponent(history.nextCursor),
      );
      setHistory({
        ...next,
        transactions: [...history.transactions, ...next.transactions],
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoadingMore(false);
    }
  }
  return (
    <div className="account-billing">
      <section
        className="panel account-payments"
        aria-labelledby="account-payments-heading"
      >
        <div className="account-section-heading">
          <span className="account-section-icon" aria-hidden="true">
            ▤
          </span>
          <div>
            <p className="eyebrow">Secure &amp; simple</p>
            <h2 id="account-payments-heading">Payment methods</h2>
          </div>
        </div>
        <p>
          Add a credit or debit card, then select it on Stripe’s secure checkout
          for your next card or keepsake book.
        </p>
        {history?.testMode && (
          <p className="purchase-test-label">
            Sandbox test mode · No real money is charged.
          </p>
        )}
        {mode !== "server" ? (
          <p className="small">Sign in to manage your payment methods.</p>
        ) : history?.paymentMethodsAvailable ? (
          <>
            {cards === null ? (
              <p className="small">
                View saved cards or add and update them securely with Stripe.
              </p>
            ) : cards.length ? (
              <ul className="saved-card-list">
                {cards.map((card, i) => (
                  <li key={i}>
                    <span className="saved-card-brand">
                      {card.brand.replaceAll("_", " ")}
                    </span>
                    <strong>•••• {card.last4}</strong>
                    <span>
                      Expires {String(card.expMonth).padStart(2, "0")}/
                      {String(card.expYear).slice(-2)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="account-empty">No saved payment methods yet.</p>
            )}
            <div className="buttons">
              <button
                className="primary"
                disabled={busy}
                onClick={addPaymentMethod}
              >
                Add payment method ↗
              </button>
              <button className="secondary" disabled={busy} onClick={manage}>
                {busy ? "Please wait…" : "Manage payment methods ↗"}
              </button>
              <button className="secondary" disabled={busy} onClick={showCards}>
                {cards === null ? "View saved cards" : "Refresh saved cards"}
              </button>
            </div>
          </>
        ) : (
          <p className="account-empty">
            {history
              ? "Secure payment management is unavailable right now."
              : "Payment methods will appear here when secure billing is available."}
          </p>
        )}
        {new URLSearchParams(location.search).get("payment_method") ===
          "return" && (
          <p role="status">
            Select View saved cards to check your payment methods.
          </p>
        )}
        {cardError && <p role="alert">{cardError}</p>}
        <p className="small account-security-note">
          Stripe securely stores your card details. Your full card number and
          security code are never stored here.
        </p>
      </section>
      <section
        className="panel account-transactions"
        aria-labelledby="account-history-heading"
      >
        <div className="account-section-heading">
          <span className="account-section-icon" aria-hidden="true">
            ↗
          </span>
          <div>
            <p className="eyebrow">Your purchases</p>
            <h2 id="account-history-heading">Transaction history</h2>
          </div>
        </div>
        <p>
          Cards and keepsake books purchased with this account. Gifts sent
          through payment apps are separate.
        </p>
        {mode !== "server" ? (
          <p className="account-empty">Sign in to see your purchase history.</p>
        ) : !history && !error ? (
          <p role="status">Loading purchases…</p>
        ) : history?.transactions.length ? (
          <ul className="transaction-list">
            {history.transactions.map((item) => (
              <li key={item.id}>
                <div>
                  <Link to={"/checkout/return?order=" + item.id}>
                    {item.product === "event-book"
                      ? "Digital keepsake book"
                      : "Signature card"}
                  </Link>
                  <span>
                    {new Date(item.createdAt).toLocaleDateString(undefined, {
                      year: "numeric",
                      month: "short",
                      day: "numeric",
                    })}{" "}
                    · {item.id.slice(0, 8)}
                  </span>
                </div>
                <div>
                  <strong>{money(item.amount)}</strong>
                  <span className={"transaction-status status-" + item.status}>
                    {statuses[item.status] || item.status}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        ) : history ? (
          <div className="account-empty">
            <strong>No purchases yet</strong>
            <p>
              Your account purchases and their payment status will appear here.
            </p>
          </div>
        ) : null}
        {error && (
          <div role="alert">
            <p>{error}</p>
            <button
              className="secondary"
              onClick={() => setRevision((value) => value + 1)}
            >
              Try again
            </button>
          </div>
        )}
        {history?.nextCursor && (
          <button className="secondary" disabled={loadingMore} onClick={more}>
            {loadingMore ? "Loading…" : "Load older purchases"}
          </button>
        )}
        <p className="small">
          Sent a card without signing in? Use the private receipt link from that
          purchase.
        </p>
      </section>
    </div>
  );
}
