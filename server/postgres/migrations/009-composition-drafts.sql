CREATE TABLE cards.composition_drafts (
  host_id TEXT NOT NULL REFERENCES identity.customers(id),
  id TEXT NOT NULL,
  scope TEXT NOT NULL,
  ciphertext TEXT NOT NULL,
  saved_at BIGINT NOT NULL,
  PRIMARY KEY (host_id, id)
);
