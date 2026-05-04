-- Migration 007: Submission tracking for correction cycle
-- Tracks which records OHA has accepted/rejected and detects when fixes are made
--
-- submission_status flow:
--   pending → submitted → accepted (done)
--                       → rejected → fixed (data changed) → submitted → ...

-- Track OHA submission status per client_profile
ALTER TABLE client_profiles ADD COLUMN IF NOT EXISTS submission_status VARCHAR(20) DEFAULT 'pending';
-- pending: never submitted
-- submitted: in a batch, awaiting results
-- accepted: OHA accepted
-- rejected: OHA rejected, needs fix
-- fixed: was rejected, data changed, ready for resubmit

ALTER TABLE client_profiles ADD COLUMN IF NOT EXISTS last_submitted_at TIMESTAMPTZ;
ALTER TABLE client_profiles ADD COLUMN IF NOT EXISTS last_batch_id INTEGER;
ALTER TABLE client_profiles ADD COLUMN IF NOT EXISTS last_submission_result TEXT; -- AA, AE, AR
ALTER TABLE client_profiles ADD COLUMN IF NOT EXISTS data_hash VARCHAR(64); -- SHA256 of key fields, detects changes
ALTER TABLE client_profiles ADD COLUMN IF NOT EXISTS last_submitted_hash VARCHAR(64); -- hash at time of submission

CREATE INDEX IF NOT EXISTS idx_client_profiles_submission_status ON client_profiles(submission_status);

-- NextGen feedback table for writing rejection info back to EHR
CREATE TABLE IF NOT EXISTS nextgen_feedback (
  id SERIAL PRIMARY KEY,
  client_profile_id INTEGER REFERENCES client_profiles(id) ON DELETE CASCADE,
  client_id VARCHAR(20) NOT NULL,
  facility_id VARCHAR(15) NOT NULL,
  batch_id INTEGER REFERENCES batches(id),
  rejection_id INTEGER REFERENCES rejection_queue(id),
  segment VARCHAR(5),
  field_name VARCHAR(100),
  error_message TEXT NOT NULL,
  severity VARCHAR(10) DEFAULT 'error',
  status VARCHAR(20) DEFAULT 'pending', -- pending, sent, acknowledged
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_nextgen_feedback_status ON nextgen_feedback(status);
CREATE INDEX IF NOT EXISTS idx_nextgen_feedback_client ON nextgen_feedback(client_id, facility_id);
