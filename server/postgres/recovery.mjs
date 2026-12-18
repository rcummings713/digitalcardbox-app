import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const recoveryWindowMs = 31 * 86400000;
const hex = (value) => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
export const keyFingerprint = (key) => {
  if (!hex(key)) throw new Error("invalid_recovery_key");
  return createHash("sha256").update(Buffer.from(key, "hex")).digest("hex");
};
export const manifestDigest = (migrations) => createHash("sha256")
  .update(JSON.stringify(migrations.map(({ version, digest }) => ({ version: Number(version), digest })).sort((a, b) => a.version - b.version)))
  .digest("hex");
export const pilotReceiptKey = (digest) => "pilot_recovery_receipt:" + digest;

export function signPilotReceipt(payload, backupKey) {
  if (!hex(backupKey)) throw new Error("invalid_recovery_key");
  return {
    payload,
    mac: createHmac("sha256", Buffer.from(backupKey, "hex"))
      .update("dcb.free-pilot-recovery.v1\0" + JSON.stringify(payload)).digest("hex"),
  };
}

export function recoveryStatus(env, deployment, expectedManifest, now = Date.now()) {
  const profile = env.DCB_RECOVERY_PROFILE || "managed";
  const base = { profile, ready: false, verifiedAt: null, coverage: null };
  const recent = (value) => {
    const time = Date.parse(value);
    return Number.isFinite(time) && time <= now + 60000 && now - time <= recoveryWindowMs;
  };
  if (profile === "managed")
    return { ...base, ready: recent(deployment.recovery_verified_at), verifiedAt: deployment.recovery_verified_at || null, coverage: "production-recovery-approval" };
  if (profile !== "free_pilot" || env.DCB_ENV !== "prod" || !hex(env.DCB_BACKUP_ENCRYPTION_KEY) || !hex(env.DCB_DATA_ENCRYPTION_KEY)) return base;
  try {
    const raw = deployment[pilotReceiptKey(expectedManifest)] ?? deployment.pilot_recovery_receipt;
    if (typeof raw !== "string" || raw.length > 4096) return base;
    const receipt = JSON.parse(raw), p = receipt.payload;
    if (!p || !hex(receipt.mac) || p.version !== 1 || p.environment !== "prod" ||
      p.scope !== "application-postgresql-local-restore" || p.projectUrl !== env.SUPABASE_URL ||
      !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(p.projectUrl) ||
      p.keyFingerprint !== keyFingerprint(env.DCB_DATA_ENCRYPTION_KEY) ||
      !hex(expectedManifest) || p.manifestDigest !== expectedManifest ||
      !hex(p.archiveSha256) || !hex(p.rowCountsDigest) ||
      !Number.isInteger(p.postgresMajor) || p.postgresMajor < 17 ||
      !Number.isInteger(p.tableCount) || p.tableCount < 1 || p.tableCount > 256 ||
      !recent(p.completedAt)) return base;
    const expected = signPilotReceipt(p, env.DCB_BACKUP_ENCRYPTION_KEY).mac;
    if (!timingSafeEqual(Buffer.from(receipt.mac, "hex"), Buffer.from(expected, "hex"))) return base;
    return { ...base, ready: true, verifiedAt: p.completedAt, coverage: p.scope };
  } catch { return base; }
}
