-- Migration 010: Submission Status View v2
-- Purpose: Adds ng_create_timestamp, ng_modify_timestamp, extraction_id to the
--          submission_status view so Keith's SP can perform per-record change detection.
-- Author: Xpio Health LLC
-- Date: 2026-02-25
-- Spec: docs/SRE_CHANGE_SPEC_FOR_THAD.md (Section 3.3)
-- Depends: 007_submission_status_view.sql, 009_nextgen_timestamps_and_extraction_id.sql

CREATE OR REPLACE VIEW submission_status AS
SELECT
    p.consumer_id,
    pv.visit_number,
    pv.message_type,
    pv.admission_date,
    pv.discharge_date,

    -- Derived status: what happened to this record?
    CASE
        WHEN m.id IS NULL THEN 'never_sent'
        WHEN m.status = 'accepted' THEN 'accepted'
        WHEN m.status = 'rejected' THEN 'rejected'
        WHEN m.status = 'pending' THEN 'pending'
        ELSE 'unknown'
    END AS status,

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

    -- How many open errors? (helps clinicians prioritize)
    (SELECT COUNT(*) FROM rejection_queue rq2
     WHERE rq2.visit_id = pv.id AND rq2.status = 'pending') AS open_error_count,

    -- Timestamps for delta detection
    pv.updated_at AS visit_updated_at,
    GREATEST(pv.updated_at, COALESCE(m.updated_at, pv.updated_at)) AS updated_since,

    -- Internal IDs (debugging)
    p.id AS patient_id,
    pv.id AS visit_id,
    m.id AS message_id,
    m.message_control_id,
    m.batch_id,

    -- NextGen timestamps for per-record change detection (new in v2)
    pv.ng_create_timestamp,
    pv.ng_modify_timestamp,
    pv.extraction_id

FROM patients p
JOIN patient_visits pv ON pv.patient_id = p.id
LEFT JOIN LATERAL (
    -- Get the LATEST hl7_message for this visit (most recent submission attempt)
    SELECT *
    FROM hl7_messages msg
    WHERE msg.visit_id = pv.id
    ORDER BY msg.created_at DESC
    LIMIT 1
) m ON TRUE

ORDER BY updated_since DESC;

COMMENT ON VIEW submission_status IS
'NextGen integration view v2. Keith''s SP reads this to get submission status per record.
Columns consumer_id + visit_number are the join keys back to NextGen.
Column updated_since supports delta queries: WHERE updated_since > @last_run.
Column extraction_id supports scoped queries: WHERE extraction_id = @run_id.
v2 adds: ng_create_timestamp, ng_modify_timestamp, extraction_id (migration 009).';
