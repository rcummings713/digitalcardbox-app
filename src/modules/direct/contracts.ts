import type { BillingConfiguration } from "../billing/public";
import type { DesignDocument } from "../design/contracts";
export type DirectDeliveryChannel = "sms" | "email";
export type DirectServiceName = "Cash App" | "Venmo" | "Zelle" | "PayPal";
export interface DirectGift {
  service: DirectServiceName;
  kind: "phone" | "handle" | "email";
  identifier: string;
  amountMinor: number;
}
export interface DirectContact {
  name: string;
  email: string;
  phone: string;
}
export interface DirectOrder {
  id: string;
  status: string;
  amountMinor: number;
  promotionCode?: string;
  originalAmountMinor?: number;
  currency: string;
  entitled: boolean;
  refundedMinor: number;
  testMode: boolean;
  provider?: "stripe" | "paypal";
  canCapture?: boolean;
  attemptState?: string | null;
}
export interface DirectCard {
  id: string;
  sender: DirectContact;
  recipient: { name: string; phone: string; email?: string };
  deliveryChannel?: DirectDeliveryChannel;
  note: string;
  design: DesignDocument;
  gift: DirectGift | null;
  giftRevision: number;
  giftReviewed: boolean;
  giftHandoffAt: string | null;
  status: "draft" | "sent" | "revoked";
  createdAt: string;
  sentAt: string | null;
  receiptPath: string;
  cardPath?: string | null;
  order: DirectOrder | null;
  texts: { kind: string; state: string; errorCode?: string | null }[];
  refundRequestedAt: string | null;
}
export interface DirectConfiguration {
  available: boolean;
  smsMode: "off" | "outbox" | "twilio";
  smsReady: boolean;
  testEmailOnly?: boolean;
  emailMode?: "off" | "outbox" | "resend";
  emailReady?: boolean;
  premiumReady: boolean;
  paymentProviders?: {stripe: boolean; paypal: boolean};
  paymentMethods?: BillingConfiguration["methods"];
  premiumPriceMinor: number;
  paidCollection?: boolean;
  testMode: boolean;
}
export interface DirectSession {
  restricted: boolean;
  csrfToken: string;
  verifiedPhone: string | null;
  verifiedEmail?: string | null;
  cards: DirectCard[];
  configuration: DirectConfiguration;
}
