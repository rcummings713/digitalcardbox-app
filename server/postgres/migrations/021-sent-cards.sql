-- Prior sends remain unassigned until the verified sender proves ownership.
ALTER TABLE cards.direct_cards
  ADD COLUMN sender_account_id TEXT REFERENCES identity.customers(id);
CREATE INDEX direct_account_sent
  ON cards.direct_cards(sender_account_id, sent_at DESC, id DESC)
  WHERE sender_account_id IS NOT NULL AND status='sent';
