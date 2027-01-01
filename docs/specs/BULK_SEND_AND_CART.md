---
type: agent-spec
title: Bulk sending, contact import and cart
project: TheDigitalCardBox (repo digitalcardbox-app)
status: analysis only. No code was changed to produce this file.
analyzed_commit: 57eef7d (origin/dev, the commit behind the DEV site on 2026-12-29)
also_read: f7d3a1f (origin/develop, UAT) and 9e2125c (origin/master, PROD)
dev_site: https://digitalcardbox-app-dev.rcummings71300.workers.dev
analysis_date: 2026-12-29
related: [ISSUE-212, ADR 0017, ADR 0021, ADR 0027, ADR 0028, ADR 0030-personal-card-email, ADR 0034, ADR 0036]
revision: 6 (handoff steps, TASK-03 split into four, PROD checklist; 2026-12-29)
mockups: [BULK_SEND_MOCKUPS_PHONE.png, BULK_SEND_MOCKUPS_DESKTOP.png, BULK_SEND_MOCKUPS_IPHONE_DUO.png]
answered: [DECISION-1, DECISION-2, DECISION-4, DECISION-5, DECISION-6, DECISION-7, DECISION-8, DECISION-9]
using_default: [DECISION-3]
needs_owner_approval: []
copilot_must_investigate: [TASK-00 (Twilio account)]
---

# Agent spec: bulk sending, contact import and cart

Written for GitHub Copilot and other coding agents. Line numbers are from `57eef7d` unless a line says otherwise. `origin/dev` has since moved to `964a531`, which adds one database index and shifts `worker/index.mjs` down by about 2 lines. Check them again before editing.

## 0. How to use this file

1. Read `AGENTS.md`, then this file from top to bottom.
2. **Do not start from the branch that is checked out.** `feature/direct-cards-sms` is 217 commits behind `origin/dev`, and it has uncommitted work that belongs to the owner. Start clean, and bring this spec with you, because it is not committed on any branch yet. From the main checkout:

   ```bash
   git fetch
   git worktree add ../dcb-bulk -b feature/bulk-send origin/dev
   cp docs/specs/BULK_SEND_* ../dcb-bulk/docs/specs/
   ```

   Commit those four files first, by themselves. Other work is landing on `dev` every day, so rebase before each task and check the next free migration number again.
3. Build in the order of the diagram in section 9. Each task is one pull request, with its own files, rules and acceptance list. TASK-03 is four.
4. Section 2 lists the owner's decisions. All are answered. If you need a new one, stop and ask Robert.
5. When this file and the code disagree about current behavior, trust the code and say so in the pull request.
6. Task numbers are labels, not the build order. The repo's own rules still apply: add each task to `planning/backlog.json` and its GitHub issue before coding.
7. Facts are labeled. **[measured]** means observed on the live DEV site or by running the deployed code in a throwaway sandbox. **[code]** means read in source. **[web]** means an outside source, linked in section 12.

## 1. The answer in short

**What the owner asked for**

1. Send one card to many people, or many different cards to different people, and pay once.
2. Do the same for invitations and save-the-dates.
3. Add people without typing or pasting them one at a time.

**What to build**

| Part | Recommendation |
|---|---|
| Adding people | One shared `RecipientPicker` for cards, invitations and save-the-dates. Paste, files, a guided iPhone import and the Android contact picker first. Google Contacts next. Imported names fill in each envelope and greeting. |
| Cards | A server-side cart. Each line is one design plus its list of people. A "Check everything" step blocks missing or wrong details. One Stripe or PayPal payment covers the whole cart, and paying sends the cards. One order page shows delivery for each person. |
| Bulk discount | The account owner sets what counts as a bulk order and the discount. Customers see the saving in the picker, cart, checkout, Stripe page and receipt. |
| Texts | **Imported contacts get email only.** Customers can text as many people as they like by entering the numbers by hand (section 8.1). |
| Saved contacts | Signed-in users can save people for next time and create new contacts themselves (TASK-08). |
| Invitations and save-the-dates | They are free, so they do not need a cart. Upgrade the batch send that already exists. Let a host add them to a card order in the last phase. |
| Storage | Keep one `direct_cards` row per person. Private links, opt-out, revoke and delivery tracking then keep working. Add cart, order and order-item tables beside them. |

**The five findings that matter most**

1. **Invitation batches already exist** (up to 100 people, email or text). The gap there is adding people easily, plus limits and error handling. Do not rebuild it.
2. **The owner's own example fails today.** "10 cards or more" stops at the 11th send: one sender can send 10 cards a day. **[measured]**
3. **DEV cannot email a card.** Email delivery for cards exists on `develop` and `master` but was never merged into `dev`. Bring it over first (TASK-01).
4. **DEV charges the wrong price.** Pages say $2.99, but the live DEV API reports a card price of $4.99 with `paidCollection: false`, and the send form shows "Card price: $0.00". Cart totals will be wrong until this is fixed (TASK-02). **[measured]**
5. **Twilio's rules forbid the obvious design for texts.** Uploading contacts and texting them all is "strictly prohibited" for consumer-initiated messages. A lawyer cannot waive this, because it is Twilio's approval rule. The owner chose email only for imported contacts, which avoids the problem (DECISION-9). **[web]**

## 2. Owner decisions

