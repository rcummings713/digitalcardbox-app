# Connect the customer PROD domain

**Deployment policy — 12 December 2026:** at the owner's explicit request,
checked `master` builds now deploy to PROD automatically, with no required
reviewer step. [ADR 0006](../adr/0006-deployment-environments.md) supersedes older
per-deployment approval references. Master PR/Build checks, the master-only
PROD environment rule, separate credentials/data, and feature/provider/recovery
acceptance remain required. Restore deployment reviewers only on a later owner
request.


<!-- dcb-prod-hosted-progress-2026-12-09 -->
## Current hosted progress — 9 December 2026

The owner approved and the normal GitHub workflow deployed master `5bc7ac03d2369bd10d5b6436efc98321fd5f8572` ([successful PROD run](https://github.com/rcummings713/digitalcardbox-app/actions/runs/48334600470)). The actual Worker reaches Supabase PostgreSQL through the restricted Hyperdrive binding, reports schema version 5 and private artwork storage, and keeps customer intake/new purchases closed. Existing DEV/UAT releases and namespaces/keys remain intact. The customer domain/TLS are Active; HTTPS and the www path/query redirect passed. All 36 retained mail/service DNS answers matched the owner export across both authoritative nameservers. A stale local resolver may still need propagation; checks used normal TLS verification with public DNS resolution.

The actual PROD restricted Stripe key verifies all four exact active one-time USD live prices. Live webhook `we_1Ukmre34ZfXpgY0vID6eHggE` is enabled at `https://thedigitalcardbox.com/api/billing/stripe/webhook`, snapshot API version `2026-10-28.endive`, with all eight required events; its private signing secret is installed. Runtime settings read back matched, and an unsigned callback is rejected (400). No live purchase/refund or actual Stripe-origin notification/device acceptance has occurred. Cards, Apple Pay, Google Pay and Amazon Pay are enabled in each matching account; displayed availability is still device/provider dependent. PayPal product checkout remains deferred.

The owner confirmed PROD Supabase Site URL/redirects, custom SMTP, confirmation/reset templates, required email confirmation and minimum password length 12 are saved. These hosted settings are owner-confirmed, not plugin inspection. The production sender `auth.thedigitalcardbox.com` is verified, its sending-only domain-restricted credential stays outside Git, and verified-TLS SMTP authentication passed (235). Actual inbox/login/reset acceptance remains. No email has been sent by these setup checks.

**Owner cost decision:** keep Supabase Free; do not require/purchase Pro or paid PITR now. [ADR 0023](../adr/0023-free-tier-production-recovery.md) defines a separate `free_pilot` recovery mode. A real fresh encrypted PROD application export restored into an isolated PostgreSQL **17.12** cluster with private Unix sockets/no TCP; all 41 table counts, migration digests, project identity and stable key fingerprint matched. Cleanup completed and only the separate authenticated pilot receipt was recorded. Full `recovery_verified_at` remains unset. This is application-database coverage, excluding managed Auth, R2 media, deletion-aware full recovery and scheduled independent backups. Export before/after controlled PROD tests; no paid project or DEV pause was needed.

The next reviewed release prepares PROD `DCB_RECOVERY_PROFILE=free_pilot` and enables intake/live-purchase switches only with a valid recent project/key/migration-bound receipt. Missing, altered or expired evidence fails closed; signed callbacks remain available during a pause. The currently deployed guarded code is unchanged. Actual signup/inbox/session, live checkout/settlement/refund and wallet/device acceptance follow the owner's approval of that new deployment. Full public-launch/operations stories remain open.

No Twilio account exists. [Exact free signup and later PROD service/sender steps](TWILIO_PROD_SETUP.md) distinguish the current 30-day predefined-content trial from real custom OTP/card-link sending. Do not buy a number, upgrade or enable PROD texts yet. DEV/UAT retain their outboxes; no fake PROD delivery is substituted. PostgreSQL remains the database; private R2 stores artwork/backups.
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
- [ ] Checked PROD deployment completed automatically through GitHub; its commit and domain behavior recorded (ADR 0006, 12 December policy).
- [ ] Supabase signup/confirmation/sign-in/recovery and configured OAuth tested on the customer domain.
- [ ] New checkout returns, webhook verification and SMS links/callbacks tested in their actual allowed modes; previous delivery paths reconciled.
- [ ] DEV/UAT origins and data remain isolated; no production keys/records are replaced.
- [ ] Existing production recovery/security/operations/UAT gates pass before intake or live purchases are enabled.
