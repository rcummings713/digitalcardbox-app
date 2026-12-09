# ADR 0023 — Free-tier production recovery

9 December 2026. Status: owner cost decision accepted; implementation and actual local restore verified; reviewed release/activation pending.

## Decision

The owner explicitly declined paid Supabase upgrades until the application is
working in PROD and attracting real users. Keep the existing Supabase Free
project, PostgreSQL/Hyperdrive and existing private R2 resources. Do not require
Pro, buy infrastructure, pause DEV or replace any data/key to run the first
production verification. This supersedes the paid-managed-backup prerequisite
for this free-tier stage; other authorization/payment/data protections remain.

Prepare a free local recovery rehearsal using PostgreSQL 17 client/server tools
already installed on the owner's machine. Authenticate a real encrypted PROD
application export before restoring it into a disposable local cluster with
private Unix sockets and no TCP listener. Verify migration digests, deployment
identity/key fingerprint and all application table counts. Clean up only that
disposable cluster; never restore into or delete anything from PROD/DEV/UAT.

Use an explicit `DCB_RECOVERY_PROFILE=free_pilot` production setting. The existing
default managed profile continues requiring `recovery_verified_at`; do not fill
that field from a partial/local check. The free profile requires a separate
recent, authenticated application-recovery receipt tied to the exact PROD
project, stable field-key fingerprint and migration manifest. Its HMAC uses the
existing separate backup key. Missing/invalid/stale receipts fail closed. Only
the private maintainer tool can record evidence after a successful real restore.

Keep private encrypted exports locally and in the existing private backup bucket,
with read-back checksum checks. Export before/after controlled production test
sessions and after the first payment/refund verification. Document the manual
cadence honestly: this is not a scheduled independent backup service, managed
PITR, a Supabase Auth restore, or erasure-aware full disaster recovery. Those
coverage gaps and Free-plan limits remain visible in private status/runbooks.
Do not claim full recovery or unlimited availability. A later upgrade/coverage
change requires the owner's decision; no paid action is implicit.

After the free profile and actual evidence pass reviewed release checks, enable
normal production intake and controlled live Stripe verification through the
existing owner-approved deployment process. Never synthesize a paid order or
collect card credentials. Verify actual checkout/webhook/entitlement/refund and
wallet/device results separately; account settings alone are not acceptance.

Twilio remains off until its actual compatible account/sender is configured.
Current trial-only predefined messages cannot carry the app's custom OTP/card
links. No PROD outbox substitution or false delivery claim is introduced. Event
card/book checkout and standalone SMS delivery retain their own readiness rules.

## Evidence and limits

The guarded PROD PostgreSQL runtime, four live prices and eight-event webhook
configuration already verify. Intake remains closed while this profile is
implemented and tested. Actual PostgreSQL 17.12 restoration of the fresh encrypted PROD export passed all 41 table counts, five migration digests, identity/key checks and temporary-cluster cleanup. The separate authenticated receipt is recorded; full recovery approval stays unset. All 199 API (including 21 recovery-policy checks), 18 PostgreSQL and 12 native Worker checks pass, including invalid-proof intake refusal and signed nonfinancial fixture callbacks during a pause. Source prepares intake/live switches with the explicit free profile; the currently deployed guarded code is unchanged. Reviewed deployment and actual free-profile/inbox/payment/device acceptance remain before claiming live purchases work. Existing stories remain open for owner review.
