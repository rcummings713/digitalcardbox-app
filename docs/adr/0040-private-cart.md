# ADR 0040 · Private card carts

A cart belongs to the existing direct session. Receipt-only sessions cannot use it. A browser starts checkout from one open, versioned cart. Server transactions own all changes. Lines and people are separate requests so that a large design never crowds out the recipient list.

Keep the design, contact details, stand-in word, notes, gifts and sender encrypted. Only keyed hashes participate in address matching. Each saved person is unique within a line. A second line can reuse an address. Message rendering substitutes a first name once as plain text and rechecks the final length.

One approved studio job can be associated with several lines and cards through join tables. An unclaimed photo can expire only when those associations no longer protect it. Clear abandoned cart content after 30 days. Purchased content has its own retention rules.

Migrations SQLite 026 and PostgreSQL 016 reserve separate cart order, payment, refund and discount records. A promotion redemption can reference exactly one event, direct or cart order. Existing orders retain their original pricing and receipt routes. The direct checkout flow is unchanged in this step.
