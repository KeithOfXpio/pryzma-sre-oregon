/**
 * lib/vides/section-map.ts
 *
 * VIDES WaMS assessment section metadata.
 *
 * Section numbers (0–8) map to human-readable names used in:
 *   - validation error messages
 *   - field mapping tab on the pipeline page
 *   - preflight error grouping
 *
 * Section 0 is the intake/metadata block; Sections 1–8 are scored domains.
 */

/** Map of WaMS section number → display name */
export const SECTION_MAP: Record<string, string> = {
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

/** Section 0 fields that must be present in every assessment. */
export const INTAKE_REQUIRED_FIELDS = ['0a', '0b', '0c', '0d', '0e'] as const;

/** Scored question fields that must fall in the 1–5 range when present. */
export const SCORED_FIELDS = [
  '1a', '1b', '1c', '2a', '2b', '2c',
  '3a', '3b', '4a1', '5a', '6a', '7a', '8a',
] as const;

/**
 * Derive the section label and section name for a given assessment key.
 * The key is expected to be a q_* field name without the 'q_' prefix
 * (e.g. '1a', '0e', '8g').
 */
export function getSectionForKey(key: string): { section: string; sectionName: string } {
  const sectionNum = key.charAt(0);
  return {
    section:     `Section ${sectionNum}`,
    sectionName: SECTION_MAP[sectionNum] ?? `Section ${sectionNum}`,
  };
}
