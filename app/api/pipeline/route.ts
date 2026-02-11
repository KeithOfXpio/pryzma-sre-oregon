// Pryzma SRE POC Demo - Pipeline API
// Implements DBHDS HL7 v2.8 ADT message generation per CSB Data Business Rules V1.7
import { NextRequest, NextResponse } from 'next/server';
import {
  query,
  queryOne,
  batchQueries,
  validationErrorQueries,
  changeLogQueries,
  hl7MessageQueries,
  rejectionQueueQueries,
  runTransaction,
} from '@/lib/db';
import {
  validateRecord as validateWithEngine,
  RecordToValidate,
  ValidationResult as EngineValidationResult,
} from '@/lib/validation-engine';
import {
  isDBHDSDirectEnabled,
  submitBatch,
  getSubmissionMode,
  getSubmissionModeLabel,
  getEnvironmentMode,
  getEnvironmentModeLabel,
  isDemoMode,
} from '@/lib/dbhds-client';
import fs from 'fs';
import path from 'path';

// DBHDS Agency Code for Fairfax
const AGENCY_CODE = '23A';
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
  email: string | null;
  visit_number: string;
  patient_class: string;
  referral_source_code: string | null;
  admission_date: string;
  discharge_date: string | null;
  discharge_status: string | null;
  message_type: string;
  // ZAA fields - per DBHDS spec field positions
  type_of_residence: string | null;        // ZAA.1
  school_attendance: string | null;        // ZAA.2
  education_level: string | null;          // ZAA.3
  employment_status: string | null;        // ZAA.4
  prior_episodes: string | null;           // ZAA.5
  drug_type_primary: string | null;        // ZAA.6
  method_primary: string | null;           // ZAA.7
  frequency_primary: string | null;        // ZAA.8
  age_first_use_primary: string | null;    // ZAA.9
  drug_type_secondary: string | null;      // ZAA.10
  method_secondary: string | null;         // ZAA.11
  frequency_secondary: string | null;      // ZAA.12
  age_first_use_secondary: string | null;  // ZAA.13
  drug_type_tertiary: string | null;       // ZAA.14
  method_tertiary: string | null;          // ZAA.15
  frequency_tertiary: string | null;       // ZAA.16
  age_first_use_tertiary: string | null;   // ZAA.17
  arrests_prior_30_days: string | null;    // ZAA.18
  social_connectedness: string | null;     // ZAA.19
  smi_sed_status: string | null;           // ZAA.20
  system_transaction_type: string | null;  // ZAA.21
  client_transaction_type: string | null;  // ZAA.22
  discharge_client_transaction_type: string | null; // ZAA.23
  first_available_appointment: string | null; // ZAA.24
  female_with_dependent_children: string | null; // ZAA.25
  independent_living_status: string | null; // ZAA.26
  pregnant_status: string | null;          // ZAA.27
  gender_identity: string | null;          // ZAA.28
  // Assessment Fields (ZAA.29-52)
  assessment_columbia_date: string | null;       // ZAA.29
  assessment_columbia_value: string | null;      // ZAA.30
  assessment_bmi_date: string | null;            // ZAA.31
  assessment_bmi_value: string | null;           // ZAA.32
  assessment_bmi_followup_date: string | null;   // ZAA.33
  assessment_bmi_followup_value: string | null;  // ZAA.34
  assessment_phq9_date: string | null;           // ZAA.35
  assessment_phq9_value: string | null;          // ZAA.36
  assessment_same_day_access_date: string | null; // ZAA.37
  assessment_same_day_access_value: string | null; // ZAA.38
  assessment_first_appt_offered_date: string | null; // ZAA.39
  assessment_first_appt_offered_value: string | null; // ZAA.40
  assessment_primary_care_date: string | null;   // ZAA.41
  assessment_primary_care_value: string | null;  // ZAA.42
  assessment_antipsychotic_date: string | null;  // ZAA.43
  assessment_antipsychotic_value: string | null; // ZAA.44
  assessment_metabolic_date: string | null;      // ZAA.45
  assessment_metabolic_value: string | null;     // ZAA.46
  assessment_dla20_date: string | null;          // ZAA.47
  assessment_dla20_value: string | null;         // ZAA.48
  assessment_referral_dest_date: string | null;  // ZAA.49
  assessment_referral_dest_value: string | null; // ZAA.50
  assessment_tuberculosis_date: string | null;   // ZAA.51
  assessment_tuberculosis_value: string | null;  // ZAA.52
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

