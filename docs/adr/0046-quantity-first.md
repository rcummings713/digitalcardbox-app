# ADR 0046 · Buy a quantity before personalization

Owner direction, December 30, 2026. Local implementation for review.

For new card gallery selections with bulk cart enabled, take payment for 1–100 cards before collecting recipients. Keep the existing reviewed checkout for carts with recipients or invitations. This extends ADR 0041 and changes the order of operations described in #194 and #197 for the new path only.

A purchase has a buyer, quantity, frozen price, promotion reservation and accepted terms. The purchase-only consent record carries no delivery permissions. An empty send_authorized_at means no authorization. Provider confirmation reopens the cart under its existing session and increments the revision. No recipient drafts or delivery jobs exist yet.

An explicit Send requires the same session, paid entitlement, original buyer, current cart revision, exact allocation and current permissions. Recheck recipients, suppression, artwork, gift review and delivery limits. A conditional update records authorization once. Insert the paid items and queue deliveries and one receipt in the same transaction. A replay cannot queue more jobs. External gifts remain separate and unverified.

The initial version requires one complete batch within the same browser session. Before public rollout, resolve recovery for lost or expired sessions and support refunds for unused purchases before recipient items exist. Do not treat the purchase as a transferable balance.
