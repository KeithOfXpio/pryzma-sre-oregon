-- Pryzma SRE POC Demo Database Schema
-- SQLite database for Virginia DBHDS State Reporting

-- Patients (PID segment)
CREATE TABLE IF NOT EXISTS patients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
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
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Visits (PV1 segment)
CREATE TABLE IF NOT EXISTS patient_visits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    patient_id INTEGER REFERENCES patients(id) ON DELETE CASCADE,
    visit_number TEXT NOT NULL,
    patient_class TEXT DEFAULT 'O',
    referral_source_code TEXT,
    admission_date DATE,
    discharge_date DATE,
    discharge_status TEXT,
    message_type TEXT DEFAULT 'A01',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ZAA Segment (behavioral health data)
CREATE TABLE IF NOT EXISTS zaa_segments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    patient_id INTEGER REFERENCES patients(id) ON DELETE CASCADE,
    visit_id INTEGER REFERENCES patient_visits(id) ON DELETE CASCADE,
    type_of_residence TEXT,
    school_attendance TEXT,
    education_level TEXT,
    employment_status TEXT,
    prior_episodes TEXT,
    -- Primary substance
    drug_type_primary TEXT,
    method_primary TEXT,
    frequency_primary TEXT,
    age_first_use_primary TEXT,
    -- Secondary substance
    drug_type_secondary TEXT,
    method_secondary TEXT,
    frequency_secondary TEXT,
    age_first_use_secondary TEXT,
    -- Tertiary substance
    drug_type_tertiary TEXT,
    method_tertiary TEXT,
    frequency_tertiary TEXT,
    age_first_use_tertiary TEXT,
    -- Additional fields (ZAA.18-19)
    arrests_prior_30_days TEXT,
    social_connectedness TEXT,
    -- Clinical (ZAA.20-28)
    smi_sed_status TEXT,
    system_transaction_type TEXT DEFAULT 'A',
    client_transaction_type TEXT,
    discharge_client_transaction_type TEXT,
    first_available_appointment DATE,
    female_with_dependent_children TEXT,
    independent_living_status TEXT,
    pregnant_status TEXT,
    gender_identity TEXT,
    -- Assessment Fields (ZAA.29-52) - Date and Value pairs
    -- Columbia Suicide Severity Rating Scale (C-SSRS)
    assessment_columbia_date DATE,
    assessment_columbia_value TEXT,
    -- BMI Assessment
    assessment_bmi_date DATE,
    assessment_bmi_value TEXT,
    -- BMI Follow-up
    assessment_bmi_followup_date DATE,
    assessment_bmi_followup_value TEXT,
    -- PHQ-9 Depression Screening
    assessment_phq9_date DATE,
    assessment_phq9_value TEXT,
    -- Same Day Access
    assessment_same_day_access_date DATE,
    assessment_same_day_access_value TEXT,
    -- First Available Appointment Offered
    assessment_first_appt_offered_date DATE,
    assessment_first_appt_offered_value TEXT,
    -- Primary Care Screening
    assessment_primary_care_date DATE,
    assessment_primary_care_value TEXT,
    -- Anti-psychotic Medications
    assessment_antipsychotic_date DATE,
    assessment_antipsychotic_value TEXT,
    -- Metabolic Screening
    assessment_metabolic_date DATE,
    assessment_metabolic_value TEXT,
    -- DLA-20 Score
    assessment_dla20_date DATE,
    assessment_dla20_value TEXT,
    -- Referral Destination
    assessment_referral_dest_date DATE,
    assessment_referral_dest_value TEXT,
    -- Tuberculosis (Program 300 only)
    assessment_tuberculosis_date DATE,
    assessment_tuberculosis_value TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Diagnoses (DG1 - repeatable)
CREATE TABLE IF NOT EXISTS diagnoses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    patient_id INTEGER REFERENCES patients(id) ON DELETE CASCADE,
    visit_id INTEGER REFERENCES patient_visits(id) ON DELETE CASCADE,
    set_id INTEGER NOT NULL,
    diagnosis_code TEXT NOT NULL,
    diagnosis_description TEXT,
    diagnosis_start_date DATE,
    diagnosis_end_date DATE,
    diagnosis_type TEXT DEFAULT 'A',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Insurance (IN1 - repeatable)
