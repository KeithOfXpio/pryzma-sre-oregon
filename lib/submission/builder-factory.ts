/**
 * Submission Builder Factory — OHA ROADS (Oregon/AdvancedMD)
 *
 * Returns the appropriate builder for a given ROADS file type.
 * OHA uses STATUS files (behavioral health + addiction data) and
 * NMS files (non-Medicaid services). Both use the same ROADSFileBuilder
 * interface with different ROADSFileType values.
 *
 * Layer 1 factory — the only Layer 1 file that imports from Layer 2.
 * When a second state is added, this file gains one import.
 */

import type { ROADSFileBuilder } from './index';
import { StatusFileBuilder, ServiceFileBuilder } from '../agencies/oha/roads-builder';

const builderCache = new Map<string, ROADSFileBuilder>();

// =============================================================================
// ROADS Builder
// =============================================================================

/**
 * Get the ROADS file builder for a given file type.
 * Supports 'status' (STATUS/SERVICE behavioral health file) and 'nms' (non-Medicaid).
 */
export function getROADSBuilder(fileType: 'status' | 'nms'): ROADSFileBuilder {
  const cached = builderCache.get(fileType);
  if (cached) return cached;

  let builder: ROADSFileBuilder;
  if (fileType === 'status') {
    builder = new StatusFileBuilder();
  } else if (fileType === 'nms') {
    builder = new ServiceFileBuilder();
  } else {
    throw new Error(
      `Unsupported ROADS file type: '${fileType}'. Supported: 'status', 'nms'.`
    );
  }

  builderCache.set(fileType, builder);
  return builder;
}

// =============================================================================
// Utility
// =============================================================================

export function isSupportedFileType(fileType: string): boolean {
  return fileType === 'status' || fileType === 'nms';
}

export function getSupportedFileTypes(): string[] {
  return ['status', 'nms'];
}
