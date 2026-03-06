-- Pryzma SRE POC Demo Database Schema - PostgreSQL Version
-- Virginia DBHDS State Reporting

-- Patients (PID segment)
CREATE TABLE IF NOT EXISTS patients (
    id SERIAL PRIMARY KEY,
    consumer_id TEXT UNIQUE NOT NULL,
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    middle_name TEXT,
    date_of_birth DATE,
    gender_code TEXT,
    race_code TEXT,
    hispanic_origin_code TEXT,
    military_status TEXT,
    ssn TEXT,
    street_address TEXT,
    city TEXT,
    state TEXT,
    zip_code TEXT,
    county_fips TEXT,
    phone TEXT,
    email TEXT,
    ng_create_timestamp TIMESTAMPTZ,
    ng_modify_timestamp TIMESTAMPTZ,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Visits (PV1 segment)
CREATE TABLE IF NOT EXISTS patient_visits (
    id SERIAL PRIMARY KEY,
    patient_id INTEGER REFERENCES patients(id) ON DELETE CASCADE,
    visit_number TEXT NOT NULL,
    patient_class TEXT DEFAULT 'O',
    referral_source_code TEXT,
    admission_date DATE,
    discharge_date DATE,
    discharge_status TEXT,
    message_type TEXT DEFAULT 'A01',
    last_submitted_at TIMESTAMP, -- When last sent to DBHDS
    last_submitted_type TEXT,    -- 'A01', 'A03', or 'A08'
    ng_create_timestamp TIMESTAMPTZ,
    ng_modify_timestamp TIMESTAMPTZ,
    extraction_id TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- ZAA Segment (behavioral health data)
CREATE TABLE IF NOT EXISTS zaa_segments (
    id SERIAL PRIMARY KEY,
    patient_id INTEGER REFERENCES patients(id) ON DELETE CASCADE,
    visit_id INTEGER REFERENCES patient_visits(id) ON DELETE CASCADE,
    type_of_residence TEXT,
    school_attendance TEXT,
    education_level TEXT,
    employment_status TEXT,
    prior_episodes TEXT,
    drug_type_primary TEXT,
    method_primary TEXT,
    frequency_primary TEXT,
    age_first_use_primary TEXT,
    drug_type_secondary TEXT,
    method_secondary TEXT,
    frequency_secondary TEXT,
    age_first_use_secondary TEXT,
    drug_type_tertiary TEXT,
    method_tertiary TEXT,
    frequency_tertiary TEXT,
    age_first_use_tertiary TEXT,
    arrests_prior_30_days TEXT,
    social_connectedness TEXT,
    smi_sed_status TEXT,
    system_transaction_type TEXT DEFAULT 'A',
    client_transaction_type TEXT,
    discharge_client_transaction_type TEXT,
    first_available_appointment DATE,
    female_with_dependent_children TEXT,
    independent_living_status TEXT,
    pregnant_status TEXT,
    gender_identity TEXT,
    assessment_columbia_date DATE,
    assessment_columbia_value TEXT,
    assessment_bmi_date DATE,
    assessment_bmi_value TEXT,
    assessment_bmi_followup_date DATE,
    assessment_bmi_followup_value TEXT,
    assessment_phq9_date DATE,
    assessment_phq9_value TEXT,
    assessment_same_day_access_date DATE,
    assessment_same_day_access_value TEXT,
    assessment_first_appt_offered_date DATE,
    assessment_first_appt_offered_value TEXT,
    assessment_primary_care_date DATE,
    assessment_primary_care_value TEXT,
    assessment_antipsychotic_date DATE,
    assessment_antipsychotic_value TEXT,
    assessment_metabolic_date DATE,
    assessment_metabolic_value TEXT,
    assessment_dla20_date DATE,
    assessment_dla20_value TEXT,
    assessment_referral_dest_date DATE,
    assessment_referral_dest_value TEXT,
    assessment_tuberculosis_date DATE,
    assessment_tuberculosis_value TEXT,
    -- v2.1: ZAA.53-58
    iv_drug_user TEXT,
    pamphlet TEXT,
    housing_stability TEXT,
    allowed_to_contact TEXT,
    first_episode_psychosis_date DATE,
    crisis_referral_timestamp TIMESTAMP,
    -- v2.1: WHODAS 2.0 (ZAA.59-60)
    whodas_date DATE,
    whodas_cognition TEXT,
    whodas_mobility TEXT,
    whodas_self_care TEXT,
    whodas_getting_along TEXT,
    whodas_life_activities TEXT,
    whodas_participation TEXT,
    -- v2.1: ZBB Preadmission Screening
    zbb_screening_date DATE,
    zbb_screening_location TEXT,
    zbb_referral_source TEXT,
    zbb_evaluating_csb TEXT,
    zbb_csb_of_residence TEXT,
    zbb_csb_contacted TEXT,
    zbb_reach_contacted TEXT,
    zbb_eco TEXT,
    zbb_disposition TEXT,
    zbb_currently_in_treatment TEXT,
    zbb_history_of_treatment TEXT,
    zbb_prescreener_diagnosis TEXT,
    zbb_prescreener_diagnosis_type TEXT,
    zbb_symptoms TEXT,
    zbb_capacity TEXT,
    zbb_preadmission_transaction_type TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Diagnoses (DG1 - repeatable)
CREATE TABLE IF NOT EXISTS diagnoses (
    id SERIAL PRIMARY KEY,
    patient_id INTEGER REFERENCES patients(id) ON DELETE CASCADE,
    visit_id INTEGER REFERENCES patient_visits(id) ON DELETE CASCADE,
    set_id INTEGER NOT NULL,
    diagnosis_code TEXT NOT NULL,
    diagnosis_description TEXT,
    diagnosis_start_date DATE,
    diagnosis_end_date DATE,
    diagnosis_type TEXT DEFAULT 'A',
    created_at TIMESTAMP DEFAULT NOW()
);

-- Procedures (PR1 - repeatable, v2.1)
CREATE TABLE IF NOT EXISTS procedures (
    id SERIAL PRIMARY KEY,
    patient_id INTEGER REFERENCES patients(id) ON DELETE CASCADE,
    visit_id INTEGER REFERENCES patient_visits(id) ON DELETE CASCADE,
    set_id INTEGER NOT NULL,
    procedure_code TEXT NOT NULL,
    coding_system TEXT,
    procedure_date DATE,
    service_modality TEXT,
    associated_diagnosis_code TEXT,
    modifiers TEXT,
    procedure_identifier TEXT,
    action_code TEXT DEFAULT 'A',
    service_location TEXT,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Insurance (IN1 - repeatable)
CREATE TABLE IF NOT EXISTS insurances (
    id SERIAL PRIMARY KEY,
    patient_id INTEGER REFERENCES patients(id) ON DELETE CASCADE,
    set_id INTEGER NOT NULL,
    plan_id TEXT NOT NULL,
    company_id TEXT NOT NULL,
    insurance_type TEXT,
    medicaid_number TEXT,
    plan_effective_date DATE,
    plan_expiration_date DATE,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Batch tracking
CREATE TABLE IF NOT EXISTS batches (
    id SERIAL PRIMARY KEY,
    batch_id TEXT UNIQUE NOT NULL,
    status TEXT DEFAULT 'pending',
    total_records INTEGER DEFAULT 0,
    valid_records INTEGER DEFAULT 0,
    rejected_records INTEGER DEFAULT 0,
    hl7_file_path TEXT,
    started_at TIMESTAMP,
    completed_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Validation errors
CREATE TABLE IF NOT EXISTS validation_errors (
    id SERIAL PRIMARY KEY,
    batch_id INTEGER REFERENCES batches(id) ON DELETE CASCADE,
    patient_id INTEGER REFERENCES patients(id) ON DELETE SET NULL,
    visit_id INTEGER REFERENCES patient_visits(id) ON DELETE SET NULL,
    rule_id TEXT NOT NULL,
    field TEXT,
    segment TEXT,
    severity TEXT NOT NULL,
    message TEXT NOT NULL,
    value TEXT,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Change tracking (enhanced for ETL)
CREATE TABLE IF NOT EXISTS change_log (
    id SERIAL PRIMARY KEY,
    table_name TEXT NOT NULL,
    record_id INTEGER NOT NULL,
    patient_id INTEGER,
    operation TEXT NOT NULL,
    message_type TEXT, -- 'A01', 'A03', 'A08'
    source_modified_at TIMESTAMP,
    processed BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT NOW()
);

-- ETL sync status tracking
CREATE TABLE IF NOT EXISTS etl_sync_status (
    id SERIAL PRIMARY KEY,
    last_sync_timestamp TIMESTAMP NOT NULL,
    records_detected INTEGER DEFAULT 0,
    a01_count INTEGER DEFAULT 0,
    a03_count INTEGER DEFAULT 0,
    a08_count INTEGER DEFAULT 0,
    sync_duration_ms INTEGER,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Scheduler config
CREATE TABLE IF NOT EXISTS scheduler_config (
    id INTEGER PRIMARY KEY DEFAULT 1,
    enabled BOOLEAN DEFAULT TRUE,
    interval_hours INTEGER DEFAULT 2,
    last_run TIMESTAMP,
    next_run TIMESTAMP
);

-- Lookups
CREATE TABLE IF NOT EXISTS lookups (
    id SERIAL PRIMARY KEY,
    lookup_type TEXT NOT NULL,
    code TEXT NOT NULL,
    description TEXT NOT NULL,
    active BOOLEAN DEFAULT TRUE,
    UNIQUE(lookup_type, code)
);

-- Batch schedule
CREATE TABLE IF NOT EXISTS batch_schedule (
    id SERIAL PRIMARY KEY,
    schedule_name TEXT NOT NULL UNIQUE,
    run_time TEXT NOT NULL,
    enabled BOOLEAN DEFAULT TRUE,
    last_run TIMESTAMP,
    next_run TIMESTAMP,
    description TEXT,
    created_at TIMESTAMP DEFAULT NOW()
);

-- HL7 Messages
CREATE TABLE IF NOT EXISTS hl7_messages (
    id SERIAL PRIMARY KEY,
    batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
    patient_id INTEGER REFERENCES patients(id) ON DELETE SET NULL,
    visit_id INTEGER REFERENCES patient_visits(id) ON DELETE SET NULL,
    message_control_id TEXT UNIQUE NOT NULL,
    message_type TEXT NOT NULL,
    hl7_content TEXT NOT NULL,
    status TEXT DEFAULT 'pending',
    validation_status TEXT DEFAULT 'pending',
    validation_errors_json TEXT,
    sent_at TIMESTAMP,
    ack_received_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- ACK responses
CREATE TABLE IF NOT EXISTS hl7_ack_responses (
    id SERIAL PRIMARY KEY,
    message_id INTEGER NOT NULL REFERENCES hl7_messages(id) ON DELETE CASCADE,
    ack_code TEXT NOT NULL,
    ack_type TEXT,
    error_code TEXT,
    error_segment TEXT,
    error_field TEXT,
    error_message TEXT,
    raw_ack TEXT,
    received_at TIMESTAMP DEFAULT NOW(),
    processed BOOLEAN DEFAULT FALSE,
    processed_at TIMESTAMP
);

-- Rejection queue
CREATE TABLE IF NOT EXISTS rejection_queue (
    id SERIAL PRIMARY KEY,
    message_id INTEGER REFERENCES hl7_messages(id) ON DELETE SET NULL,
    batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
    patient_id INTEGER REFERENCES patients(id) ON DELETE SET NULL,
    visit_id INTEGER REFERENCES patient_visits(id) ON DELETE SET NULL,
    error_source TEXT NOT NULL,
    error_category TEXT NOT NULL,
    error_code TEXT,
    error_field TEXT,
    error_segment TEXT,
    error_description TEXT NOT NULL,
    current_value TEXT,
    valid_values_json TEXT,
    suggested_fix TEXT,
    fix_type TEXT,
    status TEXT DEFAULT 'pending',
    priority INTEGER DEFAULT 0,
    assigned_to TEXT,
    fixed_value TEXT,
    fixed_by TEXT,
    fixed_at TIMESTAMP,
    retry_message_id INTEGER REFERENCES hl7_messages(id),
    retry_count INTEGER DEFAULT 0,
    last_retry_at TIMESTAMP,
    dismissed_reason TEXT,
    dismissed_by TEXT,
    dismissed_at TIMESTAMP,
    notes TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Pre-validation results
CREATE TABLE IF NOT EXISTS prevalidation_results (
    id SERIAL PRIMARY KEY,
    batch_id INTEGER REFERENCES batches(id) ON DELETE CASCADE,
    patient_id INTEGER REFERENCES patients(id) ON DELETE SET NULL,
    visit_id INTEGER REFERENCES patient_visits(id) ON DELETE SET NULL,
    validation_passed BOOLEAN DEFAULT FALSE,
    fatal_errors INTEGER DEFAULT 0,
    warning_count INTEGER DEFAULT 0,
    errors_json TEXT,
    warnings_json TEXT,
    validated_at TIMESTAMP DEFAULT NOW(),
    included_in_batch BOOLEAN DEFAULT TRUE
);

-- State agencies
CREATE TABLE IF NOT EXISTS state_agencies (
    id SERIAL PRIMARY KEY,
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    full_name TEXT,
    state_code TEXT NOT NULL,
    agency_type TEXT DEFAULT 'state',
    website_url TEXT,
    spec_url TEXT,
    sftp_endpoint TEXT,
    sftp_port INTEGER DEFAULT 22,
    hl7_version TEXT DEFAULT '2.8',
    message_types TEXT,
    timezone TEXT DEFAULT 'America/New_York',
    active BOOLEAN DEFAULT TRUE,
    last_spec_check TIMESTAMP,
    next_spec_check TIMESTAMP,
    check_frequency_hours INTEGER DEFAULT 168,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Agency contacts
CREATE TABLE IF NOT EXISTS state_agency_contacts (
    id SERIAL PRIMARY KEY,
    agency_id INTEGER REFERENCES state_agencies(id) ON DELETE CASCADE,
    contact_type TEXT NOT NULL,
    name TEXT NOT NULL,
    title TEXT,
    email TEXT NOT NULL,
    phone TEXT,
    notify_on_spec_change BOOLEAN DEFAULT TRUE,
    notify_on_breaking_change BOOLEAN DEFAULT TRUE,
    notify_on_implementation BOOLEAN DEFAULT FALSE,
    active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Internal stakeholders
CREATE TABLE IF NOT EXISTS internal_stakeholders (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    role TEXT,
    notification_preferences TEXT,
    active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Stakeholder-Agency assignments
CREATE TABLE IF NOT EXISTS stakeholder_agency_assignments (
    id SERIAL PRIMARY KEY,
    stakeholder_id INTEGER REFERENCES internal_stakeholders(id) ON DELETE CASCADE,
    agency_id INTEGER REFERENCES state_agencies(id) ON DELETE CASCADE,
    assignment_type TEXT DEFAULT 'primary',
    UNIQUE(stakeholder_id, agency_id)
);

-- Spec documents
CREATE TABLE IF NOT EXISTS spec_documents (
    id SERIAL PRIMARY KEY,
    agency_id INTEGER REFERENCES state_agencies(id) ON DELETE CASCADE,
    document_type TEXT NOT NULL,
    title TEXT NOT NULL,
    version TEXT,
    effective_date DATE,
    expiration_date DATE,
    file_name TEXT,
    file_path TEXT,
    file_hash TEXT,
    file_size INTEGER,
    mime_type TEXT,
    source_url TEXT,
    upload_method TEXT,
    ai_processed BOOLEAN DEFAULT FALSE,
    ai_processed_at TIMESTAMP,
    ai_extraction_json TEXT,
    status TEXT DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT NOW(),
    uploaded_by TEXT,
    UNIQUE(agency_id, title, version)
);

-- Agency code tables
CREATE TABLE IF NOT EXISTS agency_code_tables (
    id SERIAL PRIMARY KEY,
    agency_id INTEGER REFERENCES state_agencies(id) ON DELETE CASCADE,
    document_id INTEGER REFERENCES spec_documents(id) ON DELETE SET NULL,
    table_name TEXT NOT NULL,
    hl7_segment TEXT,
    hl7_field TEXT,
    description TEXT,
    version TEXT,
    effective_date DATE,
    status TEXT DEFAULT 'active',
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Code table values
CREATE TABLE IF NOT EXISTS agency_code_values (
    id SERIAL PRIMARY KEY,
    code_table_id INTEGER REFERENCES agency_code_tables(id) ON DELETE CASCADE,
    code TEXT NOT NULL,
    description TEXT NOT NULL,
    display_text TEXT,
    effective_date DATE,
    end_date DATE,
    sort_order INTEGER,
    active BOOLEAN DEFAULT TRUE,
    notes TEXT,
    UNIQUE(code_table_id, code)
);

-- Field definitions
CREATE TABLE IF NOT EXISTS agency_field_definitions (
    id SERIAL PRIMARY KEY,
    agency_id INTEGER REFERENCES state_agencies(id) ON DELETE CASCADE,
    document_id INTEGER REFERENCES spec_documents(id) ON DELETE SET NULL,
    hl7_segment TEXT NOT NULL,
    hl7_field TEXT NOT NULL,
    field_name TEXT NOT NULL,
    data_type TEXT,
    max_length INTEGER,
    min_length INTEGER,
    required_for TEXT,
    conditional_logic TEXT,
    default_value TEXT,
    code_table_id INTEGER REFERENCES agency_code_tables(id),
    validation_regex TEXT,
    validation_description TEXT,
    notes TEXT,
    status TEXT DEFAULT 'active',
    created_at TIMESTAMP DEFAULT NOW()
);

-- Data mappings
CREATE TABLE IF NOT EXISTS agency_data_mappings (
    id SERIAL PRIMARY KEY,
    agency_id INTEGER REFERENCES state_agencies(id) ON DELETE CASCADE,
    source_system TEXT DEFAULT 'NextGen',
    source_field TEXT NOT NULL,
    source_table TEXT,
    target_segment TEXT NOT NULL,
    target_field TEXT NOT NULL,
    transform_type TEXT,
    transform_config TEXT,
    code_table_id INTEGER REFERENCES agency_code_tables(id),
    implementation_status TEXT DEFAULT 'not_started',
    notes TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Spec changes
CREATE TABLE IF NOT EXISTS spec_changes (
    id SERIAL PRIMARY KEY,
    agency_id INTEGER REFERENCES state_agencies(id) ON DELETE CASCADE,
    old_document_id INTEGER REFERENCES spec_documents(id),
    new_document_id INTEGER REFERENCES spec_documents(id),
    change_type TEXT NOT NULL,
    severity TEXT NOT NULL,
    affected_segment TEXT,
    affected_field TEXT,
    old_value TEXT,
    new_value TEXT,
    description TEXT NOT NULL,
    ai_analysis TEXT,
    technical_requirements TEXT,
    implementation_effort TEXT,
    status TEXT DEFAULT 'detected',
    reviewed_by TEXT,
    reviewed_at TIMESTAMP,
    approved_by TEXT,
    approved_at TIMESTAMP,
    implemented_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW()
);

-- URL monitors
CREATE TABLE IF NOT EXISTS url_monitors (
    id SERIAL PRIMARY KEY,
    agency_id INTEGER REFERENCES state_agencies(id) ON DELETE CASCADE,
    url TEXT NOT NULL,
    monitor_type TEXT DEFAULT 'page_change',
    css_selector TEXT,
    check_frequency_hours INTEGER DEFAULT 24,
    last_check TIMESTAMP,
    last_hash TEXT,
    last_modified TEXT,
    etag TEXT,
    enabled BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Notification queue
CREATE TABLE IF NOT EXISTS notification_queue (
    id SERIAL PRIMARY KEY,
    notification_type TEXT NOT NULL,
    recipient_type TEXT NOT NULL,
    recipient_id INTEGER,
    recipient_email TEXT NOT NULL,
    subject TEXT NOT NULL,
    body_html TEXT NOT NULL,
    body_text TEXT,
    related_agency_id INTEGER REFERENCES state_agencies(id),
    related_change_id INTEGER REFERENCES spec_changes(id),
    status TEXT DEFAULT 'pending',
    sent_at TIMESTAMP,
    error_message TEXT,
    retry_count INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Implementation history
CREATE TABLE IF NOT EXISTS implementation_history (
    id SERIAL PRIMARY KEY,
    agency_id INTEGER REFERENCES state_agencies(id) ON DELETE CASCADE,
    change_id INTEGER REFERENCES spec_changes(id),
    document_id INTEGER REFERENCES spec_documents(id),
    action_type TEXT NOT NULL,
    description TEXT NOT NULL,
    performed_by TEXT,
    snapshot_data TEXT,
    can_rollback BOOLEAN DEFAULT FALSE,
    rolled_back BOOLEAN DEFAULT FALSE,
    rolled_back_at TIMESTAMP,
    rolled_back_by TEXT,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Pipeline logs
CREATE TABLE IF NOT EXISTS pipeline_logs (
    id SERIAL PRIMARY KEY,
    batch_id TEXT,
    run_id TEXT NOT NULL,
    event_type TEXT NOT NULL,
    phase TEXT,
    level TEXT DEFAULT 'info',
    message TEXT NOT NULL,
    details TEXT,
    error_code TEXT,
    error_stack TEXT,
    environment_mode TEXT,
    records_processed INTEGER,
    records_valid INTEGER,
    records_rejected INTEGER,
    duration_ms INTEGER,
    created_at TIMESTAMP DEFAULT NOW()
);

-- AI audit log
CREATE TABLE IF NOT EXISTS ai_audit_log (
    id SERIAL PRIMARY KEY,
    request_type TEXT NOT NULL,
    request_input TEXT NOT NULL,
    response_summary TEXT,
    action_taken TEXT DEFAULT 'none',
    model_used TEXT,
    tokens_input INTEGER,
    tokens_output INTEGER,
    response_time_ms INTEGER,
    user_session TEXT,
    ip_address TEXT,
    success BOOLEAN DEFAULT TRUE,
    error_message TEXT,
    related_patient_id INTEGER,
    related_batch_id INTEGER,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_patients_consumer_id ON patients(consumer_id);
CREATE INDEX IF NOT EXISTS idx_visits_patient_id ON patient_visits(patient_id);
CREATE INDEX IF NOT EXISTS idx_visits_admission_date ON patient_visits(admission_date);
CREATE INDEX IF NOT EXISTS idx_zaa_patient_id ON zaa_segments(patient_id);
CREATE INDEX IF NOT EXISTS idx_zaa_visit_id ON zaa_segments(visit_id);
CREATE INDEX IF NOT EXISTS idx_diagnoses_patient_id ON diagnoses(patient_id);
CREATE INDEX IF NOT EXISTS idx_insurances_patient_id ON insurances(patient_id);
CREATE INDEX IF NOT EXISTS idx_procedures_patient_id ON procedures(patient_id);
CREATE INDEX IF NOT EXISTS idx_procedures_visit_id ON procedures(visit_id);
CREATE INDEX IF NOT EXISTS idx_batches_status ON batches(status);
CREATE INDEX IF NOT EXISTS idx_change_log_processed ON change_log(processed);
CREATE INDEX IF NOT EXISTS idx_lookups_type ON lookups(lookup_type);
CREATE INDEX IF NOT EXISTS idx_hl7_messages_batch ON hl7_messages(batch_id);
CREATE INDEX IF NOT EXISTS idx_hl7_messages_status ON hl7_messages(status);
CREATE INDEX IF NOT EXISTS idx_hl7_messages_control_id ON hl7_messages(message_control_id);
CREATE INDEX IF NOT EXISTS idx_rejection_queue_batch ON rejection_queue(batch_id);
CREATE INDEX IF NOT EXISTS idx_rejection_queue_status ON rejection_queue(status);
CREATE INDEX IF NOT EXISTS idx_pipeline_logs_run_id ON pipeline_logs(run_id);
CREATE INDEX IF NOT EXISTS idx_pipeline_logs_level ON pipeline_logs(level);
CREATE INDEX IF NOT EXISTS idx_ai_audit_request_type ON ai_audit_log(request_type);
CREATE INDEX IF NOT EXISTS idx_ai_audit_created_at ON ai_audit_log(created_at);
CREATE INDEX IF NOT EXISTS idx_spec_documents_agency ON spec_documents(agency_id);
CREATE INDEX IF NOT EXISTS idx_spec_changes_agency ON spec_changes(agency_id);
CREATE INDEX IF NOT EXISTS idx_patients_ng_modify_timestamp ON patients(ng_modify_timestamp) WHERE ng_modify_timestamp IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_patient_visits_ng_modify_timestamp ON patient_visits(ng_modify_timestamp) WHERE ng_modify_timestamp IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_patient_visits_extraction_id ON patient_visits(extraction_id) WHERE extraction_id IS NOT NULL;

-- ============================================
-- Pre-flight Validation Tables
-- Two-phase batch workflow (preflight -> submission)
-- ============================================

-- Pre-flight batches (separate from submission batches)
CREATE TABLE IF NOT EXISTS preflight_batches (
    id SERIAL PRIMARY KEY,
    preflight_id TEXT UNIQUE NOT NULL,
    status TEXT DEFAULT 'pending',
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
    valid_values_json TEXT,
    fixed_value TEXT,
    fixed_at TIMESTAMP,
    fixed_by TEXT,
    status TEXT DEFAULT 'pending',
    priority INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Notification tracking for preflight
CREATE TABLE IF NOT EXISTS preflight_notifications (
    id SERIAL PRIMARY KEY,
    preflight_batch_id INTEGER REFERENCES preflight_batches(id) ON DELETE CASCADE,
    notification_type TEXT NOT NULL,
    recipient TEXT,
    recipient_email TEXT,
    file_path TEXT,
    api_endpoint TEXT,
    payload_json TEXT,
    sent_at TIMESTAMP,
    status TEXT DEFAULT 'pending',
    error_message TEXT,
    retry_count INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Preflight indexes
CREATE INDEX IF NOT EXISTS idx_preflight_batches_status ON preflight_batches(status);
CREATE INDEX IF NOT EXISTS idx_preflight_batches_created ON preflight_batches(created_at);
CREATE INDEX IF NOT EXISTS idx_preflight_error_status_batch ON preflight_error_status(preflight_batch_id);
CREATE INDEX IF NOT EXISTS idx_preflight_error_status_status ON preflight_error_status(status);
CREATE INDEX IF NOT EXISTS idx_preflight_notifications_batch ON preflight_notifications(preflight_batch_id);

-- =============================================================================
-- EHR Integration Tables (v1 API — SP1 wrapper script → Pryzma)
-- =============================================================================

-- EHR API Keys — per-CSB authentication for /api/v1/* endpoints
CREATE TABLE IF NOT EXISTS ehr_api_keys (
    id SERIAL PRIMARY KEY,
    api_key TEXT UNIQUE NOT NULL,
    agency_code TEXT NOT NULL,
    csb_name TEXT NOT NULL,
    ehr_system TEXT,                          -- 'NextGen', 'Credible', 'Netsmart', etc.
    enabled BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW(),
    last_used_at TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ehr_api_keys_key ON ehr_api_keys(api_key);
CREATE INDEX IF NOT EXISTS idx_ehr_api_keys_agency ON ehr_api_keys(agency_code);

-- EHR Extraction Log — tracks every POST /api/v1/extract call
CREATE TABLE IF NOT EXISTS ehr_extractions (
    id SERIAL PRIMARY KEY,
    extraction_id TEXT UNIQUE NOT NULL,
    api_key_id INTEGER REFERENCES ehr_api_keys(id),
    agency_code TEXT NOT NULL,
    extraction_run_id TEXT,                   -- SP1's run ID (e.g., RUN-20260210-103000)
    total_records INTEGER DEFAULT 0,
    accepted_records INTEGER DEFAULT 0,
    rejected_records INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ehr_extractions_agency ON ehr_extractions(agency_code);
CREATE INDEX IF NOT EXISTS idx_ehr_extractions_created ON ehr_extractions(created_at);

-- ============================================
-- Multi-Agency Platform Tables (from migration 003)
-- Converts Pryzma SRE from single-agency (DBHDS) to multi-agency platform
-- ============================================

-- Customers: Links an organization (e.g., Fairfax CSB, Assets) to a state agency
CREATE TABLE IF NOT EXISTS customers (
    id SERIAL PRIMARY KEY,
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    short_name TEXT,
    agency_id INTEGER NOT NULL REFERENCES state_agencies(id),
    state_code TEXT NOT NULL,
    ehr_system TEXT,
    ehr_version TEXT,
    submission_format TEXT NOT NULL DEFAULT 'hl7_v28',
    agency_reporting_code TEXT,
    timezone TEXT DEFAULT 'America/New_York',
    active BOOLEAN DEFAULT TRUE,
    config_json JSONB DEFAULT '{}',
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customers_code ON customers(code);
CREATE INDEX IF NOT EXISTS idx_customers_agency ON customers(agency_id);
CREATE INDEX IF NOT EXISTS idx_customers_active ON customers(active) WHERE active = TRUE;

-- Validation Rules: DB-driven business rules per agency
CREATE TABLE IF NOT EXISTS validation_rules (
    id SERIAL PRIMARY KEY,
    agency_id INTEGER NOT NULL REFERENCES state_agencies(id),
    rule_code TEXT NOT NULL,
    rule_number INTEGER,
    rule_type TEXT NOT NULL,
    severity TEXT NOT NULL DEFAULT 'FATAL',
    field_name TEXT NOT NULL,
    segment TEXT,
    field_number TEXT,
    applies_to_message_types TEXT[],
    description TEXT NOT NULL,
    error_message_template TEXT,
    required BOOLEAN DEFAULT FALSE,
    code_table_name TEXT,
    validation_regex TEXT,
    min_length INTEGER,
    max_length INTEGER,
    condition_json JSONB,
    custom_validator_key TEXT,
    active BOOLEAN DEFAULT TRUE,
    version TEXT DEFAULT '1.0',
    effective_date DATE,
    end_date DATE,
    source_document TEXT,
    notes TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(agency_id, rule_code)
);

CREATE INDEX IF NOT EXISTS idx_validation_rules_agency ON validation_rules(agency_id);
CREATE INDEX IF NOT EXISTS idx_validation_rules_field ON validation_rules(field_name);
CREATE INDEX IF NOT EXISTS idx_validation_rules_type ON validation_rules(rule_type);
CREATE INDEX IF NOT EXISTS idx_validation_rules_active ON validation_rules(active) WHERE active = TRUE;

-- Submission Configs: Format and transport configuration per agency
CREATE TABLE IF NOT EXISTS submission_configs (
    id SERIAL PRIMARY KEY,
    agency_id INTEGER NOT NULL REFERENCES state_agencies(id),
    format_type TEXT NOT NULL,
    transport_type TEXT NOT NULL,
    endpoint_url TEXT,
    endpoint_port INTEGER,
    auth_type TEXT,
    auth_config_json JSONB DEFAULT '{}',
    file_naming_pattern TEXT,
    batch_schedule_json JSONB,
    retry_config_json JSONB DEFAULT '{"attempts": 3, "delay_ms": 1000}',
    active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_submission_configs_agency ON submission_configs(agency_id);

-- Add customer_id to existing tables (nullable for backward compatibility)
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'patients' AND column_name = 'customer_id') THEN
        ALTER TABLE patients ADD COLUMN customer_id INTEGER REFERENCES customers(id);
    END IF;
END $$;
CREATE INDEX IF NOT EXISTS idx_patients_customer ON patients(customer_id);

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'batches' AND column_name = 'customer_id') THEN
        ALTER TABLE batches ADD COLUMN customer_id INTEGER REFERENCES customers(id);
    END IF;
END $$;
CREATE INDEX IF NOT EXISTS idx_batches_customer ON batches(customer_id);

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'rejection_queue' AND column_name = 'customer_id') THEN
        ALTER TABLE rejection_queue ADD COLUMN customer_id INTEGER REFERENCES customers(id);
    END IF;
END $$;
CREATE INDEX IF NOT EXISTS idx_rejection_queue_customer ON rejection_queue(customer_id);

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'pipeline_logs' AND column_name = 'customer_id') THEN
        ALTER TABLE pipeline_logs ADD COLUMN customer_id INTEGER REFERENCES customers(id);
    END IF;
END $$;
CREATE INDEX IF NOT EXISTS idx_pipeline_logs_customer ON pipeline_logs(customer_id);

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'preflight_batches' AND column_name = 'customer_id') THEN
        ALTER TABLE preflight_batches ADD COLUMN customer_id INTEGER REFERENCES customers(id);
    END IF;
END $$;
CREATE INDEX IF NOT EXISTS idx_preflight_batches_customer ON preflight_batches(customer_id);

-- =============================================================================
-- Metadata Architecture Tables (Keith's Issue 1 — Steps 1-4)
-- Three-table field catalog for metadata-driven EHR intake and agency output
-- =============================================================================

-- Field Catalog: Canonical Pryzma data element registry
CREATE TABLE IF NOT EXISTS field_catalog (
    id SERIAL PRIMARY KEY,
    pryzma_table TEXT NOT NULL,
    pryzma_column TEXT NOT NULL,
    display_name TEXT NOT NULL,
    data_type TEXT NOT NULL DEFAULT 'text',
    hl7_segment TEXT,
    code_table_name TEXT,
    required_default BOOLEAN DEFAULT FALSE,
    description TEXT,
    validation_key TEXT,
    active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(pryzma_table, pryzma_column)
);

CREATE INDEX IF NOT EXISTS idx_field_catalog_table ON field_catalog(pryzma_table);
CREATE INDEX IF NOT EXISTS idx_field_catalog_segment ON field_catalog(hl7_segment);
CREATE INDEX IF NOT EXISTS idx_field_catalog_validation_key ON field_catalog(validation_key) WHERE validation_key IS NOT NULL;

-- EHR Field Mappings: Inbound mapping per EHR system
CREATE TABLE IF NOT EXISTS ehr_field_mappings (
    id SERIAL PRIMARY KEY,
    field_catalog_id INTEGER NOT NULL REFERENCES field_catalog(id),
    ehr_system TEXT NOT NULL,
    source_type TEXT NOT NULL DEFAULT 'api',
    source_field_name TEXT NOT NULL,
    source_table TEXT,
    source_column TEXT,
    transform_type TEXT DEFAULT 'direct',
    transform_notes TEXT,
    active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(field_catalog_id, ehr_system, source_type)
);

CREATE INDEX IF NOT EXISTS idx_ehr_field_mappings_ehr ON ehr_field_mappings(ehr_system, source_type);
CREATE INDEX IF NOT EXISTS idx_ehr_field_mappings_catalog ON ehr_field_mappings(field_catalog_id);

-- Agency Field Mappings: Outbound mapping per reporting agency
CREATE TABLE IF NOT EXISTS agency_field_mappings (
    id SERIAL PRIMARY KEY,
    field_catalog_id INTEGER NOT NULL REFERENCES field_catalog(id),
    agency_id INTEGER NOT NULL REFERENCES state_agencies(id),
    target_format TEXT NOT NULL,
    target_segment TEXT NOT NULL,
    target_field TEXT,
    target_position INTEGER,
    target_subposition TEXT,
    required_by_agency BOOLEAN DEFAULT FALSE,
    notes TEXT,
    active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(field_catalog_id, agency_id, target_format)
);

CREATE INDEX IF NOT EXISTS idx_agency_field_mappings_agency ON agency_field_mappings(agency_id, target_format);
CREATE INDEX IF NOT EXISTS idx_agency_field_mappings_catalog ON agency_field_mappings(field_catalog_id);

-- =============================================================================
-- Users + Audit Trail (Migration 011 — Keith Issue 2)
-- =============================================================================

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'viewer',
    customer_id INTEGER REFERENCES customers(id),
    active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_customer ON users(customer_id);
CREATE INDEX IF NOT EXISTS idx_users_active ON users(active) WHERE active = TRUE;

-- Audit trail columns on existing tables
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'batches' AND column_name = 'initiated_by_user_id') THEN
        ALTER TABLE batches ADD COLUMN initiated_by_user_id INTEGER REFERENCES users(id);
    END IF;
END $$;
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'batches' AND column_name = 'trigger_type') THEN
        ALTER TABLE batches ADD COLUMN trigger_type TEXT DEFAULT 'manual';
    END IF;
END $$;
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'preflight_batches' AND column_name = 'initiated_by_user_id') THEN
        ALTER TABLE preflight_batches ADD COLUMN initiated_by_user_id INTEGER REFERENCES users(id);
    END IF;
END $$;
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'hl7_ack_responses' AND column_name = 'processed_by_user_id') THEN
        ALTER TABLE hl7_ack_responses ADD COLUMN processed_by_user_id INTEGER REFERENCES users(id);
    END IF;
END $$;
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'pipeline_logs' AND column_name = 'user_id') THEN
        ALTER TABLE pipeline_logs ADD COLUMN user_id INTEGER REFERENCES users(id);
    END IF;
END $$;
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'rejection_queue' AND column_name = 'assigned_to_user_id') THEN
        ALTER TABLE rejection_queue ADD COLUMN assigned_to_user_id INTEGER REFERENCES users(id);
    END IF;
END $$;
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'rejection_queue' AND column_name = 'fixed_by_user_id') THEN
        ALTER TABLE rejection_queue ADD COLUMN fixed_by_user_id INTEGER REFERENCES users(id);
    END IF;
END $$;
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'rejection_queue' AND column_name = 'dismissed_by_user_id') THEN
        ALTER TABLE rejection_queue ADD COLUMN dismissed_by_user_id INTEGER REFERENCES users(id);
    END IF;
END $$;
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'preflight_error_status' AND column_name = 'fixed_by_user_id') THEN
        ALTER TABLE preflight_error_status ADD COLUMN fixed_by_user_id INTEGER REFERENCES users(id);
    END IF;
END $$;

-- =============================================================================
-- Rule Dependencies + Cascade Validation (Migration 012 — Keith Issue 3)
-- =============================================================================

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'validation_rules' AND column_name = 'depends_on_rule') THEN
        ALTER TABLE validation_rules ADD COLUMN depends_on_rule TEXT;
    END IF;
END $$;
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'validation_rules' AND column_name = 'error_group') THEN
        ALTER TABLE validation_rules ADD COLUMN error_group TEXT;
    END IF;
END $$;
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'validation_rules' AND column_name = 'execution_order') THEN
        ALTER TABLE validation_rules ADD COLUMN execution_order INTEGER DEFAULT 100;
    END IF;
END $$;
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'validation_rules' AND column_name = 'root_cause_message') THEN
        ALTER TABLE validation_rules ADD COLUMN root_cause_message TEXT;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_validation_rules_exec_order ON validation_rules(agency_id, execution_order);
