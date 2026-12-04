# Local host and guest API

## 15 November security additions

See [ADR 0015](../adr/0015-security-remediation.md). `POST /api/auth/reauthenticate` accepts only `{password}` with the current host's CSRF and Origin headers; it confirms that same provider subject and refreshes the fifteen-minute sensitive-action timestamp without rotating cookie/CSRF. A denied publishing, destination or private export action returns `401 reauthentication_required`; the client confirms the password and retries once without discarding the form. OAuth SSO and token refresh never renew freshness.

`GET /api/host/workspace` includes `pagination: {totals, next}` for `events`, `entries`, and `gifts`. Each group accepts its continuation in an identically named query parameter; `end` skips a completed group. Ordering is stable by created time and ID. The client loads all pages before replacing state and rejects inconsistent counts.

`POST /api/host/events/:id/export` requires ownership, CSRF and recent authentication. Send `{}` initially or `{cursor}` to continue. Responses contain `entries`, `eventTitle`, `total`, and `nextCursor`. Opaque encrypted cursors expire after five minutes and bind actor/event/revision; expiry, moderation/content changes, wrong scope and tampering reject the export. A private export request is audited. Paid album retrieval also requires recent authentication and audits successful export. These are current-adapter retrieval APIs; production signed private-object exports remain open under #49.

Closed/paused invitation reads return only safe landing fields, no CSRF authority/new guest cookie, no payees or private design/location. Scheduled save-the-dates retain their approved details but omit payees until gift actions are available. Session capacity counts only active studio sessions; referenced expired artwork is retained.

**Scope:** ADR 0008 and ADR 0009, updated 21 October 2026. Local and isolated hosted DEV review; no production identity, transaction-data API
or payment execution. JSON request/response bodies, `/api` same-origin
proxy, no CORS grant. Errors are `{ error: { code, message } }` without stack,
private content or secrets. Invalid API paths return JSON 404 rather than SPA HTML.

All writes require JSON, matching `Origin`, and `X-DCB-Request: 1`. Authenticated
writes also require `X-CSRF-Token`, returned by session/invitation reads. Host
cookies have `/api` scope; guest cookies have the exact invitation API path.
No owner, operator role, guest identity or financial status is accepted from a
browser payload as authority.

| Method and route | Contract |
| --- | --- |
| `GET /api/health` | Local-test availability, `moneyMovement: false` |
| `GET /api/session` | Current host identity or null, CSRF token, public flags |
| `POST /api/session` | Seeded test email/password; issue fresh host cookie |
| `DELETE /api/session` | Revoke current host session and clear cookie |
| `GET /api/host/workspace` | Signed-in actor’s events/cards/gift matching/preferences only |
| `PATCH /api/host/profile` | Name and reduced-motion preference; test email fixed |
| `POST /api/host/events` | Create owned event and server-generated opaque link |
| `GET /api/host/events/:id` | Owned event details, revision and lock state |
| `PATCH /api/host/events/:id` | Allowed event fields; require current `If-Match` revision |
| `POST /api/host/events/:id/rotate-link` | Empty JSON/current revision; revoke old link and guest sessions |
| `GET /api/host/events/:id/book` | Owned event plus consent-filtered book entries |
| `PATCH /api/host/cards/:id` | Owned-card `hide` or `restore` action |
| `DELETE /api/host/cards/:id` | Remove owned card from inbox/book; date lock remains |
| `GET /api/invitations/:token` | Minimal welcome/window/enabled host-confirmed destinations/flags; issue scoped guest session |
| `POST /api/invitations/:token/cards` | Name/note/template/GIF/consent + retry key; own receipt only |
| `PATCH /api/host/events/:id/destinations` | Owned service, matching identifiers and explicit confirmation; current event revision/route version required |
| `POST /api/invitations/:token/gift-intents` | Revalidate guest/link/window/flag/exact current service version; save unconfirmed details with retry key and optional own card |
| `PATCH /api/host/gift-intents/:id` | Host receipt confirmation or undo; never provider verification |
| `GET /api/admin/summary` | Operator-only aggregate counts, event metadata and minimal audit |
| `PATCH /api/admin/flags/:key` | Operator-only supported flags; gifts controls matching/handoffs, never payment execution |

