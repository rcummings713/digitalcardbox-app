-- Distributed request limits survive Worker/request restarts. No raw IP or actor
-- identifiers are retained. These short-lived records are not accepted content.
CREATE TABLE platform.request_limits (
 scope_hash TEXT NOT NULL CHECK(scope_hash ~ '^[a-f0-9]{64}$'),
 window_start TIMESTAMPTZ NOT NULL,
 expires_at TIMESTAMPTZ NOT NULL,
 request_count BIGINT NOT NULL CHECK(request_count > 0),
 PRIMARY KEY(scope_hash,window_start),
 CHECK(expires_at > window_start)
);
CREATE INDEX request_limits_expiry ON platform.request_limits(expires_at);
