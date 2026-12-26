import type { BillingConfiguration } from "../modules/billing/public";
import "./payment-options.css";

type Providers = BillingConfiguration["checkoutProviders"];
type Provider = keyof Providers;
type Methods = BillingConfiguration["methods"];

const networks = [
  ["visa", "Visa"],
  ["mastercard", "Mastercard"],
  ["american-express", "American Express"],
  ["discover", "Discover"],
] as const;

const wallets = {
  apple_pay: "apple-pay",
  google_pay: "google-pay",
  amazon_pay: "amazon-pay",
};

function PayPalLogo() {
  return <img className="payment-paypal" src="/images/payments/paypal.svg" alt="PayPal" width="124" height="33" />;
}

function CardLogos() {
  return (
    <span className="payment-marks">
      {networks.map(([file, name]) => (
        <img key={file} src={`/images/payments/${file}.svg`} alt={name} width="120" height="80" />
      ))}
    </span>
  );
}

function WalletLogos({ methods }: { methods: Methods }) {
  return (
    <span className="payment-marks payment-wallets">
      {methods.map(({ id, label, configured }) =>
        configured && id !== "card" && id !== "paypal" && (
          <img key={id} src={`/images/payments/${wallets[id]}.svg`} alt={label}
            className={id === "amazon_pay" ? "payment-amazon" : undefined} />
        )
      )}
    </span>
  );
}

interface PaymentAvailability {
  providers: Providers;
  methods?: Methods;
}

export function AcceptedPayments({ providers, methods = [] }: PaymentAvailability) {
  return (
    <div className="payment-logos" role="group" aria-label="Accepted payment methods">
      {providers.stripe && <CardLogos />}
      {providers.stripe && <WalletLogos methods={methods} />}
      {providers.paypal && <PayPalLogo />}
    </div>
  );
}

interface PaymentOptionsProps extends PaymentAvailability {
  name: string;
  selected: Provider;
  onChange: (provider: Provider) => void;
  disabled: boolean;
  lockedTo?: Provider;
  complimentary: boolean;
}

export function PaymentOptions({
  providers, methods = [], name, selected, onChange, disabled, lockedTo, complimentary,
}: PaymentOptionsProps) {
  if (complimentary) {
    return <p className="small">No payment is due. Continue to complete your complimentary order.</p>;
  }

  // The hosted Stripe page determines which wallets the buyer can actually use.
  const hasWallets = providers.stripe && methods.some(
    method => method.configured && method.processor === "stripe" && method.id !== "card",
  );
  return (
    <fieldset className="payment-options" disabled={disabled}>
      <legend>Choose how to pay</legend>
      <div className="payment-choices">
        <label className="payment-option">
          <input
            type="radio" name={name} value="stripe"
            checked={selected === "stripe"}
            disabled={!providers.stripe || lockedTo === "paypal"}
            onChange={() => onChange("stripe")}
          />
          <span>Credit card{hasWallets && " or wallet"}</span>
        </label>
        <label className="payment-option">
          <input
            type="radio" name={name} value="paypal"
            checked={selected === "paypal"}
            disabled={!providers.paypal || lockedTo === "stripe"}
            onChange={() => onChange("paypal")}
          />
          {providers.paypal ? <PayPalLogo /> : "PayPal"}
        </label>
      </div>
      {providers.stripe && (
        <div className="payment-logos" role="group" aria-label="Cards and wallets through Stripe">
          <CardLogos />
          {hasWallets && <WalletLogos methods={methods} />}
        </div>
      )}
      {hasWallets && <p className="small">Stripe shows eligible wallets at checkout.</p>}
    </fieldset>
  );
}
