-- Migration 003: Multi-Agency Platform Tables
-- Converts Pryzma SRE from single-agency (DBHDS) to multi-agency platform
-- Adds: customers, validation_rules, submission_configs
-- Alters: patients, batches, rejection_queue, pipeline_logs, preflight_batches (add customer_id)

-- ============================================
-- Customers Table
-- Links an organization (e.g., Fairfax CSB, Assets) to a state agency (e.g., DBHDS, AKAIMS)
-- ============================================
CREATE TABLE IF NOT EXISTS customers (
    id SERIAL PRIMARY KEY,
    code TEXT UNIQUE NOT NULL,                  -- 'fairfax_csb', 'assets_ak'
    name TEXT NOT NULL,                         -- 'Fairfax-Falls Church CSB'
    short_name TEXT,                            -- 'Fairfax', 'Assets'
    agency_id INTEGER NOT NULL REFERENCES state_agencies(id),
    state_code TEXT NOT NULL,                   -- 'VA', 'AK'
    ehr_system TEXT,                            -- 'NextGen', 'CareLogic'
    ehr_version TEXT,
    submission_format TEXT NOT NULL DEFAULT 'hl7_v28',  -- 'hl7_v28', 'akaims_csv', 'flat_file'
    agency_reporting_code TEXT,                 -- '23A' for Fairfax in DBHDS
    timezone TEXT DEFAULT 'America/New_York',
    active BOOLEAN DEFAULT TRUE,
    config_json JSONB DEFAULT '{}',
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customers_code ON customers(code);
CREATE INDEX IF NOT EXISTS idx_customers_agency ON customers(agency_id);
CREATE INDEX IF NOT EXISTS idx_customers_active ON customers(active) WHERE active = TRUE;

-- ============================================
-- Validation Rules Table
-- DB-driven business rules per agency (replaces hardcoded validation-engine.ts)
-- ============================================
CREATE TABLE IF NOT EXISTS validation_rules (
    id SERIAL PRIMARY KEY,
    agency_id INTEGER NOT NULL REFERENCES state_agencies(id),
    rule_code TEXT NOT NULL,                    -- 'PID-0501', 'ZAA-0601', etc.
    rule_number INTEGER,                        -- maps to DBHDS rule numbering (1-58)
    rule_type TEXT NOT NULL,                    -- 'required_field', 'code_table', 'format', 'cross_field', 'date', 'custom'
    severity TEXT NOT NULL DEFAULT 'FATAL',     -- 'FATAL', 'WARNING', 'INFO'
    field_name TEXT NOT NULL,                   -- 'first_name', 'gender_code', 'primary_drug'
    segment TEXT,                               -- 'PID', 'PV1', 'ZAA', 'DG1', 'PR1', 'IN1', 'MSH'
    field_number TEXT,                          -- '5.2', '8', '6', etc.
    applies_to_message_types TEXT[],            -- '{A01,A03,A08}' or NULL for all
    description TEXT NOT NULL,                  -- human-readable rule description
    error_message_template TEXT,                -- 'First Name is required for {message_type} messages'

    -- For 'required_field' type:
    required BOOLEAN DEFAULT FALSE,

    -- For 'code_table' type:
    code_table_name TEXT,                       -- references agency_code_tables.table_name

    -- For 'format' type:
    validation_regex TEXT,
    min_length INTEGER,
    max_length INTEGER,

    -- For 'cross_field' and complex rules:
    condition_json JSONB,                       -- structured cross-field logic

    -- For 'custom' type (complex logic that stays in TypeScript):
    custom_validator_key TEXT,                  -- key for registered validator functions

    -- Metadata:
    active BOOLEAN DEFAULT TRUE,
    version TEXT DEFAULT '1.0',
    effective_date DATE,
    end_date DATE,
    source_document TEXT,                       -- 'CSB Data Business Rules V1.7.xlsx'
    notes TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(agency_id, rule_code)
);

CREATE INDEX IF NOT EXISTS idx_validation_rules_agency ON validation_rules(agency_id);
CREATE INDEX IF NOT EXISTS idx_validation_rules_field ON validation_rules(field_name);
CREATE INDEX IF NOT EXISTS idx_validation_rules_type ON validation_rules(rule_type);
CREATE INDEX IF NOT EXISTS idx_validation_rules_active ON validation_rules(active) WHERE active = TRUE;

-- ============================================
-- Submission Configs Table
-- Format and transport configuration per agency
-- ============================================
CREATE TABLE IF NOT EXISTS submission_configs (
    id SERIAL PRIMARY KEY,
    agency_id INTEGER NOT NULL REFERENCES state_agencies(id),
    format_type TEXT NOT NULL,                  -- 'hl7_v28', 'akaims_clinical_file', 'flat_file', 'csv'
    transport_type TEXT NOT NULL,               -- 'sftp', 'rest_api', 'manual_upload', 'mirth'
    endpoint_url TEXT,
    endpoint_port INTEGER,
    auth_type TEXT,                             -- 'api_key', 'sftp_key', 'basic', 'none'
    auth_config_json JSONB DEFAULT '{}',
    file_naming_pattern TEXT,                   -- 'DBHDS_{agency}_{date}_{batch}.hl7'
    batch_schedule_json JSONB,                  -- preflight/submission times
    retry_config_json JSONB DEFAULT '{"attempts": 3, "delay_ms": 1000}',
    active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_submission_configs_agency ON submission_configs(agency_id);

-- ============================================
-- Add customer_id to existing tables (nullable for backward compatibility)
-- ============================================

-- Patients
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'patients' AND column_name = 'customer_id') THEN
        ALTER TABLE patients ADD COLUMN customer_id INTEGER REFERENCES customers(id);
    END IF;
END $$;
CREATE INDEX IF NOT EXISTS idx_patients_customer ON patients(customer_id);

-- Batches
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'batches' AND column_name = 'customer_id') THEN
        ALTER TABLE batches ADD COLUMN customer_id INTEGER REFERENCES customers(id);
    END IF;
END $$;
CREATE INDEX IF NOT EXISTS idx_batches_customer ON batches(customer_id);

-- Rejection Queue
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'rejection_queue' AND column_name = 'customer_id') THEN
        ALTER TABLE rejection_queue ADD COLUMN customer_id INTEGER REFERENCES customers(id);
    END IF;
END $$;
CREATE INDEX IF NOT EXISTS idx_rejection_queue_customer ON rejection_queue(customer_id);

-- Pipeline Logs
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'pipeline_logs' AND column_name = 'customer_id') THEN
        ALTER TABLE pipeline_logs ADD COLUMN customer_id INTEGER REFERENCES customers(id);
    END IF;
END $$;
CREATE INDEX IF NOT EXISTS idx_pipeline_logs_customer ON pipeline_logs(customer_id);

-- Preflight Batches
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'preflight_batches' AND column_name = 'customer_id') THEN
        ALTER TABLE preflight_batches ADD COLUMN customer_id INTEGER REFERENCES customers(id);
    END IF;
END $$;
CREATE INDEX IF NOT EXISTS idx_preflight_batches_customer ON preflight_batches(customer_id);

-- ============================================
-- Ensure agency_code_values has display column (used by code-tables API)
-- ============================================
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'agency_code_values' AND column_name = 'display_text') THEN
        -- display_text already exists in the schema, but verify
        NULL;
    END IF;
END $$;
