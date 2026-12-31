import "./cart.css";
import { useState, useEffect } from "react";
import { Link } from "./shared";
import { directRequest } from "./directRequest";
export function CartCount({ route }: { route: string }) {
  const [n, set] = useState(0);
  useEffect(() => {
    let active = true;
    const listener = (e: Event) => {
      active = false;
      set((e as CustomEvent<number>).detail);
    };
    window.addEventListener("cartchange", listener);
    void directRequest<{
      prepaid?: { quantity: number };
      quantity: number;
      lines: unknown[];
    }>("/cart")
      .then((c) => {
        if (active) set(c.prepaid?.quantity || c.quantity || c.lines.length);
      })
      .catch(() => {
        if (active) set(0);
      });
    return () => {
      active = false;
      window.removeEventListener("cartchange", listener);
    };
  }, [route]);
  return n ? (
    <Link
      className="cart-count"
      to="/cart"
      aria-label={"Cart, " + n + (n === 1 ? " card" : " cards")}
    >
      <svg
        width="21"
        height="21"
        aria-hidden="true"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth="1.8"
        fill="none"
      >
        <path d="M2 3h3l3 12h11l3-9H6" />
        <circle cx="9" cy="20" r="1.4" />
        <circle cx="18" cy="20" r="1.4" />
      </svg>
      {n}
    </Link>
  ) : null;
}
