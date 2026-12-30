CREATE TABLE template_review_notes (
 id TEXT PRIMARY KEY, project TEXT NOT NULL REFERENCES template_projects(id),
 author TEXT NOT NULL REFERENCES hosts(id), revision INTEGER NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('comment','changes')),
 body TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE INDEX template_review_timeline ON template_review_notes(project,revision DESC);
CREATE TABLE template_review_files (
 id TEXT PRIMARY KEY, note TEXT NOT NULL REFERENCES template_review_notes(id),
 name TEXT NOT NULL, size INTEGER NOT NULL CHECK(size BETWEEN 1 AND 450000),
 ciphertext TEXT NOT NULL
);
CREATE INDEX template_review_attachments ON template_review_files(note);
CREATE INDEX template_review_queue ON template_projects(stage,updated_at DESC);
INSERT INTO review_schema_versions VALUES(23,strftime('%Y-%m-%dT%H:%M:%fZ','now'));
