ALTER TABLE direct_sms_outbox ADD COLUMN not_before TEXT;      -- fixes BUG-1
ALTER TABLE direct_email_outbox ADD COLUMN not_before TEXT;    -- this table arrives with TASK-01
ALTER TABLE invitation_messages ADD COLUMN not_before TEXT;
CREATE TABLE email_send_days (                 -- section 7.6: daily cap, ramp and health
 day TEXT PRIMARY KEY, cap INTEGER NOT NULL CHECK(cap>=0),
 bulk_sent INTEGER NOT NULL DEFAULT 0, system_sent INTEGER NOT NULL DEFAULT 0,
 bounced INTEGER NOT NULL DEFAULT 0, complained INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE TABLE email_events (                    -- one row per webhook event, so repeats are ignored
 id TEXT PRIMARY KEY, message_id TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('delivered','bounced','complained')),
 created_at TEXT NOT NULL
) STRICT;
CREATE TABLE sending_pauses (
 id TEXT PRIMARY KEY, scope TEXT NOT NULL CHECK(scope IN ('site','sender')), scope_id TEXT NOT NULL,
 reason TEXT NOT NULL, created_at TEXT NOT NULL, cleared_at TEXT, cleared_by TEXT REFERENCES hosts(id)
) STRICT;
ALTER TABLE invitation_messages ADD COLUMN source TEXT NOT NULL DEFAULT 'typed';
ALTER TABLE invitation_messages ADD COLUMN phone_origin TEXT DEFAULT 'typed'
 CHECK(channel <> 'sms' OR (source IN ('typed','saved','guest') AND phone_origin IS NOT NULL AND phone_origin IN ('typed','pasted','opted_in')));
ALTER TABLE invitation_batches ADD COLUMN consent_text TEXT;
ALTER TABLE email_send_days ADD COLUMN step INTEGER NOT NULL DEFAULT 0;
ALTER TABLE email_send_days ADD COLUMN warned INTEGER NOT NULL DEFAULT 0;
CREATE TABLE email_dispatches (
 id TEXT PRIMARY KEY, sender_hash TEXT NOT NULL, batch_id TEXT NOT NULL, address_hash TEXT NOT NULL,
 provider_id TEXT UNIQUE, reserved_at TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'pending'
) STRICT;
CREATE INDEX email_dispatch_batch ON email_dispatches(batch_id,state);
CREATE INDEX email_dispatch_host ON email_dispatches(sender_hash,reserved_at);
CREATE INDEX email_dispatch_time ON email_dispatches(reserved_at);
CREATE UNIQUE INDEX email_event_once ON email_events(message_id,kind);
CREATE UNIQUE INDEX active_pause ON sending_pauses(scope,scope_id) WHERE cleared_at IS NULL;
CREATE INDEX invitation_batch_state ON invitation_messages(batch_id,state);
CREATE INDEX invitation_recipient_state ON invitation_messages(recipient_hash,state);
CREATE INDEX email_message_provider ON invitation_messages(provider_id) WHERE provider_id IS NOT NULL;
CREATE INDEX direct_sms_outbox_due ON direct_sms_outbox(state,not_before,created_at,id);
CREATE INDEX direct_email_outbox_due ON direct_email_outbox(state,not_before,created_at,id);
CREATE INDEX invitation_messages_due ON invitation_messages(state,not_before,created_at,id);
INSERT INTO review_schema_versions VALUES(24,strftime('%Y-%m-%dT%H:%M:%fZ','now'));
