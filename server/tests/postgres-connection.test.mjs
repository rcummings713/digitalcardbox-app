import test from "node:test";
import assert from "node:assert/strict";
import { needsDatabasePassword, fillDatabasePassword } from "../../scripts/postgres-connection.mjs";

const origin = "aws-2-us-east-1.pooler.supabase.com";
const template = `postgresql://postgres.project_fixture:[YOUR-DATABASE-PASSWORD]@${origin}:5432/postgres`;

test("database templates request a private password, including encoded placeholders", () => {
  assert.equal(needsDatabasePassword(template), true);
  assert.equal(needsDatabasePassword(template.replace("[YOUR-DATABASE-PASSWORD]", "%5BYOUR-PASSWORD%5D")), true);
  assert.equal(needsDatabasePassword(template.replace(":[YOUR-DATABASE-PASSWORD]", "")), true);
  assert.equal(needsDatabasePassword(template.replace("[YOUR-DATABASE-PASSWORD]", "fixture")), false);
});

test("private password encoding preserves every byte without changing connection scope", () => {
  const password = ["a", "@", ":", "/", "%", "#", "?", " ", "é", "a"].join("");
  const url = new URL(fillDatabasePassword(template, password));
  assert.equal(decodeURIComponent(url.password), password);
  assert.equal(url.hostname, origin);
  assert.equal(url.port, "5432");
  assert.equal(url.username, "postgres.project_fixture");
  assert.equal(url.pathname, "/postgres");
  assert.equal(url.search, "");
  assert.equal(url.hash, "");
});

test("private input does not trim significant spaces or interpret percent escapes twice", () => {
  for (const password of [" a ", "a%40a", "a%a"]) {
    const url = new URL(fillDatabasePassword(template, password));
    assert.equal(decodeURIComponent(url.password), password);
  }
});

test("empty/placeholders and overwriting an existing password are rejected", () => {
  for (const password of ["", "[YOUR-DATABASE-PASSWORD]", "[YOUR-PASSWORD]"])
    assert.throws(() => fillDatabasePassword(template, password), /^Error: invalid_database_password$/);
  assert.throws(() => fillDatabasePassword(template.replace("[YOUR-DATABASE-PASSWORD]", "fixture"), "fixture"), /^Error: database_password_already_set$/);
});

test("invalid URI/scheme/encoding errors never expose credential input", () => {
  for (const value of ["invalid", template.replace("postgresql:", "https:"), template.replace("[YOUR-DATABASE-PASSWORD]", "a%a")])
    assert.throws(() => needsDatabasePassword(value), /^Error: invalid_database_connection$/);
});
