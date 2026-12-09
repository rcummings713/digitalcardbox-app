export function billingOptions(env, localOrigin = "") {
  return {
    enabled:
      env.BILLING_ENABLED === "true" &&
      (env.DCB_ENV !== "prod" || (env.DCB_LIVE_PAYMENTS_ENABLED === "true" && (env.STRIPE_MODE === "live" || env.PAYPAL_ENVIRONMENT === "live"))),
    liveMode: env.DCB_ENV === "prod" && env.STRIPE_MODE === "live",
    secretKey: env.DCB_ENV === "prod" && env.STRIPE_MODE !== "live" ? "" : env.STRIPE_SECRET_KEY || "",
    webhookSecret: env.STRIPE_WEBHOOK_SECRET || "",
    returnOrigin: env.BILLING_RETURN_ORIGIN || localOrigin,
    amazonPayEnabled: env.STRIPE_AMAZON_PAY_ENABLED === "true",
    paypal: {
      environment: env.DCB_ENV === "prod" && env.PAYPAL_ENVIRONMENT !== "live" ? "" : env.PAYPAL_ENVIRONMENT || "",
      liveMode: env.DCB_ENV === "prod" && env.PAYPAL_ENVIRONMENT === "live",
      clientId: env.PAYPAL_CLIENT_ID || "",
      clientSecret: env.PAYPAL_CLIENT_SECRET || "",
      webhookId: env.PAYPAL_WEBHOOK_ID || "",
      merchantId: env.PAYPAL_MERCHANT_ID || "",
      returnOrigin: env.BILLING_RETURN_ORIGIN || localOrigin,
    },
    allowEarlyBooks: env.BILLING_ALLOW_EARLY_BOOK_PREVIEW === "true",
    priceIds: {
      "premium-card": env.STRIPE_PRICE_PREMIUM_CARD || "",
      "book-small": env.STRIPE_PRICE_BOOK_SMALL || "",
      "book-medium": env.STRIPE_PRICE_BOOK_MEDIUM || "",
      "book-large": env.STRIPE_PRICE_BOOK_LARGE || "",
    },
  };
}
