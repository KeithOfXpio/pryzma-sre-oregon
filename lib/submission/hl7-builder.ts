/**
 * HL7 v2.8 ADT Message Builder
 *
 * Generates DBHDS-compliant HL7 v2.8 ADT messages per the
 * DBHDS-EDW-Modernization-CSB-EHR-Interface-Design-v1.8 specification.
 *
 * Segments: MSH, EVN, PID, PV1, ZAA (52 fields), DG1 (repeatable), IN1 (repeatable)
 */

import type {
  SubmissionBuilder,
  SubmissionCustomerConfig,
  PatientRecord,
  DiagnosisRecord,
  InsuranceRecord,
  BuildResult,
  BatchBuildResult,
} from './index';
import { getAgencySegmentFields, type AgencySegmentField } from '../field-metadata';

// =============================================================================
// HL7 Date Formatters
// =============================================================================

/** Format date for HL7 (YYYYMMDD) - handles both Date objects and strings */
export function formatHL7Date(dateVal: string | Date | null | undefined): string {
  if (!dateVal) return '';
  if (dateVal instanceof Date) {
    return dateVal.toISOString().slice(0, 10).replace(/-/g, '');
  }
  const date = new Date(String(dateVal));
  return date.toISOString().slice(0, 10).replace(/-/g, '');
}

/** Format datetime for HL7 (YYYYMMDDHHmmss) */
export function formatHL7DateTime(date: Date = new Date()): string {
  return date.toISOString().slice(0, 19).replace(/[-:T]/g, '').slice(0, 14);
}

// =============================================================================
// HL7 Message Builder (single record)
// =============================================================================

function buildHL7Message(
  record: PatientRecord,
  diagnoses: DiagnosisRecord[],
  insurances: InsuranceRecord[],
  config: SubmissionCustomerConfig,
): BuildResult {
  const timestamp = formatHL7DateTime();
  const messageControlId = `${timestamp}${Math.floor(Math.random() * 1000).toString().padStart(4, '0')}`;

  const segments: string[] = [];

  // MSH - Message Header per spec: MSH|^~\&|EHR|CSB_ID|CSBDX|AGENCY|timestamp||ADT^type|controlId|P|2.8
  // MSH.3.1=Sending Application (EHR), MSH.4.1=Agency Code, MSH.5.1=CSBDX, MSH.6.1=Agency Name
  const sendingApp = config.ehrSystem || 'EHR';
  const receivingApp = 'CSBDX';
  const receivingFacility = config.agencyName || 'DBHDS';
  segments.push(
    `MSH|^~\\&|${sendingApp}|${config.agencyCode}|${receivingApp}|${receivingFacility}|${timestamp}||ADT^${record.message_type}|${messageControlId}|P|2.8||||||||||`
  );

  // EVN - Event Type per spec: EVN||timestamp|||staffId^lastName^firstName|timestamp|agencyCode|
  segments.push(
    `EVN||${timestamp}|||SYSTEM^Pryzma^SRE|${timestamp}|${config.agencyCode}|`
  );

  // PID - Patient Identification
  const patientName = `${record.last_name}^${record.first_name}`;
  const countyFips = record.county_fips || '';
  const address = record.street_address
    ? `${record.street_address}^^${record.city || ''}^${record.state || 'VA'}^${record.zip_code || ''}^^^^^${countyFips}`
    : '';
  const ssn = record.ssn ? record.ssn.replace(/-/g, '') : '';
  const phoneEmail = record.phone ? `${record.phone}^^^${record.email || ''}` : '';

  segments.push(
    `PID||${record.consumer_id}|||${patientName}||${formatHL7Date(record.date_of_birth)}|${record.gender_code || ''}||${record.race_code || ''}|${address}||${phoneEmail}||||||${ssn}|||${record.hispanic_origin_code || ''}|||||${record.military_status || ''}||||||||||||`
  );

  // PV1 - Patient Visit
  const admitDate = formatHL7Date(record.admission_date);
  const dischargeDate = formatHL7Date(record.discharge_date);
  segments.push(
    `PV1||${record.patient_class || 'O'}||||||||||||||||${record.referral_source_code || ''}|${record.visit_number}|||||||||||||||||${record.discharge_status || ''}||||||||${admitDate}|${dischargeDate}||||||||`
  );

  // ZAA - Behavioral Health Custom Segment (52 fields)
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

  // DG1 - Diagnosis (repeatable)
  diagnoses.forEach((dx, index) => {
    const dxStartDate = formatHL7Date(dx.diagnosis_start_date);
    const dxEndDate = formatHL7Date(dx.diagnosis_end_date);
    segments.push(
      `DG1|${index + 1}||${dx.diagnosis_code}||${dxStartDate}${dxEndDate ? '^' + dxEndDate : ''}|${dx.diagnosis_type || 'A'}||||||||||||||`
    );
  });

  // IN1 - Insurance (repeatable) — now includes plan_effective_date and plan_expiration_date
  insurances.forEach((ins, index) => {
    const effectiveDate = (ins as any).plan_effective_date ? formatHL7Date((ins as any).plan_effective_date) : '';
    const expirationDate = (ins as any).plan_expiration_date ? formatHL7Date((ins as any).plan_expiration_date) : '';
    segments.push(
      `IN1|${index + 1}|${ins.plan_id || ''}|${ins.company_id || ''}||||||||||||${ins.insurance_type || ''}||${effectiveDate}|||||||||||||||||||${ins.medicaid_number || ''}||||||${expirationDate}||||||||`
    );
  });

  // PR1 - Procedures (repeatable, v2.1 spec) — emit only if record has procedures
  if (record.procedures && Array.isArray(record.procedures)) {
    (record.procedures as any[]).forEach((proc, index) => {
      segments.push(
        `PR1|${index + 1}||${proc.code || ''}^${proc.description || ''}^${proc.coding_system || 'CPT'}|||${formatHL7Date(proc.date) || ''}||||${proc.modality || ''}|${proc.modifiers || ''}||||${proc.service_location || ''}|${proc.action_code || ''}`
      );
    });
  }

  // ZBB - Preadmission Screening segment (v2.1 spec) — emit only when ZBB fields are populated
  const zbbFields = [
    record.zbb_screening_date ? formatHL7Date(record.zbb_screening_date) : '',     // ZBB.1
    record.zbb_screening_location || '',                                            // ZBB.2
    record.zbb_referral_source || '',                                               // ZBB.3 lkpReferral
    record.zbb_evaluating_csb || '',                                                // ZBB.4 lkpAgency
    record.zbb_csb_of_residence || '',                                              // ZBB.5 lkpAgency
    record.zbb_csb_contacted || '',                                                 // ZBB.6 lkpYESNO
    record.zbb_reach_contacted || '',                                               // ZBB.7 lkpYESNO
    record.zbb_eco || '',                                                           // ZBB.8 lkpECO
    record.zbb_disposition || '',                                                   // ZBB.9 lkpDisposition (~)
    record.zbb_currently_in_treatment || '',                                        // ZBB.10 lkpYESNO
    record.zbb_history_of_treatment || '',                                          // ZBB.11 lkpYESNO
    record.zbb_prescreener_diagnosis || '',                                         // ZBB.12 ICD-10
    record.zbb_prescreener_diagnosis_type || '',                                    // ZBB.13 P/H
    record.zbb_symptoms || '',                                                      // ZBB.14 lkpSymptoms (~)
    record.zbb_capacity || '',                                                      // ZBB.15 lkpYESNO
    record.zbb_preadmission_transaction_type || '',                                 // ZBB.16 A/C/D
  ];
  const hasZbbData = zbbFields.some(f => f !== '');
  if (hasZbbData) {
    segments.push(`ZBB|${zbbFields.join('|')}`);
  }

  return {
    content: segments.join('\r'),
    trackingId: messageControlId,
  };
}

