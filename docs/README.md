# Documentation map

- [Google sign-in branding and provider icons](specs/GOOGLE_SIGNIN_BRANDING.md) —
  DEV/UAT/PROD names, verification, free setup and custom-domain cost boundary.

- `specs/LOCAL_API.md`: local persistent host/guest API and test boundaries.
- `adr/0008-local-backend-review.md`: isolated local backend while production adapters remain open.
- `specs/UI_DESIGN.md`: current application pages and UI-first review boundaries.
- `../planning/UI_REVIEW.md`: owner review sequence, decisions and issue mapping.
- `adr/0007-ui-first-design-review.md`: account-free UI before backend implementation.
- `specs/PRODUCT.md`: product behavior and October boundaries.
- `specs/MVP_ACCEPTANCE.md`: release gates and test matrix.
- `specs/SECURITY_PAYMENT.md`: authentication, external gift handoff and privacy rules.
- `specs/DATA_MODEL.md`: PostgreSQL tables, relationships, constraints, transactions, retention and separate future purchase/gift ledgers.
- `adr/`: ADR 0001 leaves runtime open until October 14; ADR 0004 records TheDigitalCardBox naming; ADR 0005 selects database design with provider/deployment subject to the spike.
- `../planning/DATABASE_BACKLOG_AUDIT.md`: database coverage, issue mapping and redundancy decisions.
- `reference/`: the current Word financial, system, timeline, executive, journey and question documents. Keep these files in version control and revise them when the product decisions change.

When an implementation detail changes, update the relevant spec, ADR, affected reference document and GitHub issue in the same pull request.

- [Reviewed provider gift handoffs](specs/GIFT_ROUTING.md) — actual Cash App/Venmo profile navigation, Zelle bank guidance, fictional recipient previews and matching boundaries.


- [Card media and AI key setup](specs/CARD_MEDIA.md): curated store, moderated generation, quotas and private feedback. [ADR 0009](adr/0009-hosted-dev-media.md) extends the shared backend to isolated DEV for live QR invitations.


- [Stripe sandbox product checkout and exact key setup](specs/PRODUCT_CHECKOUT.md); [ADR 0012](adr/0012-product-checkout-sandbox.md) records isolated DEV scope and refund/access policy.

- [Standalone cards and text delivery](specs/DIRECT_CARD_SMS_SETUP.md) — no-account flow, SMS setup, customer support and sandbox purchase/refund tests.

- [Production setup and exact provider configuration](specs/PRODUCTION_SETUP.md).
- [Persistent storage, encrypted backups and recovery](specs/BACKUP_RECOVERY.md); [ADR 0018](adr/0018-environment-promotion-and-recovery.md).

- [Sandbox product checkout and Stripe key setup](specs/PRODUCT_CHECKOUT.md); [ADR 0012](adr/0012-product-checkout-sandbox.md) records isolated DEV scope and refund/access policy.

- [All requested payment methods and exact account/API registration](specs/PAYMENT_PROVIDER_SETUP.md); [ADR 0016](adr/0016-payment-methods.md) adds opt-in Amazon Pay and direct PayPal sandbox product purchases while retaining the four external gift routes.
  Environment instructions: [DEV](specs/PAYMENT_PROVIDER_SETUP_DEV.md), [UAT / TEST](specs/PAYMENT_PROVIDER_SETUP_UAT.md), [PROD](specs/PAYMENT_PROVIDER_SETUP_PROD.md). Each guide separates owner account tasks from developer prerequisites and release checks.

- [Create UAT and PROD Supabase projects](specs/SUPABASE_UAT_PROD_SETUP.md) — owner setup, exact URLs and private credential handling.
- [ADR 0020: payment production preparation](adr/0020-payment-production-readiness.md) — implemented preparation and open launch gates.

- [Connect the customer PROD domain](specs/PRODUCTION_DOMAIN_SETUP.md) — `https://thedigitalcardbox.com`, DNS/HTTPS and coordinated callback cutover.

- [Promotions and administration setup](specs/PROMOTIONS_AND_ADMIN_SETUP.md) and [ADR 0036](adr/0036-promotions-and-managed-access.md) describe customer codes, complimentary checkout, and owner-managed developer access.

- [Designer Studio](specs/DESIGNER_STUDIO.md) covers artist access, desktop tools, publishing and recovery under [ADR 0038](adr/0038-designer-studio.md).
