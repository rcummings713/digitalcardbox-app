# ADR 0006 DEV, TEST and PROD deployment workflow

## 12 December 2026: automatic PROD deployments until further notice

The owner explicitly requested removing the per-deployment approval policy for
now. PROD has no required reviewers or wait timer. A checked `master` build
deploys automatically through GitHub Actions. This supersedes older manual
PROD-deployment approval references throughout the repository. There is no
scheduled expiry; restore required reviewers only when the owner requests it.

Keep the existing master PR/Build protections, master-only PROD environment
branch policy, checked artifacts, stale-commit rejection, environment-scoped
credentials and storage isolation. Feature/provider acceptance, recovery,
customer-intake controls and paid-service decisions remain separate requirements.
The live environment was updated in place and read back: same environment ID,
no required-reviewer rule, and the existing `master` branch policy retained.
To restore the former gate, add `rcummings713` as a PROD required reviewer with
self-review allowed; preserve the existing branch policy and secrets.

4 December 2026: [ADR 0018](0018-environment-promotion-and-recovery.md) extends the existing routes to connected TEST and guarded PROD backends with isolated storage. The original branch rules and owner-only PROD approval remain unchanged. The owner now requests promotion to all three environments; that does not waive configuration or customer-intake gates.

**Status:** Accepted and configured; Worker-specific CI tokens installed, DEV/TEST deployments verified, and legacy Git-build disconnection confirmed by the owner. Checked master builds deploy to PROD automatically under the 12 December owner instruction.
**Date:** 13 October 2026. **Owner:** rcummings713, sole repository contributor.

## Decision

Keep one GitHub repository and use GitHub Actions to build and route static UI deployments to separate Cloudflare Workers:

| Source | GitHub environment | Cloudflare target |
| --- | --- | --- |
| `dev` | DEV | The stable connected `digitalcardbox-app-dev` Worker main deployment |
| `feature/` prefix, including nested branch names | DEV | A named preview under `digitalcardbox-app-dev` |
| `develop` | TEST | The stable `digitalcardbox-app-test` Worker |
| `release/` prefix, including nested branch names | TEST | A named preview under `digitalcardbox-app-test` |
| `master` | PROD | Existing `digitalcardbox-app` Worker, automatically after required checks |

Other branches, pull request events and tags build without deployment. Deleted-branch push events skip jobs so the default-branch fallback cannot select a production deployment. Hash-qualified preview names prevent similar, long or nested branch names from colliding or entering shell commands. PROD's GitHub environment permits only the `master` branch.

Promote a tested release by merging it into `master`; PROD deploys automatically after the required build succeeds. The recorded deployment commit/version identifies what is actually live while a build or deployment is pending. A stale deployment must fail when `master` has moved. The checked build artifact is passed to deployment rather than rebuilt.

## Solo contributor controls

Master requires a pull request and the Build check, with **zero required PR reviewers**. The owner can merge their own PR after checks pass. DEV, TEST and PROD have no required deployment reviewers under the current owner instruction. The PROD environment continues to permit only `master`.

## Isolation and cutover

Preserve the existing customer URL and application source when installing the pipeline. Bootstrap `master` from the current production history, separately from the feature UI work, make it the default branch, and create `develop` from that bootstrap source. Retain the old `main` branch as a frozen legacy reference during the Cloudflare build-integration cutover. Keep future feature UI changes off master until release promotion.

GitHub environments hold the account ID variable and environment secret `CLOUDFLARE_API_TOKEN`. Cloudflare's current local OAuth session is not an appropriate long-lived CI credential. The existing Git-connected Cloudflare automatic builds must be disabled so they cannot bypass the checked GitHub Actions deployment path. Do not delete or disable the live Worker. The owner confirmed this repository disconnection was completed. The local OAuth session cannot independently read Workers Builds configuration (HTTP 403), so the cutover record relies on that dashboard confirmation.

Workers, preview URLs and deployment targets are separate. This static setup adds no database, authentication, private storage, AI secret or live payment route. Future bindings and PostgreSQL instances must be explicitly scoped to the environment under DATA_MODEL.md and ADR 0005. Use three distinct account-owned API tokens scoped through Specified Workers / Individual Workers Editor to the matching existing DEV, TEST or PROD Worker. Cloudflare supports individual Worker scopes; distinct GitHub secret slots alone do not restrict an account-wide token. No whole-account or zone policy is granted for this static setup. The broad Edit Cloudflare Workers template is inappropriate when other projects share the account. Creating additional Workers or adding custom domain routes requires a separate, explicitly scoped setup action; it is not permission granted to the current deployment tokens. Only trusted branch pushes deploy, and pull requests never receive deployment secrets.

## Consequences

Use disposable HTTPS `workers.dev` URLs now and attach the final domain to PROD later. Features and release candidates have independent preview URLs. Record each deployment's environment, commit SHA and URL; restore a previous master commit through the checked PR/build workflow for application rollback, then verify its automatic PROD deployment. Database rollback remains a separate runbook.

This decides the static UI deployment pipeline only. The production server/runtime spike in ADR 0001 remains open, and the private MVP release gates are unchanged. See [the environment runbook](../../planning/ENVIRONMENTS.md).


## 11 November 2026: stable DEV integration target

The owner requests the connected backend at the main DEV Worker address for a permanent Stripe sandbox endpoint. Add `dev` as a DEV-only integration branch: `deploy --config wrangler.dev.jsonc --name digitalcardbox-app-dev`. The existing DEV-scoped CI token deploys it; GitHub builds with connected/server data mode and runs the same checks as feature deployments. Cloudflare labels this Worker's main deployment “Production”; this is still the DEV Worker and never the customer PROD target. Feature previews remain isolated. `develop`/release and `master` routing/owner approval are unchanged.

Stable DEV uses its own Durable Object namespace and the existing `shared-review-v1` object name, repository migrations and stored encryption key. The previous static baseline had no backend records. This deployment initializes a new DEV test store; it does not copy, delete, expire or rebind the existing preview's records, links, sessions, keys or secrets. Existing preview invitations continue at their original origin. New DEV invitations and checkout returns use the stable DEV origin. Operator access is privately configured on the main Worker before backend release. Future updates to `dev` preserve its namespace and key. Stripe sandbox credentials remain owner-provided; live keys/events stay rejected.


## 7 December 2026: owner-selected customer production domain

Customer PROD uses `https://thedigitalcardbox.com`. The prior `digitalcardbox-app.rcummings71300.workers.dev` URL is the PROD Worker's infrastructure hostname; its suffix never denoted DEV. Prepare PROD auth, checkout-return and SMS origins for the customer domain, while retaining existing infrastructure/callback availability during a coordinated cutover. DEV and TEST remain on their respective isolated Worker origins. Supabase's PROD Project URL stays its own `https://<prod-ref>.supabase.co`; only application Site URL/redirects use the customer domain.

Public DNS on 7 December still lists `ns45.domaincontrol.com` / `ns46.domaincontrol.com`; Cloudflare zone activation/custom-domain/TLS acceptance is pending. Follow [domain setup](../specs/PRODUCTION_DOMAIN_SETUP.md), preserving current business-mail records. Configure the custom domain once in the owner's Cloudflare console rather than widening Worker-specific CI tokens or adding inherited top-level routes. Normal code promotion retains master/owner approval and closed intake/live-purchase gates. This preparation does not deploy, alter public DNS or claim the domain is connected.
