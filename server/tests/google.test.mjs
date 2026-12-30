import test from "node:test";
import { setup } from "./helpers.mjs";
import { googleChecks, googleFixture } from "./google-fixture.mjs";
import assert from "node:assert/strict";
test("Google contacts scopes, ownership, replay and expiry", (t) =>
  googleChecks(t, setup));
test("production never starts contact imports", async (t) => {
  const f = await setup(t, {
    production: true,
    googleContacts: googleFixture(),
  });
  assert.equal(
    (await f.host.call("/api/contacts/google/start", "POST", {})).status,
    404,
  );
});
