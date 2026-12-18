CREATE TABLE composition_drafts (
  host_id TEXT NOT NULL REFERENCES hosts(id),
  id TEXT NOT NULL,
  scope TEXT NOT NULL,
  ciphertext TEXT NOT NULL,
  saved_at BIGINT NOT NULL,
  PRIMARY KEY (host_id, id)
);
INSERT INTO review_schema_versions VALUES(16,strftime('%Y-%m-%dT%H:%M:%fZ','now'));