CREATE TABLE IF NOT EXISTS insurances (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    patient_id INTEGER REFERENCES patients(id) ON DELETE CASCADE,
    set_id INTEGER NOT NULL,
    plan_id TEXT NOT NULL,
    company_id TEXT NOT NULL,
    insurance_type TEXT,
    medicaid_number TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Batch tracking
CREATE TABLE IF NOT EXISTS batches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    batch_id TEXT UNIQUE NOT NULL,
    status TEXT DEFAULT 'pending',
    total_records INTEGER DEFAULT 0,
    valid_records INTEGER DEFAULT 0,
    rejected_records INTEGER DEFAULT 0,
    hl7_file_path TEXT,
    started_at DATETIME,
    completed_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Validation errors
CREATE TABLE IF NOT EXISTS validation_errors (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    batch_id INTEGER REFERENCES batches(id) ON DELETE CASCADE,
    patient_id INTEGER REFERENCES patients(id) ON DELETE SET NULL,
    visit_id INTEGER REFERENCES patient_visits(id) ON DELETE SET NULL,
    rule_id TEXT NOT NULL,
    field TEXT,
    segment TEXT,
    severity TEXT NOT NULL,
    message TEXT NOT NULL,
    value TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Change tracking (for incremental batches)
CREATE TABLE IF NOT EXISTS change_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    table_name TEXT NOT NULL,
    record_id INTEGER NOT NULL,
    operation TEXT NOT NULL,
    processed BOOLEAN DEFAULT FALSE,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Scheduler config
CREATE TABLE IF NOT EXISTS scheduler_config (
    id INTEGER PRIMARY KEY DEFAULT 1,
    enabled BOOLEAN DEFAULT TRUE,
    interval_hours INTEGER DEFAULT 2,
    last_run DATETIME,
    next_run DATETIME
);

-- Lookup tables
CREATE TABLE IF NOT EXISTS lookups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lookup_type TEXT NOT NULL,
    code TEXT NOT NULL,
    description TEXT NOT NULL,
    active BOOLEAN DEFAULT TRUE,
    UNIQUE(lookup_type, code)
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_patients_consumer_id ON patients(consumer_id);
CREATE INDEX IF NOT EXISTS idx_visits_patient_id ON patient_visits(patient_id);
CREATE INDEX IF NOT EXISTS idx_visits_admission_date ON patient_visits(admission_date);
CREATE INDEX IF NOT EXISTS idx_zaa_patient_id ON zaa_segments(patient_id);
CREATE INDEX IF NOT EXISTS idx_zaa_visit_id ON zaa_segments(visit_id);
CREATE INDEX IF NOT EXISTS idx_diagnoses_patient_id ON diagnoses(patient_id);
CREATE INDEX IF NOT EXISTS idx_insurances_patient_id ON insurances(patient_id);
CREATE INDEX IF NOT EXISTS idx_batches_status ON batches(status);
CREATE INDEX IF NOT EXISTS idx_change_log_processed ON change_log(processed);
CREATE INDEX IF NOT EXISTS idx_lookups_type ON lookups(lookup_type);

-- Triggers for change tracking
CREATE TRIGGER IF NOT EXISTS track_patient_insert AFTER INSERT ON patients
BEGIN
    INSERT INTO change_log (table_name, record_id, operation) VALUES ('patients', NEW.id, 'INSERT');
END;

CREATE TRIGGER IF NOT EXISTS track_patient_update AFTER UPDATE ON patients
BEGIN
    INSERT INTO change_log (table_name, record_id, operation) VALUES ('patients', NEW.id, 'UPDATE');
    UPDATE patients SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS track_visit_insert AFTER INSERT ON patient_visits
BEGIN
    INSERT INTO change_log (table_name, record_id, operation) VALUES ('patient_visits', NEW.id, 'INSERT');
END;

CREATE TRIGGER IF NOT EXISTS track_visit_update AFTER UPDATE ON patient_visits
BEGIN
    INSERT INTO change_log (table_name, record_id, operation) VALUES ('patient_visits', NEW.id, 'UPDATE');
    UPDATE patient_visits SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS track_zaa_insert AFTER INSERT ON zaa_segments
BEGIN
    INSERT INTO change_log (table_name, record_id, operation) VALUES ('zaa_segments', NEW.id, 'INSERT');
END;

CREATE TRIGGER IF NOT EXISTS track_zaa_update AFTER UPDATE ON zaa_segments
BEGIN
    INSERT INTO change_log (table_name, record_id, operation) VALUES ('zaa_segments', NEW.id, 'UPDATE');
    UPDATE zaa_segments SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;

-- Initialize scheduler config
INSERT OR IGNORE INTO scheduler_config (id, enabled, interval_hours) VALUES (1, TRUE, 2);

-- ============================================
-- SAMPLE PATIENT DATA FOR DEMO
-- ============================================

-- Sample Patients
INSERT OR IGNORE INTO patients (consumer_id, first_name, last_name, date_of_birth, gender_code, race_code, hispanic_origin_code, ssn, street_address, city, state, zip_code, phone)
VALUES
  ('CSB-10001', 'John', 'Smith', '1985-03-15', '01A', '05A', '06A', '123456789', '123 Main St', 'Richmond', 'VA', '23220', '8045551234'),
  ('CSB-10002', 'Maria', 'Garcia', '1990-07-22', '02A', '03A', '01A', '234567890', '456 Oak Ave', 'Norfolk', 'VA', '23510', '7575552345'),
  ('CSB-10003', 'James', 'Williams', '1978-11-08', '01A', '04A', '06A', '345678901', '789 Pine Rd', 'Virginia Beach', 'VA', '23451', '7575553456'),
  ('CSB-10004', 'Sarah', 'Johnson', '1995-01-30', '02A', '05A', '06A', '456789012', '321 Elm St', 'Alexandria', 'VA', '22301', '7035554567'),
  ('CSB-10005', 'Michael', 'Brown', '1982-09-12', '01A', '04A', '06A', '567890123', '654 Maple Dr', 'Roanoke', 'VA', '24011', '5405555678'),
  ('CSB-10006', 'Jennifer', 'Davis', '1988-04-25', '02A', '05A', '06A', '678901234', '987 Cedar Ln', 'Charlottesville', 'VA', '22901', '4345556789'),
  ('CSB-10007', 'Robert', 'Martinez', '1975-12-03', '01A', '03A', '02A', '789012345', '147 Birch Way', 'Lynchburg', 'VA', '24501', '4345557890'),
  ('CSB-10008', 'Lisa', 'Anderson', '1992-06-18', '02A', '05A', '06A', '890123456', '258 Spruce Ave', 'Hampton', 'VA', '23669', '7575558901');

-- Sample Visits (Admissions and Discharges)
INSERT OR IGNORE INTO patient_visits (patient_id, visit_number, patient_class, referral_source_code, admission_date, message_type)
SELECT id, 'V2026-001', 'O', '01A', '2026-01-15', 'A01' FROM patients WHERE consumer_id = 'CSB-10001';

INSERT OR IGNORE INTO patient_visits (patient_id, visit_number, patient_class, referral_source_code, admission_date, message_type)
SELECT id, 'V2026-002', 'O', '02A', '2026-01-18', 'A01' FROM patients WHERE consumer_id = 'CSB-10002';

INSERT OR IGNORE INTO patient_visits (patient_id, visit_number, patient_class, referral_source_code, admission_date, discharge_date, discharge_status, message_type)
SELECT id, 'V2026-003', 'O', '03A', '2026-01-10', '2026-01-24', '01A', 'A03' FROM patients WHERE consumer_id = 'CSB-10003';

INSERT OR IGNORE INTO patient_visits (patient_id, visit_number, patient_class, referral_source_code, admission_date, message_type)
SELECT id, 'V2026-004', 'O', '01A', '2026-01-20', 'A01' FROM patients WHERE consumer_id = 'CSB-10004';

INSERT OR IGNORE INTO patient_visits (patient_id, visit_number, patient_class, referral_source_code, admission_date, discharge_date, discharge_status, message_type)
SELECT id, 'V2026-005', 'O', '04A', '2026-01-05', '2026-01-22', '02A', 'A03' FROM patients WHERE consumer_id = 'CSB-10005';

INSERT OR IGNORE INTO patient_visits (patient_id, visit_number, patient_class, referral_source_code, admission_date, message_type)
SELECT id, 'V2026-006', 'O', '01A', '2026-01-22', 'A01' FROM patients WHERE consumer_id = 'CSB-10006';

INSERT OR IGNORE INTO patient_visits (patient_id, visit_number, patient_class, referral_source_code, admission_date, message_type)
SELECT id, 'V2026-007', 'O', '02A', '2026-01-23', 'A01' FROM patients WHERE consumer_id = 'CSB-10007';

INSERT OR IGNORE INTO patient_visits (patient_id, visit_number, patient_class, referral_source_code, admission_date, message_type)
SELECT id, 'V2026-008', 'O', '05A', '2026-01-25', 'A01' FROM patients WHERE consumer_id = 'CSB-10008';

-- ============================================
-- ZAA BEHAVIORAL HEALTH SEGMENTS
-- Complete behavioral health data per DBHDS spec
-- ============================================

-- ZAA for John Smith (CSB-10001) - Alcohol use disorder, employed
INSERT OR IGNORE INTO zaa_segments (
  patient_id, visit_id, type_of_residence, school_attendance, education_level, employment_status, prior_episodes,
  drug_type_primary, method_primary, frequency_primary, age_first_use_primary,
  drug_type_secondary, method_secondary, frequency_secondary, age_first_use_secondary,
  pregnant_status, gender_identity, smi_sed_status, independent_living_status, system_transaction_type
)
SELECT p.id, v.id, '01A', '98A', '09A', '01A', '02A',
  '02A', '05A', '02A', '18',
  '03A', '05A', '03A', '21',
  '06A', '01A', '01A', '01A', 'A'
FROM patients p
JOIN patient_visits v ON v.patient_id = p.id
WHERE p.consumer_id = 'CSB-10001' AND v.visit_number = 'V2026-001';

-- ZAA for Maria Garcia (CSB-10002) - Opioid use, pregnant
INSERT OR IGNORE INTO zaa_segments (
  patient_id, visit_id, type_of_residence, school_attendance, education_level, employment_status, prior_episodes,
  drug_type_primary, method_primary, frequency_primary, age_first_use_primary,
  drug_type_secondary, method_secondary, frequency_secondary, age_first_use_secondary,
  pregnant_status, gender_identity, smi_sed_status, independent_living_status, system_transaction_type
)
SELECT p.id, v.id, '02A', '98A', '12A', '03A', '01A',
  '07A', '02A', '03A', '25',
  '01A', '05A', '01A', '22',
  '01A', '02A', '02A', '01A', 'A'
FROM patients p
JOIN patient_visits v ON v.patient_id = p.id
WHERE p.consumer_id = 'CSB-10002' AND v.visit_number = 'V2026-002';

-- ZAA for James Williams (CSB-10003) - Discharged, cocaine use
INSERT OR IGNORE INTO zaa_segments (
  patient_id, visit_id, type_of_residence, school_attendance, education_level, employment_status, prior_episodes,
  drug_type_primary, method_primary, frequency_primary, age_first_use_primary,
  drug_type_secondary, method_secondary, frequency_secondary, age_first_use_secondary,
  pregnant_status, gender_identity, smi_sed_status, independent_living_status, system_transaction_type
)
SELECT p.id, v.id, '03A', '98A', '10A', '04A', '03A',
  '04A', '03A', '04A', '19',
  '02A', '05A', '02A', '16',
  '06A', '01A', '01A', '02A', 'A'
FROM patients p
JOIN patient_visits v ON v.patient_id = p.id
WHERE p.consumer_id = 'CSB-10003' AND v.visit_number = 'V2026-003';

-- ZAA for Sarah Johnson (CSB-10004) - Cannabis, student
INSERT OR IGNORE INTO zaa_segments (
  patient_id, visit_id, type_of_residence, school_attendance, education_level, employment_status, prior_episodes,
  drug_type_primary, method_primary, frequency_primary, age_first_use_primary,
  drug_type_secondary, method_secondary, frequency_secondary, age_first_use_secondary,
  pregnant_status, gender_identity, smi_sed_status, independent_living_status, system_transaction_type
)
SELECT p.id, v.id, '01A', '01A', '13A', '05A', '01A',
  '03A', '04A', '02A', '17',
  '96A', '98A', '98A', '98',
  '02A', '02A', '02A', '01A', 'A'
FROM patients p
JOIN patient_visits v ON v.patient_id = p.id
WHERE p.consumer_id = 'CSB-10004' AND v.visit_number = 'V2026-004';

-- ZAA for Michael Brown (CSB-10005) - Discharged, methamphetamine
INSERT OR IGNORE INTO zaa_segments (
  patient_id, visit_id, type_of_residence, school_attendance, education_level, employment_status, prior_episodes,
  drug_type_primary, method_primary, frequency_primary, age_first_use_primary,
  drug_type_secondary, method_secondary, frequency_secondary, age_first_use_secondary,
  pregnant_status, gender_identity, smi_sed_status, independent_living_status, system_transaction_type
)
SELECT p.id, v.id, '04A', '98A', '11A', '02A', '04A',
  '05A', '03A', '04A', '22',
  '02A', '05A', '03A', '15',
  '06A', '01A', '01A', '01A', 'A'
FROM patients p
JOIN patient_visits v ON v.patient_id = p.id
WHERE p.consumer_id = 'CSB-10005' AND v.visit_number = 'V2026-005';

-- ZAA for Jennifer Davis (CSB-10006) - Benzodiazepines, employed
INSERT OR IGNORE INTO zaa_segments (
  patient_id, visit_id, type_of_residence, school_attendance, education_level, employment_status, prior_episodes,
  drug_type_primary, method_primary, frequency_primary, age_first_use_primary,
  drug_type_secondary, method_secondary, frequency_secondary, age_first_use_secondary,
  pregnant_status, gender_identity, smi_sed_status, independent_living_status, system_transaction_type
)
SELECT p.id, v.id, '01A', '98A', '14A', '01A', '01A',
  '13A', '05A', '02A', '28',
  '02A', '05A', '01A', '21',
  '02A', '02A', '01A', '01A', 'A'
FROM patients p
JOIN patient_visits v ON v.patient_id = p.id
WHERE p.consumer_id = 'CSB-10006' AND v.visit_number = 'V2026-006';

-- ZAA for Robert Martinez (CSB-10007) - Heroin, homeless
INSERT OR IGNORE INTO zaa_segments (
  patient_id, visit_id, type_of_residence, school_attendance, education_level, employment_status, prior_episodes,
  drug_type_primary, method_primary, frequency_primary, age_first_use_primary,
  drug_type_secondary, method_secondary, frequency_secondary, age_first_use_secondary,
  drug_type_tertiary, method_tertiary, frequency_tertiary, age_first_use_tertiary,
  pregnant_status, gender_identity, smi_sed_status, independent_living_status, system_transaction_type
)
SELECT p.id, v.id, '06A', '98A', '08A', '04A', '05A',
  '06A', '02A', '04A', '23',
  '04A', '03A', '03A', '20',
  '02A', '05A', '02A', '18',
  '06A', '01A', '01A', '03A', 'A'
FROM patients p
JOIN patient_visits v ON v.patient_id = p.id
WHERE p.consumer_id = 'CSB-10007' AND v.visit_number = 'V2026-007';

-- ZAA for Lisa Anderson (CSB-10008) - Prescription opioids
INSERT OR IGNORE INTO zaa_segments (
  patient_id, visit_id, type_of_residence, school_attendance, education_level, employment_status, prior_episodes,
  drug_type_primary, method_primary, frequency_primary, age_first_use_primary,
  drug_type_secondary, method_secondary, frequency_secondary, age_first_use_secondary,
  pregnant_status, gender_identity, smi_sed_status, independent_living_status, system_transaction_type
)
SELECT p.id, v.id, '02A', '98A', '12A', '01A', '02A',
  '08A', '05A', '03A', '26',
  '13A', '05A', '01A', '24',
  '02A', '02A', '02A', '01A', 'A'
FROM patients p
JOIN patient_visits v ON v.patient_id = p.id
WHERE p.consumer_id = 'CSB-10008' AND v.visit_number = 'V2026-008';

-- ============================================
-- DIAGNOSES (DG1 SEGMENTS)
-- ICD-10 codes for behavioral health conditions
-- ============================================

-- John Smith - Alcohol use disorder, moderate depression
INSERT OR IGNORE INTO diagnoses (patient_id, visit_id, set_id, diagnosis_code, diagnosis_description, diagnosis_start_date, diagnosis_type)
SELECT p.id, v.id, 1, 'F10.20', 'Alcohol dependence, uncomplicated', '2026-01-15', 'A'
FROM patients p JOIN patient_visits v ON v.patient_id = p.id WHERE p.consumer_id = 'CSB-10001' AND v.visit_number = 'V2026-001';

INSERT OR IGNORE INTO diagnoses (patient_id, visit_id, set_id, diagnosis_code, diagnosis_description, diagnosis_start_date, diagnosis_type)
SELECT p.id, v.id, 2, 'F32.1', 'Major depressive disorder, single episode, moderate', '2026-01-15', 'A'
FROM patients p JOIN patient_visits v ON v.patient_id = p.id WHERE p.consumer_id = 'CSB-10001' AND v.visit_number = 'V2026-001';

-- Maria Garcia - Opioid use disorder, anxiety
INSERT OR IGNORE INTO diagnoses (patient_id, visit_id, set_id, diagnosis_code, diagnosis_description, diagnosis_start_date, diagnosis_type)
SELECT p.id, v.id, 1, 'F11.20', 'Opioid dependence, uncomplicated', '2026-01-18', 'A'
FROM patients p JOIN patient_visits v ON v.patient_id = p.id WHERE p.consumer_id = 'CSB-10002' AND v.visit_number = 'V2026-002';

INSERT OR IGNORE INTO diagnoses (patient_id, visit_id, set_id, diagnosis_code, diagnosis_description, diagnosis_start_date, diagnosis_type)
SELECT p.id, v.id, 2, 'F41.1', 'Generalized anxiety disorder', '2026-01-18', 'A'
FROM patients p JOIN patient_visits v ON v.patient_id = p.id WHERE p.consumer_id = 'CSB-10002' AND v.visit_number = 'V2026-002';

INSERT OR IGNORE INTO diagnoses (patient_id, visit_id, set_id, diagnosis_code, diagnosis_description, diagnosis_start_date, diagnosis_type)
SELECT p.id, v.id, 3, 'O99.320', 'Drug use complicating pregnancy, unspecified trimester', '2026-01-18', 'A'
FROM patients p JOIN patient_visits v ON v.patient_id = p.id WHERE p.consumer_id = 'CSB-10002' AND v.visit_number = 'V2026-002';

-- James Williams - Cocaine use, PTSD (discharged)
INSERT OR IGNORE INTO diagnoses (patient_id, visit_id, set_id, diagnosis_code, diagnosis_description, diagnosis_start_date, diagnosis_end_date, diagnosis_type)
SELECT p.id, v.id, 1, 'F14.20', 'Cocaine dependence, uncomplicated', '2026-01-10', '2026-01-24', 'A'
FROM patients p JOIN patient_visits v ON v.patient_id = p.id WHERE p.consumer_id = 'CSB-10003' AND v.visit_number = 'V2026-003';

INSERT OR IGNORE INTO diagnoses (patient_id, visit_id, set_id, diagnosis_code, diagnosis_description, diagnosis_start_date, diagnosis_end_date, diagnosis_type)
SELECT p.id, v.id, 2, 'F43.10', 'Post-traumatic stress disorder, unspecified', '2026-01-10', '2026-01-24', 'A'
FROM patients p JOIN patient_visits v ON v.patient_id = p.id WHERE p.consumer_id = 'CSB-10003' AND v.visit_number = 'V2026-003';

-- Sarah Johnson - Cannabis use disorder
INSERT OR IGNORE INTO diagnoses (patient_id, visit_id, set_id, diagnosis_code, diagnosis_description, diagnosis_start_date, diagnosis_type)
SELECT p.id, v.id, 1, 'F12.20', 'Cannabis dependence, uncomplicated', '2026-01-20', 'A'
FROM patients p JOIN patient_visits v ON v.patient_id = p.id WHERE p.consumer_id = 'CSB-10004' AND v.visit_number = 'V2026-004';

INSERT OR IGNORE INTO diagnoses (patient_id, visit_id, set_id, diagnosis_code, diagnosis_description, diagnosis_start_date, diagnosis_type)
SELECT p.id, v.id, 2, 'F90.0', 'Attention-deficit hyperactivity disorder, predominantly inattentive type', '2026-01-20', 'A'
FROM patients p JOIN patient_visits v ON v.patient_id = p.id WHERE p.consumer_id = 'CSB-10004' AND v.visit_number = 'V2026-004';

-- Michael Brown - Methamphetamine use (discharged)
INSERT OR IGNORE INTO diagnoses (patient_id, visit_id, set_id, diagnosis_code, diagnosis_description, diagnosis_start_date, diagnosis_end_date, diagnosis_type)
SELECT p.id, v.id, 1, 'F15.20', 'Other stimulant dependence, uncomplicated', '2026-01-05', '2026-01-22', 'A'
FROM patients p JOIN patient_visits v ON v.patient_id = p.id WHERE p.consumer_id = 'CSB-10005' AND v.visit_number = 'V2026-005';

INSERT OR IGNORE INTO diagnoses (patient_id, visit_id, set_id, diagnosis_code, diagnosis_description, diagnosis_start_date, diagnosis_end_date, diagnosis_type)
SELECT p.id, v.id, 2, 'F31.9', 'Bipolar disorder, unspecified', '2026-01-05', '2026-01-22', 'A'
FROM patients p JOIN patient_visits v ON v.patient_id = p.id WHERE p.consumer_id = 'CSB-10005' AND v.visit_number = 'V2026-005';

-- Jennifer Davis - Benzodiazepine use, panic disorder
INSERT OR IGNORE INTO diagnoses (patient_id, visit_id, set_id, diagnosis_code, diagnosis_description, diagnosis_start_date, diagnosis_type)
SELECT p.id, v.id, 1, 'F13.20', 'Sedative, hypnotic or anxiolytic dependence, uncomplicated', '2026-01-22', 'A'
FROM patients p JOIN patient_visits v ON v.patient_id = p.id WHERE p.consumer_id = 'CSB-10006' AND v.visit_number = 'V2026-006';

INSERT OR IGNORE INTO diagnoses (patient_id, visit_id, set_id, diagnosis_code, diagnosis_description, diagnosis_start_date, diagnosis_type)
SELECT p.id, v.id, 2, 'F41.0', 'Panic disorder without agoraphobia', '2026-01-22', 'A'
FROM patients p JOIN patient_visits v ON v.patient_id = p.id WHERE p.consumer_id = 'CSB-10006' AND v.visit_number = 'V2026-006';

-- Robert Martinez - Heroin, polysubstance, schizophrenia
INSERT OR IGNORE INTO diagnoses (patient_id, visit_id, set_id, diagnosis_code, diagnosis_description, diagnosis_start_date, diagnosis_type)
SELECT p.id, v.id, 1, 'F11.20', 'Opioid dependence, uncomplicated', '2026-01-23', 'A'
FROM patients p JOIN patient_visits v ON v.patient_id = p.id WHERE p.consumer_id = 'CSB-10007' AND v.visit_number = 'V2026-007';

INSERT OR IGNORE INTO diagnoses (patient_id, visit_id, set_id, diagnosis_code, diagnosis_description, diagnosis_start_date, diagnosis_type)
SELECT p.id, v.id, 2, 'F14.20', 'Cocaine dependence, uncomplicated', '2026-01-23', 'A'
FROM patients p JOIN patient_visits v ON v.patient_id = p.id WHERE p.consumer_id = 'CSB-10007' AND v.visit_number = 'V2026-007';

INSERT OR IGNORE INTO diagnoses (patient_id, visit_id, set_id, diagnosis_code, diagnosis_description, diagnosis_start_date, diagnosis_type)
SELECT p.id, v.id, 3, 'F20.9', 'Schizophrenia, unspecified', '2026-01-23', 'A'
FROM patients p JOIN patient_visits v ON v.patient_id = p.id WHERE p.consumer_id = 'CSB-10007' AND v.visit_number = 'V2026-007';

-- Lisa Anderson - Prescription opioid use
INSERT OR IGNORE INTO diagnoses (patient_id, visit_id, set_id, diagnosis_code, diagnosis_description, diagnosis_start_date, diagnosis_type)
SELECT p.id, v.id, 1, 'F11.10', 'Opioid abuse, uncomplicated', '2026-01-25', 'A'
FROM patients p JOIN patient_visits v ON v.patient_id = p.id WHERE p.consumer_id = 'CSB-10008' AND v.visit_number = 'V2026-008';

INSERT OR IGNORE INTO diagnoses (patient_id, visit_id, set_id, diagnosis_code, diagnosis_description, diagnosis_start_date, diagnosis_type)
SELECT p.id, v.id, 2, 'G89.29', 'Other chronic pain', '2026-01-25', 'A'
FROM patients p JOIN patient_visits v ON v.patient_id = p.id WHERE p.consumer_id = 'CSB-10008' AND v.visit_number = 'V2026-008';

-- ============================================
-- INSURANCE RECORDS (IN1 SEGMENTS)
-- Medicaid and commercial insurance
-- ============================================

-- John Smith - Medicaid
INSERT OR IGNORE INTO insurances (patient_id, set_id, plan_id, company_id, insurance_type, medicaid_number)
SELECT id, 1, 'VA-MEDICAID', 'DMAS', 'Medicaid', 'M123456789' FROM patients WHERE consumer_id = 'CSB-10001';

-- Maria Garcia - Medicaid (pregnant)
INSERT OR IGNORE INTO insurances (patient_id, set_id, plan_id, company_id, insurance_type, medicaid_number)
SELECT id, 1, 'VA-MEDICAID-PREG', 'DMAS', 'Medicaid', 'M234567890' FROM patients WHERE consumer_id = 'CSB-10002';

-- James Williams - Commercial + Medicaid
INSERT OR IGNORE INTO insurances (patient_id, set_id, plan_id, company_id, insurance_type, medicaid_number)
SELECT id, 1, 'BCBS-PPO', 'ANTHEM', 'Commercial', NULL FROM patients WHERE consumer_id = 'CSB-10003';

INSERT OR IGNORE INTO insurances (patient_id, set_id, plan_id, company_id, insurance_type, medicaid_number)
SELECT id, 2, 'VA-MEDICAID', 'DMAS', 'Medicaid', 'M345678901' FROM patients WHERE consumer_id = 'CSB-10003';

-- Sarah Johnson - Parent's insurance
INSERT OR IGNORE INTO insurances (patient_id, set_id, plan_id, company_id, insurance_type, medicaid_number)
SELECT id, 1, 'AETNA-STUDENT', 'AETNA', 'Commercial', NULL FROM patients WHERE consumer_id = 'CSB-10004';

-- Michael Brown - Medicaid
INSERT OR IGNORE INTO insurances (patient_id, set_id, plan_id, company_id, insurance_type, medicaid_number)
SELECT id, 1, 'VA-MEDICAID', 'DMAS', 'Medicaid', 'M456789012' FROM patients WHERE consumer_id = 'CSB-10005';

-- Jennifer Davis - Commercial
INSERT OR IGNORE INTO insurances (patient_id, set_id, plan_id, company_id, insurance_type, medicaid_number)
SELECT id, 1, 'CIGNA-HMO', 'CIGNA', 'Commercial', NULL FROM patients WHERE consumer_id = 'CSB-10006';

-- Robert Martinez - Medicaid only
INSERT OR IGNORE INTO insurances (patient_id, set_id, plan_id, company_id, insurance_type, medicaid_number)
SELECT id, 1, 'VA-MEDICAID', 'DMAS', 'Medicaid', 'M567890123' FROM patients WHERE consumer_id = 'CSB-10007';

-- Lisa Anderson - Commercial + Medicaid secondary
INSERT OR IGNORE INTO insurances (patient_id, set_id, plan_id, company_id, insurance_type, medicaid_number)
SELECT id, 1, 'UHC-PPO', 'UHC', 'Commercial', NULL FROM patients WHERE consumer_id = 'CSB-10008';

INSERT OR IGNORE INTO insurances (patient_id, set_id, plan_id, company_id, insurance_type, medicaid_number)
SELECT id, 2, 'VA-MEDICAID', 'DMAS', 'Medicaid', 'M678901234' FROM patients WHERE consumer_id = 'CSB-10008';

-- ============================================
-- UPDATE PATIENTS WITH COUNTY FIPS CODES
-- Virginia county FIPS codes
-- ============================================

UPDATE patients SET county_fips = '51760' WHERE consumer_id = 'CSB-10001';  -- Richmond City
UPDATE patients SET county_fips = '51710' WHERE consumer_id = 'CSB-10002';  -- Norfolk City
UPDATE patients SET county_fips = '51810' WHERE consumer_id = 'CSB-10003';  -- Virginia Beach City
UPDATE patients SET county_fips = '51510' WHERE consumer_id = 'CSB-10004';  -- Alexandria City
UPDATE patients SET county_fips = '51770' WHERE consumer_id = 'CSB-10005';  -- Roanoke City
UPDATE patients SET county_fips = '51540' WHERE consumer_id = 'CSB-10006';  -- Charlottesville City
UPDATE patients SET county_fips = '51680' WHERE consumer_id = 'CSB-10007';  -- Lynchburg City
UPDATE patients SET county_fips = '51650' WHERE consumer_id = 'CSB-10008';  -- Hampton City

-- ============================================
-- SAMPLE VALIDATION ERRORS FOR REJECTION QUEUE DEMO
-- Pre-seed some realistic rejection scenarios
-- ============================================

-- Create test batches matching Traci's workflow (5x daily: 7am, 10am, 1pm, 4pm, 7pm)
INSERT OR IGNORE INTO batches (batch_id, status, total_records, valid_records, rejected_records, started_at, completed_at)
VALUES
  ('BATCH-2026-01-25-07', 'completed', 12, 10, 2, '2026-01-25 07:00:00', '2026-01-25 07:05:23'),
  ('BATCH-2026-01-25-10', 'completed', 8, 8, 0, '2026-01-25 10:00:00', '2026-01-25 10:03:15'),
  ('BATCH-2026-01-25-13', 'completed', 15, 14, 1, '2026-01-25 13:00:00', '2026-01-25 13:06:42'),
  ('BATCH-2026-01-25-16', 'completed', 6, 5, 1, '2026-01-25 16:00:00', '2026-01-25 16:02:38'),
  ('BATCH-2026-01-25-19', 'completed', 10, 9, 1, '2026-01-25 19:00:00', '2026-01-25 19:04:11'),
  ('BATCH-2026-01-24-07', 'completed', 11, 9, 2, '2026-01-24 07:00:00', '2026-01-24 07:04:55'),
  ('BATCH-2026-01-24-10', 'completed', 7, 7, 0, '2026-01-24 10:00:00', '2026-01-24 10:02:30'),
  ('BATCH-2026-01-24-13', 'completed', 14, 12, 2, '2026-01-24 13:00:00', '2026-01-24 13:05:18'),
  ('BATCH-2026-01-24-16', 'completed', 9, 8, 1, '2026-01-24 16:00:00', '2026-01-24 16:03:45'),
  ('BATCH-2026-01-24-19', 'completed', 13, 13, 0, '2026-01-24 19:00:00', '2026-01-24 19:05:02');

-- ============================================
-- BATCH SCHEDULE CONFIGURATION
-- 5 batches daily per Pryzma/NextGen workflow
-- ============================================

-- Drop and recreate batch_schedule to fix duplicates and ensure UNIQUE constraint
DROP TABLE IF EXISTS batch_schedule;

CREATE TABLE batch_schedule (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    schedule_name TEXT NOT NULL UNIQUE,
    run_time TEXT NOT NULL,
    enabled INTEGER DEFAULT 1,
    last_run DATETIME,
    next_run DATETIME,
    description TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Seed the 5 daily batch times (per Traci's workflow)
INSERT INTO batch_schedule (schedule_name, run_time, enabled, description) VALUES
  ('morning_batch_1', '07:00', 1, 'First morning batch - captures overnight changes'),
  ('morning_batch_2', '10:00', 1, 'Mid-morning batch - captures early appointments'),
  ('afternoon_batch_1', '13:00', 1, 'After-lunch batch - captures morning activity'),
  ('afternoon_batch_2', '16:00', 1, 'Late afternoon batch - captures afternoon activity'),
  ('evening_batch', '19:00', 1, 'End of day batch - final daily submission');

-- Update scheduler_config with batch timing info
UPDATE scheduler_config SET interval_hours = 3 WHERE id = 1;

-- ============================================
-- TEST PATIENTS WITH ERRORS (for rejection queue demo)
-- These patients have data issues that get rejected
-- ============================================

INSERT OR IGNORE INTO patients (consumer_id, first_name, last_name, date_of_birth, gender_code, race_code, hispanic_origin_code, ssn, street_address, city, state, zip_code, county_fips, phone)
VALUES
  ('CSB-20001', 'David', 'Thompson', '1979-05-05', 'M', '05A', '06A', '987654321', '500 Test St', 'Fairfax', 'VA', '22030', '51059', '7035559999'),
  ('CSB-20002', 'Linda', 'Wilson', '1988-09-15', '02A', '04A', '06A', '876543210', '600 Oak Lane', 'Arlington', 'VA', '22201', '51013', '7035558888'),
  ('CSB-20003', 'Mark', 'Taylor', '1992-03-20', '01A', '05A', '06A', '123-45-6789', '700 Pine St', 'Manassas', 'VA', '20110', '51153', '7035557777'),
  ('CSB-20004', 'Susan', 'Clark', '1985-07-12', '02A', '05A', '06A', '765432109', '800 Elm Ave', 'Leesburg', 'VA', '20176', '51107', '7035556666'),
  ('CSB-20005', 'Kevin', 'Lee', '1977-11-30', '01A', '03A', '02A', '654321098', '900 Maple Dr', 'Fredericksburg', 'VA', '22401', '51630', '5405555555');

-- Visits for test patients with errors
INSERT OR IGNORE INTO patient_visits (patient_id, visit_number, patient_class, referral_source_code, admission_date, message_type)
SELECT id, 'V2026-ERR01', 'O', '01A', '2026-01-25', 'A01' FROM patients WHERE consumer_id = 'CSB-20001';

INSERT OR IGNORE INTO patient_visits (patient_id, visit_number, patient_class, referral_source_code, admission_date, message_type)
SELECT id, 'V2026-ERR02', 'O', '01A', '2026-01-10', 'A03' FROM patients WHERE consumer_id = 'CSB-20002';

INSERT OR IGNORE INTO patient_visits (patient_id, visit_number, patient_class, referral_source_code, admission_date, message_type)
SELECT id, 'V2026-ERR03', 'O', '02A', '2026-01-24', 'A01' FROM patients WHERE consumer_id = 'CSB-20003';

INSERT OR IGNORE INTO patient_visits (patient_id, visit_number, patient_class, referral_source_code, admission_date, message_type)
SELECT id, 'V2026-ERR04', 'O', '03A', '2026-01-24', 'A01' FROM patients WHERE consumer_id = 'CSB-20004';

INSERT OR IGNORE INTO patient_visits (patient_id, visit_number, patient_class, referral_source_code, admission_date, discharge_date, discharge_status, message_type)
SELECT id, 'V2026-ERR05', 'O', '01A', '2026-01-20', '2026-01-24', '08A', 'A03' FROM patients WHERE consumer_id = 'CSB-20005';

-- ============================================
-- HL7 MESSAGE TRACKING & REJECTION QUEUE TABLES
-- Must be created BEFORE inserting data into them
-- ============================================

-- Track individual HL7 messages sent to DBHDS
CREATE TABLE IF NOT EXISTS hl7_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
    patient_id INTEGER REFERENCES patients(id) ON DELETE SET NULL,
    visit_id INTEGER REFERENCES patient_visits(id) ON DELETE SET NULL,
    message_control_id TEXT UNIQUE NOT NULL,
    message_type TEXT NOT NULL,
    hl7_content TEXT NOT NULL,
    status TEXT DEFAULT 'pending',
    validation_status TEXT DEFAULT 'pending',
    validation_errors_json TEXT,
    sent_at DATETIME,
    ack_received_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Store ACK/NAK responses from DBHDS
CREATE TABLE IF NOT EXISTS hl7_ack_responses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    message_id INTEGER NOT NULL REFERENCES hl7_messages(id) ON DELETE CASCADE,
    ack_code TEXT NOT NULL,
    ack_type TEXT,
    error_code TEXT,
    error_segment TEXT,
    error_field TEXT,
    error_message TEXT,
    raw_ack TEXT,
    received_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    processed INTEGER DEFAULT 0,
    processed_at DATETIME
);

-- Rejection queue for remediation workflow
CREATE TABLE IF NOT EXISTS rejection_queue (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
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
    fixed_at DATETIME,
    retry_message_id INTEGER REFERENCES hl7_messages(id),
    retry_count INTEGER DEFAULT 0,
    last_retry_at DATETIME,
    dismissed_reason TEXT,
    dismissed_by TEXT,
    dismissed_at DATETIME,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Pre-validation results (stored before batch generation)
CREATE TABLE IF NOT EXISTS prevalidation_results (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    batch_id INTEGER REFERENCES batches(id) ON DELETE CASCADE,
    patient_id INTEGER REFERENCES patients(id) ON DELETE SET NULL,
    visit_id INTEGER REFERENCES patient_visits(id) ON DELETE SET NULL,
    validation_passed INTEGER DEFAULT 0,
    fatal_errors INTEGER DEFAULT 0,
    warning_count INTEGER DEFAULT 0,
    errors_json TEXT,
    warnings_json TEXT,
    validated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    included_in_batch INTEGER DEFAULT 1
);

-- HL7 Message Tracking Indexes
CREATE INDEX IF NOT EXISTS idx_hl7_messages_batch ON hl7_messages(batch_id);
CREATE INDEX IF NOT EXISTS idx_hl7_messages_status ON hl7_messages(status);
CREATE INDEX IF NOT EXISTS idx_hl7_messages_control_id ON hl7_messages(message_control_id);
CREATE INDEX IF NOT EXISTS idx_hl7_messages_patient ON hl7_messages(patient_id);
CREATE INDEX IF NOT EXISTS idx_hl7_messages_visit ON hl7_messages(visit_id);

CREATE INDEX IF NOT EXISTS idx_hl7_ack_message ON hl7_ack_responses(message_id);
CREATE INDEX IF NOT EXISTS idx_hl7_ack_code ON hl7_ack_responses(ack_code);
CREATE INDEX IF NOT EXISTS idx_hl7_ack_processed ON hl7_ack_responses(processed);

CREATE INDEX IF NOT EXISTS idx_rejection_queue_batch ON rejection_queue(batch_id);
CREATE INDEX IF NOT EXISTS idx_rejection_queue_status ON rejection_queue(status);
CREATE INDEX IF NOT EXISTS idx_rejection_queue_patient ON rejection_queue(patient_id);
CREATE INDEX IF NOT EXISTS idx_rejection_queue_category ON rejection_queue(error_category);
CREATE INDEX IF NOT EXISTS idx_rejection_queue_priority ON rejection_queue(priority DESC);

CREATE INDEX IF NOT EXISTS idx_prevalidation_batch ON prevalidation_results(batch_id);
CREATE INDEX IF NOT EXISTS idx_prevalidation_patient ON prevalidation_results(patient_id);
CREATE INDEX IF NOT EXISTS idx_prevalidation_passed ON prevalidation_results(validation_passed);

-- ============================================
-- HL7 MESSAGES IN BATCHES
-- Individual messages generated per patient/visit
-- ============================================

-- Batch 1 (Jan 25, 7am) - 12 records, 10 valid, 2 rejected
-- Valid messages for our sample patients
INSERT OR IGNORE INTO hl7_messages (batch_id, patient_id, visit_id, message_control_id, message_type, hl7_content, status, validation_status, sent_at, ack_received_at)
SELECT
  (SELECT id FROM batches WHERE batch_id = 'BATCH-2026-01-25-07'),
  p.id, v.id,
  'MSG-2026012507-001',
  'ADT^A01',
  'MSH|^~\&|NEXTGEN|23A|DBHDSADED|DBHDS|20260125070000||ADT^A01|MSG-2026012507-001|P|2.8
EVN|A01|20260125070000
PID|1||CSB-10001||Smith^John||19850315|01A||05A|123 Main St^^Richmond^VA^23220|51760|(804)555-1234|||123456789|||06A
PV1|1|O|23A|||||||01A|||||||V2026-001||||||||||||||||||20260115
ZAA|01A|98A|09A|01A|02A|02A|05A|02A|18|03A|05A|03A|21|||||06A|01A|01A|01A||A
DG1|1||F10.20|Alcohol dependence, uncomplicated||A
DG1|2||F32.1|Major depressive disorder, single episode, moderate||A
IN1|1|VA-MEDICAID|DMAS||||||||||||M123456789',
  'accepted', 'passed',
  '2026-01-25 07:00:15', '2026-01-25 07:02:30'
FROM patients p
JOIN patient_visits v ON v.patient_id = p.id
WHERE p.consumer_id = 'CSB-10001' AND v.visit_number = 'V2026-001';

INSERT OR IGNORE INTO hl7_messages (batch_id, patient_id, visit_id, message_control_id, message_type, hl7_content, status, validation_status, sent_at, ack_received_at)
SELECT
  (SELECT id FROM batches WHERE batch_id = 'BATCH-2026-01-25-07'),
  p.id, v.id,
  'MSG-2026012507-002',
  'ADT^A01',
  'MSH|^~\&|NEXTGEN|23A|DBHDSADED|DBHDS|20260125070000||ADT^A01|MSG-2026012507-002|P|2.8
EVN|A01|20260125070000
PID|1||CSB-10002||Garcia^Maria||19900722|02A||03A|456 Oak Ave^^Norfolk^VA^23510|51710|(757)555-2345|||234567890|||01A
PV1|1|O|23A|||||||02A|||||||V2026-002||||||||||||||||||20260118
ZAA|02A|98A|12A|03A|01A|07A|02A|03A|25|01A|05A|01A|22|||||01A|02A|02A|01A||A
DG1|1||F11.20|Opioid dependence, uncomplicated||A
DG1|2||F41.1|Generalized anxiety disorder||A
DG1|3||O99.320|Drug use complicating pregnancy||A
IN1|1|VA-MEDICAID-PREG|DMAS||||||||||||M234567890',
  'accepted', 'passed',
  '2026-01-25 07:00:18', '2026-01-25 07:02:45'
FROM patients p
JOIN patient_visits v ON v.patient_id = p.id
WHERE p.consumer_id = 'CSB-10002' AND v.visit_number = 'V2026-002';

-- Sample rejected message - Invalid gender code "M" instead of "01A"
INSERT OR IGNORE INTO hl7_messages (batch_id, patient_id, visit_id, message_control_id, message_type, hl7_content, status, validation_status, validation_errors_json, sent_at, ack_received_at)
SELECT
  (SELECT id FROM batches WHERE batch_id = 'BATCH-2026-01-25-07'),
  NULL, NULL,
  'MSG-2026012507-010',
  'ADT^A01',
  'MSH|^~\&|NEXTGEN|23A|DBHDSADED|DBHDS|20260125070000||ADT^A01|MSG-2026012507-010|P|2.8
EVN|A01|20260125070000
PID|1||CSB-20001||Thompson^David||19790505|M||05A|500 Test St^^Fairfax^VA^22030|51059|(703)555-9999|||987654321|||06A
PV1|1|O|23A|||||||01A|||||||V2026-TEST||||||||||||||||||20260125',
  'rejected', 'failed',
  '[{"field": "PID-8", "error": "Invalid gender code M. Must be 01A, 02A, 97A, or 98A"}]',
  '2026-01-25 07:00:45', '2026-01-25 07:03:10';

-- Sample rejected message - Missing required discharge date for A03
INSERT OR IGNORE INTO hl7_messages (batch_id, patient_id, visit_id, message_control_id, message_type, hl7_content, status, validation_status, validation_errors_json, sent_at, ack_received_at)
SELECT
  (SELECT id FROM batches WHERE batch_id = 'BATCH-2026-01-25-07'),
  NULL, NULL,
  'MSG-2026012507-011',
  'ADT^A03',
  'MSH|^~\&|NEXTGEN|23A|DBHDSADED|DBHDS|20260125070000||ADT^A03|MSG-2026012507-011|P|2.8
EVN|A03|20260125070000
PID|1||CSB-20002||Wilson^Linda||19880915|02A||04A|600 Oak Lane^^Arlington^VA^22201|51013|(703)555-8888|||876543210|||06A
PV1|1|O|23A|||||||01A||||01A||V2026-TEST2||||||||||||||||||20260110|',
  'rejected', 'failed',
  '[{"field": "PV1-45", "error": "Discharge date required for ADT^A03 messages"}]',
  '2026-01-25 07:00:48', '2026-01-25 07:03:15';

-- ============================================
-- ACK RESPONSES FROM DBHDS
-- Track acceptance/rejection from state
-- ============================================

-- ACK for accepted message
INSERT OR IGNORE INTO hl7_ack_responses (message_id, ack_code, ack_type, raw_ack, received_at, processed)
SELECT id, 'AA', 'Application Accept',
  'MSH|^~\&|DBHDSADED|DBHDS|NEXTGEN|23A|20260125070230||ACK^A01|ACK-001|P|2.8
MSA|AA|MSG-2026012507-001|Message accepted',
  '2026-01-25 07:02:30', 1
FROM hl7_messages WHERE message_control_id = 'MSG-2026012507-001';

-- NAK for rejected message (invalid gender)
INSERT OR IGNORE INTO hl7_ack_responses (message_id, ack_code, ack_type, error_code, error_segment, error_field, error_message, raw_ack, received_at, processed)
SELECT id, 'AE', 'Application Error',
  '207', 'PID', 'PID-8',
  'Invalid value "M" for gender code. Expected: 01A, 02A, 97A, 98A',
  'MSH|^~\&|DBHDSADED|DBHDS|NEXTGEN|23A|20260125070310||ACK^A01|ACK-010|P|2.8
MSA|AE|MSG-2026012507-010|Invalid code in PID-8
ERR||PID^1^8|207|Invalid value "M" for gender code',
  '2026-01-25 07:03:10', 1
FROM hl7_messages WHERE message_control_id = 'MSG-2026012507-010';

-- NAK for rejected message (missing discharge date)
INSERT OR IGNORE INTO hl7_ack_responses (message_id, ack_code, ack_type, error_code, error_segment, error_field, error_message, raw_ack, received_at, processed)
SELECT id, 'AE', 'Application Error',
  '101', 'PV1', 'PV1-45',
  'Required field missing: Discharge date required for A03 messages',
  'MSH|^~\&|DBHDSADED|DBHDS|NEXTGEN|23A|20260125070315||ACK^A03|ACK-011|P|2.8
MSA|AE|MSG-2026012507-011|Required field missing
ERR||PV1^1^45|101|Required field: Discharge date',
  '2026-01-25 07:03:15', 1
FROM hl7_messages WHERE message_control_id = 'MSG-2026012507-011';

-- ============================================
-- REJECTION QUEUE ITEMS
-- Records needing correction and resubmission
-- ============================================

-- Rejection for invalid gender code - David Thompson (CSB-20001)
INSERT OR IGNORE INTO rejection_queue (
  message_id, batch_id, patient_id, visit_id, error_source, error_category,
  error_code, error_field, error_segment, error_description, current_value,
  valid_values_json, suggested_fix, fix_type, status, priority
)
SELECT
  (SELECT id FROM hl7_messages WHERE message_control_id = 'MSG-2026012507-010'),
  (SELECT id FROM batches WHERE batch_id = 'BATCH-2026-01-25-07'),
  (SELECT id FROM patients WHERE consumer_id = 'CSB-20001'),
  (SELECT id FROM patient_visits WHERE visit_number = 'V2026-ERR01'),
  'ack_response', 'invalid_code',
  '207', 'PID-8', 'PID',
  'Invalid gender code "M". DBHDS requires coded values, not text.',
  'M',
  '[{"code": "01A", "description": "Male"}, {"code": "02A", "description": "Female"}, {"code": "97A", "description": "Unknown"}, {"code": "98A", "description": "Not Collected"}]',
  '01A',
  'select_code', 'pending', 10;

-- Rejection for missing discharge date - Linda Wilson (CSB-20002)
INSERT OR IGNORE INTO rejection_queue (
  message_id, batch_id, patient_id, visit_id, error_source, error_category,
  error_code, error_field, error_segment, error_description, current_value,
  valid_values_json, suggested_fix, fix_type, status, priority
)
SELECT
  (SELECT id FROM hl7_messages WHERE message_control_id = 'MSG-2026012507-011'),
  (SELECT id FROM batches WHERE batch_id = 'BATCH-2026-01-25-07'),
  (SELECT id FROM patients WHERE consumer_id = 'CSB-20002'),
  (SELECT id FROM patient_visits WHERE visit_number = 'V2026-ERR02'),
  'ack_response', 'missing_field',
  '101', 'PV1-45', 'PV1',
  'Discharge date (PV1-45) is required for ADT^A03 discharge messages but was empty.',
  NULL,
  NULL,
  'Enter discharge date in YYYYMMDD format',
  'enter_value', 'pending', 15;

-- SSN format error (dashes included) - Mark Taylor (CSB-20003)
INSERT OR IGNORE INTO rejection_queue (
  message_id, batch_id, patient_id, visit_id, error_source, error_category,
  error_code, error_field, error_segment, error_description, current_value,
  valid_values_json, suggested_fix, fix_type, status, priority
)
SELECT
  NULL,
  (SELECT id FROM batches WHERE batch_id = 'BATCH-2026-01-24-07'),
  (SELECT id FROM patients WHERE consumer_id = 'CSB-20003'),
  (SELECT id FROM patient_visits WHERE visit_number = 'V2026-ERR03'),
  'prevalidation', 'format_error',
  'FMT-001', 'PID-19', 'PID',
  'SSN format invalid. Per DBHDS v1.8, SSN must be 9 digits only, no dashes allowed.',
  '123-45-6789',
  NULL,
  '123456789',
  'enter_value', 'fixed', 5;

-- Invalid drug type code - Susan Clark (CSB-20004)
INSERT OR IGNORE INTO rejection_queue (
  message_id, batch_id, patient_id, visit_id, error_source, error_category,
  error_code, error_field, error_segment, error_description, current_value,
  valid_values_json, suggested_fix, fix_type, status, priority
)
SELECT
  NULL,
  (SELECT id FROM batches WHERE batch_id = 'BATCH-2026-01-24-13'),
  (SELECT id FROM patients WHERE consumer_id = 'CSB-20004'),
  (SELECT id FROM patient_visits WHERE visit_number = 'V2026-ERR04'),
  'ack_response', 'invalid_code',
  '207', 'ZAA-6', 'ZAA',
  'Invalid primary drug type code. Source system sent "Alcohol" but DBHDS requires numeric codes.',
  'Alcohol',
  '[{"code": "01A", "description": "None"}, {"code": "02A", "description": "Alcohol"}, {"code": "03A", "description": "Marijuana/Hashish"}, {"code": "04A", "description": "Crack"}, {"code": "05A", "description": "Other Cocaine"}, {"code": "06A", "description": "Heroin"}, {"code": "07A", "description": "Non-Rx Methadone"}, {"code": "08A", "description": "Other Opiates/Synthetics"}]',
  '02A',
  'select_code', 'pending', 8;

-- Deprecated discharge status code 08A - Kevin Lee (CSB-20005)
INSERT OR IGNORE INTO rejection_queue (
  message_id, batch_id, patient_id, visit_id, error_source, error_category,
  error_code, error_field, error_segment, error_description, current_value,
  valid_values_json, suggested_fix, fix_type, status, priority
)
SELECT
  NULL,
  (SELECT id FROM batches WHERE batch_id = 'BATCH-2026-01-24-16'),
  (SELECT id FROM patients WHERE consumer_id = 'CSB-20005'),
  (SELECT id FROM patient_visits WHERE visit_number = 'V2026-ERR05'),
  'ack_response', 'invalid_code',
  '207', 'PV1-36', 'PV1',
  'Discharge status code 08A has been deprecated in DBHDS v1.8. Use code 04A (Transferred) instead.',
  '08A',
  '[{"code": "01A", "description": "Treatment Completed"}, {"code": "02A", "description": "Dropped Out"}, {"code": "03A", "description": "Terminated by Facility"}, {"code": "04A", "description": "Transferred"}, {"code": "05A", "description": "Incarcerated"}, {"code": "06A", "description": "Death"}, {"code": "07A", "description": "Other"}]',
  '04A',
  'select_code', 'in_progress', 6;

-- ============================================
-- SPEC MANAGER TABLES
-- State Reporting Change Management System
-- ============================================

-- States/Agencies Master Table
CREATE TABLE IF NOT EXISTS state_agencies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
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
    active INTEGER DEFAULT 1,
    last_spec_check DATETIME,
    next_spec_check DATETIME,
    check_frequency_hours INTEGER DEFAULT 168,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Agency Contacts
CREATE TABLE IF NOT EXISTS state_agency_contacts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    agency_id INTEGER REFERENCES state_agencies(id) ON DELETE CASCADE,
    contact_type TEXT NOT NULL,
    name TEXT NOT NULL,
    title TEXT,
    email TEXT NOT NULL,
    phone TEXT,
    notify_on_spec_change INTEGER DEFAULT 1,
    notify_on_breaking_change INTEGER DEFAULT 1,
    notify_on_implementation INTEGER DEFAULT 0,
    active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Internal Stakeholders (Traci, Jill, etc.)
CREATE TABLE IF NOT EXISTS internal_stakeholders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    role TEXT,
    notification_preferences TEXT,
    active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Stakeholder-Agency Assignments
CREATE TABLE IF NOT EXISTS stakeholder_agency_assignments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    stakeholder_id INTEGER REFERENCES internal_stakeholders(id) ON DELETE CASCADE,
    agency_id INTEGER REFERENCES state_agencies(id) ON DELETE CASCADE,
    assignment_type TEXT DEFAULT 'primary',
    UNIQUE(stakeholder_id, agency_id)
);

-- Specification Documents
CREATE TABLE IF NOT EXISTS spec_documents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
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
    ai_processed INTEGER DEFAULT 0,
    ai_processed_at DATETIME,
    ai_extraction_json TEXT,
    status TEXT DEFAULT 'pending',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    uploaded_by TEXT,
    UNIQUE(agency_id, title, version)
);

-- Agency Code Tables
CREATE TABLE IF NOT EXISTS agency_code_tables (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    agency_id INTEGER REFERENCES state_agencies(id) ON DELETE CASCADE,
    document_id INTEGER REFERENCES spec_documents(id) ON DELETE SET NULL,
    table_name TEXT NOT NULL,
    hl7_segment TEXT,
    hl7_field TEXT,
    description TEXT,
    version TEXT,
    effective_date DATE,
    status TEXT DEFAULT 'active',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Code Table Values
CREATE TABLE IF NOT EXISTS agency_code_values (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code_table_id INTEGER REFERENCES agency_code_tables(id) ON DELETE CASCADE,
    code TEXT NOT NULL,
    description TEXT NOT NULL,
    display_text TEXT,
    effective_date DATE,
    end_date DATE,
    sort_order INTEGER,
    active INTEGER DEFAULT 1,
    notes TEXT,
    UNIQUE(code_table_id, code)
);

-- Field Definitions
CREATE TABLE IF NOT EXISTS agency_field_definitions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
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
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Data Mappings
CREATE TABLE IF NOT EXISTS agency_data_mappings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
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
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Spec Changes (detected differences)
CREATE TABLE IF NOT EXISTS spec_changes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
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
    reviewed_at DATETIME,
    approved_by TEXT,
    approved_at DATETIME,
    implemented_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- URL Monitors
CREATE TABLE IF NOT EXISTS url_monitors (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    agency_id INTEGER REFERENCES state_agencies(id) ON DELETE CASCADE,
    url TEXT NOT NULL,
    monitor_type TEXT DEFAULT 'page_change',
    css_selector TEXT,
    check_frequency_hours INTEGER DEFAULT 24,
    last_check DATETIME,
    last_hash TEXT,
    last_modified TEXT,
    etag TEXT,
    enabled INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Notification Queue
CREATE TABLE IF NOT EXISTS notification_queue (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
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
    sent_at DATETIME,
    error_message TEXT,
    retry_count INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Implementation History
CREATE TABLE IF NOT EXISTS implementation_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    agency_id INTEGER REFERENCES state_agencies(id) ON DELETE CASCADE,
    change_id INTEGER REFERENCES spec_changes(id),
    document_id INTEGER REFERENCES spec_documents(id),
    action_type TEXT NOT NULL,
    description TEXT NOT NULL,
    performed_by TEXT,
    snapshot_data TEXT,
    can_rollback INTEGER DEFAULT 0,
    rolled_back INTEGER DEFAULT 0,
    rolled_back_at DATETIME,
    rolled_back_by TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Spec Manager Indexes
CREATE INDEX IF NOT EXISTS idx_agency_code_tables_agency ON agency_code_tables(agency_id);
CREATE INDEX IF NOT EXISTS idx_agency_code_values_table ON agency_code_values(code_table_id);
CREATE INDEX IF NOT EXISTS idx_spec_documents_agency ON spec_documents(agency_id);
CREATE INDEX IF NOT EXISTS idx_spec_changes_agency ON spec_changes(agency_id);
CREATE INDEX IF NOT EXISTS idx_spec_changes_status ON spec_changes(status);
CREATE INDEX IF NOT EXISTS idx_notification_queue_status ON notification_queue(status);
CREATE INDEX IF NOT EXISTS idx_url_monitors_enabled ON url_monitors(enabled);
CREATE INDEX IF NOT EXISTS idx_stakeholder_assignments ON stakeholder_agency_assignments(agency_id);

-- Seed State Agencies
-- Virginia DBHDS
INSERT OR IGNORE INTO state_agencies (
    code, name, full_name, state_code, agency_type,
    website_url, spec_url, hl7_version, message_types
) VALUES (
    'DBHDS',
    'Virginia DBHDS',
    'Department of Behavioral Health and Developmental Services',
    'VA',
    'behavioral_health',
    'https://dbhds.virginia.gov',
    'https://dbhds.virginia.gov/developmental-services/provider-development/electronic-health-record-ehr/',
    '2.8',
    '["ADT^A01", "ADT^A03", "ADT^A08"]'
);

-- Oregon OHA ROADS
INSERT OR IGNORE INTO state_agencies (
    code, name, full_name, state_code, agency_type,
    website_url, hl7_version, message_types
) VALUES (
    'OHA-ROADS',
    'Oregon OHA ROADS',
    'Oregon Health Authority - ROADS (Recovery-Oriented Addiction Data System)',
    'OR',
    'behavioral_health',
    'https://www.oregon.gov/oha',
    '2.5.1',
    '["ADT^A01", "ADT^A03", "ADT^A04", "ADT^A08"]'
);

-- Iowa Central Data Repository
INSERT OR IGNORE INTO state_agencies (
    code, name, full_name, state_code, agency_type,
    website_url, hl7_version, message_types
) VALUES (
    'IOWA-CDR',
    'Iowa Central Data Repository',
    'Iowa Department of Public Health - Central Data Repository',
    'IA',
    'behavioral_health',
    'https://hhs.iowa.gov',
    '2.5.1',
    '["ADT^A01", "ADT^A03", "ADT^A08"]'
);

-- Alaska AKAIMS
INSERT OR IGNORE INTO state_agencies (
    code, name, full_name, state_code, agency_type,
    website_url, hl7_version, message_types
) VALUES (
    'AKAIMS',
    'Alaska AKAIMS',
    'Alaska Automated Information Management System',
    'AK',
    'behavioral_health',
    'https://dhss.alaska.gov/dbh',
    '2.5.1',
    '["ADT^A01", "ADT^A03"]'
);

-- Federal TEDS (SAMHSA)
INSERT OR IGNORE INTO state_agencies (
    code, name, full_name, state_code, agency_type,
    website_url, spec_url, message_types
) VALUES (
    'TEDS',
    'Federal TEDS',
    'Treatment Episode Data Set (SAMHSA)',
    'US',
    'federal',
    'https://www.samhsa.gov/data/data-we-collect/teds-treatment-episode-data-set',
    'https://www.samhsa.gov/data/sites/default/files/reports/rpt35314/2020_TEDS_Specifications.pdf',
    '["TEDS-A", "TEDS-D"]'
);

-- Texas DARTS
INSERT OR IGNORE INTO state_agencies (
    code, name, full_name, state_code, agency_type,
    website_url, hl7_version, message_types
) VALUES (
    'DARTS',
    'Texas DARTS',
    'Texas Department of State Health Services - DARTS SUD Reporting',
    'TX',
    'behavioral_health',
    'https://www.dshs.texas.gov',
    '2.5.1',
    '["ADT^A01", "ADT^A03", "ADT^A08"]'
);

-- Link spec documents to agencies (UNIQUE constraint prevents duplicates)
INSERT OR IGNORE INTO spec_documents (agency_id, document_type, title, version, status)
SELECT id, 'specification', 'DBHDS EDW Modernization CSB EHR Interface Design', '1.8', 'active'
FROM state_agencies WHERE code = 'DBHDS';

INSERT OR IGNORE INTO spec_documents (agency_id, document_type, title, version, status)
SELECT id, 'specification', 'OHA ROADS EDI Data Dictionary and Business Rules', '1.36', 'active'
FROM state_agencies WHERE code = 'OHA-ROADS';

INSERT OR IGNORE INTO spec_documents (agency_id, document_type, title, version, status)
SELECT id, 'specification', 'Iowa Central Data Repository Requirements', '2020', 'active'
FROM state_agencies WHERE code = 'IOWA-CDR';

INSERT OR IGNORE INTO spec_documents (agency_id, document_type, title, version, status)
SELECT id, 'specification', 'AKAIMS Minimal Data Set Guide', '2018', 'active'
FROM state_agencies WHERE code = 'AKAIMS';

INSERT OR IGNORE INTO spec_documents (agency_id, document_type, title, version, status)
SELECT id, 'implementation_guide', 'TEDS Coding Instructions', '2020', 'active'
FROM state_agencies WHERE code = 'TEDS';

INSERT OR IGNORE INTO spec_documents (agency_id, document_type, title, version, status)
SELECT id, 'specification', 'DARTS Manual FY2023 SUD', 'FY2023', 'active'
FROM state_agencies WHERE code = 'DARTS';

-- Add DBHDS v1.7 as superseded version for change detection demo
INSERT OR IGNORE INTO spec_documents (agency_id, document_type, title, version, effective_date, status)
SELECT id, 'specification', 'DBHDS EDW Modernization CSB EHR Interface Design', '1.7', '2024-07-01', 'superseded'
FROM state_agencies WHERE code = 'DBHDS';

-- Seed test spec changes (v1.7 → v1.8) for demonstration
INSERT OR IGNORE INTO spec_changes (agency_id, old_document_id, new_document_id, change_type, severity, affected_segment, affected_field, old_value, new_value, description, ai_analysis, technical_requirements, implementation_effort, status)
SELECT
  (SELECT id FROM state_agencies WHERE code = 'DBHDS'),
  (SELECT id FROM spec_documents WHERE version = '1.7' AND agency_id = (SELECT id FROM state_agencies WHERE code = 'DBHDS')),
  (SELECT id FROM spec_documents WHERE version = '1.8' AND agency_id = (SELECT id FROM state_agencies WHERE code = 'DBHDS')),
  'code_added', 'medium', 'PID', 'PID-8 (Gender)',
  '01A, 02A, 97A, 98A', '01A, 02A, 03A, 97A, 98A',
  'New gender code 03A (Non-Binary) added',
  'Low impact change. Systems should accept the new code but existing mappings remain valid.',
  'Add code 03A to gender lookup table. Update validation to accept new code.',
  'low', 'detected'
WHERE NOT EXISTS (SELECT 1 FROM spec_changes WHERE affected_field = 'PID-8 (Gender)' AND change_type = 'code_added');

INSERT OR IGNORE INTO spec_changes (agency_id, old_document_id, new_document_id, change_type, severity, affected_segment, affected_field, old_value, new_value, description, ai_analysis, technical_requirements, implementation_effort, status)
SELECT
  (SELECT id FROM state_agencies WHERE code = 'DBHDS'),
  (SELECT id FROM spec_documents WHERE version = '1.7' AND agency_id = (SELECT id FROM state_agencies WHERE code = 'DBHDS')),
  (SELECT id FROM spec_documents WHERE version = '1.8' AND agency_id = (SELECT id FROM state_agencies WHERE code = 'DBHDS')),
  'requirement_change', 'high', 'ZAA', 'ZAA-24 (Gender Identity)',
  'Optional', 'Required for A01',
  'Gender Identity field now required for admission (A01) messages',
  'HIGH IMPACT: All A01 messages must now include Gender Identity. Requires data collection workflow change.',
  '1. Add Gender Identity field to intake forms. 2. Create mapping from EHR. 3. Implement default value for historical records.',
  'high', 'detected'
WHERE NOT EXISTS (SELECT 1 FROM spec_changes WHERE affected_field = 'ZAA-24 (Gender Identity)');

INSERT OR IGNORE INTO spec_changes (agency_id, old_document_id, new_document_id, change_type, severity, affected_segment, affected_field, old_value, new_value, description, ai_analysis, technical_requirements, implementation_effort, status)
SELECT
  (SELECT id FROM state_agencies WHERE code = 'DBHDS'),
  (SELECT id FROM spec_documents WHERE version = '1.7' AND agency_id = (SELECT id FROM state_agencies WHERE code = 'DBHDS')),
  (SELECT id FROM spec_documents WHERE version = '1.8' AND agency_id = (SELECT id FROM state_agencies WHERE code = 'DBHDS')),
  'code_deprecated', 'low', 'PV1', 'PV1-36 (Discharge Status)',
  '08A (Left AMA) - Active', '08A - Deprecated, use 04A',
  'Discharge code 08A deprecated, use 04A instead',
  'Minor impact. Update mappings to use 04A for AMA discharges.',
  'Update discharge status mapping: 08A → 04A.',
  'low', 'detected'
WHERE NOT EXISTS (SELECT 1 FROM spec_changes WHERE affected_field = 'PV1-36 (Discharge Status)');

INSERT OR IGNORE INTO spec_changes (agency_id, old_document_id, new_document_id, change_type, severity, affected_segment, affected_field, old_value, new_value, description, ai_analysis, technical_requirements, implementation_effort, status)
SELECT
  (SELECT id FROM state_agencies WHERE code = 'DBHDS'),
  (SELECT id FROM spec_documents WHERE version = '1.7' AND agency_id = (SELECT id FROM state_agencies WHERE code = 'DBHDS')),
  (SELECT id FROM spec_documents WHERE version = '1.8' AND agency_id = (SELECT id FROM state_agencies WHERE code = 'DBHDS')),
  'format_change', 'medium', 'PID', 'PID-19 (SSN)',
  'XXX-XX-XXXX or XXXXXXXXX', 'XXXXXXXXX (9 digits only)',
  'SSN format now requires 9 digits only, dashes no longer accepted',
  'Medium impact. Strip dashes during HL7 generation.',
  'Add SSN formatting function to remove dashes.',
  'low', 'detected'
WHERE NOT EXISTS (SELECT 1 FROM spec_changes WHERE affected_field = 'PID-19 (SSN)');

INSERT OR IGNORE INTO spec_changes (agency_id, old_document_id, new_document_id, change_type, severity, affected_segment, affected_field, old_value, new_value, description, ai_analysis, technical_requirements, implementation_effort, status)
SELECT
  (SELECT id FROM state_agencies WHERE code = 'DBHDS'),
  (SELECT id FROM spec_documents WHERE version = '1.7' AND agency_id = (SELECT id FROM state_agencies WHERE code = 'DBHDS')),
  (SELECT id FROM spec_documents WHERE version = '1.8' AND agency_id = (SELECT id FROM state_agencies WHERE code = 'DBHDS')),
  'segment_added', 'high', 'ZBH', 'ZBH (MAT Data)',
  'N/A', 'New: ZBH-1 MAT Indicator, ZBH-2 Med Type, ZBH-3 Start Date',
  'New ZBH segment for Medication Assisted Treatment (MAT) tracking',
  'HIGH IMPACT: New segment required for MAT patients. Requires EHR integration.',
  '1. Create ZBH segment generator. 2. Map MAT fields from EHR. 3. Add MAT data collection workflows.',
  'high', 'detected'
WHERE NOT EXISTS (SELECT 1 FROM spec_changes WHERE affected_field = 'ZBH (MAT Data)');

INSERT OR IGNORE INTO spec_changes (agency_id, old_document_id, new_document_id, change_type, severity, affected_segment, affected_field, old_value, new_value, description, ai_analysis, technical_requirements, implementation_effort, status)
SELECT
  (SELECT id FROM state_agencies WHERE code = 'DBHDS'),
  (SELECT id FROM spec_documents WHERE version = '1.7' AND agency_id = (SELECT id FROM state_agencies WHERE code = 'DBHDS')),
  (SELECT id FROM spec_documents WHERE version = '1.8' AND agency_id = (SELECT id FROM state_agencies WHERE code = 'DBHDS')),
  'validation_added', 'medium', 'PV1', 'PV1-44/45 (Dates)',
  'No cross-field validation', 'Discharge >= Admission required',
  'New validation: Discharge date cannot be before admission date',
  'Medium impact. Add pre-validation check for date logic.',
  'Add date comparison validation to pre-validation engine.',
  'low', 'detected'
WHERE NOT EXISTS (SELECT 1 FROM spec_changes WHERE affected_field = 'PV1-44/45 (Dates)');

-- ============================================
-- Pipeline Logs Table
-- Stores all pipeline execution events for analysis
-- ============================================
CREATE TABLE IF NOT EXISTS pipeline_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    batch_id TEXT,
    run_id TEXT NOT NULL,
    event_type TEXT NOT NULL,  -- 'start', 'phase', 'error', 'warning', 'info', 'complete'
    phase TEXT,                -- 'extract', 'validate', 'transform', 'load', 'submit'
    level TEXT DEFAULT 'info', -- 'debug', 'info', 'warning', 'error', 'fatal'
    message TEXT NOT NULL,
    details TEXT,              -- JSON with additional context
    error_code TEXT,
    error_stack TEXT,
    environment_mode TEXT,     -- 'demo', 'test', 'production'
    records_processed INTEGER,
    records_valid INTEGER,
    records_rejected INTEGER,
    duration_ms INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Index for fast log queries
CREATE INDEX IF NOT EXISTS idx_pipeline_logs_run_id ON pipeline_logs(run_id);
CREATE INDEX IF NOT EXISTS idx_pipeline_logs_batch_id ON pipeline_logs(batch_id);
CREATE INDEX IF NOT EXISTS idx_pipeline_logs_level ON pipeline_logs(level);
CREATE INDEX IF NOT EXISTS idx_pipeline_logs_created_at ON pipeline_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_pipeline_logs_event_type ON pipeline_logs(event_type);

-- ============================================
-- AI Audit Log Table
-- Tracks all AI interactions for compliance and review
-- ============================================
CREATE TABLE IF NOT EXISTS ai_audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    request_type TEXT NOT NULL,           -- 'knowledge_query', 'error_analysis', 'batch_analysis', 'fix_instructions'
    request_input TEXT NOT NULL,          -- The question or input provided
    response_summary TEXT,                -- Summary of AI response
    action_taken TEXT DEFAULT 'none',     -- 'none' (advisory), 'data_lookup', 'report_generated'
    model_used TEXT,                      -- 'claude-sonnet-4-20250514' etc.
    tokens_input INTEGER,
    tokens_output INTEGER,
    response_time_ms INTEGER,
    user_session TEXT,                    -- Optional session identifier
    ip_address TEXT,                      -- For audit trail
    success INTEGER DEFAULT 1,
    error_message TEXT,
    related_patient_id INTEGER,
    related_batch_id INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- AI Audit Log Indexes
CREATE INDEX IF NOT EXISTS idx_ai_audit_request_type ON ai_audit_log(request_type);
CREATE INDEX IF NOT EXISTS idx_ai_audit_created_at ON ai_audit_log(created_at);
CREATE INDEX IF NOT EXISTS idx_ai_audit_success ON ai_audit_log(success);
