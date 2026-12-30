# ADR 0039 · Recipient imports and delivery

Accepted for DEV. The browser reads files locally. It discards imported numbers before constructing an invitation. Only explicitly entered US numbers can be used for texts. The API validates origin and destination. A database check blocks imported SMS rows. Origin is a client declaration and cannot prove that a human typed a number.

Use the existing encrypted queues. A confirmed provider rate limit sets a UTC retry time. A timeout, server error or interrupted send stays uncertain until investigated. Count SMS segments across cards, codes and invitations in the same transaction as the claim. Keep the live invitation gate disabled pending confirmation of the registered campaign scope. See the Twilio account review.

Use SQLite migration 025 and PostgreSQL 015. Existing messages keep their original payload and state. Legacy origin defaults apply to older rows only. No provider identifiers or unencrypted contact details are needed to parse a file.

## Personal and group invitations, 30 December 2026

A personal invitation or save-the-date to one distinct email address can go out without a postal line. It still needs a working sender, a signed delivery webhook, a private alert inbox and an HTTPS origin. Include TheDigitalCardBox, the host and the unsubscribe link. Never print the alert inbox in the footer.

For live group email, require a configured business address before accepting the send. Apply the same distinction to saved batches, counting all email destinations including those already delivered. Keep any waiting group messages queued while the address is missing. Leave SMS, personal cards, test outboxes, consent, suppressions and limits unchanged.

The distinction follows the app’s individual and group delivery model. [Resend](https://resend.com/legal/acceptable-use) requires a valid address and company name for bulk sends. Its policy does not define a numeric threshold. Treating multiple distinct email destinations in a batch as a group is the product decision. Revisit it if the provider clarifies the rules for personal invitations.
