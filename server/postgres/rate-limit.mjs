import { createHmac } from "node:crypto";
import { fail } from "../domain/events.mjs";

// Composition-layer abuse limits use one atomic PostgreSQL write. The HMAC key
// stays outside the database; records contain no raw addresses, email or IDs.
export class PostgresRateLimiter {
  constructor(pool, key, clock = () => Date.now()) {
    this.pool = pool;
    this.key = key;
    this.clock = clock;
  }
  async consume(scope, maximum, period = 60000) {
    if (typeof scope !== "string" || scope.length > 1000 ||
        !Number.isSafeInteger(maximum) || maximum < 1 || maximum > 10000 ||
        !Number.isSafeInteger(period) || period < 1000 || period > 86400000)
      throw new Error("invalid_rate_limit");
    const start = Math.floor(this.clock() / period) * period;
    const hash = createHmac("sha256", this.key).update("request-limit-v1:" + period + ":" + scope).digest("hex");
    const value = await this.pool.query(
      `INSERT INTO platform.request_limits(scope_hash,window_start,expires_at,request_count)
       VALUES($1,$2,$3,1) ON CONFLICT(scope_hash,window_start)
       DO UPDATE SET request_count=LEAST(platform.request_limits.request_count+1,10001)
       RETURNING request_count`,
      [hash, new Date(start).toISOString(), new Date(start + period).toISOString()],
    );
    if (Number(value.rows[0].request_count) > maximum)
      fail(429, "Please wait a moment before trying again.", "rate_limited");
  }
  async prune() {
    await this.pool.query(`DELETE FROM platform.request_limits WHERE ctid IN
      (SELECT ctid FROM platform.request_limits WHERE expires_at<CURRENT_TIMESTAMP LIMIT 1000)`);
  }
}