/**
 * Convert PatientRecord to RecordToValidate for the validation engine
 */
function toValidationRecord(record: PatientRecord): RecordToValidate {
  return {
    message_type: record.message_type,
    agency_code: AGENCY_CODE,
    consumer_id: record.consumer_id,
    first_name: record.first_name,
    last_name: record.last_name,
    dob: safeFormatDate(record.date_of_birth),
    ssn: record.ssn || undefined,
    gender: record.gender_code || undefined,
    race: record.race_code || undefined,
    hispanic_origin: record.hispanic_origin_code || undefined,
    military_status: record.military_status || undefined,
    address_line1: record.street_address || undefined,
    city: record.city || undefined,
    state: record.state || undefined,
    zip: record.zip_code || undefined,
    phone: record.phone || undefined,
    email: record.email || undefined,
    patient_class: record.patient_class || undefined,
    referral_source: record.referral_source_code || undefined,
    admission_date: safeFormatDate(record.admission_date),
    discharge_date: safeFormatDate(record.discharge_date),
    discharge_status: record.discharge_status || undefined,
    type_of_residence: record.type_of_residence || undefined,
    school_attendance: record.school_attendance || undefined,
    education: record.education_level || undefined,
    employment: record.employment_status || undefined,
    prior_episodes: record.prior_episodes || undefined,
    primary_drug: record.drug_type_primary || undefined,
    primary_drug_method: record.method_primary || undefined,
    primary_drug_frequency: record.frequency_primary || undefined,
    primary_drug_age_first_use: record.age_first_use_primary || undefined,
    secondary_drug: record.drug_type_secondary || undefined,
    secondary_drug_method: record.method_secondary || undefined,
    secondary_drug_frequency: record.frequency_secondary || undefined,
    secondary_drug_age_first_use: record.age_first_use_secondary || undefined,
    tertiary_drug: record.drug_type_tertiary || undefined,
    tertiary_drug_method: record.method_tertiary || undefined,
    tertiary_drug_frequency: record.frequency_tertiary || undefined,
    tertiary_drug_age_first_use: record.age_first_use_tertiary || undefined,
    arrests_prior_30_days: record.arrests_prior_30_days || undefined,
    social_connectedness: record.social_connectedness || undefined,
    smi_sed: record.smi_sed_status || undefined,
    system_transaction_type: record.system_transaction_type || undefined,
    client_transaction_type: record.client_transaction_type || undefined,
    discharge_client_transaction_type: record.discharge_client_transaction_type || undefined,
    pregnant: record.pregnant_status || undefined,
    gender_identity: record.gender_identity || undefined,
    // Assessment field mappings (ZAA.29-52)
    assessment_date_1: safeFormatDate(record.assessment_columbia_date),
    assessment_value_1: record.assessment_columbia_value || undefined,
    assessment_date_2: safeFormatDate(record.assessment_bmi_date),
    assessment_value_2: record.assessment_bmi_value || undefined,
    assessment_date_3: safeFormatDate(record.assessment_bmi_followup_date),
    assessment_value_3: record.assessment_bmi_followup_value || undefined,
    assessment_date_4: safeFormatDate(record.assessment_phq9_date),
    assessment_value_4: record.assessment_phq9_value || undefined,
    assessment_date_5: safeFormatDate(record.assessment_same_day_access_date),
    assessment_value_5: record.assessment_same_day_access_value || undefined,
    assessment_date_6: safeFormatDate(record.assessment_first_appt_offered_date),
    assessment_value_6: record.assessment_first_appt_offered_value || undefined,
    assessment_date_7: safeFormatDate(record.assessment_primary_care_date),
    assessment_value_7: record.assessment_primary_care_value || undefined,
    assessment_date_8: safeFormatDate(record.assessment_antipsychotic_date),
    assessment_value_8: record.assessment_antipsychotic_value || undefined,
    assessment_date_9: safeFormatDate(record.assessment_metabolic_date),
    assessment_value_9: record.assessment_metabolic_value || undefined,
    assessment_date_10: safeFormatDate(record.assessment_dla20_date),
    assessment_value_10: record.assessment_dla20_value || undefined,
    assessment_date_11: safeFormatDate(record.assessment_referral_dest_date),
    assessment_value_11: record.assessment_referral_dest_value || undefined,
    assessment_date_12: safeFormatDate(record.assessment_tuberculosis_date),
    assessment_value_12: record.assessment_tuberculosis_value || undefined,
  };
}

