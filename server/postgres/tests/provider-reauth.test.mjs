import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./helpers.mjs";
import { authFixture } from "../../tests/auth-fixture.mjs";
import { hash } from "../../domain/identity.mjs";

for (const provider of ["google", "apple"]) {
  test(`PostgreSQL ${provider} confirmation preserves the session, rejects replay and authorizes only the same provider subject`, async (t) => {
    const managed = authFixture();
    managed.initial.password = undefined;
    const f = await fixture(t, { authOptions: managed.options });
    const login = await f.other.call("/api/auth/oauth", "POST", { provider });
    const loginState = new URL(new URL(login.data.url).searchParams.get("redirect_to")).searchParams.get("state");
    assert.equal((await f.other.call("/api/auth/callback", "POST", { state: loginState, code: "valid-oauth-code" })).status, 200);
    assert.equal((await f.other.call("/api/auth/reauthenticate")).data.method, provider);
    const before = await f.repo.one("SELECT * FROM host_sessions WHERE host_id=(SELECT host_id FROM auth_subjects WHERE subject=?)", managed.initial.id);
    assert.equal(before.authenticated_at, null);
    const start = await f.other.call("/api/auth/reauthenticate/oauth", "POST", { provider });
    assert.equal(start.status, 200, JSON.stringify(start.data));
    const result = await f.other.call("/api/auth/reauthenticate/callback", "POST", { state: start.data.state, code: "valid-oauth-code" });
    assert.equal(result.status, 200, JSON.stringify(result.data));
    const after = await f.repo.hostSession(before.token_hash);
    assert.equal(after.csrf_token, before.csrf_token);
    assert.equal(after.expires_at, before.expires_at);
    assert.ok(after.authenticated_at);
    assert.equal((await f.other.call("/api/auth/reauthenticate/callback", "POST", { state: start.data.state, code: "valid-oauth-code" })).status, 400);
    const failed = await f.other.call("/api/auth/reauthenticate/oauth", "POST", { provider });
    managed.initial.id = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
    assert.equal((await f.other.call("/api/auth/reauthenticate/callback", "POST", { state: failed.data.state, code: "valid-oauth-code" })).status, 403);
    assert.equal((await f.repo.hostSession(before.token_hash)).authenticated_at, after.authenticated_at);
    assert.equal((await f.repo.one("SELECT count(*) n FROM auth_flows WHERE token_hash=?", hash(start.data.state))).n, 0);
  });
}
