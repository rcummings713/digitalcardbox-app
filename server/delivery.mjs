// A provider refusal is retryable only when acceptance is ruled out.
export const tomorrow = (now) =>
  new Date(
    Date.parse(now.slice(0, 10) + "T00:00:00Z") + 86400000,
  ).toISOString();
export function rateLimited(response, body, now = new Date()) {
  const header = response.headers?.get?.("retry-after") || "";
  const time = /^\d+$/.test(header)
    ? now.getTime() + Number(header) * 1000
    : Date.parse(header);
  const daily = /daily_quota_exceeded|daily limit|daily quota/i.test(body);
  const due =
    Number.isFinite(time) && time < 8640000000000000
      ? Math.max(time, now.getTime() + 1000)
      : now.getTime() + 60000;
  return {
    state: "pending",
    notBefore: daily
      ? tomorrow(now.toISOString())
      : new Date(due).toISOString(),
    errorCode: "rate_limited",
  };
}
export function smsText(s) {
  return s
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .normalize("NFD")
    .replace(/(\p{Script=Latin})\p{Mark}+/gu, "$1")
    .normalize("NFC");
}
export function segments(s) {
  const gsm = /^[\x20-\x5f\x61-\x7e\n\r]*$/.test(s);
  const units = s.length + (gsm ? (s.match(/[\\^{}\[\]~|]/g) || []).length : 0);
  return units <= (gsm ? 160 : 70) ? 1 : Math.ceil(units / (gsm ? 153 : 67));
}
// Call inside the claim transaction. Both queues use one daily counter.
export function reserveSms(repo, provider, body) {
  const cost = segments(body),
    day = repo.now().slice(0, 10);
  if (
    cost > provider.dailySegments ||
    !repo.run(
      "INSERT INTO usage_counters AS quota(scope,period,used) VALUES(?,?,?) ON CONFLICT(scope,period) DO UPDATE SET used=quota.used+excluded.used WHERE quota.used+excluded.used<=?",
      "direct:sms:segments:global",
      day,
      cost,
      provider.dailySegments,
    ).changes
  )
    return tomorrow(repo.now());
  return null;
}
// One pacing clock per site repository, shared by cards and invitations.
// Sole proprietor AT&T throughput is the conservative default for unknown carriers.
const schedules = new WeakMap();
export async function pace(repo, channel, live, body = "") {
  if (!live) return;
  const clocks = schedules.get(repo) || {};
  schedules.set(repo, clocks);
  const now = Date.now(),
    start = Math.max(clocks[channel] || 0, now);
  clocks[channel] = start + (channel === "sms" ? 4000 * segments(body) : 105);
  if (start > now)
    await new Promise((resolve) => setTimeout(resolve, start - now));
}
export async function drain(run, limit = 5, end = Date.now() + 20000) {
  do {
    const batch = await Promise.all(Array.from({ length: limit }, () => run()));
    if (!batch.some(Boolean)) break;
  } while (Date.now() < end);
}
export function nextDelivery(repo, table, condition, ...params) {
  const row = repo.one(
    "SELECT min(CASE WHEN state='sending' THEN updated_at END) AS interrupted,min(CASE WHEN state='pending' AND (error_code IS NULL OR error_code<>'list_review') THEN coalesce(not_before,created_at) END) AS due FROM " +
      table +
      " WHERE state IN ('pending','sending') AND (" +
      condition +
      ")",
    ...params,
  );
  return Math.min(
    row?.interrupted ? Date.parse(row.interrupted) + 121000 : Infinity,
    row?.due ? Date.parse(row.due) : Infinity,
  );
}

// Event time is the fallback when a recipient has not provided a zone.
// Re-evaluate the offset on the target date, including daylight-saving changes.
export function quietUntil(now, zone) {
  const local = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const at = (time) => {
    const [h, m] = local.format(time).split(":").map(Number);
    return h * 60 + m;
  };
  const current = at(now);
  if (current >= 540 && current < 1260) return null;
  let next =
    Math.floor(+now / 60000) * 60000 + ((540 - current + 1440) % 1440) * 60000;
  next += (540 - at(next)) * 60000;
  return new Date(next).toISOString();
}
