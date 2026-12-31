import {CampaignReport} from "./CampaignReport";
import { SavePeople } from "./ContactForm";
import { useEffect, useState } from "react";
import { permissions } from "../modules/contacts/consent";
import { directRequest } from "./directRequest";
import type { Order } from "./useCart";
import { money } from "./CartSummary";
import { Link } from "./shared";
import "./direct-cards.css";
import "./recipient-picker.css";
import "./cart.css";
export type OrderItem = {
  id: string;
  name: string;
  channel: "sms" | "email";
  email: string;
  phone: string;
  acknowledgedAt?:string;
  paidMinor: number;
  refundDue: boolean;
  resends: number;
  path?: string;
  state: string;
};
export type Receipt = { campaign?:import("../modules/billing/corporate").Campaign;order: Order; items: OrderItem[] };
const states: Record<string, string> = {
  pending: "Queued for automatic delivery",
  waiting: "Waiting for payment",
  sending: "Sending",
  accepted: "Sent",
  delivered: "Delivered",
  failed: "Didn’t arrive",
  uncertain: "Checking",
  suppressed: "Not sent. This person opted out.",
  not_sent: "Not sent",
  refunded: "Access revoked",
};
type Access = { id: string; csrfToken: string };
export default function OrderStatus({ token }: { token: string }) {
  const [session, open] = useState<Access>(),
    [data, set] = useState<Receipt>(),
    [error, report] = useState(""),
    [message, notify] = useState(""),
    [busy, pending] = useState(false);
  const [edit, fix] = useState<OrderItem>(),
    [channel, choose] = useState("email"),
    [address, change] = useState(""),
    [consent, agree] = useState(false);
  async function refresh(s: Access) {
    try {
      set(await directRequest<Receipt>("/cart-orders/" + s.id));
      report("");
    } catch (e) {
      report((e as Error).message);
    }
  }
  useEffect(() => {
    let active = true;
    void directRequest<Access>("/order/" + token + "/session", "POST", {})
      .then((s) => {
        if (active) {
          open(s);
          void refresh(s);
        }
      })
      .catch((e) => report(e.message));
    return () => {
      active = false;
    };
  }, [token]);
  const waiting = data?.items.some((i) =>
    ["waiting", "pending", "sending"].includes(i.state),
  );
  useEffect(() => {
    if (!session || !waiting) return;
    let ticks = 0;
    const timer = setInterval(() => {
      void refresh(session);
      if (++ticks >= 24) clearInterval(timer);
    }, 5000);
    return () => clearInterval(timer);
  }, [session, waiting]);
  async function resend() {
    if (!session || !edit) return;
    pending(true);
    report("");
    try {
      const result = await directRequest<Receipt>(
        "/cart-orders/" + session.id + "/items/" + edit.id,
        "PATCH",
        {
          channel,
          [channel === "sms" ? "phone" : "email"]: address,
          smsConsent: consent,
        },
        session.csrfToken,
      );
      set(result);
      fix(undefined);
      notify("New private link queued for " + edit.name + ".");
    } catch (e) {
      report((e as Error).message);
    } finally {
      pending(false);
    }
  }
  const sent = data?.items.filter((i) =>
    ["accepted", "delivered"].includes(i.state),
  ).length;
  const fixes = data?.items.filter((i) => i.state === "failed").length;
  return (
    <div className="direct-page cart-page bulk-page bulk-stack">
      <h1>Your order</h1>
      {error && <p role="alert">{error}</p>}
      {!data && !error && <p role="status">Opening your private receipt…</p>}
      {data && session && (
        <>
          <section className="direct-panel bulk-fields">
            <h2>
              {sent} of {data.items.length} sent
              {fixes ? " · " + fixes + " need attention" : ""}
            </h2>
            <p>
              Order {data.order.id} · {data.order.status.replaceAll("_", " ")} ·{" "}
              {money(data.order.amountMinor)}
            </p>
            {!!data.order.discountMinor && (
              <p>
                Original price{" "}
                {money(data.order.amountMinor + data.order.discountMinor)} ·{" "}
                {data.order.discountLabel} −{money(data.order.discountMinor)}
              </p>
            )}
            <button
              type="button"
              className="secondary"
              onClick={() => void refresh(session)}
            >
              Refresh
            </button>
            <span role="status">{message}</span>
          </section>
          {data.order.invitationBatches?.map((b, i) => (
            <p role="status" key={i}>
              {b.people} invitations ·{" "}
              {b.status === "released"
                ? "Queued for free"
                : b.status === "closed"
                  ? "Not sent. The card box closed or its link changed."
                  : "Waiting for payment"}
            </p>
          ))}
          {data.campaign&&<CampaignReport campaign={data.campaign} items={data.items}/>}
          {waiting && (
            <p role="status">
              We’re handling delivery. You don’t need to send the link yourself.
              This page updates automatically.
            </p>
          )}
          <SavePeople people={data.items} />
          <ul className="bulk-stack cart-items">
            {data.items.map((item) => {
              const url = item.path
                ? new URL(item.path, location.origin).href
                : "";
              return (
                <li className="direct-panel bulk-fields" key={item.id}>
                  <h2>{item.name}</h2>
                  <p>
                    {item.channel === "sms"
                      ? "Text to " + item.phone
                      : "Email to " + item.email}{" "}
                    · {states[item.state] || item.state}
                    {item.refundDue ? " · Flagged for refund" : ""}
                  </p>
                  <div className="bulk-methods">
                    {url && (
                      <>
                        <button
                          className="secondary"
                          aria-label={"Copy link for " + item.name}
                          onClick={() =>
                            void navigator.clipboard
                              .writeText(url)
                              .then(() => notify("Link copied."))
                              .catch(() =>
                                report("Copy this link manually. " + url),
                              )
                          }
                        >
                          Copy link
                        </button>
                        <a
                          className="text-link"
                          href={
                            "sms:?body=" +
                            encodeURIComponent("A private card for you " + url)
                          }
                        >
                          Share this card from my own text app
                        </a>
                      </>
                    )}
                    {item.state === "failed" && item.resends < 2 && (
                      <button
                        className="secondary"
                        aria-label={"Fix and resend for " + item.name}
                        onClick={() => {
                          fix(item);
                          change("");
                          agree(false);
                          choose(item.channel);
                        }}
                      >
                        Fix and resend
                      </button>
                    )}
                  </div>
                  {edit?.id === item.id && (
                    <form
                      className="bulk-fields"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void resend();
                      }}
                    >
                      <label>
                        Send by
                        <select
                          value={channel}
                          onChange={(e) => {
                            choose(e.target.value);
                            change("");
                            agree(false);
                          }}
                        >
                          <option value="email">Email</option>
                          <option value="sms">Text</option>
                        </select>
                      </label>
                      <label>
                        {channel === "email"
                          ? "Corrected email"
                          : "Corrected US mobile number"}
                        <input
                          type={channel === "email" ? "email" : "tel"}
                          required
                          maxLength={254}
                          value={address}
                          onChange={(e) => {
                            change(e.target.value);
                            agree(false);
                          }}
                        />
                      </label>
                      {channel === "sms" && (
                        <label className="direct-check">
                          <input
                            type="checkbox"
                            checked={consent}
                            onChange={(e) => agree(e.target.checked)}
                          />
                          {permissions.smsConsent}
                        </label>
                      )}
                      <p>
                        The old link will stop working. {2 - item.resends} free
                        corrections left.
                      </p>
                      <button
                        className="primary"
                        disabled={busy || (channel === "sms" && !consent)}
                      >
                        Send new link
                      </button>
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => fix(undefined)}
                      >
                        Cancel
                      </button>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
      <Link className="text-link" to="/send">
        Start a new card
      </Link>
    </div>
  );
}
