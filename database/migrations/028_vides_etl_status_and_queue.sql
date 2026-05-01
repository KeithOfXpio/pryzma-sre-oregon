/* Migration 028 — VIDES ETL Status Rename and Queue Table
   Date:   2026-05-01
   Author: Pryzma SRE Team

   Implements the canonical two-dimension ETL/queue model for the VIDES path
   as documented in docs/memory/design_etl_queue_and_status.md.

   Changes:
     1. Rename status value 'pending' → 'unprocessed' on all three VIDES
        assessment tables (the ETL initial state; not the hold/release concept).
     2. Change column DEFAULT from 'pending' to 'unprocessed' on all three tables.
     3. Create vides_queue table per canonical queue schema (Section 3 of design doc).

   Why:
     'pending' was conflating two distinct concepts — the ETL state of a new
     unprocessed record, and the "awaiting release" hold queue concept. The
     canonical vocabulary separates these:
       - 'unprocessed'  = ingested, not yet touched by pipeline  (ETL state, assessment table)
       - 'queued'       = pre-flight passed, in hold queue        (queue state, vides_queue table)
     'pending' is retired from all SRE vocabulary layers.

   Run-once safe: UPDATE affects only rows currently at 'pending'.
   The DEFAULT change affects future INSERTs only.
*/


/* ─────────────────────────────────────────────────────────────────────────────
   Step 1 — Rename 'pending' → 'unprocessed' in existing rows
   ───────────────────────────────────────────────────────────────────────────── */

UPDATE vides_adult_assessments
SET    status     = 'unprocessed',
       updated_at = NOW()
WHERE  status = 'pending';

UPDATE vides_child_assessments
SET    status     = 'unprocessed',
       updated_at = NOW()
WHERE  status = 'pending';

UPDATE vides_infant_assessments
SET    status     = 'unprocessed',
       updated_at = NOW()
WHERE  status = 'pending';


/* ─────────────────────────────────────────────────────────────────────────────
   Step 2 — Change column DEFAULT from 'pending' to 'unprocessed'
   ───────────────────────────────────────────────────────────────────────────── */

ALTER TABLE vides_adult_assessments
  ALTER COLUMN status SET DEFAULT 'unprocessed';

ALTER TABLE vides_child_assessments
  ALTER COLUMN status SET DEFAULT 'unprocessed';

ALTER TABLE vides_infant_assessments
  ALTER COLUMN status SET DEFAULT 'unprocessed';


/* ─────────────────────────────────────────────────────────────────────────────
   Step 3 — Create vides_queue table (canonical queue schema)
   ─────────────────────────────────────────────────────────────────────────────
   Carries release authorization and error state for VIDES assessments
   independently of the assessment's ETL status.

   Queue eligibility — a record is eligible for the next submission batch when:
     1. error_count = 0
     2. hold_until IS NULL  OR  hold_until <= NOW()
     3. released_at IS NOT NULL  OR  no mandatory hold configured for customer

   A record is trapped (cannot leave queue) when error_count > 0,
   regardless of hold state.

   assessment_table   TEXT — discriminator: 'adult' | 'child' | 'infant'
   assessment_id      INTEGER — FK to the specific assessment row; not a
                                FK constraint because it spans three tables
*/

CREATE TABLE IF NOT EXISTS vides_queue (
    vides_queue_id      SERIAL PRIMARY KEY,
    assessment_table    TEXT        NOT NULL,                         /* 'adult' | 'child' | 'infant' */
    assessment_id       INTEGER     NOT NULL,                         /* row id in the named assessment table */
    customer_id         INTEGER     NOT NULL REFERENCES customers(id),

    /* Hold management
       hold_until NULL  = no hold; eligible for next scheduled batch
       hold_until set   = held until timestamp; auto-released when expired or staff releases early */
    hold_until          TIMESTAMPTZ,
    released_at         TIMESTAMPTZ,
    released_by         VARCHAR(50),                                  /* staff ID or 'auto' for scheduled release */

    /* Error / reconciliation state
       error_count 0    = clean; eligible for batch (subject to hold)
       error_count > 0  = trapped; pre-flight reconciliation must clear before batch eligibility */
    error_count         INTEGER     NOT NULL DEFAULT 0,
    error_details       JSONB,                                        /* current validation errors from last pre-flight run */
    last_preflight_at   TIMESTAMPTZ,

    /* Notification deduplication
       Prevents NextGen task spam on every pre-flight cycle for the same standing error */
    notified_at         TIMESTAMPTZ,
    notification_type   VARCHAR(50),                                  /* 'task' | 'email' | etc. */

    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_vides_queue_assessment UNIQUE (assessment_table, assessment_id)
);

CREATE INDEX IF NOT EXISTS idx_vides_queue_customer
    ON vides_queue (customer_id);

CREATE INDEX IF NOT EXISTS idx_vides_queue_eligible
    ON vides_queue (customer_id)
    WHERE error_count = 0 AND released_at IS NOT NULL;

COMMENT ON TABLE vides_queue IS
    'Hold queue for VIDES assessments. Carries release authorization and error state independently of the assessment ETL status. An assessment enters this table when pre-flight passes (status=queued on assessment table). See docs/memory/design_etl_queue_and_status.md.';

COMMENT ON COLUMN vides_queue.assessment_table IS
    'Discriminator for which physical table the assessment row lives in: adult | child | infant';

COMMENT ON COLUMN vides_queue.assessment_id IS
    'Primary key of the row in the named assessment table. Not a FK constraint because it spans three tables.';

COMMENT ON COLUMN vides_queue.hold_until IS
    'NULL = no hold, eligible for next scheduled batch. Set = held until this timestamp.';

COMMENT ON COLUMN vides_queue.error_count IS
    '0 = clean, eligible for batch (subject to hold). >0 = trapped, pre-flight must clear before eligibility.';

COMMENT ON COLUMN vides_queue.error_details IS
    'Current validation errors from the most recent pre-flight run. NULL when error_count = 0.';

COMMENT ON COLUMN vides_queue.notified_at IS
    'Timestamp of last outbound notification (NextGen task, email). Prevents spam on repeated pre-flight cycles for the same standing error.';
