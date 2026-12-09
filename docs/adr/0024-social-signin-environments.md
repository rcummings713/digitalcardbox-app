# ADR 0024 — Social sign-in across DEV, UAT and PROD

9 December 2026. Facebook extension: owner requested. UAT shared-test-Auth
exception: explicitly approved by the owner; implementation/read-back pending.

The owner requests Google, Apple and Facebook sign-in in all three environments,
while continuing PROD setup. Facebook uses the existing managed Supabase S256
PKCE/browser-state flow, verified-email identity checks and opaque server sessions.
Roles remain application-owned; do not merge customer records by email or trust
provider/user metadata for authorization. Public buttons follow actual provider
readiness. No OAuth applications/credentials exist yet; registration and real
external acceptance remain necessary.

SQLite 012 and PostgreSQL 006 widen only the auth-flow provider allowlist. Existing
pending Google/Apple flows, encrypted verifiers, sessions, customers and keys are
preserved. Never edit applied migrations. A new PROD schema-manifest-bound
recovery rehearsal is required before deploying that schema-aware runtime.

## Approved UAT configuration

Supabase confirmed that a third free project cannot be created: existing active
DEV and PROD consume the two Free slots. No project was created/paused and no
upgrade was purchased. The owner's current no-upgrade choice remains in force.

| App environment | Approved managed Auth project | App records and keys |
| --- | --- | --- |
| DEV | `khisehiglabbldatbmpl` | Existing DEV store/key, unchanged |
| UAT | `khisehiglabbldatbmpl`, shared test Auth | Existing separate UAT store/key, unchanged |
| PROD | `zkvccrybafxvnyxuocja`, always separate | Existing PROD PostgreSQL/key, unchanged |

The owner approved shared test Auth. DEV/UAT intentionally share test login
identities and provider configuration. Their application records/sessions remain
separate; no content, roles or PROD identity/data is copied. Configure the two
nonproduction app origins explicitly in the test project's redirect allowlist.
For email, use exact DEV/UAT RedirectTo branches in the test templates so each
app receives its own confirmation/recovery link; preserve DEV as fallback and
exclude PROD. OAuth returns remain browser-state/PKCE-bound to their requesting
app. Use separate production provider applications/credentials.

The owner explicitly chose “Share DEV/UAT test Auth; keep PROD separate.”
This supersedes separate UAT Auth-project instructions in ADR 0020 and the
previous setup guides only for the approved Free test arrangement. No UAT
application records, sessions, encryption keys or Stripe sandbox are shared.
A separately paid project remains a future owner decision. The existing
Supabase plugin cannot change Auth settings: the reviewed local helper updates
only the DEV project's redirect allowlist and two shared-test templates, with
private short-lived Management API authorization and verified read-back, before
installing DEV Auth's URL/publishable key into the separate UAT Worker.
