-- Migration: AI Rule Change Detection and ACK Processing
-- Pryzma SRE Demo - AI Document Analysis and DBHDS ACK Integration
-- Created: 2025-01-29

-- =============================================================================
-- SPEC CHANGES TABLE ENHANCEMENTS
-- =============================================================================

-- Add columns for AI-detected rule changes
ALTER TABLE spec_changes ADD COLUMN IF NOT EXISTS
  change_category VARCHAR(50); -- 'engine_fixable' | 'nextgen_required' | 'documentation_only'

ALTER TABLE spec_changes ADD COLUMN IF NOT EXISTS
  affected_field VARCHAR(100); -- e.g., 'gender', 'drug_type_primary'

ALTER TABLE spec_changes ADD COLUMN IF NOT EXISTS
  current_rule_json JSONB; -- Current rule state before change

ALTER TABLE spec_changes ADD COLUMN IF NOT EXISTS
  proposed_rule_json JSONB; -- Proposed new rule state

ALTER TABLE spec_changes ADD COLUMN IF NOT EXISTS
  implemented_at TIMESTAMP;

ALTER TABLE spec_changes ADD COLUMN IF NOT EXISTS
  implemented_by VARCHAR(100);

-- Index for quick filtering by category and status
CREATE INDEX IF NOT EXISTS idx_spec_changes_category ON spec_changes(change_category);
CREATE INDEX IF NOT EXISTS idx_spec_changes_detected_by ON spec_changes(detected_by);
CREATE INDEX IF NOT EXISTS idx_spec_changes_status_category ON spec_changes(status, change_category);

-- =============================================================================
-- IMPLEMENTATION HISTORY ENHANCEMENTS
-- =============================================================================

-- Add columns for tracking applied changes
ALTER TABLE implementation_history ADD COLUMN IF NOT EXISTS
  changes_applied JSONB; -- Details of what was changed

-- =============================================================================
-- ACK/NAK PROCESSING TABLES
-- =============================================================================

-- HL7 Message tracking (if not exists)
CREATE TABLE IF NOT EXISTS hl7_messages (
    id SERIAL PRIMARY KEY,
    batch_id TEXT,
    message_control_id TEXT UNIQUE NOT NULL,
    patient_id INTEGER REFERENCES patients(id) ON DELETE SET NULL,
    visit_id INTEGER REFERENCES patient_visits(id) ON DELETE SET NULL,
    message_type TEXT NOT NULL, -- A01, A03, A08
    message_content TEXT,
    status TEXT DEFAULT 'pending', -- pending, sent, accepted, error, rejected
    sent_at TIMESTAMP,
    ack_received_at TIMESTAMP,
    ack_code TEXT,
    ack_text TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- ACK Response storage
CREATE TABLE IF NOT EXISTS hl7_ack_responses (
    id SERIAL PRIMARY KEY,
    hl7_message_id INTEGER REFERENCES hl7_messages(id) ON DELETE CASCADE,
    ack_code TEXT NOT NULL, -- AA, AE, AR
    ack_type TEXT NOT NULL, -- accept, error, reject
    text_message TEXT,
    error_count INTEGER DEFAULT 0,
    raw_ack TEXT,
    created_at TIMESTAMP DEFAULT NOW()
);

-- ACK Processing Log (for audit/debugging)
CREATE TABLE IF NOT EXISTS ack_processing_log (
    id SERIAL PRIMARY KEY,
    received_at TIMESTAMP DEFAULT NOW(),
    message_count INTEGER DEFAULT 0,
    accepted_count INTEGER DEFAULT 0,
    error_count INTEGER DEFAULT 0,
    rejected_count INTEGER DEFAULT 0,
    raw_content_hash TEXT,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Add source column to rejection_queue for tracking ACK-originated rejections
ALTER TABLE rejection_queue ADD COLUMN IF NOT EXISTS
  source VARCHAR(50) DEFAULT 'preflight'; -- 'preflight' | 'dbhds_ack' | 'manual'

ALTER TABLE rejection_queue ADD COLUMN IF NOT EXISTS
  hl7_message_id INTEGER REFERENCES hl7_messages(id) ON DELETE SET NULL;

ALTER TABLE rejection_queue ADD COLUMN IF NOT EXISTS
  ack_code VARCHAR(10);

-- =============================================================================
-- INDEXES FOR ACK TABLES
-- =============================================================================

CREATE INDEX IF NOT EXISTS idx_hl7_messages_control_id ON hl7_messages(message_control_id);
CREATE INDEX IF NOT EXISTS idx_hl7_messages_batch_id ON hl7_messages(batch_id);
CREATE INDEX IF NOT EXISTS idx_hl7_messages_status ON hl7_messages(status);
CREATE INDEX IF NOT EXISTS idx_hl7_messages_patient ON hl7_messages(patient_id);
CREATE INDEX IF NOT EXISTS idx_hl7_ack_responses_message ON hl7_ack_responses(hl7_message_id);
CREATE INDEX IF NOT EXISTS idx_hl7_ack_responses_type ON hl7_ack_responses(ack_type);
CREATE INDEX IF NOT EXISTS idx_rejection_queue_source ON rejection_queue(source);
CREATE INDEX IF NOT EXISTS idx_rejection_queue_hl7_message ON rejection_queue(hl7_message_id);

-- =============================================================================
-- COMMENTS FOR DOCUMENTATION
-- =============================================================================

COMMENT ON COLUMN spec_changes.change_category IS 'Classification of change impact: engine_fixable (auto-update validation), nextgen_required (EHR update needed), documentation_only (no action)';
COMMENT ON COLUMN spec_changes.affected_field IS 'The data field affected by this change, e.g., gender, race, drug_type_primary';
COMMENT ON COLUMN spec_changes.current_rule_json IS 'JSON snapshot of current validation rule before applying change';
COMMENT ON COLUMN spec_changes.proposed_rule_json IS 'JSON snapshot of proposed new validation rule after change';
COMMENT ON TABLE hl7_messages IS 'Tracks individual HL7 messages sent to DBHDS for ACK correlation';
COMMENT ON TABLE hl7_ack_responses IS 'Stores ACK/NAK responses received from DBHDS via Mirth';
COMMENT ON COLUMN rejection_queue.source IS 'Origin of rejection: preflight (local validation), dbhds_ack (state response), manual (admin added)';
