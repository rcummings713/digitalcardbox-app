# 0044. Invitations with a card order

Accepted for DEV review.

The cart stores an encrypted event batch, keyed to the host. A host authorizes the guest list and channels while reviewing the design. Adding a batch requires the account and sender sessions. Editing a batch means returning to the event. Cart responses contain only its kind and count.

For a free cart the host confirms the send without starting a payment. For paid carts the same invitation validation runs inside the checkout transaction. That reserves the daily quota and snapshots the selected revision, public link, exact recipients and approved wording. A payment callback releases the approved batch once. It has no host privileges. A closed or paused event or replaced guest link cancels the invitation portion independently and is reported on the receipt. Cancellation releases the daily reservation. The normal delivery queue rechecks suppression before sending.

Only personal cards contribute to price, discounts and payment quantity. The money for an external gift never enters the order.