Card input: `{ requestKey, name, note, style, gif, consent }`. Names are 1–80
characters, notes 1–5000, GIF/template IDs must be in the bundled allowlists, and
book consent must be an explicit boolean. No photo bytes or remote URLs are
accepted. Duplicate identical request keys return the original receipt; changed
content under the same key is a conflict. The server supplies IDs and timestamps.
Guests never receive an event’s other notes, host email, other guests’ gift details or history.

Event input is limited to title, host display names, occasion, date, time zone,
location, welcome, cover and book layout/status. No arbitrary destination URLs,
IDs, ownership or role fields. Date/type/time zone lock after the first accepted
card, even if that card is later removed. Calendar windows use the event’s time
zone and clamp month ends. Stale updates return 409 and refresh the browser’s
state before another save. Book reads enforce consent and moderation independently
of UI filtering.

Local configuration: `DCB_API_PORT` (8787), `DCB_DATABASE_PATH`
(`.data/review.sqlite`). The API listens only on 127.0.0.1; Vite provides LAN
access for a phone. Do not put real private information into this HTTP test setup.
Test authentication is deliberately refused when the entrypoint is started with
`NODE_ENV=production` or `DCB_ENV=prod`. No payment/transfer endpoint exists.


Vite’s static-file deny rules cover `.data`, SQLite/key files, backend source,
repository/agent/credential directories and the original reference uploads. Only
the intentional `public` media copies are web assets. Connected tests check both
ordinary and raw backend URLs and absolute filesystem URLs for database/key files.

Gift routing was added on 20 October. `gift-intents` stores a recipient/version
snapshot and rechecks the current route even on retries before handing off.
Only the current guest’s card can be linked. No arbitrary outbound URL is accepted.
The shared routing module builds fixed HTTPS provider profiles or Zelle’s bank
finder; amount/reference are copied manually. See GIFT_ROUTING.md. Production
PostgreSQL unit-of-work contracts and approved provider-data access remain open.

## Shared DEV media and feedback extension

`GET /api/config` exposes public mode, actual UI origin, catalog count and AI
availability; session reads also include this configuration. Hosted
`POST /api/review/session {}` creates/reuses a private cookie-owned host workspace
(seven-day cookie; no account recovery). Published local passwords are refused by
the hosted identity adapter. Hosted cookies are Secure. Local QR users should
open the LAN UI URL first; `DCB_PUBLIC_SITE_URL` can fix a canonical local UI origin.

| Route | Additional contract |
| --- | --- |
| `GET /api/gifs?q=` | Bounded same-origin catalog search, known IDs only |
| `POST /api/invitations/:token/art` | Guest CSRF and exactly four design choices + retry key; reserve caps, moderate twice, return approved `artId` only |
| `GET /api/invitations/:token/art/:id` | Only the owning event guest, private no-store WebP |
| `GET /api/host/art/:id` | Only the owning event host, private no-store WebP |
| `GET /api/admin/media` | Operator-only configuration, daily attempts and estimated reserve |
| `PATCH /api/admin/media` | Operator + CSRF; `{enabled:boolean}` kill switch |
| `GET /api/feedback/session` | Scoped HttpOnly feedback cookie + CSRF, 24 hours |
| `POST /api/feedback` | CSRF, retry key, rating/category/comment and optional consented email; persistent abuse limits |
| `GET /api/admin/feedback` | Operator-only private feedback, newest 200 |
| `PATCH /api/admin/feedback/:id` | Operator + CSRF; new/reviewed/archived state, minimal audit |

Card input optionally adds `artId`; `style=ai-art` requires approved artwork owned
by this guest/event. Manual styles cannot attach arbitrary art IDs. Catalog IDs
now cover 26 templates and 144 GIFs/animations. No photo or arbitrary URL input is added.
See [CARD_MEDIA.md](CARD_MEDIA.md) for exact quotas, retention and key setup.

22 October: `/api/gifs` searches the preserved local catalog, including 120
freely licensed Noto animations. Responses include allowlisted animation/poster
paths and creator/license/source/modification metadata. Card payloads still save
only a known GIF ID; no schema or payment change. The actual assets persist in
the repository/deployment, and user-triggered CardVault/book archives embed the
selected bytes and credits. No new remote media endpoint is introduced.


## 30 October 2026 design studio

