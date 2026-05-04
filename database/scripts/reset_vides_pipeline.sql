/* reset_vides_pipeline.sql
   Purpose : Full VIDES pipeline reset — clears all operational pipeline state
             and restores assessment records to 'unprocessed' so the next
             "Run Pre-flight" and "Run VIDES Pipeline" start from a clean slate.

   When to use:
     - Before a demo or test run when previous runs have advanced records
       through the pipeline and you need assessments visible again.
     - After a bad pipeline run that left queue/batch state inconsistent.
     - Never run on a live production instance that is actively processing
       real submissions — this permanently deletes batch and queue history.

   What this script does:
     1. Deletes all vides_queue rows              (hold/release/flag state)
     2. Deletes all vides_preflight_batches rows  (cascades to vides_preflight_errors)
     3. Deletes all vides_preflight_runs rows     (deprecated duplicate — safe to clear)
     4. Deletes all vides_batches rows            (submission batch history)
     5. Resets vides_adult/child/infant_assessments to status = 'unprocessed'
        and clears all submission tracking columns (batch_id, submitted_at,
        response_code, response_message, response_at).

   What this script does NOT touch:
     - patients, insurances, diagnoses  (patient demographics — the real data)
     - customers, state_agencies        (configuration — owned by admin seed)
     - validation_rules, agency_code_*  (reference data — owned by admin seed)
     - Any ADT HL7 tables               (entirely separate pipeline)
     - nextgen_tasks, nextgen_users     (EHR integration tables)
     - ai_audit_log                     (compliance audit trail — never purge)

   FK cascade map (delete order matters):
     vides_preflight_batches → vides_preflight_errors  (ON DELETE CASCADE)
     vides_queue             → (no dependents)
     vides_preflight_runs    → (no dependents)
     vides_batches           → (assessment batch_id has no FK constraint)

   DBeaver note: run as a single script (Ctrl+Alt+Enter to execute all).
   No -- line comments are used in this file to avoid DBeaver splitter issues.
*/

BEGIN;

/* ── Step 1: Clear the queue ──────────────────────────────────────────────── */

DELETE FROM vides_queue;

/* ── Step 2: Clear preflight batch history (cascades to preflight errors) ─── */

DELETE FROM vides_preflight_batches;

/* ── Step 3: Clear deprecated preflight runs duplicate ───────────────────── */

DELETE FROM vides_preflight_runs;

/* ── Step 4: Clear submission batch history ──────────────────────────────── */

DELETE FROM vides_batches;

/* ── Step 5: Reset assessment records to unprocessed ─────────────────────── */
/*    Clears all Pryzma submission-tracking columns appended to each table.    */
/*    Patient/assessment content columns are untouched.                        */

UPDATE vides_adult_assessments
SET    status           = 'unprocessed',
       batch_id         = NULL,
       submitted_at     = NULL,
       response_code    = NULL,
       response_message = NULL,
       response_at      = NULL,
       updated_at       = NOW();

UPDATE vides_child_assessments
SET    status           = 'unprocessed',
       batch_id         = NULL,
       submitted_at     = NULL,
       response_code    = NULL,
       response_message = NULL,
       response_at      = NULL,
       updated_at       = NOW();

UPDATE vides_infant_assessments
SET    status           = 'unprocessed',
       batch_id         = NULL,
       submitted_at     = NULL,
       response_code    = NULL,
       response_message = NULL,
       response_at      = NULL,
       updated_at       = NOW();

COMMIT;

/* ── Verification: confirm pipeline state after reset ─────────────────────── */
/*    Run this SELECT block separately after commit to verify results.          */

SELECT 'vides_adult_assessments'  AS assessment_table,
       status,
       COUNT(*)                   AS row_count
FROM   vides_adult_assessments
GROUP  BY status

UNION ALL

SELECT 'vides_child_assessments'  AS assessment_table,
       status,
       COUNT(*)                   AS row_count
FROM   vides_child_assessments
GROUP  BY status

UNION ALL

SELECT 'vides_infant_assessments' AS assessment_table,
       status,
       COUNT(*)                   AS row_count
FROM   vides_infant_assessments
GROUP  BY status

ORDER  BY assessment_table,
          status;


SELECT 'vides_queue'             AS pipeline_table, COUNT(*) AS remaining_rows FROM vides_queue
UNION ALL
SELECT 'vides_preflight_batches' AS pipeline_table, COUNT(*) AS remaining_rows FROM vides_preflight_batches
UNION ALL
SELECT 'vides_preflight_errors'  AS pipeline_table, COUNT(*) AS remaining_rows FROM vides_preflight_errors
UNION ALL
SELECT 'vides_preflight_runs'    AS pipeline_table, COUNT(*) AS remaining_rows FROM vides_preflight_runs
UNION ALL
SELECT 'vides_batches'           AS pipeline_table, COUNT(*) AS remaining_rows FROM vides_batches
ORDER  BY pipeline_table;
