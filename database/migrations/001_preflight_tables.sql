-- Migration: Pre-flight Validation Tables
-- Pryzma SRE Demo - Two-Phase Batch Workflow
-- Created: 2025-01-28

-- Pre-flight batches (separate from submission batches)
-- Tracks the 11am validation run before the 3pm submission
CREATE TABLE IF NOT EXISTS preflight_batches (
    id SERIAL PRIMARY KEY,
    preflight_id TEXT UNIQUE NOT NULL,
    status TEXT DEFAULT 'pending', -- pending, running, completed, errors_found, all_clean
    total_records INTEGER DEFAULT 0,
    valid_records INTEGER DEFAULT 0,
    error_records INTEGER DEFAULT 0,
    fix_file_path TEXT,
    fix_file_generated_at TIMESTAMP,
    notifications_sent BOOLEAN DEFAULT FALSE,
    scheduled_submission_time TIMESTAMP,
    linked_batch_id INTEGER REFERENCES batches(id),
    created_at TIMESTAMP DEFAULT NOW(),
    completed_at TIMESTAMP
);

-- Track which errors have been fixed between preflight and submission
CREATE TABLE IF NOT EXISTS preflight_error_status (
    id SERIAL PRIMARY KEY,
    preflight_batch_id INTEGER REFERENCES preflight_batches(id) ON DELETE CASCADE,
    patient_id INTEGER REFERENCES patients(id) ON DELETE SET NULL,
    visit_id INTEGER REFERENCES patient_visits(id) ON DELETE SET NULL,
    error_code TEXT NOT NULL,
    error_field TEXT,
    error_segment TEXT,
    error_message TEXT NOT NULL,
    original_value TEXT,
    valid_values_json TEXT, -- JSON array of valid codes/values
    fixed_value TEXT,
    fixed_at TIMESTAMP,
    fixed_by TEXT,
    status TEXT DEFAULT 'pending', -- pending, fixed, skipped
    priority INTEGER DEFAULT 0, -- 1=FATAL, 2=WARNING
    created_at TIMESTAMP DEFAULT NOW()
);

-- Notification tracking for preflight
CREATE TABLE IF NOT EXISTS preflight_notifications (
    id SERIAL PRIMARY KEY,
    preflight_batch_id INTEGER REFERENCES preflight_batches(id) ON DELETE CASCADE,
    notification_type TEXT NOT NULL, -- email, sftp, api_push, dashboard
    recipient TEXT,
    recipient_email TEXT,
    file_path TEXT,
    api_endpoint TEXT,
    payload_json TEXT,
    sent_at TIMESTAMP,
    status TEXT DEFAULT 'pending', -- pending, sent, failed
    error_message TEXT,
    retry_count INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Indexes for preflight tables
CREATE INDEX IF NOT EXISTS idx_preflight_batches_status ON preflight_batches(status);
CREATE INDEX IF NOT EXISTS idx_preflight_batches_created ON preflight_batches(created_at);
CREATE INDEX IF NOT EXISTS idx_preflight_error_status_batch ON preflight_error_status(preflight_batch_id);
CREATE INDEX IF NOT EXISTS idx_preflight_error_status_status ON preflight_error_status(status);
CREATE INDEX IF NOT EXISTS idx_preflight_error_status_patient ON preflight_error_status(patient_id);
CREATE INDEX IF NOT EXISTS idx_preflight_notifications_batch ON preflight_notifications(preflight_batch_id);
CREATE INDEX IF NOT EXISTS idx_preflight_notifications_status ON preflight_notifications(status);

-- Add schedule_type column to batch_schedule if not exists
ALTER TABLE batch_schedule ADD COLUMN IF NOT EXISTS schedule_type TEXT DEFAULT 'production';

-- Add preflight schedule entries (11am and 3pm EST)
INSERT INTO batch_schedule (schedule_name, run_time, enabled, description, schedule_type) VALUES
  ('preflight_11am', '11:00', true, 'Pre-flight validation - generate fix file for clinicians', 'preflight'),
  ('submission_3pm', '15:00', true, 'Submit corrected batch to DBHDS (records fixed since 11am)', 'submission')
ON CONFLICT (schedule_name) DO UPDATE SET
  run_time = EXCLUDED.run_time,
  description = EXCLUDED.description,
  schedule_type = EXCLUDED.schedule_type;
