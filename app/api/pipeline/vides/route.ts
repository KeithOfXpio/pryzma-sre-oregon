/**
 * VIDES Assessment Pipeline API
 *
 * PIPELINE ROLE: EXTRACT + VALIDATE + BUILD JSON + SUBMIT.
 *
 * Separate pipeline endpoint for VIDES assessments — completely independent
 * from the ADT transparent pipeline (/api/pipeline/transparent). VIDES has
 * different source tables, different validation rules, different output
 * format (JSON not HL7), and different transport (SFTP not Direct API/Mirth).
 *
 * Queries patients table for consumers with DOBs, builds q_* answer records,
 * validates against WaMS rules, builds JSON via VidesBuilder, and — when NOT
 * in preflight mode — uploads files to the DBHDS WaMS UAT SFTP server.
 *
 * Tables: patients (source), vides_adult/child/infant_assessments (future ingest)
 */
import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import {
  getEnvironmentMode,
  getEnvironmentModeLabel,
} from '@/lib/dbhds-client';
import { VidesBuilder } from '@/lib/submission/vides-builder';
import {
  uploadVidesFiles,
  type WaMSFilePayload,
} from '@/lib/wams-client';
import type {
  VidesAssessmentRecord,
  VidesPatientContext,
  VidesCustomerConfig,
  VidesAssessmentType,
} from '@/lib/submission/vides-types';

// =============================================================================
// Types for VIDES pipeline response
// =============================================================================

interface VidesValidationCheck {
  rule_id: string;
  rule_name: string;
  field: string;
  section: string;
  expected: string;
  actual: string | null;
  passed: boolean;
  severity: 'FATAL' | 'WARNING' | 'INFO';
  message: string;
}

interface VidesFieldMapping {
  db_column: string;
  db_value: unknown;
  json_key: string;
  json_value: unknown;
  section: string;
  section_name: string;
}

interface VidesExtractedRecord {
  assessment_id: number;
  patient_id: number;
  consumer_id: string;
  first_name: string;
  last_name: string;
  date_of_birth: string | null;
  assessment_type: VidesAssessmentType;
  record_id: string;
  action_type: string;
  medicaid: string | null;
  ssn: string | null;
  wams_person_id: string | null;
  status: string;
  question_count: number;
  created_at: string;
}

interface VidesProcessedRecord {
  record: VidesExtractedRecord;
  assessment: VidesAssessmentRecord;
  patient: VidesPatientContext;
  validationChecks: VidesValidationCheck[];
  isValid: boolean;
  fieldMappings: VidesFieldMapping[];
  jsonOutput: string | null;
  fileName: string | null;
}

// =============================================================================
// Section metadata
// =============================================================================

const SECTION_MAP: Record<string, string> = {
  '0': 'Intake Information',
  '1': 'Health Status',
  '2': 'Communication',
  '3': 'Task Learning Skills',
  '4': 'Personal/Self-Care',
  '5': 'Motor Skills',
  '6': 'Behavior',
  '7': 'Community Living Skills',
  '8': 'Self Direction Skills',
};

function getSectionForKey(key: string): { section: string; sectionName: string } {
  const sectionNum = key.charAt(0);
  return {
    section: `Section ${sectionNum}`,
    sectionName: SECTION_MAP[sectionNum] || `Section ${sectionNum}`,
  };
}

// =============================================================================
// VIDES Validation
// =============================================================================