/**
 * Validate a patient record against ALL DBHDS business rules
 * Uses the comprehensive validation engine from lib/validation-engine.ts
 */
function validateRecord(record: PatientRecord): ValidationResult {
  const validationRecord = toValidationRecord(record);
  const result = validateWithEngine(validationRecord);

  // Convert validation engine result to pipeline format
  const errors: ValidationResult['errors'] = [
    ...result.errors.map(e => ({
      rule_id: e.code,
      field: e.field,
      segment: e.segment,
      severity: e.severity as 'FATAL' | 'WARNING',
      message: e.message,
      value: e.currentValue,
    })),
    ...result.warnings.map(e => ({
      rule_id: e.code,
      field: e.field,
      segment: e.segment,
      severity: 'WARNING' as const,
      message: e.message,
      value: e.currentValue,
    })),
  ];

  return {
    isValid: result.valid,
    errors,
  };
}

/**
 * Categorize pre-validation errors for the rejection queue
 */
function categorizePrevalidationError(ruleId: string): string {
  // Rule ID format is "SEGMENT FIELDNUM" e.g., "PID 0501", "ZAA 0801"
  const ruleIdLower = ruleId.toLowerCase();

  if (ruleIdLower.includes('01')) {
    // Usually means required field or invalid code
    if (ruleIdLower.includes('pid') || ruleIdLower.includes('pv1')) {
      return 'missing_field';
    }
    return 'invalid_code';
  }

  if (ruleIdLower.includes('02') || ruleIdLower.includes('03') || ruleIdLower.includes('04')) {
    // Format errors, date errors, validation errors
    return 'format_error';
  }

  if (ruleIdLower.includes('date') || ruleIdLower.includes('44') || ruleIdLower.includes('45')) {
    return 'date_error';
  }

  return 'fatal';
}

// Format date for HL7 (YYYYMMDD) - handles both Date objects and strings from PostgreSQL
function formatHL7Date(dateVal: string | Date | null | undefined): string {
  if (!dateVal) return '';
  // Handle Date objects from PostgreSQL
  if (dateVal instanceof Date) {
    return dateVal.toISOString().slice(0, 10).replace(/-/g, '');
  }
  // Handle string dates
  const date = new Date(String(dateVal));
  return date.toISOString().slice(0, 10).replace(/-/g, '');
}

// Safe date formatter for validation records - returns string or undefined
function safeFormatDate(dateVal: string | Date | null | undefined): string | undefined {
  if (!dateVal) return undefined;
  return formatHL7Date(dateVal) || undefined;
}

// Format datetime for HL7 (YYYYMMDDHHmmss)
function formatHL7DateTime(date: Date = new Date()): string {
  return date.toISOString().slice(0, 19).replace(/[-:T]/g, '').slice(0, 14);
}

// Build HL7 v2.8 ADT message per DBHDS-EDW-Modernization-CSB-EHR-Interface-Design-v2.1
// Returns both the HL7 message content and the message control ID for tracking
interface HL7BuildResult {
  hl7Content: string;
  messageControlId: string;
}

