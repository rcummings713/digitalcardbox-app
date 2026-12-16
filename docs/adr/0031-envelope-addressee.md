# ADR 0031. Editable card envelope addressee

Accepted for the isolated DEV preview on December 16, 2026.

Guests can personalize the envelope’s To line. Cards owns this optional text in the existing version 2 design JSON at `envelope.to`. The card boundary accepts a string of up to 40 characters, rejects control characters, and trims surrounding whitespace. The same design travels through the draft, submission, and authorized card views. Earlier designs use the event host name when the field is absent. An explicitly cleared addressee displays the neutral envelope greeting.

Personal Cards uses the recipient name as the shared value for the envelope editor and delivery Details. The SMS number remains a separate field. Hosts, authentication, access rules, and payment behavior continue to use their existing contracts. Existing draft and design storage carry the additional field without a schema migration or backfill.
