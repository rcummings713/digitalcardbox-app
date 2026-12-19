ALTER TABLE cards.submissions ADD COLUMN relationship TEXT CHECK (relationship IN ('Family','Friends','Work','Neighbours','Other'));
ALTER TABLE cards.submissions ADD COLUMN opened_at TIMESTAMPTZ;
ALTER TABLE cards.submissions ADD COLUMN favorite BIGINT NOT NULL DEFAULT 0 CHECK (favorite IN (0,1));
ALTER TABLE cards.submissions ADD COLUMN thanked BIGINT NOT NULL DEFAULT 0 CHECK (thanked IN (0,1));
