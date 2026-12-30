# ADR 0017 Standalone cards, guest purchases and one-time text delivery

12 December redesign preview. Keep the existing sender verification, delivery and receipt boundaries. Opening a sent recipient URL now presents the animated design immediately. The sender may share that recipient URL in their email app after sending. The single-card composer can open and save the same validated private design files as the studio. See [the release plan](../../planning/WEBSITE_REDESIGN.md).

8 December: [ADR 0021](0021-payment-environments-and-standalone.md) extends the historical Stripe-only/three-gift standalone scope below to the requested Stripe/PayPal purchase methods and all four external gifts. Provider activation, explicit Send and launch gates remain.

Accepted for local/DEV implementation · 3 December 2026 · DCB-E21 #108–114.

The owner adds a second customer journey: a visitor can send a free or $4.99
premium greeting card to a US mobile number without an event, card box, QR,
invitation or registered account. The owner explicitly confirms that gift money
continues inside Cash App/Venmo/the sender's banking app, and needs SMS-provider
setup instructions. This supersedes the event-only sending requirement for this
new journey only. Existing event workflows and production release gates remain.

Use a separate Cards delivery aggregate, not a hidden event or synthetic host.
Store a single encrypted authoritative note plus the bounded native design with
its message placeholder removed. Reuse the current templates, GIFs, editor and
approved creator-owned AI artwork. Sender sessions are expiring opaque HttpOnly
cookies with CSRF. Require a sender-owned phone verification before creation and
sending; collect name and support email (email is not an identity proof), exact
recipient name/mobile, explicit transactional-text and personal-delivery/privacy
acceptance. Encrypt contact/design/note/gift/capability values; keyed hashes
support quotas and operator lookup without clear identifiers in indexes or URLs.
No automatic customer/account association follows from an email or phone match.

Recipient and sender-receipt capabilities are distinct random 256-bit secrets.
The recipient gets only the sent card, display names and an explicitly unconfirmed
optional gift description, never sender email/mobile, payment identifiers or the
sender receipt. A recovered receipt authorizes only that card. A separate sender
verification is required before sending a recovered draft. Revoke blocks the
recipient immediately; refunds do not erase the personal note.

Billing owns additive eventless product-order/attempt/refund records referencing
the standalone card. Its adapter reuses the existing Stripe verification,
settlement/refund/dispute state machine and global signed-event deduplication.
Checkout creates a sandbox Stripe customer from the consented guest contact
snapshot, charges the existing fixed $4.99 Price ID and uses opaque metadata.
Stripe collects payment credentials/billing details. A browser return never
proves payment. Signed events or fresh authenticated provider retrieval grant the
finish; an explicit Send remains necessary. Partial refunds retain the finish;
full refunds/disputes remove it, preserving free words. Operator lookup and refunds
need role, CSRF and recent authentication; refunds go to the original payment.

An optional gift is independent of card purchase. Use the SMS recipient's exact
mobile by default; Cash App/Venmo may instead use validated handles and Zelle an
enrolled email. Require exact recipient/service review. Handles get fixed HTTPS
profile URLs. Phone/email selections provide copy and provider/banking-app search
guidance: no undocumented phone deep link, account lookup or transfer API is
invented. Provider confirmation and its own notifications remain the source of
truth; no card text, handoff or sender assertion proves transfer or permits the
platform to refund it. The sender must check the person inside the provider.

SMS uses an adapter and durable, per-message outbox. Local development has an
explicit outbox; real delivery needs a dedicated Twilio account/Messaging Service,
approved consumer-initiated one-off invitation use and credentials. Each message
is queued with the card mutation; network calls occur after commit. Per-message
signed callback paths bind carrier statuses even before the create call returns.
Accepted, delivered, failed, suppressed and uncertain are distinct. An ambiguous
network outcome is never automatically retried. No recurring recipient texts or
marketing are added. STOP/START and in-card opt-out maintain suppression. Server
phone/IP/sender/recipient quotas and a conservative 200-segment UTC daily site
budget limit abuse/cost. Exhausted quota leaves work pending rather than rolling
back a verified purchase. Provider approval, carrier delivery and fees are
external setup, not proven by fixtures.

Keep the one existing local/DEV database, encryption key and module boundaries.
The additive migration leaves earlier cards, billing, hosts and events intact.
This does not install production PostgreSQL/KMS, enable live Stripe keys, change
provider custody, or claim production SMS/compliance approval. A separate active
payment-method task is preserved in its own checkout; coordinate migration order
before promotion. The owner reviews and closes stories manually.

Standalone migration **010** reserves a different version from the concurrent
payment-wallet migration 009. Loaders accept explicit version/SQL descriptors,
check each version independently, and preserve existing keys/data. A missing
reserved 009 is not a placeholder or a reason to renumber an applied migration;
when the payment branch is combined, its 009 can apply independently of 010.

Hosted DEV defaults to the reserved-number outbox until SMS is explicitly
configured; other hosted environments default to delivery off. Stable DEV reuses
its existing Stripe sandbox and webhook, while previews retain separate secrets
and storage. Promotion updates the remote DEV branch and preserves concurrent
uncommitted payment-method work in the other checkout.

## DEV sent history, 29 December 2026

The owner requests account history including eligible cards sent before signup.
On explicit Send, a registered account can retain its own card using both
session tokens. For earlier cards require the original unrestricted sender
session and a verified account with the same sender email. A private sender
receipt plus that verified email can recover its single card. An email, phone,
recipient link or name alone grants no access. The test SMS outbox cannot
establish real-world ownership of a phone. Never reassign an owned card.

DEV migration 024 records only an account reference on the existing encrypted
card. Recheck ownership and sent status for every page, preview and artwork
read. A history link grants no access to orders, refund controls, gifts or
other cards. Revocation removes a card from this view. UAT uses SQLite 024. Production uses PostgreSQL 021 and the DCB_SENT_HISTORY switch. Eligibility checks apply equally to cart cards and traditional sends.
