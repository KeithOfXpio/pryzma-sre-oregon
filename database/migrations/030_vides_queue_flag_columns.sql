/* Migration 030 — Extract flag state from vides_queue JSONB into dedicated columns
   Date:   2026-05-04

   Implements the canonical queue state management design
   (docs/memory/design_queue_state_management.md):

   Flag state is event-driven — set by a discrete staff action. It must live in
   dedicated typed columns, not inside the error_details JSONB. JSONB is for
   preflight error payloads only.

   Changes:
     1. Add flag_reason TEXT, flagged_by VARCHAR(50), flagged_at TIMESTAMPTZ
        to vides_queue.
     2. Migrate any existing flag data out of error_details JSONB into the
        new columns (safe — only touches rows that actually have flag data).
     3. Strip the flag keys from error_details so it contains only preflight
        error payloads going forward.
     4. Add a partial index on flag_reason for efficient flagged-record queries.

   Run-once safe: the UPDATE WHERE clause is idempotent.
*/


/* Step 1 — Add dedicated flag columns */

ALTER TABLE vides_queue
    ADD COLUMN IF NOT EXISTS flag_reason  TEXT,
    ADD COLUMN IF NOT EXISTS flagged_by   VARCHAR(50),
    ADD COLUMN IF NOT EXISTS flagged_at   TIMESTAMPTZ;


/* Step 2 + 3 — Migrate existing flag data out of JSONB, strip flag keys */

UPDATE vides_queue
SET    flag_reason    = error_details->>'flag_reason',
       flagged_by     = error_details->>'flagged_by',
       flagged_at     = (error_details->>'flagged_at')::TIMESTAMPTZ,
       error_details  = error_details - 'flag_reason' - 'flagged_by' - 'flagged_at',
       updated_at     = NOW()
WHERE  error_details ? 'flag_reason';


/* Step 4 — Partial index: only flagged rows need to be found quickly */

CREATE INDEX IF NOT EXISTS idx_vides_queue_flagged
    ON vides_queue (flag_reason)
    WHERE flag_reason IS NOT NULL;


COMMENT ON COLUMN vides_queue.flag_reason IS
    'Staff-set review flag. NULL = not flagged. Extracted from error_details JSONB '
    'in migration 030 — JSONB is for preflight error payloads only.';

COMMENT ON COLUMN vides_queue.flagged_by IS
    'Staff identifier who set the flag.';

COMMENT ON COLUMN vides_queue.flagged_at IS
    'Timestamp when the flag was set.';