| ID | Question | Status | Rule to build |
|---|---|---|---|
| DECISION-1 | Does paying also send the cards? | **Answered: yes** | Cart, then "Check everything", then checkout, then payment sends. Record the send consent before payment. This replaces the second "Send" press in ADR 0017 and ADR 0028, so it needs a new ADR. |
| DECISION-2 | Price for many people | **Answered: $2.99 each, with owner-set bulk discounts** | $2.99 per person, whatever the design. The account owner sets the bulk threshold and the discount (section 7.9). With no active discount, everyone pays $2.99. |
| DECISION-3 | People per order or send | Default in use | 100 per card order. 500 per invitation send. Section 7.6 has every limit. |
| DECISION-4 | Free text invitations | **Answered: no separate cap** | Hosts may text as many hand-entered numbers as they like, up to the 500 people in a send. At today's price 500 texts cost the business about $8.30 before carrier fees, using the 2-segment wording in 7.8. |
| DECISION-5 | Upgrade the email plan (Resend) | **Answered: yes, eventually** | Build a `free` mode and a `paid` mode (section 7.6). In `free` mode at most 80 bulk emails leave per day for the whole site. |
| DECISION-6 | Save people to a reusable contact list | **Answered: yes** | Signed-in users can save people for next time, and create new contacts. Saving is opt-in and encrypted, with "Delete all contacts". `DATA_MODEL.md:32` rules out a global guest list today, so this needs an ADR. |
| DECISION-7 | Connect Google Contacts | **Answered: yes** | Start Google's review now, because it takes time. It gives iPhone owners who use Gmail a no-file import. |
| DECISION-8 | Legal review | **Treat as signed off** (owner's instruction). A lawyer will review. | Build as if approved. Keep consent text in one versioned file so a lawyer's edits are a one-line change. |
| DECISION-9 | How imported contacts are reached | **Answered: email only** | Anyone who comes from a file, a phone's contacts or Google can only be emailed. Text is for numbers entered by hand, with no separate limit on how many. |

**Open item for Copilot:** TASK-00, look into the Twilio account. It does not block building.

## 3. Current state

### 3.1 Sending a card (`/send`)

Flow on DEV **[measured]**: choose a design → edit → details → review, pay and send.

- One card has one recipient. `direct_cards` holds a single `recipient_ciphertext`, and the form in `src/ui/DirectCards.tsx:1184-1405` has one name and one phone field.
- Text only. DEV accepts US mobile numbers and no email address.
- On DEV the details step opens with phone verification, before the sender has entered a recipient. At 390px wide the page is 2,586px tall.
- "Start another card" clears the form. Nothing carries over to a second card.
- After payment the sender returns to `/send?order=…`, ticks a box and presses "Text my card".

### 3.2 Sending invitations and save-the-dates

- Hosts send from **Invite & share** (`src/ui/EventStationery.tsx`), inside a published card box.
- Already works: add a guest by hand, upload a CSV, choose email or text per guest, review, confirm, send, see delivery status.
- `server/invitation-service.mjs` already has batches, request keys, encryption, duplicate removal per batch, a queue, and "never resend an unknown outcome". Keep all of it.
- Every guest in a batch gets the same link. Personal links and RSVP belong to ISSUE-212 and ADR 0034. Do not build RSVP here.

### 3.3 Payment

One order is tied to one card at every layer **[code]**:

| Where | What blocks a cart |
|---|---|
| `server/migrations/010-direct-cards.sql`, rebuilt in `012` | `billing_direct_orders.card_id` is `UNIQUE`. |
| `server/migrations/012-card-collection-pricing.sql` | Order `amount_minor` must be 1 to 499. Refunds must be 499 or less. |
| `server/stripe-provider.mjs:210, 251` | The Stripe price must equal the order total, and quantity is fixed at `"1"`. |
| `server/billing-service.mjs:557-563` | A paid session is rejected unless it has one line with quantity 1. |
| `server/direct-billing.mjs:131` | A quote inserts one order for one card. |

The attempt, webhook, refund and dispute logic is solid. Extend it. Do not write a second payment path.

### 3.4 Measured limits

Run against the deployed code with the repo's own test harness.

| Limit | Result | Source |
|---|---|---|
| Cards one sender can create per day | 20. The 21st returns 429. | `direct-service.mjs:411` |
| Cards one sender can send per day | 10. The 11th returns 429. Same result for email on `develop`. | `direct-service.mjs:591` |
| Cards the whole site can create per day | 200 | `direct-service.mjs:412` |
| Text segments the whole site can send per day | 200 | `direct-service.mjs:810` |
| Segments used by one paid card at the PROD address | 6: recipient 2, receipt 2, purchase 2. So about 33 paid cards a day for the entire site. | message lengths 165, 188 and 207 |
| Guests per invitation send | 100. 101 returns 422. | `invitation-service.mjs:183` |
| Invitation messages per host per day | 500. With email and text both on, the third group of 100 guests returns 429. | `invitation-service.mjs:287` |
| Invitation text length | 271 to 279 characters, 5 segments. The curly apostrophe in "You’re" forces the costly encoding. Plain characters need 2. | `invitation-service.mjs:328` |
| PROD queue speed | One pass a minute. 6 invitation messages, and 8 card texts plus 8 card emails, per pass. 100 guests by email and text take about 33 minutes. 500 by email take about 83. | `invitation-service.mjs:472`, `direct-service.mjs:779`, `worker/postgres.mjs` on `develop` |

### 3.5 Bugs that bulk sending would expose

| ID | Bug | Evidence |
|---|---|---|
| BUG-1 | **Rate-limited emails are lost.** A Resend 429 is saved as `failed` and never retried. | [measured] Both `rate_limit_exceeded` and `daily_quota_exceeded` returned `{"state":"failed"}`. `invitation-service.mjs:405`, and `email-provider.mjs` on `develop`. |
| BUG-2 | **CSV import rejects real contact exports.** Google and Outlook style headers fail with "Include an email or phone column". | [measured] `EventStationery.tsx:104-111` |
| BUG-3 | **CSV import silently drops phone numbers** when the column is called "Mobile" and an email column exists. No warning. | [measured] |
| BUG-4 | **One bad CSV row rejects the whole file.** | [measured] `EventStationery.tsx:118-121` |
| BUG-5 | **Invitations reject normal US phone numbers.** `(202) 555-0123` returns 422. Cards accept it. | [measured] `invitation-service.mjs:201` against `usPhone()` in `direct-service.mjs:19` |
| BUG-6 | **A photo card can go to only one person.** An uploaded photo is locked to the first card that uses it. A second card gets 404 "Choose your own approved artwork." | [code] `studio-service.mjs:12-31`, unique index `studio_direct_art` |
| BUG-7 | **Unclaimed photos are deleted** after the studio session expires, so a photo waiting in a cart could vanish. | [code] `expirePhotos()` in `studio-service.mjs` on `develop` and `master` |
| BUG-8 | **Invitation texts skip the site-wide text budget** and do not name the brand. | [code] `invitation-service.mjs:530-540` |
| BUG-9 | **Email bounces are never recorded.** There is no Resend webhook, so "Accepted" is the last thing a host sees. | [code] |

### 3.6 Branch differences

| Item | dev | develop (UAT) | master (PROD) |
|---|---|---|---|
| Card email delivery: `server/email-provider.mjs`, SQLite 017, PostgreSQL 011 | missing | yes | yes |
| Promotion codes at checkout: `server/promotions.mjs` | tables only | yes | yes |
| `PaymentOptions.tsx`, `libphonenumber-js` | missing | yes | yes |
| `DCB_CARD_PRICE_MINOR=299` on the main Worker | **missing** (previews only) | yes | yes |

`dev` and `develop` have split: 94 commits only on `dev`, 118 only on `develop`.

## 4. How other sites add people

| Site | Ways to add people |
|---|---|
| Paperless Post | One at a time, paste a list, upload CSV or XLSX, address book, past guest lists. It shows duplicates before adding. |
| Greenvelope | Spreadsheet, pasted emails, webmail accounts, past events, vCard. |
| Punchbowl | Typed or pasted list, webmail import, CSV, past lists. |

Every one of them offers paste and file upload. Those two come first here too.

## 5. UX design

### 5.1 Principles

1. **Sending one card must not get slower.** The cart appears only when someone adds a second card.
2. **People first, then payment.** Ask for verification at checkout, not before the sender has chosen anyone.
3. **Never throw away someone's list.** Keep the good rows. Mark the bad ones so they can be fixed in place.
4. **Always show the count, the total and any saving.** "12 people · $32.28 · You save $3.60".
5. **Never take money for a card that cannot be sent.** Check opt-outs, address format, channel readiness and today's capacity before payment.
6. **Nothing is sent or charged by surprise.** One screen says "Nothing is sent or charged yet" and lists anything missing.
7. Follow the existing look exactly. Section 5.10 has the colors, fonts, spacing and tested CSS. No new colors, fonts or button styles.

### 5.2 Flow

```text
CARDS
 Design ──► People ──┬─► Check everything ──► Checkout ──► Stripe or PayPal ──► Order page
                     └─► Add another card ──► … ──► Cart ──► Check everything

INVITATIONS AND SAVE-THE-DATES (host, published card box)
 Invite & share ──► pick saved design ──► People ──► Check everything ──► Send free ──► Status
```

The steps shown to the user are **1. Design, 2. People, 3. Check, 4. Pay**, in the existing `.direct-stepper`.

| Owner's scenario | How it works |
|---|---|
| One card to many people | One cart line with many people. |
| 10 different cards to 10 people | 10 cart lines with one person each. TASK-09 adds a faster "different card for each person" view. |
| A mix | Lines can have any number of people. |
| One card to one person | Check and Checkout show on one page, so it stays as short as today. |

### 5.3 "Who's it for?" (`RecipientPicker`)

Mockups 1 to 3 in both image files show this screen in the site's real styles. The sketches below show structure only.

Desktop:

```text
┌──────────────────────────────────────────────────────────────────────┐
│ Who's it for?                                                        │
│                                                                      │
│ ┌──────────────────────────────────────────────────────────────────┐ │
│ │ Type or paste names, emails or mobile numbers                    │ │
│ │ Maya Lee, maya@example.com                                       │ │
│ │ (202) 555-0123                                                   │ │
│ └──────────────────────────────────────────────────────────────────┘ │
│ [ Add people ]   [ Choose from contacts ]   [ Upload a file ]        │
│                                                                      │
│ 12 people                                             [ Search… ]    │
│ ! 2 need a fix                                                       │
│ ┌──────────────────────────────────────────────────────────────────┐ │
│ │ ! Sam          sam@example          Email ▾   Check this email   │ │
│ │ ! Jo           +44 20 7946 0958     Text ▾    US numbers only    │ │
│ │   Maya Lee     maya@example.com     Email ▾               ⋯  ✕   │ │
│ │   (no name)    (202) 555-0123       Text ▾                ⋯  ✕   │ │
│ └──────────────────────────────────────────────────────────────────┘ │
├──────────────────────────────────────────────────────────────────────┤
│ 10 ready · $26.90 · Save $3.00   [ Add another card ] [ Check everything ]│
└──────────────────────────────────────────────────────────────────────┘
```

Phone (390px):

```text
┌────────────────────────────┐
│ ← Who's it for?            │
│ ┌────────────────────────┐ │
│ │ Type or paste people   │ │
│ └────────────────────────┘ │
│ [ Add people ]             │
│ [ Choose from contacts ]   │
│ [ Upload a file ]          │
│                            │
│ 12 people · 2 need a fix   │
│ ┌────────────────────────┐ │
│ │ ! Sam                  │ │
│ │ sam@example            │ │
│ │ Check this email   Fix │ │
│ ├────────────────────────┤ │
│ │ Maya Lee            ⋯  │ │
│ │ maya@example.com       │ │
│ └────────────────────────┘ │
├────────────────────────────┤
│ $26.90  Save $3.00         │
│ [   Check everything     ] │
│   Add another card         │
└────────────────────────────┘
```

Behavior:

- **Paste box.** One textarea for typing one person or pasting hundreds. Pressing "Add people" parses it, adds the good entries and leaves entries it could not read in the box. Ctrl or Cmd plus Enter does the same.
- **Name is optional.** With no name, the envelope reads "For you". `EnvelopeFace` already does this. With a name, each person's envelope carries their own name.
- **How each person gets it.** One choice per person:

| Choice | Offered when | What happens |
|---|---|---|
| Email | There is an email. Always the default. The only choice for imported people. | The site emails the card. |
| Text | The number was entered by hand: typed or pasted into the box, or typed into a saved contact. Also a guest who opted in (5.3.3). | The site texts the card through Twilio. |
- **No limit on typed numbers.** People can enter as many mobile numbers as they like, up to the size of the order or send. Do not add a counter or a warning about numbers.
- **Imported people without an email** go in their own short list at the bottom: "3 people have no email address". Each has "Add details", which opens the person form. The sender can type an email there, or type a mobile number to text them. Never fill the number in from the import, and never offer to do it for everyone at once.
- **Problem rows** sort to the top, say what is wrong in words, and open for editing in place.
- **Duplicates.** The same address on the same card is added once. Say so: "3 people were already on the list."
- **Row menu for cards:** "Write a different note", "Edit", "Remove". A different note applies to that person only.
- **Name check.** If the note contains one recipient's first name and the line has more than one person, show: "Your note says 'Maya'. It will go to 10 people." This warns and does not block.
- **Files always open the "Choose people" screen** (mockup 3 on phone): search, checkboxes, a running count. A spreadsheet the user made for this event starts with everyone ticked. A contacts file, or any list over the limit, starts with nothing ticked.
- **Typing mistakes.** Suggest the fix for common misspelled domains: "Did you mean sam@gmail.com?" with a "Use gmail.com" button. This also protects the bounce rate (section 7.6).
- **Lists over 50 rows** render in pages of 50 with "Show more".

Buttons:

| Button | Show when | Opens |
|---|---|---|
| Choose from contacts | Always | The best route for that device, see 5.3.1 |
| Upload a file | Always | File picker for `.csv`, `.vcf`, `.txt` |
| My contacts | Signed in and TASK-08 shipped | Saved contacts, with "New contact" (mockup 8 on phone, 6 on desktop) |
| Google Contacts | TASK-10 shipped | Google consent |

#### 5.3.1 Import on any phone

"Choose from contacts" does the right thing for each device. Decide by feature first, never by guessing the browser version.

| Device | What "Choose from contacts" does |
|---|---|
| Any browser where `"contacts" in navigator && "ContactsManager" in window` | Opens the phone's own contact picker. |
| iPhone and iPad | Opens the guided import below. |
| Mac | Same idea: "In Contacts, select people, then File, Export, Export vCard." |
| Windows and other computers | Offers Google Contacts (when shipped), Upload a file, and "Continue on your phone" with a QR code. |

**Why iPhone needs its own route.** No website can open the iPhone contact list today. Safari has the code for it, but Apple ships it switched off, up to and including iOS 27.2. **[web]** The feature check above means the one-tap picker appears by itself if Apple turns it on. Build nothing that pretends otherwise.

**iPhone guided import** (mockup 2 on phone):

1. Open Contacts and tap Lists.
2. Hold a list, such as All iPhone, then tap Export.
3. Keep names and email addresses, then tap Done.
4. Tap Save to Files, then come back here.

Then one button, "Choose the contacts file", and the "Choose people" screen. Apple documents steps 1 to 3 in its iPhone guide. **[web]** Step 4 is the normal share sheet. **Check all four steps and their exact labels on a real iPhone before publishing them.**

- The file stays in the browser. Only the people the user ticks are sent to the server. Say so: "We don't keep the rest."
- One export brings in everyone at once, so this is about six taps for 10 people or 200.
- Imported phone numbers are not used. If the file has them, show the number only as a hint next to a person with no email, and never send it to the server.
- Accept `.vcf,.csv,.txt,text/vcard,text/x-vcard,text/csv,text/plain`. Confirm that the iPhone file picker does not gray out `.vcf`.
- "Other ways to add people" lists: Google Contacts, "Ask people for their details" (5.3.3), and paste.
- Remember in `localStorage`, inside `try/catch`, that this device has imported before, and show the short form next time. Store only that flag, never contacts.

**All the iPhone routes, ranked**

| Route | Effort for the user | Effort to build | When |
|---|---|---|---|
| Contacts file with guided steps | About 6 taps, once per list | Small | Phase 0 |
| Google Contacts | Sign in once. Only helps people who keep contacts in Google. | Medium, plus Google's review | Phase 2 |
| Ask people for their details | One link shared in a group chat | Medium | Phase 2 |
| My contacts | One tap from the second order on | Medium | Phase 2 |
| A small iPhone app | One tap. Apple's in-app contact picker lets people choose several at once. | Large, and Apple reviews how it charges for cards | Only if iPhone import proves to be a problem |
| An Apple Shortcut | Must be installed by hand and looks unofficial | Small | Do not build |

#### 5.3.2 Names fill in by themselves

Importing a contact fills in three things for that person. The sender types nothing.

1. **The envelope.** `design.envelope.to` gets their name.
2. **The greeting.** The message editor gets one button, "Add first name". It inserts a chip that shows as `First name`. "Dear `First name`," becomes "Dear Maya," on Maya's card.
3. **The email.** The invitation email already starts "Hi Maya," when a name is present. Do the same for card emails.

Rules:

- Store the chip as `{{first_name}}` in the message. Replace it on the server when each card is created. Plain text only. Never treat it as code or HTML.
- First name comes from the contact's given name. With only a full name, use the first word. Use the full name when it contains "&" or "and", or starts with a title such as Dr., Mr. or Aunt.
- Phone contacts are often saved as "Mom" or "Dave Plumber". Give every person an editable "Name on card" that starts from the contact name. "Check everything" lets the sender flip through all of them.
- A missing name uses a stand-in word, "friend" unless the sender changes it. Warn on the Check screen: "3 people have no name. Their cards will say 'Dear friend'."
- The envelope allows 32 characters (`textLimits.recipient`). A longer imported name becomes a row to fix, not an error for the whole file.
- Check the 600-character message limit after names are filled in.
- Version 1 fills in the message and envelope only, not words drawn into the artwork.

#### 5.3.3 "Ask people for their details" (TASK-13)

The host shares one link in a group chat. Each guest opens it and enters their own name, email and, if they like, mobile number. The answers land in the host's people list for that event. It works on every phone, the details are correct, and it is the only route where the guest gives direct permission to be texted.

### 5.4 Cart (`/cart`)

Mockup 4 on phone, 2 on desktop.

```text
┌───────────────────────────────────────────────┬──────────────────────────┐
│ Your cards                                    │ Order summary            │
│ ┌──────┐ Twinkle, twinkle                     │ 12 cards × $2.99  $35.88 │
│ │ art  │ 10 people · Maya, Priya, Jo and 7 more│ Bulk discount,          │
│ └──────┘ Edit card · Edit people · Remove     │ 10% off           −$3.60 │
│ ┌──────┐ Special delivery                     │ ──────────────────────── │
│ │ art  │ 1 person · Elena                     │ Total             $32.28 │
│ └──────┘ Edit card · Edit people · Remove     │ You're saving $3.60 …    │
│                                               │ [ Check everything ]     │
│                                               │ [ Add another card ]     │
└───────────────────────────────────────────────┴──────────────────────────┘
```

- On phones the total, the saving and the main button stay in a bar at the bottom.
- **Bulk discount.** Always show the full price first, then the discount as its own green line, then the total. Under it: "You're saving $3.60 because you're sending 10 or more cards."
- **Almost there.** When the order is 1 to 3 cards short of a step, show "Add 2 more cards to get 10% off." Do not show this when the cart has a person getting a text (section 8.1, rule 6).
- No active discount means no discount line and no hint.
- The header shows a cart icon with a count only when the cart has something in it. Hide it on guest pages (`/g/…`, `/card/…`). In the editor, put it in the existing toolbar. The icon font needs a new glyph, see 5.10.
- Empty cart: "Your cart is empty." with one button, "Choose a card".
- Remove offers Undo for 8 seconds.

### 5.5 Check everything (`/cart/check`), then Checkout (`/cart/checkout`)

**Check everything** (mockups 5 and 6 on phone, 3 on desktop). The line under the title is always "Nothing is sent or charged yet."

1. **Fix first.** If anything is missing or wrong: "Fix 2 things to continue", one row per problem, with the fix button in the row. The main button is disabled until the list is empty.
2. **How it will look for each person.** The card, the name on the envelope and the message with their name in it. Previous and Next move through everyone.
3. **We checked.** Short ticked statements of what passed.
4. **Continue to checkout.**

| Check | Result |
|---|---|
| A line has no people | Must fix |
| No email or mobile number, or one that is not valid | Must fix |
| Imported person with no email | Must fix: add details or remove |
| Common misspelled email domain | Must fix or confirm |
| Mobile number outside the US | Must fix: use email |
| No card front, or an uploaded photo still waiting for approval | Must fix |
| Message is empty, or still has the template's sample text | Must fix |
| Name on card or filled-in message is too long | Must fix |
| Cash gift details not reviewed | Must fix |
| Person has opted out, or already got 3 cards today | Must fix: remove or change the address |
| More people than the order limit or today's capacity | Must fix, with the number that will fit |
| Some people have no name | Warning |
| Same person on two different cards | Warning |
| The message names one person but goes to several | Warning |

The server runs the same checks in `POST /cart/quote` and again at checkout. The browser result is only for speed.

**Checkout** (mockup 7 on phone, 4 on desktop). One page, in this order:

1. **Your details:** name (shown on every card) and email (for the receipt). Fill these in when signed in.
2. **Verify your email once,** with a code. Skip it when a signed-in account already has that verified email. **Do not require the sender's phone number.** Twilio rejects sign-up flows where someone must agree to texts to finish a purchase. **[web]** Offer "Use my mobile number instead" as a choice.
3. **Order summary:** cards × $2.99, bulk discount or promotion code, total.
4. **Before you pay,** separate boxes, never ticked in advance:
   - "I know these people and they're happy to hear from me this way."
   - "I agree to the Terms and Privacy notice."
   - Only when someone in the order is getting a text: "Each person I'm texting has agreed to get this text. One message per person. Message and data rates may apply. They can reply STOP to opt out or HELP for help."
5. **Pay with:** the existing `PaymentOptions`.
6. **Button:** "Pay $32.28 and send". Under it: "Cards go out as soon as your payment is confirmed."

If the price changed since the page loaded, do not start payment. Show the new total and say why.

### 5.6 Order page (`/order/:token`)

```text
Your cards are on their way.
11 of 12 sent · 1 needs a fix

! Sam      sam@example.com     Didn't arrive      [ Fix and resend ]
  Maya     maya@example.com    Sent               Copy link
  Priya    priya@example.com   Delivered          Copy link
  Jo       (202) 555-0102      Delivered          Copy link
```

Every row has "Copy link", so the sender can always share a card themselves. Keep the current "Share this card from my own text app" link inside the row menu.

| Stored state | Text shown |
|---|---|
| `pending` | Waiting to send |
| `sending` | Sending |
| `accepted` | Sent |
| `delivered` | Delivered |
| `failed` | Didn't arrive |
| `uncertain` | Checking |
| `suppressed` | Not sent. This person has opted out. |

- Refresh every 5 seconds while anything is waiting, for up to 2 minutes, then offer "Refresh".
- **Fix and resend** is free, allowed only from `failed`, and limited to 2 tries per person. It replaces the private link, so the wrong address cannot open the card.
- Never offer resend from `uncertain`. The first message may have arrived.
- Email the sender one receipt for the whole order, with a link to this page. It lists the full price, the bulk discount and the total paid.

### 5.7 Invite & share

- Replace the "Add a guest" form and CSV field with `RecipientPicker`.
- Put Invitation and Save the date side by side as a visible choice. Today the choice sits inside a closed "Use a saved design" section.
- Use the same "Check everything" screen. The button says "Send 120 invitations" and the summary says "Free".
- Imported guests get email only, as with cards. Today's CSV upload texts guests who have a phone number, and that stops. Guests typed in by hand can be emailed or texted. Keep "Copy invitation link" for everyone else.
- Status: totals first ("112 sent, 5 waiting, 3 didn't arrive"), then the list with a filter. The API returns only the latest 200 messages today, so totals must come from a count query.

### 5.8 Copy changes

| Where | Now | Change to |
|---|---|---|
| `/send` intro | Send a private card link for $2.99. No account needed. Text delivery supports US mobile numbers. | Send a card to one person or many. $2.99 per person. No account needed. |
| `/pricing`, digital cards | $2.99 each | $2.99 per person. When a bulk discount is on, add "10% off when you send 10 or more", filled in from `/api/config`. |
| `/pricing` FAQ, new | none | "Can I send to a group?" "Yes. Add everyone at once and pay in one checkout." |
| Sender consent | This is a one-time digital card for someone I know. | See Checkout item 4 in 5.5. |

### 5.9 Accessibility

- The people list is a real list or table. Every control is named for its person ("Remove Maya Lee").
- After "Add people", announce "8 added, 2 need a fix" in a polite live region and keep focus in the box.
- Errors use text and an icon, not color alone, and link to their field with `aria-describedby`.
- Phone tap targets are at least 44px. Control text is at least 14px.
- Everything works by keyboard. Dialogs return focus to the control that opened them.
- Bottom bars must not cover the focused field when the phone keyboard is open.

### 5.10 Design fit: colors, fonts, spacing

The owner's rule: **sizing and spacing must look right on every device and screen type, the iPhone Duo's front and inner screens included.** Treat a layout problem at any size below as a failed task.

The screens were built with the CSS in this section on top of the live DEV site's own stylesheets, then measured at 21 screen sizes, twice: once with normal content and once with very long names, emails, titles and prices. That is 420 measurements on 10 screens, with no failures left. **[measured]** Each one checks for sideways scroll, clipped text, text under 12px, tap targets under 44px, controls closer than 8px, overlaps, content past a box's padding, uneven gaps between boxes, button labels that wrap, a bottom bar that covers the page, and a missing main button. This was desktop Chrome set to each size, not real devices. See `BULK_SEND_MOCKUPS_PHONE.png`, `BULK_SEND_MOCKUPS_DESKTOP.png` and `BULK_SEND_MOCKUPS_IPHONE_DUO.png`. Names, prices and artwork in them are examples.

**Screen sizes that must pass**

| Device | Width × height |
|---|---|
| Small and folded phones | 320×568, 344×882 (Galaxy Z Fold, closed), 360×780 |
| **iPhone Duo, closed** | **382×580** upright, **594×368** sideways |
| **iPhone Duo, open** | **669×867** upright, **951×585** sideways, **385×571** with two windows side by side |
| Current phones | 390×844, 402×874, 430×932, and 844×390 sideways |
| Tablets | 744×1133, 768×1024, 820×1180, 1024×768 |
| Computers | 1280×800, 1366×768, 1440×900, 1920×1080, 2560×1440 |

The Duo sizes are the page area Apple's Safari team published, already used in `playwright.config.ts`. Many sites list 466px for the closed screen. That is the whole panel. Safari keeps an 84px strip for its own controls, so a page gets 382px. **[web]**

**How the layout adapts**

| Situation | Rule |
|---|---|
| 768px wide and up, including the open Duo sideways | Two columns. The order summary and main button are always beside the content. |
| Under 768px and taller than 500px, including the closed Duo and the open Duo upright | One column. The total and main button stay in a bar at the bottom. |
| Under 768px and 500px tall or less, including the closed Duo sideways | One column, no bar. The main button sits in the page, because a bar would take too much of a short screen. |
| Inside any box | Rows change by the width of **their own box** (`@container`), not the screen. This is what makes the Duo's side-by-side windows work. |
| Gap between boxes | 16px under 768px, 24px from 768px. One value per screen, always equal. |

Do not use fold or hinge detection. Safari has those features switched off by default, and nothing here needs them. **[web]** Do not add `viewport-fit=cover`, because the page would then slide under the Duo's side controls.

**Always use the token, never the value.** The site has two looks, and the tokens switch by themselves at 1024px.

| Use | Token | 1024px and up | Under 1024px |
|---|---|---|---|
| Main button, current step, checkbox | `--brand` | `#c82848` | `#9e2a4b` |
| Main button hover | `--brand-hover` | `#a81d3a` | `#801e3c` |
| Page background | `--canvas` | `#fbf8f3` | `#faf8f5` |
| Envelope preview background | `--surface-tint` | `#f5f0e8` | `#f3f1ec` |
| Lines and borders | `--line` | `#e7e0d6` | `#e2dcd5` |
| Text | `--ink` | `#1c1917` | `#24191a` |
| Second-level text | `--muted` | `#57534e` | `#574144` |
| Savings text | `--success` | `#156e49` | `#126d38` |
| Savings background | `--pastel-mint` | `#e6f4ec` | `#edf7f1` |
| Row that needs a fix, background | `--pastel-blush` | `#fce9ee` | `#fdf2f4` |
| Row that needs a fix, text | `--danger` | `#a33a3a` | `#a33a3a` |
| Page title font | set by `.shell h1` | Fraunces, 40/48 | Playfair Display, 26/32 |
| Everything else | `--font-body` | Plus Jakarta Sans | Poppins. Panel titles use Playfair Display. |

All text and background pairs above have a contrast of at least 5.4 to 1. WCAG AA asks for 4.5.

**Spacing and shape**

| Item | Value |
|---|---|
| Spacing steps | `--space-1` to `--space-10`: 4, 8, 12, 16, 24, 32, 48, 64, 96, 128px |
| Gap between panels | `--bulk-gap`: 16px under 768px, 24px from 768px |
| Panel corners | 24px, from `.direct-panel` |
| Field corners | `--radius-input` (12px) |
| Buttons | Full pill, 48px tall. 44px for small buttons inside a row (`.bulk-small`). |
| Smallest tap height | `--control-h` (44px) |
| Page width | 1100px, from `.direct-page` |

**Reuse these parts**

| New screen part | Existing class or component |
|---|---|
| Page frame, title, intro | `.direct-page`, `.direct-intro` |
| Steps | `.direct-stepper` with `aria-current="step"` |
| Every box | `.direct-panel` on customer pages, `.panel` in admin |
| Buttons and links | `.primary`, `.secondary`, `.text-link` |
| Checkboxes | `.direct-check` |
| Side-by-side fields | `.direct-form-row`, or `.form-grid` in admin |
| Phone bottom bar | `.audit-bottom-action.audit-phone` |
| Tick icons | `SymbolIcon name="check_circle"` |
| Card preview | `CardViewer`, `EnvelopeFace`, `DesignCanvas` |
| Payment buttons | `PaymentOptions` |
| Admin rows | `.flag-row`, `.promotion-actions` |

**Traps found while building the mockups**

1. `.direct-panel` gets its padding from `src/ui/direct-cards.css`, which loads only with `/send`. On any other page the boxes have no padding. `CartPage.tsx` must import that file, or move the shared rules into a file both pages load.
2. The admin tab styles (`.promotion-admin …`, `styles.css:2548-2558` on `develop`) do not exist on `dev`. Without them the tabs look like plain gray browser buttons. TASK-01 must bring them over.
3. The icon font is a small subset. It has no cart, upload, contacts, phone or warning icon. A missing name prints as plain text. Add the glyphs to `public/fonts/site/symbols.ttf`, or use words only, as the mockups do.
4. The live textarea is taller than its `rows` value on phones, and it stops at about three quarters of the box on computers. The CSS below fixes both.
5. On phones the four steps wrap onto two lines. The CSS below makes them four equal columns.
6. `.direct-panel h2` out-ranks a simple class, so the small card titles in the cart need the longer selector shown below.
7. **Hiding the bottom bar can remove the only button.** On the closed Duo held sideways, an early version of "Choose people" had no button at all. Every screen must show exactly one main button at every size.
8. Long totals such as "Pay $269.00 and send" wrap inside a narrow summary box. The smaller side padding on `.bulk-aside` buttons fixes this.
9. `.primary` is 48px tall and `.secondary` is 44 to 54px, depending on the page. The CSS makes them match.

**Tested CSS.** Start `src/ui/cart.css` and `src/ui/recipient-picker.css` from this.

```css
/* Load order: after direct-cards.css and site.css. Keep this order. */
.bulk-page { --bulk-gap: var(--space-4); }
.bulk-stack, .bulk-layout { display: grid; gap: var(--bulk-gap); align-items: start; min-inline-size: 0; }
.bulk-stack > *, .bulk-layout > * { min-inline-size: 0; }
.shell .bulk-page .direct-panel { margin: 0; container: bulk / inline-size; }
.bulk-page .direct-intro { margin-block-end: var(--space-4); }
.bulk-page .direct-stepper { margin-block: 0 var(--bulk-gap); }
.shell .bulk-page :is(.primary, .secondary) { min-block-size: 48px; padding-block: 12px; margin: 0; justify-content: center; text-align: center; }
.shell .bulk-page .bulk-small { min-block-size: var(--control-h); padding-block: 10px; }
.shell .bulk-page :is(textarea, .bulk-wide) { inline-size: 100%; max-inline-size: none; }
.shell .bulk-page textarea { block-size: auto; min-block-size: 96px; resize: vertical; }
.shell .bulk-page .direct-panel h2 { margin: 0 0 var(--space-3); }
.bulk-page .bulk-lead { color: var(--muted); font: var(--type-copy); margin: 0; }
.bulk-methods { display: grid; gap: var(--space-2); }
@container bulk (width >= 480px) { .bulk-methods { display: flex; flex-wrap: wrap; } }

/* people lists */
.bulk-count { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-2) var(--space-3); margin: 0 0 var(--space-3); }
.shell .bulk-page .bulk-count h2 { margin: 0; }
.bulk-flag { color: var(--danger); font: 600 14px/20px var(--font-body); }
.bulk-list { list-style: none; margin: 0; padding: 0; }
.bulk-list > li + li { border-top: 1px solid var(--line); }
.bulk-person { display: grid; gap: var(--space-2) var(--space-3); padding-block: var(--space-3); align-items: center; }
.bulk-person > div:first-child { min-inline-size: 0; }
.bulk-person > div:first-child > * { display: block; overflow-wrap: anywhere; }
.bulk-person strong { font: 600 15px/22px var(--font-body); }
.bulk-person span { font: var(--type-copy); color: var(--muted); }
.bulk-person .bulk-problem { color: var(--danger); font-weight: 600; }
.bulk-fixes { display: grid; gap: var(--space-2); margin: 0 0 var(--space-2); }
.bulk-fixes > li + li { border-top: 1px solid var(--line); }
.bulk-fixes > .bulk-person { background: var(--pastel-blush); border: 1px solid var(--line); border-radius: var(--radius-input); padding: var(--space-3); }
.bulk-row { display: flex; align-items: center; gap: var(--space-4); }
.bulk-row > :nth-child(2) { margin-inline-start: auto; }
.bulk-person--links { grid-template-columns: minmax(0, 1fr) auto; }
.bulk-person--links .bulk-row > :nth-child(2) { margin: 0; }
@container bulk (width >= 480px) {
  .bulk-person { grid-template-columns: minmax(0, 1fr) auto; }
  .bulk-row > :nth-child(2) { margin: 0; }
}
.shell .bulk-page select { inline-size: auto; margin: 0; min-block-size: var(--control-h); padding-block: 8px; border-radius: var(--radius-input); }
.shell .bulk-page .text-link { min-block-size: var(--control-h); min-inline-size: var(--control-h); display: inline-flex; align-items: center; justify-content: center; padding: 0; font: var(--type-nav); }
.bulk-row .text-link:last-child { justify-content: flex-end; }

/* choose people from a file, and the iPhone steps */
.shell .bulk-page .bulk-pick { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--space-3); align-items: center; margin: 0; padding-block: var(--space-3); min-block-size: var(--control-h); cursor: pointer; }
.bulk-pick input { inline-size: 22px; block-size: 22px; margin: 0; }
.bulk-pick span, .bulk-pick b { display: block; overflow-wrap: anywhere; }
.bulk-pick span { font: var(--type-copy); color: var(--muted); }
.bulk-pick b { font: 600 15px/22px var(--font-body); color: var(--ink); }
.bulk-steps { margin: 0 0 var(--space-4); padding-inline-start: var(--space-5); font: var(--type-copy); }
.bulk-steps li { padding-block: var(--space-1); }
.shell .bulk-page .small { margin: var(--space-3) 0 0; }

/* totals and savings */
.bulk-totals { margin: 0; font: var(--type-copy); }
.bulk-totals > div { display: flex; justify-content: space-between; gap: var(--space-3); padding-block: var(--space-2); }
.bulk-totals dd { margin: 0; white-space: nowrap; font-variant-numeric: tabular-nums; }
.bulk-totals .bulk-saving { color: var(--success); font-weight: 600; }
.bulk-totals .bulk-total { border-top: 1px solid var(--line); margin-top: var(--space-2); padding-block: var(--space-3) 0; font: 700 18px/24px var(--font-body); }
.shell .bulk-page .bulk-offer { max-inline-size: none; }
.bulk-offer { background: var(--pastel-mint); color: var(--success); border-radius: var(--radius-input); padding: var(--space-3); margin: var(--space-3) 0 0; font: 600 14px/20px var(--font-body); }
.bulk-cta { display: grid; gap: var(--space-2); margin-top: var(--space-4); }
.shell .bulk-aside :is(.primary, .secondary) { padding-inline: var(--space-3); }

/* cart lines */
.bulk-line { display: grid; grid-template-columns: 64px minmax(0, 1fr); gap: var(--space-2) var(--space-3); align-items: center; padding-block: var(--space-4); }
.bulk-line + .bulk-line { border-top: 1px solid var(--line); }
.bulk-line:first-child { padding-top: 0; }
.bulk-line:last-child { padding-bottom: 0; }
.bulk-line .bulk-row { grid-column: 1 / -1; gap: var(--space-4); }
.bulk-line .bulk-row > :nth-child(2) { margin: 0; }
@container bulk (width >= 480px) {
  .bulk-line { grid-template-columns: 72px minmax(0, 1fr) auto; gap: var(--space-4); }
  .bulk-line .bulk-row { grid-column: auto; }
}
.shell .bulk-page .direct-panel .bulk-title { margin: 0; font: var(--type-panel); }
.bulk-line img, .bulk-proof img { display: block; inline-size: 100%; block-size: auto; border: 1px solid var(--line); border-radius: var(--space-1); box-shadow: var(--shadow-card); }

/* check everything */
.bulk-proof { display: grid; gap: var(--space-4); }
.bulk-proof img { inline-size: min(100%, 180px); margin-inline: auto; }
@container bulk (width >= 440px) {
  .bulk-proof { grid-template-columns: minmax(140px, 220px) minmax(0, 1fr); gap: var(--space-5); }
  .bulk-proof img { inline-size: 100%; }
}
.bulk-proof p { margin: 0; overflow-wrap: anywhere; }
.bulk-envelope { background: var(--surface-tint); border-radius: var(--radius-input); padding: var(--space-3) var(--space-4); margin-bottom: var(--space-3); }
.bulk-envelope b { display: block; font: var(--type-section); overflow-wrap: anywhere; }
.bulk-nav { display: flex; align-items: center; justify-content: space-between; gap: var(--space-2); margin-top: var(--space-4); max-inline-size: 320px; }
.bulk-checks { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-3); font: var(--type-copy); }
.bulk-checks li { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--space-3); }
.bulk-checks .dcb-symbol { color: var(--success); }

/* forms */
.bulk-page .direct-form-row { grid-template-columns: minmax(0, 1fr); gap: var(--space-4); }
@container bulk (width >= 480px) { .bulk-page .direct-form-row { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.shell .bulk-page .direct-panel :is(input:not([type="checkbox"]), textarea) { margin: 6px 0 0; }
.bulk-fields { display: grid; gap: var(--space-4); }
.shell .bulk-page .direct-check { margin: 0; padding-block: var(--space-2); min-block-size: var(--control-h); align-items: center; }
.shell .bulk-page .bulk-gap { margin-top: var(--space-4); }
.shell .bulk-page .bulk-more { margin-top: var(--space-3); }

/* phone bottom bar: goes inside .audit-bottom-action.audit-phone, right after .bulk-page */
.bulk-bar { display: flex; align-items: center; gap: var(--space-4); max-inline-size: 640px; margin-inline: auto; }
.bulk-bar p { margin: 0; flex: none; font: 600 14px/20px var(--font-body); }
.bulk-bar small { display: block; color: var(--success); font: 600 12px/16px var(--font-body); }
.shell .bulk-bar .primary { flex: 1; min-inline-size: 0; }

/* screen width and height */
.bulk-desktop { display: none; }
@media (width >= 768px) {
  .bulk-page { --bulk-gap: var(--space-5); }
  .bulk-layout { grid-template-columns: minmax(0, 1fr) clamp(256px, 30%, 320px); }
  .bulk-layout--one { grid-template-columns: minmax(0, 720px); }
  .bulk-desktop { display: block; }
  .bulk-phone { display: none !important; }
}
@media (width >= 768px) and (height >= 560px) { .bulk-aside { position: sticky; top: var(--space-5); } }
@media (width < 768px) {
  .bulk-page .direct-stepper { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--space-1); }
  .bulk-page .direct-stepper li { padding: var(--space-2) 2px; text-align: center; white-space: nowrap; font-size: 12px; }
}
/* Tall phones: the bottom bar has the main button. Short phones: the button is in the page. */
@media (width < 768px) and (height > 500px) { .bulk-aside .bulk-cta, .shell .bulk-page .bulk-inline { display: none; } }
@media (width < 768px) and (height <= 500px) { .shell .bulk-page ~ .audit-bottom-action { display: none; } }

/* admin tab on phones */
@media (max-width: 640px) {
  .promotion-admin .flag-row { display: grid; gap: var(--space-3); }
  .promotion-admin .promotion-actions .secondary { flex: 1; }
}
```

## 6. Contact import

### 6.1 Options compared

| Method | Works on | Needs approval or cost | Phase |
|---|---|---|---|
| Paste or type | Everything | None | 1 |
| CSV file | Everything. Covers exports from Google, Outlook and most guest-list tools. | None | 1 |
| vCard file with guided steps | Everything. The iPhone and Mac route (5.3.1). | None | 1 |
| Phone contact picker | Chrome on Android and Samsung Internet. Not Safari, Firefox or desktop Chrome. | None | 1 |
| Google Contacts | Everything, iPhone included | Google review | 2 |
| Ask people for their details | Everything. Guests enter their own. | None | 2 |
| My contacts (saved and created) | Signed-in users | None | 2 |
| Native iPhone app | iPhone, one tap | Apple review | Only if needed |
| Outlook contacts | Everything | Microsoft app registration | Later, if asked for |
| iCloud sign-in | Do not build. As far as I know Apple has no public web API for contacts, and the workaround means handling Apple passwords. Use vCard. | | Never |
| Paid import widget (CloudSponge and similar) | Everything | Monthly fee, third-party script, contacts pass through another company | Not recommended |

### 6.2 Parser rules

Put parsing in `src/modules/contacts/` as plain TypeScript with no React and no network, so the browser and the server share it. The server already imports `.ts` files from `src/modules`.

```ts
export type Channel = "email" | "sms";
export type ParsedPerson = {
  name: string;                 // may be ""
  firstName: string;            // from the contact's given name when there is one, see 5.3.2
  email: string;                // lowercase, or ""
  phone: string;                // E.164, or "". Always "" for imported people.
  phoneOrigin?: "typed" | "pasted" | "opted_in";   // never set by an import
  channel: Channel;             // email when present, otherwise sms
  problem?: "email" | "phone" | "phone_country" | "name_too_long" | "missing" | "no_email" | "email_typo";
  suggestion?: string;          // "sam@gmail.com" for "sam@gmial.com"
  source: "typed" | "csv" | "vcard" | "device" | "google" | "saved";
};
export type ParseResult = {
  people: ParsedPerson[];       // good and fixable rows, in file order
  unread: string[];             // text that could not be understood
  duplicates: number;
  ignoredColumns: string[];     // CSV columns that were not used, phone columns included
};
```

**Phone numbers.** One function, `normalizePhone(value, country = "US")`, used everywhere. Accept `(202) 555-0123`, `202-555-0123`, `+1 202 555 0123` and `2025550123`. Texts go to US numbers only, so a valid number from another country gets `phone_country` with the message "Texts go to US numbers only. Add an email instead." The server repeats every check.

**Pasted text.** Split on new lines and semicolons. Also split on commas when every part is an email or phone. In each entry, find the email and phone, and treat what is left as the name. Must handle:

```text
Maya Lee <maya@example.com>
Maya Lee, maya@example.com, (202) 555-0123
maya@example.com, sam@example.com; jo@example.com
Maya Lee	maya@example.com	2025550123        (tabs, copied from a spreadsheet)
```

**CSV.** Keep the quote handling in `parseGuestCsv`. Change the rest:

- Detect comma, semicolon or tab.
- Match headers after lowercasing and removing spaces and punctuation:

| Field | Accept |
|---|---|
| name | name, fullname, displayname, guest, guestname, recipient |
| first, last | firstname, givenname, first / lastname, familyname, surname, last |
| email | email, emailaddress, email1value, email1address, e-mail variants |
| phone (recognized, not used) | phone, phonenumber, mobile, mobilephone, mobilenumber, cell, cellphone, phone1value, telephone |

- Recognize phone columns only to explain them: "We didn't use the Mobile column. Imported people get email." This replaces the silent drop in BUG-3. A row with a phone and no email becomes `no_email`.
- If no email header matches, look at the first 20 rows and choose the column that holds emails. If that fails, ask the user to pick the columns. Do not fail.
- Report other ignored columns: "We didn't use: Notes, Labels."
- A bad row becomes a row with a `problem`. It never rejects the file.
- Limits: 1 MB, 2,000 rows, read in the browser. Send only the chosen people to the server.
- Spreadsheet files: if someone picks `.xlsx`, say "Save it as CSV first". Do not add a spreadsheet library.

**vCard.** Read `FN`, `N` and `EMAIL` for versions 2.1, 3.0 and 4.0. Unfold continued lines, decode quoted-printable, and skip `PHOTO`. Read `TEL` only as an on-screen hint for people with no email. An iPhone export of a whole list is one file with many cards, so always read every card. When a contact has several emails, use the first and let the user change it. Limits: 5 MB and 2,000 cards.

**Phone contact picker.**

```ts
const chosen = await navigator.contacts.select(["name", "email"], { multiple: true });
```

It runs only from a tap on an HTTPS page. Do not ask for `tel`, because imported people get email only. A contact can return several emails. Use the first valid one and let the user change it in the row. If the user cancels, do nothing.

### 6.3 Google Contacts (TASK-10)

Constraints that shape the design:

1. **No Google script on the page.** The site's CSP allows scripts and connections from `'self'` only (`worker/index.mjs:505`). Use the server-side code flow with PKCE. Do not loosen the CSP.
2. **The host cookie is `SameSite=Strict`** (`http.mjs`, `cookie()`), so it is not sent when Google redirects back. Copy the sign-in pattern: Google returns to a page in the app (`/contacts/google/callback`), and that page POSTs the code to the API. See `AccountCallback` in `ManagedAccounts.tsx`.
3. **Use a separate Google Cloud project from sign-in.** Google caps unverified apps that ask for sensitive scopes at 100 new users for the life of the project, and says that using up the cap can disable Google sign-in.
4. Ask only for `https://www.googleapis.com/auth/contacts.readonly`. Call `people/me/connections` with `personFields=names,emailAddresses` and `pageSize=1000`. Confirm the scope's class in the Google console.
5. Never store the access or refresh token. Read once, keep the list encrypted for 30 minutes, show it with nothing ticked, save only what the user picks, then delete the rest.
6. Google's review needs a public home page, a privacy policy on the same domain, domain ownership and a demo video. Google's page says up to 10 days. A separate Google help page says verification can take longer, so do not promise a date.

## 7. Technical design

### 7.1 Main choices

| Choice | Reason |
|---|---|
| One `direct_cards` row per person, created at checkout | Keeps private links, opt-out, revoke, gifts and the outbox working unchanged. Allows a different note and envelope name per person. |
| Cart kept on the server, tied to the `dcb_direct` session | Works without an account, survives a refresh, keeps contact details out of `localStorage`, and the server sets the price. Sessions last 7 days. |
| New `billing_cart_*` tables and a `CartBillingService extends BillingService` | Same pattern as `DirectBillingService`. Existing orders and refunds stay untouched, with no risky table rebuild. |
| One Stripe line item: the $2.99 price with `quantity = N` | Every card costs the same. Stripe allows 100 line items but suggests merging long lists. |
| A separate queue-worker change | Bulk needs faster passes and real retry rules for every channel. |

### 7.2 Schema

Proposed SQLite. Write the matching PostgreSQL migration in the same pull request. The next free numbers across all branches are SQLite **023** and PostgreSQL **015**. SQLite 022 was taken by `022-workspace-activity.sql` on `dev` at 8:03 pm on 29 December (commit `964a531`), so numbers move quickly. Check again before creating files. This SQL was run against the deployed schema plus migration 017, and it applies cleanly.

```sql
-- 023-delivery-retry.sql  (TASK-03, PostgreSQL 015)
ALTER TABLE direct_sms_outbox ADD COLUMN not_before TEXT;      -- fixes BUG-1
ALTER TABLE direct_email_outbox ADD COLUMN not_before TEXT;    -- this table arrives with TASK-01
ALTER TABLE invitation_messages ADD COLUMN not_before TEXT;
CREATE TABLE email_send_days (                 -- section 7.6: daily cap, ramp and health
 day TEXT PRIMARY KEY, cap INTEGER NOT NULL CHECK(cap>=0),
 bulk_sent INTEGER NOT NULL DEFAULT 0, system_sent INTEGER NOT NULL DEFAULT 0,
 bounced INTEGER NOT NULL DEFAULT 0, complained INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE TABLE email_events (                    -- one row per webhook event, so repeats are ignored
 id TEXT PRIMARY KEY, message_id TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('delivered','bounced','complained')),
 created_at TEXT NOT NULL
) STRICT;
CREATE TABLE sending_pauses (
 id TEXT PRIMARY KEY, scope TEXT NOT NULL CHECK(scope IN ('site','sender')), scope_id TEXT NOT NULL,
 reason TEXT NOT NULL, created_at TEXT NOT NULL, cleared_at TEXT, cleared_by TEXT REFERENCES hosts(id)
) STRICT;
INSERT INTO review_schema_versions VALUES(23,strftime('%Y-%m-%dT%H:%M:%fZ','now'));

-- 024-bulk-cart.sql  (TASK-04, PostgreSQL 016)
CREATE TABLE direct_carts (
 id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES direct_sessions(id),
 status TEXT NOT NULL CHECK(status IN ('open','checkout','ordered','abandoned')),
 revision INTEGER NOT NULL DEFAULT 1, sender_ciphertext TEXT,
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL
) STRICT;
CREATE UNIQUE INDEX direct_cart_active ON direct_carts(session_id) WHERE status IN ('open','checkout');

CREATE TABLE direct_cart_lines (
 id TEXT PRIMARY KEY, cart_id TEXT NOT NULL REFERENCES direct_carts(id), request_key TEXT NOT NULL,
 kind TEXT NOT NULL DEFAULT 'card' CHECK(kind IN ('card','invitation','save-the-date')),
 design_ciphertext TEXT NOT NULL, note_ciphertext TEXT NOT NULL,
 gift_ciphertext TEXT, gift_revision INTEGER NOT NULL DEFAULT 1, gift_reviewed_at TEXT,
 event_id TEXT REFERENCES events(id), stationery_design_id TEXT, stationery_revision INTEGER,
 position INTEGER NOT NULL, revision INTEGER NOT NULL DEFAULT 1,
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE(cart_id,request_key)
) STRICT;

CREATE TABLE direct_cart_recipients (
 id TEXT PRIMARY KEY, line_id TEXT NOT NULL REFERENCES direct_cart_lines(id),
 contact_ciphertext TEXT NOT NULL,            -- {name,firstName,nameOnCard,email,phone}
 channel TEXT NOT NULL CHECK(channel IN ('email','sms')),
 source TEXT NOT NULL CHECK(source IN ('typed','pasted','file','device','google','contacts','opted_in')),
 phone_origin TEXT CHECK(phone_origin IN ('typed','pasted','opted_in')),   -- how the number was entered
 address_hash TEXT NOT NULL,
 note_ciphertext TEXT,                        -- only when this person has a different note
 position INTEGER NOT NULL, created_at TEXT NOT NULL,
 UNIQUE(line_id,address_hash),
 CHECK(channel='email' OR phone_origin IS NOT NULL)               -- DECISION-9: no texts to imported numbers
) STRICT;

CREATE TABLE billing_bulk_discounts (          -- section 7.9. Rows are never edited, only replaced.
 id TEXT PRIMARY KEY, label TEXT NOT NULL CHECK(length(label) BETWEEN 1 AND 40),
 starts_at TEXT NOT NULL, ends_at TEXT, enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
 created_by TEXT NOT NULL REFERENCES hosts(id), created_at TEXT NOT NULL, disabled_at TEXT,
 CHECK(ends_at IS NULL OR ends_at>starts_at)
) STRICT;
CREATE UNIQUE INDEX billing_bulk_discount_live ON billing_bulk_discounts(enabled) WHERE enabled=1;

CREATE TABLE billing_bulk_discount_steps (
 discount_id TEXT NOT NULL REFERENCES billing_bulk_discounts(id),
 min_quantity INTEGER NOT NULL CHECK(min_quantity BETWEEN 2 AND 100),
 kind TEXT NOT NULL CHECK(kind IN ('percent','amount','price')),
 value INTEGER NOT NULL CHECK(value>0), CHECK(kind<>'percent' OR value<=90),
 PRIMARY KEY(discount_id,min_quantity)
) STRICT;

CREATE TABLE billing_cart_orders (
 id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES direct_sessions(id),
 cart_id TEXT NOT NULL REFERENCES direct_carts(id), cart_revision INTEGER NOT NULL,
 product TEXT NOT NULL DEFAULT 'premium-card' CHECK(product='premium-card'),
 quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 100),
 unit_amount_minor INTEGER NOT NULL CHECK(unit_amount_minor BETWEEN 1 AND 499),   -- standard price, 299
 subtotal_minor INTEGER NOT NULL CHECK(subtotal_minor=quantity*unit_amount_minor),
 discount_minor INTEGER NOT NULL DEFAULT 0 CHECK(discount_minor BETWEEN 0 AND subtotal_minor),
 discount_source TEXT NOT NULL DEFAULT 'none' CHECK(discount_source IN ('none','bulk','promotion')),
 discount_label TEXT, bulk_discount_id TEXT REFERENCES billing_bulk_discounts(id),
 amount_minor INTEGER NOT NULL CHECK(amount_minor=subtotal_minor-discount_minor),
 currency TEXT NOT NULL CHECK(currency='usd'), price_id TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('created','pending','paid','failed','expired','partially_refunded','refunded','disputed')),
 entitled INTEGER NOT NULL DEFAULT 0 CHECK(entitled IN (0,1)),
 send_authorized_at TEXT NOT NULL, consent_version TEXT NOT NULL,
 buyer_ciphertext TEXT NOT NULL, customer_id TEXT,
 receipt_token_hash TEXT NOT NULL UNIQUE, receipt_token_ciphertext TEXT NOT NULL,
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
 CHECK(amount_minor=0 OR amount_minor>=50), CHECK((discount_source='none')=(discount_minor=0)),
 CHECK((discount_source='bulk')=(bulk_discount_id IS NOT NULL))
) STRICT;

CREATE TABLE billing_cart_order_items (
 id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES billing_cart_orders(id),
 card_id TEXT NOT NULL UNIQUE REFERENCES direct_cards(id), line_id TEXT NOT NULL,
 paid_minor INTEGER NOT NULL CHECK(paid_minor>=0),   -- after discount. Items add up to amount_minor.
 state TEXT NOT NULL CHECK(state IN ('waiting','sent','not_sent','refunded')),
 resend_count INTEGER NOT NULL DEFAULT 0 CHECK(resend_count BETWEEN 0 AND 2)
) STRICT;
CREATE INDEX billing_cart_items_order ON billing_cart_order_items(order_id);

-- billing_cart_attempts and billing_cart_refunds: copy the columns of billing_direct_attempts and
-- billing_direct_refunds, point them at the new parents, and use CHECK(amount_minor>0) on refunds.
-- Keep the partial unique index that allows one open attempt per order.

CREATE TABLE direct_card_artwork (             -- fixes BUG-6: one photo, many cards
 card_id TEXT PRIMARY KEY REFERENCES direct_cards(id), job_id TEXT NOT NULL REFERENCES studio_jobs(id)
) STRICT;
ALTER TABLE studio_jobs ADD COLUMN cart_line_id TEXT REFERENCES direct_cart_lines(id);  -- fixes BUG-7

INSERT INTO review_schema_versions VALUES(24,strftime('%Y-%m-%dT%H:%M:%fZ','now'));
```

Promotion codes: PROD already uses them on single cards, and the cart replaces that checkout. The cart must support them on day one or PROD loses a feature. `billing_promotion_redemptions` allows only an event order or a direct order, so rebuild it with a third `cart_order_id` and a `quantity` column. A cart order keeps its full price, discount and final amount on its own row. The redemption row only counts the use. Default rule: the code applies to every card in the order and each card counts as one use. Section 7.9 says what happens when a code and a bulk discount both apply.

SQLite passes a `CHECK` whose result is `NULL`, so keep the text rule written with `IS NOT NULL` as above.

### 7.3 Wiring that is easy to miss

Every new table and service needs all of these, or DEV works and PROD breaks:

- [ ] `server/adapters/sqlite.mjs`: add the migration file name.
- [ ] Index every new column that a list, a queue or a refresh filters or sorts by, and check the query plan in a test. DEV and UAT are billed by rows read. On 29 December an unindexed activity query, repeated every 8 seconds, is the likely reason both sites ran out of their daily allowance.
- [ ] `worker/index.mjs`: import the SQL file and add its `{ version, sql }` entry.
- [ ] `server/postgres/migrations/`: the PostgreSQL version of each migration. Add the `rowid` identity column to any table that is sorted by `rowid`.
- [ ] `server/postgres/tables.mjs`: map each table to a schema. Use `cards.*` for carts and `billing.*` for orders. An unmapped table fails only in PostgreSQL.
- [ ] `scripts/build-postgres-runtime.mjs`: add new classes to `models` (`cart: ["CartService"]`, `contacts: ["ContactsService"]`, `bulkDiscounts: ["BulkDiscountService"]`) and extend `records` and `billing`. Without this the generated code misses `await`.
- [ ] `server/http.mjs`: wire the service. Host sessions are not loaded for `/api/direct/*` except the checkout path (line 225). Extend that pattern for cart checkout, so saved payment methods and account promotions still work.
- [ ] `server/billing-http.mjs`: webhooks try event orders, then direct orders. Add cart orders to that chain for both Stripe and PayPal.
- [ ] `worker/index.mjs:490`: add `order` to the pages that get `noindex` and `no-store`.
- [ ] `src/App.tsx`: add routes for `/cart`, `/cart/check`, `/cart/checkout` and `/order/:token`.
- [ ] `server/admin-access.mjs`: add `/api/admin/bulk-discounts` to the paths `adminHttp()` accepts.

### 7.4 API

Under `/api/direct`, with the existing cookie, CSRF and `x-dcb-request` checks.

| Method and path | Body | Result |
|---|---|---|
| `GET /cart` | | Cart, lines, people, unit price, total, limits |
| `POST /cart/lines` | `{requestKey, design, gift?}` | 201 with the line |
| `PATCH /cart/lines/:id` | `{revision, design?, gift?}` | Line, or 409 if it changed elsewhere |
| `DELETE /cart/lines/:id` | | Cart |
| `POST /cart/lines/:id/recipients` | `{requestKey, recipients: [{name, firstName, nameOnCard, email, phone, channel, source, phoneOrigin}]}`, up to 100 | `{added, duplicates, rejected: [{index, code, message}]}` with status 200 |
| `PATCH` or `DELETE /cart/recipients/:id` | Changed fields | Line |
| `PUT /cart/sender` | `{name, email}` | Cart |
| `POST /cart/quote` | `{promotionCode?}` | `{quantity, unitMinor, subtotalMinor, discount: {source, label, minor} or null, totalMinor, nextStep: {addCards, label} or null, mustFix: [{lineId, recipientId?, code, message}], warnings: [...], capacity: {emailToday, smsToday, finishesAt}}` |
| `POST /cart/checkout` | `{revision, provider, confirmed: true, consentVersion, smsConsent?, expectedTotalMinor, promotionCode?}` | `{url, order}`, or 409 `price_changed` with the new quote |
| `POST /cart/checkout/cancel` | | Reopened cart |
| `GET /cart-orders/:id`, `POST /cart-orders/:id/capture` | | Same meaning as the direct order routes |
| `POST /order/:token/session` | | Opens one order from its private link |
| `PATCH /cart-orders/:id/items/:itemId` | `{email?, phone?, channel}` | Fixes the address and resends |
| `GET`, `POST`, `PATCH /api/admin/bulk-discounts` | See 7.9 | Owner only |

The server rejects a text recipient whose `source` is `file`, `device` or `google` unless `phoneOrigin` is `typed`, with `sms_not_for_imported`. The server cannot prove how a number was entered, so it also keeps `source` and `phone_origin` for review.

Keep people out of the line request. The body limit is 32,768 bytes and a design can use most of it. A list of 100 people fits in its own request.

### 7.5 Checkout and sending

```text
open ──checkout──► checkout ──paid──► ordered
  ▲                   │
  └──cancel/expired───┘
```

1. **Quote.** Recount and price the cart on the server (7.9). Run every check in 5.5. Do not start payment while `mustFix` has entries.
2. **Checkout**, in one transaction: lock the cart, check `revision`, price it again, stop with 409 when the total differs from `expectedTotalMinor`, create the order and one `direct_cards` draft per person, copy the note or the person's own note, fill in `{{first_name}}`, set `design.envelope.to` to their name on card, set each item's `paid_minor`, link artwork, and record `send_authorized_at`. Then call Stripe or PayPal **outside** the transaction, as `checkout()` does now.
3. **Payment confirmed** by webhook or status check. In one transaction: mark the order paid, set each item from `waiting` to `sent`, queue one recipient message each, and queue one receipt email.
4. **Cancel or edit.** Expire the Stripe session first (`POST /v1/checkout/sessions/{id}/expire`), then reopen the cart and revoke the drafts. If Stripe says the session is already complete, treat the order as paid. For PayPal, never capture a cancelled order.

Rules:

- `grant()` runs more than once for the same order, including after a partial refund. It may send only items still in `waiting`. Test this.
- If someone opts out between checkout and payment, mark that item `not_sent`, do not message them, and flag it for a refund.
- A full refund or a dispute removes entitlement for the whole order, as today. A partial refund affects only the chosen items and returns their `paid_minor`. It never takes the bulk discount away from the other cards.
- `premiumCardStatus(cardId)` must return true for a card paid through a cart order.
- Gifts: allowed only on a line with one person. The gift review happens in the cart, before checkout. A gift is still a separate, unconfirmed handoff.
- Existing single-card receipts (`/sent/:token`) and open orders keep working.

Changes to shared payment code, all with defaults that keep today's behavior:

| File | Change |
|---|---|
| `stripe-provider.mjs` `create()` | Quantity from `order.quantity ?? 1`. Compare the Stripe price with `order.unit_amount_minor ?? order.base_amount_minor ?? order.amount_minor`. Create the one-time coupon when `order.discount_minor > 0`, not only for a promotion code. Use the discount label as the coupon name (40 characters at most) so Stripe's page shows the saving too. Return address from `order.returnPath`. Add `expireSession(id)`. |
| `billing-service.mjs` `validateSession()` | Expect `order.quantity ?? 1`. Still require exactly one line, the right price, the exact discount and the exact total. |
| `paypal-provider.mjs` `create()` | Return address from `order.returnPath`. The total already comes from `amount_minor`. |

### 7.6 Send limits

**The short answer:** the number of cards per order is not what gets a sender flagged. Bounces, spam complaints and sudden jumps in volume do. So the limits come in three layers: per person, per sender and for the whole site, plus an automatic stop.

**What the providers require [web]**

| Provider | Rule |
|---|---|
| Resend, all plans | Bounces under 4%. Spam complaints under 0.08%, which is 1 in 1,250. Going over can close the account without warning. |
| Resend, free plan | 100 emails a day and 3,000 a month, for everything the site sends. |
| Resend, all plans | 10 requests a second for the account. |
| Gmail | Spam reports under 0.1%, and never 0.3%. Extra rules start at 5,000 messages a day to Gmail addresses. Avoid sudden jumps. |

**Per person and per sender**

| Limit | Number |
|---|---|
| Cards in one order | 100 people |
| Invitations in one send | 500 people |
| Paid cards per sender per day | 250 |
| Invitation recipients per host per day | 500 people, counted once even when email and text are both used |
| Cards to the same address per day | 3, as today. It protects people from harassment. |
| Unpaid checkouts per sender per day | 15, the current quote limit. Do not count paid cart cards against the old 10 and 20 limits. |
| Texted people in an order or send | No separate limit. They count toward the 100 or 500 above. |

**The whole site: email**

| Mode | Bulk emails a day | How |
|---|---|---|
| `DCB_EMAIL_PLAN=free` (now) | 80 | 100 minus 20 held back for sign-in codes and receipts. Also stop at 2,400 a month. |
| `DCB_EMAIL_PLAN=paid`, first 7 sending days | 150, 250, 400, 700, 1,000, 1,500, 2,000 | Resend's own warm-up table for a new domain. Send at most 50 an hour on days 1 to 4, then 75, 100 and 150 an hour. |
| `paid`, after that | Up to half again more than the day before, until the plan's limit | Our rule. Resend's table stops at day 7. |

- Move to the next step only when yesterday used at least 70% of its cap and stayed under the warning levels below. Otherwise repeat the step. Keep the cap and counts in `email_send_days`.
- Resend's days 1 to 3 have no hourly figure. The 50 an hour there is ours.
- Sign-in codes, receipts and paid cards always go before free invitations.
- When a send will not finish today, say so before payment or confirmation: "80 go out today and 20 tomorrow morning."
- Free mode suits a soft launch only. One 100-guest invitation takes two days. The owner should upgrade before promoting bulk sending.

**The automatic stop**

| Signal | Action |
|---|---|
| First 50 emails of any send over 50 | Send these first and wait 15 minutes. If 5 or more bounce, or anyone reports spam, hold the rest and ask the sender to check the list. |
| One sender: 10% bounced after at least 20 emails, or 2 spam reports | Pause that sender. The owner can clear it. |
| Whole site, last 7 days: bounces reach 2% after at least 200 emails | Email the owner. |
| Whole site, last 7 days: bounces reach 3%, or 2 spam reports with the rate at 0.06% or more | Pause all bulk email. Sign-in codes and receipts keep going. Email the owner. |
| Any single spam report | Never email that address again, and tell the owner. |

At small volume one spam report is already over 0.08%. That is why the rules above also count reports, not only percentages. Resend does not say which period it measures.

**Set up before the first bulk send**

- [ ] SPF, DKIM and DMARC pass for the sending domain. The repo shows these records exist. Send a real test message and read its headers.
- [ ] Today PROD cards are sent from `cards@auth.thedigitalcardbox.com`, the same subdomain set up for sign-in email. Send invitations and cards from their own subdomain, such as `cards.thedigitalcardbox.com`, so trouble there does not block sign-in codes. Confirm the Resend plan allows a second domain. A new subdomain needs the warm-up above.
- [ ] One-click unsubscribe headers, plus a visible link, on invitation and card emails.
- [ ] Business name, postal address and a line saying who sent it and why: "Robert Cummings sent you this card using TheDigitalCardBox." Resend requires a valid address and company name for bulk mail. The product uses a postal address for groups. A personal invitation to one email address does not need a postal line. See ADR 0039.
- [ ] Bounce and complaint webhook working (7.7).
- [ ] Google Postmaster Tools connected.

**The whole site: texts.** The current site-wide cap of 200 segments a day would stop one large text send. Replace it with settings, and count invitation texts too:

| Setting | Start value | Purpose |
|---|---|---|
| `DCB_SMS_DAILY_SEGMENTS` | 1500 | Cost brake for the whole site. At $0.0083 a segment that is at most $12.45 a day before carrier fees. Covers one 500-person text invitation with room to spare. The rest of a large send goes out the next day, and the sender is told before paying or confirming. |
| `DCB_SMS_MAX_PER_ORDER` | empty, meaning no separate limit | Lets the owner narrow texting without a code change if Twilio objects. |
| `DCB_SMS_ORIGINS` | `typed,pasted,opted_in` | Same reason. Remove `pasted` if Twilio says a pasted list counts as an import. |

Set the sending speed from what TASK-00 finds for this number type.

### 7.7 Queue

Apply to all three queues: card texts, card emails and invitations.

- Skip rows where `not_before` is in the future.
- **429:** back to `pending` with `not_before` from the `retry-after` header. For a daily limit, wait until the next UTC day. Never mark it `failed`.
- **Network error or 5xx:** keep `uncertain` and never resend automatically. This is an existing safety rule.
- Loop until the queue is empty, today's or this hour's cap is reached (7.6), or about 20 seconds have passed, instead of 6 or 8 rows. Send up to 5 at a time. Resend allows 10 requests a second for the whole account.
- Resend also has a batch call for up to 100 emails. Consider it later. Check how partial failures and idempotency work first.
- The Cloudflare account moved to Workers Paid on 29 December. Check that plan's limits on outgoing requests per run before raising the loop.
- Add a signed Resend webhook, `POST /api/email/status`, for delivered, bounced and complained. Count each event once, by its event ID, in `email_events`. A complaint or a hard bounce adds the address to the suppression list.
- Check email suppression for invitations too. Today only texts are checked.
- Add an unsubscribe link plus `List-Unsubscribe` and `List-Unsubscribe-Post` headers to card and invitation emails.

### 7.8 Shorter texts

| Message | Now | Proposed |
|---|---|---|
| Card | 165 characters, 2 segments | `Alex Sender sent you a card on TheDigitalCardBox: {link} Reply STOP to opt out` at 150 characters, 1 segment for short names |
| Invitation | about 271 characters, 5 segments | `TheDigitalCardBox: Maya & Leo invited you to their wedding. Open {link} Reply STOP to opt out.` at 211 characters, 2 segments |
| Order receipt | Up to 4 segments per card | One email per order |

Replace curly quotes, dashes and accented letters in text messages before sending. Add a test that fails if a standard message needs the costly encoding. If names contain other alphabets, keep them and accept the extra segments.

### 7.9 Bulk discounts set by the account owner

**What the owner controls.** Admin page, new "Bulk discounts" tab, between "Promotions" and "Developer access" (mockup 5 on desktop).

| Field | Rule |
|---|---|
| A bulk order starts at | 2 to 100 cards |
| Discount type | Percent off each card, dollars off each card, or a set price per card |
| Value | Percent 1 to 90. A price must be under $2.99. |
| Another step | Optional, up to 3 steps, such as 10% at 10 cards and 15% at 25. A bigger step must give a lower price per card. |
| Name customers see | Up to 40 characters. Starts as "Bulk discount". |
| Start and end | Start is required. End is optional. |
| Turn on, Turn off | One discount can be live at a time. |

- Show a live example under the form: "Customers will see: 10 cards × $2.99 = $29.90, bulk discount −$3.00, total $26.90."
- **Warn about odd prices.** With 20% off at 10 cards, 10 cards cost $23.90 and 8 cost $23.92, so the bigger order is cheaper. Check each step against the quantities just below it and show: "10 cards will cost less than 8. Customers may notice." This warns and does not block.
- The list below shows current and past discounts with orders and total discount given.
- Only the account owner can see or change this: `assertOwner()` with a verified authenticator, inside `repo.transaction`, with a `repo.audit` entry for every change. Developer and designer roles get 403.
- Editing creates a new row and turns the old one off. Past orders keep pointing at the terms they used.

**How the price is worked out.** One pure function in `src/modules/billing/cart-pricing.ts`, used by the server for real prices and by the browser for display.

```ts
export type Step = { minQuantity: number; kind: "percent" | "amount" | "price"; value: number };
export function unitPrice(base: number, step?: Omit<Step, "minQuantity">): number {
  if (!step) return base;
  const next = step.kind === "price" ? step.value
    : step.kind === "amount" ? base - step.value
    : Math.round((base * (100 - step.value)) / 100);
  return Math.min(base, Math.max(0, next));
}
export function bulkStep(quantity: number, steps: Step[]): Step | undefined {
  return steps.filter(s => quantity >= s.minQuantity).sort((a, b) => b.minQuantity - a.minQuantity)[0];
}
```

- Quantity is the number of paid cards in the order, across all designs. Free invitations do not count.
- The lower price applies to **every** card in the order, not only the ones past the threshold.
- Round once per card, then multiply. The discount is `quantity × (base − unit)`, so items always add up.

| Cards | No discount | 10% off at 10 | Customer saves |
|---|---|---|---|
| 9 | $26.91 | $26.91 | $0.00 |
| 10 | $29.90 | $26.90 | $3.00 |
| 12 | $35.88 | $32.28 | $3.60 |
| 100 | $299.00 | $269.00 | $30.00 |

**With a promotion code.** Never add the two together. Work out both and use the lower total. If the bulk discount wins, keep the code unused and say: "Your bulk discount already saves you more than this code." Tell the owner about this rule on the Promotions tab.

**When it is fixed.** The price is set when checkout starts and stored on the order. If the owner changes or ends the discount later, that open checkout still pays the price it showed until it expires. A cart that is not in checkout always uses today's discount.

**Where customers see it:** People, Cart, Check, Checkout, the Stripe page (coupon name), the receipt email, the order page and `/pricing`. PayPal gets the lower total. Send `breakdown.item_total` and `breakdown.discount` too, so PayPal shows it.

**API.** `GET` returns the list. `POST {label, startsAt, endsAt?, steps}` creates and turns on. `PATCH {id, enabled: false}` turns off. `/api/config` adds `bulkDiscount: {label, steps}` or `null` for the live one only.

## 8. Privacy, consent and safety

### 8.1 Twilio rules for texts

Reviewed 29 December 2026: Twilio's messaging policy, Acceptable Use Policy, and approval guides for toll-free and regular numbers. This is a reading of Twilio's published rules, not legal advice. Assume the lawyer has signed off. These points still depend on Twilio. **TASK-00 asks Copilot to look into the account and report back.**

Twilio calls this kind of text **consumer-initiated messaging** and names gift card delivery and app invitations as examples. The code already expects this approval: `DCB_SMS_VIRAL_APPROVED`.

**What is live now [measured, 29 December 2026].** The PROD session API reports `smsMode: twilio` and `smsReady: true`, so single cards go out by text today. `smsReady` needs `DCB_SMS_VIRAL_APPROVED=true`, so someone has already set that switch. Check in the Twilio Console that the number's verification is approved and which use it describes. Invitation texts need `DCB_INVITATION_SMS_ENABLED=true` as well, which is not in `wrangler.jsonc`. Check the Cloudflare dashboard for it.

One person typing one friend's number and sending one card is the use Twilio describes. The import rule is about bulk.

| # | Twilio's rule [web] | Site today | What to build |
|---|---|---|---|
| 1 | The customer must pick each person one by one. Contact imports, address book uploads and "Invite All" buttons are "strictly prohibited". This is from the toll-free guide. | Invitation CSV upload can text everyone in the file | **Owner's decision: imported contacts get email only.** Numbers entered by hand can be texted, as many as the customer likes. Enforced in the database (`CHECK` in 7.2), the API and the screen. |
| 2 | The customer must confirm they already have the person's consent, before sending. | One combined box | Its own box, never pre-ticked, shown only when a card is being texted. Store the exact text version and time. |
| 3 | One message per person. No reminders or follow-ups. | One message | Keep it. **ISSUE-212 text reminders do not fit this approval.** They need the guest's own opt-in (TASK-13). |
| 4 | The text must say who sent it and why. | Cards yes. Invitations do not name the brand (BUG-8). | Wording in 7.8. |
| 5 | A working STOP in the text. HELP, message frequency, data rates, Terms and Privacy links on the consent screen. | STOP is in every text. HELP and frequency are missing from the consent screen. | Consent text in 5.5. Turn on Twilio's HELP reply. |
| 6 | No rewards or discounts for sending. | None | The bulk discount is a price for buying more cards, but a reviewer could read it as a reward. Ask Twilio. Until then, no "add more to save" hint when a card is being texted. |
| 7 | Nobody may be forced to accept texts to finish a purchase or use a main feature. | **DEV makes the sender verify a phone before sending** | Verify the sender by email. Phone is a choice (5.5). |
| 8 | Privacy policy must carry this exact sentence: "All the above categories exclude text messaging originator opt-in data and consent; this information won't be shared with any third parties." | Missing on dev, develop and master | Add it to `/privacy`. |
| 9 | Terms must list the program, frequency, data rates, HELP, STOP and a support contact. The regular-number guide also asks for "Carriers are not liable for any delayed or undelivered messages". | `/terms` on develop has rates, STOP and a contact. Frequency, HELP and the carrier line are missing. | Add them. |
| 10 | Since 15 September 2026 a new toll-free application needs separate links to the Privacy policy and the Terms. | Both pages exist | Submit both. |
| 11 | The business answers for its customers' behavior, and Twilio can suspend it for theirs. | Opt-out list exists | Per-sender limits and pauses (7.6). |

**Twilio's own pages do not fully agree.** The main messaging policy says consent given for someone else is not acceptable. The toll-free guide allows it for this one use, when the customer confirms the person agreed. The design follows the toll-free guide, because it is the specific rule. Get Twilio to confirm it in writing.

**Which kind of number.** Use a **toll-free number**. Its guide is the only one of the three that describes this use. The short-code page rules out friend-to-friend invitations. The regular-number (10DLC) guide expects each person to have signed up themselves and does not describe this use.

**Still uncertain, and accepted by the owner for now**

- A customer who types or pastes many numbers into one order is closer to a bulk send than the single card Twilio describes. The owner wants this allowed. The settings in 7.6 can narrow it the same day if Twilio objects.
- TASK-00 holds the questions for Twilio and what to do with each answer.

### 8.2 Resend rules for email

Resend's policy says all mail must go to people who have opted in to hear from the sender, and that its rules can be stricter than the law. It says nothing about cards or invitations that a customer sends to friends. **[web]** This matters now, not only for bulk: Resend already carries every card and invitation email in PROD (`email-provider.mjs`), as well as the sign-in emails. Read strictly, that could exclude this product, single cards included. **Owner's decision: bulk email to imported contacts goes ahead.** It is still worth one support message, which does not block anything: "Our customers send one-time greeting cards and event invitations to people they know, up to 500 per event. Is this allowed, and under what conditions?" The bounce and complaint stops in 7.6 are the main protection, so do not ship bulk email without them. If Resend says no, `EmailProvider` is already a separate class, so another provider can take its place.

### 8.3 General rules


- Encrypt names, emails and phones. Use keyed hashes for matching, as the code does now. No contact details in URLs, logs, audit rows or Stripe metadata.
- Delete people from abandoned carts after 30 days and from Google imports after 30 minutes.
- Opt-outs apply across cards and invitations. Show the sender "Not sent. This person has opted out." and nothing more.
- Bulk raises the stakes on consent. TCPA claims run $500 per message and can triple. Keep the consent text and version on every order as proof.
- The carrier registration describes one person sending one card. Update it to describe several cards in one order, and event invitations, before turning them on.
- Follow ISSUE-212 for invitation texts: none between 9 pm and 9 am in the guest's time zone, or the event's when unknown. Apply the same rule to card orders that text 2 or more people.
- `docs/specs/TWILIO_PROD_SETUP.md` (9 December) says PROD texting is off. That is out of date: it is on (8.1). Update that file.

## 9. Tasks

```text
00 (Twilio, in parallel, blocks nothing)
01 ─► 02 ─► 03 ─► 04 ─► 05 ─► 12 ─► 06 ─► 07 ─┬─► 09
             │                                └─► 11
             ├─► invitations ship here
             ├─► 08 (contacts)
             ├─► 10 (Google)
             └─► 13
```

| Phase | Tasks | What people get |
|---|---|---|
| 0 | 01, 02, 03 | Bulk invitations and save-the-dates, import on any phone, safe send limits |
| 1 | 04, 05, 12, 06, 07 | Cart, one payment, owner-set bulk discounts, order page |
| 2 | 08, 10, 13, 09 | Saved and created contacts, Google Contacts, "Ask people for their details", a card per person |
| 3 | 11 | Cards and invitations in one order |

**Start these now, because they depend on other companies:** TASK-00 (Twilio) and Google's review (6.3).

**Before any of this reaches PROD**

- [ ] A fresh, tested export of the live database. The live Supabase project is on the free plan, which has no automatic backups, and these migrations touch orders and payments.
- [ ] The Twilio report (TASK-00) has been read by Robert.
- [ ] The lawyer's changes to the consent, Terms and Privacy text are in.
- [x] The first release kept `DCB_BULK_CART` off. The owner authorized the production cart on 30 December 2026, superseding the initial owner purchase and refund prerequisite. Keep the live payment and refund check open as operational follow-up. No charge or refund is implied by enabling the cart.
- [ ] The same work has passed on UAT. `dev` and `develop` have drifted apart (96 and 118 commits), so agree with Robert how each task moves across.

### TASK-00: Look into the Twilio account

```yaml
blocked_by: none
blocks: nothing. Report before texting more than one person per order goes live in PROD.
needs: read access to the Twilio account
output: new docs/specs/TWILIO_ACCOUNT_REVIEW.md
```

**Why.** Twilio's toll-free guide bans contact imports for texts sent on a customer's behalf. We do not yet know which kind of number this account uses, or what use was approved. Single cards are texted in PROD today, so something is already set up.

**Look only.** Do not send a text, buy or release a number, submit or edit a registration, or change any setting or secret. If something needs changing, write it down and ask Robert first. Do not write tokens, full phone numbers or message contents into the report.

Find out:

1. **Number type.** Messaging Service, Sender Pool: toll-free, local (10DLC) or short code? How many senders?
2. **Approval.** Is the toll-free verification or the 10DLC campaign approved, pending or rejected? Copy its use-case description, sample messages and opt-in description.
3. **Match.** Does that description cover (a) one personal card to one person, (b) several people texted in one paid order, (c) event invitations and save-the-dates? Say yes, no or unclear for each.
4. **Settings.** Is Advanced Opt-Out on? Does HELP get a reply? Are only US destinations allowed?
5. **Health.** For the last 30 days: how many texts were sent, delivered and failed, and the error codes. Look for carrier filtering such as 30007.
6. **Speed and cost.** Allowed messages a second, any daily cap, and the current price per segment with carrier fees.
7. **Site settings.** In Cloudflare, are `DCB_SMS_VIRAL_APPROVED` and `DCB_INVITATION_SMS_ENABLED` set in PROD? Report only true, false or missing.

Then draft a support message for Robert to approve and send:

> Our customers send digital greeting cards and event invitations to people they know. The customer enters each mobile number by hand and confirms the person agreed. We send one text with a private link, naming the sender, with STOP instructions. We send from a [number type].
> 1. Is the customer's confirmation enough consent for this use?
> 2. May one customer enter several numbers and send to all of them in one order? Is there a limit?
> 3. Does pasting a list of numbers count as a contact import?
> 4. Does picking people in a phone's own contact picker count as an import?
> 5. Is a lower price per card for larger orders a "discount for sending"?
> 6. May an event invitation and a save-the-date go to the same person as two one-time texts?
> 7. If a guest enters their own number and ticks a box, may we text them the invitation and reminders? Which registration covers that?

What to do with the answers:

| Finding | Action |
|---|---|
| Several hand-entered numbers are fine | Keep the settings in 7.6. |
| There is a limit | Set `DCB_SMS_MAX_PER_ORDER` to it. |
| Pasted lists count as imports | Remove `pasted` from `DCB_SMS_ORIGINS`. |
| Only one person at a time | Set `DCB_SMS_MAX_PER_ORDER=1`. |
| Phone contact picker is fine | Tell Robert. Imported contacts stay email only unless he decides otherwise. |
| Approved description does not cover the current use | Tell Robert straight away. This affects the single cards already going out. |

Acceptance:
- [ ] The report answers all seven points, or says plainly what could not be seen.
- [ ] Nothing in the account changed and no text was sent.

### TASK-01: Bring card email delivery and promotions to dev

```yaml
blocked_by: none
files: [server/email-provider.mjs, server/promotions.mjs, server/direct-*.mjs, server/billing-service.mjs, server/stripe-provider.mjs, server/invitation-service.mjs, server/http.mjs, server/migrations/017-direct-card-email.sql, server/postgres/migrations/011-direct-card-email.sql, server/postgres/tables.mjs, server/adapters/sqlite.mjs, worker/index.mjs, src/modules/direct/contracts.ts, src/ui/DirectCards.tsx, src/ui/PaymentOptions.tsx, package.json]
```

- Port these features from `origin/develop`. Do not merge the whole branch without the owner's OK, because it also changes unrelated areas.
- SQLite versions are checked one by one, so 017 can apply after 021. Keep the file contents identical to `develop`.
- Bring over the Terms page too: `src/ui/TermsOfService.tsx` and the change that serves `/terms` in the first HTML response (`6ba7f84`). They are on `develop` and `master` but not `dev`. That HTML version was added for Twilio's reviewers, so keep it working.
- Bring over the admin page and its styles too (`PromotionAdmin.tsx`, `styles.css:2548-2558` on `develop`). TASK-12 builds on them.
- Keep DEV's newer page design where the two branches differ.

Acceptance:
- [ ] A card can be sent by email on DEV through the test outbox, to a `.test` address.
- [ ] Existing DEV text cards still open. All current tests pass, plus the ported ones.

### TASK-02: Fix the DEV price

```yaml
blocked_by: none
files: [wrangler.dev.jsonc]
```

- Add `"DCB_CARD_PRICE_MINOR": "299"` to the main `vars`. It is only in `previews` today.
- The DEV Worker also needs `STRIPE_PRICE_CARD_299` set to a sandbox price of exactly 299 cents. Without it, checkout turns off. Ask the owner to confirm the setting.
- Ask whether `DCB_PAY_TO_KEEP` should match too. Do not change it silently.

Acceptance:
- [ ] `/api/config` on DEV returns `prices.premium-card: 299`.
- [ ] The send form shows $2.99, and an unpaid card cannot be sent.

### TASK-03: Shared recipient picker, live for invitations and save-the-dates

```yaml
blocked_by: TASK-01
files: [new src/modules/contacts/{phone,paste,csv,vcard,public}.ts, new src/ui/RecipientPicker.tsx, new src/ui/ImportGuide.tsx, new src/ui/CheckEverything.tsx, new src/ui/recipient-picker.css, new server/email-status-http.mjs, new server/send-limits.mjs, src/ui/TermsOfService.tsx, src/ui/PublicPages.tsx, src/ui/EventStationery.tsx, server/invitation-service.mjs, server/sms-provider.mjs, server/email-provider.mjs, server/direct-service.mjs, server/http.mjs, migrations 023 and PostgreSQL 015]
fixes: [BUG-1, BUG-2, BUG-3, BUG-4, BUG-5, BUG-8, BUG-9]
```

- This task alone gives hosts bulk invitations and save-the-dates that work, with no payment changes. Ship it first.
- **Split it into four pull requests, in this order:**

| PR | Contents | Why this order |
|---|---|---|
| 03a | Phone, paste, CSV and vCard parsers. Retry rules (7.7). Shorter texts (7.8). BUG-1, 2, 3, 4, 5, 8. | No new screens, easy to test |
| 03b | Email modes, daily caps, automatic stop, bounce webhook, unsubscribe (7.6). BUG-9. | Protection must exist before bigger sends |
| 03c | `RecipientPicker`, iPhone import, "Choose people", on Invite & share | Keep today's limit of 100 people for now |
| 03d | "Check everything", the 500-person limit, delivery totals, Terms and Privacy wording | Raise the limit last |

- Raise the send limit to 500 people and the body limit for that route to 256 KB. Count the daily limit before saving anything, and say how many are left.
- Apply sections 7.6, 7.7 and 7.8. Build both email modes, and ship with `DCB_EMAIL_PLAN=free`.
- Build the "Check everything" screen for invitations here. Cards reuse it in TASK-06.
- Imported people get email only (DECISION-9). Stop texting guests who came from a CSV. Tell hosts in the import screen, not after sending. Add the missing Terms and Privacy wording from 8.1.
- `server/email-status-http.mjs` receives the Resend webhook. Check its signature before reading it.

Acceptance:
- [ ] Unit tests cover every example in 6.2, and a Google export, an Outlook export, a semicolon file, a "Mobile" column, and a file with one bad row in three. No good row is lost.
- [ ] `(202) 555-0123` works for invitations when typed or pasted.
- [ ] 150 hand-entered numbers in one send are all accepted and texted once each in the DEV outbox.
- [ ] A 300-person CSV sends once in the DEV outbox. Repeating the request sends nothing more.
- [ ] A simulated 429 returns to `pending` and sends later. A simulated network failure stays `uncertain` and is not resent.
- [ ] The standard invitation text is 2 segments or less.
- [ ] On a real iPhone: export a list from Contacts, choose the file, tick people, and see their names filled in. The four on-screen steps match the phone's labels exactly. Photos in the pull request.
- [ ] Also checked on real devices: the Android contact picker, and a CSV from Google.
- [ ] A contacts file opens with nobody ticked. People who are not ticked never reach the server.
- [ ] A person from a file, the phone's contacts or Google has no Text choice, and the API and database refuse it. Typing a number by hand for that person makes Text available.
- [ ] A file with a phone column says the numbers were not used. People with no email are listed, not lost.
- [ ] In free mode the 81st bulk email of the day waits until tomorrow, and a sign-in code still goes out.
- [ ] Five bounces in the first 50 hold the rest. A repeated webhook event is counted once.
- [ ] "Check everything" blocks each "Must fix" item in 5.5 that applies to invitations.
- [ ] The people list, import and Check screens pass at all 21 sizes in 5.10, with normal and very long content.

### TASK-04: Cart data and API

```yaml
blocked_by: TASK-03
files: [new server/cart-service.mjs, new server/cart-http.mjs, migrations 024 and PostgreSQL 016, server/studio-service.mjs, all wiring in 7.3, new ADR]
fixes: [BUG-6, BUG-7]
```

Acceptance:
- [ ] One session cannot read or change another session's cart.
- [ ] Adding the same person twice to a line keeps one. The same person on two different lines keeps both.
- [ ] A bad address is reported by index and the rest are saved.
- [ ] A stale `revision` returns 409.
- [ ] `{{first_name}}` is filled in on each person's own card. A missing name uses the stand-in word. Names containing `{{`, HTML or emoji are shown as plain text.
- [ ] One uploaded photo works on a line with 10 people and on two lines.
- [ ] Tests pass on SQLite and PostgreSQL.

### TASK-05: One payment for the whole cart

```yaml
blocked_by: TASK-04
files: [new server/cart-billing.mjs, new src/modules/billing/cart-pricing.ts, server/billing-service.mjs, server/billing-http.mjs, server/stripe-provider.mjs, server/paypal-provider.mjs, server/promotions.mjs, server/tests/billing-fixture.mjs]
```

Acceptance:
- [ ] 12 cards make one Stripe session: one line, quantity 12, total 3588.
- [ ] After payment, exactly 12 recipient messages and 1 receipt are queued. Replaying the webhook adds none.
- [ ] An order with 60 typed numbers and 40 emails sends 60 texts and 40 emails once each. If it passes today's text capacity, the buyer is told before paying.
- [ ] Cancel, edit and pay again charges only the new total. The old session cannot be paid.
- [ ] A changed quantity, price or total from Stripe is rejected with `payment_mismatch`.
- [ ] Someone who opts out after checkout gets no message, and their item is flagged for refund.
- [ ] Refunding 2 of 12 leaves the other 10 working and sends nothing again.
- [ ] A dispute or full refund behaves as single cards do today.
- [ ] PayPal passes the same cases with an explicit capture.
- [ ] A promotion code applies to each card and counts one use per card.

### TASK-06: Cart, checkout and picker screens for cards

```yaml
blocked_by: TASK-05, TASK-12
files: [src/ui/DirectCards.tsx, new src/ui/CartPage.tsx, new src/ui/CartCheckout.tsx, new src/ui/useCart.ts, new src/ui/cart.css, src/App.tsx, src/ui/PublicPages.tsx, src/ui/AuditMarketing.tsx]
```

- `DirectCards.tsx` is about 1,670 lines. Move the new screens into their own files. Do not add to it.
- Carry over what the Card Studio passes today through `initialDelivery` (phone, gift amount and service).
- Match section 5.10 and the two mockup images. Import `direct-cards.css` where the shared boxes are used.
- Put the feature behind `DCB_BULK_CART`, following `DCB_STUDIO_UPLOADS`. With it off, `/send` works as it does now.

Acceptance:
- [ ] One card to one person takes no more screens than today, and can still be sent by text.
- [ ] "Continue to checkout" stays disabled until every "Must fix" item is cleared, and the server refuses checkout too.
- [ ] The sender can move through every person and see their name on the envelope and in the message.
- [ ] Checkout works without giving a phone number. No box is ticked in advance.
- [ ] Screenshots at 390, 1280 and the five Duo sizes match the mockups. New CSS has no hex colors, font names or raw pixel spacing outside the block in 5.10.
- [ ] Playwright: one card to 10 people, 10 different cards to 10 people, and a mix, each paid once in the sandbox.
- [ ] Refreshing at any step keeps the cart.
- [ ] A Playwright test runs every new screen at all 21 sizes in 5.10, with normal and very long content, and checks every item listed there. Add 344×882, 402×874, 744×1133, 820×1180 and 1366×768 to the 16 sizes already in `playwright.config.ts`.
- [ ] Checked by eye on a real iPhone Duo or Apple's simulator (Xcode 27.1 or later): closed, open, turned both ways, two windows side by side, and unfolding halfway through checkout without losing anything typed. Screenshots in the pull request.
- [ ] Checked on a real iPhone, an Android phone and an iPad, with the keyboard open and with large text turned on.
- [ ] axe reports no violations.
- [ ] With the flag off, the current tests pass unchanged.

### TASK-07: Order page, fix and resend, support tools

```yaml
blocked_by: TASK-06
files: [new src/ui/OrderStatus.tsx, server/cart-service.mjs, src/ui/DirectCards.tsx (DirectCardsAdmin), worker/index.mjs]
```

Acceptance:
- [ ] The private order link shows only that order.
- [ ] Fix and resend works from `failed` only, twice at most, and the old card link stops working.
- [ ] An operator can find a cart order by reference, email or phone and refund chosen cards.

### TASK-08: Contacts, saved and created

```yaml
blocked_by: TASK-03
files: [new server/contacts-service.mjs, new server/contacts-http.mjs, next free migrations (SQLite 025, PostgreSQL 017), new src/ui/ContactsPage.tsx, new src/ui/ContactForm.tsx, new src/ui/ContactsDialog.tsx, src/ui/RecipientPicker.tsx, src/ui/Account.tsx, src/App.tsx, server/postgres/tables.mjs, docs/specs/DATA_MODEL.md, new ADR]
```

**Two ways in**

1. **Save for next time.** On the order page and after sending invitations: "Save these 12 people for next time?" with "Save people" and "No thanks". Each person's row menu also has "Save contact". Off by default, and never saved silently.
2. **Create a contact.** "New contact" on the Contacts page and inside the picker.

**Contacts page** (`/workspace/contacts`, linked from Account): search, "New contact", "Import contacts", edit, delete, "Delete all contacts" with a confirm step, and "Download my contacts" as CSV. Empty page: "No contacts yet." with "New contact" and "Import contacts".

On computers the form sits beside the list. On phones the list comes first, and "New contact" opens the form.

**Contact form** (used for new and edit):

| Field | Rule |
|---|---|
| Name | Required, up to 80 characters |
| Name on card | Optional, up to 32. Starts from the first name. "Mom" or "Grandma" work well here. |
| Email | Email or mobile number is required. Same checks as the picker, typo suggestion included. |
| Mobile number | US numbers. Typed by hand, so it can be used for texts. |

**In the picker:** "My contacts" opens a list with search and checkboxes, nothing ticked, plus "New contact". "Select all" ticks people with an email only. People reached by text are ticked one at a time. A new contact made here is saved and added to the card in one step.

**Rules**

- Signed-in users only. Someone signed out sees "Sign in to save people for next time" on the order page. Never lose the cart when they sign in.
- Up to 2,000 people per account.
- The same email is saved once. Ask before changing an existing contact: "Maya Lee is already saved. Update her details?"
- Importing into Contacts keeps names and emails only. A saved contact can be texted only when its number was typed by hand (DECISION-9), so store `phone_origin`.
- Editing or deleting a contact never changes cards or invitations already sent.
- An opt-out still wins. A saved contact who opted out is shown as such when picked.
- Contacts belong to the account. An event's guest list belongs to the event (ADR 0034). Adding a contact to an event copies the details.
- Groups such as "Family" can come later. Leave them out of the first version.

```sql
-- 025-contacts.sql  (PostgreSQL 017, schema identity)
CREATE TABLE contacts (
 id TEXT PRIMARY KEY, host_id TEXT NOT NULL REFERENCES hosts(id),
 contact_ciphertext TEXT NOT NULL,            -- {name,firstName,nameOnCard,email,phone}
 email_hash TEXT, phone_hash TEXT,
 phone_origin TEXT CHECK(phone_origin IN ('typed','pasted','opted_in')),
 source TEXT NOT NULL CHECK(source IN ('created','order','file','device','google')),
 revision INTEGER NOT NULL DEFAULT 1, last_used_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
 CHECK(email_hash IS NOT NULL OR phone_hash IS NOT NULL),
 CHECK(phone_hash IS NULL OR phone_origin IS NOT NULL)
) STRICT;
CREATE UNIQUE INDEX contacts_email ON contacts(host_id,email_hash) WHERE email_hash IS NOT NULL;
CREATE INDEX contacts_host ON contacts(host_id,updated_at);
INSERT INTO review_schema_versions VALUES(25,strftime('%Y-%m-%dT%H:%M:%fZ','now'));
```

| Method and path | Body | Result |
|---|---|---|
| `GET /api/contacts` | | All contacts, up to 2,000. The browser searches them, because the names are encrypted in the database. |
| `POST /api/contacts` | `{requestKey, contacts: [...]}`, up to 100 | `{added, existing, rejected}` |
| `PATCH` or `DELETE /api/contacts/:id` | `{revision, …}` | Contact, or 409 if it changed elsewhere |
| `DELETE /api/contacts` | `{confirmed: true}` | Removes every contact |

Acceptance:
- [ ] A signed-in user creates a contact, picks it for a card, and sees the name on the envelope.
- [ ] After an order, "Save people" stores them once. Doing it again adds nobody twice. "No thanks" stores nothing.
- [ ] A contact with a typed number can be texted. A contact imported from a file has no number and can only be emailed.
- [ ] "Select all" never ticks someone who would get a text.
- [ ] One account cannot see or change another's contacts. "Delete all contacts" removes every row.
- [ ] Sent cards and invitations do not change when a contact is edited or deleted.
- [ ] Deleting an account deletes its contacts.
- [ ] The Contacts page and form pass at all 21 sizes in 5.10.

### TASK-09: A different card for each person

```yaml
blocked_by: TASK-06
files: [new src/ui/AssignCards.tsx]
```

- For the "10 cards to 10 people" case. Add the people first, then pick a card for each in one screen.

```text
Different card for each person                      3 of 10 chosen
[art] Maya Lee      Birthday banner and cake   Change · Edit note
[art] Priya         Love is on the way         Change · Edit note
[ + ] Sam           Choose a card
```

- "Use this card for the rest" fills the empty rows.
- Each distinct card and note becomes a cart line. No API change.

Acceptance:
- [ ] 10 people get 10 cards without leaving the screen, except to edit a design.

### TASK-10: Google Contacts

```yaml
blocked_by: TASK-03, and Google's review before PROD
files: [new server/google-contacts.mjs, migrations, new src/ui/GoogleContactsCallback.tsx, privacy text]
```

- Follow 6.3. Picked people go straight into the picker, so this does not need saved contacts first. Google people get email only. Keep it off in PROD until Google approves.

Acceptance:
- [ ] No token is stored. Unpicked contacts are gone after 30 minutes. A reused or expired `state` is refused.
- [ ] The CSP is unchanged.

### TASK-11: Invitations and cards in one order

```yaml
blocked_by: TASK-07
files: [server/cart-service.mjs, server/invitation-service.mjs, src/ui/CartPage.tsx, src/ui/EventStationery.tsx]
```

- "Send free" stays the main button for invitations. "Add to cart" is the second choice, for a host who also has cards to send.
- Invitation lines cost $0 and need a signed-in host and a published card box.
- A cart with only free lines skips payment: "Send 40 invitations".
- `queue()` needs a host session, which a payment webhook does not have. Check host, event, design revision and limits at checkout, save the approved batch, and release it when payment is confirmed. Check again that the card box is still published at release.

Acceptance:
- [ ] A cart with 5 cards and 40 save-the-dates charges for 5 cards and sends all 45 once.
- [ ] If the card box is closed before payment settles, the cards still send and the host is told the invitations did not.

### TASK-12: Bulk discounts set by the account owner

```yaml
blocked_by: TASK-05
files: [new server/bulk-discounts.mjs, new src/ui/BulkDiscountAdmin.tsx, src/ui/PromotionAdmin.tsx, server/admin-access.mjs, server/cart-billing.mjs, src/modules/billing/cart-pricing.ts, server/http.mjs (/api/config), src/ui/AuditMarketing.tsx]
```

- Follow 7.9. The tables ship in migration 024, so this task needs no new migration.
- Put the new tab in its own file. `PromotionAdmin.tsx` only adds the tab and shows it.

Acceptance:
- [ ] The owner sets 10% off at 10 cards. 9 cards cost $26.91, 10 cost $26.90 and 12 cost $32.28, on screen, in the database, and at Stripe and PayPal in the sandbox.
- [ ] The saving shows on People, Cart, Check, Checkout, Stripe, receipt and order page. With no live discount, none of them mention one.
- [ ] Developer and designer roles get 403. An owner without a verified authenticator gets 403.
- [ ] Changing the discount while a checkout is open does not change that payment. A cart that is not in checkout shows the new price and asks the customer to confirm it.
- [ ] A promotion code and a bulk discount never add up. The lower total wins, and an unused code is not counted as used.
- [ ] Refunding 1 of 12 returns $2.69 and leaves the other 11 as they were.
- [ ] The form warns about 20% at 10 cards. A second step that is not cheaper than the first is refused.
- [ ] Every change is in the audit log.
- [ ] The admin tab passes at all 21 sizes in 5.10.

### TASK-13: Ask people for their details

```yaml
blocked_by: TASK-03. The owner confirmed invitation and save-the-date coverage on 30 December. No text reminders are included.
files: [new server/guest-details.mjs, next free migrations, new src/ui/GuestDetails.tsx, src/ui/EventStationery.tsx, new ADR]
```

- The host gets one private link per event and can switch it off or replace it. `/details/:token` is `noindex` and `no-store`.
- Guest page: name and email required, mobile number optional. Its text box is separate, optional and not pre-ticked: "Text me about this event. Up to 3 messages. Message and data rates may apply. Reply STOP to opt out or HELP for help." Agree the count and wording with Twilio first.
- Answers appear for the host as "New", and nobody is emailed until the host adds them.
- Limit to 20 submissions an hour from one address and 500 per event.
- Fit this to the guest list in ADR 0034. Do not make a second guest list.

Acceptance:
- [ ] A guest who ticks the text box is stored as `opted_in` with the wording and time. One who does not can only be emailed.
- [ ] A guest can never see another guest's details or the host's list.

## 10. Tests and test data

- Server tests: use `setup()` in `server/tests/helpers.mjs` and `stripeFixture()` in `billing-fixture.mjs`. The fixture assumes quantity 1 and needs a quantity option.
- Test numbers: hosted DEV accepts only `+1` area code `555-0100` to `555-0199`, in any area code. Emails must end in `.test`.
- Never send real texts, emails or payments while testing.
- Run before each pull request: `npm run build`, `npm run check:planning`, `npm run test:api`, `npm run test:postgres`, `npm run test:worker`, `npm run test:ui`, `npm run test:connected`.
- Run load tests locally. Hosted DEV and UAT share one Cloudflare account, and rows read and written are billed past the monthly allowance.

Sample CSV that must import with no lost rows:

```csv
First Name,Last Name,E-mail 1 - Value,Phone 1 - Value,Notes
Maya,Lee,maya@example.test,(202) 555-0101,Aunt
Sam,,sam@example.test,,
Jo,Park,,202-555-0102,
"Kim, Dr.",Ito,kim@example.test,+1 202 555 0103,
Bad,Row,not-an-email,,
```

Expected: Maya, Sam and Kim ready by email. Jo has no email. "not-an-email" needs a fix. Messages: "We didn't use the Phone 1 - Value column. Imported people get email." and "We didn't use: Notes".

Sample iPhone file. One file, several cards:

```text
BEGIN:VCARD
VERSION:3.0
N:Lee;Maya;;;
FN:Maya Lee
EMAIL;type=INTERNET;type=HOME;type=pref:maya@example.test
TEL;type=CELL;type=VOICE;type=pref:(202) 555-0101
END:VCARD
BEGIN:VCARD
VERSION:3.0
N:;Mom;;;
FN:Mom
TEL;type=CELL;type=VOICE;type=pref:(202) 555-0110
END:VCARD
```

Expected: Maya by email with "Maya" on the card. Mom is listed as having no email, with "Add details". Typing her number there makes Text available. This sample is written by hand, so also test with a file from a real phone.

## 11. Out of scope

RSVP, personal invitation links, households and reminders (ISSUE-212). Repeating or scheduled sends. Contact groups. Texts to imported contacts. Different bulk discounts for different customers. Contacts from Outlook, Yahoo or iCloud sign-in. Texts outside the US. Holding or moving gift money.

Docs to update as each task ships: `PRODUCT.md`, `DATA_MODEL.md`, `SECURITY_PAYMENT.md`, `PRODUCT_CHECKOUT.md`, `DIRECT_CARD_SMS_SETUP.md`, `MVP_ACCEPTANCE.md`, `planning/backlog.json`, and new ADRs. The highest ADR number in use is 0038.

## 12. Sources

Checked 29 December 2026.

- Stripe Checkout line-item limits: https://docs.stripe.com/api/checkout/sessions/create.md
- Resend limits: https://resend.com/docs/knowledge-base/account-quotas-and-limits and https://resend.com/docs/knowledge-base/resend-sending-limits
- Resend batch sending: https://resend.com/docs/dashboard/emails/batch-sending
- Contact Picker API: https://developer.chrome.com/docs/capabilities/web-apis/contact-picker and support table https://caniuse.com/wf-contact-picker
- iPhone contact picker switched off by default, through iOS 27.2: https://caniuse.com/wf-contact-picker
- iPhone Duo page sizes, from WebKit's Safari 27.1 post: https://webkit.org/blog/18486/webkit-features-for-safari-27-1/ and https://viewport.al/guides/iphone-duo-viewport-size
- iPhone export steps: https://support.apple.com/en-ie/guide/iphone/export-contacts-iph075ddebf2/ios
- Twilio toll-free guide, consumer-initiated messaging: https://help.twilio.com/articles/13264118705051
- Twilio regular-number (10DLC) guide: https://help.twilio.com/articles/11847054539547
- Twilio short-code rules: https://www.twilio.com/en-us/guidelines/us/short-code
- Twilio messaging policy: https://www.twilio.com/en-us/legal/messaging-policy
- Twilio Acceptable Use Policy: https://www.twilio.com/en-us/legal/aup
- Resend acceptable use: https://resend.com/legal/acceptable-use
- Resend warm-up table: https://resend.com/guides/email/deliverability/warm-up
- Gmail sender rules: https://support.google.com/a/answer/81126
- Google sensitive scopes: https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification
- Google 100-user cap: https://support.google.com/cloud/answer/13463817?hl=en and https://support.google.com/cloud/answer/7454865?hl=en_
- People API: https://developers.google.com/people/api/rest/v1/people.connections/list
- Paperless Post recipients: https://paperlesspost.zendesk.com/hc/en-us/articles/4408180453403
- Greenvelope import: https://support.greenvelope.com/hc/en-us/articles/360023614153
- Punchbowl recipients: https://help.punchbowl.com/article/67-what-are-the-options-for-building-my-digital-card-recipient-list
- TCPA damages and October 2026 FCC order: https://www.lw.com/en/insights/FCC-revamps-rules-on-consent-to-calls-and-texts-under-the-TCPA
- Text price of $0.0083 per segment: recorded in ADR 0034 on `develop`. Check Twilio's current price before budgeting.

## Production activation, 30 December 2026

The owner confirmed Twilio coverage for event invitations and save-the-dates and requested group card delivery. Each recipient gets a private message. Imported phone numbers remain excluded. Keep separate text consent, US number validation, STOP suppression, signed callbacks, quiet hours for events and segment limits. The confirmation does not cover reminders or marketing.

## Quantity-first card purchase · December 30, 2026

See [ADR 0046](../adr/0046-quantity-first.md). New card gallery orders can reserve a quantity before personalization. Verify that payment alone sends nothing and that only the current buyer session can authorize the complete allocation once. After verifying the checkout email, a buyer can move an unfinished order to a new session. An operator can refund the full unused purchase before delivery authorization. Existing mixed carts retain their reviewed checkout.

### Corporate batches · ADR 0047

The proposed all-units rates are $2.99 for 1–24, $2.19 for 25–249, $1.69 for 250–999 and $1.19 for 1,000+. A separate admin switch enables the Team price. Take orders only up to the lesser of 100 and available email capacity. When the Team switch is off, quote batches from 25. Always quote annual plans. The standalone CSV estimate counts valid unique emails locally. Use the existing checked import after purchase. Confirm the exact purchased count, one email per person, before send. Scheduling controls the earliest release and never guarantees arrival.
