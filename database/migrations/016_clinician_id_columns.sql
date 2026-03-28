-- Migration 016: Add clinician_id to staging tables for volume test clinician assignment
ALTER TABLE nextgen_staging_outbound ADD COLUMN IF NOT EXISTS clinician_id VARCHAR(20);
ALTER TABLE nextgen_staging_inbound ADD COLUMN IF NOT EXISTS clinician_id VARCHAR(20);
