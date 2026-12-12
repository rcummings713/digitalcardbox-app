import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { setup, Agent } from "./helpers.mjs";
import { authFixture } from "./auth-fixture.mjs";
import { hash } from "../domain/identity.mjs";
import { SqliteReviewRepository } from "../adapters/sqlite.mjs";

test("Google, Apple and Facebook share browser-bound S256 sign-in and cannot grant provider metadata roles", async (t) => {
  for (const provider of ["google", "apple", "facebook"])
    await t.test(provider, async (t) => {
      const p = authFixture(), f = await setup(t, { authOptions: p.options });
      const configuration = await f.other.call("/api/auth/config");
      assert.equal(configuration.data[provider], true);
      const start = await f.other.call("/api/auth/oauth", "POST", { provider, returnTo: "/workspace/new" });
      assert.equal(start.status, 200);
      const target = new URL(start.data.url);
      assert.equal(target.origin, p.options.url);
      assert.equal(target.searchParams.get("provider"), provider);
      const state = new URL(target.searchParams.get("redirect_to")).searchParams.get("state");
      const flow = f.repo.one("SELECT * FROM auth_flows WHERE token_hash=?", hash(state));
      assert.equal(flow.provider, provider);
      assert.equal(target.searchParams.get("code_challenge_method"), "s256");
      assert.equal(target.searchParams.get("code_challenge"), createHash("sha256").update(f.repo.decrypt(flow.verifier_ciphertext)).digest("base64url"));
      const stranger = new Agent(f.base);
      assert.equal((await stranger.call("/api/auth/callback", "POST", { code: "valid-oauth-code", state })).status, 400);
      const signed = await f.other.call("/api/auth/callback", "POST", { code: "valid-oauth-code", state });
      assert.equal(signed.status, 200);
      assert.equal(signed.data.account.role, "host");
      assert.equal(signed.data.returnTo, "/workspace/new");
      assert.equal((await f.other.call("/api/auth/callback", "POST", { code: "valid-oauth-code", state })).status, 400);
      assert.equal(f.repo.one("SELECT count(*) n FROM auth_subjects").n, 1);
    });
});

test("Facebook needs actual provider readiness and a verified email, with no pending flow or customer on rejection", async (t) => {
  const p = authFixture(), f = await setup(t, { authOptions: p.options });
  p.configuration.external.facebook = false;
  assert.equal((await f.other.call("/api/auth/oauth", "POST", { provider: "facebook" })).status, 503);
  assert.equal(f.repo.one("SELECT count(*) n FROM auth_flows").n, 0);
  for (const provider of ["Facebook", "facebook?redirect=evil", "github"])
    assert.equal((await f.other.call("/api/auth/oauth", "POST", { provider })).status, 422);
  p.configuration.external.facebook = true;
  f.auth.provider.cached = null;
  p.initial.email_confirmed_at = null;
  const start = await f.other.call("/api/auth/oauth", "POST", { provider: "facebook" });
  const state = new URL(new URL(start.data.url).searchParams.get("redirect_to")).searchParams.get("state");
  const rejected = await f.other.call("/api/auth/callback", "POST", { code: "valid-oauth-code", state });
  assert.equal(rejected.status, 403);
  assert.equal(rejected.data.error.code, "email_unverified");
  assert.equal(f.repo.one("SELECT count(*) n FROM auth_subjects").n, 0);
});

test("SQLite 012 preserves pending Google/Apple flows, row IDs, ciphertext and keys across upgrade and repeat startup", async (t) => {
  const p = authFixture(), f = await setup(t, { authOptions: p.options });
  await f.other.call("/api/auth/oauth", "POST", { provider: "google" });
  await f.guest.call("/api/auth/oauth", "POST", { provider: "apple" });
  const rows = f.repo.all("SELECT rowid,* FROM auth_flows ORDER BY rowid");
  const hosts = f.repo.all("SELECT * FROM hosts ORDER BY id");
  const key = Buffer.from(f.repo.key);
  const oldSchema = readFileSync(new URL("../migrations/007-managed-accounts-card-drafts.sql", import.meta.url), "utf8")
    .match(/CREATE TABLE auth_flows \([\s\S]*?\) STRICT;/)[0].replace("auth_flows", "auth_flows_v11");
  f.repo.transaction(() => f.repo.db.exec(oldSchema + `
    INSERT INTO auth_flows_v11(rowid,token_hash,verifier_ciphertext,provider,return_path,prior_host_id,expires_at)
      SELECT rowid,token_hash,verifier_ciphertext,provider,return_path,prior_host_id,expires_at FROM auth_flows;
    DROP TABLE auth_flows; ALTER TABLE auth_flows_v11 RENAME TO auth_flows;
    CREATE INDEX auth_flow_expiry ON auth_flows(expires_at);
    DELETE FROM review_schema_versions WHERE version=12;
  `));
  for (let i = 0; i < 2; i++) {
    const reopened = new SqliteReviewRepository(f.path, { seed: false });
    try {
      assert.deepEqual(reopened.all("SELECT rowid,* FROM auth_flows ORDER BY rowid"), rows);
      assert.deepEqual(reopened.all("SELECT * FROM hosts ORDER BY id"), hosts);
      assert.deepEqual(reopened.key, key);
      assert.equal(reopened.one("SELECT max(version) n FROM review_schema_versions").n, 12);
    } finally { reopened.close(); }
  }
});
