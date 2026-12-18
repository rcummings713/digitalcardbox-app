# ADR 0035. Host-controlled keepsake visibility

**Status** Proposed for owner approval under Round 21 ISSUE-210 item 7.

The Card Vault already separates host moderation from recorded guest choices. A host can hide and restore a card under the existing eligibility rules. The proposed product policy makes the host’s selection authoritative for new cards and uses an event-level default of Included. Existing cards recorded as private must remain private unless a later, separately approved policy permits that disclosure.

Add event-scoped `keepsake_visibility` and an event default. Backfill included only from recorded positive consent on visible cards. Map negative, missing or withdrawn consent and hidden cards to host-only. Retain consent history. Keep the original fields during a reversible rollout and record whether a private classification protects a historical guest choice. Recompute book projections and revoke stale snapshot links before enabling the new read path. Test the backfill on both adapters, access across events, bulk changes, withdrawn consent, private exports and rollback.

Approval covers the meaning of legacy privacy, host defaults, the disclosure at contribution time and the exact migration. This proposal introduces no database or guest-form changes.