30 October studio extension: see [INVITATION_STUDIO.md](INVITATION_STUDIO.md). GET /api/studio/session issues a seven-day anonymous studio cookie/CSRF without an event. POST /api/studio/art accepts kind plus four bounded choices/retry key under shared quotas. Studio, owning-host and invitation-scoped artwork reads are private. Event create/update optionally accepts a versioned invitation document; card submission optionally accepts a versioned design. Both validate bounded layout fields and claim only approved owned artwork inside the save transaction. Existing CSRF, ownership, revision, guest/window, retry, consent and payment-handoff rules remain authoritative. Migration 004 is additive and DEV/local only.


## 5 November 2026 stationery update

5 November: event payloads accept a separate `saveTheDate` invitation-kind document with `variant: "save-the-date"`; guest responses carry it only within the existing event/link scope. Named style/motion fields remain bounded JSON; card main text still has one authoritative note. Migration 005 adds the document column and PayPal destination service. The adapter now encrypts structured destination/intent identifiers with its existing key and transparently upgrades old plaintext without changing route versions. PayPal uses existing destination and gift-intent endpoints; no transfer endpoint or new provider key. See STATIONERY_EDITOR.md.


## Product purchase routes

See PRODUCT_CHECKOUT.md. Host `/api/billing/quotes`, `/api/billing/orders/:id`, `.../checkout`, `.../book`, and `/api/billing/access/:eventId` use the host session. Guest equivalents are `/api/invitations/:token/billing/quotes`, `.../orders/:id`, `.../checkout`, and `.../access/:cardId`, preserving the invitation-scoped cookie path. Mutation bodies accept only fixed product/target/reference choices; CSRF is required. Operator GET/PATCH `/api/admin/billing` controls new checkout and lists test totals. Only POST `/api/billing/stripe/webhook` is exempt from browser Origin/custom-header checks; it requires raw-body Stripe HMAC and test events. Paid access is verified server-side. Existing free routes are unchanged.


Stable hosted DEV (11 November): `https://digitalcardbox-app-dev.rcummings71300.workers.dev` serves this same private API. The `dev` branch deploys its connected UI/backend. Use `/api/billing/stripe/webhook` there for Stripe sandbox events and install main Worker runtime secrets. Its store/session cookies differ from the retained feature preview; no previous preview records are copied or deleted by the deployment.


Operator GET `/api/admin/billing/check` performs read-only sandbox price/webhook configuration inspection, at most three checks per minute. It returns separate actual-price validation, endpoint settings, verified-delivery count/latest type/time, and completed test payment count. The endpoint requires operator identity and returns no provider credentials, private note bodies or raw events. No charge, refund or payment session is created by inspection.

The operator billing check also returns `lastProviderFailure` (latest in-memory timestamp, HTTP status, operation and bounded key/email-redacted hint), or null. It is not a persistent audit log and is never included in public purchase errors.


11 November owner-directed DEV extension: see ADR 0013 and ACCOUNT_AND_AI_SETUP.md. Supabase owns passwords and verified provider identities; additive migration 007 stores only issuer/subject links, encrypted session tokens and expiring S256 PKCE flows. Cards-owned premium drafts stay outside host/book views until an authorized Send after verified sandbox payment. Existing accepted records/keys remain intact; production PostgreSQL/identity/recovery gates remain open.


## 3 December 2026 standalone cards and text delivery

Owner-directed DCB-E21 #108–114 adds account-free, eventless cards, separate
recipient/receipt capabilities, verified sender mobile and encrypted customer
contact snapshots. A dedicated delivery aggregate preserves one authoritative
note plus native design. An additive local/DEV migration extends the existing
database/key; it does not create a hidden card box, host/customer account or
parallel registered identity. Guest premium purchases reuse Billing's verified
Stripe sandbox state machine, fixed $4.99 Price ID, signed-event deduplication
and original-method refunds; gift money remains external and unconfirmed.
SMS uses a scoped DEV outbox or configured/approved Twilio service, durable
per-message work, signed carrier callbacks, opt-out and quotas. Recipient reads
exclude sender contact/payment/support data. Account creation is offered after
completion. See [ADR 0017](../adr/0017-standalone-cards-sms.md) and
[setup/operations](DIRECT_CARD_SMS_SETUP.md). Provider setup and production
acceptance remain separate; the owner reviews and closes stories manually.
