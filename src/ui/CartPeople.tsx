import {fillNote} from "../modules/contacts/personalize";
import { useRef, useState } from "react";
import {
  RecipientPicker,
  recipientError,
  type Recipient,
} from "./RecipientPicker";
import { useStore } from "./state";
import { cartPrice } from "../modules/billing/cart-pricing";
import { cardDesignWithNote } from "../modules/design/contracts";
import { type DirectGift } from "../modules/direct/contracts";
import { CartSummary, CartBar, money } from "./CartSummary";
import { type Store, type Cart, type Line, wire } from "./useCart";
import { go, Link } from "./shared";
import { DesignCanvas, designArtworkUrl } from "./DesignEditor";

export function People({ line, store }: { line: Line; store: Store }) {
  const { cart, busy, call, run, update, setError } = store;
  const { configuration } = useStore();
  const [people, set] = useState(line.recipients),
    [saving, pending] = useState(false);
  const [note, setNote] = useState(line.note),
    [fallback, setFallback] = useState(line.fallback);
  const [gift, include] = useState(!!line.gift || !!history.state?.giftAmount);
  const [amount, setAmount] = useState(
    String(
      line.gift ? line.gift.amountMinor / 100 : history.state?.giftAmount || 25,
    ),
  );
  const [service, select] = useState<DirectGift["service"]>(
    line.gift?.service || history.state?.service || "Cash App",
  );
  const [identifier, change] = useState(
    line.gift?.kind === "phone" ? "" : line.gift?.identifier || "",
  );
  const [review, confirm] = useState(false);
  const [senderName, setSenderName] = useState(
    cart.campaign?.senderName || cart.campaign?.company || cart.sender?.name || "",
  );
  const savedSender = useRef(cart.campaign?.senderName || "");
  const message = useRef<HTMLTextAreaElement>(null),
    version = useRef(line.revision),
    serial = useRef(Promise.resolve());
  const other = cart.lines.filter((l) => l.id !== line.id);
  const count = other
    .filter((l) => l.kind === "card")
    .reduce((n, l) => n + l.recipients.length, 0);
  const price = cartPrice(
    count + people.length,
    cart.unitMinor,
    undefined,
    configuration.bulkDiscount
      ? { ...configuration.bulkDiscount, id: "" }
      : undefined,
  );
  if (
    [...people, ...other.flatMap((l) => l.recipients)].some(
      (p) => p.channel === "sms",
    )
  )
    price.nextStep = null;
  const multi = people.length > 1;
  const phone = people[0]?.phone;
  const auto = !!phone && !identifier && service !== "PayPal";
  const disabled =
    busy ||
    !people.length ||
    !note.trim() ||
    !fallback.trim() ||
    (!!cart.campaign && (!senderName.trim() || senderName.trim().length > 40)) ||
    (!!cart.campaign && people.some(p=>p.channel!=="email")) ||
    people.some((p) => recipientError(p, true)) ||
    (gift && (!review || multi || (!auto && !identifier)));
  const endpoint = "/lines/" + line.id;
  function persist(work: () => Promise<void>) {
    pending(true);
    setError("");
    const task = (serial.current = serial.current
      .then(work)
      .catch((e) => setError(e.message)));
    void task.then(() => {
      if (task === serial.current) pending(false);
    });
  }
  function savePeople(list: Recipient[]) {
    set(list);
    confirm(false);
    const recipients = list.filter((p) => !recipientError(p, true)).map(wire);
    persist(async () => {
      const c = await call<Cart>(
        endpoint + "/recipients",
        {
          revision: version.current,
          recipients,
          requestKey: crypto.randomUUID(),
        },
        "PATCH",
      );
      version.current = c.lines.find((l) => l.id === line.id)!.revision;
      update(c);
    });
  }
  async function patch(data: object) {
    const saved = await call<Line>(
      endpoint,
      { ...data, revision: version.current },
      "PATCH",
    );
    version.current = saved.revision;
  }
  async function saveSender() {
    if (!cart.campaign || !cart.prepaid || savedSender.current === senderName.trim()) return;
    const result = await call<{ senderName: string }>("/campaign-sender", {
      senderName, previous: savedSender.current, orderId: cart.prepaid.id,
    });
    savedSender.current = result.senderName;
  }
  function saveNote() {
    if (fallback.trim() && note.trim())
      persist(() =>
        patch({ design: cardDesignWithNote(line.design, note), fallback }),
      );
  }
  function next(path: string) {
    void run(async () => {
      await serial.current;
      await saveSender();
      if (gift && (!/^\d+(\.\d{1,2})?$/.test(amount) || !review))
        throw Error("Review the gift amount and recipient.");
      const c = await call<Cart>(
        endpoint + "/recipients",
        {
          revision: version.current,
          recipients: people.map(wire),
          requestKey: crypto.randomUUID(),
        },
        "PATCH",
      );
      version.current = c.lines.find((l) => l.id === line.id)!.revision;
      await patch({
        design: cardDesignWithNote(line.design, note),
        fallback,
        gift: gift
          ? {
              amountMinor: Math.round(Number(amount) * 100),
              service,
              identifier: auto ? phone : identifier,
              kind: auto ? "phone" : service === "Zelle" ? "email" : "handle",
            }
          : null,
      });
      if (gift) await patch({ reviewGift: true });
      go(path);
    });
  }
  const advance = () =>
    next(
      other.length || (cart.prepaid && people.length !== cart.prepaid.quantity)
        ? "/cart"
        : "/cart/check",
    );
  const action =
    other.length || (cart.prepaid && people.length !== cart.prepaid.quantity)
      ? "View cart"
      : "Check everything";
  return (
    <>
      <div className="bulk-layout">
        <div className="bulk-stack">
          {saving && (
            <span className="sr-only" role="status">
              Saving changes…
            </span>
          )}
          {store.session.configuration.testEmailOnly&&<p>Use fictional recipient emails ending in .test for this walkthrough.</p>}
          {cart.campaign&&<p role="status">Use one unique email per person. Text messages are unavailable for campaigns.</p>}
          <RecipientPicker
            campaign={!!cart.campaign}
            people={people}
            onChange={savePeople}
            limit={Math.max(0, (cart.prepaid?.quantity ?? 100) - count)}
            card
          />
          <section className="direct-panel bulk-fields">
            <div className="bulk-line">
              <div className="cart-thumb">
                <DesignCanvas
                  value={line.design}
                  face="front"
                  still
                  artUrl={designArtworkUrl(line.design)}
                />
              </div>
              <Link className="text-link" to={"/send?line=" + line.id}>
                Edit card
              </Link>
            </div>
            {cart.campaign&&<><h2>Personalize &amp; send</h2>
              <p>{people.length} recipients loaded</p>
              <label>
                From (sender name)
                <input
                  maxLength={40}
                  required
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  onBlur={() => persist(saveSender)}
                />
              </label>
              <small>This name appears on every card in the order. The receipt stays with the buyer.</small>
            </>}
            <label>
              Message
              <textarea
                rows={4}
                ref={message}
                maxLength={600}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                onBlur={saveNote}
              />
            </label>
            <button
              className="secondary"
              type="button"
              onClick={() => {
                const el = message.current!;
                const pos = el.selectionStart;
                const next =
                  note.slice(0, pos) +
                  "{{first_name}}" +
                  note.slice(el.selectionEnd);
                if (next.length <= 600) setNote(next);
                el.focus();
                requestAnimationFrame(() =>
                  el.setSelectionRange(pos + 14, pos + 14),
                );
              }}
            >
              Insert first name
            </button>
            {cart.campaign&&<aside className="corp-total corp-preview" aria-label="Recipient preview">
              <b>Recipient preview · {people[0]?.firstName || "Maya (sample)"}</b>
              <p>{fillNote(people[0]?.note || note,people[0] || {firstName:"Maya"},fallback)}</p>
              <strong>— {senderName.trim()}</strong>
            </aside>}
            <label>
              Stand-in word for a missing name
              <input
                maxLength={32}
                value={fallback}
                onChange={(e) => setFallback(e.target.value)}
                onBlur={saveNote}
              />
            </label>
            <label className="direct-check">
              <input
                type="checkbox"
                disabled={multi && !gift}
                checked={gift}
                onChange={(e) => {
                  include(e.target.checked);
                  confirm(false);
                }}
              />
              Add a separate cash gift for one person
            </label>
            {gift && (
              <>
                <p>
                  Gift activity happens outside DigitalCardBox. The card total
                  excludes this amount. We can’t verify a transfer.
                </p>
                <label>
                  Service
                  <select
                    value={service}
                    onChange={(e) => {
                      select(e.target.value as DirectGift["service"]);
                      confirm(false);
                    }}
                  >
                    {["Cash App", "Venmo", "Zelle", "PayPal"].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Gift amount in dollars
                  <input
                    inputMode="decimal"
                    value={amount}
                    onChange={(e) => {
                      setAmount(e.target.value);
                      confirm(false);
                    }}
                  />
                </label>
                <label>
                  {service === "Zelle" ? "Enrolled email" : "Payment handle"}
                  {phone && service !== "PayPal"
                    ? " (leave blank to use their number)"
                    : ""}
                  <input
                    value={identifier}
                    onChange={(e) => {
                      change(e.target.value);
                      confirm(false);
                    }}
                  />
                </label>
                <label className="direct-check">
                  <input
                    type="checkbox"
                    checked={review}
                    disabled={people.length !== 1}
                    onChange={(e) => confirm(e.target.checked)}
                  />
                  I checked {money(Math.round(Number(amount) * 100))} via{" "}
                  {service} for {people[0]?.name} at {auto ? phone : identifier}
                  .
                </label>
                {multi && (
                  <p role="alert">Choose just one person for a gift.</p>
                )}
              </>
            )}
          </section>
        </div>
        <aside className="direct-panel bulk-fields bulk-aside">
          {cart.prepaid ? (
            <p role="status">
              {count + people.length} of {cart.prepaid.quantity} purchased cards
              assigned. No further payment is needed.
            </p>
          ) : (
            <CartSummary price={price} />
          )}
          <button
            type="button"
            className="primary bulk-cta"
            disabled={disabled}
            onClick={advance}
          >
            {action}
          </button>
          <button
            type="button"
            className="secondary"
            disabled={
              disabled ||
              (!!cart.prepaid && cart.lines.length >= cart.prepaid.quantity)
            }
            onClick={() => next("/send")}
          >
            Add another card
          </button>
          <Link className="text-link" to="/cart">
            Back to cart
          </Link>
        </aside>
      </div>
      {!cart.prepaid && (
        <CartBar
          price={price}
          action={action}
          disabled={disabled}
          click={advance}
        />
      )}
    </>
  );
}
