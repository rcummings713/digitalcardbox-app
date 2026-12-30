-- Current-revision Trash checks and per-project history must not scan unrelated uploads.
CREATE INDEX template_project_revision ON template_history(project, revision DESC, action);
INSERT INTO review_schema_versions VALUES(21,strftime('%Y-%m-%dT%H:%M:%fZ','now'));
