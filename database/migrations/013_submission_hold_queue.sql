-- Migration 013: Submission Hold Queue
-- Purpose: Holds HL7 messages in a waiting pool before submission to the state agency.
--          Supports configurable hold duration, manual release/extend/flag actions,
--          and document validation gating per the Fairfax CSB pipeline requirements.
-- Author: Xpio Health LLC (Keith / Claude design session)
-- Date: 2026-03-24
-- Depends: schema-postgres.sql (patients, patient_visits, hl7_messages, customers)
-- Design docs:
--   docs/preflight-pending-ui-design.md
--   docs/transmission-metadata-architecture-decision.md
--   docs/fairfax-csb-pipeline-requirements.md

-- ═══════════════════════════════════════════════════════════
-- 1. Submission Hold Queue — one row per HL7 message being held
-- ═══════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS submission_hold_queue (
    id                      SERIAL PRIMARY KEY,

    -- ── What is being held ──
    -- References the HL7 message (the atomic unit — all segments travel together)
    message_id              INTEGER NOT NULL REFERENCES hl7_messages(id) ON DELETE CASCADE,
    patient_id              INTEGER NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    visit_id                INTEGER NOT NULL REFERENCES patient_visits(id) ON DELETE CASCADE,
    customer_id             INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,

    -- ── Hold lifecycle ──
    hold_status             TEXT NOT NULL DEFAULT 'holding',
    -- Valid values:
    --   'holding'             — in the pool, waiting for hold_until to elapse
    --   'awaiting_document'   — held because no locked encounter document exists (GATE-DOC-01)
    --   'manually_released'   — staff released early via Pending UI
    --   'auto_released'       — hold_until elapsed, eligible for next submission cycle
    --   'flagged_for_review'  — staff flagged as manual rejection, routes to NextGen via ACK pathway
    --   'submitted'           — released and included in a submission batch
    --   'cancelled'           — removed from queue (e.g., visit deleted or corrected record replaced this one)

    -- ── Timing ──
    entered_hold_at         TIMESTAMP NOT NULL DEFAULT NOW(),
    hold_until              TIMESTAMP NOT NULL,
    -- hold_until = entered_hold_at + customer's holdDurationDays from customers.config_json

    released_at             TIMESTAMP,          -- when the message left the hold pool
    release_type            TEXT,                -- 'auto', 'manual', 'flagged', 'cancelled'
    released_by             TEXT,                -- username or 'system' for auto-release

    -- ── Validation state at time of hold entry ──
    validation_passed       BOOLEAN NOT NULL DEFAULT TRUE,
    validation_errors_json  JSONB,              -- snapshot of any warnings at hold entry

    -- ── Document gate (Fairfax requirement: A01 must have locked encounter doc) ──
    document_required       BOOLEAN NOT NULL DEFAULT FALSE,
    -- TRUE for A01 messages — admission must have a locked encounter document
    document_locked_at      TIMESTAMP,          -- when the gate was satisfied
    -- NULL = document not yet present; populated = gate passed

    -- ── Flagging (manual rejection → routes to ACK pathway) ──
    flag_reason             TEXT,               -- staff-entered reason when flagging for review
    flagged_at              TIMESTAMP,
    flagged_by              TEXT,               -- username of staff who flagged

    -- ── Extension tracking ──
    original_hold_until     TIMESTAMP,          -- the first hold_until value before any extensions
    extend_count            INTEGER NOT NULL DEFAULT 0,
    last_extended_at        TIMESTAMP,
    last_extended_by        TEXT,

    -- ── Submission linkage ──
    submission_batch_id     INTEGER REFERENCES batches(id) ON DELETE SET NULL,
    -- populated when the message is included in a batch for submission

    -- ── Record date for grouping (per-client-per-day) ──
    record_date             DATE NOT NULL,
    -- the service/event date — messages group by (patient_id, record_date)

    -- ── Timestamps ──
    created_at              TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMP NOT NULL DEFAULT NOW()
);

-- ═══════════════════════════════════════════════════════════
-- 2. Indexes — optimized for the Pending UI queries
-- ═══════════════════════════════════════════════════════════

-- Primary query: "show me all holding messages for this customer"
CREATE INDEX IF NOT EXISTS idx_shq_customer_status
    ON submission_hold_queue(customer_id, hold_status);

-- Pipeline query: "which messages are ready to release?" (hold elapsed + validation passed)
CREATE INDEX IF NOT EXISTS idx_shq_release_eligible
    ON submission_hold_queue(hold_status, hold_until, validation_passed)
    WHERE hold_status IN ('holding', 'awaiting_document');

-- Grouping: per-patient-per-day (the natural HL7 submission grouping)
CREATE INDEX IF NOT EXISTS idx_shq_patient_date
    ON submission_hold_queue(patient_id, record_date);

-- Message lookup: find hold status for a specific HL7 message
CREATE INDEX IF NOT EXISTS idx_shq_message_id
    ON submission_hold_queue(message_id);

-- Expiring soon: "which holds expire today/within N days?"
CREATE INDEX IF NOT EXISTS idx_shq_hold_until
    ON submission_hold_queue(hold_until)
    WHERE hold_status = 'holding';

-- ═══════════════════════════════════════════════════════════
-- 3. Unique constraint — one active hold per message
-- ═══════════════════════════════════════════════════════════
-- A message can only be in the hold queue once in an active state.
-- Completed states (submitted, cancelled) are excluded so a re-extracted
-- record can re-enter the queue after correction.

CREATE UNIQUE INDEX IF NOT EXISTS idx_shq_one_active_hold
    ON submission_hold_queue(message_id)
    WHERE hold_status NOT IN ('submitted', 'cancelled');

