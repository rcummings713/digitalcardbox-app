# ADR 0021 — Complete requested methods across purchase journeys and environments

Date: 8 December 2026. Status: owner-requested implementation; provider setup, deployment and customer activation remain separate.

## Decision

The owner requested implementation of all payment services in the DEV/UAT/PROD setup guides. Complete the remaining standalone-card gaps using the already approved processors: Stripe hosts cards and eligible Apple Pay/Google Pay, with explicit Amazon Pay activation; PayPal uses its own US merchant REST app. Extend #111's original Stripe-only acceptance and #113's three-service gift scope for this owner request. This supersedes ADR 0020's standalone Stripe-only restriction; the existing price, explicit Send, SMS/provider approval and launch gates remain.

Both event cards/books and standalone premium cards use the same environment-scoped provider configuration, merchant identity and strict browser URL boundary. Their repositories, buyer authorization, receipt contexts, order/attempt/refund records and grants remain separate. Shared signed webhook endpoints dispatch only to the matching purchase records before recording the provider receipt; one global provider/event receipt prevents replay across either path. Switching processors cannot open parallel active checkouts. No private card/gift content or receipt capability is sent as payment metadata.

Standalone PayPal returns to `/send?order=<opaque-id>`. A GET may reconcile an already captured authoritative payment; approval alone never charges or unlocks. Explicit same-buyer/CSRF capture rechecks the current private session and card status after asynchronous lookup. A grant retains the draft until authorized Send. Recently authenticated operators refund the original PayPal capture with a durable order/amount request identity; refund events, reversals/disputes and late completion retain terminal revocation. Sender contact snapshots remain encrypted locally; PayPal does not require a Stripe customer record.

All four external gifts are available in the standalone composer too. PayPal requires an exact validated PayPal.Me handle and a fixed profile route, with explicit recipient review. DEV outbox/fictional recipients remain previews. Gift amount/memo/private words are never appended to a payment profile URL; a handoff stays unconfirmed. Correct the existing fictional-identifier check to inspect the identifier itself.

## Persistence and compatibility

Add SQLite migration 011, rebuilding only constrained standalone Billing attempts/refunds inside one transaction with retained IDs, row ordering, ciphertext, foreign keys and the existing key. Add PostgreSQL migration 005 to widen only the standalone provider check. Applied PostgreSQL 001–004 and SQLite 001–010 remain unchanged. Keep the repository's ordered module migration history and immutable digest contract; do not introduce a second CLI migration tree. Schema shape is otherwise unchanged, and no gift financial ledger or customer seed is added.

DEV and TEST accept sandbox adapters only; PROD requires explicit live modes, HTTPS, the live-purchase switch and the separate intake/recovery gates. Method labels/configuration do not prove merchant activation, wallet/device eligibility or a completed transaction. Provider/API keys, webhook secrets and Price IDs remain separate for each environment.

## Rollout and acceptance

8 December public configuration checks: DEV has the existing connected Stripe sandbox; UAT has a connected API with billing unconfigured; PROD customer `/api/config` returns 404. No new provider resources, real charges, webhook listener secrets or deployments are claimed. Stripe is installed/authorized but its actions are not exposed in this chat; PayPal business-app credentials/activation are separate owner setup. Finish actual provider configuration and recorded device/account acceptance before release activation.

Verify the new routes in DEV/TEST/PROD mode fixtures, existing event authorization/windows/route switches, direct buyer/CSRF/revocation, explicit capture/Send, merchant/amount matching, refund/replay/unknown outcomes, migration preservation, PostgreSQL execution and browser controls. Keep #100/#103–105/#108/#111/#113 and remaining production foundation/security/recovery stories open for owner review.

## Verified implementation evidence — 8 December 2026

Build and planning checks pass, together with 173 API tests, 18 PostgreSQL tests
on the isolated local PostgreSQL 14 compatibility cluster, 12 Worker checks,
38 connected browser tests and 14 public UI/accessibility tests. The three
standalone browser checks were repeated after adding expired-provider selection
and manual-Send assertions. A test fixture initially attempted OAuth with dummy
PayPal credentials; authentication was rejected before order/payment APIs. The
fixture is corrected and its network guard now blocks non-local unmocked calls.
No real charge, refund or customer notification was performed.

PROD migration 005 is applied on `zkvccrybafxvnyxuocja`, with source SHA-256
`d0e9a25d44042161d38591e505c822e534a2ab84707b99b01602787a343c9bbe`.
The ledger contains unchanged versions 1–4 plus 5; the standalone provider
constraint permits Stripe/PayPal, standalone order count is zero, all eight
private module schemas deny browser-role usage, and Supabase’s completed
security check has no findings. This hosted DDL verification does not establish
PostgreSQL 17 application/recovery acceptance or install runtime credentials.

## Connected Stripe follow-up — 8 December 2026

The owner selected the **Stripe** connection. Its existing DEV sandbox prices/webhook and account-owned card/Apple Pay/Amazon Pay settings are now verified; Google Pay remains off. Prepare the Amazon flag only in stable DEV `vars`, leaving previews and UAT/PROD off until their own accounts/settings are verified. No API-version migration, signing-key rotation or duplicate resource creation is needed for this account check. UAT/live access and Dashboard Google Pay activation remain pending. See [the verified account record](../specs/STRIPE_ENVIRONMENT_STATUS.md). This supersedes the earlier unavailable-tool observation; provider/device acceptance and deployment are still separate.

## Dedicated UAT provisioned — 8 December 2026

The owner created/connected a separate general UAT sandbox (`acct_1UkbKi3TfVCV41dt`), resolving default Test mode ambiguity. Its empty catalogue now contains four verified fixed one-time USD sandbox products/prices. Four Price ID bindings are installed on the existing UAT Worker. Its account-owned Amazon Pay is verified on, so prepare only the stable UAT Amazon flag; previews/PROD remain unchanged. Private API-key/signing-secret installation, signed callback delivery, the reviewed release and provider/device acceptance remain separate. Preserve the reviewed adapter version when registering the webhook; account provisioning does not authorize an API-version migration. See [the verified resource record](../specs/STRIPE_ENVIRONMENT_STATUS.md).

## UAT credentials and webhook follow-up — 8 December 2026

The owner installed UAT’s private test key; the agent registered the eight-event snapshot endpoint at the reviewed 2026-10-28.endive version and transferred its new signing secret through a masked private prompt. The website-created unpaid sandbox checkout validates the installed key’s relevant Prices/Customers/Checkout access. Synthetic signature/replay/mode tests pass; actual Stripe delivery, paid/refunded/device acceptance and the prepared feature release remain separate. No keys were printed or committed, and no application code was released. [Evidence and limits](../specs/STRIPE_ENVIRONMENT_STATUS.md).