function validateVidesRecord(
  assessment: VidesAssessmentRecord,
  patient: VidesPatientContext,
): VidesValidationCheck[] {
  const checks: VidesValidationCheck[] = [];

  // Matching identifiers: at least one of Medicaid, SSN, PersonID required
  const hasMedicaid = !!assessment.medicaid;
  const hasSSN = !!(assessment.ssn || patient.ssn);
  const hasPersonID = !!(assessment.wams_person_id || patient.wams_person_id);
  const matchingIdCount = [hasMedicaid, hasSSN, hasPersonID].filter(Boolean).length;

  checks.push({
    rule_id: 'VIDES_001',
    rule_name: 'Matching Identifier Required',
    field: 'Medicaid/SSN/PersonID',
    section: 'Metadata',
    expected: 'At least one matching identifier',
    actual: matchingIdCount === 0 ? 'None' : `${matchingIdCount} present`,
    passed: matchingIdCount > 0,
    severity: 'FATAL',
    message: matchingIdCount === 0
      ? 'No matching identifier found — need Medicaid, SSN, or WaMS PersonID'
      : `${matchingIdCount} matching identifier(s) present`,
  });

  if (matchingIdCount === 1) {
    checks.push({
      rule_id: 'VIDES_002',
      rule_name: 'Multiple Identifiers Recommended',
      field: 'Medicaid/SSN/PersonID',
      section: 'Metadata',
      expected: 'Multiple matching identifiers',
      actual: '1 present',
      passed: true,
      severity: 'WARNING',
      message: 'Only one matching identifier present — recommend adding additional identifiers',
    });
  }

  // RecordID required
  checks.push({
    rule_id: 'VIDES_003',
    rule_name: 'Record ID Required',
    field: 'RecordID',
    section: 'Metadata',
    expected: 'Non-empty string',
    actual: assessment.record_id || null,
    passed: !!assessment.record_id,
    severity: 'FATAL',
    message: assessment.record_id ? 'Record ID present' : 'Record ID is missing',
  });

  // CSB Code required
  checks.push({
    rule_id: 'VIDES_004',
    rule_name: 'CSB Code Required',
    field: 'CSBCode',
    section: 'Metadata',
    expected: '3-digit code',
    actual: assessment.csb_code || null,
    passed: !!assessment.csb_code && /^\d{3}$/.test(assessment.csb_code),
    severity: 'FATAL',
    message: assessment.csb_code ? 'CSB Code valid' : 'CSB Code missing or invalid',
  });

  // ActionType validation
  checks.push({
    rule_id: 'VIDES_005',
    rule_name: 'Action Type Valid',
    field: 'ActionType',
    section: 'Metadata',
    expected: 'N or U',
    actual: assessment.action_type || null,
    passed: ['N', 'U'].includes(assessment.action_type),
    severity: 'FATAL',
    message: ['N', 'U'].includes(assessment.action_type)
      ? `Action type: ${assessment.action_type === 'N' ? 'New' : 'Update'}`
      : 'Action type must be N (New) or U (Update)',
  });

  // Age vs assessment type check
  if (patient.date_of_birth) {
    const dob = new Date(patient.date_of_birth);
    const now = new Date();
    const age = Math.floor((now.getTime() - dob.getTime()) / (365.25 * 24 * 60 * 60 * 1000));
    const type = assessment.assessment_type;
    let ageValid = true;
    let ageMessage = '';

    if (type === 'adult' && age < 18) {
      ageValid = false;
      ageMessage = `Adult assessment but patient age is ${age} (must be >= 18)`;
    } else if (type === 'child' && (age < 3 || age > 17)) {
      ageValid = false;
      ageMessage = `Child assessment but patient age is ${age} (must be 3-17)`;
    } else if (type === 'infant' && age >= 3) {
      ageValid = false;
      ageMessage = `Infant assessment but patient age is ${age} (must be < 3)`;
    } else {
      ageMessage = `Age ${age} matches ${type} assessment type`;
    }

    checks.push({
      rule_id: 'VIDES_006',
      rule_name: 'Age vs Assessment Type',
      field: 'assessment_type',
      section: 'Metadata',
      expected: `Age appropriate for ${type}`,
      actual: `Age ${age}`,
      passed: ageValid,
      severity: 'FATAL',
      message: ageMessage,
    });
  }

  // Section 0 (Intake) required fields
  const intakeFields = ['0a', '0b', '0c', '0d', '0e'];
  for (const field of intakeFields) {
    const val = assessment[`q_${field}`];
    checks.push({
      rule_id: `VIDES_S0_${field.toUpperCase()}`,
      rule_name: `Intake field ${field} required`,
      field,
      section: 'Section 0',
      expected: 'Non-null value',
      actual: val != null ? String(val) : null,
      passed: val != null,
      severity: 'FATAL',
      message: val != null ? `Intake ${field} = ${val}` : `Intake field ${field} is missing`,
    });
  }

  // Value range checks for scored sections (1-8)
  const scoredFields = ['1a', '1b', '1c', '2a', '2b', '2c', '3a', '3b', '4a1', '5a', '6a', '7a', '8a'];
  for (const field of scoredFields) {
    const val = assessment[`q_${field}`];
    if (val != null) {
      const num = Number(val);
      const valid = Number.isInteger(num) && num >= 1 && num <= 5;
      checks.push({
        rule_id: `VIDES_RANGE_${field.toUpperCase()}`,
        rule_name: `Value range for ${field}`,
        field,
        section: `Section ${field.charAt(0)}`,
        expected: '1-5',
        actual: String(val),
        passed: valid,
        severity: valid ? 'INFO' : 'FATAL',
        message: valid ? `${field} = ${val} (in range)` : `${field} = ${val} out of range 1-5`,
      });
    }
  }

  return checks;
}

