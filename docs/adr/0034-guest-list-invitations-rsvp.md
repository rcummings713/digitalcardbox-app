# ADR 0034. Guest list, invitations and RSVPs

**Status** Proposed for owner approval under Round 21 ISSUE-212.

Use event-scoped contacts and households, with encrypted email and phone fields. Keep anonymous event guests independent until a personal token or host-confirmed match provides a same-event link. Track invitations and RSVP revisions separately. Put references in the existing transactional outbox and deduplicate by event, recipient, channel and operation. Recheck the RSVP deadline, membership, scheduling limits and suppression immediately before each send. RSVP links hold unguessable secrets and have scoped expiry and revocation. Hosts alone can read contacts.

The schema proposal adds household and contact records, personal invitation capabilities, delivery attempts, RSVP revisions and channel suppression. Use same-event composite foreign keys and scoped retention, erasure and audit. Keep STOP suppression across invitation events using a normalized keyed phone reference. Confirm consent and sender identity, approve the invitation-specific A2P 10DLC campaign and complete legal review before activating any live channel. Validate in DEV using only the email and SMS outboxes.

Twilio's US long-code base is $0.0083 per SMS segment. Five hundred one-segment invitations would cost $4.15 at that base. One invitation plus two reminders to all 500 recipients would cost $12.45 before carrier, campaign, number and email fees. The preview must show segment counts, and the email estimate depends on the provider and plan approved by the owner. [Twilio SMS pricing](https://www.twilio.com/en-us/sms/pricing/us) · [Twilio A2P fees](https://help.twilio.com/hc/en-us/articles/1260803965530-A2P-10DLC-Fees)
