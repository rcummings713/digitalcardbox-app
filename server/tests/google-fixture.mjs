import assert from "node:assert/strict";
import { createHash } from "node:crypto";
export function googleFixture(origin = "https://cards.example.test") {
  const config = {
    client: "other-project",
    secret: "fixture-secret",
    origin,
    exchanges: 0,
    calls: 0,
    verifier: "",
    async fetcher(url, options) {
      if (url === "https://oauth2.googleapis.com/token") {
        config.exchanges++;
        config.verifier = options.body.get("code_verifier");
        assert.equal(
          options.body.get("redirect_uri"),
          origin + "/contacts/google/callback",
        );
        return Response.json({
          access_token: "access-fixture",
          refresh_token: "no-store-fixture",
        });
      }
      const u = new URL(url);
      config.calls++;
      assert.equal(options.headers.authorization, "Bearer access-fixture");
      assert.equal(u.searchParams.get("personFields"), "names,emailAddresses");
      assert.equal(u.searchParams.get("pageSize"), "1000");
      if (u.searchParams.has("pageToken"))
        return Response.json({
          connections: [
            {
              names: [{ displayName: "Chris" }],
              emailAddresses: [{ value: "chris@example.test" }],
            },
          ],
        });
      return Response.json({
        nextPageToken: "next",
        connections: [
          {
            names: [{ displayName: "Maya Lee" }],
            emailAddresses: [{ value: "maya@example.test" }],
            phoneNumbers: [{ value: "2025550101" }],
          },
        ],
      });
    },
  };
  return config;
}
export async function googleChecks(t, setup) {
  const config = googleFixture(),
    { host, other, guest, repo } = await setup(t, { googleContacts: config });
  const call = (agent, path, body = {}) =>
    agent.call("/api/contacts/google/" + path, "POST", body);
  await host.login();
  await other.login();
  assert.equal((await call(guest, "start")).status, 401);
  const start = async () => {
    const r = await call(host, "start");
    assert.equal(r.status, 200, JSON.stringify(r.data));
    return new URL(r.data.url).searchParams;
  };
  const params = await start();
  assert.equal(
    params.get("scope"),
    "https://www.googleapis.com/auth/contacts.readonly",
  );
  assert.equal(params.get("code_challenge_method"), "S256");
  const data = { state: params.get("state"), code: "code-fixture" };
  assert.equal((await call(other, "callback", data)).status, 410);
  const first = await call(host, "callback", data);
  assert.equal(first.status, 200, JSON.stringify(first.data));
  assert.equal((await call(host, "callback", data)).status, 410);
  assert.equal(config.exchanges, 1);
  assert.equal(config.calls, 2);
  assert.equal(
    createHash("sha256").update(config.verifier).digest("base64url"),
    params.get("code_challenge"),
  );
  const rows = await repo.all("SELECT * FROM google_contact_imports");
  assert.equal(rows.length, 1);
  assert.doesNotMatch(
    JSON.stringify(rows),
    /access-fixture|no-store-fixture|Maya|example.test|code-fixture/,
  );
  assert.equal((await call(other, "take", first.data)).status, 410);
  const taken = await call(host, "take", first.data);
  assert.deepEqual(
    taken.data.people.map((p) => [p.name, p.channel, p.phone]),
    [
      ["Maya Lee", "email", ""],
      ["Chris", "email", ""],
    ],
  );
  assert.equal((await call(host, "take", first.data)).status, 410);
  assert.deepEqual((await host.call("/api/contacts")).data.contacts, []);
  const state = (await start()).get("state");
  const late = await call(host, "callback", { ...data, state });
  const expired = (await start()).get("state");
  await repo.run(
    "UPDATE google_contact_imports SET expires_at=?",
    "2000-01-01T00:00:00.000Z",
  );
  assert.equal((await call(host, "take", late.data)).status, 410);
  assert.equal(
    (await call(host, "callback", { ...data, state: expired })).status,
    410,
  );
  assert.equal(
    (await repo.one("SELECT count(*) n FROM google_contact_imports")).n,
    0,
  );
}
