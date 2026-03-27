-- Migration 015: NextGen Staging Tables
-- Simulates NextGen's UDF tables and staging area
-- In production these live on NextGen's SQL Server
-- For demo, we simulate them in our PostgreSQL

-- Staging outbound: SP writes here, "Mirth" reads and POSTs to Pryzma
CREATE TABLE IF NOT EXISTS nextgen_staging_outbound (
  id SERIAL PRIMARY KEY,
  -- Patient demographics (from NextGen Person/Demographics)
  consumer_id VARCHAR(50) NOT NULL,
  first_name VARCHAR(50),
  last_name VARCHAR(50),
  middle_name VARCHAR(50),
  date_of_birth VARCHAR(10),
  gender_code VARCHAR(5),
  race_code VARCHAR(5),
  hispanic_origin_code VARCHAR(5),
  ssn VARCHAR(11),
  street_address VARCHAR(200),
  city VARCHAR(100),
  state VARCHAR(2) DEFAULT 'VA',
  zip_code VARCHAR(10),
  county_fips VARCHAR(5),
  phone VARCHAR(20),
  email VARCHAR(200),
  military_status VARCHAR(5),
  -- Visit info (from NextGen Programs/Encounters)
  visit_number VARCHAR(50),
  patient_class VARCHAR(5),
  referral_source_code VARCHAR(5),
  admission_date VARCHAR(10),
  discharge_date VARCHAR(10),
  discharge_status VARCHAR(5),
  message_type VARCHAR(3) NOT NULL DEFAULT 'A01',
  -- ZAA fields (from NextGen UDF/Agency Defined templates)
  type_of_residence VARCHAR(5),
  education_level VARCHAR(5),
  employment_status VARCHAR(5),
  prior_episodes VARCHAR(5),
  drug_type_primary VARCHAR(5),
  method_primary VARCHAR(5),
  frequency_primary VARCHAR(5),
  age_first_use_primary VARCHAR(5),
  drug_type_secondary VARCHAR(5),
  method_secondary VARCHAR(5),
  frequency_secondary VARCHAR(5),
  age_first_use_secondary VARCHAR(5),
  drug_type_tertiary VARCHAR(5),
  method_tertiary VARCHAR(5),
  frequency_tertiary VARCHAR(5),
  age_first_use_tertiary VARCHAR(5),
  arrests_prior_30_days VARCHAR(5),
  social_connectedness VARCHAR(5),
  smi_sed_status VARCHAR(5),
  system_transaction_type VARCHAR(1) DEFAULT 'A',
  client_transaction_type VARCHAR(5),
  discharge_client_transaction_type VARCHAR(5),
  pregnant_status VARCHAR(5),
  gender_identity VARCHAR(5),
  -- Diagnosis
  diagnosis_code VARCHAR(10),
  diagnosis_start_date VARCHAR(10),
  diagnosis_type VARCHAR(1) DEFAULT 'A',
  -- Processing status
  status VARCHAR(20) NOT NULL DEFAULT 'pending',  -- pending, processing, sent, error
  error_message TEXT,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Staging inbound: Pryzma writes ACK/NAK results here, "NextGen SP" reads them back
CREATE TABLE IF NOT EXISTS nextgen_staging_inbound (
  id SERIAL PRIMARY KEY,
  consumer_id VARCHAR(50) NOT NULL,
  visit_number VARCHAR(50),
  message_type VARCHAR(3),
  -- Result from state
  submission_status VARCHAR(20) NOT NULL,  -- accepted, rejected, warning
  -- Error details (for rejected records)
  error_field VARCHAR(100),
  error_segment VARCHAR(10),
  error_code VARCHAR(20),
  error_message TEXT,
  severity VARCHAR(10),
  -- Fix info
  current_value TEXT,
  valid_values TEXT,
  -- Tracking
  batch_id INTEGER,
  acknowledged BOOLEAN DEFAULT false,
  acknowledged_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_staging_outbound_status ON nextgen_staging_outbound(status);
CREATE INDEX IF NOT EXISTS idx_staging_outbound_consumer ON nextgen_staging_outbound(consumer_id);
CREATE INDEX IF NOT EXISTS idx_staging_inbound_consumer ON nextgen_staging_inbound(consumer_id);
CREATE INDEX IF NOT EXISTS idx_staging_inbound_ack ON nextgen_staging_inbound(acknowledged);
