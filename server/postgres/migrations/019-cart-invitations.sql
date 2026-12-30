CREATE TABLE events.cart_invitation_holds (
 id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES billing.billing_cart_orders(id),
 event_id TEXT NOT NULL REFERENCES events.events(id), host_id TEXT NOT NULL REFERENCES identity.customers(id),
 request_key TEXT NOT NULL, people INTEGER NOT NULL CHECK(people BETWEEN 1 AND 500),
 period TEXT NOT NULL, snapshot_ciphertext TEXT,
 status TEXT NOT NULL CHECK(status IN ('held','released','closed')),
 UNIQUE(event_id,request_key)
);
CREATE INDEX cart_invitations_order ON events.cart_invitation_holds(order_id);
