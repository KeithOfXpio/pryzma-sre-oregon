/**
 * AKAIMS Clinical File Builder
 *
 * Generates CSV-formatted clinical file uploads for Alaska's AKAIMS
 * (Alaska Automated Information Management System).
 *
 * Per the AKAIMS Clinical File Upload Vendor Submission Guide (2018),
 * the clinical file is a pipe-delimited or CSV file with specific column
 * ordering matching the AKAIMS Minimal Data Set.
 *
 * Unlike DBHDS HL7 which is segment-based, AKAIMS uses a flat CSV row
 * per client episode (admission, discharge, or encounter).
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

// =============================================================================
// Date Formatters (AKAIMS uses MM/DD/YYYY)
// =============================================================================

function formatAkaimsDate(dateVal: string | Date | null | undefined): string {
  if (!dateVal) return '';
  const date = dateVal instanceof Date ? dateVal : new Date(String(dateVal));
  if (isNaN(date.getTime())) return '';
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const y = date.getFullYear();
  return `${m}/${d}/${y}`;
}

// =============================================================================
// Column Definitions
// =============================================================================

/**
 * AKAIMS clinical file column headers.
 * Ordering is per the AKAIMS Minimal Data Set Guide.
 */
const AKAIMS_COLUMNS = [
  'RecordType',           // ADMISSION, DISCHARGE, ENCOUNTER, UPDATE
  'ProviderID',           // Agency/provider reporting code
  'ClientID',             // Consumer/client identifier
  'LastName',
  'FirstName',
  'MiddleName',
  'DOB',                  // MM/DD/YYYY
  'SSN',                  // 9 digits (no dashes)
  'Gender',               // AKAIMS code (1-5, -9)
  'Race',                 // AKAIMS code
  'Ethnicity',            // AKAIMS code
  'MaritalStatus',        // AKAIMS code
  'Education',            // AKAIMS code
  'Employment',           // AKAIMS code
  'VeteranStatus',        // AKAIMS code
  'LivingArrangement',    // AKAIMS code
  'Pregnant',             // AKAIMS code (1/2/-9)
  'StreetAddress',
  'City',
  'State',
  'ZipCode',
  'Phone',
  'Region',               // Alaska borough/region code
  'AdmissionDate',        // MM/DD/YYYY
  'ServiceType',          // AKAIMS service setting code
  'ServiceCategory',      // MH, SA, MHSA, DD, ES, OTH
  'ReferralSource',       // AKAIMS code
  'PaymentSourcePrimary', // AKAIMS code
  'CriminalJusticeRef',   // AKAIMS code
  'MentalHealthDesign',   // SMI, SED, NONE, -9
  'SubstancePrimary',     // AKAIMS substance code
  'RoutePrimary',         // AKAIMS route code
  'FrequencyPrimary',     // AKAIMS frequency code
  'AgeFirstUsePrimary',   // AKAIMS age code
  'SubstanceSecondary',
  'RouteSecondary',
  'FrequencySecondary',
  'AgeFirstUseSecondary',
  'SubstanceTertiary',
  'RouteTertiary',
  'FrequencyTertiary',
  'AgeFirstUseTertiary',
  'DiagnosisPrimary',     // ICD-10 code
  'DiagnosisSecondary',   // ICD-10 code
  'DiagnosisTertiary',    // ICD-10 code
  'DischargeDate',        // MM/DD/YYYY
  'DischargeReason',      // AKAIMS code
  'MedicaidID',
  'InsuranceType',
] as const;

// =============================================================================
// Field Mapping: PatientRecord -> AKAIMS columns
// =============================================================================

/**
 * Map internal PatientRecord to AKAIMS field mappings.
 *
 * AKAIMS uses different code systems than DBHDS, but the PatientRecord
 * stores agency-specific codes already (loaded from DB). We just place
 * them in the correct CSV column positions.
 */
