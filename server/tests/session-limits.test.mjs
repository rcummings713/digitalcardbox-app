import test from "node:test";
import assert from "node:assert/strict";
import { Agent, setup } from "./helpers.mjs";

const sessions = [
  ["review", "review:ip:", 5, 50],
  ["direct", "direct:sessions:ip:", 30, 300],
  ["studio", "studio:sessions:", 20, 200],
];
const start = (agent, kind) => kind === "review"
  ? agent.call("/api/review/session", "POST", {})
  : agent.call(`/api/${kind}/session`);

for (const [label, options, raised] of [
  ["DEV", { hosted: true, environment: "dev" }, true],
  ["UAT", { hosted: true, environment: "test" }, true],
  ["unknown Worker", { hosted: true, environment: "other" }, false],
  ["local", { environment: "dev" }, false],
  ["production", { hosted: true, production: true, environment: "prod" }, false],
  ["production with conflicting configuration", { hosted: true, production: true, environment: "test" }, false],
]) {
  test(`${label} counts new sessions per IP, permits reuse and enforces its daily limits`, async t => {
    const { base, repo } = await setup(t, { ...options, reviewSessions: !options.production });
    for (const [kind, prefix, normal, elevated] of sessions) {
      const first = await start(new Agent(base), kind);
      if (kind === "review" && options.production) {
        assert.equal(first.status, 404);
        continue;
      }
      assert.equal(first.status, 200, kind);
      const limit = raised ? elevated : normal;
      // Seed only this disposable fixture's current counter, retaining its original key and period.
      const counter = repo.one("SELECT scope,period,used FROM usage_counters WHERE scope LIKE ?", prefix + "%");
      assert.equal(counter.used, 1);
      const key = [counter.scope, counter.period];
      repo.run("UPDATE usage_counters SET used=? WHERE scope=? AND period=?", limit - 1, ...key);
      const returning = new Agent(base);
      assert.equal((await start(returning, kind)).status, 200, kind + " last available session");
      assert.equal((await start(returning, kind)).status, 200, kind + " session reuse");
      const blocked = await start(new Agent(base), kind);
      assert.equal(blocked.status, 429, kind);
      assert.equal(blocked.data.error.code, "usage_limit");
      assert.equal(repo.one("SELECT used FROM usage_counters WHERE scope=? AND period=?", ...key).used, limit);
    }
  });
}
