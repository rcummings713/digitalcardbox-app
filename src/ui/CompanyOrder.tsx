import { useState } from "react";
import { VerifySender } from "./DirectCards";
import { Link } from "./shared";
import { lineUrl, type Store } from "./useCart";
import { money } from "./CartSummary";
import "./corporate.css";

export function JoinCompany({ store }: { store: Store }) {
  const [name, setName] = useState("");
  const [agree, consent] = useState(false);
  const [joined, done] = useState(false);
  const token = new URLSearchParams(location.hash.slice(1)).get("invite");
  const { session, setSession, run, call, busy } = store;
  return (
    <section className="corporate corp-stack">
      <h1>Claim your card</h1>
      {joined ? (
        <p role="status">
          You’re on the list. Your organizer will confirm when to send the card.
        </p>
      ) : !token ? (
        <p role="alert">Please open the complete invitation link.</p>
      ) : (
        <>
          <p>
            Verify your own address. Your name and email will be shared with the
            organizer so they can send your card.
          </p>
          <VerifySender
            channel="email"
            session={session}
            onVerified={setSession}
          />
          {session.verifiedEmail && (
            <>
              <label>
                Your name
                <input
                  maxLength={32}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <label className="corp-check">
                <input
                  type="checkbox"
                  checked={agree}
                  onChange={(e) => consent(e.target.checked)}
                />
                I agree to receive this card at {session.verifiedEmail}.
              </label>
              <button
                className="primary"
                disabled={busy || !name.trim() || !agree}
                onClick={() =>
                  void run(async () => {
                    await call("/join", { token, name, consent: agree });
                    done(true);
                  })
                }
              >
                Join the list
              </button>
            </>
          )}
        </>
      )}
    </section>
  );
}

// Only billing details are printed. Recipient names, claim links and private
// messages are never part of the payment record.
export function CompanyReceipt({ store }: { store: Store }) {
  const { cart } = store,
    paid = cart.prepaid!;
  const [show, set] = useState(false);
  return (
    <section className="corp-total corp-receipt">
      <span>
        Order #{paid.id.slice(0, 8).toUpperCase()} ·{" "}
        {cart.campaign?.company || cart.sender?.name}
      </span>
      <strong>
        {paid.quantity} corporate cards · {money(paid.amount)}
      </strong>
      <span>
        {paid.quantity - cart.quantity} of {paid.quantity} credits available to
        assign · No expiration
      </span>
      <button
        type="button"
        className="secondary"
        aria-expanded={show}
        onClick={() => set(!show)}
      >
        {show ? "Close receipt" : "View payment receipt"}
      </button>
      {show && (
        <section className="company-print">
          <h2>TheDigitalCardBox</h2>
          <p>
            {store.session.configuration.testMode ? "TEST PAYMENT · " : ""}
            Payment receipt · USD
          </p>
          <p>Order {paid.id}</p>
          <p>
            {cart.campaign?.company} · {cart.sender?.email}
          </p>
          <p>
            {paid.quantity} digital cards × {money(paid.amount / paid.quantity)}
          </p>
          <strong>Paid {money(paid.amount)}</strong>
          <button
            type="button"
            className="secondary"
            onClick={() => window.print()}
          >
            Print or save as PDF
          </button>
        </section>
      )}
    </section>
  );
}

export function CompanyConfirmation({ store }: { store: Store }) {
  const { cart, call, busy, run } = store;
  const [url, setUrl] = useState("");
  const [active, enable] = useState(!!cart.signupActive);
  const [copied, copy] = useState(false);
  const line = cart.lines[0];
  function change(disable = false) {
    void run(async () => {
      const result = await call<{ token: string }>("/signup-link", {
        orderId: cart.prepaid!.id,
        disable,
      });
      setUrl(
        result.token
          ? location.origin + "/cart/join#invite=" + result.token
          : "",
      );
      enable(!!result.token);
      copy(false);
    });
  }
  return (
    <article className="corporate">
      <header>
        <p className="corp-kicker">✓ Payment complete</p>
        <h1>Order confirmed</h1>
        <p>
          Receipt for {cart.sender?.email}. Your cards are saved. No cards have
          been sent.
        </p>
      </header>
      <div className="corp-grid">
        <CompanyReceipt store={store} />
        <section className="corp-panel corp-stack">
          <h2>Add recipients</h2>
          <p>
            Upload a CSV or Excel workbook, paste a list, or let people sign up.
            You’ll review the list before sending.
          </p>
          {line && cart.lines.length === 1 && (
            <>
              <Link className="primary" to={lineUrl(line.id)}>
                Upload or paste recipients
              </Link>
              <details>
                <summary>Share a claim link</summary>
                <p>
                  Anyone with this link can add their own verified email until
                  the order is full. Share only with your group. Generating
                  another link closes the previous one.
                </p>
                <button
                  type="button"
                  disabled={busy}
                  className="secondary"
                  onClick={() => change()}
                >
                  {active ? "Replace link" : "Create claim link"}
                </button>
                {url && (
                  <>
                    <label>
                      Claim link
                      <input
                        readOnly
                        value={url}
                        onFocus={(e) => e.target.select()}
                      />
                    </label>
                    <button
                      className="secondary"
                      onClick={() =>
                        void run(async () => {
                          await navigator.clipboard.writeText(url);
                          copy(true);
                        })
                      }
                    >
                      {copied ? "Copied" : "Copy link"}
                    </button>
                  </>
                )}
                {active && (
                  <button
                    className="text-link"
                    disabled={busy}
                    onClick={() => change(true)}
                  >
                    Close sign-up
                  </button>
                )}
              </details>
            </>
          )}
          <Link className="secondary" to="/cart">
            Customize my cards
          </Link>
          <Link className="text-link" to="/corporate">
            I’ll add recipients later
          </Link>
          <p>
            To return on another device, open Recover a purchase and verify the
            same email.
          </p>
        </section>
      </div>
    </article>
  );
}
