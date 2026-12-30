-- DEV history references the existing encrypted card. Guest sends remain unassigned.
ALTER TABLE direct_cards ADD COLUMN sender_account_id TEXT REFERENCES hosts(id);
CREATE INDEX direct_account_sent ON direct_cards(sender_account_id,sent_at DESC,id DESC)
  WHERE sender_account_id IS NOT NULL AND status='sent';
INSERT INTO review_schema_versions VALUES(24,strftime('%Y-%m-%dT%H:%M:%fZ','now'));
