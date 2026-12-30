# ADR 0036 — Owner-managed promotions and delegated production access

Date: 18 December 2026. Status: implemented on a feature branch, provider and hosted acceptance pending.

The business owner wants a $1 holiday greeting-card offer, reusable marketing and targeted codes, and complimentary checkout for the owner and approved developers. UAT remains the environment for complete simulated payment processing.

## Promotions

Billing owns the promotion and redemption records. The owner's management page creates codes for a fixed final price, fixed USD reduction or percentage reduction, with an explicit audience, product, date window and finite usage limit. Public codes can be shared with customers, including anonymous guests. Customer-specific codes bind to an existing verified application account. Internal codes require the owner or an active developer grant and a provider-verified TOTP MFA session. The latter may cover cards and keepsakes and must result in a complimentary order. A customer enters the code before proceeding to the hosted checkout.

An immutable redemption snapshot stores the original and effective cent amounts, promotion code, order reference and restricted identity where applicable. The existing order's base price and provider Price ID stay intact, including historical $4.99 purchases and scheduled configured price changes. Existing unattempted Personal Card quotes may receive a code before checkout begins. Event purchases freeze the code at quote creation. A quote reserves one use. Repeated requests reuse the reservation, concurrent quotes cannot exceed the limit, and pausing or expiry prevents new reservations. Abandoned reservations count toward the limit to preserve the quoted terms and avoid oversubscription. Only completed orders count as completed redemptions.

Positive discounted purchases support eligible Stripe methods and configured PayPal product checkout. For Stripe, the server verifies the base Price and creates an attempt-scoped, single-use fixed-amount coupon using the same durable retry identity. The authoritative hosted session must match the original subtotal, discount, actual total, currency, order, item and attempt. For a complimentary Stripe order, verified completion with zero total and no PaymentIntent unlocks the existing entitlement. PayPal requires a positive amount. Existing signed callbacks, authorization, explicit card Send and refund/dispute checks remain. Compliments record zero actual sales, are ineligible for refunds, and never claim that an external gift transferred or that money was charged. Pricing and promotion records remain environment-isolated.

## Managed access

The owner is bootstrapped by the exact managed Auth subject in the environment-specific DCB_ADMIN_OWNER_SUBJECT binding. The existing configured issuer and verified application identity bridge must match. Owner and developer accounts remain normal customer accounts with a separate application authorization grant. The existing production restriction on legacy review-administration endpoints stays in force.

The owner visits the management portal at /admin, enrolls or verifies a Supabase TOTP authenticator, and manages promotions and named, expiring developer grants. Developer grants bind a verified application's account ID to its issuer and subject and are checked at each use. Developer access permits internal complimentary checkout and read-only, sanitized Stripe readiness diagnostics. It cannot create promotions, grant roles, inspect other customers' private content or initiate refunds. Only the owner can grant or revoke a developer. Revocation prevents new protected actions immediately. A previously issued hosted checkout may still complete for its already-authorized purchase. No app role grants GitHub, Cloudflare, Supabase or Stripe console access.

Managed Auth verifies the enrolled factor and issues the AAL2 session. The server keeps provider access/refresh tokens encrypted behind the existing HttpOnly session cookie. Administrator endpoints independently enforce MFA, role and CSRF. Initial enrollment requires recent first-factor verification. Changes are audited, and recovery of a lost authenticator belongs to the business-controlled Auth account process.

Migration 018 (SQLite) and 012 (PostgreSQL) add the separate identity and Billing records without rewriting existing orders. DCB-E02 #72, DCB-E10 #103–105 and DCB-E21 #111 own their respective behavior. DCB-E18 retains database migration and recovery acceptance.

## Temporary administration on stable DEV, 30 December 2026

ADR 0038 records a time-limited DEV exception for #72. The business owner retains access. A second, independent private setting can give the current Studio tester full DEV administration through the existing expiry. The tester verifies their own authenticator and can manage promotions, discounts, sending pauses, developer and artist access, assignments, publication and template recovery. The deployment grants no operator role. The exception applies only to stable DEV, including when DEV and UAT share a sign-in provider.
