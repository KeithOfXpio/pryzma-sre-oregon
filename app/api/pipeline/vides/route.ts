/**
 * VIDES Assessment Pipeline API
 *
 * PIPELINE ROLE: EXTRACT + VALIDATE + BUILD JSON + STAGE.
 *
 * Separate pipeline endpoint for VIDES assessments — completely independent
 * from the ADT transparent pipeline (/api/pipeline/transparent). VIDES has
 * different source tables, different validation rules, different output
 * format (JSON not HL7), and different transport (SFTP not Direct API/Mirth).
 *
 * Queries VIDES assessment tables (adult/child/infant), validates against
 * WaMS rules, builds JSON via VidesBuilder, and stages to pending queue.
 * Actual SFTP upload happens downstream at batch time (GATEKEEPER step).
 *
 * Tables: vides_adult_assessments, vides_child_assessments, vides_infant_assessments
 * (pending migration — uses sample data until committed to master)
 */
import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import {
  getEnvironmentMode,
  getEnvironmentModeLabel,
} from '@/lib/dbhds-client';
import { VidesBuilder } from '@/lib/submission/vides-builder';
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
// Sample data (until assessment tables are migrated)
// =============================================================================

function generateSampleAssessments(customerId: number, csbCode: string): Array<{
  assessment: VidesAssessmentRecord;
  patient: VidesPatientContext;
}> {
  const samplePatients: VidesPatientContext[] = [
    { patient_id: 1, consumer_id: 'VOL-1280', first_name: 'Amanda', last_name: 'Allen', middle_name: 'R', date_of_birth: '1985-03-15', ssn: '123456789', wams_person_id: null },
    { patient_id: 2, consumer_id: 'VOL-1281', first_name: 'Robert', last_name: 'Barnes', middle_name: 'J', date_of_birth: '1972-11-22', ssn: '234567890', wams_person_id: '2619099OJ996100' },
    { patient_id: 3, consumer_id: 'VOL-1282', first_name: 'Sarah', last_name: 'Chen', middle_name: null, date_of_birth: '2015-06-10', ssn: null, wams_person_id: null },
    { patient_id: 4, consumer_id: 'VOL-1283', first_name: 'Marcus', last_name: 'Davis', middle_name: 'T', date_of_birth: '1990-09-03', ssn: '345678901', wams_person_id: null },
    { patient_id: 5, consumer_id: 'VOL-1284', first_name: 'Emma', last_name: 'Foster', middle_name: 'L', date_of_birth: '2024-01-20', ssn: null, wams_person_id: null },
  ];

  // Determine assessment type by age
  function getAssessmentType(dob: string | null): VidesAssessmentType {
    if (!dob) return 'adult';
    const age = Math.floor((Date.now() - new Date(dob).getTime()) / (365.25 * 24 * 60 * 60 * 1000));
    if (age < 3) return 'infant';
    if (age < 18) return 'child';
    return 'adult';
  }

  // Generate question data for an assessment type
  function generateQuestions(type: VidesAssessmentType): Record<string, unknown> {
    const questions: Record<string, unknown> = {};

    // Section 0: Intake (shared across all types)
    questions.q_0a = 1;
    questions.q_0b = 'smith';
    questions.q_0c = 'john';
    questions.q_0d = '20260301';
    questions.q_0e = '20260315';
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

  return samplePatients.map((patient, idx) => {
    const type = getAssessmentType(patient.date_of_birth);
    const questions = generateQuestions(type);
    const now = new Date().toISOString();

    const assessment: VidesAssessmentRecord = {
      id: idx + 1,
      patient_id: patient.patient_id,
      customer_id: customerId,
      assessment_type: type,
      version: '1.1',
      action_type: 'N',
      record_id: `${patient.consumer_id}-VIDES-${String(idx + 1).padStart(3, '0')}`,
      csb_code: csbCode,
      medicaid: patient.patient_id === 1 ? '856485643120' : patient.patient_id === 2 ? '743928561099' : null,
      ssn: patient.ssn,
      wams_person_id: patient.wams_person_id,
      status: 'pending',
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

// =============================================================================
// POST handler
// =============================================================================

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { environmentMode: requestedMode } = body;

    const envMode = requestedMode || getEnvironmentMode();
    const isPreflight = envMode === 'preflight';

    // Resolve customer for VIDES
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
      // Use defaults if DB query fails
    }

    const config: VidesCustomerConfig = {
      csbCode,
      customerName,
      ehrSystem: 'NextGen',
    };

    // EXTRACT: Get assessment records
    // When tables exist, this will query vides_adult/child/infant_assessments
    // For now, use sample data
    const sampleRecords = generateSampleAssessments(customerId, csbCode);

    const extractedRecords: VidesExtractedRecord[] = sampleRecords.map(({ assessment, patient }) => ({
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
    }));

    // VALIDATE + BUILD
    const builder = new VidesBuilder();
    const processedRecords: VidesProcessedRecord[] = [];
    let validCount = 0;
    let rejectedCount = 0;
    let adultCount = 0;
    let childCount = 0;
    let infantCount = 0;

    for (const { assessment, patient } of sampleRecords) {
      // Track type counts
      switch (assessment.assessment_type) {
        case 'adult': adultCount++; break;
        case 'child': childCount++; break;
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

        // Build field mappings for the FIELD MAPPING tab
        const jsonParsed = JSON.parse(jsonOutput);
        for (const [jsonKey, jsonValue] of Object.entries(jsonParsed)) {
          // Skip metadata fields for mapping display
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

      const extractedRecord = extractedRecords.find(r => r.patient_id === patient.patient_id)!;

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

    // Generate batch ID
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
