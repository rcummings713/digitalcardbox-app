export interface PurchaseOrder {
  id: string;
  product: "premium-card" | "event-book";
  targetId: string;
  eventId: string;
  amountMinor: number;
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
    "book-small": 1500,
    "book-medium": 3000,
    "book-large": 7900,
  },
};
