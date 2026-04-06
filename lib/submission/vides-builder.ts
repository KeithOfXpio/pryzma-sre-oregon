/**
 * VIDES JSON Builder
 *
 * Generates WaMS-compliant VIDES JSON files from assessment records.
 * One JSON file per patient per assessment, uploaded to DBHDS via SFTP.
 *
 * Output format: Flat JSON object with metadata + question keys.
 * File naming: EHR_{CSBCode}_VIDES01_{FileID}_{RecordID}_{yyyymmdd}_{hhmmss}.json
 *
 * Spec: WaMS EHR Integration Data Specifications for VIDES v1.1 (2023-05-22)
 */

import type {
  VidesSubmissionBuilder,
  VidesAssessmentRecord,
  VidesPatientContext,
  VidesCustomerConfig,
  VidesBuildResult,
  VidesBatchBuildResult,
  VidesAssessmentType,
} from './vides-types';

// =============================================================================
// Question key maps per assessment type
// =============================================================================

// Keys are the JSON output field names (without 'q_' prefix).
// Order matches the WaMS spec and sample file.

const ADULT_QUESTION_KEYS = [
  // Section 0: Intake
  '0a', '0b', '0c', '0d', '0e', '0g', '0h', '0i',
  // Section 1: Health Status
  '1a', '1b', '1c', '1d', '1e', '1f', '1g', '1h', '1i', '1nc',
  // Section 2: Communication
  '2a', '2b', '2c', '2d', '2e', '2f', '2g1', '2nc',
  // Section 3: Task Learning Skills
  '3a', '3b', '3c', '3d', '3e', '3f', '3g', '3h', '3i', '3nc',
  // Section 4: Personal/Self-Care
  '4a1', '4b', '4c', '4d', '4nc',
  // Section 5: Motor Skills
  '5a', '5b', '5c', '5d', '5nc',
  // Section 6: Behavior
  '6a', '6b', '6c', '6d', '6e', '6nc',
  // Section 7: Community Living Skills
  '7a', '7b', '7c', '7d', '7e', '7f', '7g', '7nc',
  // Section 8: Self Direction Skills
  '8a', '8b', '8c', '8d', '8e', '8f', '8g', '8h', '8i', '8nc',
];

const CHILD_QUESTION_KEYS = [
  // Section 0: Intake
  '0a', '0b', '0c', '0d', '0e', '0g', '0h', '0i',
  // Section 1: Health Status (age-conditional)
  '1a', '1b', '1c', '1d', '1e', '1f', '1g', '1h', '1i', '1nc',
  // Section 2: Communication (child has both 2g and 2g1)
  '2a', '2b', '2c', '2d', '2e', '2f', '2g', '2g1', '2nc',
  // Section 3: Task Learning Skills (child has 3c1)
  '3a', '3b', '3c1', '3c', '3d', '3e', '3f', '3g', '3h', '3i', '3nc',
  // Section 4: Personal/Self-Care (child has both 4a and 4a1)
  '4a', '4a1', '4b', '4c', '4d', '4nc',
  // Section 5: Motor Skills
  '5a', '5b', '5c', '5d', '5nc',
  // Section 6: Behavior (age-conditional)
  '6a', '6b', '6c', '6d', '6e', '6nc',
  // Section 7: Community Living Skills (child has 7c1)
  '7a', '7b', '7c1', '7c', '7d', '7e', '7f', '7g', '7nc',
  // Section 8: Self Direction Skills (subset)
  '8a', '8c', '8d', '8f', '8g', '8i', '8nc',
];

const INFANT_QUESTION_KEYS = [
  // Section 0: Intake
  '0a', '0b', '0c', '0d', '0e', '0g', '0h', '0i',
  // Section 1: Health Status (fewer questions)
  '1b', '1c', '1e', '1f', '1g', '1nc',
  // Section 2: Communication (age-bracket milestones)
  '2a', '2b', '2c', '2d', '2e', '2f', '2g', '2h', '2i', '2j', '2k', '2l', '2m', '2n', '2nc',
  // Section 3: Task Learning Skills (milestones)
  '3a', '3b', '3c', '3d', '3e', '3f', '3g', '3h', '3i', '3j', '3k', '3l', '3m', '3n', '3o', '3nc',
  // Section 4: Motor Skills (milestones)
  '4a', '4b', '4c', '4d', '4e', '4f', '4g', '4h', '4i', '4j', '4k', '4l', '4m', '4n', '4o', '4nc',
  // Section 5: Social/Emotional (replaces Behavior for infants)
  '5a', '5b', '5c', '5d', '5e', '5f', '5g', '5h', '5i', '5j', '5k', '5l', '5m', '5n', '5o', '5nc',
];

