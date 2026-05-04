-- Pryzma SRE Oregon - PostgreSQL Schema
-- Oregon ROADS EDI v2 State Reporting
-- ============================================

-- ============================================
-- Provider / Facility Registration
-- ============================================

CREATE TABLE IF NOT EXISTS providers (
  id SERIAL PRIMARY KEY,
  facility_id VARCHAR(15) UNIQUE,              -- 9-digit MMIS ID (or up to 15)
  roads_id VARCHAR(10),                         -- OHA-assigned ROADS ID
  agency_name VARCHAR(200) NOT NULL,
  facility_name VARCHAR(200),
  contact_name VARCHAR(100) NOT NULL,
  contact_phone VARCHAR(20) NOT NULL,
  contact_email VARCHAR(200),
  sftp_username VARCHAR(100),
  ehr_system VARCHAR(50) NOT NULL DEFAULT 'CareLogic',
  certification_status VARCHAR(20) NOT NULL DEFAULT 'pending',
  active BOOLEAN NOT NULL DEFAULT true,
  config_json JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- EHR API Keys (for EHR push integration)
-- ============================================

CREATE TABLE IF NOT EXISTS ehr_api_keys (
  id SERIAL PRIMARY KEY,
  api_key VARCHAR(256) UNIQUE NOT NULL,
  provider_id INTEGER REFERENCES providers(id),
  facility_id VARCHAR(15),
  ehr_system VARCHAR(50),
  enabled BOOLEAN NOT NULL DEFAULT true,
  last_used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- Client Profile Data (CPD segment)
-- ============================================

CREATE TABLE IF NOT EXISTS client_profiles (
  id SERIAL PRIMARY KEY,
  provider_id INTEGER REFERENCES providers(id),
  facility_id VARCHAR(15) NOT NULL,
  roads_id VARCHAR(10),
  client_id VARCHAR(20) NOT NULL,
  client_medicaid_id VARCHAR(8),

  -- Demographics
  last_name VARCHAR(60) NOT NULL,
  first_name VARCHAR(35) NOT NULL,
  middle_name VARCHAR(25),
  last_name_at_birth VARCHAR(60),
  suffix VARCHAR(10),
  aliases JSONB DEFAULT '[]',              -- Array of {type, first, middle, last}
  date_of_birth VARCHAR(8) NOT NULL,       -- CCYYMMDD
  ssn VARCHAR(9),

  -- Location
  county_of_residence VARCHAR(2) NOT NULL,
  county_of_responsibility VARCHAR(2) NOT NULL,
  zip_code_of_residence VARCHAR(5),

  -- Identity
  gender_identity VARCHAR(2) NOT NULL,
  gender_identity_specified VARCHAR(100),
  marital_status VARCHAR(20),
  primary_race_ethnicity VARCHAR(4),
  open_race_ethnicity VARCHAR(200),
  race_ethnicity_identity TEXT,            -- Pipe-delimited multi-value
  other_specified_race_ethnicity VARCHAR(200),
  veteran VARCHAR(3),

  -- Status
  client_tx_status VARCHAR(2) NOT NULL,
  competitive_employment VARCHAR(2),
  living_arrangement VARCHAR(2),
  date_changed_living_arrangement VARCHAR(8),
  assessment_screening_date VARCHAR(8),
  screening_time VARCHAR(4),

  -- Tracking
  treatment_type VARCHAR(30) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),

  UNIQUE(facility_id, client_id)
);

-- ============================================
-- Behavioral Health Data (BHD segment)
-- ============================================

CREATE TABLE IF NOT EXISTS behavioral_health_data (
  id SERIAL PRIMARY KEY,
  client_profile_id INTEGER REFERENCES client_profiles(id) ON DELETE CASCADE,
  sid_number VARCHAR(20),
  odl_oi_number VARCHAR(20),
  state_of_residence VARCHAR(2),
  tribal_affiliation TEXT,                 -- Pipe-delimited
  bh_date_of_admission VARCHAR(8) NOT NULL,
  total_dependents INTEGER DEFAULT 0,
  child_dependents INTEGER DEFAULT 0,
  treatment_plan_indicators TEXT,          -- Pipe-delimited
  source_of_income VARCHAR(50),
  estimated_gross_monthly_income INTEGER,
  legal_status TEXT,
  referred_from TEXT,
  referred_to TEXT,
  primary_health_insurance VARCHAR(2),
  expected_source_of_payment TEXT,
  tobacco_use VARCHAR(3),
  pregnant VARCHAR(5),
  arrests_past_month INTEGER DEFAULT 0,
  total_arrests INTEGER DEFAULT 0,
  total_duii_arrests INTEGER DEFAULT 0,
  peer_delivered_services VARCHAR(2),
  years_of_education VARCHAR(2),
  diagnosis TEXT,                          -- Pipe-delimited ICD-10
  gaf_score INTEGER,
  bh_discharge_date VARCHAR(8),
  last_seen_date VARCHAR(8),
  substance_use_reported VARCHAR(2),
  last_date_substance_use VARCHAR(8),
  treatment_service_setting VARCHAR(2),
  treatment_type_code VARCHAR(2),
  service_elements JSONB DEFAULT '[]',    -- [{program, start_date, end_date}]
  rendering_provider_id VARCHAR(20),
  community_restoration_start VARCHAR(8),
  community_restoration_end VARCHAR(8),
  duii_service_type VARCHAR(2),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- Addiction Detail Data (ADD segment)
-- ============================================

CREATE TABLE IF NOT EXISTS addiction_details (
  id SERIAL PRIMARY KEY,
  client_profile_id INTEGER REFERENCES client_profiles(id) ON DELETE CASCADE,
  substance_problems JSONB NOT NULL DEFAULT '[]',  -- [{substance, age, freq, route, mat}]
  addiction_assessed_loc VARCHAR(2),
  addiction_current_loc VARCHAR(2),
  frequency_self_help VARCHAR(2),
  positive_tests INTEGER DEFAULT 0,
  children_in_residential JSONB DEFAULT '[]',
  duii_completion_date VARCHAR(8),
  sud_discharge_date VARCHAR(8),
  client_last_contact_sud VARCHAR(8),
  sud_admission_date VARCHAR(8),
  sud_treatment_status VARCHAR(2),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- Mental Health Crisis Data (MCD segment)
-- ============================================

CREATE TABLE IF NOT EXISTS mental_health_crises (
  id SERIAL PRIMARY KEY,
  client_profile_id INTEGER REFERENCES client_profiles(id) ON DELETE CASCADE,
  legal_status TEXT,
  referred_from TEXT,
  referred_to TEXT,
  primary_health_insurance VARCHAR(2),
  date_of_service VARCHAR(8) NOT NULL,
  place_of_service VARCHAR(2) NOT NULL,
  diagnosis TEXT,
  time_of_service VARCHAR(4) NOT NULL,
  danger_suicide VARCHAR(1) NOT NULL,
  danger_self_harm VARCHAR(1) NOT NULL,
  danger_others VARCHAR(1) NOT NULL,
  danger_property VARCHAR(1) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- Mobile Crisis Data (MOB segment)
-- ============================================

CREATE TABLE IF NOT EXISTS mobile_crises (
  id SERIAL PRIMARY KEY,
  client_profile_id INTEGER REFERENCES client_profiles(id) ON DELETE CASCADE,
  known_idd VARCHAR(2),
  caller_requesting_dispatch VARCHAR(2),
  caller_specified VARCHAR(100),
  response_location_zip VARCHAR(5),
  dispatch_location VARCHAR(2),
  responder VARCHAR(2),
  reason_for_dispatch VARCHAR(2),
  date_received_call VARCHAR(8),
  time_received_call VARCHAR(4),
  dispatch_date VARCHAR(8),
  dispatch_time VARCHAR(4),
  date_arrived VARCHAR(8),
  time_arrived VARCHAR(4),
  date_departure VARCHAR(8),
  time_departure VARCHAR(4),
  ert_checkin_completed VARCHAR(2),
  ert_checkin_not_completed_reason VARCHAR(2),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- Involuntary Service Data (INS segment)
-- ============================================

CREATE TABLE IF NOT EXISTS involuntary_services (
  id SERIAL PRIMARY KEY,
  client_profile_id INTEGER REFERENCES client_profiles(id) ON DELETE CASCADE,
  service_status VARCHAR(1) NOT NULL,
  type_of_petition VARCHAR(1) NOT NULL,
  date_of_petition VARCHAR(8) NOT NULL,
  hearing_recommended VARCHAR(1) NOT NULL,
  reason_for_hearing TEXT,
  date_of_commitment VARCHAR(8),
  disposition_by_judge VARCHAR(1),
  commitment_period VARCHAR(2),
  county_case_number VARCHAR(20),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- Non-Medicaid Service (NMS segment)
-- ============================================

CREATE TABLE IF NOT EXISTS non_medicaid_services (
  id SERIAL PRIMARY KEY,
  provider_id INTEGER REFERENCES providers(id),
  facility_id VARCHAR(15) NOT NULL,
  roads_id VARCHAR(10),
  service_transaction_id VARCHAR(50) NOT NULL UNIQUE,
  client_id VARCHAR(20) NOT NULL,
  service_date VARCHAR(8) NOT NULL,
  procedure_code VARCHAR(10) NOT NULL,
  modifiers TEXT,
  diagnosis TEXT,
  units NUMERIC(10,2) NOT NULL,
  charges NUMERIC(12,2) NOT NULL,
  revenue_code VARCHAR(10),
  service_element TEXT,
  rendering_provider_id VARCHAR(20),
  is_cfaa_funded VARCHAR(2),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- Batch Tracking
-- ============================================

CREATE TABLE IF NOT EXISTS batches (
  id SERIAL PRIMARY KEY,
  batch_number VARCHAR(6) NOT NULL,
  file_type VARCHAR(10) NOT NULL,         -- STATUS or SERVICE
  provider_id INTEGER REFERENCES providers(id),
  facility_id VARCHAR(15) NOT NULL,
  roads_id VARCHAR(10),
  submission_date VARCHAR(8) NOT NULL,
  contact_name VARCHAR(100) NOT NULL,
  contact_phone VARCHAR(20) NOT NULL,
  edi_version VARCHAR(2) NOT NULL DEFAULT '2',
  total_records INTEGER DEFAULT 0,
  total_transactions INTEGER DEFAULT 0,
  accepted_records INTEGER DEFAULT 0,
  rejected_records INTEGER DEFAULT 0,
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  is_certification BOOLEAN NOT NULL DEFAULT false,
  file_name VARCHAR(200),
  file_path TEXT,
  results_xml_path TEXT,
  submitted_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- Rejection Queue (from results.xml parsing)
-- ============================================

-- (Migration: external_ids column on client_profiles for EHR identity tracking
-- is added in /api/admin/seed; see ALTER TABLE there for live deployments.)

CREATE TABLE IF NOT EXISTS rejection_queue (
  id SERIAL PRIMARY KEY,
  batch_id INTEGER REFERENCES batches(id),
  client_profile_id INTEGER REFERENCES client_profiles(id),
  transaction_id VARCHAR(50),
  segment VARCHAR(5),
  field_number INTEGER,
  field_name VARCHAR(100),
  error_code VARCHAR(20),
  error_message TEXT,
  severity VARCHAR(10) DEFAULT 'error',
  submitted_value TEXT,
  ai_suggestion TEXT,
  fixed BOOLEAN NOT NULL DEFAULT false,
  fixed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- Intake Errors (Pryzma-side rejections from EHR submission)
-- ============================================
-- Captures errors caught BEFORE a record is submitted to ROADS — bad EHR data,
-- storage failures, validation failures at /api/v1/extract. Distinct from
-- rejection_queue (which is for OHA-returned errors after submission).

CREATE TABLE IF NOT EXISTS intake_errors (
  id SERIAL PRIMARY KEY,
  client_profile_id INTEGER REFERENCES client_profiles(id) ON DELETE SET NULL,
  facility_id VARCHAR(15),
  segment VARCHAR(5),
  field_name VARCHAR(100),
  error_message TEXT NOT NULL,
  source VARCHAR(20) NOT NULL DEFAULT 'validation',  -- 'validation' | 'storage' | 'auth'
  resolved BOOLEAN NOT NULL DEFAULT false,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_intake_errors_unresolved ON intake_errors(resolved, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_intake_errors_client ON intake_errors(client_profile_id);

-- ============================================
-- Code Tables (OR ROADS coded values)
-- ============================================

CREATE TABLE IF NOT EXISTS code_tables (
  id SERIAL PRIMARY KEY,
  table_name VARCHAR(100) NOT NULL UNIQUE,
  segment VARCHAR(5),
  field_number INTEGER,
  description TEXT,
  version VARCHAR(10) DEFAULT '2',
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS code_values (
  id SERIAL PRIMARY KEY,
  code_table_id INTEGER REFERENCES code_tables(id) ON DELETE CASCADE,
  code VARCHAR(20) NOT NULL,
  description VARCHAR(200) NOT NULL,
  display_text VARCHAR(200),
  sort_order INTEGER DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT true,
  UNIQUE(code_table_id, code)
);

-- ============================================
-- Validation Rules
-- ============================================

CREATE TABLE IF NOT EXISTS validation_rules (
  id SERIAL PRIMARY KEY,
  segment VARCHAR(5) NOT NULL,
  field_number INTEGER NOT NULL,
  field_name VARCHAR(100) NOT NULL,
  rule_type VARCHAR(20) NOT NULL,
  severity VARCHAR(10) NOT NULL DEFAULT 'error',
  description TEXT,
  error_message_template TEXT,
  validation_regex VARCHAR(500),
  code_table_name VARCHAR(100),
  min_length INTEGER,
  max_length INTEGER,
  condition_json JSONB,
  applies_to_treatment_types TEXT[],
  active BOOLEAN NOT NULL DEFAULT true,
  source_document VARCHAR(200),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- AI Audit Log
-- ============================================

CREATE TABLE IF NOT EXISTS ai_audit_log (
  id SERIAL PRIMARY KEY,
  rejection_id INTEGER REFERENCES rejection_queue(id),
  request_type VARCHAR(50),
  prompt_summary TEXT,
  response_summary TEXT,
  model_used VARCHAR(100),
  tokens_used INTEGER,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- Indexes
-- ============================================

CREATE INDEX IF NOT EXISTS idx_client_profiles_facility_client ON client_profiles(facility_id, client_id);
CREATE INDEX IF NOT EXISTS idx_client_profiles_treatment_type ON client_profiles(treatment_type);
CREATE INDEX IF NOT EXISTS idx_bhd_client_profile ON behavioral_health_data(client_profile_id);
CREATE INDEX IF NOT EXISTS idx_add_client_profile ON addiction_details(client_profile_id);
CREATE INDEX IF NOT EXISTS idx_mcd_client_profile ON mental_health_crises(client_profile_id);
CREATE INDEX IF NOT EXISTS idx_batches_status ON batches(status);
CREATE INDEX IF NOT EXISTS idx_batches_file_type ON batches(file_type);
CREATE INDEX IF NOT EXISTS idx_rejection_queue_batch ON rejection_queue(batch_id);
CREATE INDEX IF NOT EXISTS idx_rejection_queue_fixed ON rejection_queue(fixed);
CREATE INDEX IF NOT EXISTS idx_nms_client ON non_medicaid_services(client_id);
CREATE INDEX IF NOT EXISTS idx_code_values_table ON code_values(code_table_id);
CREATE INDEX IF NOT EXISTS idx_validation_rules_segment ON validation_rules(segment);
