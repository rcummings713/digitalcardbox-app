// Logical repository names map to private, module-owned PostgreSQL tables.
export const tables = {
  hosts: "identity.customers",
  host_sessions: "identity.host_sessions",
  auth_subjects: "identity.auth_subjects",
  auth_flows: "identity.auth_flows",
  auth_sessions: "identity.auth_sessions",
  event_guests: "identity.event_guests",
  guest_sessions: "identity.guest_sessions",
  events: "events.events",
  share_links: "events.share_links",
  cards: "cards.submissions",
  card_drafts: "cards.drafts",
  card_art: "cards.artwork",
  studio_sessions: "cards.studio_sessions",
  studio_jobs: "cards.studio_artwork",
  direct_sessions: "cards.direct_sessions",
  direct_verifications: "cards.direct_verifications",
  direct_cards: "cards.direct_cards",
  ai_card_jobs: "ai.requests",
  usage_counters: "ai.usage_buckets",
  gift_destinations: "gifts.routes",
  gift_intents: "gifts.gift_intents",
  flags: "platform.feature_flags",
  audit: "platform.audit_events",
  runtime_settings: "platform.runtime_settings",
  feedback: "platform.feedback",
  feedback_sessions: "platform.feedback_sessions",
  direct_sms_outbox: "platform.sms_outbox",
  direct_sms_optouts: "platform.sms_optouts",
  direct_sms_suppressions: "platform.sms_suppressions",
  book_snapshots: "book.snapshots",
  book_snapshot_entries: "book.snapshot_entries",
  billing_customers: "billing.customers",
  billing_orders: "billing.orders",
  billing_order_items: "billing.order_items",
  billing_payment_attempts: "billing.payment_attempts",
  billing_provider_events: "billing.provider_events",
  billing_entitlements: "billing.entitlements",
  billing_refunds: "billing.refunds",
  billing_direct_orders: "billing.direct_orders",
  billing_direct_attempts: "billing.direct_attempts",
  billing_direct_refunds: "billing.direct_refunds",
};
export const schemas = [
  ...new Set(Object.values(tables).map((name) => name.split(".")[0])),
];
export const quotedTable = (name) =>
  name
    .split(".")
    .map((part) => '"' + part + '"')
    .join(".");
