-- Migration 008: Fix ZBB columns to match DBHDS V2.1 spec (2026-02-02)
--
-- Problem: Migration 004 added generic clinical screening columns (screener_name,
-- presenting_problem, mental_health_history, etc.) that do NOT match the actual
-- DBHDS V2.1 spec. The initial schema-postgres.sql had the correct columns.
--
-- This migration:
-- 1. Drops the wrong columns from migration 004
-- 2. Ensures the correct V2.1 spec columns exist
-- 3. Adds new lookup tables: lkpECO, lkpDisposition, lkpSymptoms

-- Step 1: Drop wrong columns from migration 004
-- (IF EXISTS prevents errors if they were never created on this DB)
ALTER TABLE zaa_segments DROP COLUMN IF EXISTS zbb_screening_status;
ALTER TABLE zaa_segments DROP COLUMN IF EXISTS zbb_screener_name;
ALTER TABLE zaa_segments DROP COLUMN IF EXISTS zbb_screener_credentials;
ALTER TABLE zaa_segments DROP COLUMN IF EXISTS zbb_presenting_problem;
ALTER TABLE zaa_segments DROP COLUMN IF EXISTS zbb_mental_health_history;
ALTER TABLE zaa_segments DROP COLUMN IF EXISTS zbb_substance_use_history;
ALTER TABLE zaa_segments DROP COLUMN IF EXISTS zbb_medical_conditions;
ALTER TABLE zaa_segments DROP COLUMN IF EXISTS zbb_current_medications;
ALTER TABLE zaa_segments DROP COLUMN IF EXISTS zbb_risk_assessment;
ALTER TABLE zaa_segments DROP COLUMN IF EXISTS zbb_risk_factors;
ALTER TABLE zaa_segments DROP COLUMN IF EXISTS zbb_protective_factors;
ALTER TABLE zaa_segments DROP COLUMN IF EXISTS zbb_recommended_level;
ALTER TABLE zaa_segments DROP COLUMN IF EXISTS zbb_recommended_services;

-- Drop the wrong index too
DROP INDEX IF EXISTS idx_zaa_zbb_screening_status;

-- Step 2: Ensure correct V2.1 spec columns exist
-- These match the initial schema-postgres.sql AND the actual DBHDS V2.1 spec
ALTER TABLE zaa_segments ADD COLUMN IF NOT EXISTS zbb_screening_date DATE;              -- ZBB.1 (R)
ALTER TABLE zaa_segments ADD COLUMN IF NOT EXISTS zbb_screening_location TEXT;           -- ZBB.2 (R)
ALTER TABLE zaa_segments ADD COLUMN IF NOT EXISTS zbb_referral_source TEXT;              -- ZBB.3 (R) lkpReferral
ALTER TABLE zaa_segments ADD COLUMN IF NOT EXISTS zbb_evaluating_csb TEXT;               -- ZBB.4 (R) lkpAgency
ALTER TABLE zaa_segments ADD COLUMN IF NOT EXISTS zbb_csb_of_residence TEXT;             -- ZBB.5 (O) lkpAgency
ALTER TABLE zaa_segments ADD COLUMN IF NOT EXISTS zbb_csb_contacted TEXT;                -- ZBB.6 (O) lkpYESNO
ALTER TABLE zaa_segments ADD COLUMN IF NOT EXISTS zbb_reach_contacted TEXT;              -- ZBB.7 (R) lkpYESNO
ALTER TABLE zaa_segments ADD COLUMN IF NOT EXISTS zbb_eco TEXT;                          -- ZBB.8 (R) lkpECO
ALTER TABLE zaa_segments ADD COLUMN IF NOT EXISTS zbb_disposition TEXT;                  -- ZBB.9 (R) lkpDisposition (multiselect ~)
ALTER TABLE zaa_segments ADD COLUMN IF NOT EXISTS zbb_currently_in_treatment TEXT;       -- ZBB.10 (O) lkpYESNO
ALTER TABLE zaa_segments ADD COLUMN IF NOT EXISTS zbb_history_of_treatment TEXT;         -- ZBB.11 (O) lkpYESNO
ALTER TABLE zaa_segments ADD COLUMN IF NOT EXISTS zbb_prescreener_diagnosis TEXT;        -- ZBB.12 (O) ICD-10 free text
ALTER TABLE zaa_segments ADD COLUMN IF NOT EXISTS zbb_prescreener_diagnosis_type TEXT;   -- ZBB.13 (O) P=Provisional, H=Historical
ALTER TABLE zaa_segments ADD COLUMN IF NOT EXISTS zbb_symptoms TEXT;                     -- ZBB.14 (O) lkpSymptoms (multiselect ~)
ALTER TABLE zaa_segments ADD COLUMN IF NOT EXISTS zbb_capacity TEXT;                     -- ZBB.15 (O) lkpYESNO
ALTER TABLE zaa_segments ADD COLUMN IF NOT EXISTS zbb_preadmission_transaction_type TEXT;-- ZBB.16 (R) A=Add, C=Change, D=Delete

