# ADR 0027 Event stationery delivery and saved cards

**Date:** 14 December 2026. **Status:** DEV preview.

Hosts can keep up to 40 named invitation and save-the-date drafts per card box.
Draft edits are private until the host selects a design. Selection updates the
existing guest landing through the Events application contract. One design
revision per stationery type is selected at a time. A send saves a snapshot so
subsequent edits and selections do not change the guest's sent stationery.

Invite & share accepts individual entries and CSV files with name, email, and
phone columns. Names are optional. Hosts can choose email, text, or both for
each of up to 100 guests, then confirm the recipient list and permission to
send. The API checks the host session, CSRF, recent authentication, the selected
design revision, and the published event window. The sent design uses the
revocable event link plus an opaque batch ID. Access ends when the link is
revoked or the event no longer allows stationery access.

SQLite 014 and PostgreSQL 007 add Events-owned drafts, selections, send
snapshots and per-channel delivery records. Recipient details and message
payloads are encrypted. Duplicate destinations in one batch are collapsed per
channel. The server deduplicates request retries. Pending messages are checked
again against the live event and link before a provider call. Interrupted sends
with unknown outcomes are recorded for review. DEV defaults to email and SMS
outboxes. Real Resend and Twilio sending use their separate server
configuration. Twilio status updates are signed and text recipients can opt out.

The PostgreSQL Worker stores the batch before responding and checks the private
delivery queue on its scheduled run. Production invitation email uses `resend`
mode with a sending-only `RESEND_API_KEY` and a verified
`DCB_INVITATION_EMAIL_FROM`. Each recipient message has its own stable Resend
idempotency key. An accepted API request records provider acceptance separately
from inbox delivery. Hosted account confirmation mail is configured separately
in Supabase and TEST can still exercise its isolated outbox.

Account & preferences uses a Stripe Checkout setup session to add a card to a
customer owned by the signed-in account. Stripe collects the card and makes it
available for selection in future hosted Checkout sessions. The provider
customer on a purchase attempt is frozen at creation so retries keep the same
Stripe parameters. The setup session has no purchase amount and does not grant
a payment entitlement. Account management still uses the existing portal.

The named Cloudflare preview uses the existing DEV Supabase project. Its
bindings are scoped to that preview. Email sign-in availability is based on
Supabase's provider settings. The redesigned editor dock and site footer retain
the original logo and work across screen sizes.
