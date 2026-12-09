# Create Supabase projects for UAT and PROD

<!-- dcb-prod-hosted-progress-2026-12-09 -->
## Current hosted progress — 9 December 2026

Customer domain **thedigitalcardbox.com** is Active on Cloudflare with a valid HTTPS certificate. The assigned nameservers are installed at the registrar. HTTPS returned 200; the www-only 301 preserved the tested path/query. All 18 retained mail/service/verification records matched on both authoritative Cloudflare nameservers (36 answers), preserving Microsoft 365 and DEV sender DNS.

PR #124 is merged to DEV (`6e6b97d14c3101b513750d3c2e77ab976a06ff3d`), and #125 is merged to UAT (`eecf671d81a1416a74fc970f1517eb32db596ed0`). Both full release/deploy pipelines and public API checks passed. PROD promotion #126 passed full CI and is merged to master (`5bc7ac03d2369bd10d5b6436efc98321fd5f8572`); its checked deployment workflow retains owner-only PROD approval. Existing namespaces/keys and closed intake/live-purchase switches remain.

The owner confirmed PROD Supabase Site URL/redirects are saved. Production authentication sender **auth.thedigitalcardbox.com** is verified in Resend (US East, sending enabled, receiving/click/open tracking disabled). Four additive sender records are verified; no existing root/DEV mail records changed. The domain-restricted sending-only key is saved outside Git in an owner-only file; verified TLS SMTP authentication passed (235), with no email sent. The owner confirmed PROD Supabase custom SMTP is saved; the [private SMTP instructions](../email-templates/supabase-prod-smtp-instructions.txt) remain available for reference. The current plan allows three domains (two used), 100 emails/day and 3,000/month; no plan upgrade was made.

PROD application deployment/actual Hyperdrive Worker spike, password-policy/template/inbox acceptance, managed/independent scheduled backup and complete recovery, SMS, live webhook/runtime-key validation and real purchase/refund/device acceptance remain pending. No recovery timestamp was fabricated, real charge made or manual PROD code deployment performed. PostgreSQL remains the Supabase database; R2 holds encrypted files/backups.
<!-- /dcb-prod-hosted-progress-2026-12-09 -->

7 December 2026. Use two separate business-owned projects. Keep the existing DEV project `khisehiglabbldatbmpl` unchanged. Creating these projects prepares infrastructure; it does not deploy the application, migrate DEV data or enable real payments.

## Current setup — 7 December 2026

The connected Supabase account now contains both DEV and PROD in organization `gedwmwxkvfmporymvbvp`:

| Environment | Current project name | Project URL | Status |
| --- | --- | --- | --- |
| DEV | `rcummings713's Project` | `https://khisehiglabbldatbmpl.supabase.co` | Existing project retained; healthy; data/settings/keys unchanged |
| PROD | `TheDigitalCardBox PROD` | `https://zkvccrybafxvnyxuocja.supabase.co` | Created in US East (`us-east-1`); healthy PostgreSQL 17.12.0.002 |
| UAT | Not created by this setup | Pending | Requires its own later setup/cost check |

Supabase quoted **$0/month** for this PROD project on the current Free plan. No paid upgrade or backup/PITR purchase was made. That quote is not production recovery acceptance.

**Two display-name edits remain in the dashboard.** The connected plugin has no organization/project rename action:

