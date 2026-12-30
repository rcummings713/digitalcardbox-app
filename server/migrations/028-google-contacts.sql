CREATE TABLE google_contact_imports (
 id TEXT PRIMARY KEY, host_id TEXT NOT NULL REFERENCES hosts(id) ON DELETE CASCADE,
 binding TEXT NOT NULL,phase TEXT NOT NULL CHECK(phase IN ('pending','ready')),
 ciphertext TEXT NOT NULL,expires_at TEXT NOT NULL
) STRICT;
CREATE INDEX google_import_expiry ON google_contact_imports(expires_at);
INSERT INTO review_schema_versions VALUES(28,strftime('%Y-%m-%dT%H:%M:%fZ','now'));
