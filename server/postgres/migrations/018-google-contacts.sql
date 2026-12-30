CREATE TABLE identity.google_contact_imports (
 id TEXT PRIMARY KEY, host_id TEXT NOT NULL REFERENCES identity.customers(id) ON DELETE CASCADE,
 binding TEXT NOT NULL,phase TEXT NOT NULL CHECK(phase IN ('pending','ready')),
 ciphertext TEXT NOT NULL,expires_at TEXT NOT NULL
);
CREATE INDEX google_import_expiry ON identity.google_contact_imports(expires_at);
