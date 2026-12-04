// Explicitly configured DEV previews may return to their own published hostname.
// Other hosts, arbitrary domains and live SMS callback origins remain pinned.
export function approvedPreviewOrigin(env, value) {
  if (!["dev", "test"].includes(env.DCB_ENV) || !env.DCB_PREVIEW_BASE_ORIGIN)
    return null;
  try {
    const base = new URL(env.DCB_PREVIEW_BASE_ORIGIN),
      url = new URL(value);
    if (
      base.protocol !== "https:" ||
      !base.hostname.endsWith(".workers.dev") ||
      base.port ||
      base.username ||
      base.password ||
      url.protocol !== "https:" ||
      url.port ||
      url.username ||
      url.password
    )
      return null;
    const suffix = "-" + base.hostname;
    if (!url.hostname.endsWith(suffix)) return null;
    const prefix = url.hostname.slice(0, -suffix.length);
    return /^[a-z0-9][a-z0-9-]{0,62}$/.test(prefix) ? url.origin : null;
  } catch {
    return null;
  }
}
