import { textLimits } from "../modules/limits";
import { FieldLimit } from "./FieldLimit";
import {CartSupport} from "./CartSupport";
import {directRequest,openSession} from "./directRequest";
import { usePublishedCatalog } from "./editorTemplates";
import { RecipientCard } from "./RecipientCard";
import type { DeliveryPreview } from "./StudioStart";
import { SymbolIcon as Icon } from "./HomeArtwork";
import { exampleRecipient, VaultOrganizer, type ReceivedCard } from "./VaultOrganizer";
import { envelopeRecipientLimit, foldCard } from "../modules/design/folded-card";
import { CardViewer } from "./CardViewer";
import { designFromTemplateAddress, useTemplateStep } from "./useTemplateStep";
import { TemplateGallery } from "./TemplateGallery";
import { useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { cashAppWebsite, paymentServices } from "../modules/gifts/public";
import { PaymentOptions } from "./PaymentOptions";
import { hostedCheckoutUrl } from "../modules/billing/public";
import type {
  DirectCard,
  DirectSession,
  DirectGift,
  DirectOrder,
  DirectServiceName,
  DirectDeliveryChannel,
} from "../modules/direct/contracts";
import type { DesignDocument } from "../modules/design/contracts";
import { createDesign } from "../modules/design/contracts";
import { DraftConflict, DraftsRow, NewCardDialog, useCompositionDrafts } from "./CompositionDrafts";
import {
  DesignCanvas,
  DesignEditor,
  readDesignDraft,
  designArtworkUrl,
} from "./DesignEditor";
import { Heading, HomeLink, Link, go } from "./shared";
import { request } from "./api";
import { useStore } from "./state";
import "./direct-cards.css";
const money = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
    n / 100,
  );
const formatUsPhone = (value: string) => {
  const digits = value.replace(/\D/g, "");
  if (digits.length !== 10) return value;
  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
};
const deliveryReady = (session: DirectSession, channel: DirectDeliveryChannel) => channel === "email" ? !!session.configuration.emailReady : session.configuration.smsReady;
const verified = (session: DirectSession, channel: DirectDeliveryChannel, email?: string) => channel === "email" ? !!session.verifiedEmail && (!email || session.verifiedEmail === email.trim().toLowerCase()) : !!session.verifiedPhone;
const recipientAddress = (card: DirectCard) => card.deliveryChannel === "email" ? card.recipient.email || "" : card.recipient.phone;
const errorText = (e: unknown) =>
  e instanceof Error ? e.message : "Please try again.";
