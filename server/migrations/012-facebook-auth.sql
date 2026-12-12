-- Preserve pending Google/Apple PKCE flows and their encrypted verifiers.
CREATE TABLE auth_flows_v12 (
 token_hash TEXT PRIMARY KEY, verifier_ciphertext TEXT NOT NULL,
 provider TEXT NOT NULL CHECK(provider IN('google','apple','facebook')),
 return_path TEXT NOT NULL, prior_host_id TEXT REFERENCES hosts(id), expires_at TEXT NOT NULL
) STRICT;
INSERT INTO auth_flows_v12(rowid,token_hash,verifier_ciphertext,provider,return_path,prior_host_id,expires_at)
 SELECT rowid,token_hash,verifier_ciphertext,provider,return_path,prior_host_id,expires_at FROM auth_flows;
DROP TABLE auth_flows;
ALTER TABLE auth_flows_v12 RENAME TO auth_flows;
CREATE INDEX auth_flow_expiry ON auth_flows(expires_at);
INSERT INTO review_schema_versions VALUES(12,strftime('%Y-%m-%dT%H:%M:%fZ','now'));
