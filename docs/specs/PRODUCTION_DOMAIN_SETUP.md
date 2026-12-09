# Connect the customer PROD domain

<!-- dcb-prod-hosted-progress-2026-12-09 -->
## Current hosted progress — 9 December 2026

Customer domain **thedigitalcardbox.com** is Active on Cloudflare with a valid HTTPS certificate. The assigned nameservers are installed at the registrar. HTTPS returned 200; the www-only 301 preserved the tested path/query. All 18 retained mail/service/verification records matched on both authoritative Cloudflare nameservers (36 answers), preserving Microsoft 365 and DEV sender DNS.

PR #124 is merged to DEV (`6e6b97d14c3101b513750d3c2e77ab976a06ff3d`), and #125 is merged to UAT (`eecf671d81a1416a74fc970f1517eb32db596ed0`). Both full release/deploy pipelines and public API checks passed. PROD promotion #126 passed full CI and is merged to master (`5bc7ac03d2369bd10d5b6436efc98321fd5f8572`); its checked deployment workflow retains owner-only PROD approval. Existing namespaces/keys and closed intake/live-purchase switches remain.

The owner confirmed PROD Supabase Site URL/redirects are saved. Production authentication sender **auth.thedigitalcardbox.com** is verified in Resend (US East, sending enabled, receiving/click/open tracking disabled). Four additive sender records are verified; no existing root/DEV mail records changed. The domain-restricted sending-only key is saved outside Git in an owner-only file; verified TLS SMTP authentication passed (235), with no email sent. The owner confirmed PROD Supabase custom SMTP is saved; the [private SMTP instructions](../email-templates/supabase-prod-smtp-instructions.txt) remain available for reference. The current plan allows three domains (two used), 100 emails/day and 3,000/month; no plan upgrade was made.

PROD application deployment/actual Hyperdrive Worker spike, password-policy/template/inbox acceptance, managed/independent scheduled backup and complete recovery, SMS, live webhook/runtime-key validation and real purchase/refund/device acceptance remain pending. No recovery timestamp was fabricated, real charge made or manual PROD code deployment performed. PostgreSQL remains the Supabase database; R2 holds encrypted files/backups.
<!-- /dcb-prod-hosted-progress-2026-12-09 -->

7 December 2026. The owner selected **https://thedigitalcardbox.com** for customers. Domain connection and HTTPS acceptance are pending; this guide and the prepared code do not change public DNS or deploy PROD.

## Prepared Cloudflare zone — 9 December 2026

The owner supplied the full registrar export `thedigitalcardbox.com.txt`. Cloudflare Free zone `356f5fdefee0ca6277a265a6ef62764b` is prepared in the PROD Worker's account. All **19** CNAME/MX/SRV/TXT records were imported and verified, including Microsoft 365 mail/DKIM/SPF/DMARC, service discovery and DEV email sending. Mail/authentication records remain DNS-only with their original TTLs and values. The export's two SRV names ending in `.@` were expanded to the apex and checked against the original authoritative nameservers. Registrar SOA/NS and the non-IP `A Parked` placeholder were not imported.

The apex is attached to existing **digitalcardbox-app** through its Worker custom domain. Cloudflare supplies the proxied apex routing record; the prepared `www` rule redirects only that hostname with HTTP 301 to `https://thedigitalcardbox.com`, preserving path/query. The `www` CNAME is proxied with Cloudflare's automatic TTL; this is the sole intended change to an imported record. Exact read-back comparison has no other differences. Customer intake/live purchases remain closed.

**Owner step:** in Cheapnames → thedigitalcardbox.com → DNS → Nameservers, replace `ns45.domaincontrol.com` / `ns46.domaincontrol.com` with **`ashton.ns.cloudflare.com`** and **`tegan.ns.cloudflare.com`**. These are the assigned values for this zone. No parent DS record was observed before preparation. Wait for zone Active and valid HTTPS, then verify the website, redirects, Microsoft 365 and sender DNS again. The agent has not changed registrar nameservers. Backend release, identity/recovery, provider callback and live purchase acceptance remain separate checks.

## Correct environment addresses

| Purpose | Address |
| --- | --- |
| Customer PROD and Supabase PROD Site URL | `https://thedigitalcardbox.com` |
| DEV application | `https://digitalcardbox-app-dev.rcummings71300.workers.dev` |
| UAT / TEST application | `https://digitalcardbox-app-test.rcummings71300.workers.dev` |
| Supabase PROD Project URL / `SUPABASE_URL` | `https://YOUR_PROD_REF.supabase.co` from the new PROD project |
| Retained PROD infrastructure / protected operations | `https://digitalcardbox-app.rcummings71300.workers.dev` |

The `.workers.dev` suffix is Cloudflare infrastructure naming. The environment is determined by the configured Worker: `digitalcardbox-app` is PROD; `digitalcardbox-app-dev` is DEV. The customer domain connects to the PROD Worker only.

## 1. Prepare the DNS zone

Public DNS checked on 7 December lists `ns45.domaincontrol.com` / `ns46.domaincontrol.com`, with apex A records `76.223.67.189` / `13.248.213.45` and `www` pointing to the apex. These are observations before cutover, not target records for the app. The owner manages the domain through Cheapnames.com. Keeping that registrar is fine; a registrar transfer is not required.

