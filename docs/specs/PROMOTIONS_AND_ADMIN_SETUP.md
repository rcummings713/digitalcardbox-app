# Promotions and administration setup

The management portal supports the holiday customer offer, targeted codes and internal complimentary checkout. UAT remains available for simulated card details, wallet testing and refunds.

## DEV scope for TASK-01

Use the existing DEV roles and simulated providers for testing. A Studio-only
administrator cannot create promotions or run checkout diagnostics. The port
changes no provider credentials, grants, campaign settings or base prices.
The following deployment notes describe the original rollout.

## First owner

18 December 2026 deployment preparation. The business owner’s email-confirmed PROD account and managed application link were verified with a read-only lookup. The owner approved a configuration-only Worker deployment. The exact UID binding is installed privately on the current PROD release, the other secret binding names were preserved, and the health endpoint returned HTTP 200. The owner will enroll MFA when the administration release is available.

1. The business owner creates a normal account at the environment's website, confirms their email and signs in.
2. In that same environment's business-owned Supabase project, open **Authentication → Users**. Locate the verified owner account and confirm its email with the business owner. Copy its immutable User UID. The UID is different from the application Account ID displayed in the website's profile.
3. Install only that UID as the environment-specific Worker binding. In PROD use `npx wrangler secret put DCB_ADMIN_OWNER_SUBJECT --config wrangler.jsonc --env prod`. For UAT use `--env test` and the separate test Auth UID. For a stable DEV deployment use `npx wrangler secret put DCB_ADMIN_OWNER_SUBJECT --config wrangler.dev.jsonc --name digitalcardbox-app-dev` and the authorized test identity. Local development uses the same variable in the ignored server environment file. Do not use a general email allowlist, customer-supplied role, or a test subject in PROD.
4. After installation and deployment, the owner signs in at [the production administration portal](https://thedigitalcardbox.com/admin). The account page also shows an Administration link for an authorized managed account. Use the matching DEV or UAT URL during testing.
5. Choose **Set up an authenticator**, add the displayed setup key to an authenticator app as a time-based account, and enter its current six-digit code. Future admin visits require the authenticator challenge when the managed session has lower assurance. For a lost device, use the business-owned Supabase account recovery process to verify the owner and reset the factor.

The business owner controls the bootstrap binding through the business's MFA-protected Cloudflare and Supabase accounts. A customer cannot assign a role by signing up or visiting the route.

## Developer access

A developer creates and verifies their own normal account in the environment where access is needed. They share the Account ID shown under Account → Profile with the business owner through a trusted channel. The owner opens **Administration → Developer access**, enters the account ID and matching verified email, selects an expiration within one year, and grants access. They can revoke or replace the grant at any time. The developer signs in at /admin and sets up their own authenticator.

The developer may test with the owner-provided internal code and run read-only provider readiness diagnostics. The grant gives no rights over customer notes, payment credentials, promotion creation, refunds, or administrator grants. GitHub repository, Cloudflare, Supabase and Stripe access are independently managed by the business owner in those services. Invite each developer through an individual identity with the minimum project permissions needed, and revoke those service grants as part of offboarding.

## Create the holiday offer

Open **Administration → Promotions** and choose the following terms. The owner selects exact launch and expiration times in their local timezone, which are stored as UTC.

| Field | Example |
| --- | --- |
| Name | Holiday card offer |
| Code | HOLIDAY2026 |
| Discount type | Fixed sale price |
| Amount | 1.00 USD |
| Product | Greeting cards |
| Audience | Anyone with the code |
| Maximum reserved orders | Owner-selected campaign cap |

Create the promotion and copy the code for marketing. A customer chooses a paid greeting card, enters the code before checkout, and reviews the $1 total. For Personal Cards the customer can apply the code in the purchase review. Invitations and save-the-dates are free already. A $1 card promotion does not affect keepsake book prices or external gifts.

For an offer to a specific signed-in customer, use their verified application Account ID and choose **Specific verified account**. For one-time guest offers, use a unique public code with a limit of one. A public code is shareable.

For internal production testing, create `INTERNAL100` with 100% off, all products, the internal audience, an appropriate end date and finite cap. The owner/developer signs into /admin and verifies MFA, then uses the code in the ordinary purchase journey in the same browser. Stripe completes the $0 order without requesting card information. The same explicit Send or keepsake download steps still apply.

The owner can pause any code immediately. Quotes already reserved retain their agreed price. The limit counts reserved orders, including abandoned quotes. Completed redemptions and gross sales are displayed separately. Each purchase accepts one entered code, with the current configured card price serving as the base quote.

## Provider and release acceptance

- Existing restricted Stripe keys need Coupons Write permission in the corresponding account as well as their previously required permissions. The server creates one attempt-specific coupon from the validated discount. No customer credential reaches the application.
- Confirm each environment has its matching base Stripe Price IDs and webhook signing configuration. Hosted checkout should show the original price, promotion and actual payable total. The app rejects mismatched settlements.
- Existing PayPal product checkout supports positive promotional totals, while complimentary orders require Stripe.
- Test the entire feature in DEV and UAT using their test provider credentials before production. Verify the owner and developer MFA, ordinary customer denial, grant expiry/revocation, public and targeted codes, usage limits, $1 discounted purchase/refund, $0 completion and signed replay, private card Send and keepsake downloads.
- PROD PostgreSQL requires migration 012, a fresh matching recovery rehearsal and runtime acceptance before the release. The owner binding can be prepared with an authorized configuration-only deployment. Create a live campaign after the agreed runtime release and provider acceptance. See the existing [PostgreSQL setup](POSTGRES_PRODUCTION_SETUP.md) and [MVP acceptance](MVP_ACCEPTANCE.md).

References: [ADR 0036](../adr/0036-promotions-and-managed-access.md), [Stripe Checkout discounts](https://docs.stripe.com/payments/checkout/discounts?ui=full-page), [Stripe no-cost orders](https://docs.stripe.com/payments/checkout/no-cost-orders?ui=full-page), [Supabase TOTP MFA](https://supabase.com/docs/guides/auth/auth-mfa/totp).

## Transfer ownership to a business mailbox

Have the business owner verify the intended mailbox, create the account on the target site and sign in once. Confirm the email, Auth project and linked application identity. Replace the single `DCB_ADMIN_OWNER_SUBJECT` secret with the new immutable Auth UID using the deployment procedure above. Never use the email address or application Account ID as the binding. Keep identifiers out of source control and issue reports.

Verify the new owner can complete MFA and manage promotions and developer grants. Confirm the previous sign-in has no separate developer grant if all administrative access should end. Rotation leaves personal accounts, orders and existing promotions intact.

New keepsake promotions use the $14.99 base price, independent of the size of the card box. For example, $5 off a keepsake gives a $9.99 total.

## Artist access

Use **Administration → Open Designer Studio → Artists** after owner verification. A designer receives a separate, expiring grant for selected collections. Leave developer access disabled for an artwork-only commission. See [Designer Studio](DESIGNER_STUDIO.md) for assignment, review and offboarding.

For initial TEST setup only, a verified managed account can confirm its own provider UID through the private session response while no owner binding exists. Compare this with the intended account before provisioning. Only the Cloudflare deployer can set the owner binding. The UID disappears once an owner is provisioned. MFA is still required for promotion changes.
