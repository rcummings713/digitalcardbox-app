import { randomBytes, createHash } from "node:crypto";
import { contactOwner } from "./contacts-service.mjs";
import { fail, keys, text } from "./domain/events.mjs";
import { person, collect } from "../src/modules/contacts/public.ts";

const scope = "https://www.googleapis.com/auth/contacts.readonly";
const random = () => randomBytes(32).toString("base64url");
const digest = (value) =>
  createHash("sha256").update(value).digest("base64url");
const ttl = 30 * 60 * 1000;
export function googleOptions(env) {
  const client = env.DCB_CONTACTS_GOOGLE_CLIENT_ID,
    secret = env.DCB_CONTACTS_GOOGLE_SECRET,
    origin = env.DCB_AUTH_ORIGIN;
  if (
    env.DCB_ENV !== "dev" ||
    !client ||
    !secret ||
    !origin ||
    env.DCB_PREVIEW_BASE_ORIGIN
  )
    return null;
  try {
    if (new URL(origin).origin !== origin || !origin.startsWith("https://"))
      return null;
  } catch {
    return null;
  }
  return { client, secret, origin };
}
export function expireImports(repo) {
  repo.run(
    "DELETE FROM google_contact_imports WHERE expires_at<=?",
    repo.now(),
  );
  return repo.one("SELECT min(expires_at) AS due FROM google_contact_imports")
    ?.due;
}
async function getJson(fetcher, url, options) {
  try {
    const r = await fetcher(url, {
      ...options,
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    if (r.ok) return await r.json();
  } catch {}
  fail(502, "Could not read Google contacts. Try again.");
}
async function readGoogle(config, code, verifier, redirect) {
  const fetcher = config.fetcher || fetch;
  const token = await getJson(fetcher, "https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      client_id: config.client,
      client_secret: config.secret,
      code_verifier: verifier,
      redirect_uri: redirect,
      grant_type: "authorization_code",
      code,
    }),
  });
  if (
    !token?.access_token ||
    (token.scope && !token.scope.split(" ").includes(scope))
  )
    fail(403, "Allow read access to contacts and try again.");
  let page = "",
    rows = [];
  for (let i = 0; i < 2; i++) {
    const url = new URL(
      "https://people.googleapis.com/v1/people/me/connections",
    );
    url.searchParams.set("personFields", "names,emailAddresses");
    url.searchParams.set("pageSize", "1000");
    if (page) url.searchParams.set("pageToken", page);
    const res = await getJson(fetcher, url.href, {
      headers: { authorization: "Bearer " + token.access_token },
    });
    for (const entry of res.connections || []) {
      const primary = (items) =>
        items?.find((item) => item.metadata?.primary) || items?.[0];
      const name = primary(entry.names),
        email = primary(entry.emailAddresses)?.value;
      if (typeof email === "string" && email.trim())
        rows.push(
          person({
            name: name?.displayName || "",
            firstName: name?.givenName || "",
            email,
            source: "google",
          }),
        );
    }
    page = res.nextPageToken;
    if (!page) break;
  }
  return {
    people: collect(rows.slice(0, 2000)).people,
    truncated: !!page || rows.length > 2000,
  };
}
export async function googleHttp({
  repo,
  config,
  request,
  session,
  method,
  path,
  send,
  readBody,
  requireCsrf,
  throttle,
  wake,
}) {
  if (!config || method !== "POST")
    fail(404, "Google Contacts is unavailable.");
  const owner = contactOwner(session);
  requireCsrf();
  throttle("google-contacts:" + owner, 30);
  const input = await readBody(request, 8192);
  const redirect = config.origin + "/contacts/google/callback";
  const binding = digest(session.token_hash);
  expireImports(repo);
  if (path === "/api/contacts/google/start") {
    keys(input, []);
    const state = random(),
      verifier = random();
    const params = new URLSearchParams({
      client_id: config.client,
      scope,
      response_type: "code",
      redirect_uri: redirect,
      access_type: "online",
      state,
      code_challenge: digest(verifier),
      code_challenge_method: "S256",
    });
    const expires = new Date(repo.clock().getTime() + 600000).toISOString();
    repo.run(
      "INSERT INTO google_contact_imports(id,host_id,binding,phase,ciphertext,expires_at) VALUES(?,?,?,'pending',?,?)",
      digest(state),
      owner,
      binding,
      repo.encrypt(verifier),
      expires,
    );
    await wake?.(600000);
    return send(200, {
      url: "https://accounts.google.com/o/oauth2/v2/auth?" + params,
    });
  }
  const callback = path === "/api/contacts/google/callback";
  if (!callback && path !== "/api/contacts/google/take")
    fail(404, "Import not found.");
  keys(input, callback ? ["state", "code"] : ["id"]);
  const key = digest(
    text(callback ? input.state : input.id, "import reference", 120),
  );
  const data = repo.transaction(() => {
    const row = repo.one(
      "SELECT * FROM google_contact_imports WHERE id=? AND host_id=? AND binding=? AND phase=? AND expires_at>?",
      key,
      owner,
      binding,
      callback ? "pending" : "ready",
      repo.now(),
    );
    if (
      !row ||
      !repo.run("DELETE FROM google_contact_imports WHERE id=?", key).changes
    )
      fail(410, "This Google import expired or was already used.");
    return row;
  });
  if (!callback)
    return send(200, {
      ...JSON.parse(repo.decrypt(data.ciphertext)),
      remainingMs: Math.max(
        0,
        Date.parse(data.expires_at) - repo.clock().getTime(),
      ),
    });
  const result = await readGoogle(
    config,
    text(input.code, "authorization code", 4096),
    repo.decrypt(data.ciphertext),
    redirect,
  );
  const id = random(),
    expires = new Date(repo.clock().getTime() + ttl).toISOString();
  repo.run(
    "INSERT INTO google_contact_imports(id,host_id,binding,phase,ciphertext,expires_at) VALUES(?,?,?,'ready',?,?)",
    digest(id),
    owner,
    binding,
    repo.encrypt(JSON.stringify(result)),
    expires,
  );
  await wake?.(ttl);
  return send(200, { id });
}
