# Production SMS account review

**30 December 2026 update.** The owner confirmed Twilio coverage for event invitations and save-the-dates and requested group card delivery. Each recipient gets a private message. Imported phone numbers remain excluded. Keep separate text consent, US number validation, STOP suppression, signed callbacks, quiet hours for events and segment limits. The confirmation does not cover reminders or marketing. The following review documents the earlier registration as observed. No account registration was changed.

## Original account review

29 December 2026 (New York) · TASK-00 · [#176](https://github.com/rcummings713/digitalcardbox-app/issues/176)

**The verified campaign describes one personal card sent to one person.** Ask
Twilio to confirm how the recipient's consent must be obtained, including for
current cards. Keep group orders and event texts out of production pending
written coverage. The number is a local long code, so the toll-free guidance
in [the bulk spec](BULK_SEND_AND_CART.md#81-twilio-rules-for-texts) cannot
establish approval here.

Read-only review of Twilio One Console, Messaging and Pricing APIs, Cloudflare
Worker settings and the public PROD readiness response. No texts, support
requests, registration submissions, configuration changes or secret changes.

## 1. Sender pool

TheDigitalCardBox PROD has one sender, a US local SMS/MMS number (A2P 10DLC).
No toll-free sender, short code or other channel sender appeared in the pool.

## 2. Registration and opt-in

The service's 10DLC Compliance tab says **Complete** and **Verified**. The
campaign API agrees (`VERIFIED`, `SOLE_PROPRIETOR`, live). The services list
also displayed a general setup prompt. The service-specific status is the
evidence used here.

The registered use case describes a greeting-card creator requesting a
one-time code on their own mobile, a verified creator choosing one individual
to receive a private card link, and an optional private receipt for the creator.
The five samples cover verification, the recipient card and three sender
receipt or purchase updates. All include the brand and opt-out instructions.
Sample bodies and identifiers are omitted.

The submitted flow describes the **creator** entering their own number,
checking an initially clear box for verification and transactional updates,
then requesting the code. The disclosure covers rates, STOP, Terms and Privacy.
It still describes SMS as disabled during review. It does not document how
the **recipient** consented. Confirm that point against [Twilio's messaging
policy](https://www.twilio.com/en-us/legal/messaging-policy) with Support.

## 3. Does the description cover each use?

| Use | Match | Reason |
| --- | --- | --- |
| One personal card to one person | Yes | Explicitly described and sampled. Recipient consent evidence remains an open question. |
| Several recipients in one paid order | Unclear | Only a single selected recipient is described. No group order or volume rule appears. |
| Event invitations and save-the-dates | No | Neither appears in the use case, flow or samples. No reminder use is described. |

## 4. Opt-out and destinations

- Advanced Opt-Out appears enabled. The service's Opt-out tab shows editable
  keyword sets and a custom branded reply for HELP and INFO, with a support
  destination, STOP instructions and rates disclosure. STOP and START are
  configured. [Twilio documents these custom replies](https://www.twilio.com/docs/messaging/services)
  under Advanced Opt-Out. No live reply was tested.
- **Twilio permits Canada and the United States.** These were the only checked
  destinations under Messaging → Geo Permissions. The application separately
  restricts delivery to US numbers. Robert should review whether any other
  traffic needs Canada before approving a US-only account setting.

## 5. Delivery health

The last 30 complete UTC days (30 November through 29 December 2026) had
**5 outbound SMS, 7 segments, 5 delivered, 0 failed, 0 undelivered and 0 still
in sent or pending states**. The messages list was also checked by creation
date to include failures without a send time. No error codes appeared,
including 30007. This small sample cannot predict filtering at higher volume.

## 6. Throughput and cost

The [sole proprietor limit](https://help.twilio.com/articles/4407882914971)
is 1 message segment per second. The campaign reports AT&T class W at
**0.25 per second** (15 per minute) and T-Mobile Starter. The
[T-Mobile brand cap](https://help.twilio.com/articles/1260804800549)
is **1,000 segments per day**. Twilio's [US overview](https://help.twilio.com/articles/1260800720410)
estimates up to 3,000 across US networks depending on traffic mix. No additional
account-wide daily ceiling was visible. The app currently limits direct
messages to 200 estimated segments per day. A 500-person two-segment send
could consume the entire T-Mobile allowance if every destination used that network.

The account Pricing API returned $0.0083 per outbound US local SMS segment.
Adding the [published long-code carrier fees](https://www.twilio.com/en-us/sms/pricing/us)
gives these estimates in USD, excluding taxes and fixed charges.

| Destination network | Carrier fee | Total per segment |
| --- | ---: | ---: |
| AT&T | $0.0035 | $0.0118 |
| T-Mobile | $0.0045 | $0.0128 |
| Verizon and US Cellular | $0.0050 | $0.0133 |
| Other US carriers | $0.0042 | $0.0125 |

## 7. Production Worker

| Flag | Value |
| --- | --- |
| `DCB_SMS_VIRAL_APPROVED` | true |
| `DCB_INVITATION_SMS_ENABLED` | missing |

Cloudflare lists the first binding as a secret. Its effective value follows
from the live direct session reporting Twilio mode and SMS ready, which
requires that flag in `server/sms-provider.mjs`. Cloudflare had no binding
for the second. Direct readiness provides no evidence of invitation approval.

## Draft for Robert to review and send

**Subject — Scope of our verified sole proprietor 10DLC campaign**

Our customers send personal greeting cards to people they know. We would also
like to offer event invitations and save-the-dates. We propose having the
customer enter each mobile number by hand and confirm that the person agreed.
Each recipient would get one text identifying the sender, with a private link
and STOP instructions. We use a US local number on a verified sole proprietor
10DLC campaign. Could you confirm the following in writing?

1. Is the customer's confirmation sufficient for a personal card, or what proof of direct recipient consent do you require?
2. Can one customer enter several numbers and send to everyone in a single paid order? What limit applies?
3. Does pasting a list of numbers count as importing contacts?
4. Does choosing individual contacts with a phone's native picker count as importing contacts?
5. Would a lower per-card price on larger orders be considered a discount for sending?
6. Can one guest receive a save-the-date and an invitation as separate one-time texts? Which registration would cover these?
7. If a guest enters their own number and checks an optional consent box, may we text the invitation and reminders? Which registration and disclosures would cover that?

## After a reply

Bring any gap in current card coverage to Robert immediately. For future
settings, use the confirmed per-order limit (one if required), exclude pasted
numbers if treated as imports, and keep imported contacts email-only unless
Robert changes that decision. Revisit the proposed daily budget against
carrier limits. Seek approval before any account or registration change.
