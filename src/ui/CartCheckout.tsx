import { useState } from "react";
import { useStore } from "./state";
import { hostedCheckoutUrl } from "../modules/billing/public";
import { VerifySender } from "./DirectCards";
import { PaymentOptions } from "./PaymentOptions";
import { Permissions, emptyConsent } from "./CheckEverything";
import { type Quote, type Cart, type Order, type Store, zone } from "./useCart";
import { CartBar, CartSummary, money } from "./CartSummary";

export function CartCheckout({
  store,
  initial,
}: {
  store: Store;
  initial: Quote;
}) {
  const { account } = useStore();
  const { cart, session, setSession, busy, run, call, update, setError } =
    store;
  const cfg = session.configuration;
  const providers = cfg.paymentProviders || { stripe: false, paypal: false };
  const [provider, choose] = useState<"stripe" | "paypal">(
    providers.stripe ? "stripe" : "paypal",
  );
  const [consent, setConsent] = useState(emptyConsent),
    [name, setName] = useState(cart.sender?.name || account?.name || ""),
    [email, setEmail] = useState(
      cart.sender?.email || account?.email || session.verifiedEmail || "",
    );
  const [phone, usePhone] = useState(false),
    [promo, code] = useState(""),
    [applied, apply] = useState("");
  const [quote, setQuote] = useState(initial);
  const verifiedAccount =
    !!account?.registered &&
    account.email === email &&
    account.id &&
    !account.id.startsWith("visitor-");
  const verified =
    verifiedAccount ||
    (phone
      ? session.verifiedPhone
      : session.verifiedEmail === email.trim().toLowerCase());
  const disabled = !!(
    busy ||
    !name.trim() ||
    !email.trim() ||
    !verified ||
    !consent.confirmed ||
    !consent.terms ||
    (quote.sms && !consent.smsConsent) ||
    quote.mustFix.length ||
    !providers[provider] ||
    promo.trim() !== applied
  );
  async function sender() {
    if (cart.sender?.name === name && cart.sender?.email === email) return cart;
    return update(
      await call<Cart>(
        "/sender",
        { name, email, revision: cart.revision },
        "PUT",
      ),
    );
  }
  function reprice() {
    void run(async () => {
      const q = await call<Quote>("/quote", {
        promotionCode: promo.trim(),
        timezone: zone(),
      });
      apply(promo.trim());
      setQuote(q);
      if (!q.totalMinor) choose("stripe");
    });
  }
  function pay() {
    void run(async () => {
      const c = await sender();
      try {
        const result = await call<{ order: Order; url: string }>("/checkout", {
          revision: c.revision,
          provider,
          expectedTotalMinor: quote.totalMinor,
          promotionCode: applied,
          timezone: zone(),
          consentVersion: 1,
          ...consent,
        });
        location.assign(hostedCheckoutUrl(result.url, provider, cfg.testMode));
      } catch (e) {
        const err = e as Error & { quote?: Quote };
        if (err.quote) {
          setQuote(err.quote);
          setConsent(emptyConsent);
        }
        setError(err.message);
      }
    });
  }
  const label = quote.totalMinor
    ? "Pay " + money(quote.totalMinor) + " and send"
    : "Confirm and send";
  return (
    <>
      <div className="bulk-layout" id="checkout-details">
        <div className="bulk-stack">
          <section className="direct-panel bulk-fields">
            <h2>Your details</h2>
            <div className="cart-fields">
              <label>
                Your name, shown on every card
                <input
                  autoComplete="name"
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <label>
                Email for your receipt
                <input
                  autoComplete="email"
                  type="email"
                  maxLength={254}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
            </div>
            {verifiedAccount ? (
              <p>✓ Your account email is verified.</p>
            ) : (
              <>
                {phone || email.trim() ? (
                  <VerifySender
                    key={phone ? "sms" : email}
                    session={session}
                    channel={phone ? "sms" : "email"}
                    initialEmail={email}
                    onVerified={(s) => {
                      setSession(s);
                      if (name && email)
                        void run(async () => {
                          await sender();
                        });
                    }}
                  />
                ) : (
                  <p>Add your email to get a verification code.</p>
                )}
                {cfg.smsReady && (
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => usePhone(!phone)}
                  >
                    {phone
                      ? "Verify by email instead"
                      : "Use my mobile number instead"}
                  </button>
                )}
              </>
            )}
          </section>
          <section className="direct-panel bulk-fields">
            <h2>Before you pay</h2>
            <Permissions
              value={consent}
              onChange={setConsent}
              sms={!!quote.sms}
            />
            <PaymentOptions
              providers={providers}
              methods={cfg.paymentMethods}
              name="cart-payment"
              selected={provider}
              onChange={choose}
              disabled={busy}
              complimentary={!quote.totalMinor}
            />
          </section>
        </div>
        <aside className="direct-panel bulk-fields bulk-aside">
          <CartSummary price={quote} />
          <details>
            <summary>Promotion code</summary>
            <label>
              Code
              <input
                autoComplete="off"
                value={promo}
                maxLength={40}
                onChange={(e) => code(e.target.value)}
              />
            </label>
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={reprice}
            >
              Apply code
            </button>
          </details>
          {[...quote.mustFix, ...quote.warnings].map((item, i) => (
            <p key={i}>{item.message}</p>
          ))}
          <button
            className="primary bulk-cta"
            type="button"
            disabled={disabled}
            onClick={pay}
          >
            {label}
          </button>
          <p>Cards go out as soon as your payment is confirmed.</p>
        </aside>
      </div>
      <CartBar price={quote} action={label} disabled={disabled} click={pay} />
    </>
  );
}