-- Index for common queries
CREATE INDEX IF NOT EXISTS idx_zaa_zbb_screening_date ON zaa_segments(zbb_screening_date);

-- Step 3: Add new V2.1 lookup tables
-- These are scoped to agency_id = 1 (DBHDS) per multi-agency pattern

-- lkpECO (Emergency Custody Order) — used by ZBB.8
INSERT INTO agency_code_tables (agency_id, table_name, hl7_segment, hl7_field, description, version, status)
VALUES (1, 'lkpECO', 'ZBB', '8', 'Emergency Custody Order status', '2.1', 'active')
ON CONFLICT DO NOTHING;

DO $$ DECLARE eco_table_id INTEGER; BEGIN
  SELECT id INTO eco_table_id FROM agency_code_tables WHERE agency_id = 1 AND table_name = 'lkpECO';
  IF eco_table_id IS NOT NULL THEN
    INSERT INTO agency_code_values (code_table_id, code, description, display_text, sort_order, active)
    VALUES
      (eco_table_id, '01A', 'No ECO', 'No ECO', 1, true),
      (eco_table_id, '02A', 'Magistrate Issued', 'Magistrate Issued', 2, true),
      (eco_table_id, '03A', 'Law Enforcement Initiated', 'Law Enforcement Initiated', 3, true)
    ON CONFLICT DO NOTHING;
  END IF;
END $$;

-- lkpDisposition (Preadmission Disposition) — used by ZBB.9 (multiselect with ~)
INSERT INTO agency_code_tables (agency_id, table_name, hl7_segment, hl7_field, description, version, status)
VALUES (1, 'lkpDisposition', 'ZBB', '9', 'Preadmission screening disposition', '2.1', 'active')
ON CONFLICT DO NOTHING;

DO $$ DECLARE disp_table_id INTEGER; BEGIN
  SELECT id INTO disp_table_id FROM agency_code_tables WHERE agency_id = 1 AND table_name = 'lkpDisposition';
  IF disp_table_id IS NOT NULL THEN
    INSERT INTO agency_code_values (code_table_id, code, description, display_text, sort_order, active)
    VALUES
      (disp_table_id, '01A', 'Release', 'Release', 1, true),
      (disp_table_id, '02A', 'Referral', 'Referral', 2, true)
    ON CONFLICT DO NOTHING;
  END IF;
END $$;

-- lkpSymptoms (Presenting Symptoms) — used by ZBB.14 (multiselect with ~)
INSERT INTO agency_code_tables (agency_id, table_name, hl7_segment, hl7_field, description, version, status)
VALUES (1, 'lkpSymptoms', 'ZBB', '14', 'Presenting symptoms at preadmission screening', '2.1', 'active')
ON CONFLICT DO NOTHING;

DO $$ DECLARE symp_table_id INTEGER; BEGIN
  SELECT id INTO symp_table_id FROM agency_code_tables WHERE agency_id = 1 AND table_name = 'lkpSymptoms';
  IF symp_table_id IS NOT NULL THEN
    INSERT INTO agency_code_values (code_table_id, code, description, display_text, sort_order, active)
    VALUES
      (symp_table_id, '01A', 'High Anxiety/Stress', 'High Anxiety/Stress', 1, true),
      (symp_table_id, '02A', 'Hopelessness', 'Hopelessness', 2, true)
    ON CONFLICT DO NOTHING;
  END IF;
END $$;

COMMENT ON COLUMN zaa_segments.zbb_screening_date IS 'ZBB.1 - Preadmission screening date (R)';
COMMENT ON COLUMN zaa_segments.zbb_screening_location IS 'ZBB.2 - Screening location free text (R)';
COMMENT ON COLUMN zaa_segments.zbb_referral_source IS 'ZBB.3 - Referral source lkpReferral (R)';
COMMENT ON COLUMN zaa_segments.zbb_evaluating_csb IS 'ZBB.4 - Evaluating CSB lkpAgency (R)';
COMMENT ON COLUMN zaa_segments.zbb_eco IS 'ZBB.8 - Emergency Custody Order lkpECO (R)';
COMMENT ON COLUMN zaa_segments.zbb_disposition IS 'ZBB.9 - Disposition lkpDisposition multiselect ~ (R)';
COMMENT ON COLUMN zaa_segments.zbb_preadmission_transaction_type IS 'ZBB.16 - Transaction type A/C/D (R)';
