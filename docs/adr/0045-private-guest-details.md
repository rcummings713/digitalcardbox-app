# 0045. One private guest details link per event

Accepted for DEV testing under #208. Implements the event-contact portion of [ADR 0034](0034-guest-list-invitations-rsvp.md). The broader RSVP proposal remains open.

The private form shares a guest's name and email with this event's host. The host can replace or turn off the link. The server stores a hash for lookup and encrypts the token for redisplay to the host. A closed or paused event blocks submissions. Private pages opt out of indexing, referrer sharing and caching.

Event contacts are separate from account contacts and anonymous visitors. A duplicate email returns the same acknowledgment without disclosing or changing the earlier response. Anonymous browsers cannot edit anyone's answer. A host must add a response, review the list and confirm the invitation. The delivery queue checks the selected event, recipient and suppression records again.

Only the opted-in number is retained. Record the exact invitation wording and time with its encrypted details. An event and phone digest together allow at most three guest texts, including those reserved at checkout. Cancellation releases a reservation. DEV and UAT use a test outbox. The production DCB_GUEST_DETAILS switch allows real submissions. Event texts also require DCB_INVITATION_SMS_ENABLED, a ready Twilio service and an allowed guest origin. Recheck the event, approved destination and recorded permission on dispatch. Keep household, reminder and RSVP workflows separate.

Rate limits cover twenty valid submissions in a rolling hour for a keyed address digest and five hundred per event across all versions of the link. Cleanup removes expired rate records. Deleting the event removes the corresponding contact list, link and text counts.

## Production activation, 30 December 2026

The owner confirmed Twilio coverage for event invitations and save-the-dates and requested group card delivery. Each recipient gets a private message. Imported phone numbers remain excluded. Keep separate text consent, US number validation, STOP suppression, signed callbacks, quiet hours for events and segment limits. The confirmation does not cover reminders or marketing.
