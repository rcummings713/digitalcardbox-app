import test from "node:test";
import assert from "node:assert/strict";
import { keyFingerprint, manifestDigest, pilotReceiptKey, recoveryStatus, recoveryWindowMs, signPilotReceipt } from "../postgres/recovery.mjs";

const now = Date.parse("2026-12-09T16:00:00Z");
const env = { DCB_ENV: "prod", DCB_RECOVERY_PROFILE: "free_pilot", SUPABASE_URL: "https://privatefixture.supabase.co", DCB_DATA_ENCRYPTION_KEY: "12".repeat(32), DCB_BACKUP_ENCRYPTION_KEY: "34".repeat(32) };
const digest = manifestDigest([{ version: 1, digest: "56".repeat(32) }]);
const payload = {
  version: 1, environment: "prod", scope: "application-postgresql-local-restore", projectUrl: env.SUPABASE_URL,
  completedAt: new Date(now).toISOString(), keyFingerprint: keyFingerprint(env.DCB_DATA_ENCRYPTION_KEY),
  manifestDigest: digest, archiveSha256: "78".repeat(32), rowCountsDigest: "90".repeat(32), postgresMajor: 17, tableCount: 41,
};
const deployment = (changes = {}, key = env.DCB_BACKUP_ENCRYPTION_KEY) => ({ pilot_recovery_receipt: JSON.stringify(signPilotReceipt({ ...payload, ...changes }, key)) });

test("recording the new schema receipt preserves the active Worker’s receipt", () => {
  const target = manifestDigest([{ version: 1, digest: "56".repeat(32) }, { version: 2, digest: "87".repeat(32) }]);
  const older = deployment();
  const updated = {
    ...older,
    [pilotReceiptKey(target)]: deployment({ manifestDigest: target }).pilot_recovery_receipt,
  };
  assert.equal(recoveryStatus(env, older, target, now).ready, false);
  assert.equal(recoveryStatus(env, updated, digest, now).ready, true);
  assert.equal(recoveryStatus(env, updated, target, now).ready, true);
  assert.equal(recoveryStatus(env, { ...updated, [pilotReceiptKey(target)]: older.pilot_recovery_receipt }, target, now).ready, false);
});

test("free recovery requires authenticated project/key/schema-bound evidence without filling full recovery approval", () => {
  const proof = deployment();
  const result = recoveryStatus(env, proof, digest, now);
  assert.equal(result.ready, true);
  assert.equal(result.coverage, "application-postgresql-local-restore");
  assert.equal(proof.recovery_verified_at, undefined);
  assert.equal(recoveryStatus(env, { recovery_verified_at: payload.completedAt }, digest, now).ready, false);
});

test("free recovery rejects forged, mismatched, expired and unsupported evidence", async (t) => {
  const cases = {
    "wrong backup key": deployment({}, "ab".repeat(32)),
    "wrong project": deployment({ projectUrl: "https://otherproject.supabase.co" }),
    "wrong environment": deployment({ environment: "test" }),
    "changed field key": deployment({ keyFingerprint: "ab".repeat(32) }),
    "changed migrations": deployment({ manifestDigest: "cd".repeat(32) }),
    "too old": deployment({ completedAt: new Date(now - recoveryWindowMs - 1).toISOString() }),
    "future": deployment({ completedAt: new Date(now + 60001).toISOString() }),
    "invalid time": deployment({ completedAt: "not-a-date" }),
    "old postgres": deployment({ postgresMajor: 14 }),
    "empty table inventory": deployment({ tableCount: 0 }),
    "unbounded table inventory": deployment({ tableCount: 257 }),
    "missing archive hash": deployment({ archiveSha256: null }),
    "missing counts hash": deployment({ rowCountsDigest: null }),
    "wrong scope": deployment({ scope: "full-disaster-recovery" }),
    "unsupported version": deployment({ version: 2 }),
    "invalid JSON": { pilot_recovery_receipt: "{" },
    "oversized receipt": { pilot_recovery_receipt: "x".repeat(4097) },
  };
  const tampered = JSON.parse(deployment().pilot_recovery_receipt);
  tampered.payload.tableCount++;
  cases["tampered receipt"] = { pilot_recovery_receipt: JSON.stringify(tampered) };
  for (const [name, proof] of Object.entries(cases))
    await t.test(name, () => assert.equal(recoveryStatus(env, proof, digest, now).ready, false));
  for (const changes of [{ DCB_ENV: "test" }, { DCB_RECOVERY_PROFILE: "typo" }, { DCB_DATA_ENCRYPTION_KEY: "bad" }, { DCB_BACKUP_ENCRYPTION_KEY: "" }])
    assert.equal(recoveryStatus({ ...env, ...changes }, deployment(), digest, now).ready, false);
});

test("managed remains the default and cannot be satisfied by a free recovery receipt", () => {
  const managed = { ...env, DCB_RECOVERY_PROFILE: undefined };
  assert.equal(recoveryStatus(managed, deployment(), digest, now).ready, false);
  assert.equal(recoveryStatus(managed, { recovery_verified_at: payload.completedAt }, digest, now).ready, true);
  assert.equal(recoveryStatus(managed, { recovery_verified_at: new Date(now - recoveryWindowMs - 1).toISOString() }, digest, now).ready, false);
});
