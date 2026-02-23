-- Migration 007: Submission Status View
-- Purpose: Exposes per-record submission status for NextGen SP integration
-- Keith's SP reads this view to know what changed on the state reporting side,
-- then writes status back to NextGen custom data collection fields.
--
-- Usage: SELECT * FROM submission_status WHERE updated_since > '2026-02-22T00:00:00'

-- Step 1: Add submission_status column to patient_visits if not present
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'patient_visits' AND column_name = 'submission_status') THEN
        ALTER TABLE patient_visits ADD COLUMN submission_status TEXT;
        COMMENT ON COLUMN patient_visits.submission_status IS 'State reporting status: pending, accepted, rejected, never_sent';
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_visits_submission_status ON patient_visits(submission_status);

-- Step 2: Create the view that Keith's SP will read
-- One row per consumer/visit with the latest submission outcome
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

    -- How many times has this been rejected? (helps clinicians prioritize)
    (SELECT COUNT(*) FROM rejection_queue rq2
     WHERE rq2.visit_id = pv.id AND rq2.status = 'pending') AS open_error_count,

    -- Timestamps for delta detection
    pv.updated_at AS visit_updated_at,
    GREATEST(pv.updated_at, COALESCE(m.updated_at, pv.updated_at)) AS updated_since,

    -- Internal IDs (not needed by NextGen, but useful for debugging)
    p.id AS patient_id,
    pv.id AS visit_id,
    m.id AS message_id,
    m.message_control_id,
    m.batch_id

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

-- Grant read access (for any external connection)
-- GRANT SELECT ON submission_status TO pryzma_readonly;

COMMENT ON VIEW submission_status IS
'NextGen integration view. Keith''s SP reads this to get submission status per record.
Columns consumer_id + visit_number are the join keys back to NextGen.
Column updated_since supports delta queries: WHERE updated_since > @last_run';