/** Get the correct question keys for an assessment type */
function getQuestionKeys(type: VidesAssessmentType): string[] {
  switch (type) {
    case 'adult': return ADULT_QUESTION_KEYS;
    case 'child': return CHILD_QUESTION_KEYS;
    case 'infant': return INFANT_QUESTION_KEYS;
  }
}

// =============================================================================
// Date/time formatters
// =============================================================================

function formatDate(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10).replace(/-/g, '');
}

function formatTime(date: Date = new Date()): string {
  return date.toISOString().slice(11, 19).replace(/:/g, '');
}

// =============================================================================
// VidesBuilder Implementation
// =============================================================================

export class VidesBuilder implements VidesSubmissionBuilder {
  readonly formatType = 'vides_json';
  readonly fileExtension = '.json';
  readonly contentType = 'application/json';

  /**
   * Build a single VIDES JSON file from one assessment record.
   *
   * Output is a flat JSON object matching the WaMS spec:
   *   { "Version": "1.1", "ActionType": "N", ..., "1a": 1, "1b": 2, ... }
   */
  buildRecord(
    assessment: VidesAssessmentRecord,
    patient: VidesPatientContext,
    config: VidesCustomerConfig,
  ): VidesBuildResult {
    const now = new Date();
    const questionKeys = getQuestionKeys(assessment.assessment_type);

    // Build the flat JSON object per WaMS spec
    const json: Record<string, unknown> = {
      Version: assessment.version || '1.1',
      ActionType: assessment.action_type,
      RecordID: assessment.record_id,
      CSBCode: config.csbCode,
      Medicaid: assessment.medicaid || null,
      SSN: assessment.ssn || patient.ssn || null,
      PersonID: assessment.wams_person_id || patient.wams_person_id || null,
    };

    // Map question columns: q_0a → "0a", q_1nc → "1nc", etc.
    for (const key of questionKeys) {
      const dbColumn = `q_${key}`;
      const value = assessment[dbColumn];
      json[key] = value !== undefined ? value : null;
    }

    const fileName = this.generateFileName(assessment.record_id, config);
    const content = JSON.stringify(json, null, 2);

    return {
      content,
      fileName,
      recordId: assessment.record_id,
      assessmentType: assessment.assessment_type,
      patientName: `${patient.last_name}, ${patient.first_name}`,
      consumerId: patient.consumer_id,
    };
  }

  /**
   * Build all VIDES JSON files for a batch of assessments.
   * Unlike HL7 (one combined file), VIDES produces one file per assessment.
   */
  buildBatch(
    records: Array<{
      assessment: VidesAssessmentRecord;
      patient: VidesPatientContext;
    }>,
    config: VidesCustomerConfig,
  ): VidesBatchBuildResult {
    const results: VidesBuildResult[] = [];
    let adultCount = 0;
    let childCount = 0;
    let infantCount = 0;

    for (const { assessment, patient } of records) {
      const result = this.buildRecord(assessment, patient, config);
      results.push(result);

      switch (assessment.assessment_type) {
        case 'adult': adultCount++; break;
        case 'child': childCount++; break;
        case 'infant': infantCount++; break;
      }
    }

    return {
      records: results,
      adultCount,
      childCount,
      infantCount,
      recordCount: results.length,
    };
  }

  /**
   * Generate filename per WaMS spec:
   * EHR_{CSBCode}_VIDES01_{FileID}_{RecordID}_{yyyymmdd}_{hhmmss}.json
   */
  generateFileName(
    recordId: string,
    config: VidesCustomerConfig,
    fileId?: string,
  ): string {
    const now = new Date();
    const dateStr = formatDate(now);
    const timeStr = formatTime(now);
    const fid = fileId || `${dateStr}${timeStr}`;
    return `EHR_${config.csbCode}_VIDES01_${fid}_${recordId}_${dateStr}_${timeStr}.json`;
  }
}
