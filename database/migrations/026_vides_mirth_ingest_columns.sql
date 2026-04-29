-- ============================================================================
-- Migration 026: VIDES Mirth Ingest Tracking Columns
-- ============================================================================
--
-- Version  Date        Author          Change
-- -------  ----------  --------------  ----------------------------------------
-- 1.0      2026-04-28  Keith Clark   Initial — add ingest tracking columns to
--                                      vides_adult_assessments and
--                                      vides_child_assessments in support of the
--                                      NextGen → Mirth → SRE ingest pipeline.
--
-- Context:
--   The SQL SP on NextGen SQL Server (pryzma_stage_vides) only stages VIDES
--   records where patient_encounters.locked_by IS NOT NULL. Lock = e-signature
--   = immutable in NextGen. These columns capture the lock state at ingest time
--   for audit purposes and flag the anomalous case where a locked record's
--   modify_timestamp changes after the SRE has already received it.
--
--   modified_after_submission drives an "EHR Lock Violation" badge on the
--   VIDES Pending page. Assessment data is never overwritten when this flag
--   is set — the violation payload is discarded, the flag is the record.
-- ============================================================================


-- ─────────────────────────────────────────────────────────────────────────────
-- vides_adult_assessments
-- ─────────────────────────────────────────────────────────────────────────────

ALTER TABLE vides_adult_assessments
    ADD COLUMN ng_encounter_locked_by      INTEGER,
    ADD COLUMN ng_encounter_lock_timestamp TIMESTAMPTZ,
    ADD COLUMN modified_after_submission   BOOLEAN      NOT NULL DEFAULT FALSE,
    ADD COLUMN ng_modify_ts_detected       TIMESTAMPTZ,
    ADD COLUMN modification_detected_at    TIMESTAMPTZ,
    ADD COLUMN ingest_change_type          VARCHAR(10);

COMMENT ON COLUMN vides_adult_assessments.ng_encounter_locked_by IS
    'patient_encounters.locked_by captured at Mirth ingest time. Evidentiary only — '
    'never updated after the initial insert. Confirms the assessment was e-signed '
    'before the SP staged it.';

COMMENT ON COLUMN vides_adult_assessments.ng_encounter_lock_timestamp IS
    'patient_encounters.lock_timestamp captured at Mirth ingest time. Evidentiary only.';

COMMENT ON COLUMN vides_adult_assessments.modified_after_submission IS
    'Set TRUE when the SP detects a changed modify_timestamp on a record that is '
    'already in the SRE. Because NextGen locks are permanent, any post-lock '
    'modification is a direct database-level write that bypassed EHR application '
    'controls. The assessment data is NOT overwritten when this flag is set.';

COMMENT ON COLUMN vides_adult_assessments.ng_modify_ts_detected IS
    'The modify_timestamp value received from NextGen that triggered the lock '
    'violation flag. Used to quantify how far the submitted record has diverged '
    'from the current NextGen state.';

COMMENT ON COLUMN vides_adult_assessments.modification_detected_at IS
    'SRE wall-clock time when the violation payload arrived from Mirth.';

COMMENT ON COLUMN vides_adult_assessments.ingest_change_type IS
    'Forwarded from pryzma_vides_staging.change_type. Distinguishes records that '
    'arrived as genuinely new (''new'') from those that triggered the anomaly '
    'detector (''violation'').';

-- Partial index: the Pending page badge query only needs to scan flagged rows
CREATE INDEX idx_vides_adult_modified_flag
    ON vides_adult_assessments (modified_after_submission)
    WHERE modified_after_submission = TRUE;


-- ─────────────────────────────────────────────────────────────────────────────
-- vides_child_assessments — identical columns and intent as adult
-- ─────────────────────────────────────────────────────────────────────────────

ALTER TABLE vides_child_assessments
    ADD COLUMN ng_encounter_locked_by      INTEGER,
    ADD COLUMN ng_encounter_lock_timestamp TIMESTAMPTZ,
    ADD COLUMN modified_after_submission   BOOLEAN      NOT NULL DEFAULT FALSE,
    ADD COLUMN ng_modify_ts_detected       TIMESTAMPTZ,
    ADD COLUMN modification_detected_at    TIMESTAMPTZ,
    ADD COLUMN ingest_change_type          VARCHAR(10);

COMMENT ON COLUMN vides_child_assessments.ng_encounter_locked_by IS
    'patient_encounters.locked_by captured at Mirth ingest time. Evidentiary only.';

COMMENT ON COLUMN vides_child_assessments.ng_encounter_lock_timestamp IS
    'patient_encounters.lock_timestamp captured at Mirth ingest time. Evidentiary only.';

COMMENT ON COLUMN vides_child_assessments.modified_after_submission IS
    'EHR Lock Violation flag. See vides_adult_assessments.modified_after_submission '
    'for full description. Identical behavior for child assessments.';

COMMENT ON COLUMN vides_child_assessments.ng_modify_ts_detected IS
    'The modify_timestamp from NextGen that triggered the lock violation flag.';

COMMENT ON COLUMN vides_child_assessments.modification_detected_at IS
    'SRE wall-clock time when the violation payload arrived from Mirth.';

COMMENT ON COLUMN vides_child_assessments.ingest_change_type IS
    'Forwarded from pryzma_vides_staging.change_type: ''new'' or ''violation''.';

CREATE INDEX idx_vides_child_modified_flag
    ON vides_child_assessments (modified_after_submission)
    WHERE modified_after_submission = TRUE;
