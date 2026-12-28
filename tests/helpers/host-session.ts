import type { BrowserContext } from "@playwright/test";
import { createHash, randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";

// Use the isolated connected-test host for flows that already require a session.
// This keeps sign-in tests within the same rate limit as the application.
export async function seedHostSession(context: BrowserContext, authenticatedAt = new Date().toISOString()) {
  const token = randomBytes(32).toString("base64url");
  const db = new DatabaseSync(process.env.DCB_CONNECTED_DATABASE!);
  try {
    db.exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;");
    const host = db.prepare("SELECT id FROM hosts WHERE email=?").get("host@digitalcardbox.test") as { id: string };
    db.prepare("INSERT INTO host_sessions(token_hash,host_id,csrf_token,expires_at,authenticated_at) VALUES(?,?,?,?,?)").run(
      createHash("sha256").update(token).digest("hex"),
      host.id,
      randomBytes(32).toString("base64url"),
      new Date(Date.now() + 8 * 3600000).toISOString(),
      authenticatedAt,
    );
  } finally { db.close(); }
  await context.addCookies([{
    name: "dcb_host",
    value: token,
    domain: "127.0.0.1",
    path: "/api",
    expires: Math.floor(Date.now() / 1000) + 8 * 3600,
    httpOnly: true,
    secure: false,
    sameSite: "Strict",
  }]);
  return token;
}