1. Open [Organization → General settings](https://supabase.com/dashboard/org/gedwmwxkvfmporymvbvp/general), set **Organization name** from `TheDigitalCardBox DEV` to **TheDigitalCardBox**, and save.
2. Open [the existing DEV project's General settings](https://supabase.com/dashboard/project/khisehiglabbldatbmpl/settings/general), change its project name from `rcummings713's Project` to **TheDigitalCardBox DEV**, and save. Retain its project reference/API URL, keys and database; a second empty DEV project is unnecessary.

PROD application schema initialization is verified: four immutable repository migrations, eight private module schemas, 41 tables and 51 foreign keys. Browser `anon`/`authenticated` roles have no schema access; no customer/test-account data was seeded. A repeatable provisioning fix pins the artwork helper function to `pg_catalog`; the final Supabase security check reports no findings. Foreign-key index/load review remains open; unused-index notices are expected on an empty database and are not a reason to drop constraints/indexes.

**9 December runtime update:** all five existing migration digests are verified, and the restricted `dcb_runtime` login plus environment/key/auth-issuer identity are installed. An actual runtime connection passed with TLS certificate and hostname verification using the official Supabase CA; runtime cannot modify migration/recovery metadata or rewrite audit/provider-event history. Browser private-schema usage remains zero and the security advisor reports no findings. Existing encryption/recovery keys were preserved.

**9 December Cloudflare update:** Hyperdrive `81941ebdc42b4161848181964247e181` uses this Supabase PostgreSQL origin with the restricted login, trusted CA, `verify-full`, disabled caching and a five-connection limit. The owner activated R2, and private artwork/backup buckets now exist with public access disabled. R2 stores files, not database records. The customer DNS zone and website routes are prepared with all 19 exported records preserved, including Microsoft 365 and DEV sender records.

**Still pending:** reviewed deployment of the PROD-only Hyperdrive binding, complete backups/recovery, Supabase Auth Site URL/redirects/email policy/SMTP and optional OAuth credentials, registrar nameserver change/HTTPS and approved application deployment. The plugin cannot edit hosted Auth settings. Customer-intake/live-purchase flags remain closed. The application database is prepared, not a customer-ready release.

For PROD, use this same new project for Auth and PostgreSQL. Its API URL is `https://zkvccrybafxvnyxuocja.supabase.co`; its application Site URL is **https://thedigitalcardbox.com**. Do not create another PROD project when following the general instructions below.

## Payment schema update — 8 December 2026

Repository migration **005** is now applied and verified on PROD, with SHA-256
`d0e9a25d44042161d38591e505c822e534a2ab84707b99b01602787a343c9bbe`.
It permits standalone Stripe/PayPal attempts without changing the four baseline
migrations or existing records. The application ledger now contains versions
1–5; the provider constraint allows only `stripe`/`paypal`, standalone orders
remain empty, browser schema grants remain zero and Supabase’s completed
security check reports no findings. No runtime credentials, account activation,
customer intake or deployments were enabled by this schema change.

## 1. Create missing projects only

1. Sign in to [Supabase Dashboard](https://supabase.com/dashboard) with the business owner's account and select the business's organization.
2. Choose **New project**. Create only missing projects below, one at a time; PROD already exists as recorded above. Generate a different strong database password for each and save it in the business password manager.

| Setting | UAT | PROD |
| --- | --- | --- |
| Project name | `TheDigitalCardBox UAT` | `TheDigitalCardBox PROD` |
| Region | US East, if available | US East, if available |
| Purpose | Separate acceptance-test identities; synthetic test data | Real customer identities and the approved PostgreSQL application database |
| Application Site URL | `https://digitalcardbox-app-test.rcummings71300.workers.dev` | `https://thedigitalcardbox.com` |
| Payment mode | Stripe/PayPal sandbox | Live mode only after the production release is approved |

3. Review the current plan price, availability and backup options before confirming any paid purchase. PROD requires an approved recovery plan before customer use; see [Supabase backups](https://supabase.com/docs/guides/platform/backups). Project creation alone is not backup/restore acceptance.
4. Wait for each project to finish provisioning. For PROD, confirm PostgreSQL **17 or later**, as required by the prepared production migration tooling; if the version is unclear, leave the database untouched and have the developer verify it.
5. In each project's **Connect** panel or **Project Settings → API**, copy its **Project URL**, for example `https://YOUR_PROJECT_REF.supabase.co`. Record which URL belongs to which environment.
6. In **Settings → API Keys**, find the project's **publishable key** (`sb_publishable_…`). Retain it for that environment's server configuration. Do not use a secret/service-role API key as the publishable key. [Supabase API keys](https://supabase.com/docs/guides/api/api-keys).

The same owner login/organization can manage both projects. Their passwords, keys, users and data remain separate. The UAT project's PostgreSQL database does not automatically replace the existing UAT application store; that would be a separately reviewed migration. PROD uses the same new PROD project for managed Auth and the prepared PostgreSQL backend, not a second Auth-only project.

## 2. Set UAT authentication URLs

Open **TheDigitalCardBox UAT → Authentication → URL Configuration**.

Set **Site URL**:

```text
https://digitalcardbox-app-test.rcummings71300.workers.dev
```

Add these **Redirect URLs**:

```text
https://digitalcardbox-app-test.rcummings71300.workers.dev/auth/callback
https://digitalcardbox-app-test.rcummings71300.workers.dev/auth/callback?state=*
https://digitalcardbox-app-test.rcummings71300.workers.dev/auth/confirmed
https://digitalcardbox-app-test.rcummings71300.workers.dev/auth/verify
https://digitalcardbox-app-test.rcummings71300.workers.dev/auth/recover
```

The callback state pattern is limited to the application's OAuth state query. Keep the host and callback path exact; do not allow every `workers.dev` host or add DEV/PROD URLs to UAT. The developer must verify the provider's actual redirect match during OAuth acceptance. [Supabase redirect configuration](https://supabase.com/docs/guides/auth/redirect-urls).

## 3. Set PROD authentication URLs

Open **TheDigitalCardBox PROD → Authentication → URL Configuration**.

Set **Site URL**:

```text
https://thedigitalcardbox.com
```

Add these **Redirect URLs**:

```text
https://thedigitalcardbox.com/auth/callback
https://thedigitalcardbox.com/auth/callback?state=*
https://thedigitalcardbox.com/auth/confirmed
https://thedigitalcardbox.com/auth/verify
https://thedigitalcardbox.com/auth/recover
```

The owner selected **https://thedigitalcardbox.com** as the canonical customer PROD origin. Configure these PROD values now; sign-in/email acceptance waits until DNS, the PROD Worker and HTTPS are connected. DEV and UAT retain their own Worker origins. See [Connect the production domain](PRODUCTION_DOMAIN_SETUP.md).

**Project URL is different:** keep `SUPABASE_URL` as the new PROD project's `https://YOUR_PROD_REF.supabase.co`. Put `https://thedigitalcardbox.com` in **Authentication → URL Configuration → Site URL**, not in the Supabase Project URL/API setting. Google/Apple OAuth still returns first to `https://YOUR_PROD_REF.supabase.co/auth/v1/callback`. If existing PROD-only Worker redirect entries have already been used, retain them temporarily while prior links/flows expire; new setup uses the customer-domain entries above.

## 4. Configure email/password separately in both projects

For each project, open **Authentication → Sign In / Providers → Email** (the Dashboard may label this **Providers → Email**):

1. Enable email/password sign-in and **require email confirmation**.
2. Use a minimum password length of **12** characters and keep secure password/email changes enabled. Use available password-protection controls without disabling confirmation to bypass a delivery problem.
3. Open **Authentication → Emails → SMTP Settings** and configure an approved, environment-specific sender/provider credential. Use separate UAT and PROD sender identities. The production sender must be verified before customer email use.
4. Install the application's confirmation and recovery templates from `docs/email-templates/`, preserving the application links and token-hash variables. Have the developer review the selected project's Site URL before sending.
5. Keep link click/open tracking disabled for authentication mail and use the email provider's verified SPF/DKIM/DMARC setup. Retain existing business mail records when adding a sending subdomain.
6. After the corresponding backend is deployed, test signup → inbox delivery → confirmation → sign-in → sign-out → reset → sign-in with the new password using addresses you control.

Supabase's default sender is restricted and is not the production email service; custom SMTP is required for normal user delivery. [Supabase SMTP setup](https://supabase.com/docs/guides/auth/auth-smtp).

## 5. Optional Google and Apple account sign-in

These are **sign-in providers**, separate from Apple Pay/Google Pay purchase wallets.

- **Google:** Create a business-owned Web OAuth client for each environment and put that client's ID/secret in the matching Supabase project's Google provider. The Google-authorized redirect URI is `https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback`, using that project's own reference. It is not the application's `/auth/callback` URL. Complete the provider's audience/publishing requirements before customer launch. [Supabase Google setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google).
- **Apple:** If Sign in with Apple is required, complete Apple Developer enrollment and configure the appropriate Services ID, key and client secret for the selected Supabase project. Use its exact Supabase callback, keep the signing key private and plan secret renewal. Email sign-in can be prepared while Apple enrollment is pending. [Supabase Apple setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-apple).

## 6. What to give the developer next

You can reply in chat with only:

```text
UAT Project URL: https://YOUR_UAT_REF.supabase.co
PROD Project URL: https://YOUR_PROD_REF.supabase.co
```

Keep database passwords, credential-bearing connection strings, SMTP passwords and secret/service-role keys in private storage. The publishable key is not an administrator credential, but configure it through the environment's reviewed secret-entry procedure rather than posting any keys here.

The developer then installs the two projects' values under the same binding names in different environments:

| Binding | UAT / TEST | PROD |
| --- | --- | --- |
| `SUPABASE_URL` | UAT Project URL | PROD Project URL |
| `SUPABASE_PUBLISHABLE_KEY` | UAT publishable key | PROD publishable key |
| `DCB_AUTH_ORIGIN` | Stable TEST origin above | Approved stable PROD origin above |

For PROD, database migrations, the restricted database runtime role, Hyperdrive, private media storage and a recovery rehearsal also remain necessary. Those are developer setup tasks and use privately entered database credentials; the Worker must not receive the Supabase database administrator password. No project reset or DEV-data copy is part of these instructions.

## Completion checklist

- [ ] Both projects exist and their URLs are recorded against the correct environment.
- [ ] Database passwords are saved privately and DEV is unchanged.
- [ ] Site URLs and redirects are set separately.
- [ ] Email confirmation remains required; SMTP/template preparation is recorded.
- [ ] UAT/PROD Google and Apple sign-in status is recorded, including any pending setup.
- [ ] PROD backup/recovery plan is selected before customer activation.
- [ ] Only the two Project URLs are sent back; private credentials stay private.
- [ ] Developer-run backend, identity, recovery and payment acceptance remain separate from project creation.
