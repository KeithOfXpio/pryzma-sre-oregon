/**
 * Submission Builder Factory
 *
 * Returns the appropriate builder for a given format type.
 * Supports HL7 (ADT) and VIDES (JSON) builders.
 *
 * ADT and VIDES use separate interfaces because they have fundamentally
 * different inputs and outputs. Use getSubmissionBuilder() for ADT/HL7,
 * and getVidesBuilder() for VIDES/JSON.
 */

import type { SubmissionBuilder } from './index';
import type { VidesSubmissionBuilder } from '../agencies/dbhds/vides-types';
import { HL7Builder } from '../agencies/dbhds/hl7-builder';
import { VidesBuilder } from '../agencies/dbhds/vides-builder';

const builderCache = new Map<string, SubmissionBuilder>();
let videsBuilderInstance: VidesSubmissionBuilder | null = null;

// =============================================================================
// ADT / HL7 Builder
// =============================================================================

/**
 * Get the ADT submission builder for a given format type.
 * Currently supports 'hl7_v28' (DBHDS Virginia).
 */
export function getSubmissionBuilder(formatType: string): SubmissionBuilder {
  const cached = builderCache.get(formatType);
  if (cached) return cached;

  if (formatType !== 'hl7_v28') {
    throw new Error(
      `Unsupported ADT submission format: '${formatType}'. ` +
      `Supported: 'hl7_v28'. For VIDES, use getVidesBuilder().`
    );
  }

  const builder = new HL7Builder();
  builderCache.set(formatType, builder);
  return builder;
}

// =============================================================================
// VIDES / JSON Builder
// =============================================================================

/**
 * Get the VIDES JSON builder.
 * Single instance — all VIDES assessments use the same builder.
 */
export function getVidesBuilder(): VidesSubmissionBuilder {
  if (!videsBuilderInstance) {
    videsBuilderInstance = new VidesBuilder();
  }
  return videsBuilderInstance;
}

// =============================================================================
// Utility
// =============================================================================

/**
 * Check whether a format type is supported (either ADT or VIDES).
 */
export function isSupportedFormat(formatType: string): boolean {
  return formatType === 'hl7_v28' || formatType === 'vides_json';
}

/**
 * List all supported format types.
 */
export function getSupportedFormats(): string[] {
  return ['hl7_v28', 'vides_json'];
}
