import { Webhook } from "standardwebhooks";
import { fail } from "./domain/events.mjs";
import { recordStatus } from "./send-limits.mjs";
import { sendEmail } from "./email-provider.mjs";
import { pace } from "./delivery.mjs";
async function readRaw(request, max) {
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length > max) fail(413, "Request too large.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
export async function emailStatusHttp(
  repo,
  direct,
  request,
  response,
  path,
  send,
) {
  const options = direct.bulk;
  if (path === "/api/email/status" && request.method === "POST") {
    if (!options.secret) fail(503, "Email reports are unavailable.");
    const raw = await readRaw(request, 65536);
    const id = request.headers["svix-id"];
    let event;
    try {
      if (!id || id.length > 200) throw Error();
      event = new Webhook(options.secret).verify(raw, {
        "webhook-id": id,
        "webhook-timestamp": request.headers["svix-timestamp"],
        "webhook-signature": request.headers["svix-signature"],
      });
    } catch {
      fail(400, "Invalid delivery signature.");
    }
    if (
      ["email.delivered", "email.bounced", "email.complained"].includes(
        event?.type,
      ) &&
      typeof event.data?.email_id === "string"
    ) {
      const alert = repo.transaction(() =>
        recordStatus(repo, direct, id, event.type.slice(6), event.data),
      );
      if (alert && options.owner) {
        await pace(repo, "email", direct.emailDelivery.mode === "resend");
        await sendEmail(
          direct.emailDelivery,
          options.owner,
          "DigitalCardBox delivery alert",
          alert,
          "dcb-alert-" + id,
        );
      }
    }
    send(200, { received: true });
    return true;
  }
  const match = path.match(
    /^\/api\/email\/unsubscribe\/([a-f0-9-]{36})\.([a-f0-9]{64})$/,
  );
  if (!match) return false;
  if (direct.digest("unsubscribe", match[1]) !== match[2])
    fail(404, "This link has expired.");
  const msg = repo.one(
    "SELECT address_hash FROM email_dispatches WHERE id=?",
    match[1],
  );
  if (!msg) fail(404, "This link has expired.");
  if (request.method === "POST") {
    const form = new URLSearchParams(
      (await readRaw(request, 256)).toString("utf8"),
    );
    if (form.get("List-Unsubscribe") !== "One-Click")
      fail(400, "Choose unsubscribe.");
    repo.transaction(() => direct.suppressEmail(msg.address_hash));
  } else if (request.method !== "GET") fail(405, "Use POST to unsubscribe.");
  response.setHeader("Content-Type", "text/html; charset=utf-8");
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("Referrer-Policy", "no-referrer");
  response.end(
    '<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><title>DigitalCardBox email preferences</title><main><h1>Cards and invitations</h1>' +
      (request.method === "GET"
        ? '<form method="post"><button name="List-Unsubscribe" value="One-Click">Unsubscribe from these emails</button></form>'
        : "<p>You have unsubscribed from cards and invitations.</p>") +
      "</main></html>",
  );
  return true;
}
