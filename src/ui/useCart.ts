import { request, type SessionResponse } from "./api";
import { useEffect, useState } from "react";
import type { DesignDocument } from "../modules/design/contracts";
import type { DirectGift, DirectSession } from "../modules/direct/contracts";
import type { Recipient } from "./RecipientPicker";
import type { cartPrice } from "../modules/billing/cart-pricing";
import { directRequest, openSession } from "./directRequest";

export type Line = {
  id: string;
  revision: number;
  design: DesignDocument;
  note: string;
  fallback: string;
  gift: DirectGift | null;
  giftReviewed: boolean;
  recipients: Recipient[];
  invitationCount?: number;
  kind: string;
};
export type Cart = {
  signupActive?: boolean;
  campaign?:import("../modules/billing/corporate").Campaign;
  sessionExpiresAt?: string;
  prepaid?: {
    id: string;
    quantity: number;
    amount: number;
    refunding?: number;
  } | null;
  id: string | null;
  revision: number;
  quantity: number;
  unitMinor: number;
  sender: { email: string; name: string } | null;
  lines: Line[];
  status: string;
  orderId?: string;
};
export type Price = ReturnType<typeof cartPrice>;
export type Quote = Price & {
  mustFix: { message: string; lineId?: string }[];
  warnings: { message: string }[];
  sms: number;
};
export type Order = {
  purchaseOnly?: boolean;
  refundPending?: boolean;
  awaitingDesign?: boolean;
  invitationBatches?: { people: number; status: string }[];
  entitled: boolean;
  refundedMinor: number;
  id: string;
  status: string;
  amountMinor: number;
  quantity: number;
  discountMinor: number;
  discountLabel: string;
  provider: "stripe" | "paypal";
  canCapture?: boolean;
};
export const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
export function cartCount(cart: Cart) {
  window.dispatchEvent(
    new CustomEvent("cartchange", {
      detail: cart.prepaid?.quantity || cart.quantity || cart.lines.length,
    }),
  );
}
export const lineUrl = (id: string) => "/cart/people?line=" + id;
export function wire(p: Recipient) {
  return {
    name: p.name,
    firstName: p.firstName,
    nameOnCard: p.nameOnCard,
    phone: p.channel === "sms" ? p.phone : "",
    email: p.channel === "email" ? p.email : "",
    channel: p.channel,
    phoneOrigin: p.channel === "sms" ? p.phoneOrigin : undefined,
    source: p.source,
    contactId: p.source === "saved" ? p.contactId : undefined,
    note: p.note,
  };
}
export function useCart() {
  const [cart, setCart] = useState<Cart>(),
    [session, setSession] = useState<DirectSession>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  function update(c: Cart) {
    setCart(c);
    cartCount(c);
    return c;
  }
  useEffect(() => {
    let active = true;
    void openSession()
      .then(async (s) => {
        if (!active) return;
        setSession(s);
        if (s.restricted) {
          setError("Start a new sender session to create a cart.");
          return;
        }
        const c = await directRequest<Cart>("/cart");
        if (active) update(c);
      })
      .catch((e) => setError(e.message));
    return () => {
      active = false;
    };
  }, []);
  const call = async <T>(
    path: string,
    body?: unknown,
    method = body === undefined ? "GET" : "POST",
  ) => {
    const needsHost =
      (path === "/send-free" || path === "/checkout") &&
      cart?.lines.some((l) => l.kind !== "card");
    return directRequest<T>(
      "/cart" + path,
      method,
      body,
      session?.csrfToken,
      needsHost
        ? (await request<SessionResponse>("/api/session")).csrfToken
        : null,
    );
  };
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return {
    cart,
    session,
    setSession,
    update,
    call,
    run,
    error,
    setError,
    busy,
  };
}
export type Store = ReturnType<typeof useCart> & {
  cart: Cart;
  session: DirectSession;
};