function mapRecordToAkaimsRow(
  record: PatientRecord,
  diagnoses: DiagnosisRecord[],
  insurances: InsuranceRecord[],
  config: SubmissionCustomerConfig,
): string[] {
  // Determine record type from message_type
  let recordType = 'ADMISSION';
  if (record.message_type === 'A03') recordType = 'DISCHARGE';
  else if (record.message_type === 'A08') recordType = 'UPDATE';
  else if (record.message_type === 'A05') recordType = 'ENCOUNTER';

  // Get primary/secondary/tertiary diagnoses
  const dxPrimary = diagnoses.find(d => d.set_id === 1 || d.diagnosis_type === 'P')?.diagnosis_code || '';
  const dxSecondary = diagnoses.find(d => d.set_id === 2 || d.diagnosis_type === 'S')?.diagnosis_code || '';
  const dxTertiary = diagnoses.find(d => d.set_id === 3 || d.diagnosis_type === 'T')?.diagnosis_code || '';

  // Get first insurance info
  const primaryIns = insurances[0];

  const ssn = record.ssn ? record.ssn.replace(/-/g, '') : '';

  return [
    recordType,
    config.agencyCode,
    record.consumer_id,
    record.last_name,
    record.first_name,
    record.middle_name || '',
    formatAkaimsDate(record.date_of_birth),
    ssn,
    record.gender_code || '',
    record.race_code || '',
    record.hispanic_origin_code || '',
    '',                                           // MaritalStatus (not in PatientRecord)
    record.education_level || '',
    record.employment_status || '',
    record.military_status || '',                  // Maps to veteran_status in AKAIMS
    record.type_of_residence || '',                // Maps to living_arrangement in AKAIMS
    record.pregnant_status || '',
    record.street_address || '',
    record.city || '',
    record.state || '',
    record.zip_code || '',
    record.phone || '',
    '',                                           // Region (Alaska-specific, from config_json)
    formatAkaimsDate(record.admission_date),
    '',                                           // ServiceType (AKAIMS-specific field)
    '',                                           // ServiceCategory (AKAIMS-specific field)
    record.referral_source_code || '',
    '',                                           // PaymentSourcePrimary
    '',                                           // CriminalJusticeRef
    record.smi_sed_status || '',                  // MentalHealthDesign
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
    dxPrimary,
    dxSecondary,
    dxTertiary,
    formatAkaimsDate(record.discharge_date),
    record.discharge_status || '',                // Maps to discharge_reason in AKAIMS
    primaryIns?.medicaid_number || '',
    primaryIns?.insurance_type || '',
  ];
}

// =============================================================================
// CSV Helpers
// =============================================================================

/** Escape a field for CSV: wrap in quotes if it contains comma, quote, or newline */
function csvEscape(value: string): string {
  if (value.includes(',') || value.includes('"') || value.includes('\n') || value.includes('\r')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/** Join fields into a CSV row */
function toCsvRow(fields: string[]): string {
  return fields.map(csvEscape).join(',');
}

// =============================================================================
// AKAIMSBuilder class (implements SubmissionBuilder)
// =============================================================================

export class AKAIMSBuilder implements SubmissionBuilder {
  readonly formatType = 'akaims_csv';
  readonly fileExtension = '.csv';
  readonly contentType = 'text/csv';

  buildRecord(
    record: PatientRecord,
    diagnoses: DiagnosisRecord[],
    insurances: InsuranceRecord[],
    config: SubmissionCustomerConfig,
  ): BuildResult {
    const now = new Date();
    const trackingId = `AK-${now.getTime().toString().slice(-8)}-${Math.floor(Math.random() * 10000).toString().padStart(4, '0')}`;

    const row = mapRecordToAkaimsRow(record, diagnoses, insurances, config);
    const content = toCsvRow(row);

    return { content, trackingId };
  }

  buildBatch(
    records: Array<{
      record: PatientRecord;
      diagnoses: DiagnosisRecord[];
      insurances: InsuranceRecord[];
    }>,
    config: SubmissionCustomerConfig,
  ): BatchBuildResult {
    const headerRow = toCsvRow([...AKAIMS_COLUMNS]);

    const results: BuildResult[] = records.map(r =>
      this.buildRecord(r.record, r.diagnoses, r.insurances, config)
    );

    const fileContent = [headerRow, ...results.map(r => r.content)].join('\n');

    return {
      fileContent,
      records: results,
      recordCount: results.length,
    };
  }

  generateFileName(batchId: string, config: SubmissionCustomerConfig): string {
    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
    const timeStr = now.toISOString().slice(11, 19).replace(/:/g, '');
    const agencyLabel = config.agencyName.replace(/[^a-zA-Z0-9]/g, '');
    return `${agencyLabel}_Clinical_${dateStr}${timeStr}${this.fileExtension}`;
  }
}
