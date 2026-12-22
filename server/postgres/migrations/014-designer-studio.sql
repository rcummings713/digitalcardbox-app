CREATE TABLE identity.designer_grants (
 host_id TEXT PRIMARY KEY REFERENCES identity.customers(id), issuer TEXT NOT NULL, subject TEXT NOT NULL,
 granted_by TEXT NOT NULL REFERENCES identity.customers(id), granted_at TIMESTAMPTZ NOT NULL, expires_at TIMESTAMPTZ NOT NULL,
 revoked_at TIMESTAMPTZ, scopes TEXT NOT NULL, UNIQUE(issuer,subject)
);
CREATE TABLE cards.template_projects (
 id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('card','invitation','save-the-date')),
 original TEXT, creator TEXT NOT NULL REFERENCES identity.customers(id), assignee TEXT REFERENCES identity.customers(id),
 stage TEXT NOT NULL CHECK(stage IN ('draft','review','changes','published')),
 revision BIGINT NOT NULL, draft TEXT NOT NULL, feedback TEXT NOT NULL,
 live_id TEXT, archived BIGINT NOT NULL DEFAULT 0 CHECK(archived IN (0,1)),
 updated_at TIMESTAMPTZ NOT NULL, UNIQUE(kind,original)
);
CREATE INDEX template_work ON cards.template_projects(assignee,updated_at);
CREATE TABLE cards.template_editions (
 id TEXT PRIMARY KEY, project TEXT NOT NULL REFERENCES cards.template_projects(id),
 edition_no BIGINT NOT NULL, content TEXT NOT NULL, approved_by TEXT NOT NULL REFERENCES identity.customers(id),
 approved_at TIMESTAMPTZ NOT NULL, UNIQUE(project,edition_no)
);
CREATE TABLE cards.template_assets (
 id TEXT PRIMARY KEY, creator TEXT NOT NULL REFERENCES identity.customers(id), image BYTEA NOT NULL,
 released BIGINT NOT NULL CHECK(released IN (0,1)), created_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX template_uploads ON cards.template_assets(creator,created_at);
CREATE TABLE cards.template_history (
 id TEXT PRIMARY KEY, actor TEXT NOT NULL REFERENCES identity.customers(id), project TEXT NOT NULL,
 action TEXT NOT NULL, revision BIGINT NOT NULL, recorded_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX template_activity ON cards.template_history(recorded_at);
