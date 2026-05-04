/* Migration 031 — VIDES batch eligibility indexes and 'batched' status documentation
   Date:   2026-05-04
   Author: Pryzma SRE Team

   Supports the Generate Batch feature on the VIDES Batches page
   (POST /api/vides/batches).

   Changes:
     1. Add partial indexes on each assessment table for efficient batch-eligibility
        queries (WHERE status = 'queued'). The Generate Batch POST joins
        vides_queue (released_at IS NOT NULL, error_count = 0) to each
        assessment table on this condition.

     2. Update COMMENT on the status column of all three assessment tables to
        document 'batched' as a formal lifecycle state.

   Assessment status lifecycle (formalized here):
     unprocessed → queued → batched → submitted
                                ↑
                           queued  (rollback path — SFTP failure reverts to queued)

     unprocessed  Ingest default. Set by Mirth → SRE ingest (or seed).
     queued       Pre-flight passed. Record is in vides_queue, eligible for release.
     batched      Locked into a specific vides_batches row. SFTP upload in progress.
                  Guard against double-batching — Generate Batch skips these.
     submitted    SFTP upload confirmed. Awaiting WaMS response file.

   No structural change to the status column is needed (VARCHAR, no CHECK constraint).
*/


/* ─────────────────────────────────────────────────────────────────────────────
   Step 1 — Partial indexes for batch-eligibility queries
   ───────────────────────────────────────────────────────────────────────────── */

CREATE INDEX IF NOT EXISTS idx_vides_adult_queued
    ON vides_adult_assessments (customer_id)
    WHERE status = 'queued';

CREATE INDEX IF NOT EXISTS idx_vides_child_queued
    ON vides_child_assessments (customer_id)
    WHERE status = 'queued';

CREATE INDEX IF NOT EXISTS idx_vides_infant_queued
    ON vides_infant_assessments (customer_id)
    WHERE status = 'queued';


/* ─────────────────────────────────────────────────────────────────────────────
   Step 2 — Update status column COMMENTs to document the full lifecycle
   ───────────────────────────────────────────────────────────────────────────── */

COMMENT ON COLUMN vides_adult_assessments.status IS
    'ETL + submission lifecycle: unprocessed → queued → batched → submitted. '
    'Rollback: batched → queued on SFTP failure. '
    'unprocessed = ingested, not yet in preflight. '
    'queued = preflight passed, in vides_queue hold. '
    'batched = locked to a vides_batches row, SFTP upload in progress. '
    'submitted = SFTP confirmed, awaiting WaMS response.';

COMMENT ON COLUMN vides_child_assessments.status IS
    'ETL + submission lifecycle: unprocessed → queued → batched → submitted. '
    'See vides_adult_assessments.status for full description.';

COMMENT ON COLUMN vides_infant_assessments.status IS
    'ETL + submission lifecycle: unprocessed → queued → batched → submitted. '
    'See vides_adult_assessments.status for full description.';
