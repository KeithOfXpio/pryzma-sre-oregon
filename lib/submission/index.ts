/**
 * Submission Format Abstraction Layer
 *
 * Provides a common interface for building submission messages/files
 * for different state agencies. Each agency has its own format:
 * - DBHDS (Virginia): HL7 v2.8 ADT messages
 * - AKAIMS (Alaska): Clinical file CSV upload
 */

// =============================================================================
// Shared Types (used by all builders and the pipeline route)
// =============================================================================

export interface DiagnosisRecord {
  id: number;
  patient_id: number;
  visit_id: number;
  set_id: number;
  diagnosis_code: string;
  diagnosis_description: string | null;
  diagnosis_start_date: string | null;
  diagnosis_end_date: string | null;
  diagnosis_type: string | null;
}

export interface InsuranceRecord {
  id: number;
  patient_id: number;
  set_id: number;
  plan_id: string;
  company_id: string;
  insurance_type: string | null;
  medicaid_number: string | null;
}

export interface PatientRecord {
  patient_id: number;
  visit_id: number;
  consumer_id: string;
  first_name: string;
  last_name: string;
  middle_name: string | null;
  date_of_birth: string | null;
  gender_code: string | null;
  race_code: string | null;
  hispanic_origin_code: string | null;
  military_status: string | null;
  ssn: string | null;
  street_address: string | null;
  city: string | null;
  state: string | null;
  zip_code: string | null;
  county_fips: string | null;
  phone: string | null;
  email: string | null;
  visit_number: string;
  patient_class: string;
  referral_source_code: string | null;
  admission_date: string;
  discharge_date: string | null;
  discharge_status: string | null;
  message_type: string;
  // ZAA.1-28 core behavioral health
  type_of_residence: string | null;
  school_attendance: string | null;
  education_level: string | null;
  employment_status: string | null;
  prior_episodes: string | null;
  drug_type_primary: string | null;
  method_primary: string | null;
  frequency_primary: string | null;
  age_first_use_primary: string | null;
  drug_type_secondary: string | null;
  method_secondary: string | null;
  frequency_secondary: string | null;
  age_first_use_secondary: string | null;
  drug_type_tertiary: string | null;
  method_tertiary: string | null;
  frequency_tertiary: string | null;
  age_first_use_tertiary: string | null;
  arrests_prior_30_days: string | null;
  social_connectedness: string | null;
  smi_sed_status: string | null;
  system_transaction_type: string | null;
  client_transaction_type: string | null;
  discharge_client_transaction_type: string | null;
  first_available_appointment: string | null;
  female_with_dependent_children: string | null;
  independent_living_status: string | null;
  pregnant_status: string | null;
  gender_identity: string | null;
  // ZAA.29-52 assessments
  assessment_columbia_date: string | null;
  assessment_columbia_value: string | null;
  assessment_bmi_date: string | null;
  assessment_bmi_value: string | null;
  assessment_bmi_followup_date: string | null;
  assessment_bmi_followup_value: string | null;
  assessment_phq9_date: string | null;
  assessment_phq9_value: string | null;
  assessment_same_day_access_date: string | null;
  assessment_same_day_access_value: string | null;
  assessment_first_appt_offered_date: string | null;
  assessment_first_appt_offered_value: string | null;
  assessment_primary_care_date: string | null;
  assessment_primary_care_value: string | null;
  assessment_antipsychotic_date: string | null;
  assessment_antipsychotic_value: string | null;
  assessment_metabolic_date: string | null;
  assessment_metabolic_value: string | null;
  assessment_dla20_date: string | null;
  assessment_dla20_value: string | null;
  assessment_referral_dest_date: string | null;
  assessment_referral_dest_value: string | null;
  assessment_tuberculosis_date: string | null;
  assessment_tuberculosis_value: string | null;
  // Allow additional fields from v2.1 or other expansions (index signature)
  [key: string]: any;
}

/** Result of building a single record's submission content */
export interface BuildResult {
  /** The formatted content (HL7 message, CSV row, etc.) */
  content: string;
  /** Tracking ID for this record (message control ID, row ID, etc.) */
  trackingId: string;
}

/** Result of building an entire batch */
export interface BatchBuildResult {
  /** Combined file content for all records */
  fileContent: string;
  /** Individual build results for tracking */
  records: BuildResult[];
  /** Number of records in the batch */
  recordCount: number;
}

/** Customer config passed to builders for dynamic values */
export interface SubmissionCustomerConfig {
  agencyCode: string;
  agencyName: string;
  customerName: string;
  ehrSystem: string;
  /** The submission_format from customers table: 'hl7_v28' | 'akaims_csv' */
  submissionFormat: string;
  /** Agency ID (FK to state_agencies) — needed for metadata-driven segment building */
  agencyId?: number;
  /** Optional additional config from customers.config_json */
  extraConfig?: Record<string, unknown>;
}

// =============================================================================
// SubmissionBuilder Interface
// =============================================================================

/**
 * Interface that all submission format builders must implement.
 * Each agency format (HL7, AKAIMS CSV, etc.) provides its own implementation.
 */
export interface SubmissionBuilder {
  /** Format identifier (e.g., 'hl7_v28', 'akaims_csv') */
  readonly formatType: string;

  /** File extension for output files (e.g., '.hl7', '.csv') */
  readonly fileExtension: string;

  /** MIME type for the output (e.g., 'text/plain', 'text/csv') */
  readonly contentType: string;

  /**
   * Build submission content for a single patient record.
   * For HL7: generates a complete ADT message.
   * For AKAIMS: generates a CSV row.
   */
  buildRecord(
    record: PatientRecord,
    diagnoses: DiagnosisRecord[],
    insurances: InsuranceRecord[],
    config: SubmissionCustomerConfig,
  ): BuildResult;

  /**
   * Build a complete batch file from multiple records.
   * For HL7: joins messages with CRLF separator.
   * For AKAIMS: generates CSV with header row + data rows.
   */
  buildBatch(
    records: Array<{
      record: PatientRecord;
      diagnoses: DiagnosisRecord[];
      insurances: InsuranceRecord[];
    }>,
    config: SubmissionCustomerConfig,
  ): BatchBuildResult;

  /**
   * Generate the output filename for a batch.
   * For HL7: DBHDS_ADT_YYYYMMDDHHmmss.hl7
   * For AKAIMS: AKAIMS_Clinical_YYYYMMDDHHmmss.csv
   */
  generateFileName(batchId: string, config: SubmissionCustomerConfig): string;
}
