# ADR 0030 — Personal Card email delivery and PayPal beta activation

Accepted by owner request · 18 December 2026.

Extend standalone Personal Cards with an email channel so senders can verify and deliver without Twilio. Retain SMS for approved carrier activation. Verify the exact sender contact for the selected channel, requiring explicit one-time delivery consent, sender/session authorization, the existing paid entitlement, and explicit Send. Keep receipt and recipient capabilities separate. Use the existing server-side Resend transactional adapter and the business verified sender domain, with no client API key. Use distinct additive email channel verification, delivery queue and suppression persistence (SQLite 017 and PostgreSQL 011), bounded code attempts and contact/IP/global quotas, per-message claim and idempotency, uncertain outcome handling, and a recipient-specific opt-out. Existing encrypted cards and SMS delivery remain compatible.

The owner also requests the existing integrated PayPal product checkout. Enable PROD live PayPal configuration only for the verified business account and separate live REST app. Preserve Stripe, fixed authoritative amounts, explicit capture and Send, signed callbacks, and original-method refunds. Gift handoffs remain external and unconfirmed. Provider approval, UAT sandbox and controlled production acceptance are separate.

Improve the envelope editing stage to render the selected backdrop live, reserve browser modified-arrow shortcuts, add original editable occasion-specific designs, and refine the signed-in return screen. No runtime or integrated gift-processing architecture changes accompany this release.