1. In Cheapnames.com, open **thedigitalcardbox.com → DNS** and export or record the complete existing DNS zone. Include mail/service subdomains, not just the website's A records.
2. In the **same Cloudflare account that owns the PROD Worker**, open **Domains → Onboard a domain** (some screens say **Add a domain**), enter `thedigitalcardbox.com`, review the plan and import/scan its DNS records.
3. Compare every imported record with the registrar inventory. Preserve Microsoft 365 MX and verification records, existing SPF/DMARC/DKIM, `autodiscover`, and authentication-sender subdomains such as `auth-dev`. A quick scan can miss records. Keep mail/verification hosts DNS-only as required by those services.
4. Record the **two nameservers Cloudflare assigns to this specific zone**. Their values cannot be inferred from the domain name; use exactly those shown in its Overview.
5. If DNSSEC is currently active, follow Cloudflare's migration instructions to turn it off at the registrar before the nameserver change. In Cheapnames.com's **DNS → Nameservers / Change Nameservers** control, replace the current pair with the assigned Cloudflare pair only after the record comparison is complete. If this reseller screen hides that control, use its support to locate the nameserver setting.
6. Wait until Cloudflare reports the zone **Active**. Verify business mail and authentication DNS records after propagation, then re-enable DNSSEC using Cloudflare's instructions if required by the business.

No existing DNS records or nameservers have been changed by this code preparation. [Official Cloudflare onboarding and nameserver instructions](https://developers.cloudflare.com/dns/zone-setups/full-setup/setup/).

## 2. Attach the domain to the PROD Worker

1. In Cloudflare, open **Workers & Pages → digitalcardbox-app → Settings → Domains & Routes → Add → Custom Domain**.
2. Enter **thedigitalcardbox.com** and review Cloudflare's proposed DNS changes. It creates the domain's Worker DNS/TLS connection. Resolve only the conflicting website records it identifies; retain unrelated mail/service records.
3. Wait for the custom domain and HTTPS certificate to become active. Verify that requests reach the intended PROD Worker. Customer intake and live purchases must remain disabled until the separate launch gates pass.
4. Configure **www.thedigitalcardbox.com → https://thedigitalcardbox.com** using Cloudflare's redirect flow. Preserve the path and query. The redirect source needs a proxied DNS record; verify the rule applies only to `www`, including deep links.
5. Verify both HTTPS hostnames, certificate validity, root/deep-link behavior and the correct PROD environment. Leave existing Worker links/callbacks available during the reviewed transition.

Domain setup happens once using the owner's zone permissions. Existing CI tokens remain restricted to their Worker. The tracked configuration intentionally omits `route`/`routes`; the custom domain is managed in the dashboard, preventing DEV/TEST from inheriting it. Keep `workers_dev` available during reconciliation. [Custom Domain setup](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/), [required permissions](https://developers.cloudflare.com/workers/authorization/workers/).

## 3. Coordinate identity and provider URLs

Prepare these in their matching **PROD** accounts, then verify after DNS/HTTPS and the reviewed code are deployed:

| Setting | PROD value |
| --- | --- |
| Supabase Authentication → URL Configuration → Site URL | `https://thedigitalcardbox.com` |
| Supabase app redirects | `/auth/callback`, `/auth/callback?state=*`, `/auth/confirmed`, `/auth/verify`, `/auth/recover`, each on `https://thedigitalcardbox.com` |
| Worker `DCB_AUTH_ORIGIN` | `https://thedigitalcardbox.com` |
| Worker `BILLING_RETURN_ORIGIN` | `https://thedigitalcardbox.com` |
| Worker `DCB_SMS_PUBLIC_ORIGIN` | `https://thedigitalcardbox.com` |
| Stripe live webhook | `https://thedigitalcardbox.com/api/billing/stripe/webhook` |
| PayPal live webhook | `https://thedigitalcardbox.com/api/billing/paypal/webhook` |
| Twilio inbound messaging callback | `https://thedigitalcardbox.com/api/direct/sms/inbound` |

Keep `SUPABASE_URL` as the actual PROD project's `https://YOUR_PROD_REF.supabase.co`, and use that project's publishable key. Google/Apple's provider callback remains `https://YOUR_PROD_REF.supabase.co/auth/v1/callback`. The app supplies per-message signed Twilio status URLs. These are distinct settings; changing Supabase Site URL does not rename its API or connect DNS.

Review any existing secret override for the three app-origin bindings so it cannot supersede the new tracked values. Privately install each new provider listener's own signing secret/Webhook ID. The current app has one Stripe signing-secret binding, one PayPal Webhook ID and one Twilio public origin; it does not automatically verify both old and new listeners/origins. If the old endpoints have received real traffic, first pause new activity and reconcile/drain old orders and message callbacks before changing those values, or implement a separately reviewed overlap mechanism. Keep the old service and credentials available until the transition plan is complete; replacing a secret alone cannot preserve older signed deliveries. Browser sessions are hostname-scoped, so test fresh sign-in on the customer domain. Default customer setup uses only the canonical PROD domain; old exact redirect entries are temporary transition allowances when needed, never DEV/UAT aliases.

See [Supabase project setup](SUPABASE_UAT_PROD_SETUP.md) and [PROD provider setup](PAYMENT_PROVIDER_SETUP_PROD.md). Protected operations continue targeting the existing PROD Worker directly until a separately verified move, so an operations credential is never sent to a domain that is still parked or incorrectly connected.

## 4. Record cutover acceptance

- [ ] Complete DNS inventory reviewed; business mail and sender records preserved.
- [ ] Cloudflare zone Active; apex custom domain attached to **digitalcardbox-app**; valid HTTPS.
- [ ] `www` redirects only to the canonical apex, preserving path/query.
- [ ] Reviewed PROD deployment approved through GitHub; its commit and domain behavior recorded.
- [ ] Supabase signup/confirmation/sign-in/recovery and configured OAuth tested on the customer domain.
- [ ] New checkout returns, webhook verification and SMS links/callbacks tested in their actual allowed modes; previous delivery paths reconciled.
- [ ] DEV/UAT origins and data remain isolated; no production keys/records are replaced.
- [ ] Existing production recovery/security/operations/UAT gates pass before intake or live purchases are enabled.
