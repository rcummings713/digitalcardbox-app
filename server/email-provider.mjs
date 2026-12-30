import { rateLimited } from "./delivery.mjs";
// Resend accepts a stable idempotency key per transactional message.
export function emailReady(mode, key, from) {
  return (
    mode === "outbox" ||
    (mode === "resend" &&
      /^re_[A-Za-z0-9_-]{10,}$/.test(key) &&
      /^[^\r\n]+<[^\s<>@]+@[^\s<>@]+>$/.test(from))
  );
}
export async function sendEmail(
  { mode, key, from, fetcher = (...args) => fetch(...args) },
  to,
  subject,
  text,
  idempotencyKey,
  mail,
) {
  if (mode === "outbox") return { state: "test-queued" };
  if (!emailReady(mode, key, from))
    return { state: "failed", errorCode: "email_unavailable" };
  try {
    const response = await fetcher("https://api.resend.com/emails", {
      method: "POST",
      redirect: "manual",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject,
        text: text + (mail?.footer || ""),
        headers: mail?.headers,
      }),
      signal: AbortSignal.timeout(10000),
    });
    const raw = await response.text();
    if (response.status === 429) return rateLimited(response, raw);
    if (raw.length > 32768 || (response.status >= 300 && response.status < 400))
      return { state: "uncertain" };
    const data = JSON.parse(raw);
    if (!response.ok)
      return { state: response.status >= 500 ? "uncertain" : "failed" };
    if (typeof data.id !== "string" || !/^[a-f0-9-]{36}$/.test(data.id))
      return { state: "uncertain" };
    return { state: "accepted", sid: data.id };
  } catch {
    return { state: "uncertain" };
  }
}
export function directEmailOptions(env = {}, hosted = false) {
  const mode =
    env.DCB_ENV === "prod"
      ? env.DCB_DIRECT_EMAIL_MODE === "resend"
        ? "resend"
        : "off"
      : "outbox";
  const configuredOrigin =
    env.DCB_AUTH_ORIGIN || env.BILLING_RETURN_ORIGIN || "";
  let publicOrigin = "";
  try {
    const url = new URL(configuredOrigin);
    if (url.protocol === "https:" && url.origin === configuredOrigin)
      publicOrigin = url.origin;
  } catch {
    /* A live provider requires an exact HTTPS customer origin. */
  }
  return {
    mode,
    key: env.RESEND_API_KEY || "",
    from: env.DCB_DIRECT_EMAIL_FROM || "",
    publicOrigin,
    testRecipientsOnly: hosted && mode === "outbox",
  };
}
