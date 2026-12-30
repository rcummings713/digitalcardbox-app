# 0042. Private address books

Accepted for DEV review.

Each account controls its contacts. A contact is copied at selection after checking account and address. A saved number carries its original entry method. Imports discard phones. Suppression is checked again at send time. Delivery history survives address book edits.

Use one encrypted record per contact, a unique email digest per owner, a revision for conflicting edits and a separate request ledger for retries. Account removal cascades to both tables. The event guest list stays with its event.
