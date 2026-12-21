import { keepsakePriceMinor } from "./pricing";
export interface PurchaseOrder {
  id: string;
  product: "premium-card" | "event-book";
  targetId: string;
  eventId: string;
  amountMinor: number;
  promotionCode?: string;
  originalAmountMinor?: number;
  currency: string;
  status: string;
  entitled: boolean;
  refundedMinor: number;
  testMode: boolean;
  provider?: "stripe" | "paypal";
  attemptState?: string;
  canCapture?: boolean;
  snapshot?: {
    included_count: number;
    revision: number;
    preview: number;
    cutoff_at: string;
  };
}
export interface BillingConfiguration {
  testMode: boolean;
  configured: boolean;
  enabled: boolean;
  premiumCards: boolean;
  eventBooks: boolean;
  earlyBookPreview: boolean;
  payToKeep?: boolean;
  prices: Record<string, number>;
  methods: Array<{
    id: "card" | "apple_pay" | "google_pay" | "amazon_pay" | "paypal";
    label: string;
    processor: "stripe" | "paypal";
    configured: boolean;
  }>;
  checkoutProviders: { stripe: boolean; paypal: boolean };
  productProviders?: Record<"premium-card" | "event-book", {
    stripe: boolean;
    paypal: boolean;
  }>;
}
export const emptyBilling: BillingConfiguration = {
  testMode: true,
  configured: false,
  enabled: false,
  premiumCards: false,
  eventBooks: false,
  earlyBookPreview: false,
  checkoutProviders: { stripe: false, paypal: false },
  productProviders: {
    "premium-card": { stripe: false, paypal: false },
    "event-book": { stripe: false, paypal: false },
  },
  methods: [
    { id: "card", label: "Credit card", processor: "stripe", configured: false },
    { id: "apple_pay", label: "Apple Pay", processor: "stripe", configured: false },
    { id: "google_pay", label: "Google Pay", processor: "stripe", configured: false },
    { id: "amazon_pay", label: "Amazon Pay", processor: "stripe", configured: false },
    { id: "paypal", label: "PayPal", processor: "paypal", configured: false },
  ],
  prices: {
    "premium-card": 499,
    "event-book": keepsakePriceMinor,
  },
};

// Shared browser boundary for event and standalone hosted checkouts.
export function hostedCheckoutUrl(raw: string, provider: "stripe" | "paypal", testMode: boolean): string {
  const url = new URL(raw);
  const safeOrigin = url.protocol === "https:" && !url.username && !url.password && !url.port;
  const valid = provider === "paypal"
    ? url.hostname === (testMode ? "www.sandbox.paypal.com" : "www.paypal.com") &&
      url.pathname === "/checkoutnow" && !url.hash &&
      [...url.searchParams.keys()].length === 1 &&
      /^[A-Za-z0-9]{5,64}$/.test(url.searchParams.get("token") || "")
    : url.hostname === "checkout.stripe.com" &&
      (testMode ? /^\/(?:[cg]\/)?pay\/cs_test_[A-Za-z0-9_]+$/ : /^\/(?:[cg]\/)?pay\/cs_live_[A-Za-z0-9_]+$/).test(url.pathname);
  if (!safeOrigin || !valid || raw.length > 8192) throw new Error("The checkout link could not be verified.");
  return url.href;
}
