ALTER TABLE billing.payment_attempts ADD COLUMN host_customer_id TEXT;
ALTER TABLE billing.direct_attempts ADD COLUMN host_customer_id TEXT;
CREATE TABLE events.stationery_designs (
 id TEXT PRIMARY KEY, event_id TEXT NOT NULL REFERENCES events.events(id), kind TEXT NOT NULL CHECK(kind IN ('invitation','save-the-date')),
 name TEXT NOT NULL, design_json TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1,
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE(event_id,id)
);
CREATE TABLE events.stationery_selections (
 event_id TEXT NOT NULL REFERENCES events.events(id),kind TEXT NOT NULL CHECK(kind IN ('invitation','save-the-date')),
 design_id TEXT NOT NULL, design_revision INTEGER NOT NULL,
 PRIMARY KEY(event_id,kind),FOREIGN KEY(event_id,design_id) REFERENCES events.stationery_designs(event_id,id)
);
CREATE TABLE events.stationery_batches (
 id TEXT PRIMARY KEY,event_id TEXT NOT NULL REFERENCES events.events(id),host_id TEXT NOT NULL REFERENCES identity.customers(id),
 design_id TEXT NOT NULL, design_revision INTEGER NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('invitation','save-the-date')),
 request_key TEXT NOT NULL,digest TEXT NOT NULL,design_json TEXT NOT NULL,created_at TEXT NOT NULL,
 UNIQUE(event_id,request_key),UNIQUE(event_id,id),FOREIGN KEY(event_id,design_id) REFERENCES events.stationery_designs(event_id,id)
);
CREATE TABLE events.stationery_messages (
 id TEXT PRIMARY KEY,event_id TEXT NOT NULL,batch_id TEXT NOT NULL,channel TEXT NOT NULL CHECK(channel IN ('email','sms')),
 recipient_ciphertext TEXT NOT NULL,recipient_hash TEXT NOT NULL,payload_ciphertext TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('pending','sending','test-queued','accepted','delivered','failed','uncertain','cancelled')),
 provider_id TEXT,error_code TEXT,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,
 UNIQUE(batch_id,channel,recipient_hash),FOREIGN KEY(event_id,batch_id) REFERENCES events.stationery_batches(event_id,id)
);
CREATE INDEX invitation_delivery_work ON events.stationery_messages(state,created_at);
