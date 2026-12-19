# ADR 0033. Keepsake story and print exports

**Status** Proposed for owner approval under Round 21 ISSUE-211.

Keep the existing $15, $30 and $79 tiers. A host can create and edit a private narrative draft from eligible cards, then explicitly publish a revision. Reuse current event ownership, book entitlement, eligible membership and revocation boundaries. Store encrypted story revisions by event and source snapshot. A shared link resolves through a revocable, unguessable capability to one approved revision.

Approve provider data handling and retention before turning on processing. Send the minimum fields approved by the owner. Exclude contact details, payment information and photos. Narration can reference quotes by card ID and offsets. The server validates membership, ranges and bounds and inserts the exact original passage. Regeneration remains bounded to three requests per section. Store usage counters and failure codes without guest text in logs.

Export a separate cover and interior at 8 × 8 in with 0.125 in bleed. Verify embedded fonts and placed artwork at 300 dpi. Include cross-event, snapshot invalidation and publication tests as well as exact quote comparisons.
