-- Migration 023: VIDES Preflight Tables
--
-- Creates the tables backing app/api/pipeline/preflight/vides/route.ts,
-- which currently returns sample data pending these tables.
--
-- Two tables:
--   vides_preflight_batches — one row per preflight run (mirrors VidesPreflightBatch interface)
--   vides_preflight_errors  — one row per validation error (mirrors VidesPreflightError interface)
--
-- Joined fields on VidesPreflightError (consumer_id, first/last name, days_old, etc.)
-- are resolved at query time via JOINs to patients and vides_*_assessments — not stored here.
--
-- assessment_type + assessment_id together identify the source row across the three
-- assessment tables (vides_adult_assessments, vides_child_assessments, vides_infant_assessments).
-- A polymorphic FK is used rather than three nullable FK columns.


-- ─────────────────────────────────────────────────────────────────────────────
-- vides_preflight_batches
-- One row per POST to /api/pipeline/preflight/vides
-- ─────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS vides_preflight_batches (
  id                  SERIAL PRIMARY KEY,
  customer_id         INT NOT NULL REFERENCES customers(id),
  preflight_id        VARCHAR(40) NOT NULL UNIQUE,  -- e.g. VIDES-PF-20260423-001
  status              VARCHAR(20) NOT NULL DEFAULT 'running',
                      -- running | errors_found | all_clean | failed

  -- Assessment counts
  total_assessments   INT NOT NULL DEFAULT 0,
  valid_assessments   INT NOT NULL DEFAULT 0,
  error_assessments   INT NOT NULL DEFAULT 0,
  adult_count         INT NOT NULL DEFAULT 0,
  child_count         INT NOT NULL DEFAULT 0,
  infant_count        INT NOT NULL DEFAULT 0,

  -- Optional fix file generated at preflight time
  fix_file_path       VARCHAR(500),

  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at        TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_vides_pf_batches_customer
  ON vides_preflight_batches(customer_id);

CREATE INDEX IF NOT EXISTS idx_vides_pf_batches_status
  ON vides_preflight_batches(status);

COMMENT ON TABLE vides_preflight_batches IS
  'One row per VIDES preflight run. preflight_id format: VIDES-PF-{yyyymmdd}-{seq}. '
  'status: running → errors_found | all_clean | failed.';


-- ─────────────────────────────────────────────────────────────────────────────
-- vides_preflight_errors
-- One row per validation error found during a preflight run.
-- Joined fields (patient name, consumer_id, etc.) resolved at query time.
-- ─────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS vides_preflight_errors (
  id                  SERIAL PRIMARY KEY,
  batch_id            INT NOT NULL REFERENCES vides_preflight_batches(id) ON DELETE CASCADE,
  patient_id          INT NOT NULL REFERENCES patients(id),

  -- Polymorphic reference to the source assessment row
  assessment_type     VARCHAR(6) NOT NULL,           -- 'adult' | 'child' | 'infant'
  assessment_id       INT NOT NULL,                  -- FK to vides_{type}_assessments.id

  -- Error detail (matches VidesPreflightError interface)
  error_code          VARCHAR(50) NOT NULL,          -- e.g. VIDES_001, VIDES_RANGE_1A
  error_field         VARCHAR(100) NOT NULL,         -- field name or WaMS question key (e.g. '1a')
  error_section       VARCHAR(100) NOT NULL,         -- e.g. 'Section 1: Health Status', 'Metadata'
  error_message       TEXT NOT NULL,
  original_value      TEXT,                          -- value that failed validation (null if field absent)
  severity            VARCHAR(7) NOT NULL,           -- 'FATAL' | 'WARNING'

  -- Fix tracking (PATCH /api/pipeline/preflight/vides)
  status              VARCHAR(10) NOT NULL DEFAULT 'pending',  -- 'pending' | 'fixed'
  fixed_value         TEXT,
  fixed_at            TIMESTAMPTZ,
  fixed_by            VARCHAR(100),                  -- username or 'dashboard'

  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT chk_vides_pfe_assessment_type
    CHECK (assessment_type IN ('adult', 'child', 'infant')),

  CONSTRAINT chk_vides_pfe_severity
    CHECK (severity IN ('FATAL', 'WARNING')),

  CONSTRAINT chk_vides_pfe_status
    CHECK (status IN ('pending', 'fixed'))
);

CREATE INDEX IF NOT EXISTS idx_vides_pfe_batch
  ON vides_preflight_errors(batch_id);

CREATE INDEX IF NOT EXISTS idx_vides_pfe_patient
  ON vides_preflight_errors(patient_id);

CREATE INDEX IF NOT EXISTS idx_vides_pfe_assessment
  ON vides_preflight_errors(assessment_type, assessment_id);

CREATE INDEX IF NOT EXISTS idx_vides_pfe_status
  ON vides_preflight_errors(status) WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_vides_pfe_severity
  ON vides_preflight_errors(severity);

COMMENT ON TABLE vides_preflight_errors IS
  'One row per VIDES validation error from a preflight run. '
  'assessment_type + assessment_id is a polymorphic FK into vides_{adult|child|infant}_assessments. '
  'Joined fields (consumer_id, first/last name, record_id, etc.) resolved at query time.';

COMMENT ON COLUMN vides_preflight_errors.assessment_type IS
  'Discriminator for polymorphic FK: adult → vides_adult_assessments, '
  'child → vides_child_assessments, infant → vides_infant_assessments.';

COMMENT ON COLUMN vides_preflight_errors.error_code IS
  'Structured error code. Prefix conventions: '
  'VIDES_001/002 = identifier gaps, '
  'VIDES_RANGE_{field} = out-of-range value, '
  'VIDES_S{n}_{field} = section/field missing.';
