/**
 * VIDES Submission Types
 *
 * Separate interface from ADT SubmissionBuilder because VIDES assessments
 * are fundamentally different: no visits, no diagnoses, no insurance arrays,
 * no HL7 segments. One flat JSON file per patient per assessment.
 *
 * Spec: WaMS EHR Integration Data Specifications for VIDES v1.1 (2023-05-22)
 */

// =============================================================================
// VIDES Assessment Record (DB → Builder input)
// =============================================================================

/** Common metadata fields shared by all three assessment types */
export interface VidesAssessmentBase {
  id: number;
  patient_id: number;
  customer_id: number;

  // VIDES metadata
  version: string;        // '1.1'
  action_type: string;    // 'N' = New, 'U' = Update
  record_id: string;      // Stable EHR record ID
  csb_code: string;       // 3-digit WaMS CSB code
  medicaid: string | null;
  ssn: string | null;
  wams_person_id: string | null;

  // Submission tracking
  status: string;         // pending, submitted, accepted, rejected
  batch_id: number | null;
  submitted_at: string | null;
  response_code: string | null;
  response_message: string | null;
  response_at: string | null;

  created_at: string;
  updated_at: string;

  // Question columns (q_0a, q_1a, etc.) — accessed via index signature
  [key: string]: unknown;
}

/** Assessment type discriminator */
export type VidesAssessmentType = 'adult' | 'child' | 'infant';

/** Full assessment record with type tag */
export interface VidesAssessmentRecord extends VidesAssessmentBase {
  assessment_type: VidesAssessmentType;
}

/** Patient context needed by the builder (linked via patient_id FK) */
export interface VidesPatientContext {
  patient_id: number;
  consumer_id: string;
  first_name: string;
  last_name: string;
  middle_name: string | null;
  date_of_birth: string | null;
  ssn: string | null;
  wams_person_id: string | null;
}

// =============================================================================
// VIDES Build Results
// =============================================================================

/** Result of building a single VIDES JSON file */
export interface VidesBuildResult {
  /** JSON content string */
  content: string;
  /** Output filename per WaMS spec */
  fileName: string;
  /** Record ID for tracking */
  recordId: string;
  /** Assessment type (adult/child/infant) */
  assessmentType: VidesAssessmentType;
  /** Patient identifiers for UI display */
  patientName: string;
  consumerId: string;
}

/** Result of building an entire VIDES batch */
export interface VidesBatchBuildResult {
  /** Individual build results */
  records: VidesBuildResult[];
  /** Count by type */
  adultCount: number;
  childCount: number;
  infantCount: number;
  /** Total records in batch */
  recordCount: number;
}

// =============================================================================
// VIDES Customer Config
// =============================================================================

export interface VidesCustomerConfig {
  /** 3-digit WaMS CSB code (e.g., '023') */
  csbCode: string;
  /** Customer name for display */
  customerName: string;
  /** EHR system name */
  ehrSystem: string;
  /** SFTP config from customers.config_json */
  sftp?: {
    inboundFolder: string;
    outboundFolder: string;
    archiveFolder: string;
  };
}

// =============================================================================
// VidesSubmissionBuilder Interface
// =============================================================================

/**
 * Interface for VIDES JSON submission builders.
 * Intentionally separate from SubmissionBuilder (ADT/HL7) because
 * VIDES has fundamentally different inputs and outputs.
 */
export interface VidesSubmissionBuilder {
  /** Format identifier */
  readonly formatType: string;

  /** File extension */
  readonly fileExtension: string;

  /** MIME type */
  readonly contentType: string;

  /**
   * Build a single VIDES JSON file from one assessment record.
   */
  buildRecord(
    assessment: VidesAssessmentRecord,
    patient: VidesPatientContext,
    config: VidesCustomerConfig,
  ): VidesBuildResult;

  /**
   * Build all VIDES JSON files for a batch of assessments.
   */
  buildBatch(
    records: Array<{
      assessment: VidesAssessmentRecord;
      patient: VidesPatientContext;
    }>,
    config: VidesCustomerConfig,
  ): VidesBatchBuildResult;

  /**
   * Generate the output filename for a single assessment.
   * Pattern: EHR_{CSBCode}_VIDES01_{FileID}_{RecordID}_{yyyymmdd}_{hhmmss}.json
   */
  generateFileName(
    recordId: string,
    config: VidesCustomerConfig,
    fileId?: string,
  ): string;
}
