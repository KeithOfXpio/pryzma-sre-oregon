/**
 * Submission Builder Factory
 *
 * Returns the HL7Builder for DBHDS Virginia submission.
 * Kept as a factory to preserve the seam if additional formats are needed later.
 */

import type { SubmissionBuilder } from './index';
import { HL7Builder } from './hl7-builder';

const builderCache = new Map<string, SubmissionBuilder>();

/**
 * Get the submission builder for a given format type.
 * Currently only supports 'hl7_v28' (DBHDS Virginia).
 *
 * @param formatType - The submission_format from customers table
 * @returns SubmissionBuilder implementation
 * @throws Error if format type is not supported
 */
export function getSubmissionBuilder(formatType: string): SubmissionBuilder {
  const cached = builderCache.get(formatType);
  if (cached) return cached;

  if (formatType !== 'hl7_v28') {
    throw new Error(
      `Unsupported submission format: '${formatType}'. ` +
      `This instance only supports 'hl7_v28' (DBHDS Virginia).`
    );
  }

  const builder = new HL7Builder();
  builderCache.set(formatType, builder);
  return builder;
}

/**
 * Check whether a format type is supported.
 */
export function isSupportedFormat(formatType: string): boolean {
  return formatType === 'hl7_v28';
}

/**
 * List all supported format types.
 */
export function getSupportedFormats(): string[] {
  return ['hl7_v28'];
}
