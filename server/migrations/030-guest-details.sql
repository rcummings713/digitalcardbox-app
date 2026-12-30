CREATE TABLE event_detail_links (
 event_id TEXT PRIMARY KEY REFERENCES events(id) ON DELETE CASCADE, token_hash TEXT UNIQUE, token_ciphertext TEXT,
 revision INTEGER NOT NULL DEFAULT 1,submissions INTEGER NOT NULL DEFAULT 0 CHECK(submissions BETWEEN 0 AND 500),
 CHECK ((token_hash IS NULL)=(token_ciphertext IS NULL))
) STRICT;
CREATE TABLE event_contacts (
 id TEXT PRIMARY KEY,event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
 details_ciphertext TEXT NOT NULL,email_hash TEXT NOT NULL,phone_hash TEXT,phone_origin TEXT,
 consent_text TEXT,consent_at TEXT,added_at TEXT,created_at TEXT NOT NULL,
 UNIQUE(event_id,id), UNIQUE(event_id,email_hash),
 CHECK((phone_hash IS NULL AND phone_origin IS NULL AND consent_text IS NULL AND consent_at IS NULL)
 OR (phone_hash IS NOT NULL AND phone_origin IS NOT NULL AND phone_origin='opted_in' AND consent_text IS NOT NULL AND consent_at IS NOT NULL))
) STRICT;
CREATE INDEX event_contacts_created ON event_contacts(event_id,created_at);
CREATE TABLE event_text_counts (
 event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE, phone_hash TEXT NOT NULL,used INTEGER NOT NULL CHECK(used BETWEEN 0 AND 3), PRIMARY KEY(event_id,phone_hash)
) STRICT;
CREATE TABLE detail_submissions (id TEXT PRIMARY KEY,address_hash TEXT NOT NULL,created_at TEXT NOT NULL) STRICT;
CREATE INDEX detail_rate ON detail_submissions(address_hash);
CREATE INDEX detail_expiry ON detail_submissions(created_at);
INSERT INTO review_schema_versions VALUES(30,strftime('%Y-%m-%dT%H:%M:%fZ','now'));
