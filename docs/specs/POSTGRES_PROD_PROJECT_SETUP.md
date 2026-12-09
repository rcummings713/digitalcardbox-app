# Create the production Supabase project

5 December 2026. This is the owner setup step for the PostgreSQL migration;
creating the project does not switch the running application or copy DEV data.

**Already created on 7 December:** `TheDigitalCardBox PROD`, project `zkvccrybafxvnyxuocja`, API URL `https://zkvccrybafxvnyxuocja.supabase.co`. Keep it; do not repeat project creation. See [current setup status](SUPABASE_UAT_PROD_SETUP.md). The instructions below are retained for reference.

1. Open https://supabase.com/dashboard and choose the business-owned organization.
2. Select **New project** and name it **TheDigitalCardBox PROD**.
3. Generate a strong database password and save it in the business password
   manager. Never post it, a connection string containing it, or secret API keys
   in chat/issues/source code.
4. Choose a US East region if available. Complete project creation and wait for
   the project to become ready.
5. Under the project's API settings, copy its **Project URL**, in the form
   `https://<project-ref>.supabase.co`. This URL identifies the project and can
   be provided to the developer without disclosing its private credentials.
6. Keep the **publishable** API key available for the authentication setup. Keep
   secret/service-role keys private; the application does not need those keys
   to connect to PostgreSQL.
7. The **Connect** panel has database connection details. Do not copy the project
   administrator connection into the Worker. The migration installs a separate
   restricted application database role; the administrator connection is used
   only by the private migration/setup tooling.

Keep the existing DEV project unchanged. Do not run a reset, delete the old
Cloudflare store, or enable production customer intake during preparation.

Before public customer use, select and verify a managed backup plan, configure
independent protected exports and rehearse recovery of database, private media
and encryption keys. Check the provider's current plan details before purchase:
[Supabase backup documentation](https://supabase.com/docs/guides/platform/backups).

Private database/Hyperdrive credential installation and the final cutover follow
the tested migration; no keys need to be sent in chat.
