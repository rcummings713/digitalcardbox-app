import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./helpers.mjs";
import { authFixture } from "../../tests/auth-fixture.mjs";
import { migrate } from "../migrate.mjs";

test("PostgreSQL Facebook PKCE uses verified managed identity and preserves subject/host scope", async (t) => {
  const p = authFixture(), f = await fixture(t, { authOptions: p.options });
  const start = await f.host.call("/api/auth/oauth", "POST", { provider: "facebook", returnTo: "/workspace" });
  assert.equal(start.status, 200);
  const target = new URL(start.data.url);
  assert.equal(target.searchParams.get("provider"), "facebook");
  const state = new URL(target.searchParams.get("redirect_to")).searchParams.get("state");
  const done = await f.host.call("/api/auth/callback", "POST", { code: "valid-oauth-code", state });
  assert.equal(done.status, 200);
  assert.equal(done.data.account.role, "host");
  assert.equal((await f.host.call("/api/auth/callback", "POST", { code: "valid-oauth-code", state })).status, 400);
  assert.equal((await f.admin.query("SELECT count(*) n FROM identity.auth_subjects")).rows[0].n, "1");
});

test("PostgreSQL 006 preserves legacy pending flows and restricts the provider allowlist", async (t) => {
  const f = await fixture(t);
  await f.admin.query("ALTER TABLE identity.auth_flows DROP CONSTRAINT auth_flows_provider_check");
  await f.admin.query("ALTER TABLE identity.auth_flows ADD CONSTRAINT auth_flows_provider_check CHECK(provider IN('google','apple'))");
  await f.admin.query("DELETE FROM platform.schema_migrations WHERE version=6");
  for (const provider of ["google", "apple"])
    await f.admin.query("INSERT INTO identity.auth_flows(token_hash,verifier_ciphertext,provider,return_path,expires_at) VALUES($1,$2,$3,'/workspace',now()+interval '10 minutes')", [provider, f.repo.encrypt("pending-" + provider), provider]);
  const before = (await f.admin.query("SELECT * FROM identity.auth_flows ORDER BY rowid")).rows;
  await migrate(f.admin); await migrate(f.admin);
  assert.deepEqual((await f.admin.query("SELECT * FROM identity.auth_flows ORDER BY rowid")).rows, before);
  await f.admin.query("INSERT INTO identity.auth_flows(token_hash,verifier_ciphertext,provider,return_path,expires_at) VALUES('new-facebook',$1,'facebook','/workspace',now()+interval '10 minutes')", [f.repo.encrypt("pending-facebook")]);
  await assert.rejects(f.admin.query("INSERT INTO identity.auth_flows(token_hash,verifier_ciphertext,provider,return_path,expires_at) VALUES('unsupported','private','twitter','/workspace',now())"), e => e.code === "23514");
});
