CREATE TABLE designer_grants (
 host_id TEXT PRIMARY KEY REFERENCES hosts(id), issuer TEXT NOT NULL, subject TEXT NOT NULL,
 granted_by TEXT NOT NULL REFERENCES hosts(id), granted_at TEXT NOT NULL, expires_at TEXT NOT NULL,
 revoked_at TEXT, scopes TEXT NOT NULL, UNIQUE(issuer,subject)
);
CREATE TABLE template_projects (
 id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('card','invitation','save-the-date')),
 original TEXT, creator TEXT NOT NULL REFERENCES hosts(id), assignee TEXT REFERENCES hosts(id),
 stage TEXT NOT NULL CHECK(stage IN ('draft','review','changes','published')),
 revision INTEGER NOT NULL, draft TEXT NOT NULL, feedback TEXT NOT NULL,
 live_id TEXT, archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1)),
 updated_at TEXT NOT NULL, UNIQUE(kind,original)
);
CREATE INDEX template_work ON template_projects(assignee,updated_at);
CREATE TABLE template_editions (
 id TEXT PRIMARY KEY, project TEXT NOT NULL REFERENCES template_projects(id),
 edition_no INTEGER NOT NULL, content TEXT NOT NULL, approved_by TEXT NOT NULL REFERENCES hosts(id),
 approved_at TEXT NOT NULL, UNIQUE(project,edition_no)
);
CREATE TABLE template_assets (
 id TEXT PRIMARY KEY, creator TEXT NOT NULL REFERENCES hosts(id), image BLOB NOT NULL,
 released INTEGER NOT NULL CHECK(released IN (0,1)), created_at TEXT NOT NULL
);
CREATE INDEX template_uploads ON template_assets(creator,created_at);
CREATE TABLE template_history (
 id TEXT PRIMARY KEY, actor TEXT NOT NULL REFERENCES hosts(id), project TEXT NOT NULL,
 action TEXT NOT NULL, revision INTEGER NOT NULL, recorded_at TEXT NOT NULL
);
CREATE INDEX template_activity ON template_history(recorded_at);
INSERT INTO review_schema_versions VALUES(20,strftime('%Y-%m-%dT%H:%M:%fZ','now'));
