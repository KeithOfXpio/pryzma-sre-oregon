-- Migration 017: Preflight → Pending Alignment
-- Purpose: Links preflight validation to the submission hold queue so that
--          preflight becomes the gate into Pending. Records enter the hold queue
--          after preflight validation, before HL7 messages are built.
-- Author: Xpio Health LLC (Keith / Claude design session)
-- Date: 2026-03-30
-- Depends: 013_submission_hold_queue.sql, 001_preflight_tables.sql

-- ═══════════════════════════════════════════════════════════════
-- 1. Add preflight_batch_id to link hold queue entries to their
--    validating preflight run
-- ═══════════════════════════════════════════════════════════════

ALTER TABLE submission_hold_queue
  ADD COLUMN IF NOT EXISTS preflight_batch_id INTEGER REFERENCES preflight_batches(id);

CREATE INDEX IF NOT EXISTS idx_shq_preflight_batch
  ON submission_hold_queue(preflight_batch_id)
  WHERE preflight_batch_id IS NOT NULL;

-- ═══════════════════════════════════════════════════════════════
-- 2. Make message_id nullable
--    Records now enter the hold queue at preflight time, BEFORE
--    HL7 messages are built. message_id is populated later when
--    the pipeline builds the HL7 message for submission.
-- ═══════════════════════════════════════════════════════════════

ALTER TABLE submission_hold_queue
  ALTER COLUMN message_id DROP NOT NULL;

-- ═══════════════════════════════════════════════════════════════
-- 3. Replace unique constraint: shift from message_id to
--    (patient_id, visit_id) for active holds.
--    A patient+visit can only have one active hold at a time.
--    Re-extraction UPSERTs the existing entry.
-- ═══════════════════════════════════════════════════════════════

DROP INDEX IF EXISTS idx_shq_one_active_hold;

CREATE UNIQUE INDEX IF NOT EXISTS idx_shq_one_active_hold
  ON submission_hold_queue(patient_id, visit_id)
  WHERE hold_status NOT IN ('submitted', 'cancelled');

-- ═══════════════════════════════════════════════════════════════
-- 4. Add message_type column to hold queue
--    Previously derived from the hl7_messages join, but now
--    records enter before HL7 is built so we need it directly.
-- ═══════════════════════════════════════════════════════════════

ALTER TABLE submission_hold_queue
  ADD COLUMN IF NOT EXISTS message_type TEXT;

-- Backfill from hl7_messages for any existing rows
UPDATE submission_hold_queue shq
SET message_type = m.message_type
FROM hl7_messages m
WHERE shq.message_id = m.id
  AND shq.message_type IS NULL;
