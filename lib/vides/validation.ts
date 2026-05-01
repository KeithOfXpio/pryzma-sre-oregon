/**
 * lib/vides/validation.ts
 *
 * VIDES WaMS assessment validation engine.
 *
 * Validates a VidesAssessmentRecord against WaMS submission rules before
 * SFTP upload. Called by both the pipeline route (gate before build) and
 * the preflight route (dry-run validation batch).
 *
 * Rule catalogue:
 *   VIDES_001  FATAL   At least one matching identifier required (Medicaid/SSN/PersonID)
 *   VIDES_002  WARNING Only one matching identifier present (recommend more)
 *   VIDES_003  FATAL   RecordID must be present
 *   VIDES_004  FATAL   CSB code must be a 3-digit string
 *   VIDES_005  FATAL   ActionType must be 'N' (new) or 'U' (update)
 *   VIDES_006  FATAL   Patient age must match assessment type
 *   VIDES_S0_* FATAL   Section 0 intake fields must be present
 *   VIDES_RANGE_* INFO/FATAL  Scored question values must be 1–5
 */

import type {
  VidesAssessmentRecord,
  VidesPatientContext,
} from '@/lib/submission/vides-types';
import { getAgeFromDob } from '@/lib/vides/assessment-type';
import {
  INTAKE_REQUIRED_FIELDS,
  SCORED_FIELDS,
  getSectionForKey,
} from '@/lib/vides/section-map';

/* ── Types ──────────────────────────────────────────────────────────── */

export interface VidesValidationCheck {
  rule_id:   string;
  rule_name: string;
  field:     string;
  section:   string;
  expected:  string;
  actual:    string | null;
  passed:    boolean;
  severity:  'FATAL' | 'WARNING' | 'INFO';
  message:   string;
}

/* ── Main validator ─────────────────────────────────────────────────── */

/**
 * Validate a single VIDES assessment record against WaMS submission rules.
 * Returns an array of check results — both passed and failed.
 * The caller determines whether to block submission based on FATAL failures.
 */
