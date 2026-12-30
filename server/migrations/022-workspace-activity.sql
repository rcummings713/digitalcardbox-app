-- Each Studio asset is audited. Frequent workspace refreshes only need the actor's latest 50 actions.
CREATE INDEX audit_actor_recent ON audit(actor_id, created_at DESC);
INSERT INTO review_schema_versions VALUES(22,strftime('%Y-%m-%dT%H:%M:%fZ','now'));
