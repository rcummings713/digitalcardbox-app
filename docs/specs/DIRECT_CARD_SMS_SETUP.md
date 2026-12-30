# Standalone card delivery setup

## Production update · 30 December 2026

The owner confirmed Twilio coverage for invitations and save-the-dates and authorized group personal cards. The production Worker enables DCB_BULK_CART, DCB_INVITATION_SMS_ENABLED, DCB_SENT_HISTORY and DCB_GUEST_DETAILS. Apply PostgreSQL 021 before deploying this version. Earlier setup milestones below describe their original release dates. DEV and UAT still use test outboxes.

## DEV email outbox — 29 December 2026

In **Send a Digital Card**, choose a design, then **Email**. Use
`sender@example.test` and `recipient@example.test`. Confirm permission, get
the code from **DEV email outbox** and verify the sender. Review the card,
complete any required sandbox checkout with a fixture, then choose **Email my
card**. Open the recipient link in a separate browser session. Check the
recipient's email preferences. Hosted DEV keeps these messages in the sender's
outbox and rejects non-test addresses.

Personal Cards and invitations share the server email provider. Personal Cards
use a separate queue and idempotency key. Live delivery requires an explicitly
configured Resend sender and site origin. See [the email decision](../adr/0030-personal-card-email-and-paypal-beta.md)
and the [current SMS account review](TWILIO_ACCOUNT_REVIEW.md).

## Historical launch notes

The December 3–9 steps below describe the original SMS launch. The current
account and approval scope are recorded in the review above.

9 December 2026: the owner has no Twilio account and wants to avoid paid upgrades
initially. Follow [the exact PROD Twilio setup](TWILIO_PROD_SETUP.md). The current
30-day trial supports predefined content only and cannot run the app's custom
OTP/card-link bodies. Account creation/Console examples can be free; actual app
delivery requires compatible sending access and approved sender configuration.
PROD SMS stays off; DEV/UAT outboxes remain test-only. PayPal product checkout is
deferred for the current Stripe launch.

4 December promotion: TEST has its own persistent store and explicitly reserved-number outbox; PROD has no outbox fallback or review login. PROD credentials, approved live SMS and live product billing are separate setup steps in [PRODUCTION_SETUP.md](PRODUCTION_SETUP.md). The sandbox-only statements below describe DEV. Live product mode is explicitly PROD-only; gift transfers remain external. See [BACKUP_RECOVERY.md](BACKUP_RECOVERY.md) for persistence and outstanding production gates.

3 December 2026 · DEV · Epic #108, stories #109–114.

## What is implemented

Visitors choose a free or $4.99 Signature card, personalize text/GIF/art, verify
their own mobile, provide sender name/support email and the recipient's US mobile,
review optional external gifting, then explicitly text the private card. Neither
person needs an account or card box. The receiver opens the card from the text.
The sender gets a private receipt; account creation is offered after completion.

The app stores encrypted contact snapshots, exact consent version/timestamps,
card content, order/customer/payment/refund references and delivery statuses for
customer support. Email is sender-provided, not verified identity. Payment/billing
credentials stay with Stripe or PayPal. An operator can search by order reference, email or
verified sender phone, inspect customer details with recent authentication, and
refund the premium-card charge to its original method. Support requests do not
automatically refund money. Third-party cash gifts remain outside these refunds.

## Payment-method completion — 8 December 2026

The prepared release now supports credit cards, eligible Apple Pay/Google Pay,
opt-in Amazon Pay and separate PayPal checkout for standalone premium cards,
using each environment’s own account configuration. The existing Stripe product
and each provider’s `/api/billing/{stripe|paypal}/webhook` also serve standalone
orders; private buyer records and grants stay separate from event purchases.
PayPal approval requires explicit **Complete PayPal purchase**, followed by
review and **Text my card**. A recently authenticated operator can refund the
original PayPal capture; cash gifts are excluded. Provider setup and deployed
acceptance remain pending as recorded in [the environment guides](PAYMENT_PROVIDER_SETUP.md)
and [ADR 0021](../adr/0021-payment-environments-and-standalone.md).

## Test immediately without an SMS account

Use Node 22.18+ and run `npm ci`, then `npm run dev` in the feature checkout.
Open the local address printed by Vite, normally `http://localhost:5173/send`.
Local development defaults to an explicitly labeled **DEV text-message outbox**.
No texts or actual money transfers are made by that outbox. Hosted DEV outbox
mode accepts only reserved US numbers with subscriber numbers 555-0100 through
555-0199, so a visible test code cannot pretend to verify someone's real phone.
All outbox gift handoffs remain previews.

1. Pick a free card and write its message, then continue to delivery details.
2. Use sender number `202-555-0121`, request a verification code, and read the six
   digits from the DEV outbox. Confirm it; no login/password is created.
