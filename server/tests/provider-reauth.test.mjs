import test from "node:test";
import assert from "node:assert/strict";
import { setup, Agent } from "./helpers.mjs";
import { authFixture } from "./auth-fixture.mjs";
import { hash } from "../domain/identity.mjs";

async function fixture(t, method = "google") {
  const provider = authFixture();
  provider.initial.password = undefined; // Social-only account has no app password.
  const f = await setup(t, { authOptions: provider.options });
  const start = await f.other.call("/api/auth/oauth", "POST", { provider: method });
  const state = new URL(new URL(start.data.url).searchParams.get("redirect_to")).searchParams.get("state");
  assert.equal((await f.other.call("/api/auth/callback", "POST", { code: "valid-oauth-code", state })).status, 200);
  const session = () => f.repo.one("SELECT * FROM host_sessions WHERE host_id=(SELECT host_id FROM auth_subjects WHERE subject=?)", provider.initial.id);
  const begin = () => f.other.call("/api/auth/reauthenticate/oauth", "POST", { provider: method });
  const complete = (state, agent = f.other) => agent.call("/api/auth/reauthenticate/callback", "POST", { state, code: "valid-oauth-code" });
  return { ...f, provider, session, begin, complete };
}

for (const method of ["google", "apple"]) {
  test(`${method}: same-account provider confirmation preserves session and unlocks publishing without an app password`, async (t) => {
    const f = await fixture(t, method);
    assert.equal((await f.other.call("/api/auth/reauthenticate")).data.method, method);
    const before = f.session();
    assert.equal(before.authenticated_at, null);
    assert.equal((await f.other.call("/api/auth/reauthenticate", "POST", { password: "anything" })).status, 403);
    const flow = await f.begin();
    assert.equal(flow.status, 200);
    const stored = f.repo.one("SELECT * FROM auth_flows WHERE token_hash=?", hash(flow.data.state));
    assert.ok(!stored.verifier_ciphertext.includes(before.token_hash));
    const confirmed = await f.complete(flow.data.state);
    assert.equal(confirmed.status, 200);
    assert.equal(confirmed.data.authenticated, true);
    assert.equal(f.session().token_hash, before.token_hash);
    assert.equal(f.session().csrf_token, before.csrf_token);
    assert.equal(f.session().expires_at, before.expires_at);
    assert.equal(f.session().authenticated_at, f.repo.now());
    assert.equal((await f.complete(flow.data.state)).status, 400);
    const created = await f.other.call("/api/host/events", "POST", {
      title: "Provider verified event", hosts: "Synthetic host", type: "Wedding", date: "2026-10-18", timezone: "America/New_York", status: "published",
    });
    assert.equal(created.status, 201);
    assert.ok(!JSON.stringify(confirmed.data).includes("access_fixture_"));
    assert.ok(!f.provider.calls.some((c) => c.path === "token" && c.body?.password));
  });
}

test("legacy social sessions use provider-owned metadata; refresh preserves the sign-in method without freshness", async (t) => {
  const f = await fixture(t);
  const key = f.session().token_hash;
  const bridge = f.repo.one("SELECT * FROM auth_sessions WHERE token_hash=?", key);
  const tokens = JSON.parse(f.repo.decrypt(bridge.tokens_ciphertext));
  delete tokens.authentication_method;
  f.provider.initial.app_metadata.provider = "google";
  f.provider.initial.user_metadata.provider = "apple"; // User-editable fields cannot choose the method.
  f.repo.run("UPDATE auth_sessions SET tokens_ciphertext=? WHERE token_hash=?", f.repo.encrypt(JSON.stringify(tokens)), key);
  assert.equal((await f.other.call("/api/auth/reauthenticate")).data.method, "google");
  const flow = await f.begin();
  assert.equal((await f.complete(flow.data.state)).status, 200);
  f.repo.run("UPDATE host_sessions SET authenticated_at=NULL WHERE token_hash=?", key);
  f.repo.run("UPDATE auth_sessions SET access_expires_at='2000-01-01T00:00:00Z' WHERE token_hash=?", key);
  assert.equal((await f.other.call("/api/auth/reauthenticate")).data.method, "google");
  assert.equal(f.session().authenticated_at, null);
  const refreshed = f.repo.one("SELECT tokens_ciphertext FROM auth_sessions WHERE token_hash=?", key);
  assert.equal(JSON.parse(f.repo.decrypt(refreshed.tokens_ciphertext)).authentication_method, "google");
});

for (const failure of ["wrong-provider", "csrf", "cancel", "expire", "wrong-subject", "missing-provider-identity", "same-host-other-session", "ordinary-callback"]) {
  test(`provider verification rejects ${failure} without renewing authority`, async (t) => {
    const f = await fixture(t);
    if (failure === "wrong-provider") {
      assert.equal((await f.other.call("/api/auth/reauthenticate/oauth", "POST", { provider: "apple" })).status, 403);
      return;
    }
    const flow = await f.begin();
    const state = flow.data.state;
    let result;
    if (failure === "csrf") result = await f.other.call("/api/auth/reauthenticate/callback", "POST", { state, code: "valid-oauth-code" }, { "x-csrf-token": "wrong" });
    if (failure === "cancel") {
      assert.equal((await f.other.call("/api/auth/reauthenticate/cancel", "POST", { state })).status, 200);
      result = await f.complete(state);
    }
    if (failure === "expire") {
      f.repo.run("UPDATE auth_flows SET expires_at='2000-01-01T00:00:00Z'");
      result = await f.complete(state);
    }
    if (failure === "wrong-subject") {
      f.provider.initial.id = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
      result = await f.complete(state);
    }
    if (failure === "missing-provider-identity") {
      f.provider.initial.identities = [{ provider: "apple" }];
      result = await f.complete(state);
    }
    if (failure === "same-host-other-session") {
      const second = new Agent(f.base);
      const login = await second.call("/api/auth/oauth", "POST", { provider: "google" });
      const loginState = new URL(new URL(login.data.url).searchParams.get("redirect_to")).searchParams.get("state");
      await second.call("/api/auth/callback", "POST", { state: loginState, code: "valid-oauth-code" });
      second.jar.set("dcb_auth_flow/api/auth", f.other.jar.get("dcb_auth_flow/api/auth"));
      result = await f.complete(state, second);
    }
    if (failure === "ordinary-callback") result = await f.other.call("/api/auth/callback", "POST", { state, code: "valid-oauth-code" });
    assert.ok([400, 401, 403].includes(result.status), JSON.stringify(result.data));
    assert.equal(f.repo.one("SELECT count(*) AS n FROM host_sessions WHERE authenticated_at IS NOT NULL").n, 0);
  });
}

for (const race of ["logout", "cancel"]) {
  test(`${race} during provider exchange cannot restore sensitive authority`, async (t) => {
    const f = await fixture(t);
    const flow = await f.begin();
    let started, release;
    const waiting = new Promise((resolve) => { started = resolve; });
    const blocked = new Promise((resolve) => { release = resolve; });
    f.auth.provider.fetcher = async (...args) => {
      const result = await f.provider.options.fetcher(...args);
      if (String(args[0]).includes("grant_type=pkce")) { started(); await blocked; }
      return result;
    };
    const pending = f.complete(flow.data.state);
    await waiting;
    if (race === "logout") await f.other.call("/api/session", "DELETE", {});
    else await f.other.call("/api/auth/reauthenticate/cancel", "POST", { state: flow.data.state });
    release();
    assert.equal((await pending).status, 401);
    assert.equal(f.repo.one("SELECT count(*) AS n FROM host_sessions WHERE authenticated_at IS NOT NULL").n, 0);
  });
}
