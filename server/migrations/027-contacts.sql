CREATE TABLE contacts (
 id TEXT PRIMARY KEY, host_id TEXT NOT NULL REFERENCES hosts(id) ON DELETE CASCADE,
 contact_ciphertext TEXT NOT NULL,            -- {name,firstName,nameOnCard,email,phone}
 email_hash TEXT, phone_hash TEXT,
 phone_origin TEXT CHECK(phone_origin IN ('typed','pasted','opted_in')),
 source TEXT NOT NULL CHECK(source IN ('created','order','file','device','google')),
 revision INTEGER NOT NULL DEFAULT 1, last_used_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
 CHECK(email_hash IS NOT NULL OR phone_hash IS NOT NULL),
 CHECK(phone_hash IS NULL OR phone_origin IS NOT NULL)
) STRICT;
CREATE UNIQUE INDEX contacts_email ON contacts(host_id,email_hash) WHERE email_hash IS NOT NULL;
CREATE INDEX contacts_host ON contacts(host_id,updated_at);

CREATE TABLE contact_requests (
 host_id TEXT NOT NULL REFERENCES hosts(id) ON DELETE CASCADE,request_key TEXT NOT NULL,
 digest TEXT NOT NULL,result TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(host_id,request_key)
) STRICT;
CREATE INDEX contacts_phone ON contacts(host_id,phone_hash);
INSERT INTO review_schema_versions VALUES(27,strftime('%Y-%m-%dT%H:%M:%fZ','now'));
