/**
 * Submission Builder Factory
 *
 * Returns the appropriate SubmissionBuilder implementation based on
 * the customer's configured submission format.
 *
 * Supported formats:
 * - 'hl7_v28'    → HL7Builder (DBHDS Virginia)
 * - 'akaims_csv' → AKAIMSBuilder (AKAIMS Alaska)
 */

import type { SubmissionBuilder } from './index';
import { HL7Builder } from './hl7-builder';
import { AKAIMSBuilder } from './akaims-builder';

const builderCache = new Map<string, SubmissionBuilder>();

/**
 * Get the appropriate submission builder for a given format type.
 * Builders are cached since they are stateless.
 *
 * @param formatType - The submission_format from customers table
 * @returns SubmissionBuilder implementation
 * @throws Error if format type is not supported
 */
export function getSubmissionBuilder(formatType: string): SubmissionBuilder {
  const cached = builderCache.get(formatType);
  if (cached) return cached;

  let builder: SubmissionBuilder;

  switch (formatType) {
    case 'hl7_v28':
      builder = new HL7Builder();
      break;
    case 'akaims_csv':
      builder = new AKAIMSBuilder();
      break;
    default:
      throw new Error(
        `Unsupported submission format: '${formatType}'. ` +
        `Valid formats: 'hl7_v28', 'akaims_csv'`
      );
  }

  builderCache.set(formatType, builder);
  return builder;
}

/**
 * Check whether a format type is supported.
 */
export function isSupportedFormat(formatType: string): boolean {
  return ['hl7_v28', 'akaims_csv'].includes(formatType);
}

/**
 * List all supported format types.
 */
export function getSupportedFormats(): string[] {
  return ['hl7_v28', 'akaims_csv'];
}
