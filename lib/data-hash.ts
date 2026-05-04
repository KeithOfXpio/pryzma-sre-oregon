// Data Hash - SHA256 change detection for ROADS submission tracking
// Computes a hash of all key fields that matter for OHA submission.
// When the SP dumps new data and the hash differs from last_submitted_hash,
// we know the clinician fixed something in the EHR.

import { createHash } from 'crypto';

/**
 * Compute a SHA256 hash of the key fields for a client record.
 * Includes CPD demographics, BHD behavioral health, and ADD substance fields.
 *
 * @param clientProfile - Row from client_profiles table
 * @param bhd - Row from behavioral_health_data table (or null)
 * @param add - Row from addiction_details table (or null)
 * @returns 64-character hex SHA256 hash
 */
export function computeClientHash(
  clientProfile: Record<string, unknown>,
  bhd: Record<string, unknown> | null,
  add: Record<string, unknown> | null
): string {
  const parts: string[] = [];

  // CPD fields that matter for submission
  const cpdFields = [
    'last_name', 'first_name', 'middle_name', 'date_of_birth', 'ssn',
    'gender_identity', 'primary_race_ethnicity', 'county_of_residence',
    'county_of_responsibility', 'zip_code_of_residence', 'client_tx_status',
    'competitive_employment', 'living_arrangement', 'marital_status',
    'veteran', 'client_medicaid_id', 'treatment_type',
    'assessment_screening_date', 'screening_time',
  ];

  for (const field of cpdFields) {
    parts.push(`cpd.${field}=${normalize(clientProfile[field])}`);
  }

  // BHD fields
  if (bhd) {
    const bhdFields = [
      'bh_date_of_admission', 'total_dependents', 'child_dependents',
      'source_of_income', 'estimated_gross_monthly_income', 'legal_status',
      'referred_from', 'referred_to', 'primary_health_insurance',
      'expected_source_of_payment', 'tobacco_use', 'pregnant',
      'arrests_past_month', 'total_arrests', 'total_duii_arrests',
      'peer_delivered_services', 'years_of_education', 'diagnosis',
      'gaf_score', 'bh_discharge_date', 'last_seen_date',
      'substance_use_reported', 'last_date_substance_use',
      'treatment_service_setting', 'treatment_type_code',
    ];

    for (const field of bhdFields) {
      parts.push(`bhd.${field}=${normalize(bhd[field])}`);
    }
  }

  // ADD fields
  if (add) {
    const addFields = [
      'substance_problems', 'addiction_assessed_loc', 'addiction_current_loc',
      'frequency_self_help', 'positive_tests', 'sud_discharge_date',
      'sud_admission_date', 'sud_treatment_status',
    ];

    for (const field of addFields) {
      parts.push(`add.${field}=${normalize(add[field])}`);
    }
  }

  const payload = parts.join('|');
  return createHash('sha256').update(payload).digest('hex');
}

/**
 * Normalize a value to a stable string for hashing.
 * Handles null, undefined, objects (JSON), and trims strings.
 */
function normalize(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value).trim();
}