3. Enter a name/support email and recipient `202-555-0122`. Test a Cash App/Venmo/
   Zelle gift by phone or choose an explicit handle/email. PayPal uses a validated
   PayPal.Me handle, with the same separate recipient review. Fictional recipients
   stay in preview (all outbox handoffs remain previews). Accept the personal-delivery and privacy notices.
4. Review the card. Review the exact gift details when selected. Choose **Text my
   card**. The recipient invitation and sender receipt appear in the outbox.
5. Open the `/card/…` link in a separate browser/incognito window: no account or
   event link is needed. Open `/sent/…` separately to check receipt scoping.
6. Test revocation/recipient opt-out and create a second card. A private receipt
   cannot reveal another card or silently link accounts by matching email.

For premium tests, use the existing Stripe DEV setup and `STRIPE_PRICE_PREMIUM_CARD`.
In stable DEV, the same existing `/api/billing/stripe/webhook`
handles both event and standalone orders; no second product is needed. A feature
preview has its own records: signed Stripe events must reach that preview to
update it in the background. A destination pointing at stable DEV cannot settle
orders stored only in a separate preview. Sender status refresh can retrieve and
verify a completed sandbox checkout; use the intended stable DEV store for full
webhook/refund tests. Never point sandbox events at customer PROD. Restricted Stripe API
keys also need Customers create/read, alongside Checkout, Prices, PaymentIntents,
Refunds and Disputes permissions. The current integration remains sandbox-only.
Use Stripe's `4242 4242 4242 4242`, any future expiry and any three-digit CVC in the
sandbox checkout. A paid draft still needs explicit **Text my card**. Returning
without paying must not send it. See PRODUCT_CHECKOUT.md for refund/dispute tests.

## Connect actual text delivery with Twilio

Stable DEV and the published feature preview default to the DEV outbox. Stable
DEV uses the existing Stripe sandbox configuration and webhook; no replacement
Stripe account or product is needed. The isolated feature preview has separate
secrets/storage, so use stable DEV for the full existing sandbox checkout.

For real text tests, set `DCB_SMS_MODE=twilio` and the settings below on the DEV
Worker. Keep its callback/public origin exactly aligned with the test website.
Store settings in the deployed configuration or as Worker Secrets so a later
Wrangler deployment does not discard dashboard-only plain variables. The
feature preview deliberately keeps `previews.vars.DCB_SMS_MODE=outbox`.
Customer PROD remains a separate owner-approved release.

An SMS account/sending number is not provisioned automatically. The owner must
complete provider registration and pay the provider's current number/message
fees. This work does not buy a number or send real messages without configuration.

