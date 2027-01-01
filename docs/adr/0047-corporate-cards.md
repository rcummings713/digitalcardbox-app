# ADR 0047 · Corporate digital cards

January 1, 2027 revision. UAT pilot under the existing bulk cart switch. Extends ADR 0046.

The company page starts with quantity, a default editable design, work email and the order total. A company order uses its own empty cart, one buyer and email only. It retains the prepaid purchase and explicit send boundaries. Buyers can provide their company name, a small logo and a private cost center. Reuse personalized designs and the existing import and consent checks after checkout.

Use the December 31 proposal's rate for every card in a batch. Moving from 24 to 25 decreases the total by $17.01. The other thresholds also reduce totals. The volume rate needs a separate administrator decision in each environment. A rate never changes an existing payment or a personal discount. The server checks the quantity, delivery configuration and rate before checkout. It uses the better of the rate and a qualifying promotion.

With company pricing enabled, checkout accepts 1–5,000 prepaid cards. Personal orders retain the 100-card limit. Available email allowance affects delivery timing. There is no capacity reservation. Recheck delivery restrictions at send and dispatch. Scheduling sets an earliest release in UTC within 90 days. Hold the private card until then. Suppression, limits and provider delays may postpone delivery. Record a read receipt only when a recipient asks to share it. Report queue and provider states separately from read receipts. A link visit proves no payment or gift claim.

Annual plans and custom billing require an inquiry. The estimate uses a per-card 10% annual reduction rounded to cents. A quote creates one encrypted inquiry with consent to follow up. It cannot create credits, a payment, an identity integration or a send job. The administrator reviews requests in the bulk discount area. A new customer agreement, capacity review and implementation are needed before enabling these services.

A paid buyer may change the sender name for the whole order until send authorization. Store this label in the encrypted campaign. A change invalidates the prior review and preserves the verified buyer, receipt and company branding.

Payment queues one buyer receipt and no recipient delivery. The buyer can save a payment receipt as PDF, return with a verified email, import CSV or a plain first worksheet from an XLSX file, paste addresses, or share a revocable signup link. Signup requires a verified email and consent. Each signup occupies one available place on the single-design order. Changing the guest list invalidates a stale buyer review. Only the buyer may authorize delivery after assigning the purchased quantity. The order has no automatic expiration. The application does not issue tax invoices or settle bank transfers.
