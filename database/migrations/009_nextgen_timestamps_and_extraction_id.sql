-- Migration 009: NextGen Timestamps and Extraction ID
-- Purpose: Stores verbatim NextGen create/modify timestamps and extraction batch IDs
--          so Keith's SP can perform per-record change detection and scoped results queries.
-- Author: Xpio Health LLC
-- Date: 2026-02-25
-- Spec: docs/SRE_CHANGE_SPEC_FOR_THAD.md (Sections 1.1–1.4)

-- ── 1.1 Add timestamp columns to patients ──

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'patients' AND column_name = 'ng_create_timestamp') THEN
        ALTER TABLE patients
            ADD COLUMN ng_create_timestamp TIMESTAMPTZ NULL,
            ADD COLUMN ng_modify_timestamp TIMESTAMPTZ NULL;

        COMMENT ON COLUMN patients.ng_create_timestamp IS
            'Verbatim create_timestamp from NextGen source record. Immutable after first push.
             Used by the NextGen SP to detect records the SRE has never received.';

        COMMENT ON COLUMN patients.ng_modify_timestamp IS
            'Verbatim modify_timestamp from NextGen source record (NULL until first NextGen edit).
             Used by the NextGen SP to detect records that have changed since last push.';

        RAISE NOTICE 'Added ng_create_timestamp and ng_modify_timestamp to patients.';
    ELSE
        RAISE NOTICE 'patients already has ng_create_timestamp — skipping.';
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_patients_ng_modify_timestamp
    ON patients (ng_modify_timestamp)
    WHERE ng_modify_timestamp IS NOT NULL;

-- ── 1.2 Add timestamp columns to patient_visits ──

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'patient_visits' AND column_name = 'ng_create_timestamp') THEN
        ALTER TABLE patient_visits
            ADD COLUMN ng_create_timestamp TIMESTAMPTZ NULL,
            ADD COLUMN ng_modify_timestamp TIMESTAMPTZ NULL;

        COMMENT ON COLUMN patient_visits.ng_create_timestamp IS
            'Verbatim create_timestamp from NextGen visit record. Immutable after first push.';

        COMMENT ON COLUMN patient_visits.ng_modify_timestamp IS
            'Verbatim modify_timestamp from NextGen visit record.
             NULL until the NextGen visit record is first edited after initial creation.';

        RAISE NOTICE 'Added ng_create_timestamp and ng_modify_timestamp to patient_visits.';
    ELSE
        RAISE NOTICE 'patient_visits already has ng_create_timestamp — skipping.';
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_patient_visits_ng_modify_timestamp
    ON patient_visits (ng_modify_timestamp)
    WHERE ng_modify_timestamp IS NOT NULL;

-- ── 1.3 Add extraction_id to patient_visits ──

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'patient_visits' AND column_name = 'extraction_id') THEN
        ALTER TABLE patient_visits ADD COLUMN extraction_id TEXT NULL;

        COMMENT ON COLUMN patient_visits.extraction_id IS
            'Opaque run ID assigned by the NextGen SP for the push batch in which this visit
             record was submitted. Format: {agency_code}-{YYYYMMDD}-{HHmmss} (e.g. 23A-20260224-080012).
             Used by the results query SP to scope lookups to a single batch rather than all-time.
             NULL for records pushed before this column was added.';

        RAISE NOTICE 'Added extraction_id to patient_visits.';
    ELSE
        RAISE NOTICE 'patient_visits already has extraction_id — skipping.';
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_patient_visits_extraction_id
    ON patient_visits (extraction_id)
    WHERE extraction_id IS NOT NULL;