function buildHL7Message(record: PatientRecord, diagnoses: DiagnosisRecord[], insurances: InsuranceRecord[]): HL7BuildResult {
  const timestamp = formatHL7DateTime();
  const messageControlId = `${timestamp}${Math.floor(Math.random() * 1000).toString().padStart(4, '0')}`;

  const segments: string[] = [];

  // MSH - Message Header per spec: MSH|^~\&|EHR|CSB_ID|CSBDX|DBHDS|timestamp||ADT^type|controlId|P|2.8
  // MSH.3.1=Sending Application (EHR), MSH.4.1=Agency Code, MSH.5.1=CSBDX, MSH.6.1=DBHDS
  segments.push(
    `MSH|^~\\&|NextGen|${AGENCY_CODE}|CSBDX|DBHDS|${timestamp}||ADT^${record.message_type}|${messageControlId}|P|2.8||||||||||`
  );

  // EVN - Event Type per spec: EVN||timestamp|||staffId^lastName^firstName|timestamp|agencyCode|
  // EVN.2.1=Recorded Date/Time, EVN.5=Operator, EVN.6.1=Event Occurred, EVN.7.1=Event Facility
  segments.push(
    `EVN||${timestamp}|||SYSTEM^Pryzma^SRE|${timestamp}|${AGENCY_CODE}|`
  );

  // PID - Patient Identification per spec template:
  // PID||PID.2.1|||PID.5.1^PID.5.2||PID.7.1|PID.8.1||PID.10.1|PID.11.1^^PID.11.3^PID.11.4^PID.11.5^^^^PID.11.9||PID.13.1^^^PID.13.4||||||PID.19.1|||PID.22.1|||||PID.27.1||||||||||||
  const patientName = `${record.last_name}^${record.first_name}`;
  const address = record.street_address
    ? `${record.street_address}^^${record.city || ''}^${record.state || 'VA'}^${record.zip_code || ''}^^^^`
    : '';
  const ssn = record.ssn ? record.ssn.replace(/-/g, '') : '';
  const phoneEmail = record.phone ? `${record.phone}^^^${record.email || ''}` : '';

  segments.push(
    `PID||${record.consumer_id}|||${patientName}||${formatHL7Date(record.date_of_birth)}|${record.gender_code || ''}||${record.race_code || ''}|${address}||${phoneEmail}||||||${ssn}|||${record.hispanic_origin_code || ''}|||||${record.military_status || ''}||||||||||||`
  );

  // PV1 - Patient Visit per spec template:
  // PV1||PV1.2.1||||||||||||||||PV1.18.1|PV1.19.1|||||||||||||||||PV1.36.1||||||||PV1.44.1|PV1.45.1||||||||
  const admitDate = formatHL7Date(record.admission_date);
  const dischargeDate = formatHL7Date(record.discharge_date);
  // Build PV1 with correct field positions: 2=PatientClass, 18=ReferralSource, 19=VisitNumber, 36=DischargeStatus, 44=AdmitDate, 45=DischargeDate
  segments.push(
    `PV1||${record.patient_class || 'O'}||||||||||||||||${record.referral_source_code || ''}|${record.visit_number}|||||||||||||||||${record.discharge_status || ''}||||||||${admitDate}|${dischargeDate}||||||||`
  );

  // ZAA - Behavioral Health Custom Segment
  // Field positions per DBHDS CSB Data Business Rules V1.7
  const zaaFields = [
    record.type_of_residence || '',                                          // ZAA.1
    record.school_attendance || '',                                          // ZAA.2
    record.education_level || '',                                            // ZAA.3
    record.employment_status || '',                                          // ZAA.4
    record.prior_episodes || '',                                             // ZAA.5
    record.drug_type_primary || '',                                          // ZAA.6
    record.method_primary || '',                                             // ZAA.7
    record.frequency_primary || '',                                          // ZAA.8
    record.age_first_use_primary || '',                                      // ZAA.9
    record.drug_type_secondary || '',                                        // ZAA.10
    record.method_secondary || '',                                           // ZAA.11
    record.frequency_secondary || '',                                        // ZAA.12
    record.age_first_use_secondary || '',                                    // ZAA.13
    record.drug_type_tertiary || '',                                         // ZAA.14
    record.method_tertiary || '',                                            // ZAA.15
    record.frequency_tertiary || '',                                         // ZAA.16
    record.age_first_use_tertiary || '',                                     // ZAA.17
    record.arrests_prior_30_days || '',                                      // ZAA.18
    record.social_connectedness || '',                                       // ZAA.19
    record.smi_sed_status || '',                                             // ZAA.20
    record.system_transaction_type || 'A',                                   // ZAA.21
    record.client_transaction_type || '',                                    // ZAA.22
    record.discharge_client_transaction_type || '',                          // ZAA.23
    record.first_available_appointment ? formatHL7Date(record.first_available_appointment) : '', // ZAA.24
    record.female_with_dependent_children || '',                             // ZAA.25
    record.independent_living_status || '',                                  // ZAA.26
    record.pregnant_status || '',                                            // ZAA.27
    record.gender_identity || '',                                            // ZAA.28
    // Assessment Fields (ZAA.29-52) - Date and Value pairs
    record.assessment_columbia_date ? formatHL7Date(record.assessment_columbia_date) : '', // ZAA.29
    record.assessment_columbia_value || '',                                  // ZAA.30
    record.assessment_bmi_date ? formatHL7Date(record.assessment_bmi_date) : '', // ZAA.31
    record.assessment_bmi_value || '',                                       // ZAA.32
    record.assessment_bmi_followup_date ? formatHL7Date(record.assessment_bmi_followup_date) : '', // ZAA.33
    record.assessment_bmi_followup_value || '',                              // ZAA.34
    record.assessment_phq9_date ? formatHL7Date(record.assessment_phq9_date) : '', // ZAA.35
    record.assessment_phq9_value || '',                                      // ZAA.36
    record.assessment_same_day_access_date ? formatHL7Date(record.assessment_same_day_access_date) : '', // ZAA.37
    record.assessment_same_day_access_value || '',                           // ZAA.38
    record.assessment_first_appt_offered_date ? formatHL7Date(record.assessment_first_appt_offered_date) : '', // ZAA.39
    record.assessment_first_appt_offered_value || '',                        // ZAA.40
    record.assessment_primary_care_date ? formatHL7Date(record.assessment_primary_care_date) : '', // ZAA.41
    record.assessment_primary_care_value || '',                              // ZAA.42
    record.assessment_antipsychotic_date ? formatHL7Date(record.assessment_antipsychotic_date) : '', // ZAA.43
    record.assessment_antipsychotic_value || '',                             // ZAA.44
    record.assessment_metabolic_date ? formatHL7Date(record.assessment_metabolic_date) : '', // ZAA.45
    record.assessment_metabolic_value || '',                                 // ZAA.46
    record.assessment_dla20_date ? formatHL7Date(record.assessment_dla20_date) : '', // ZAA.47
    record.assessment_dla20_value || '',                                     // ZAA.48
    record.assessment_referral_dest_date ? formatHL7Date(record.assessment_referral_dest_date) : '', // ZAA.49
    record.assessment_referral_dest_value || '',                             // ZAA.50
    record.assessment_tuberculosis_date ? formatHL7Date(record.assessment_tuberculosis_date) : '', // ZAA.51
    record.assessment_tuberculosis_value || '',                              // ZAA.52
  ];
  segments.push(`ZAA|${zaaFields.join('|')}`);

  // DG1 - Diagnosis (repeatable) per spec template:
  // DG1|DG1.1.1||DG1.3.1||DG1.5.1^DG1.5.2|DG1.6.1||||||||||||||
  diagnoses.forEach((dx, index) => {
    const dxStartDate = formatHL7Date(dx.diagnosis_start_date);
    const dxEndDate = formatHL7Date(dx.diagnosis_end_date);
    segments.push(
      `DG1|${index + 1}||${dx.diagnosis_code}||${dxStartDate}${dxEndDate ? '^' + dxEndDate : ''}|${dx.diagnosis_type || 'A'}||||||||||||||`
    );
  });

  // IN1 - Insurance (repeatable) per spec template:
  // IN1|IN1.1|IN1.2.1|IN1.3.1||||||||||||IN1.15.1|||||||||||||||||||||IN1.36.1||||||||||||||
  insurances.forEach((ins, index) => {
    segments.push(
      `IN1|${index + 1}|${ins.plan_id || ''}|${ins.company_id || ''}||||||||||||${ins.insurance_type || ''}|||||||||||||||||||||${ins.medicaid_number || ''}||||||||||||||`
    );
  });

  return {
    hl7Content: segments.join('\r'),
    messageControlId,
  };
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
        p.email,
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
        z.system_transaction_type,
        z.client_transaction_type,
        z.discharge_client_transaction_type,
        z.arrests_prior_30_days,
        z.social_connectedness,
        z.female_with_dependent_children,
        z.assessment_columbia_date,
        z.assessment_columbia_value,
        z.assessment_bmi_date,
        z.assessment_bmi_value,
        z.assessment_bmi_followup_date,
        z.assessment_bmi_followup_value,
        z.assessment_phq9_date,
        z.assessment_phq9_value,
        z.assessment_same_day_access_date,
        z.assessment_same_day_access_value,
        z.assessment_first_appt_offered_date,
        z.assessment_first_appt_offered_value,
        z.assessment_primary_care_date,
        z.assessment_primary_care_value,
        z.assessment_antipsychotic_date,
        z.assessment_antipsychotic_value,
        z.assessment_metabolic_date,
        z.assessment_metabolic_value,
        z.assessment_dla20_date,
        z.assessment_dla20_value,
        z.assessment_referral_dest_date,
        z.assessment_referral_dest_value,
        z.assessment_tuberculosis_date,
        z.assessment_tuberculosis_value
      FROM patient_visits v
      JOIN patients p ON v.patient_id = p.id
      LEFT JOIN zaa_segments z ON v.id = z.visit_id
    `;

    if (visitIds && visitIds.length > 0) {
      const placeholders = visitIds.map((_: number, i: number) => `$${i + 1}`).join(',');
      recordsQuery += ` WHERE v.id IN (${placeholders})`;
    }

    const records = await query<PatientRecord>(recordsQuery, visitIds || []);

    if (records.length === 0) {
      return NextResponse.json({
        success: false,
        message: 'No records to process',
      });
    }

    // Process records
    const validMessages: { hl7Content: string; messageControlId: string; record: PatientRecord }[] = [];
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
        const diagnoses = await query<DiagnosisRecord>(
          'SELECT * FROM diagnoses WHERE visit_id = $1 ORDER BY set_id',
          [record.visit_id]
        );

        // Get insurances for this patient
        const insurances = await query<InsuranceRecord>(
          'SELECT * FROM insurances WHERE patient_id = $1 ORDER BY set_id',
          [record.patient_id]
        );

        // Build HL7 message
        const hl7Result = buildHL7Message(record, diagnoses, insurances);
        validMessages.push({
          hl7Content: hl7Result.hl7Content,
          messageControlId: hl7Result.messageControlId,
          record,
        });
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

    // Determine submission mode and submit messages
    const submissionMode = getSubmissionMode();
    let hl7FilePath: string | null = null;
    let directSubmissionResults: Map<string, { success: boolean; ackCode: string | null; errors: Array<{ code: string; message: string; severity: string }> }> | null = null;

    if (validMessages.length > 0) {
      if (isDBHDSDirectEnabled()) {
        // Direct DBHDS API submission (no Mirth required)
        console.log(`Submitting ${validMessages.length} messages via ${getSubmissionModeLabel(submissionMode)}`);

        const batchResult = await submitBatch(
          validMessages.map(m => m.hl7Content),
          batchId,
          (completed, total) => {
            console.log(`Submitted ${completed}/${total} messages to DBHDS`);
          }
        );

        // Map results by message control ID for later processing
        directSubmissionResults = new Map();
        batchResult.results.forEach((result, index) => {
          const msg = validMessages[index];
          directSubmissionResults!.set(msg.messageControlId, {
            success: result.success,
            ackCode: result.ackCode,
            errors: result.errors.map(e => ({
              code: e.code,
              message: e.message,
              severity: e.severity,
            })),
          });
        });

        console.log(`DBHDS submission complete: ${batchResult.accepted} accepted, ${batchResult.rejected} rejected, ${batchResult.warnings} warnings`);
      } else {
        // Legacy Mirth file-based submission
        const fileName = `DBHDS_ADT_${formatHL7DateTime()}.hl7`;
        hl7FilePath = path.join(MIRTH_OUTPUT_DIR, fileName);
        // Join messages with CRLF separator
        fs.writeFileSync(hl7FilePath, validMessages.map(m => m.hl7Content).join('\r\n'));
        console.log(`Wrote ${validMessages.length} messages to ${hl7FilePath} for Mirth pickup`);
      }
    }

    // Save batch record and track individual messages
    await runTransaction(async () => {
      // Insert batch
      const batchResult = await batchQueries.insert({
        batch_id: batchId,
        status: rejectedCount > 0 && validCount === 0 ? 'failed' : 'completed',
        total_records: records.length,
        valid_records: validCount,
        rejected_records: rejectedCount,
        hl7_file_path: hl7FilePath,
        started_at: now.toISOString(),
      });
      const batchDbId = batchResult?.id;

      // Update batch with completed timestamp
      await batchQueries.update({
        id: batchDbId,
        status: rejectedCount > 0 && validCount === 0 ? 'failed' : 'completed',
        total_records: records.length,
        valid_records: validCount,
        rejected_records: rejectedCount,
        hl7_file_path: hl7FilePath,
        completed_at: new Date().toISOString(),
      });

      // Track individual HL7 messages - include ACK status if using direct submission
      for (const msg of validMessages) {
        const directResult = directSubmissionResults?.get(msg.messageControlId);
        const messageStatus = directResult
          ? (directResult.success ? 'accepted' : 'rejected')
          : 'pending'; // Pending if using Mirth (waiting for ACK file)

        const hl7MsgResult = await hl7MessageQueries.insert({
          batch_id: batchDbId,
          patient_id: msg.record.patient_id,
          visit_id: msg.record.visit_id,
          message_control_id: msg.messageControlId,
          message_type: msg.record.message_type,
          hl7_content: msg.hl7Content,
          status: messageStatus,
          validation_status: 'passed',
          validation_errors_json: directResult?.errors?.length
            ? JSON.stringify(directResult.errors)
            : null,
        });

        // If direct submission failed, create rejection queue entry
        if (directResult && !directResult.success && directResult.errors.length > 0) {
          const msgDbId = hl7MsgResult?.id;
          for (const err of directResult.errors) {
            await rejectionQueueQueries.insert({
              message_id: msgDbId,
              batch_id: batchDbId,
              patient_id: msg.record.patient_id,
              visit_id: msg.record.visit_id,
              error_source: 'dbhds_ack',
              error_category: 'dbhds_rejection',
              error_code: err.code,
              error_field: null,
              error_segment: null,
              error_description: err.message,
              current_value: null,
              valid_values_json: null,
              suggested_fix: null,
              fix_type: null,
              status: 'pending',
              priority: err.severity === 'fatal' ? 1 : 2,
            });
          }
        }
      }

      // Insert validation errors and create rejection queue entries for failed records
      for (const recordErrors of allErrors) {
        for (const error of recordErrors.errors) {
          // Store in validation_errors table
          await validationErrorQueries.insert({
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

          // Create rejection queue entry for fatal errors (pre-validation failures)
          if (error.severity === 'FATAL') {
            await rejectionQueueQueries.insert({
              message_id: null, // No message created for failed records
              batch_id: batchDbId,
              patient_id: recordErrors.patient_id,
              visit_id: recordErrors.visit_id,
              error_source: 'prevalidation',
              error_category: categorizePrevalidationError(error.rule_id),
              error_code: error.rule_id,
              error_field: error.field,
              error_segment: error.segment,
              error_description: error.message,
              current_value: error.value,
              valid_values_json: null,
              suggested_fix: null,
              fix_type: null,
              status: 'pending',
              priority: 2, // High priority for pre-validation failures
            });
          }
        }
      }

      // Mark change log entries as processed
      await changeLogQueries.markAllProcessed();

      return { batchDbId };
    });

    // Count direct submission results
    let dbhdsAccepted = 0;
    let dbhdsRejected = 0;
    if (directSubmissionResults) {
      directSubmissionResults.forEach(r => {
        if (r.success) dbhdsAccepted++;
        else dbhdsRejected++;
      });
    }

    return NextResponse.json({
      success: true,
      batchId,
      totalRecords: records.length,
      validRecords: validCount,
      rejectedRecords: rejectedCount,
      submissionMode: getSubmissionModeLabel(submissionMode),
      submissionDetails: isDBHDSDirectEnabled()
        ? { method: 'direct', accepted: dbhdsAccepted, rejected: dbhdsRejected }
        : { method: 'mirth', hl7FilePath },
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
    const pendingChanges = await queryOne<{ count: string }>(
      'SELECT COUNT(*) as count FROM change_log WHERE processed = FALSE'
    );

    // Get last batch
    const lastBatch = await queryOne(
      'SELECT * FROM batches ORDER BY created_at DESC LIMIT 1'
    );

    // Get current submission mode
    const submissionMode = getSubmissionMode();
    const envMode = getEnvironmentMode();

    return NextResponse.json({
      pendingRecords: parseInt(pendingChanges?.count || '0', 10),
      lastBatch,
      submissionMode: getSubmissionModeLabel(submissionMode),
      submissionConfig: {
        mode: submissionMode,
        directEnabled: isDBHDSDirectEnabled(),
      },
      environmentMode: envMode,
      environmentModeLabel: getEnvironmentModeLabel(),
      isDemoMode: isDemoMode(),
    });
  } catch (error) {
    console.error('Error getting pipeline status:', error);
    return NextResponse.json(
      { error: 'Failed to get pipeline status' },
      { status: 500 }
    );
  }
}
