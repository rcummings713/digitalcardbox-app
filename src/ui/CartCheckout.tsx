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
  purchaseQuantity,
}: {
  store: Store;
  initial: Quote;
  purchaseQuantity?: number;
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
      cart.sender?.email || (cfg.testEmailOnly ? session.verifiedEmail : account?.email || session.verifiedEmail) || "",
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
    (!purchaseQuantity && !consent.confirmed) ||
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
        purchaseQuantity,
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
          purchaseQuantity,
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
  const label = purchaseQuantity
    ? quote.totalMinor
      ? "Pay " + money(quote.totalMinor)
      : "Confirm free order"
    : quote.totalMinor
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
                {cart.campaign?"Buyer name for the receipt":"Your name, shown on every card"}
                <input
                  autoComplete="name"
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              {cfg.testEmailOnly && <p>Test checkout uses a private outbox. Enter a fictional address such as buyer@example.test for your receipt, then use the verification code shown below. No email leaves this site.</p>}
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
                {!purchaseQuantity && cfg.smsReady && (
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
            {purchaseQuantity ? (
              <label className="direct-check">
                <input
                  type="checkbox"
                  checked={consent.terms}
                  onChange={(e) =>
                    setConsent({ ...consent, terms: e.target.checked })
                  }
                />
                <span>I agree to the Terms and Privacy notice.</span>
              </label>
            ) : (
              <Permissions
                value={consent}
                onChange={setConsent}
                sms={!!quote.sms}
              />
            )}
            {purchaseQuantity && (
              <div className="bulk-methods">
                <a
                  className="text-link"
                  href="/terms"
                  target="_blank"
                  rel="noopener"
                >
                  Terms
                </a>
                <a
                  className="text-link"
                  href="/privacy"
                  target="_blank"
                  rel="noopener"
                >
                  Privacy notice
                </a>
              </div>
            )}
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
          <div className="bulk-fields">
            <h3>Promotion code</h3>
            <label>
              Code
              <input
                autoComplete="off"
                aria-label="Promotion code"
                value={promo}
                maxLength={40}
                disabled={busy}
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
            {promo.trim() !== applied ? (
              <p role="status">Apply or clear the code before continuing.</p>
            ) : applied && !quote.unusedCode ? (
              <p role="status">
                Code applied. Your total is {money(quote.totalMinor)}.
              </p>
            ) : null}
          </div>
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
          <p>
            {purchaseQuantity
              ? "Payment reserves your cards. Customize and add people next. Nothing is sent until you confirm delivery."
              : "We’ll queue delivery after payment. You can track each card on your receipt."}
          </p>
        </aside>
      </div>
      <CartBar price={quote} action={label} disabled={disabled} click={pay} />
    </>
  );
}
