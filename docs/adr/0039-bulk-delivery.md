# ADR 0039 · Recipient imports and delivery

Accepted for DEV. The browser reads files locally. It discards imported numbers before constructing an invitation. Only explicitly entered US numbers can be used for texts. The API validates origin and destination. A database check blocks imported SMS rows. Origin is a client declaration and cannot prove that a human typed a number.

Use the existing encrypted queues. A confirmed provider rate limit sets a UTC retry time. A timeout, server error or interrupted send stays uncertain until investigated. Count SMS segments across cards, codes and invitations in the same transaction as the claim. Keep the live invitation gate disabled pending confirmation of the registered campaign scope. See the Twilio account review.

Use SQLite migration 023 and PostgreSQL 015. Existing messages keep their original payload and state. Legacy origin defaults apply to older rows only. No provider identifiers or unencrypted contact details are needed to parse a file.
