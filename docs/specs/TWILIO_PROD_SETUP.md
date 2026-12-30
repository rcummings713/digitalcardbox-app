# Twilio setup for TheDigitalCardBox PROD

**30 December 2026 update.** The owner confirmed Twilio coverage for event invitations and save-the-dates and requested group card delivery. Each recipient gets a private message. Imported phone numbers remain excluded. Keep separate text consent, US number validation, STOP suppression, signed callbacks, quiet hours for events and segment limits. The confirmation does not cover reminders or marketing. Production uses DCB_INVITATION_SMS_ENABLED with the existing service.

**29 December 2026 update (historical).** PROD uses Twilio for single personal cards on a
verified US local 10DLC campaign. Invitation SMS remains disabled. The service
has a custom HELP reply. Geographic permissions include Canada as well as the
US, while the app restricts SMS to US numbers. See the [account review](TWILIO_ACCOUNT_REVIEW.md)
for registration scope, consent questions, delivery history and costs. Leave
the existing account and bindings in place pending owner review.

## Historical setup notes

The December 9 instructions below describe the original trial and subsequent
activation steps. They are retained for reference. Do not repeat provisioning
on the active service.

9 December 2026. The owner wants to start without paid upgrades. Creating a
Twilio trial account is the free first step. The app's custom SMS delivery stays
off until compatible sending access and an approved sender exist. DEV/UAT keep
their existing clearly labeled outboxes; no outbox is substituted for real PROD
delivery.

### Creating the original trial

1. Open [Twilio signup](https://www.twilio.com/try-twilio). Use a business-owned
   email and a mobile you control. Verify the email and phone and enable account
   two-factor authentication. Enter the actual business/project information.
2. Choose the **SMS / Programmable Messaging** trial in the Console. Stay on the
   trial; no paid upgrade, phone-number purchase or automatic recharge is needed
   just to create the account.
3. Use the trial's guided **Try out SMS Messaging** screen to verify your own
   recipient and send one of its predefined examples yourself. Share setup status
   only; no Auth Token, verification code or phone number is needed in chat.
4. In Account information, locate **Account SID** (`AC…`) and **Auth Token**.
   Save the token in the business password manager. A Twilio test credential is
   different from the live account credential used for actual delivery. Do not
   put either in a browser variable or paste it into chat.

Current trial restrictions are a 30-day lifetime, up to five verified recipients,
signup-country restrictions and **predefined content only**. It does not permit
the app's personalized OTP/card-link bodies. A successful Console example is
not acceptance of the website integration. [Official trial details](https://www.twilio.com/docs/usage/trials).

### Initial activation

These steps can incur number, registration, message and carrier charges. Review
the Console's current prices and obtain the business owner's billing approval
before upgrading or buying anything. No paid Twilio action has been performed
by this setup.

1. Upgrade the account when the owner approves. Create a dedicated PROD
   account/subaccount for **TheDigitalCardBox PROD**; keep DEV/UAT testing
   separate. The application uses Programmable Messaging for its own bounded
   verification-code flow; an additional Twilio Verify integration is not part
   of the current implementation.
2. Open **Messaging → Services → Create Messaging Service**. Name it
   **TheDigitalCardBox PROD**. Record its **Messaging Service SID** (`MG…`).
3. Add an approved US SMS-capable sender to the service's **Sender Pool**.
   Choose either a verified toll-free number or a US local number with the
   applicable A2P 10DLC brand/campaign registration. Submit the actual business
   information privately in Twilio. Sender verification must finish before
   sending; purchasing a number alone is insufficient.
4. Describe the actual flow accurately: a user requests a verification code,
   creates a personal greeting card, supplies a recipient, and explicitly sends
   a one-time card link. Include the public website, privacy/terms/support pages,
   actual consent screens and sample messages. Ask Twilio to approve the
   recipient-invitation/consent model; never describe sender consent as proof of
   a recipient's consent. The app does not hold or transfer gift money.
5. Enable **Advanced Opt-Out** and restrict messaging geographic permissions to
   the United States. Configure these callbacks using **HTTP POST**:

   | Setting | URL |
   | --- | --- |
   | Incoming messages | `https://thedigitalcardbox.com/api/direct/sms/inbound` |
   | Fallback delivery status | `https://thedigitalcardbox.com/api/direct/sms/status` |

   The app supplies its own signed per-message
   `/api/direct/sms/status/{message-id}` callback on actual sends.
6. Install the following on the existing **digitalcardbox-app**, configuration
   `wrangler.jsonc`, environment `prod`, using private secret prompts:

   | Binding | Value |
   | --- | --- |
   | `TWILIO_ACCOUNT_SID` | PROD `AC…` account/subaccount |
   | `TWILIO_AUTH_TOKEN` | That account's private Auth Token |
   | `TWILIO_MESSAGING_SERVICE_SID` | PROD `MG…` service |
   | `DCB_SMS_PUBLIC_ORIGIN` | `https://thedigitalcardbox.com` |
   | `DCB_SMS_MODE` | `twilio` after setup |
   | `DCB_SMS_VIRAL_APPROVED` | `true` only after actual provider approval |

   Example for the private token, from the reviewed release checkout with Node
   22: `npx wrangler secret put TWILIO_AUTH_TOKEN --config wrangler.jsonc --env prod`.
   Paste it only into Wrangler's private prompt. Retain existing database,
   encryption, Stripe and Supabase settings. Do not enable sending prematurely.
7. Test with consenting controlled phones: OTP, free card, recipient link,
   private sender receipt, actual carrier delivery, STOP suppression and START.
   Then verify a premium purchase/refund and failed-send recovery. An accepted
   API response or queued message is not proof of delivery. The existing
   conservative limit is 200 estimated SMS segments per UTC day; provider
   billing alerts are separate from the application's limit.

References: [Messaging Services](https://www.twilio.com/docs/messaging/services),
[toll-free verification](https://www.twilio.com/docs/messaging/compliance/toll-free/console-onboarding),
[A2P 10DLC onboarding](https://www.twilio.com/docs/messaging/compliance/a2p-10dlc/quickstart),
[Advanced Opt-Out](https://help.twilio.com/articles/360034798533-Getting-Started-with-Advanced-Opt-Out-for-Messaging-Services).