1. Create a [Twilio account](https://www.twilio.com/try-twilio). Prefer a dedicated
   DEV subaccount so test credentials/traffic remain separate from a later live
   account. In the Console, record its **Account SID** (`AC…`) and **Auth Token**.
   Keep the token private; do not paste it in chat or put it in a `VITE_` variable.
2. In **Messaging → Services**, create a Messaging Service for transactional card
   notifications. Record its **Messaging Service SID** (`MG…`). Add a US SMS-capable
   sending number to its Sender Pool. Restrict Messaging Geographic Permissions
   to the United States; the app accepts +1-format numbers and does not perform
   a paid carrier/country lookup. A verified toll-free sender is an option;
   US local long-code senders require the applicable A2P registration. Follow
   Twilio's current verification/registration instructions and any trial limits.
3. Submit the real use case: consumer-initiated, one-time personal greeting-card
   links, sender verification and purchase/delivery receipts. The platform does
   not hold or transfer gift money. Include the public website, contact/privacy/
   terms pages and exact sender opt-in screens. Obtain provider approval for
   sending that one-off invitation to a recipient; it is not consent for recurring
   or marketing messages. Do not enable the live-send approval flag beforehand.
4. Enable the Messaging Service's **Advanced Opt-Out**. Set incoming messages to
   POST `PUBLIC_ORIGIN/api/direct/sms/inbound`. Set the fallback status callback
   to POST `PUBLIC_ORIGIN/api/direct/sms/status`. The app supplies a signed,
   per-message `/api/direct/sms/status/{message-id}` callback in each send request
   so delivery can reconcile even when callbacks arrive before the API response.
5. Set the variables below in the **DEV Worker only**, after this feature is
   deployed there. `PUBLIC_ORIGIN` must be its actual HTTPS public address; for
   stable DEV it is `https://digitalcardbox-app-dev.rcummings71300.workers.dev`.
   Do not use a changing feature-preview URL for a stable integration. The app
   rejects actual sending when its configured origin differs from the website.
6. Use compatible paid/approved sending access for actual application tests;
   the current predefined-content trial cannot send these custom OTP/card links.
   Test with the owner's consenting phones.
   Request a code, send a free card, inspect the carrier delivery status in Twilio,
   reply STOP, verify suppression, and reply START before testing again. Then test
   a sandbox premium purchase and an original-method refund. A Console/API send
   marked queued/accepted is not evidence of delivery.

| Server setting | Value |
| --- | --- |
| `DCB_SMS_MODE` | `twilio` after setup; `outbox` only for isolated DEV; `off` disables new provider delivery |
| `TWILIO_ACCOUNT_SID` | DEV account/subaccount `AC…` |
| `TWILIO_AUTH_TOKEN` | Its private Auth Token; store as a Cloudflare Secret |
| `TWILIO_MESSAGING_SERVICE_SID` | The DEV service `MG…` |
| `DCB_SMS_PUBLIC_ORIGIN` | Exact HTTPS deployed origin, with no trailing slash/path |
| `DCB_SMS_VIRAL_APPROVED` | `true` only after the provider approves the one-off card delivery use |

For local real-provider testing, add these to your private `.env.server`, with a
public HTTPS tunnel matching the configured callback origin. Never commit that
file. The browser sees readiness flags only, not credentials. On Cloudflare use
Worker → Settings → Variables and Secrets; choose Secret for the Auth Token and
keep environment-specific credentials separate. Existing Stripe/Supabase secrets
and the durable database binding must remain unchanged.

## Gift routing and refunds

Cash App and Venmo support recipient search by mobile number inside their apps;
Zelle uses an enrolled US mobile/email inside a participating banking app. The app
does not guess a person's account from a phone number, prefill an unsupported
URL, or claim a transfer completed. Copy the exact recipient and amount, open the
service, find/check the person and confirm the payment there. Handle routes are
fixed provider HTTPS profiles. A card text says a card was sent; it never claims
that gift money arrived. Refunds for these transfers are handled by the relevant
provider/bank, not by TheDigitalCardBox's premium-card refund process.

## Operations and limits

- Operator **Direct cards** controls pause new cards or outgoing texts. Existing
  recipient reads, opt-outs and signed provider settlement/status processing stay
  available. Enable/disable text sending through that switch, rather than deleting
  keys needed to verify already-issued callbacks.
- Quotas include OTP phone/IP, sender sends, recipient invitations and a shared
  conservative **200 SMS segments per UTC day**, including verification/receipts.
  Provider per-segment/carrier/number charges still apply. Set billing/usage alerts
  in the provider account; alerts alone are not a hard stop. Review actual message
  lengths and the site's server budget before increasing it for a launch.
- A durable outbox records pending/sending/accepted/delivered/failed/suppressed/
  uncertain. Carrier status is signature-verified; forged and cross-message callbacks are rejected, and repeated progress callbacks
  cannot downgrade confirmed delivery. Unknown network outcomes are not automatically
  retried: inspect the provider Console before deciding to send another text.
  Sender receipts can also share the same card link from their own SMS app.
- Card/private receipt links are capabilities. Do not paste them in public issues,
  analytics or support screenshots. Recipients cannot retrieve sender email/phone,
  payment handles or the sender receipt. A receipt grants only its own card.
- Keep the current database and encryption key when updating. Sessions/codes expire
  independently; an ordinary session expiry does not delete accepted cards or
  purchase records. Production storage/key/retention/recovery and messaging-policy
  acceptance remain explicit release gates.

Verified reference material: [Twilio Messages API](https://www.twilio.com/docs/messaging/api/message-resource),
[Messaging Services](https://www.twilio.com/docs/messaging/services),
[consumer-initiated invitation verification guidance](https://help.twilio.com/articles/13264118705051-Required-Information-for-Toll-Free-Verification),
[verification consent](https://www.twilio.com/docs/verify/consent-opt-in),
[Cash App sending](https://cash.app/send),
[Venmo sending](https://help.venmo.com/cs/articles/sending-requesting-money-vhel171),
[Zelle use](https://www.zelle.com/faq/how-to-use).

Callback signatures follow [Twilio request validation](https://www.twilio.com/docs/usage/security).

## Recipient imports and delivery · TASK-03a

Cards and invitations use one daily allowance of 1,500 segments by default. DCB_SMS_DAILY_SEGMENTS sets the allowance. DCB_SMS_ORIGINS defaults to typed,pasted,opted_in. DCB_SMS_MAX_PER_ORDER is optional. Keep imported phone numbers out of every send and use the isolated outboxes for testing.

## Invitation review · TASK-03d

Event texts require the invitation switch and a configured, approved Twilio sender. Defer delivery outside 9 am to 9 pm local time. Never import a number from a contact list.

## Private guest details · TASK-13

The details form uses an initially unticked permission for up to three texts about one event. Test with outbox mode and fictional numbers. Live delivery also requires a host to add the guest, review the message and confirm permission. The queue checks the recorded event consent and suppression status again before sending.
