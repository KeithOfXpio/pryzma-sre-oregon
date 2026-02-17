-- Migration 006: Add validation_key bridge column to field_catalog
-- Bridges canonical DB column names to the SHORT validation keys used by
-- validation_rules.field_name and all 12 custom validators in validation-engine-db.ts.
--
-- The validation engine does record[rule.field_name], so these SHORT keys
-- (dob, gender, pregnant, smi_sed, etc.) cannot change without rewriting all validators.
-- This column lets the shared metadata module (lib/field-metadata.ts) produce
-- RecordToValidate objects with the correct keys from DB column names.

ALTER TABLE field_catalog ADD COLUMN IF NOT EXISTS validation_key TEXT;

CREATE INDEX IF NOT EXISTS idx_field_catalog_validation_key ON field_catalog(validation_key) WHERE validation_key IS NOT NULL;

-- Populate validation_key for all fields that have SHORT key mappings.
-- Only fields that participate in validation need this; others remain NULL.

-- PID fields
UPDATE field_catalog SET validation_key = 'consumer_id'    WHERE pryzma_table = 'patients' AND pryzma_column = 'consumer_id';
UPDATE field_catalog SET validation_key = 'first_name'     WHERE pryzma_table = 'patients' AND pryzma_column = 'first_name';
UPDATE field_catalog SET validation_key = 'last_name'      WHERE pryzma_table = 'patients' AND pryzma_column = 'last_name';
UPDATE field_catalog SET validation_key = 'dob'            WHERE pryzma_table = 'patients' AND pryzma_column = 'date_of_birth';
UPDATE field_catalog SET validation_key = 'gender'         WHERE pryzma_table = 'patients' AND pryzma_column = 'gender_code';
UPDATE field_catalog SET validation_key = 'race'           WHERE pryzma_table = 'patients' AND pryzma_column = 'race_code';
UPDATE field_catalog SET validation_key = 'hispanic_origin' WHERE pryzma_table = 'patients' AND pryzma_column = 'hispanic_origin_code';
UPDATE field_catalog SET validation_key = 'military_status' WHERE pryzma_table = 'patients' AND pryzma_column = 'military_status';
UPDATE field_catalog SET validation_key = 'ssn'            WHERE pryzma_table = 'patients' AND pryzma_column = 'ssn';
UPDATE field_catalog SET validation_key = 'address_line1'  WHERE pryzma_table = 'patients' AND pryzma_column = 'street_address';
UPDATE field_catalog SET validation_key = 'city'           WHERE pryzma_table = 'patients' AND pryzma_column = 'city';
UPDATE field_catalog SET validation_key = 'state'          WHERE pryzma_table = 'patients' AND pryzma_column = 'state';
UPDATE field_catalog SET validation_key = 'zip'            WHERE pryzma_table = 'patients' AND pryzma_column = 'zip_code';
UPDATE field_catalog SET validation_key = 'phone'          WHERE pryzma_table = 'patients' AND pryzma_column = 'phone';
UPDATE field_catalog SET validation_key = 'email'          WHERE pryzma_table = 'patients' AND pryzma_column = 'email';

-- PV1 fields
UPDATE field_catalog SET validation_key = 'patient_class'    WHERE pryzma_table = 'patient_visits' AND pryzma_column = 'patient_class';
UPDATE field_catalog SET validation_key = 'referral_source'  WHERE pryzma_table = 'patient_visits' AND pryzma_column = 'referral_source_code';
UPDATE field_catalog SET validation_key = 'admission_date'   WHERE pryzma_table = 'patient_visits' AND pryzma_column = 'admission_date';
UPDATE field_catalog SET validation_key = 'discharge_date'   WHERE pryzma_table = 'patient_visits' AND pryzma_column = 'discharge_date';
UPDATE field_catalog SET validation_key = 'discharge_status' WHERE pryzma_table = 'patient_visits' AND pryzma_column = 'discharge_status';
UPDATE field_catalog SET validation_key = 'message_type'     WHERE pryzma_table = 'patient_visits' AND pryzma_column = 'message_type';

