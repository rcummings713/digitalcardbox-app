ALTER TABLE cards ADD COLUMN relationship TEXT CHECK (relationship IN ('Family','Friends','Work','Neighbours','Other'));
ALTER TABLE cards ADD COLUMN opened_at TEXT;
ALTER TABLE cards ADD COLUMN favorite INTEGER NOT NULL DEFAULT 0 CHECK (favorite IN (0,1));
ALTER TABLE cards ADD COLUMN thanked INTEGER NOT NULL DEFAULT 0 CHECK (thanked IN (0,1));
INSERT INTO review_schema_versions VALUES(15,strftime('%Y-%m-%dT%H:%M:%fZ','now'));