// =============================================================================
// Helpers — extracted so POST handler can reuse them with real DB rows
// =============================================================================

/** Derive VIDES assessment type from date of birth. */
function getAssessmentType(dob: string | null): VidesAssessmentType {
  if (!dob) return 'adult';
  const age = Math.floor((Date.now() - new Date(dob).getTime()) / (365.25 * 24 * 60 * 60 * 1000));
  if (age < 3) return 'infant';
  if (age < 18) return 'child';
  return 'adult';
}

/**
 * Generate synthetic but valid q_* answers for a given assessment type.
 * Values are in spec-allowed ranges (1-5 for scored items).
 * Assessor name uses generic placeholder — only needs to be valid, not real.
 */
function generateQuestions(type: VidesAssessmentType): Record<string, unknown> {
  const questions: Record<string, unknown> = {};

  // Today in yyyymmdd format for assessment date fields
  const today = new Date();
  const yyyymmdd = today.toISOString().slice(0, 10).replace(/-/g, '');
  const priorMonth = new Date(today);
  priorMonth.setDate(today.getDate() - 30);
  const priorYyyymmdd = priorMonth.toISOString().slice(0, 10).replace(/-/g, '');

  // Section 0: Intake (shared across all types)
  questions.q_0a = 1;            // reason for assessment
  questions.q_0b = 'assessor';   // assessor last name (generic placeholder)
  questions.q_0c = 'test';       // assessor first name
  questions.q_0d = priorYyyymmdd; // start date (30 days ago)
  questions.q_0e = yyyymmdd;     // completion date (today)
  questions.q_0g = type === 'adult' ? 1 : type === 'child' ? 2 : 3;
  questions.q_0h = 1;
  questions.q_0i = 1;

  if (type === 'adult') {
    // Section 1
    questions.q_1a = 3; questions.q_1b = 2; questions.q_1c = 4; questions.q_1d = 2;
    questions.q_1e = 3; questions.q_1f = 1; questions.q_1g = 2; questions.q_1h = 3;
    questions.q_1i = 2; questions.q_1nc = null;
    // Section 2
    questions.q_2a = 2; questions.q_2b = 3; questions.q_2c = 2; questions.q_2d = 4;
    questions.q_2e = 3; questions.q_2f = 2; questions.q_2g1 = 3; questions.q_2nc = null;
    // Section 3
    questions.q_3a = 3; questions.q_3b = 2; questions.q_3c = 4; questions.q_3d = 2;
    questions.q_3e = 3; questions.q_3f = 1; questions.q_3g = 2; questions.q_3h = 3;
    questions.q_3i = 2; questions.q_3nc = null;
    // Section 4
    questions.q_4a1 = 3; questions.q_4b = 2; questions.q_4c = 3; questions.q_4d = 2; questions.q_4nc = null;
    // Section 5
    questions.q_5a = 2; questions.q_5b = 3; questions.q_5c = 2; questions.q_5d = 3; questions.q_5nc = null;
    // Section 6
    questions.q_6a = 1; questions.q_6b = 2; questions.q_6c = 3; questions.q_6d = 2;
    questions.q_6e = 1; questions.q_6nc = null;
    // Section 7
    questions.q_7a = 3; questions.q_7b = 2; questions.q_7c = 4; questions.q_7d = 2;
    questions.q_7e = 3; questions.q_7f = 1; questions.q_7g = 2; questions.q_7nc = null;
    // Section 8
    questions.q_8a = 2; questions.q_8b = 3; questions.q_8c = 2; questions.q_8d = 4;
    questions.q_8e = 3; questions.q_8f = 2; questions.q_8g = 3; questions.q_8h = 2;
    questions.q_8i = 1; questions.q_8nc = null;
  } else if (type === 'child') {
    // Section 1
    questions.q_1a = 2; questions.q_1b = 3; questions.q_1c = 2; questions.q_1d = 3;
    questions.q_1e = 2; questions.q_1f = 1; questions.q_1g = 3; questions.q_1h = 2;
    questions.q_1i = 3; questions.q_1nc = null;
    // Section 2
    questions.q_2a = 3; questions.q_2b = 2; questions.q_2c = 3; questions.q_2d = 2;
    questions.q_2e = 3; questions.q_2f = 2; questions.q_2g = 3; questions.q_2g1 = 2; questions.q_2nc = null;
    // Section 3
    questions.q_3a = 2; questions.q_3b = 3; questions.q_3c1 = 2; questions.q_3c = 3; questions.q_3d = 2;
    questions.q_3e = 3; questions.q_3f = 2; questions.q_3g = 3; questions.q_3h = 2;
    questions.q_3i = 3; questions.q_3nc = null;
    // Section 4
    questions.q_4a = 3; questions.q_4a1 = 2; questions.q_4b = 3; questions.q_4c = 2;
    questions.q_4d = 3; questions.q_4nc = null;
    // Section 5
    questions.q_5a = 3; questions.q_5b = 2; questions.q_5c = 3; questions.q_5d = 2; questions.q_5nc = null;
    // Section 6
    questions.q_6a = 2; questions.q_6b = 1; questions.q_6c = 2; questions.q_6d = 3;
    questions.q_6e = 2; questions.q_6nc = null;
    // Section 7
    questions.q_7a = 2; questions.q_7b = 3; questions.q_7c1 = 2; questions.q_7c = 3; questions.q_7d = 2;
    questions.q_7e = 3; questions.q_7f = 2; questions.q_7g = 3; questions.q_7nc = null;
    // Section 8
    questions.q_8a = 3; questions.q_8c = 2; questions.q_8d = 3; questions.q_8f = 2;
    questions.q_8g = 3; questions.q_8i = 2; questions.q_8nc = null;
  } else {
    // Infant — developmental milestones
    // Section 1
    questions.q_1b = 2; questions.q_1c = 1; questions.q_1e = 2; questions.q_1f = 1;
    questions.q_1g = 2; questions.q_1nc = null;
    // Section 2
    questions.q_2a = 1; questions.q_2b = 2; questions.q_2c = 1; questions.q_2d = 2;
    questions.q_2e = 1; questions.q_2f = 2; questions.q_2g = 1; questions.q_2h = 2;
    questions.q_2i = 1; questions.q_2j = 2; questions.q_2k = 1; questions.q_2l = 2;
    questions.q_2m = 1; questions.q_2n = 2; questions.q_2nc = null;
    // Section 3
    questions.q_3a = 1; questions.q_3b = 2; questions.q_3c = 1; questions.q_3d = 2;
    questions.q_3e = 1; questions.q_3f = 2; questions.q_3g = 1; questions.q_3h = 2;
    questions.q_3i = 1; questions.q_3j = 2; questions.q_3k = 1; questions.q_3l = 2;
    questions.q_3m = 1; questions.q_3n = 2; questions.q_3o = 1; questions.q_3nc = null;
    // Section 4
    questions.q_4a = 1; questions.q_4b = 2; questions.q_4c = 1; questions.q_4d = 2;
    questions.q_4e = 1; questions.q_4f = 2; questions.q_4g = 1; questions.q_4h = 2;
    questions.q_4i = 1; questions.q_4j = 2; questions.q_4k = 1; questions.q_4l = 2;
    questions.q_4m = 1; questions.q_4n = 2; questions.q_4o = 1; questions.q_4nc = null;
    // Section 5
    questions.q_5a = 1; questions.q_5b = 2; questions.q_5c = 1; questions.q_5d = 2;
    questions.q_5e = 1; questions.q_5f = 2; questions.q_5g = 1; questions.q_5h = 2;
    questions.q_5i = 1; questions.q_5j = 2; questions.q_5k = 1; questions.q_5l = 2;
    questions.q_5m = 1; questions.q_5n = 2; questions.q_5o = 1; questions.q_5nc = null;
  }

  return questions;
}