-- ZAA.1-28 core behavioral health
UPDATE field_catalog SET validation_key = 'type_of_residence'       WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'type_of_residence';
UPDATE field_catalog SET validation_key = 'school_attendance'       WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'school_attendance';
UPDATE field_catalog SET validation_key = 'education'               WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'education_level';
UPDATE field_catalog SET validation_key = 'employment'              WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'employment_status';
UPDATE field_catalog SET validation_key = 'prior_episodes'          WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'prior_episodes';
UPDATE field_catalog SET validation_key = 'primary_drug'            WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'drug_type_primary';
UPDATE field_catalog SET validation_key = 'primary_drug_method'     WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'method_primary';
UPDATE field_catalog SET validation_key = 'primary_drug_frequency'  WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'frequency_primary';
UPDATE field_catalog SET validation_key = 'primary_drug_age_first_use'  WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'age_first_use_primary';
UPDATE field_catalog SET validation_key = 'secondary_drug'          WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'drug_type_secondary';
UPDATE field_catalog SET validation_key = 'secondary_drug_method'   WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'method_secondary';
UPDATE field_catalog SET validation_key = 'secondary_drug_frequency' WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'frequency_secondary';
UPDATE field_catalog SET validation_key = 'secondary_drug_age_first_use' WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'age_first_use_secondary';
UPDATE field_catalog SET validation_key = 'tertiary_drug'           WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'drug_type_tertiary';
UPDATE field_catalog SET validation_key = 'tertiary_drug_method'    WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'method_tertiary';
UPDATE field_catalog SET validation_key = 'tertiary_drug_frequency' WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'frequency_tertiary';
UPDATE field_catalog SET validation_key = 'tertiary_drug_age_first_use' WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'age_first_use_tertiary';
UPDATE field_catalog SET validation_key = 'arrests_prior_30_days'   WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'arrests_prior_30_days';
UPDATE field_catalog SET validation_key = 'social_connectedness'    WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'social_connectedness';
UPDATE field_catalog SET validation_key = 'smi_sed'                 WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'smi_sed_status';
UPDATE field_catalog SET validation_key = 'system_transaction_type' WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'system_transaction_type';
UPDATE field_catalog SET validation_key = 'client_transaction_type' WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'client_transaction_type';
UPDATE field_catalog SET validation_key = 'discharge_client_transaction_type' WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'discharge_client_transaction_type';
UPDATE field_catalog SET validation_key = 'first_available_appointment' WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'first_available_appointment';
UPDATE field_catalog SET validation_key = 'pregnant'                WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'pregnant_status';
UPDATE field_catalog SET validation_key = 'gender_identity'         WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'gender_identity';

-- ZAA.29-52 assessments (mapped to assessment_date_N / assessment_value_N for custom validators)
UPDATE field_catalog SET validation_key = 'assessment_date_1'  WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'assessment_columbia_date';
UPDATE field_catalog SET validation_key = 'assessment_value_1' WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'assessment_columbia_value';
UPDATE field_catalog SET validation_key = 'assessment_date_2'  WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'assessment_bmi_date';
UPDATE field_catalog SET validation_key = 'assessment_value_2' WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'assessment_bmi_value';
UPDATE field_catalog SET validation_key = 'assessment_date_3'  WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'assessment_bmi_followup_date';
UPDATE field_catalog SET validation_key = 'assessment_value_3' WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'assessment_bmi_followup_value';
UPDATE field_catalog SET validation_key = 'assessment_date_4'  WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'assessment_phq9_date';
UPDATE field_catalog SET validation_key = 'assessment_value_4' WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'assessment_phq9_value';
UPDATE field_catalog SET validation_key = 'assessment_date_5'  WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'assessment_same_day_access_date';
UPDATE field_catalog SET validation_key = 'assessment_value_5' WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'assessment_same_day_access_value';
UPDATE field_catalog SET validation_key = 'assessment_date_6'  WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'assessment_first_appt_offered_date';
UPDATE field_catalog SET validation_key = 'assessment_value_6' WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'assessment_first_appt_offered_value';
UPDATE field_catalog SET validation_key = 'assessment_date_7'  WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'assessment_primary_care_date';
UPDATE field_catalog SET validation_key = 'assessment_value_7' WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'assessment_primary_care_value';
UPDATE field_catalog SET validation_key = 'assessment_date_8'  WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'assessment_antipsychotic_date';
UPDATE field_catalog SET validation_key = 'assessment_value_8' WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'assessment_antipsychotic_value';
UPDATE field_catalog SET validation_key = 'assessment_date_9'  WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'assessment_metabolic_date';
UPDATE field_catalog SET validation_key = 'assessment_value_9' WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'assessment_metabolic_value';
UPDATE field_catalog SET validation_key = 'assessment_date_10' WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'assessment_dla20_date';
UPDATE field_catalog SET validation_key = 'assessment_value_10' WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'assessment_dla20_value';
UPDATE field_catalog SET validation_key = 'assessment_date_11' WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'assessment_referral_dest_date';
UPDATE field_catalog SET validation_key = 'assessment_value_11' WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'assessment_referral_dest_value';
UPDATE field_catalog SET validation_key = 'assessment_date_12' WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'assessment_tuberculosis_date';
UPDATE field_catalog SET validation_key = 'assessment_value_12' WHERE pryzma_table = 'zaa_segments' AND pryzma_column = 'assessment_tuberculosis_value';

-- Insurance/Diagnosis fields used in validation
UPDATE field_catalog SET validation_key = 'insurance_type'   WHERE pryzma_table = 'insurances' AND pryzma_column = 'insurance_type';
UPDATE field_catalog SET validation_key = 'medicaid_number'  WHERE pryzma_table = 'insurances' AND pryzma_column = 'medicaid_number';
UPDATE field_catalog SET validation_key = 'diagnosis_code'   WHERE pryzma_table = 'diagnoses'  AND pryzma_column = 'diagnosis_code';
