import { randomUUID } from "node:crypto";
import { tomorrow } from "./delivery.mjs";

export const bulkOptions = (env = {}) => ({
  plan: env.DCB_EMAIL_PLAN === "paid" ? "paid" : "free",
  paidLimit: Number(env.DCB_EMAIL_PAID_DAILY_LIMIT) || 2000,
  secret: env.RESEND_WEBHOOK_SECRET || "",
  address: (env.DCB_BUSINESS_ADDRESS || "").trim(),
  owner: env.DCB_OWNER_ALERT_EMAIL || "",
  origin: env.DCB_AUTH_ORIGIN || env.BILLING_RETURN_ORIGIN || "",
});
export function bulkReady(options) {
  return Boolean(options.address?.trim()) && deliveryReportsReady(options);
}
export function deliveryReportsReady(options) {
  try {
    return Boolean(
      options.secret &&
      options.owner &&
      new URL(options.origin).protocol === "https:" &&
      new URL(options.origin).origin === options.origin,
    );
  } catch {
    return false;
  }
}
const caps = [0, 150, 250, 400, 700, 1000, 1500, 2000],
  hours = [0, 50, 50, 50, 50, 75, 100, 150];
export function allowance(repo, options) {
  const today = repo.now().slice(0, 10),
    paid = options.plan === "paid";
  const current = repo.one("SELECT * FROM email_send_days WHERE day=?", today);
  if (current && !!current.step === paid) return current;
  const last = repo.one(
    "SELECT * FROM email_send_days WHERE day<? AND step>0 AND bulk_sent>0 ORDER BY day DESC LIMIT 1",
    today,
  );
  const advance =
    last &&
    last.bulk_sent >= 0.7 * last.cap &&
    last.bounced < 0.02 * last.bulk_sent &&
    !last.complained &&
    !last.warned;
  const step = paid ? (last ? last.step + Number(advance) : 1) : 0;
  const cap = paid
    ? Math.min(
        options.paidLimit,
        caps[step] ?? Math.floor(last.cap * (advance ? 1.5 : 1)),
      )
    : 80;
  return {
    ...{ bulk_sent: 0, system_sent: 0 },
    ...current,
    day: today,
    step,
    cap,
  };
}
export function emailCapacity(repo, options) {
  const day = allowance(repo, options);
  const free = !day.step;
  const system = day.system_sent + day.bulk_sent;
  const month = repo.one(
    "SELECT coalesce(sum(bulk_sent),0) n FROM email_send_days WHERE day>=?",
    day.day.slice(0, 7) + "-01",
  ).n;
  const hour = repo.one(
    "SELECT count(*) n FROM email_dispatches WHERE reserved_at>=?",
    repo.now().slice(0, 13) + ":00:00.000Z",
  ).n;
  return {
    day,
    remaining: Math.max(
      0,
      Math.min(
        day.cap - day.bulk_sent,
        free ? Math.min(2400 - month, 100 - system) : Infinity,
      ),
    ),
    hourly: day.step
      ? (hours[day.step] ?? Math.floor(day.cap * 0.075)) - hour
      : Infinity,
  };
}
// Invoked in the same transaction as the pending -> sending transition.
export function reserveEmail(repo, options, claim) {
  const now = repo.now(),
    { day, remaining, hourly } = emailCapacity(repo, options);
  let due;
  if (!claim) {
    if (!day.step && day.bulk_sent + day.system_sent >= 100)
      return tomorrow(now);
  } else {
    const { id, batch, sender, address } = claim;
    const pause = repo.one(
      "SELECT reason FROM sending_pauses WHERE cleared_at IS NULL AND (scope='site' OR scope_id=?)",
      sender,
    );
    if (pause) return "hold";
    const batchStatus = repo.one(
      "SELECT count(*) n,max(reserved_at) recent,sum(CASE WHEN state='bounced' THEN 1 ELSE 0 END) bounced,sum(CASE WHEN state='complained' THEN 1 ELSE 0 END) complained FROM email_dispatches WHERE batch_id=?",
      batch,
    );
    if (batchStatus.n === 50) {
      if (batchStatus.bounced >= 5 || batchStatus.complained > 0) return "hold";
      const check = new Date(
        Date.parse(batchStatus.recent) + 900000,
      ).toISOString();
      if (check > now) due = check;
    }
    // A prepaid company order can cover more than one delivery day.
    // Reserve at dispatch time so paid queues cannot exceed the sender limit.
    if (!remaining || repo.one(
      "SELECT count(*) n FROM email_dispatches WHERE sender_hash=? AND reserved_at>=?",
      sender, now.slice(0, 10) + "T00:00:00.000Z",
    ).n >= 250) return tomorrow(now);
    if (hourly <= 0)
      return new Date(
        Date.parse(now.slice(0, 13) + ":00:00.000Z") + 3600000,
      ).toISOString();
    if (due) return due;
    repo.run(
      "INSERT INTO email_dispatches(id,sender_hash,batch_id,address_hash,reserved_at) VALUES(?,?,?,?,?)",
      id,
      sender,
      batch,
      address,
      now,
    );
  }
  repo.run(
    "INSERT INTO email_send_days AS d(day,cap,step,bulk_sent,system_sent) VALUES(?,?,?,?,?) ON CONFLICT(day) DO UPDATE SET step=excluded.step,cap=excluded.cap,bulk_sent=d.bulk_sent+excluded.bulk_sent,system_sent=d.system_sent+excluded.system_sent",
    day.day,
    day.cap,
    day.step,
    Number(!!claim),
    Number(!claim),
  );
  return null;
}
export function finishEmail(repo, row, result) {
  const system = row.kind && row.kind !== "recipient";
  if (result.state === "pending" || result.state === "failed") {
    const record = repo.one(
      "SELECT reserved_at FROM email_dispatches WHERE id=?",
      row.id,
    );
    if (record || system) {
      const counter = system ? "system_sent" : "bulk_sent";
      repo.run(
        "UPDATE email_send_days SET " +
          counter +
          "=" +
          counter +
          "-1 WHERE day=? AND " +
          counter +
          ">0",
        (record?.reserved_at || repo.now()).slice(0, 10),
      );
      repo.run("DELETE FROM email_dispatches WHERE id=?", row.id);
    }
  } else if (!system)
    repo.run(
      "UPDATE email_dispatches SET state=?,provider_id=? WHERE id=?",
      result.state,
      result.sid || null,
      row.id,
    );
}
export function pauseEmail(repo, scope, key, reason) {
  return repo.run(
    "INSERT INTO sending_pauses(id,scope,scope_id,reason,created_at) VALUES(?,?,?,?,?) ON CONFLICT DO NOTHING",
    randomUUID(),
    scope,
    key,
    reason,
    repo.now(),
  ).changes;
}
function health(repo, sql, ...params) {
  return repo.one(
    "SELECT count(*) n,coalesce(sum(CASE WHEN state='bounced' THEN 1 ELSE 0 END),0) bounces,coalesce(sum(CASE WHEN state='complained' THEN 1 ELSE 0 END),0) reports FROM email_dispatches WHERE " +
      sql,
    ...params,
  );
}
export function recordStatus(repo, direct, id, kind, data) {
  const msg = repo.one(
    "SELECT * FROM email_dispatches WHERE provider_id=?",
    data.email_id,
  );
  if (!msg) return;
  const now = repo.now();
  if (
    !repo.run(
      "INSERT INTO email_events(id,message_id,kind,created_at) VALUES(?,?,?,?) ON CONFLICT DO NOTHING",
      id,
      msg.id,
      kind,
      now,
    ).changes
  )
    return;
  if (
    msg.state === "complained" ||
    (msg.state === "bounced" && kind === "delivered")
  )
    return;
  repo.run("UPDATE email_dispatches SET state=? WHERE id=?", kind, msg.id);
  const state = kind === "delivered" ? "delivered" : "failed";
  for (const table of ["invitation_messages", "direct_email_outbox"])
    repo.run(
      "UPDATE " +
        table +
        " SET state=?,error_code=?,updated_at=? WHERE id=? AND provider_id=?",
      state,
      state === "failed" ? kind : null,
      now,
      msg.id,
      data.email_id,
    );
  if (state === "delivered") return;
  if (
    kind === "complained" ||
    /^(permanent|hard)$/i.test(data.bounce?.type || "")
  )
    direct.suppressEmail(msg.address_hash);
  const metric = kind === "bounced" ? "bounced" : "complained";
  repo.run(
    "UPDATE email_send_days SET " + metric + "=" + metric + "+1 WHERE day=?",
    msg.reserved_at.slice(0, 10),
  );
  const sender = health(repo, "sender_hash=?", msg.sender_hash);
  const site = health(
    repo,
    "reserved_at>=?",
    new Date(repo.clock().getTime() - 7 * 86400000).toISOString(),
  );
  const alerts = [];
  if (kind === "complained")
    alerts.push(
      "A recipient reported spam. Their address has been suppressed.",
    );
  if (
    (sender.n >= 20 && sender.bounces >= sender.n * 0.1) ||
    sender.reports >= 2
  ) {
    if (
      pauseEmail(
        repo,
        "sender",
        msg.sender_hash,
        "Please check the recipient list.",
      )
    )
      alerts.push("A sender was paused.");
  }
  if (
    (site.n >= 200 && site.bounces >= site.n * 0.03) ||
    (site.reports >= 2 && site.reports >= site.n * 0.0006)
  ) {
    if (pauseEmail(repo, "site", "all", "Check the delivery report."))
      alerts.push("Bulk email is paused across the site.");
  } else if (site.n >= 200 && site.bounces >= site.n * 0.02) {
    if (
      repo.run(
        "UPDATE email_send_days SET warned=1 WHERE day=? AND warned=0",
        msg.reserved_at.slice(0, 10),
      ).changes
    )
      alerts.push("The seven-day bounce rate has reached 2%.");
  }
  return alerts.join(" ");
}
export function unsubscribeMail(options, id, sender, direct) {
  const link =
    options.origin +
    "/api/email/unsubscribe/" +
    id +
    "." +
    direct.digest("unsubscribe", id);
  return {
    headers: {
      "List-Unsubscribe": "<" + link + ">",
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
    footer:
      "\n\n" +
      sender +
      " sent you this message using TheDigitalCardBox.\nTheDigitalCardBox" +
      (options.address ? " · " + options.address : "") +
      "\nUnsubscribe from cards and invitations: " +
      link,
  };
}
