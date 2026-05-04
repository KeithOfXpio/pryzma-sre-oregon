/**
 * lib/vides/assessment-type.ts
 *
 * VIDES assessment type derivation from date of birth.
 *
 * WaMS accepts three assessment forms determined by the patient's age at the
 * time of the record date:
 *   infant — age < 3 years
 *   child  — age 3–17 years
 *   adult  — age ≥ 18 years
 *
 * This is the single authoritative definition of those boundaries. All VIDES
 * routes and lib modules import from here rather than re-implementing.
 */

import type { VidesAssessmentType } from '@/lib/agencies/dbhds/vides-types';

/** Age boundaries (inclusive lower, exclusive upper) */
export const VIDES_AGE_BOUNDS = {
  INFANT_MAX_YEARS: 3,   // < 3
  CHILD_MAX_YEARS:  18,  // 3 ≤ age < 18
} as const;

/**
 * Derive VIDES assessment type from a date-of-birth string.
 * Falls back to 'adult' when dob is null/unparseable.
 */
export function getAssessmentType(dob: string | null): VidesAssessmentType {
  if (!dob) return 'adult';
  const ageMs  = Date.now() - new Date(dob).getTime();
  const ageYrs = ageMs / (365.25 * 24 * 60 * 60 * 1000);
  if (ageYrs < VIDES_AGE_BOUNDS.INFANT_MAX_YEARS) return 'infant';
  if (ageYrs < VIDES_AGE_BOUNDS.CHILD_MAX_YEARS)  return 'child';
  return 'adult';
}

/**
 * Calculate age in whole years from a date-of-birth string.
 * Returns null when dob is absent or unparseable.
 */
export function getAgeFromDob(dob: string | null): number | null {
  if (!dob) return null;
  const d = new Date(dob);
  if (isNaN(d.getTime())) return null;
  return Math.floor((Date.now() - d.getTime()) / (365.25 * 24 * 60 * 60 * 1000));
}