-- ═══════════════════════════════════════════════════════════
-- 4. Updated_at trigger — auto-update on any change
-- ═══════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION update_shq_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_shq_updated_at ON submission_hold_queue;
CREATE TRIGGER trg_shq_updated_at
    BEFORE UPDATE ON submission_hold_queue
    FOR EACH ROW
    EXECUTE FUNCTION update_shq_updated_at();

-- ═══════════════════════════════════════════════════════════
-- 5. Extend submission_status view to include hold states
-- ═══════════════════════════════════════════════════════════
-- Replaces the view from migration 010 with hold-awareness.
-- The SP's delta query now sees 'holding', 'awaiting_document', 'flagged_for_review'
-- in addition to the existing never_sent/pending/accepted/rejected statuses.

CREATE OR REPLACE VIEW submission_status AS
SELECT
    p.consumer_id,
    pv.visit_number,
    pv.message_type,
    pv.admission_date,
    pv.discharge_date,

    -- Derived status: hold states take priority over message states
    CASE
        WHEN shq.id IS NOT NULL AND shq.hold_status = 'holding' THEN 'holding'
        WHEN shq.id IS NOT NULL AND shq.hold_status = 'awaiting_document' THEN 'awaiting_document'
        WHEN shq.id IS NOT NULL AND shq.hold_status = 'flagged_for_review' THEN 'flagged_for_review'
        WHEN m.id IS NULL THEN 'never_sent'
        WHEN m.status = 'accepted' THEN 'accepted'
        WHEN m.status = 'rejected' THEN 'rejected'
        WHEN m.status = 'pending' THEN 'pending'
        ELSE 'unknown'
    END AS status,

    -- Hold-specific fields (NULL when not in hold queue)
    shq.hold_until,
    shq.entered_hold_at,
    shq.hold_status AS hold_detail_status,
    shq.document_required,
    shq.document_locked_at,
    shq.flag_reason,

    -- When was it last sent to the state?
    m.sent_at AS last_sent_at,

    -- When did the state respond?
    m.ack_received_at,

    -- Error summary (NULL if accepted, one-line summary if rejected)
    CASE
        WHEN m.status = 'rejected' THEN (
            SELECT string_agg(
                COALESCE(rq.error_segment, '') || '.' || COALESCE(rq.error_field, '') || ': ' || rq.error_description,
                ' | '
            )
            FROM rejection_queue rq
            WHERE rq.visit_id = pv.id
              AND rq.message_id = m.id
              AND rq.status = 'pending'
        )
        ELSE NULL
    END AS error_summary,

    -- How many open errors?
    (SELECT COUNT(*) FROM rejection_queue rq2
     WHERE rq2.visit_id = pv.id AND rq2.status = 'pending') AS open_error_count,

    -- Timestamps for delta detection
    pv.updated_at AS visit_updated_at,
    GREATEST(pv.updated_at, COALESCE(m.updated_at, pv.updated_at)) AS updated_since,

    -- Internal IDs
    p.id AS patient_id,
    pv.id AS visit_id,
    m.id AS message_id,
    m.message_control_id,
    m.batch_id,

    -- NextGen timestamps for per-record change detection
    pv.ng_create_timestamp,
    pv.ng_modify_timestamp,
    pv.extraction_id

FROM patients p
JOIN patient_visits pv ON pv.patient_id = p.id
LEFT JOIN LATERAL (
    -- Get the LATEST hl7_message for this visit
    SELECT *
    FROM hl7_messages msg
    WHERE msg.visit_id = pv.id
    ORDER BY msg.created_at DESC
    LIMIT 1
) m ON TRUE
LEFT JOIN LATERAL (
    -- Get the ACTIVE hold queue entry for this message (if any)
    SELECT *
    FROM submission_hold_queue sq
    WHERE sq.message_id = m.id
      AND sq.hold_status NOT IN ('submitted', 'cancelled')
    ORDER BY sq.created_at DESC
    LIMIT 1
) shq ON m.id IS NOT NULL

ORDER BY updated_since DESC;

COMMENT ON VIEW submission_status IS
'NextGen integration view v3. Extends v2 with hold queue awareness.
Hold states (holding, awaiting_document, flagged_for_review) take priority
over message states in the status column. The SP sees held records and knows
not to re-pull them. New columns: hold_until, entered_hold_at, hold_detail_status,
document_required, document_locked_at, flag_reason.';

-- ═══════════════════════════════════════════════════════════
-- 6. Pipeline locks — mutual exclusion for Extract/Submit/ACK
-- ═══════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS pipeline_locks (
    lock_name               TEXT NOT NULL,
    customer_id             INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    locked_by               TEXT NOT NULL,
    locked_at               TIMESTAMP NOT NULL DEFAULT NOW(),
    expires_at              TIMESTAMP NOT NULL,
    lock_token              UUID NOT NULL DEFAULT gen_random_uuid(),
    metadata_json           JSONB,

    PRIMARY KEY (lock_name, customer_id)
);

-- Valid lock_name values: 'extraction', 'submission', 'ack_processing'
-- expires_at prevents deadlocks if a process crashes while holding a lock.
-- lock_token must be presented to release — prevents accidental release by another process.

COMMENT ON TABLE pipeline_locks IS
'Mutual exclusion for the three pipeline phases: extraction, submission, ack_processing.
All three are mutually exclusive per customer. Scheduling is the first line of defense;
locks are the safety net. Locks auto-expire to prevent deadlocks.
See: docs/transmission-metadata-architecture-decision.md';