export function validateVidesRecord(
  assessment: VidesAssessmentRecord,
  patient:    VidesPatientContext,
): VidesValidationCheck[] {
  const checks: VidesValidationCheck[] = [];

  /* ── VIDES_001 / VIDES_002 — Matching identifiers ─────────────────── */
  const hasMedicaid  = !!assessment.medicaid;
  const hasSSN       = !!(assessment.ssn || patient.ssn);
  const hasPersonID  = !!(assessment.wams_person_id || patient.wams_person_id);
  const identCount   = [hasMedicaid, hasSSN, hasPersonID].filter(Boolean).length;

  checks.push({
    rule_id:   'VIDES_001',
    rule_name: 'Matching Identifier Required',
    field:     'Medicaid/SSN/PersonID',
    section:   'Metadata',
    expected:  'At least one matching identifier',
    actual:    identCount === 0 ? 'None' : `${identCount} present`,
    passed:    identCount > 0,
    severity:  'FATAL',
    message:   identCount === 0
      ? 'No matching identifier found — need Medicaid, SSN, or WaMS PersonID'
      : `${identCount} matching identifier(s) present`,
  });

  if (identCount === 1) {
    checks.push({
      rule_id:   'VIDES_002',
      rule_name: 'Multiple Identifiers Recommended',
      field:     'Medicaid/SSN/PersonID',
      section:   'Metadata',
      expected:  'Multiple matching identifiers',
      actual:    '1 present',
      passed:    true,
      severity:  'WARNING',
      message:   'Only one matching identifier present — recommend adding additional identifiers',
    });
  }

  /* ── VIDES_003 — RecordID ──────────────────────────────────────────── */
  checks.push({
    rule_id:   'VIDES_003',
    rule_name: 'Record ID Required',
    field:     'RecordID',
    section:   'Metadata',
    expected:  'Non-empty string',
    actual:    assessment.record_id || null,
    passed:    !!assessment.record_id,
    severity:  'FATAL',
    message:   assessment.record_id ? 'Record ID present' : 'Record ID is missing',
  });

  /* ── VIDES_004 — CSB Code ──────────────────────────────────────────── */
  const csbValid = !!assessment.csb_code && /^\d{3}$/.test(assessment.csb_code);
  checks.push({
    rule_id:   'VIDES_004',
    rule_name: 'CSB Code Required',
    field:     'CSBCode',
    section:   'Metadata',
    expected:  '3-digit code',
    actual:    assessment.csb_code || null,
    passed:    csbValid,
    severity:  'FATAL',
    message:   csbValid ? 'CSB Code valid' : 'CSB Code missing or invalid',
  });

  /* ── VIDES_005 — ActionType ────────────────────────────────────────── */
  const actionValid = ['N', 'U'].includes(assessment.action_type);
  checks.push({
    rule_id:   'VIDES_005',
    rule_name: 'Action Type Valid',
    field:     'ActionType',
    section:   'Metadata',
    expected:  'N or U',
    actual:    assessment.action_type || null,
    passed:    actionValid,
    severity:  'FATAL',
    message:   actionValid
      ? `Action type: ${assessment.action_type === 'N' ? 'New' : 'Update'}`
      : 'Action type must be N (New) or U (Update)',
  });

  /* ── VIDES_006 — Age vs assessment type ────────────────────────────── */
  const age = getAgeFromDob(patient.date_of_birth ?? null);
  if (age !== null) {
    const type = assessment.assessment_type;
    let ageValid = true;
    let ageMessage = '';

    if      (type === 'adult'  && age < 18)           { ageValid = false; ageMessage = `Adult assessment but patient age is ${age} (must be ≥ 18)`; }
    else if (type === 'child'  && (age < 3 || age > 17)) { ageValid = false; ageMessage = `Child assessment but patient age is ${age} (must be 3–17)`; }
    else if (type === 'infant' && age >= 3)            { ageValid = false; ageMessage = `Infant assessment but patient age is ${age} (must be < 3)`; }
    else                                               { ageMessage = `Age ${age} matches ${type} assessment type`; }

    checks.push({
      rule_id:   'VIDES_006',
      rule_name: 'Age vs Assessment Type',
      field:     'assessment_type',
      section:   'Metadata',
      expected:  `Age appropriate for ${type}`,
      actual:    `Age ${age}`,
      passed:    ageValid,
      severity:  'FATAL',
      message:   ageMessage,
    });
  }

  /* ── VIDES_S0_* — Section 0 intake required fields ─────────────────── */
  for (const field of INTAKE_REQUIRED_FIELDS) {
    const val = (assessment as Record<string, unknown>)[`q_${field}`];
    checks.push({
      rule_id:   `VIDES_S0_${field.toUpperCase()}`,
      rule_name: `Intake field ${field} required`,
      field,
      section:   'Section 0',
      expected:  'Non-null value',
      actual:    val != null ? String(val) : null,
      passed:    val != null,
      severity:  'FATAL',
      message:   val != null ? `Intake ${field} = ${val}` : `Intake field ${field} is missing`,
    });
  }

  /* ── VIDES_RANGE_* — Scored field value range (1–5) ────────────────── */
  for (const field of SCORED_FIELDS) {
    const val = (assessment as Record<string, unknown>)[`q_${field}`];
    if (val != null) {
      const num   = Number(val);
      const valid = Number.isInteger(num) && num >= 1 && num <= 5;
      const { section } = getSectionForKey(field);
      checks.push({
        rule_id:   `VIDES_RANGE_${field.toUpperCase()}`,
        rule_name: `Value range for ${field}`,
        field,
        section,
        expected:  '1–5',
        actual:    String(val),
        passed:    valid,
        severity:  valid ? 'INFO' : 'FATAL',
        message:   valid
          ? `${field} = ${val} (in range)`
          : `${field} = ${val} out of range 1–5`,
      });
    }
  }

  return checks;
}

/**
 * Convenience: return true when a record has no FATAL failures.
 */
export function isVidesRecordValid(checks: VidesValidationCheck[]): boolean {
  return !checks.some(c => !c.passed && c.severity === 'FATAL');
}
