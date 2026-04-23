-- Migration 024: VIDES Batches Table
--
-- Creates vides_batches — one row per VIDES submission batch (parallel to ADT `batches`).
-- Populated exclusively by POST /api/batches/vides/submit.
--
-- Assessment-level tracking lives in the status column on each assessment table
-- (vides_adult_assessments.status, vides_child_assessments.status,
--  vides_infant_assessments.status). The batch_id FK on those tables links an
-- assessment back to the batch that submitted it.
--
-- VIDES assessment status lifecycle:
--   pending → manually_released | auto_released → submitted
--
-- response_status reflects the aggregate WaMS response after SFTP pickup:
--   NULL              = no response yet (batch just sent)
--   pending_response  = file uploaded, awaiting WaMS processing
--   accepted          = all assessments accepted
--   partial_reject    = some assessments rejected
--   rejected          = all assessments rejected

CREATE TABLE IF NOT EXISTS vides_batches (
  id                  SERIAL PRIMARY KEY,
  customer_id         INT NOT NULL REFERENCES customers(id),
  batch_id            VARCHAR(50) NOT NULL UNIQUE,
  -- Format: VIDES-B-{yyyymmdd}-{6-digit timestamp suffix}

  status              VARCHAR(20) NOT NULL DEFAULT 'processing',
  -- processing | completed | failed | partial

  total_assessments   INT NOT NULL DEFAULT 0,
  adult_count         INT NOT NULL DEFAULT 0,
  child_count         INT NOT NULL DEFAULT 0,
  infant_count        INT NOT NULL DEFAULT 0,
  accepted_count      INT NOT NULL DEFAULT 0,
  rejected_count      INT NOT NULL DEFAULT 0,

  sftp_file_path      VARCHAR(500),
  -- Path of the JSON directory or zip file uploaded via SFTP

  response_status     VARCHAR(20),
  -- NULL | pending_response | accepted | partial_reject | rejected

  started_at          TIMESTAMPTZ,
  completed_at        TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vides_batches_customer
  ON vides_batches(customer_id);

CREATE INDEX IF NOT EXISTS idx_vides_batches_status
  ON vides_batches(status);

CREATE INDEX IF NOT EXISTS idx_vides_batches_created
  ON vides_batches(created_at DESC);

COMMENT ON TABLE vides_batches IS
  'One row per VIDES WaMS submission batch. Mirrors ADT `batches` table structure. '
  'Populated by POST /api/batches/vides/submit. '
  'response_status tracks aggregate WaMS response after SFTP file pickup.';
