-- Extend the existing sandbox purchase records; never mix external gift activity.
ALTER TABLE billing_payment_attempts ADD COLUMN provider TEXT NOT NULL DEFAULT 'stripe'
 CHECK(provider IN ('stripe','paypal'));
ALTER TABLE billing_provider_events RENAME TO billing_provider_events_legacy;
CREATE TABLE billing_provider_events (
 provider TEXT NOT NULL CHECK(provider IN ('stripe','paypal')), provider_event_id TEXT NOT NULL,
 type TEXT NOT NULL, digest TEXT NOT NULL, processed_at TEXT NOT NULL,
 PRIMARY KEY(provider,provider_event_id)
) STRICT;
INSERT INTO billing_provider_events SELECT * FROM billing_provider_events_legacy;
DROP TABLE billing_provider_events_legacy;
INSERT INTO review_schema_versions VALUES(9,strftime('%Y-%m-%dT%H:%M:%fZ','now'));