async function copy(value: string) {
  await navigator.clipboard.writeText(value);
}
type OutboxMessage = {
  id: string;
  kind: string;
  to: string;
  body: string;
  state: string;
};
function DevTexts({
  session,
  revision = 0,
  channel = "sms",
}: {
  session: DirectSession;
  revision?: number;
  channel?: DirectDeliveryChannel;
}) {
  const [messages, setMessages] = useState<OutboxMessage[]>([]),
    [error, setError] = useState("");
  const refresh = () =>
    directRequest<{ messages: OutboxMessage[] }>(channel === "email" ? "/email/outbox" : "/outbox")
      .then((v) => {
        setMessages(v.messages);
        setError("");
      })
      .catch((e) => setError(errorText(e)));
  useEffect(() => {
    if ((channel === "email" ? session.configuration.emailMode : session.configuration.smsMode) === "outbox") void refresh();
  }, [session.csrfToken, revision, channel]);
  if ((channel === "email" ? session.configuration.emailMode : session.configuration.smsMode) !== "outbox") return null;
  return (
    <details className="direct-dev-texts" open>
      <summary>{channel === "email" ? "Test email outbox" : "Test text-message outbox"}</summary>
      <p>
        No real {channel === "email" ? "emails" : "texts"} are sent in this mode. Use the verification code below and
        open the card link in another browser to test delivery.
      </p>
      <button
        type="button"
        className="text-link"
        onClick={() => void refresh()}
      >
        Refresh {channel === "email" ? "email" : "text"} outbox
      </button>
      {error && <p role="alert">{error}</p>}
      {messages.map((m) => (
        <article key={m.id}>
          <strong>
            {m.kind} · {m.state}
          </strong>
          <p>{m.to}</p>
          <p className="direct-message-body">{m.body}</p>
          {m.body.match(/\/(card|sent|order)\/[A-Za-z0-9_-]{43}/)?.[0] && (
            <a
              href={m.body.match(/\/(card|sent|order)\/[A-Za-z0-9_-]{43}/)![0]}
              target="_blank"
              rel="noreferrer"
            >
              Open this private link ↗
            </a>
          )}
        </article>
      ))}
    </details>
  );
}
export function VerifySender({
  session,
  onVerified,
  initialPhone = "",
  initialEmail = "",
  channel = "sms",
}: {
  session: DirectSession;
  onVerified: (s: DirectSession) => void;
  initialPhone?: string;
  initialEmail?: string;
  channel?: DirectDeliveryChannel;
}) {
  const isEmail = channel === "email";
  const [phone, setPhone] = useState(session.verifiedPhone || initialPhone),
    [address, setAddress] = useState(initialEmail || session.verifiedEmail || ""),
    [consent, setConsent] = useState(false),
    [challenge, setChallenge] = useState(""),
    [code, setCode] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [revision, setRevision] = useState(0);
  function resetVerification() {
    setConsent(false);
    setChallenge("");
    setCode("");
    setError("");
  }
  async function send() {
    setBusy(true);
    setError("");
    try {
      const v = await directRequest<{
        challengeId: string;
        deliveryState: string;
      }>(
        isEmail ? "/email/verification" : "/verification",
        "POST",
        isEmail ? { email: address, emailConsent: consent } : { phone, smsConsent: consent },
        session.csrfToken,
      );
      setChallenge(v.challengeId);
      setCode("");
      if (["failed", "suppressed"].includes(v.deliveryState))
        setError(
          isEmail ? "The verification email could not be delivered. Check your address or contact support." : "The verification text could not be delivered. Check your number or contact support. If you previously stopped messages, reply START to the sending number first.",
        );
      if (v.deliveryState === "uncertain")
        setError(
          isEmail ? "Check your inbox for the verification code. The email provider has not confirmed this request." : "The text provider has not confirmed this request. Check your phone for the code; no automatic repeat text will be sent.",
        );
      setRevision((n) => n + 1);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  async function verify(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      onVerified(
        await directRequest<DirectSession>(
          isEmail ? "/email/verification/confirm" : "/verification/confirm",
          "POST",
          { challengeId: challenge, code },
          session.csrfToken,
        ),
      );
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  if (verified(session, channel, initialEmail))
    return <p className="direct-verified">✓ Your {isEmail ? "email" : "mobile number"} is verified: {isEmail ? session.verifiedEmail : session.verifiedPhone}</p>;
  return (
    <section className="direct-panel">
      <h2>Verify your {isEmail ? "email address" : "mobile number"}</h2>
      <p>No account or password is needed. This protects your receipt and helps prevent unwanted messages.</p>
      {!deliveryReady(session, channel) && (
        <p className="notice" role="status">
          {isEmail ? "Email delivery" : "Text delivery"} isn’t available yet. Your design can still be personalized.
        </p>
      )}
      {isEmail ? <><label htmlFor="direct-verify-email">Your email address</label>
        <input id="direct-verify-email" type="email" autoComplete="email" value={address}
          readOnly={!!initialEmail} disabled={busy} maxLength={254}
          onChange={e => { setAddress(e.target.value); resetVerification(); }} />
      </> : <><label htmlFor="direct-sender-phone">Your mobile number</label>
      <input
        id="direct-sender-phone"
        type="tel"
        autoComplete="tel"
        value={phone}
        disabled={busy}
        onChange={(e) => { setPhone(e.target.value); resetVerification(); }}
        placeholder="(212) 555-0123"
      /></>}
      <label className="direct-check">
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
        />
        <span>
          {isEmail ? "Email me a verification code and transactional updates for this card." : "Text me a verification code and transactional updates for this card. Message and data rates may apply. Reply STOP to stop texts."} No marketing messages. <Link to="/terms">Terms</Link> ·{" "}
          <Link to="/privacy">Privacy</Link>
        </span>
      </label>
      <button
        type="button"
        className="secondary"
        disabled={busy || !consent || !deliveryReady(session, channel) || (isEmail && !address)}
        onClick={() => void send()}
      >
        {busy
          ? "Please wait…"
          : challenge
            ? "Send another code"
            : isEmail ? "Email my verification code" : "Text my verification code"}
      </button>
      {challenge && (
        <form onSubmit={verify}>
          <label htmlFor="direct-code">Six-digit verification code</label>
          <div className="direct-inline">
            <input
              id="direct-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
            <button className="primary" disabled={busy}>
              {isEmail ? "Verify email" : "Verify number"}
            </button>
          </div>
        </form>
      )}
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      <DevTexts session={session} revision={revision} channel={channel} />
    </section>
  );
}
function GiftReview({
  card,
  csrf,
  onCard,
}: {
  card: DirectCard;
  csrf: string;
  onCard: (c: DirectCard) => void;
}) {
  const [confirmed, setConfirmed] = useState(false),
    [handoff, setHandoff] = useState<{
      url: string | null;
      fictional: boolean;
      requiresRecipientSearch: boolean;
    } | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [copied, setCopied] = useState(false);
  const gift = card.gift;
  if (!gift) return null;
  async function prepare() {
    setBusy(true);
    setError("");
    try {
      const r = await directRequest<{ card: DirectCard }>(
        `/cards/${card.id}/review-gift`,
        "POST",
        { revision: card.giftRevision, confirmed },
        csrf,
      );
      onCard(r.card);
      setHandoff(
        await directRequest(
          `/cards/${card.id}/handoff`,
          "POST",
          { revision: card.giftRevision },
          csrf,
        ),
      );
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="direct-panel">
      <h2>Your optional gift</h2>
      <dl className="direct-facts">
        <dt>Recipient</dt>
        <dd>{card.recipient.name}</dd>
        <dt>Service</dt>
        <dd>{gift.service}</dd>
        <dt>
          {gift.kind === "phone"
            ? "Mobile number"
            : gift.kind === "email"
              ? "Enrolled email"
              : "Handle"}
        </dt>
        <dd className="direct-identifier">{gift.identifier}</dd>
        <dt>Intended amount</dt>
        <dd>{money(gift.amountMinor)}</dd>
      </dl>
      <p>
        {gift.kind !== "handle"
          ? "Copy this exact identifier and find the recipient inside the payment or banking app. "
          : "Open the profile and check the recipient inside the payment app. "}
        Review the person and amount before confirming any payment.
      </p>
      <label className="direct-check">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(e) => {
            setConfirmed(e.target.checked);
            setHandoff(null);
          }}
        />
        <span>
          I have checked these details and will confirm the recipient in{" "}
          {gift.service} before paying.
        </span>
      </label>
      <button
        type="button"
        className="secondary"
        disabled={!confirmed || busy}
        onClick={() => void prepare()}
      >
        Review {gift.service} handoff
      </button>
      {handoff && (
        <div className="notice">
          <button
            type="button"
            className="text-link"
            onClick={() =>
              void copy(gift.identifier)
                .then(() => setCopied(true))
                .catch(() => setError("Select and copy the identifier above."))
            }
          >
            {copied ? "Copied" : "Copy recipient"}
          </button>
          {handoff.fictional ? (
            <p>This is a DEV preview. No payment app was opened.</p>
          ) : (
            <>
              <p>
                <a
                  className="secondary"
                  href={handoff.url!}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open{" "}
                  {gift.service === "Zelle"
                    ? "Zelle bank guidance"
                    : gift.service === "Cash App" && handoff.requiresRecipientSearch
                      ? "Cash App website"
                      : gift.service}{" "}
                  ↗
                </a>
              </p>
              {gift.service === "Cash App" && !handoff.requiresRecipientSearch && (
                <p>
                  If the profile does not open, copy the $Cashtag and search for
                  it in Cash App. <a href={cashAppWebsite} target="_blank" rel="noreferrer">Visit the Cash App website ↗</a>
                </p>
              )}
            </>
          )}
          <p>
            Gift status: unconfirmed. A link click or card text does not verify
            that money was sent. TheDigitalCardBox cannot refund transfers made
            through this service.
          </p>
        </div>
      )}
      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
    </section>
  );
}
function SendReview({
  card,
  session,
  onCard,
}: {
  card: DirectCard;
  session: DirectSession;
  onCard: (c: DirectCard) => void;
}) {
  const { account, accountCsrf, configuration } = useStore();
  const saveHistory = configuration.sentHistory && account?.registered && !session.restricted;
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [confirmed, setConfirmed] = useState(false),
    [promotion, setPromotion] = useState(""),
    [refundReason, setRefundReason] = useState(""),
    [provider, setProvider] = useState<"stripe" | "paypal">(
      card.order?.provider ||
        (session.configuration.paymentProviders?.stripe === false &&
        session.configuration.paymentProviders?.paypal
          ? "paypal"
          : "stripe"),
    ),
    [refresh, setRefresh] = useState(0);
  async function act(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await fn();
      setRefresh((n) => n + 1);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  const providers = session.configuration.paymentProviders || {
    stripe: session.configuration.premiumReady,
    paypal: false,
  };
  const processorLocked =
    !!card.order?.provider &&
    ["creating", "open"].includes(card.order.attemptState || "");
  const selectedProvider = card.order?.amountMinor === 0 ? "stripe" : processorLocked ? card.order!.provider! : provider;
  async function quotePurchase() {
    const q = await directRequest<{ order: DirectOrder }>(
      `/cards/${card.id}/quote`,
      "POST",
      promotion.trim() ? { promotionCode: promotion.trim() } : {},
      session.csrfToken,
    );
    onCard({...card, order: q.order});
    return q.order;
  }
  async function checkout() {
    const order = !card.order || (promotion.trim() && !card.order.promotionCode) ? await quotePurchase() : card.order;
    const method = order.amountMinor === 0 ? "stripe" : selectedProvider;
    const r = await directRequest<{ url: string; order: DirectOrder }>(
      `/orders/${order.id}/checkout`,
      "POST",
      { provider: method },
      session.csrfToken,
    );
    window.location.assign(
      hostedCheckoutUrl(r.url, method, r.order.testMode),
    );
  }
  async function refreshOrder() {
    if (!card.order) return;
    const r = await directRequest<{ card: DirectCard }>(
      `/orders/${card.order.id}`,
    );
    onCard(r.card);
  }
  const premium = !!card.design.premiumEdition;
  const channel = card.deliveryChannel || "sms";
  const byEmail = channel === "email";
  return (
    <>
      <section className="direct-review-grid">
        <div className="direct-preview">
          <CardViewer design={card.design} artUrl={card.design.artId ? `/api/direct/cards/${card.id}/art` : undefined}
            sender={card.sender.name} recipient={card.recipient.name} sealed label="Preview as recipient" />
          <DesignCanvas
            face="front" still value={card.design}
            artUrl={
              card.design.artId ? `/api/direct/cards/${card.id}/art` : undefined
            }
          />
        </div>
        <div className="direct-panel">
          <p className="eyebrow">
            {card.status === "draft"
              ? "Ready when you are"
              : "Your private receipt"}
          </p>
          <h2>
            {card.status === "draft"
              ? "One last look."
              : card.status === "revoked"
                ? "Card access is turned off."
                : "A little happiness, on its way."}
          </h2>
          <dl className="direct-facts">
            <dt>From</dt>
            <dd>
              {card.sender.name}{card.sender.phone ? " · " + card.sender.phone : ""}
            </dd>
            <dt>Support email</dt>
            <dd>{card.sender.email}</dd>
            <dt>To</dt>
            <dd>
              {card.recipient.name} · {recipientAddress(card)}
            </dd>
            <dt>Card purchase</dt>
            <dd>
              {premium
                ? "Card · " +
                  money(
                    card.order?.amountMinor ??
                      session.configuration.premiumPriceMinor,
                  )
                : "Card · $0"}
            </dd>
            {card.order?.promotionCode && <><dt>Promotion</dt><dd>{card.order.promotionCode} · −{money((card.order.originalAmountMinor ?? card.order.amountMinor) - card.order.amountMinor)}</dd></>}
            {card.order && (
              <>
                <dt>Order status</dt>
                <dd>{card.order.amountMinor === 0 && card.order.entitled ? "Complimentary order completed" : card.order.status.replaceAll("_", " ")}</dd>
                <dt>Order reference</dt>
                <dd className="direct-identifier">{card.order.id}</dd>
              </>
            )}
          </dl>
          <p className="small">
            Gift money is completed separately in the selected service. Only the
            card price is charged by TheDigitalCardBox.
          </p>
          {premium && session.configuration.testMode !== false && (
            <p className="notice">
              Sandbox checkout. No real card charge is made.
            </p>
          )}
          {card.status === "draft" && (
            <>
              {premium && !processorLocked && !card.order?.promotionCode && !card.order?.entitled && <div className="purchase-panel">
                <label>Promotion code (optional)<input value={promotion} maxLength={40} onChange={event => setPromotion(event.target.value)} autoComplete="off" /></label>
                <button type="button" className="secondary" disabled={busy || !promotion.trim()} onClick={() => void act(async () => { await quotePurchase(); })}>Apply promotion</button>
              </div>}
              {premium && !card.order?.entitled && (
                <PaymentOptions
                  name="direct-checkout-provider"
                  methods={session.configuration.paymentMethods}
                  providers={providers}
                  selected={selectedProvider}
                  onChange={setProvider}
                  disabled={busy || processorLocked}
                  complimentary={card.order?.amountMinor === 0}
                />
              )}
              {card.order?.provider === "paypal" &&
                card.order.canCapture &&
                !card.order.entitled && (
                  <div>
                    <p>
                      PayPal approval does not complete this purchase. Complete
                      payment here, then use Send when your card is ready.
                    </p>
                    <button
                      className="primary full"
                      disabled={busy}
                      onClick={() =>
                        void act(async () => {
                          const result = await directRequest<{
                            card: DirectCard;
                          }>(
                            `/orders/${card.order!.id}/capture`,
                            "POST",
                            {},
                            session.csrfToken,
                          );
                          onCard(result.card);
                        })
                      }
                    >
                      Complete PayPal purchase
                    </button>
                  </div>
                )}
              {premium && !card.order?.entitled && (
                <button
                  className="primary full"
                  disabled={
                    busy ||
                    !session.configuration.premiumReady ||
                    !providers[selectedProvider] ||
                    (!!card.order &&
                      ["refunded", "disputed"].includes(card.order.status))
                  }
                  onClick={() => void act(checkout)}
                >
                  {selectedProvider === "paypal"
                    ? "Continue to PayPal checkout"
                    : "Continue to secure checkout"}
                </button>
              )}
              {premium && !session.configuration.premiumReady && (
                <p>
                  Card checkout is currently unavailable. Your design is saved.
                </p>
              )}
              {card.order && (
                <button
                  className="text-link"
                  disabled={busy}
                  onClick={() => void act(refreshOrder)}
                >
                  Check payment status
                </button>
              )}
              <label className="direct-check">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                />
                <span>
                  I have reviewed this card and the recipient’s {byEmail ? "email address" : "mobile number"}. {byEmail ? "Email" : "Text"} this one-time personal card now.
                  {saveHistory && " Add this card to my Sent Cards."}
                </span>
              </label>
              <button
                className="primary full"
                disabled={
                  busy ||
                  !confirmed ||
                  !verified(session, channel, card.sender.email) || !deliveryReady(session, channel) ||
                  (premium && !card.order?.entitled) ||
                  (!!card.gift && !card.giftReviewed)
                }
                onClick={() =>
                  void act(async () => {
                    const r = await directRequest<{ card: DirectCard }>(
                      `/cards/${card.id}/send`,
                      "POST",
                      { confirmed: true },
                      session.csrfToken,
                      saveHistory ? accountCsrf : null,
                    );
                    onCard(r.card);
                  })
                }
              >
                {busy ? "Please wait…" : byEmail ? "Email my card" : "Text my card"}
              </button>
            </>
          )}
          {card.status === "sent" && (
            <>
              <ul className="direct-delivery-status">
                {card.texts.map((t) => (
                  <li key={t.kind}>
                    {t.kind === "recipient"
                      ? byEmail ? "Recipient card email" : "Recipient card text"
                      : t.kind === "purchase"
                        ? "Purchase confirmation"
                        : "Sender receipt"}
                    : <strong>{t.state}</strong>
                    {t.errorCode && " · needs attention"}
                  </li>
                ))}
              </ul>
              <p>
                “Accepted” means the {byEmail ? "email" : "text"} provider accepted the message. It is
                delivered only when the provider confirms delivery.
              </p>
              <button
                className="secondary"
                disabled={busy}
                onClick={() =>
                  void act(async () => {
                    const r = await directRequest<{ card: DirectCard }>(
                      `/cards/${card.id}`,
                    );
                    onCard(r.card);
                  })
                }
              >
                Refresh delivery status
              </button>
              {card.cardPath && (
                <p>
                  {!byEmail && <><a
                    className="text-link"
                    href={
                      "sms:" +
                      card.recipient.phone +
                      "?body=" +
                      encodeURIComponent(
                        "I sent you a card: " + location.origin + card.cardPath,
                      )
                    }
                  >
                    Share this card from my own text app
                  </a>
                  {" · "}</>}
                  <a
                    className="text-link"
                    href={
                      "mailto:" + (byEmail ? encodeURIComponent(card.recipient.email || "") : "") + "?subject=" +
                      encodeURIComponent("A card from " + card.sender.name) +
                      "&body=" +
                      encodeURIComponent(
                        "Open your private card: " +
                          location.origin +
                          card.cardPath,
                      )
                    }
                  >
                    Share from my email app
                  </a>
                </p>
              )}
              <div className="direct-account-offer">
                {account?.registered ? (
                  <Link to={configuration.sentHistory ? "/workspace/account?section=sent" : "/workspace"} className="secondary">
                    {configuration.sentHistory ? "View Sent Cards" : "My Card Boxes"}
                  </Link>
                ) : (
                  <>
                    <h3>Keep celebrating.</h3>
                    <p>{configuration.sentHistory
                      ? "Create an account with the same email on this browser to keep this card in Sent Cards. Save your private receipt for later."
                      : "Your card is complete. Create an account for future celebrations whenever you’re ready."}</p>
                    <Link to="/auth/register" className="secondary">Create an account</Link>
                  </>
                )}
              </div>
            </>
          )}
          {card.order && card.order.amountMinor > 0 &&
            ["paid", "partially_refunded"].includes(card.order.status) && (
              <details className="direct-purchase-help">
                <summary>Get help with this card purchase</summary>
                <p>
                  Refunds cover only your card purchase. For help with a cash
                  gift, contact the service you used to send it.
                </p>
                <label htmlFor="direct-refund-reason">Reason for refund (optional)</label>
                <textarea
                  id="direct-refund-reason"
                  maxLength={500}
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                />
                <div className="buttons">
                  <button
                    className="secondary"
                    disabled={busy || !!card.refundRequestedAt}
                    onClick={() =>
                      void act(async () => {
                        const r = await directRequest<{ card: DirectCard }>(
                          `/cards/${card.id}/refund-request`,
                          "POST",
                          { reason: refundReason },
                          session.csrfToken,
                        );
                        onCard(r.card);
                      })
                    }
                  >
                    {card.refundRequestedAt
                      ? "Refund request received"
                      : "Request a refund"}
                  </button>
                  <Link to="/contact">Contact support</Link>
                </div>
              </details>
            )}
          <p>
            <Link to={card.receiptPath}>Open this private receipt</Link>
          </p>
          {card.status === "sent" && (
            <button
              className="text-link"
              disabled={busy}
              onClick={() => {
                if (
                  window.confirm(
                    "Turn off access to this card? Its recipient link will stop working.",
                  )
                )
                  void act(async () => {
                    const r = await directRequest<{ card: DirectCard }>(
                      `/cards/${card.id}/revoke`,
                      "POST",
                      {},
                      session.csrfToken,
                    );
                    onCard(r.card);
                  });
              }}
            >
              Turn off recipient access
            </button>
          )}
          {error && (
            <p role="alert" className="field-error">
              {error}
            </p>
          )}
        </div>
      </section>
      {card.status === "draft" && (
        <GiftReview card={card} csrf={session.csrfToken} onCard={onCard} />
      )}
      <DevTexts session={session} revision={refresh} channel={channel} />
    </>
  );
}
let receiptOpening: { token: string; promise: Promise<DirectSession> } | null =
  null;
function openReceipt(token: string) {
  if (receiptOpening?.token === token) return receiptOpening.promise;
  const promise = openSession()
    .then(() =>
      directRequest<DirectSession>(`/receipt/${token}/session`, "POST", {}),
    )
    .finally(() => {
      receiptOpening = null;
    });
  receiptOpening = { token, promise };
  return promise;
}
export function DirectSendPage({ receiptToken, initialDelivery }: { receiptToken?: string; initialDelivery?: DeliveryPreview }) {
  const { account, configuration } = useStore();
  const [session, setSession] = useState<DirectSession | null>(null),
    [card, setCard] = useState<DirectCard | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [design, setDesign] = useState<DesignDocument>(
      () =>
        designFromTemplateAddress("card", "Birthday") ||
        readDesignDraft("card") ||
        createDesign("card", "Birthday", "blank"),
    ),
    [senderName, setSenderName] = useState(""),
    [senderEmail, setSenderEmail] = useState(""),
    [suggestedRecipient, setSuggestedRecipient] = useState(() => {
      try {
        const name = sessionStorage.getItem("dcb-thank-you-name");
        return name?.slice(0, envelopeRecipientLimit) || "";
      } catch { return ""; }
    }),
    [recipientPhone, setRecipientPhone] = useState(initialDelivery?.phone ?? ""),
    [recipientEmail, setRecipientEmail] = useState(""),
    [channel, setChannel] = useState<DirectDeliveryChannel>("sms"),
    [addGift, setAddGift] = useState(!!initialDelivery?.amount),
    [service, setService] = useState<DirectServiceName>(initialDelivery?.service ?? "Cash App"),
    [manual, setManual] = useState(initialDelivery?.service === "PayPal"),
    [identifier, setIdentifier] = useState(""),
    [amount, setAmount] = useState(String(initialDelivery?.amount || 25)),
    [privacy, setPrivacy] = useState(false),
    [personal, setPersonal] = useState(false);
  useEffect(() => {
    try { sessionStorage.removeItem("dcb-thank-you-name"); } catch { /* No session storage is available. */ }
  }, []);
  const { editing, open, gallery } = useTemplateStep(new URLSearchParams(location.search).get("from") === "studio" && !!readDesignDraft("card"));
  const transferId = new URLSearchParams(location.search).get("from") === "studio"
    ? new URLSearchParams(location.search).get("draft") || undefined
    : undefined;
  const drafts = useCompositionDrafts("card", !receiptToken, transferId);
  const recipientName = design.envelope?.to ?? suggestedRecipient;
  function updateRecipientName(to: string) {
    const folded = foldCard(design);
    const next = { ...folded, envelope: { ...folded.envelope, to } };
    setDesign(next);
    drafts.save(next);
  }
  const [candidate, setCandidate] = useState<DesignDocument>();
  const [selectedDraft, setSelectedDraft] = useState("");
  const restoredId: string | undefined = history.state?.draftId || transferId;
  useEffect(() => {
    if (!editing || (restoredId && selectedDraft === restoredId)) return;
    const restored = restoredId && drafts.restore(restoredId);
    const transferred = restoredId && new URLSearchParams(location.search).get("from") === "studio" && readDesignDraft("card");
    const next = restored || transferred;
    if (next) {
      drafts.activate(next, restoredId);
      setSelectedDraft(restoredId || "");
      setDesign(next);
    } else {
      const template = designFromTemplateAddress("card", "Birthday");
      if (template && (template.edition || template.template) !== (design.edition || design.template)) setDesign(template);
    }
  }, [editing, restoredId, selectedDraft, drafts.records]);
  function openDesign(next: DesignDocument, id?: string) {
    const chosen = foldCard({ ...next, gif: undefined, premiumEdition: session?.configuration.paidCollection ? "gilded" : undefined });
    const key = drafts.activate(chosen, id);
    setSelectedDraft(key);
    setDesign(chosen);
    open(chosen.edition || chosen.template, key);
    setCandidate(undefined);
  }
  const [step, setStep] = useState<"design" | "details" | "verify">("design");
  const paidCollection = !!session?.configuration.paidCollection;
  // Free cards collect the sender address once, during email verification.
  const deliveryEmail = !paidCollection && channel === "email"
    ? session?.verifiedEmail ?? ""
    : senderEmail;
  const requestKey = useRef(crypto.randomUUID());
  useEffect(() => {
    let active = true;
    const load = async () => {
      const s = await (receiptToken
        ? openReceipt(receiptToken)
        : openSession());
      const order = new URLSearchParams(location.search).get("order");
      let c = receiptToken ? s.cards[0] : null;
      if (order)
        c = (await directRequest<{ card: DirectCard }>(`/orders/${order}`))
          .card;
      if (active) {
        setSession(s);
        setChannel(c?.deliveryChannel || (!s.configuration.smsReady && s.configuration.emailReady ? "email" : "sms"));
        setCard(c || null);
      }
    };
    void load().catch((e) => active && setError(errorText(e)));
    return () => {
      active = false;
    };
  }, [receiptToken]);
  function prepare(e: FormEvent) {
    e.preventDefault();
    if (paidCollection) {
      setError("");
      setStep("verify");
      window.scrollTo({ top: 0, behavior: "instant" });
    } else void saveDraft();
  }
  async function saveDraft() {
    if (!session || !verified(session, channel, deliveryEmail)) return;
    setBusy(true);
    setError("");
    try {
      if (!/^\d{1,5}(\.\d{1,2})?$/.test(amount) && addGift)
        throw Error("Enter a gift amount with at most two decimal places.");
      const parts = amount.split(".");
      const amountMinor =
        Number(parts[0]) * 100 + Number((parts[1] || "").padEnd(2, "0"));
      const gift: DirectGift | null = addGift
        ? {
            service,
            kind: manual || channel === "email" ? (service === "Zelle" ? "email" : "handle") : "phone",
            identifier: manual || channel === "email" ? identifier : recipientPhone,
            amountMinor,
          }
        : null;
      const result = await directRequest<{ card: DirectCard }>(
        "/cards",
        "POST",
        {
          requestKey: requestKey.current,
          sender: { name: senderName, email: deliveryEmail },
          recipient: channel === "email" ? { name: recipientName, email: recipientEmail } : { name: recipientName, phone: recipientPhone },
          deliveryChannel: channel,
          design,
          gift,
          privacyConsent: privacy,
          personalDelivery: personal,
        },
        session.csrfToken,
      );
      setCard(result.card);
      window.scrollTo({ top: 0, behavior: "instant" });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  function chooseDelivery(next: DirectDeliveryChannel) {
    setChannel(next);
    setManual(next === "email" || service === "PayPal");
    setIdentifier("");
    setPersonal(false);
    setPrivacy(false);
    setError("");
  }
  const deliveryOptions = session && (
    <fieldset className="direct-delivery-options">
      <legend>Deliver your card by</legend>
      <label>
        <input type="radio" name="delivery-channel" value="email" checked={channel === "email"}
          disabled={!session.configuration.emailReady} onChange={() => chooseDelivery("email")} />
        Email {!session.configuration.emailReady && "(unavailable)"}
      </label>
      <label>
        <input type="radio" name="delivery-channel" value="sms" checked={channel === "sms"}
          disabled={!session.configuration.smsReady} onChange={() => chooseDelivery("sms")} />
        Text message {!session.configuration.smsReady && "(unavailable)"}
      </label>
    </fieldset>
  );
  const composing = !!session && !card && step === "design" && editing;
  return (
    <div className={composing ? "direct-page is-composing" : "direct-page"}>
      {!composing && <><Heading title={card ? "Your Digital Card" : "Send a Digital Card"} />
      <p className="direct-intro">
        Email or text a private card for $2.99. No account needed.
        Texts go to US mobile numbers only.
      </p></>}
      {session &&
        !composing && !card &&
        ((!session.configuration.smsReady && !session.configuration.emailReady) || !session.configuration.available) && (
          <p role="status" className="delivery-availability">
            Card delivery is currently unavailable. You can design a card and
            save an editable copy below.
          </p>
        )}
      {composing && <h1 className="composer-step">Send a Digital Card · Personalize</h1>}
      {session && !composing && paidCollection && (
        <p className="audit-phone direct-phone-step">Step {card ? 4 : step === "verify" ? 3 : step === "details" ? 2 : 1} of 4 · {card ? "Pay & send" : step === "verify" ? "Review & verify" : step === "details" ? "Details" : editing ? "Personalize" : "Choose a design"}</p>
      )}
      {session && !composing && (
        <ol className={paidCollection ? "direct-stepper audit-desktop" : "direct-stepper"} aria-label="Send a Digital Card steps">
          <li aria-current={!card && step === "design" ? "step" : undefined}>
            1 · {editing ? "Personalize" : "Choose a design"}
          </li>
          <li aria-current={!card && step === "details" ? "step" : undefined}>
            2 · Details
          </li>
          {paidCollection && <li aria-current={!card && step === "verify" ? "step" : undefined}>3 · Review & verify</li>}
          <li aria-current={card ? "step" : undefined}>{paidCollection ? "4 · Pay & send" : "3 · Review & send"}</li>
        </ol>
      )}
      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
      {!session && !error && <p role="status">Opening your card composer…</p>}
      {session && (
        <>
          {!card && !paidCollection && step === "details" && deliveryOptions}
          {(card || (!paidCollection && step === "details")) &&
            (!card || card.status === "draft") && (
              <VerifySender
                key={card?.id || channel}
                session={session}
                onVerified={setSession}
                initialPhone={card?.sender.phone}
                initialEmail={card?.sender.email}
                channel={card?.deliveryChannel || channel}
              />
            )}{" "}
          {card ? (
            <>
              <SendReview card={card} session={session} onCard={next => {
                setCard(next);
                if (next.status === "sent" && selectedDraft) void drafts.remove(selectedDraft).catch(() => {});
              }} />
              <p>
                <button
                  className="text-link"
                  disabled={busy}
                  onClick={() => {
                    if (
                      card.order &&
                      !window.confirm(
                        "Keep this purchase on its receipt and start a separate card?",
                      )
                    )
                      return;
                    setBusy(true);
                    void (async () => {
                      if (session.restricted)
                        setSession(
                          await directRequest<DirectSession>(
                            "/session/new",
                            "POST",
                            {},
                            session.csrfToken,
                          ),
                        );
                      setCard(null);
                      setStep("design");
                      setDesign(
                        createDesign("card", "Birthday", "blank"),
                      );
                      setSuggestedRecipient("");
                      setRecipientPhone("");
                      setRecipientEmail("");
                      setAddGift(false);
                      setManual(false);
                      setIdentifier("");
                      setPersonal(false);
                      setPrivacy(false);
                      requestKey.current = crypto.randomUUID();
                      if (receiptToken) go("/send");
                      else history.replaceState({}, "", "/send");
                      window.scrollTo({ top: 0, behavior: "instant" });
                    })()
                      .catch((e) => setError(errorText(e)))
                      .finally(() => setBusy(false));
                  }}
                >
                  Start another card
                </button>
              </p>
            </>
          ) : step === "verify" ? (
            <section className="direct-panel">
              <h2>Review your card</h2>
              <div className="direct-stage-grid">
                <div className="direct-review-summary">
                  <p>For <strong>{recipientName}</strong> at {channel === "email" ? recipientEmail : formatUsPhone(recipientPhone)}.</p>
                  <p><strong>{money(session.configuration.premiumPriceMinor)}</strong> per card.</p>
                  {addGift && <p>Optional gift via {service} stays separate.</p>}
                  <button type="button" className="text-link direct-step-link" onClick={() => setStep("details")}>Edit delivery details</button>
                </div>
                <div className="direct-review-card">
                  <DesignCanvas value={design} face="front" still artUrl={designArtworkUrl(design)} />
                  <CardViewer design={design} artUrl={designArtworkUrl(design)} sender={senderName}
                    recipient={recipientName} sealed label="Preview card" />
                </div>
                <div className="direct-review-verify">
                  <VerifySender key={channel} session={session} onVerified={setSession} channel={channel} initialEmail={senderEmail} />
                  {verified(session, channel, deliveryEmail) && (
                    <button type="button" className="primary" disabled={busy} onClick={() => void saveDraft()}>
                      {busy ? "Saving your card…" : "Continue to checkout"}
                    </button>
                  )}
                </div>
              </div>
            </section>
          ) : (
            <form onSubmit={prepare}>
              {step === "design" && (
                <section className="direct-panel">
                  {!editing ? (
                    <>
                    <DraftsRow library={drafts} onResume={row => openDesign(row.design, row.id)} />
                    {candidate && <NewCardDialog onKeep={() => {
                      setCandidate(undefined);
                      open(design.edition || design.template, selectedDraft || undefined);
                    }} onStart={() => openDesign(candidate)} />}
                    <TemplateGallery value={design} onChoose={next => {
                      if (drafts.unsaved) setCandidate(next);
                      else openDesign(next);
                    }} />
                    </>
                  ) : (
                    <>
                      <DraftConflict library={drafts} onResume={openDesign} />
                      <DesignEditor
                        value={design}
                        sender={senderName}
                        recipient={recipientName}
                        onTemplates={gallery}
                        draftStatus={drafts.status}
                        onChange={next => { setDesign(next); drafts.save(next); }}
                        artUrl={designArtworkUrl(design)}
                        allowGif={false}
                        nextAction={<button type="button" className="primary"
                          disabled={(!session.configuration.smsReady && !session.configuration.emailReady) || !session.configuration.available}
                          onClick={() => {
                            setStep("details");
                            window.scrollTo({ top: 0, behavior: "instant" });
                          }}><span className="studio-action-label">Continue</span></button>}
                      />
                    </>
                  )}
                </section>
              )}
              {step === "details" && (
                <div className="direct-details"><div>
                  <p>
                    <button
                      type="button"
                      className="text-link direct-step-link"
                      onClick={() => setStep("design")}
                    >
                      ← Back to card design
                    </button>
                  </p>
                  <section className="direct-panel">
                    <h2>Address your card</h2>
                    {paidCollection && deliveryOptions}
                    <div className="direct-form-row">
                      <div>
                        <label htmlFor="direct-sender-name">
                          Your full name
                        </label>
                        <input
                          id="direct-sender-name"
                          autoComplete="name"
                          required
                          maxLength={textLimits.sender}
                          aria-describedby="direct-sender-name-limit"
                          value={senderName}
                          onChange={(e) => setSenderName(e.target.value)}
                        />
                        <FieldLimit id="direct-sender-name-limit" value={senderName} limit={textLimits.sender} />
                      </div>
                      {(paidCollection || channel === "sms") && <div>
                        <label htmlFor="direct-sender-email">
                          {channel === "email" ? "Your email address" : "Your email for customer support"}
                        </label>
                        <input
                          id="direct-sender-email"
                          type="email"
                          autoComplete="email"
                          required
                          maxLength={254}
                          value={senderEmail}
                          onChange={(e) => setSenderEmail(e.target.value)}
                        />
                        <p className="small">
                          Used for purchase records and support. {channel === "email" ? "We’ll email you a verification code and receipt." : "Card delivery and updates arrive by text."}
                          {configuration.sentHistory && !account?.registered &&
                            " Sign up with this email on this browser to see this card in Sent Cards. Keep your private receipt for later."}
                        </p>
                      </div>}
                    </div>
                    <div className="direct-form-row">
                      <div>
                        <label htmlFor="direct-recipient-name">
                          Recipient’s name
                        </label>
                        <input
                          id="direct-recipient-name"
                          required
                          maxLength={envelopeRecipientLimit}
                          aria-describedby="direct-recipient-name-limit"
                          value={recipientName}
                          onChange={(e) => updateRecipientName(e.target.value)}
                        />
                        <FieldLimit id="direct-recipient-name-limit" value={recipientName} limit={envelopeRecipientLimit} />
                      </div>
                      <div>
                        {channel === "email" ? <><label htmlFor="direct-recipient-email">Recipient’s email address</label>
                        <input id="direct-recipient-email" type="email" required maxLength={254} value={recipientEmail} onChange={e => { setRecipientEmail(e.target.value); setPersonal(false); }} />
                        </> : <><label htmlFor="direct-recipient-phone">
                          Recipient’s US mobile number
                        </label>
                        <input
                          id="direct-recipient-phone"
                          type="tel"
                          required
                          value={recipientPhone}
                          onChange={(e) => { setRecipientPhone(e.target.value); setPersonal(false); }}
                          placeholder="(212) 555-0124"
                        /></>}
                      </div>
                    </div>
                  </section>
                  <section className="direct-panel">
                    <h2>Add an optional gift</h2>
                    <label className="direct-check">
                      <input
                        type="checkbox"
                        checked={addGift}
                        onChange={(e) => setAddGift(e.target.checked)}
                      />
                      <span>Include instructions for a cash gift.</span>
                    </label>
                    {addGift && (
                      <>
                        <div className="direct-form-row">
                          <div>
                            <label htmlFor="direct-gift-service">
                              Gift service
                            </label>
                            <select
                              id="direct-gift-service"
                              value={service}
                              onChange={(e) => {
                                setService(e.target.value as DirectServiceName);
                                setManual(e.target.value === "PayPal");
                                setIdentifier("");
                              }}
                            >
                              {paymentServices.map(
                                (v) => (
                                  <option key={v}>{v}</option>
                                ),
                              )}
                            </select>
                          </div>
                          <div>
                            <label htmlFor="direct-gift-amount">
                              Intended gift amount (USD)
                            </label>
                            <input
                              id="direct-gift-amount"
                              inputMode="decimal"
                              required
                              value={amount}
                              onChange={(e) => setAmount(e.target.value)}
                            />
                          </div>
                        </div>
                        {service !== "PayPal" && channel === "sms" && (
                          <label>Find the gift recipient by
                            <select value={manual ? "other" : "mobile"} onChange={e => setManual(e.target.value === "other")}>
                              <option value="mobile">Their mobile number</option>
                              <option value="other">{service === "Cash App" ? "$Cashtag" : service === "Venmo" ? "Venmo username" : "Enrolled email"}</option>
                            </select>
                          </label>
                        )}
                        {manual || channel === "email" ? (
                          <>
                            <label htmlFor="direct-gift-identifier">
                              {service === "PayPal"
                                ? "PayPal.Me handle"
                                : service === "Zelle"
                                  ? "Enrolled Zelle email"
                                  : service === "Cash App"
                                    ? "$Cashtag"
                                    : "Venmo username"}
                            </label>
                            <input
                              id="direct-gift-identifier"
                              required
                              value={identifier}
                              onChange={(e) => setIdentifier(e.target.value)}
                            />
                          </>
                        ) : (
                          <p>Check the recipient’s mobile number in {service} before continuing.</p>
                        )}
                        <p className="small">
                          Complete the transfer in the payment or banking app.
                          No gift money is collected by TheDigitalCardBox, and
                          we cannot verify or refund that transfer.
                        </p>
                      </>
                    )}
                  </section>
                  <section className="direct-panel">
                    {paidCollection ? (
                      <label className="direct-check">
                        <input type="checkbox" required checked={personal && privacy}
                          onChange={e => { setPersonal(e.target.checked); setPrivacy(e.target.checked); }} />
                        <span>I checked their {channel === "email" ? "email address" : "number"} and have permission to send this digital card. I agree to the{" "}
                          <Link to="/terms">Terms</Link> and <Link to="/privacy">Privacy notice</Link>.
                        </span>
                      </label>
                    ) : <>
                    <label className="direct-check">
                      <input
                        type="checkbox"
                        required
                        checked={personal}
                        onChange={(e) => setPersonal(e.target.checked)}
                      />
                      <span>
                        This is a one-time digital card for someone I know. I
                        have checked their {channel === "email" ? "email address" : "mobile number"}.
                      </span>
                    </label>
                    <label className="direct-check">
                      <input
                        type="checkbox"
                        required
                        checked={privacy}
                        onChange={(e) => setPrivacy(e.target.checked)}
                      />
                      <span>
                        I agree to the <Link to="/terms">Terms</Link> and{" "}
                        <Link to="/privacy">Privacy notice</Link>. Store my
                        sender contact and purchase details for delivery,
                        receipts and customer support.
                      </span>
                    </label>
                    </>}
                    <p>
                      Card price:{" "}
                      <strong>
                        {money(
                          session.configuration.paidCollection ||
                            design.premiumEdition
                            ? session.configuration.premiumPriceMinor
                            : 0,
                        )}
                      </strong>
                      . Optional gift money is separate.
                    </p>
                    <button
                      className="primary"
                      disabled={
                        busy ||
                        (!paidCollection && !verified(session, channel, deliveryEmail)) ||
                        !session.configuration.available
                      }
                    >
                      {busy
                        ? "Saving your private card…"
                        : paidCollection ? "Review my card" : "Review my card & delivery"}
                    </button>
                    {!paidCollection && <p className="small">
                      Your card is saved privately. You choose when to send it.
                    </p>}
                  </section>
                  {verified(session, channel, deliveryEmail) && <DevTexts session={session} channel={channel} />}
                </div>
                <aside className="audit-desktop direct-details-preview" aria-label="Card preview and total">
                  <DesignCanvas value={design} face="front" still artUrl={designArtworkUrl(design)} />
                  <CardViewer design={design} artUrl={designArtworkUrl(design)} sender={senderName}
                    recipient={recipientName} sealed label="Preview card" />
                  <p>Card total <strong>{money(paidCollection || design.premiumEdition ? session.configuration.premiumPriceMinor : 0)}</strong></p>
                </aside></div>
              )}
            </form>
          )}
        </>
      )}
    </div>
  );
}
export function DirectRecipient({ token, organizer }: { token: string; organizer: boolean }) {
  type Received = ReceivedCard & { actionToken: string };
  const [card, setCard] = useState<Received | null>(null),
    [error, setError] = useState(""),
    [stopped, setStopped] = useState(false);
  useEffect(() => {
    let active = true;
    void directRequest<Received>("/received/" + encodeURIComponent(token))
      .then((c) => active && setCard(c))
      .catch((e) => active && setError(errorText(e)));
    return () => {
      active = false;
    };
  }, [token]);
  if (error || !card) return <div className="direct-received received-view">
    <div className="received-heading"><HomeLink /></div>
    <div className="received-body">
      {error ? <><h1>This private card is unavailable.</h1><p role="alert">{error}</p></>
        : <p role="status">Opening your private card…</p>}
    </div>
  </div>;
  if (organizer) return <VaultOrganizer received={card} />;
  return <ReceivedView card={card} vault={location.pathname + "?view=vault"}>
    {card.company && (card.company.acknowledged ? <p role="status">Read receipt shared.</p> :
      <button className="secondary" onClick={async()=>{
        try{
          await directRequest("/received/"+encodeURIComponent(token)+"/acknowledge","POST",{actionToken:card.actionToken});
          setCard({...card,company:{...card.company!,acknowledged:true}});
        }catch{window.alert("Could not share a read receipt. Please try again.");}
      }}>Let {card.company.name} know I opened this card</button>)}
    <details>
      <summary>{card.deliveryChannel === "email" ? "Email preferences" : "Text-message preferences"}</summary>
      <p>
        This card notification does not subscribe you to marketing or
        recurring messages.
      </p>
      <button
        className="text-link"
        disabled={stopped}
        onClick={() =>
          void directRequest(`/received/${token}/opt-out`, "POST", {
            actionToken: card.actionToken,
          })
            .then(() => setStopped(true))
            .catch((e) => setError(errorText(e)))
        }
      >
        {stopped
          ? card.deliveryChannel === "email" ? "Future card emails stopped" : "Future card texts stopped"
          : card.deliveryChannel === "email" ? "Stop future card emails to my address" : "Stop future card texts to my number"}
      </button>
    </details>
  </ReceivedView>;
}

export function SampleRecipient() {
  const { catalog, catalogStatus, retry } = usePublishedCatalog();
  if (catalogStatus === "loading") return <p role="status">Loading sample card…</p>;
  if (catalogStatus === "failed") return <button type="button" onClick={retry}>Retry loading sample card</button>;
  return <ReceivedView card={exampleRecipient(catalog.editions)} vault="/card-boxes" sample />;
}

function ReceivedView({ card, vault, sample, children }: {
  card: ReceivedCard; vault: string; sample?: boolean; children?: ReactNode;
}) {
  return <div className="direct-received received-view">
    <div className="received-heading">
      <HomeLink />
      <Link to={vault}><Icon name="inventory_2" />Open Card Box</Link>
    </div>
    <div className="received-body">
      {card.company && <p style={{display:"flex",alignItems:"center",justifyContent:"center",gap:"1rem",overflowWrap:"anywhere"}}>
        {card.company.logo && <img src={card.company.logo} style={{maxWidth:"35%",maxHeight:"4rem"}} alt=""/>}
        <strong>{card.company.name}</strong>
      </p>}
      <RecipientCard {...card} mode={sample ? "sample" : "received"} />
      <section className="received-reply">
        <h2>Send a thank you to {card.senderName}</h2>
        <Link to={vault} className="secondary">View in Card Box →</Link>
        <Link to="/send" className="primary"><Icon name="send" />Send a Digital Card</Link>
      </section>
      {children}
    </div>
  </div>;
}

async function directAdminRequest<T>(path: string, init: RequestInit = {}) {
  const session = await request<{ csrfToken: string }>("/api/session");
  return request<T>(path, init, session.csrfToken);
}
export function DirectCardsAdmin() {
  const [query, setQuery] = useState("");
  const [settings, setSettings] = useState<{
    cardsEnabled: boolean;
    smsEnabled: boolean;
  } | null>(null);
  const [orders, setOrders] = useState<
      {
        id: string;
        cardId: string;
        status: string;
        amountMinor: number;
        createdAt: string;
        refundRequestedAt: string | null;
      }[]
    >([]),
    [detail, setDetail] = useState<{
      order: DirectOrder;
      sender: { name: string; email: string; phone: string };
      recipient: { name: string; phone: string };
      customerId: string;
      paymentIntentId: string;
      refundReason: string;
    } | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const load = () =>
    directAdminRequest<{ orders: typeof orders }>("/api/admin/direct-cards")
      .then((v) => setOrders(v.orders))
      .catch((e) => setError(errorText(e)));
  useEffect(() => {
    void load();
    void directAdminRequest<{ cardsEnabled: boolean; smsEnabled: boolean }>(
      "/api/admin/direct-cards/settings",
    )
      .then(setSettings)
      .catch((e) => setError(errorText(e)));
  }, []);
  return (
    <section className="direct-panel">
      <CartSupport admin={directAdminRequest}/>
      <h2>Standalone card purchases</h2>
      <p>
        Private customer details and refunds require recent operator
        authentication. Gift transfers are handled by the external service.
      </p>
      {settings && (
        <fieldset>
          <legend>Standalone feature controls</legend>
          {(["cardsEnabled", "smsEnabled"] as const).map((key) => (
            <label className="direct-check" key={key}>
              <input
                type="checkbox"
                checked={settings[key]}
                onChange={(e) => {
                  const next = { ...settings, [key]: e.target.checked };
                  void directAdminRequest<typeof next>(
                    "/api/admin/direct-cards/settings",
                    { method: "PATCH", body: JSON.stringify(next) },
                  )
                    .then(setSettings)
                    .catch((e) => setError(errorText(e)));
                }}
              />
              <span>
                {key === "cardsEnabled"
                  ? "Allow new standalone cards"
                  : "Allow outgoing card texts"}
              </span>
            </label>
          ))}
        </fieldset>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void directAdminRequest<{ orders: typeof orders }>(
            "/api/admin/direct-cards/search",
            { method: "POST", body: JSON.stringify({ contact: query }) },
          )
            .then((v) => setOrders(v.orders))
            .catch((e) => setError(errorText(e)));
        }}
      >
        <label htmlFor="direct-support-search">
          Order reference, sender email or phone
        </label>
        <input
          id="direct-support-search"
          type="search"
          value={query}
          maxLength={254}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button className="secondary">Find purchase</button>
      </form>
      {error && <p role="alert">{error}</p>}
      {orders.length === 0 && <p>No standalone premium-card orders yet.</p>}
      {orders.map((o) => (
        <article className="direct-admin-order" key={o.id}>
          <strong>{o.id}</strong>
          <p>
            {money(o.amountMinor)} · {o.status}{" "}
            {o.refundRequestedAt ? "· Refund requested" : ""}
          </p>
          <button
            className="secondary"
            onClick={() =>
              void directAdminRequest<NonNullable<typeof detail>>(
                "/api/admin/direct-cards/" + o.id,
              )
                .then((v) => setDetail(v))
                .catch((e) => setError(errorText(e)))
            }
          >
            View customer & purchase
          </button>
        </article>
      ))}
      {detail && (
        <section aria-label="Purchase support details">
          <h3>Customer and refund details</h3>
          <dl className="direct-facts">
            <dt>Name</dt>
            <dd>{detail.sender.name}</dd>
            <dt>Email</dt>
            <dd>{detail.sender.email}</dd>
            <dt>Verified phone</dt>
            <dd>{detail.sender.phone}</dd>
            <dt>Order</dt>
            <dd>{detail.order.id}</dd>
            <dt>Checkout customer</dt>
            <dd>
              {detail.order.provider === "paypal"
                ? "PayPal purchase"
                : detail.customerId || "Pending checkout"}
            </dd>
            <dt>Payment</dt>
            <dd>{detail.paymentIntentId || "Not settled"}</dd>
            <dt>Support directAdminRequest</dt>
            <dd>{detail.refundReason || "None"}</dd>
          </dl>
          <button
            disabled={
              busy ||
              !["paid", "partially_refunded"].includes(detail.order.status)
            }
            className="secondary"
            onClick={() => {
              if (
                window.confirm(
                  "Refund the remaining premium-card charge to its original payment method?",
                )
              ) {
                setBusy(true);
                void directAdminRequest<{ order: DirectOrder }>(
                  "/api/admin/direct-cards/" + detail.order.id + "/refund",
                  { method: "POST", body: JSON.stringify({}) },
                )
                  .then((v) => {
                    setDetail({ ...detail, order: v.order });
                    void load();
                  })
                  .catch((e) => setError(errorText(e)))
                  .finally(() => setBusy(false));
              }
            }}
          >
            Refund premium-card charge
          </button>
        </section>
      )}
    </section>
  );
}
