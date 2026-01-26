// Pryzma SRE POC Demo - Pipeline API
import { NextRequest, NextResponse } from 'next/server';
import db, {
  batchQueries,
  validationErrorQueries,
  changeLogQueries,
  runTransaction,
} from '@/lib/db';
import fs from 'fs';
import path from 'path';

// DBHDS Agency Code for Fairfax
const AGENCY_CODE = '27A';
const MIRTH_OUTPUT_DIR = path.join(process.cwd(), 'output');

// Ensure output directory exists
if (!fs.existsSync(MIRTH_OUTPUT_DIR)) {
  fs.mkdirSync(MIRTH_OUTPUT_DIR, { recursive: true });
}

// Database record types
interface DiagnosisRecord {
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

interface InsuranceRecord {
  id: number;
  patient_id: number;
  set_id: number;
  plan_id: string;
  company_id: string;
  insurance_type: string | null;
  medicaid_number: string | null;
}

interface PatientRecord {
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
  phone: string | null;
  visit_number: string;
  patient_class: string;
  referral_source_code: string | null;
  admission_date: string;
  discharge_date: string | null;
  discharge_status: string | null;
  message_type: string;
  // ZAA fields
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
  pregnant_status: string | null;
  gender_identity: string | null;
  smi_sed_status: string | null;
  independent_living_status: string | null;
  first_available_appointment: string | null;
  system_transaction_type: string | null;
}

interface ValidationResult {
  isValid: boolean;
  errors: Array<{
    rule_id: string;
    field: string;
    segment: string;
    severity: 'FATAL' | 'WARNING';
    message: string;
    value: string | null;
  }>;
}

// Validate a patient record against DBHDS rules
function validateRecord(record: PatientRecord): ValidationResult {
  const errors: ValidationResult['errors'] = [];

  // Required field validation for A01 messages
  if (record.message_type === 'A01' || record.message_type === 'A03') {
    if (!record.date_of_birth) {
      errors.push({
        rule_id: 'PID_DOB_REQ',
        field: 'PID-7',
        segment: 'PID',
        severity: 'FATAL',
        message: 'Date of Birth is required for A01/A03 messages',
        value: null,
      });
    }

    if (!record.gender_code) {
      errors.push({
        rule_id: 'PID_GENDER_REQ',
        field: 'PID-8',
        segment: 'PID',
        severity: 'FATAL',
        message: 'Gender is required for A01/A03 messages',
        value: null,
      });
    }
  }

  // A03 specific validation
  if (record.message_type === 'A03') {
    if (!record.discharge_date) {
      errors.push({
        rule_id: 'PV1_DISCHARGE_DATE_REQ',
        field: 'PV1-45',
        segment: 'PV1',
        severity: 'FATAL',
        message: 'Discharge Date is required for A03 messages',
        value: null,
      });
    }

    if (!record.discharge_status) {
      errors.push({
        rule_id: 'PV1_DISCHARGE_STATUS_REQ',
        field: 'PV1-36',
        segment: 'PV1',
        severity: 'FATAL',
        message: 'Discharge Status is required for A03 messages',
        value: null,
      });
    }
  }

  // Consumer ID required
  if (!record.consumer_id) {
    errors.push({
      rule_id: 'PID_CONSUMER_ID_REQ',
      field: 'PID-2',
      segment: 'PID',
      severity: 'FATAL',
      message: 'Consumer ID is required',
      value: null,
    });
  }

  // Admission date required
  if (!record.admission_date) {
    errors.push({
      rule_id: 'PV1_ADMIT_DATE_REQ',
      field: 'PV1-44',
      segment: 'PV1',
      severity: 'FATAL',
      message: 'Admission Date is required',
      value: null,
    });
  }

  // Warning for missing optional fields
  if (!record.military_status) {
    errors.push({
      rule_id: 'PID_MILITARY_OPT',
      field: 'PID-27',
      segment: 'PID',
      severity: 'WARNING',
      message: 'Military Status not provided (optional)',
      value: null,
    });
  }

  if (!record.race_code) {
    errors.push({
      rule_id: 'PID_RACE_OPT',
      field: 'PID-10',
      segment: 'PID',
      severity: 'WARNING',
      message: 'Race not provided (optional for A01)',
      value: null,
    });
  }

  // Check for fatal errors
  const hasFatalErrors = errors.some(e => e.severity === 'FATAL');

  return {
    isValid: !hasFatalErrors,
    errors,
  };
}

// Format date for HL7 (YYYYMMDD)
function formatHL7Date(dateStr: string | null): string {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  return date.toISOString().slice(0, 10).replace(/-/g, '');
}

// Format datetime for HL7 (YYYYMMDDHHmmss)
function formatHL7DateTime(date: Date = new Date()): string {
  return date.toISOString().slice(0, 19).replace(/[-:T]/g, '').slice(0, 14);
}

// Build HL7 v2.8 ADT message
function buildHL7Message(record: PatientRecord, diagnoses: DiagnosisRecord[], insurances: InsuranceRecord[]): string {
  const timestamp = formatHL7DateTime();
  const messageControlId = `${timestamp}${Math.floor(Math.random() * 1000).toString().padStart(4, '0')}`;

  const segments: string[] = [];

  // MSH - Message Header
  segments.push(
    `MSH|^~\\&|NextGen|${AGENCY_CODE}|CSBDE|DBHDSADED|${timestamp}||ADT^${record.message_type}|${messageControlId}|P|2.8`
  );

  // EVN - Event Type
  segments.push(
    `EVN||${timestamp}|||SYSTEM^Pryzma^SRE|${timestamp}|${AGENCY_CODE}`
  );

  // PID - Patient Identification
  const patientName = `${record.last_name}^${record.first_name}^${record.middle_name || ''}`;
  const address = record.street_address
    ? `${record.street_address}^^${record.city || ''}^${record.state || 'VA'}^${record.zip_code || ''}`
    : '';
  const ssn = record.ssn ? record.ssn.replace(/-/g, '') : '';

  segments.push(
    `PID||${record.consumer_id}^^^${AGENCY_CODE}^PI||${patientName}||${formatHL7Date(record.date_of_birth)}|${record.gender_code || ''}||${record.race_code || ''}|${address}||${record.phone || ''}|||${record.hispanic_origin_code || ''}|||${ssn}`
  );

  // PV1 - Patient Visit
  const admitDate = formatHL7Date(record.admission_date);
  const dischargeDate = formatHL7Date(record.discharge_date);
  segments.push(
    `PV1||${record.patient_class || 'O'}|${AGENCY_CODE}^^^Fairfax|||||||||||||${record.referral_source_code || ''}|||||||||||||||||||||||||||${admitDate}|${dischargeDate}||||${record.discharge_status || ''}`
  );

  // ZAA - Behavioral Health Custom Segment
  const zaaFields = [
    record.type_of_residence || '',
    record.school_attendance || '',
    record.education_level || '',
    record.employment_status || '',
    record.prior_episodes || '',
    record.drug_type_primary || '',
    record.method_primary || '',
    record.frequency_primary || '',
    record.age_first_use_primary || '',
    record.drug_type_secondary || '',
    record.method_secondary || '',
    record.frequency_secondary || '',
    record.age_first_use_secondary || '',
    record.drug_type_tertiary || '',
    record.method_tertiary || '',
    record.frequency_tertiary || '',
    record.age_first_use_tertiary || '',
    record.pregnant_status || '',
    record.gender_identity || '',
    record.smi_sed_status || '',
    record.independent_living_status || '',
    record.first_available_appointment ? formatHL7Date(record.first_available_appointment) : '',
    record.system_transaction_type || 'A',
  ];
  segments.push(`ZAA|${zaaFields.join('|')}`);

  // DG1 - Diagnosis (repeatable)
  diagnoses.forEach((dx, index) => {
    segments.push(
      `DG1|${index + 1}||${dx.diagnosis_code}^${dx.diagnosis_description || ''}^ICD10||${formatHL7Date(dx.diagnosis_start_date)}|${dx.diagnosis_type || 'A'}`
    );
  });

  // IN1 - Insurance (repeatable)
  insurances.forEach((ins, index) => {
    segments.push(
      `IN1|${index + 1}|${ins.plan_id || ''}|${ins.company_id || ''}|${ins.insurance_type || ''}|||||||||||${ins.medicaid_number || ''}`
    );
  });

  return segments.join('\r');
}

// POST /api/pipeline - Execute pipeline
export async function POST(request: NextRequest) {
  try {
    const data = await request.json();
    const { visitIds } = data;

    // Generate batch ID
    const now = new Date();
    const batchId = `BATCH-${now.toISOString().slice(0, 10).replace(/-/g, '')}-${now.getTime().toString().slice(-6)}`;

    // Get records to process
    let recordsQuery = `
      SELECT
        p.id as patient_id,
        v.id as visit_id,
        p.consumer_id,
        p.first_name,
        p.last_name,
        p.middle_name,
        p.date_of_birth,
        p.gender_code,
        p.race_code,
        p.hispanic_origin_code,
        p.military_status,
        p.ssn,
        p.street_address,
        p.city,
        p.state,
        p.zip_code,
        p.phone,
        v.visit_number,
        v.patient_class,
        v.referral_source_code,
        v.admission_date,
        v.discharge_date,
        v.discharge_status,
        v.message_type,
        z.type_of_residence,
        z.school_attendance,
        z.education_level,
        z.employment_status,
        z.prior_episodes,
        z.drug_type_primary,
        z.method_primary,
        z.frequency_primary,
        z.age_first_use_primary,
        z.drug_type_secondary,
        z.method_secondary,
        z.frequency_secondary,
        z.age_first_use_secondary,
        z.drug_type_tertiary,
        z.method_tertiary,
        z.frequency_tertiary,
        z.age_first_use_tertiary,
        z.pregnant_status,
        z.gender_identity,
        z.smi_sed_status,
        z.independent_living_status,
        z.first_available_appointment,
        z.system_transaction_type
      FROM patient_visits v
      JOIN patients p ON v.patient_id = p.id
      LEFT JOIN zaa_segments z ON v.id = z.visit_id
    `;

    if (visitIds && visitIds.length > 0) {
      recordsQuery += ` WHERE v.id IN (${visitIds.join(',')})`;
    }

    const records = db.prepare(recordsQuery).all() as PatientRecord[];

    if (records.length === 0) {
      return NextResponse.json({
        success: false,
        message: 'No records to process',
      });
    }

    // Process records
    const validMessages: string[] = [];
    const allErrors: Array<{
      patient_id: number;
      visit_id: number;
      errors: ValidationResult['errors'];
    }> = [];
    let validCount = 0;
    let rejectedCount = 0;

    for (const record of records) {
      // Validate record
      const validation = validateRecord(record);

      if (validation.isValid) {
        // Get diagnoses for this visit
        const diagnoses = db.prepare(
          'SELECT * FROM diagnoses WHERE visit_id = ? ORDER BY set_id'
        ).all(record.visit_id) as DiagnosisRecord[];

        // Get insurances for this patient
        const insurances = db.prepare(
          'SELECT * FROM insurances WHERE patient_id = ? ORDER BY set_id'
        ).all(record.patient_id) as InsuranceRecord[];

        // Build HL7 message
        const hl7Message = buildHL7Message(record, diagnoses, insurances);
        validMessages.push(hl7Message);
        validCount++;
      } else {
        rejectedCount++;
      }

      // Collect all errors (including warnings for valid records)
      if (validation.errors.length > 0) {
        allErrors.push({
          patient_id: record.patient_id,
          visit_id: record.visit_id,
          errors: validation.errors,
        });
      }
    }

    // Write HL7 file
    let hl7FilePath: string | null = null;
    if (validMessages.length > 0) {
      const fileName = `DBHDS_ADT_${formatHL7DateTime()}.hl7`;
      hl7FilePath = path.join(MIRTH_OUTPUT_DIR, fileName);
      fs.writeFileSync(hl7FilePath, validMessages.join('\r\n'));
    }

    // Save batch record
    runTransaction(() => {
      // Insert batch
      const batchResult = batchQueries.insert.run({
        batch_id: batchId,
        status: rejectedCount > 0 && validCount === 0 ? 'failed' : 'completed',
        total_records: records.length,
        valid_records: validCount,
        rejected_records: rejectedCount,
        hl7_file_path: hl7FilePath,
        started_at: now.toISOString(),
      });
      const batchDbId = Number(batchResult.lastInsertRowid);

      // Update batch with completed timestamp
      batchQueries.update.run({
        id: batchDbId,
        status: rejectedCount > 0 && validCount === 0 ? 'failed' : 'completed',
        total_records: records.length,
        valid_records: validCount,
        rejected_records: rejectedCount,
        hl7_file_path: hl7FilePath,
        completed_at: new Date().toISOString(),
      });

      // Insert validation errors
      for (const recordErrors of allErrors) {
        for (const error of recordErrors.errors) {
          validationErrorQueries.insert.run({
            batch_id: batchDbId,
            patient_id: recordErrors.patient_id,
            visit_id: recordErrors.visit_id,
            rule_id: error.rule_id,
            field: error.field,
            segment: error.segment,
            severity: error.severity,
            message: error.message,
            value: error.value,
          });
        }
      }

      // Mark change log entries as processed
      changeLogQueries.markAllProcessed.run();

      return { batchDbId };
    });

    return NextResponse.json({
      success: true,
      batchId,
      totalRecords: records.length,
      validRecords: validCount,
      rejectedRecords: rejectedCount,
      hl7FilePath,
      errors: allErrors.flatMap(e => e.errors),
    });
  } catch (error) {
    console.error('Error executing pipeline:', error);
    return NextResponse.json(
      { error: 'Failed to execute pipeline', details: String(error) },
      { status: 500 }
    );
  }
}

// GET /api/pipeline - Get pipeline status
export async function GET() {
  try {
    // Get pending changes count
    const pendingChanges = db.prepare(
      'SELECT COUNT(*) as count FROM change_log WHERE processed = FALSE'
    ).get() as { count: number };

    // Get last batch
    const lastBatch = db.prepare(
      'SELECT * FROM batches ORDER BY created_at DESC LIMIT 1'
    ).get();

    return NextResponse.json({
      pendingRecords: pendingChanges.count,
      lastBatch,
    });
  } catch (error) {
    console.error('Error getting pipeline status:', error);
    return NextResponse.json(
      { error: 'Failed to get pipeline status' },
      { status: 500 }
    );
  }
}
