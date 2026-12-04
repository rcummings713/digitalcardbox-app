import { timingSafeEqual } from "node:crypto";

export function storeName(environment) {
  if (environment === "dev") return "shared-review-v1";
  if (environment === "test") return "shared-test-v1";
  if (environment === "prod") return "shared-production-v1";
  throw new Error("Unknown storage environment");
}

export function configuredKey(value) {
  return typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
}

export function productionConfiguration(env) {
  const missing = [];
  if (!configuredKey(env.DCB_DATA_ENCRYPTION_KEY)) missing.push("data_key");
  if (!configuredKey(env.DCB_BACKUP_ENCRYPTION_KEY)) missing.push("backup_key");
  if (!configuredKey(env.DCB_STORAGE_OPERATIONS_TOKEN))
    missing.push("operations_token");
  if (!env.BACKUPS) missing.push("backup_storage");
  if (
    configuredKey(env.DCB_DATA_ENCRYPTION_KEY) &&
    (env.DCB_DATA_ENCRYPTION_KEY === env.DCB_BACKUP_ENCRYPTION_KEY ||
      env.DCB_DATA_ENCRYPTION_KEY === env.DCB_STORAGE_OPERATIONS_TOKEN ||
      env.DCB_BACKUP_ENCRYPTION_KEY === env.DCB_STORAGE_OPERATIONS_TOKEN)
  )
    missing.push("key_separation");
  if (
    !/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(env.SUPABASE_URL || "") ||
    env.SUPABASE_URL === env.DCB_NONPROD_AUTH_URL ||
    !env.SUPABASE_PUBLISHABLE_KEY
  )
    missing.push("production_auth");
  if (env.DCB_PRODUCTION_DATA_ENABLED !== "true")
    missing.push("launch_enabled");
  return missing;
}

export function healthyBackup(backup, drill, error, now = Date.now()) {
  const created = Date.parse(backup?.createdAt);
  return (
    !!drill &&
    !error &&
    Number.isFinite(created) &&
    created <= now + 60000 &&
    now - created <= 75 * 60000
  );
}

export function authorizedOperations(request, env) {
  if (!configuredKey(env.DCB_STORAGE_OPERATIONS_TOKEN)) return false;
  const expected = Buffer.from("Bearer " + env.DCB_STORAGE_OPERATIONS_TOKEN);
  const supplied = Buffer.from(request.headers.get("Authorization") || "");
  return (
    supplied.length === expected.length && timingSafeEqual(supplied, expected)
  );
}