// =============================================================================
// Metadata-Driven Segment Builder (reads agency_field_mappings)
// =============================================================================

/**
 * Build a segment string from agency_field_mappings metadata.
 * Falls back to null if no mappings exist for this agency/format/segment,
 * allowing callers to use the hardcoded builder as a fallback.
 */
export async function buildSegmentFromMetadata(
  record: PatientRecord,
  agencyId: number,
  targetFormat: string,
  segment: string
): Promise<string | null> {
  let fields: AgencySegmentField[];
  try {
    fields = await getAgencySegmentFields(agencyId, targetFormat, segment);
  } catch {
    return null;
  }

  if (fields.length === 0) return null;

  // Build field values in position order
  const maxPosition = fields[fields.length - 1].field_position;
  const values: string[] = new Array(maxPosition).fill('');

  for (const field of fields) {
    const idx = field.field_position - 1; // 1-based to 0-based
    let value = (record as any)[field.pryzma_column] || field.default_value || '';

    // Apply format functions
    if (value && field.format_fn === 'formatHL7Date') {
      value = formatHL7Date(value);
    }

    values[idx] = value;
  }

  return `${segment}|${values.join('|')}`;
}

// =============================================================================
// HL7Builder class (implements SubmissionBuilder)
// =============================================================================

export class HL7Builder implements SubmissionBuilder {
  readonly formatType = 'hl7_v28';
  readonly fileExtension = '.hl7';
  readonly contentType = 'text/plain';

  buildRecord(
    record: PatientRecord,
    diagnoses: DiagnosisRecord[],
    insurances: InsuranceRecord[],
    config: SubmissionCustomerConfig,
  ): BuildResult {
    return buildHL7Message(record, diagnoses, insurances, config);
  }

  buildBatch(
    records: Array<{
      record: PatientRecord;
      diagnoses: DiagnosisRecord[];
      insurances: InsuranceRecord[];
    }>,
    config: SubmissionCustomerConfig,
  ): BatchBuildResult {
    const results: BuildResult[] = records.map(r =>
      buildHL7Message(r.record, r.diagnoses, r.insurances, config)
    );

    return {
      fileContent: results.map(r => r.content).join('\r\n'),
      records: results,
      recordCount: results.length,
    };
  }

  generateFileName(batchId: string, config: SubmissionCustomerConfig): string {
    const agencyLabel = config.agencyName.replace(/[^a-zA-Z0-9]/g, '');
    return `${agencyLabel}_ADT_${formatHL7DateTime()}${this.fileExtension}`;
  }
}