// =============================================================================
// POST handler
// =============================================================================

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { environmentMode: requestedMode } = body;

    const envMode = requestedMode || getEnvironmentMode();
    const isPreflight = envMode === 'preflight';

    // ── Resolve customer ──────────────────────────────────────────────────────
    let customerId = 1;
    let csbCode = '023';
    let customerName = 'Fairfax-Falls Church CSB';

    try {
      const customers = await query<{
        id: number;
        name: string;
        wams_csb_code: string | null;
      }>('SELECT id, name, wams_csb_code FROM customers WHERE active = true LIMIT 1');

      if (customers.length > 0) {
        customerId = customers[0].id;
        customerName = customers[0].name;
        if (customers[0].wams_csb_code) {
          csbCode = customers[0].wams_csb_code;
        }
      }
    } catch {
      // Use defaults if DB query fails (wams_csb_code column may not exist yet)
    }

    const config: VidesCustomerConfig = {
      csbCode,
      customerName,
      ehrSystem: 'NextGen',
    };

    // ── EXTRACT: Query pending records from VIDES assessment tables ───────────
    // Drives from vides_adult_assessments and vides_child_assessments (status =
    // 'pending'), joined to patients for demographics and identifiers.
    // consumer_id is the DBHDS WaMS PersonID for these test clients.
    // q_* answer values are generated synthetically from patient DOB until
    // Mirth populates the opt_* columns with real NextGen assessment data.
    type AssessmentRow = {
      assessment_id: number;
      patient_id: number;
      consumer_id: string;
      first_name: string;
      last_name: string;
      middle_name: string | null;
      date_of_birth: string;
      ssn: string | null;
    };

    let adultRows: AssessmentRow[] = [];
    let childRows:  AssessmentRow[] = [];
    let infantRows: AssessmentRow[] = [];

    try {
      [adultRows, childRows, infantRows] = await Promise.all([
        query<AssessmentRow>(
          `SELECT adult_assessment.id AS assessment_id,
                  patient_record.id  AS patient_id,
                  patient_record.consumer_id,
                  patient_record.first_name,
                  patient_record.last_name,
                  patient_record.middle_name,
                  patient_record.date_of_birth,
                  patient_record.ssn
           FROM vides_adult_assessments AS adult_assessment
           JOIN patients                AS patient_record ON patient_record.id = adult_assessment.patient_id
           WHERE adult_assessment.status = 'unprocessed'
           ORDER BY adult_assessment.id`
        ),
        query<AssessmentRow>(
          `SELECT child_assessment.id AS assessment_id,
                  patient_record.id  AS patient_id,
                  patient_record.consumer_id,
                  patient_record.first_name,
                  patient_record.last_name,
                  patient_record.middle_name,
                  patient_record.date_of_birth,
                  patient_record.ssn
           FROM vides_child_assessments AS child_assessment
           JOIN patients                AS patient_record ON patient_record.id = child_assessment.patient_id
           WHERE child_assessment.status = 'unprocessed'
           ORDER BY child_assessment.id`
        ),
        query<AssessmentRow>(
          `SELECT infant_assessment.id AS assessment_id,
                  patient_record.id   AS patient_id,
                  patient_record.consumer_id,
                  patient_record.first_name,
                  patient_record.last_name,
                  patient_record.middle_name,
                  patient_record.date_of_birth,
                  patient_record.ssn
           FROM vides_infant_assessments AS infant_assessment
           JOIN patients                 AS patient_record ON patient_record.id = infant_assessment.patient_id
           WHERE infant_assessment.status = 'unprocessed'
           ORDER BY infant_assessment.id`
        ),
      ]);
    } catch (dbErr) {
      console.error('[VIDES] Assessment table query failed:', dbErr);
    }

    // ── BUILD VidesAssessmentRecord pairs from DB rows ────────────────────────
    const now = new Date().toISOString();

    function buildPairs(
      rows: AssessmentRow[],
      assessmentType: VidesAssessmentType,
      idxOffset: number,
    ): Array<{ assessment: VidesAssessmentRecord; patient: VidesPatientContext }> {
      return rows.map((row, i) => {
        const questions = generateQuestions(assessmentType);
        const patient: VidesPatientContext = {
          patient_id: row.patient_id,
          consumer_id: row.consumer_id,
          first_name: row.first_name,
          last_name: row.last_name,
          middle_name: row.middle_name,
          date_of_birth: row.date_of_birth,
          ssn: row.ssn,
          wams_person_id: row.consumer_id, // consumer_id IS the WaMS PersonID for DBHDS clients
        };
        const assessment: VidesAssessmentRecord = {
          id: row.assessment_id,
          patient_id: row.patient_id,
          customer_id: customerId,
          assessment_type: assessmentType,
          version: '1.1',
          action_type: 'N',
          record_id: `${row.consumer_id}-VIDES-${String(idxOffset + i + 1).padStart(3, '0')}`,
          csb_code: csbCode,
          medicaid: null,
          ssn: row.ssn,
          wams_person_id: row.consumer_id,
          status: 'unprocessed',
          batch_id: null,
          submitted_at: null,
          response_code: null,
          response_message: null,
          response_at: null,
          created_at: now,
          updated_at: now,
          ...questions,
        };
        return { assessment, patient };
      });
    }

    const sourcePairs = [
      ...buildPairs(adultRows,  'adult',  0),
      ...buildPairs(childRows,  'child',  adultRows.length),
      ...buildPairs(infantRows, 'infant', adultRows.length + childRows.length),
    ];

    // ── VALIDATE + BUILD ─────────────────────────────────────────────────────
    const builder = new VidesBuilder();
    const processedRecords: VidesProcessedRecord[] = [];
    const filesToUpload: WaMSFilePayload[] = [];
    let validCount = 0;
    let rejectedCount = 0;
    let adultCount = 0;
    let childCount = 0;
    let infantCount = 0;

    const extractedRecords: VidesExtractedRecord[] = [];

    for (const { assessment, patient } of sourcePairs) {
      // Track type counts
      switch (assessment.assessment_type) {
        case 'adult':  adultCount++;  break;
        case 'child':  childCount++;  break;
        case 'infant': infantCount++; break;
      }

      // VALIDATE
      const validationChecks = validateVidesRecord(assessment, patient);
      const hasFatalErrors = validationChecks.some(c => !c.passed && c.severity === 'FATAL');
      const isValid = !hasFatalErrors;

      // BUILD JSON + FIELD MAPPINGS (only if valid)
      let jsonOutput: string | null = null;
      let fileName: string | null = null;
      const fieldMappings: VidesFieldMapping[] = [];

      if (isValid) {
        const buildResult = builder.buildRecord(assessment, patient, config);
        jsonOutput = buildResult.content;
        fileName = buildResult.fileName;
        validCount++;

        // Queue for SFTP upload
        filesToUpload.push({ fileName: buildResult.fileName, content: buildResult.content });

        // Build field mappings for the FIELD MAPPING tab
        const jsonParsed = JSON.parse(jsonOutput);
        for (const [jsonKey, jsonValue] of Object.entries(jsonParsed)) {
          const metadataKeys = ['Version', 'ActionType', 'RecordID', 'CSBCode', 'Medicaid', 'SSN', 'PersonID'];
          const { section, sectionName } = getSectionForKey(jsonKey);

          if (metadataKeys.includes(jsonKey)) {
            fieldMappings.push({
              db_column: jsonKey.toLowerCase(),
              db_value: jsonValue,
              json_key: jsonKey,
              json_value: jsonValue,
              section: 'Metadata',
              section_name: 'VIDES Metadata',
            });
          } else {
            fieldMappings.push({
              db_column: `q_${jsonKey}`,
              db_value: assessment[`q_${jsonKey}`],
              json_key: jsonKey,
              json_value: jsonValue,
              section,
              section_name: sectionName,
            });
          }
        }
      } else {
        rejectedCount++;
      }

      const extractedRecord: VidesExtractedRecord = {
        assessment_id: assessment.id,
        patient_id: patient.patient_id,
        consumer_id: patient.consumer_id,
        first_name: patient.first_name,
        last_name: patient.last_name,
        date_of_birth: patient.date_of_birth,
        assessment_type: assessment.assessment_type,
        record_id: assessment.record_id,
        action_type: assessment.action_type,
        medicaid: assessment.medicaid,
        ssn: assessment.ssn,
        wams_person_id: assessment.wams_person_id,
        status: assessment.status,
        question_count: Object.keys(assessment).filter(k => k.startsWith('q_')).length,
        created_at: assessment.created_at,
      };

      extractedRecords.push(extractedRecord);

      processedRecords.push({
        record: extractedRecord,
        assessment,
        patient,
        validationChecks,
        isValid,
        fieldMappings,
        jsonOutput,
        fileName,
      });
    }

    // ── SFTP UPLOAD (production mode only) ────────────────────────────────────
    let uploadResult: {
      attempted: boolean;
      uploaded: number;
      failed: number;
      files: Array<{ fileName: string; remotePath?: string; bytes?: number; error?: string }>;
      error?: string;
    } = { attempted: false, uploaded: 0, failed: 0, files: [] };

    if (!isPreflight && filesToUpload.length > 0) {
      console.log(`[VIDES] Uploading ${filesToUpload.length} file(s) to WaMS SFTP...`);
      try {
        const result = await uploadVidesFiles(customerId, filesToUpload);
        uploadResult = {
          attempted: true,
          uploaded: result.uploaded.length,
          failed: result.failed.length,
          files: [
            ...result.uploaded.map(u => ({
              fileName: u.fileName,
              remotePath: u.remotePath,
              bytes: u.bytes,
            })),
            ...result.failed.map(f => ({
              fileName: f.fileName,
              error: f.error,
            })),
          ],
          error: result.error,
        };
        console.log(`[VIDES] Upload complete — ${result.uploaded.length} uploaded, ${result.failed.length} failed`);
      } catch (uploadErr) {
        const errMsg = String(uploadErr);
        uploadResult = {
          attempted: true,
          uploaded: 0,
          failed: filesToUpload.length,
          files: filesToUpload.map(f => ({ fileName: f.fileName, error: errMsg })),
          error: errMsg,
        };
        console.error('[VIDES] SFTP upload threw:', uploadErr);
      }
    } else if (isPreflight) {
      console.log(`[VIDES] Preflight mode — ${filesToUpload.length} file(s) built but not uploaded`);
    }

    // ── Generate batch ID ─────────────────────────────────────────────────────
    const batchId = `VIDES-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${String(Math.floor(Math.random() * 999) + 1).padStart(3, '0')}`;

    return NextResponse.json({
      success: true,
      batchId,
      extractedRecords,
      processedRecords,
      totalRecords: extractedRecords.length,
      validRecords: validCount,
      rejectedRecords: rejectedCount,
      adultCount,
      childCount,
      infantCount,
      environmentMode: envMode,
      environmentModeLabel: getEnvironmentModeLabel(),
      isPreflight,
      upload: uploadResult,
      config: {
        csbCode,
        customerName,
        format: 'VIDES JSON v1.1',
        transport: 'SFTP',
      },
    });
  } catch (error) {
    console.error('VIDES pipeline error:', error);
    return NextResponse.json(
      { error: 'VIDES pipeline failed', details: String(error) },
      { status: 500 }
    );
  }
}
