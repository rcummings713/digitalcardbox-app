# ADR 0047 · Corporate digital cards

December 31, 2026. UAT pilot under the existing bulk cart switch. Extends ADR 0046.

The company page starts with published designs and a price estimate. A company order uses its own empty cart, one buyer and email only. It retains the prepaid purchase and explicit send boundaries. Buyers can provide their company name, a small logo and a private cost center. Reuse personalized designs and the existing import and consent checks after checkout.

Use the December 31 proposal's rate for every card in a batch. Moving from 24 to 25 decreases the total by $17.01. The other thresholds also reduce totals. The Team rate needs a separate administrator decision in each environment. A rate never changes an existing payment or a personal discount. The server rechecks the quantity, available sending capacity and rate before checkout. It uses the better of the rate and a qualifying promotion.

Self-service stays within the existing per-order limit and available email allowance. There is no capacity reservation. Recheck delivery restrictions at send and dispatch. Scheduling sets an earliest release in UTC within 90 days. Hold the private card until then. Suppression, limits and provider delays may postpone delivery. Record a read receipt only when a recipient asks to share it. Report queue and provider states separately from read receipts. A link visit proves no payment or gift claim.

Annual credits, larger volumes and custom services require a quote. The estimate uses a per-card 10% annual reduction rounded to cents. A quote creates one encrypted inquiry with consent to follow up. It cannot create credits, a payment, an identity integration or a send job. The administrator reviews requests in the bulk discount area. A new customer agreement, capacity review and implementation are needed before enabling these services.
