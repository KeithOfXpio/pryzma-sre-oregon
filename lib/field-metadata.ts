// Field Metadata Module
// Shared module for metadata-driven field mapping.
// Reads from field_catalog, ehr_field_mappings, and agency_field_mappings tables.
// Cached with 5-min TTL (same pattern as db-lookups.ts).
//
// Provides:
//   - getEhrFieldMap()       : EHR source field → { pryzma_table, pryzma_column, validation_key }
//   - getValidationKeyMap()  : pryzma_column → validation_key (for building RecordToValidate)
//   - buildValidationRecord(): DB row → RecordToValidate using validation_key bridge
//   - getAgencySegmentFields(): ordered field list for an agency segment

import { fieldMetadataQueries } from './db';
import type { RecordToValidate } from './validation-engine-db';

// ============================================
// Types
// ============================================

export interface EhrFieldMapping {
  source_field_name: string;
  pryzma_table: string;
  pryzma_column: string;
  validation_key: string | null;
  data_type: string;
  hl7_segment: string | null;
  code_table_name: string | null;
  transform_fn: string | null;
}

export interface AgencySegmentField {
  target_segment: string;
  field_position: number;
  target_field_name: string;
  pryzma_table: string;
  pryzma_column: string;
  validation_key: string | null;
  data_type: string;
  default_value: string | null;
  format_fn: string | null;
}

export interface ValidationKeyEntry {
  pryzma_table: string;
  pryzma_column: string;
  validation_key: string;
}

// ============================================
// Cache
// ============================================

interface CacheEntry<T> {
  data: T;
  expires: number;
}

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

const ehrFieldMapCache = new Map<string, CacheEntry<Map<string, EhrFieldMapping>>>();
const agencySegmentCache = new Map<string, CacheEntry<AgencySegmentField[]>>();
let validationKeyCache: CacheEntry<ValidationKeyEntry[]> | null = null;

// ============================================
// EHR Field Map
// ============================================

/**
 * Get a Map of EHR source field name → field metadata for a given EHR system.
 * Used by the extract route to map incoming field names to DB columns and validation keys.
 */
export async function getEhrFieldMap(
  ehrSystem: string,
  sourceType: string = 'api'
): Promise<Map<string, EhrFieldMapping>> {
  const cacheKey = `${ehrSystem}:${sourceType}`;
  const cached = ehrFieldMapCache.get(cacheKey);

  if (cached && cached.expires > Date.now()) {
    return cached.data;
  }

  const rows = await fieldMetadataQueries.getEhrFieldMappings(ehrSystem, sourceType);
  const map = new Map<string, EhrFieldMapping>();

  for (const row of rows as EhrFieldMapping[]) {
    map.set(row.source_field_name, row);
  }

  ehrFieldMapCache.set(cacheKey, {
    data: map,
    expires: Date.now() + CACHE_TTL_MS,
  });

  return map;
}

// ============================================
// Agency Segment Fields
// ============================================

/**
 * Get ordered field list for an agency's output segment.
 * Used by the HL7 builder to construct segment strings from metadata.
 */
export async function getAgencySegmentFields(
  agencyId: number,
  targetFormat: string,
  targetSegment: string
): Promise<AgencySegmentField[]> {
  const cacheKey = `${agencyId}:${targetFormat}:${targetSegment}`;
  const cached = agencySegmentCache.get(cacheKey);

  if (cached && cached.expires > Date.now()) {
    return cached.data;
  }

  const rows = await fieldMetadataQueries.getAgencySegmentFields(agencyId, targetFormat, targetSegment);

  const fields = rows as AgencySegmentField[];
  agencySegmentCache.set(cacheKey, {
    data: fields,
    expires: Date.now() + CACHE_TTL_MS,
  });

  return fields;
}

// ============================================
// Validation Key Map
// ============================================

/**
 * Get all validation_key mappings from field_catalog.
 * Returns entries where validation_key is populated.
 */
export async function getValidationKeyEntries(): Promise<ValidationKeyEntry[]> {
  if (validationKeyCache && validationKeyCache.expires > Date.now()) {
    return validationKeyCache.data;
  }

  const rows = await fieldMetadataQueries.getValidationKeyMap();

  const entries = rows as ValidationKeyEntry[];
  validationKeyCache = {
    data: entries,
    expires: Date.now() + CACHE_TTL_MS,
  };

  return entries;
}

// ============================================
// buildValidationRecord
// ============================================

/**
 * Build a RecordToValidate from a DB row (PatientRecord-shaped object).
 * Uses the field_catalog.validation_key column to map DB column names to
 * the SHORT keys expected by validation rules and custom validators.
 *
 * DB row uses canonical column names (date_of_birth, gender_code, employment_status).
 * RecordToValidate uses SHORT keys (dob, gender, employment).
 * This function bridges the two using the validation_key metadata.
 *
 * @param dbRow - A row from the big JOIN query (patients + visits + zaa_segments)
 * @param agencyCode - The agency reporting code for the validation record
 * @param messageType - The HL7 message type (A01, A03, etc.)
 */
export async function buildValidationRecord(
  dbRow: Record<string, any>,
  agencyCode: string,
  messageType: string
): Promise<RecordToValidate> {
  const entries = await getValidationKeyEntries();

  const record: RecordToValidate = {
    message_type: messageType,
    agency_code: agencyCode,
  };

  for (const entry of entries) {
    // The DB row from the JOIN query uses the pryzma_column name directly
    // (e.g., date_of_birth, gender_code, employment_status)
    const dbValue = dbRow[entry.pryzma_column];

    if (dbValue !== undefined && dbValue !== null) {
      // Dates need formatting: convert to YYYYMMDD string for validation
      const strValue = formatForValidation(dbValue, entry.pryzma_column);
      if (strValue) {
        record[entry.validation_key] = strValue;
      }
    }
  }

  // Special cases: insurance and diagnosis come from first row of their arrays,
  // not from the JOIN query. If they're on the dbRow (pipeline puts them flat), use them.
  // Otherwise these fields simply won't be set (which is correct for records without them).

  return record;
}

/**
 * Build a RecordToValidate from an ExtractRecord (EHR input).
 * Maps EHR field names → validation SHORT keys using ehr_field_mappings metadata.
 *
 * Falls back to a hardcoded map when metadata isn't loaded yet (first call before seed).
 */
export async function buildValidationRecordFromExtract(
  extractRow: Record<string, any>,
  agencyCode: string,
  messageType: string,
  ehrSystem: string = 'NextGen'
): Promise<RecordToValidate> {
  const record: RecordToValidate = {
    message_type: messageType,
    agency_code: agencyCode,
  };

  // Try to use metadata-driven mapping
  let ehrMap: Map<string, EhrFieldMapping>;
  try {
    ehrMap = await getEhrFieldMap(ehrSystem, 'api');
  } catch {
    // If DB isn't seeded yet, return empty record (extract will fall back)
    return record;
  }

  if (ehrMap.size === 0) {
    // No mappings loaded yet — caller should fall back to static mapping
    return record;
  }

  ehrMap.forEach((mapping, sourceField) => {
    const value = extractRow[sourceField];
    if (value !== undefined && value !== null) {
      if (mapping.validation_key) {
        record[mapping.validation_key] = formatForValidation(value, mapping.pryzma_column);
      }
    }
  });

  // Handle first-element fields from arrays (insurance_type, medicaid_number, diagnosis_code)
  if (extractRow.insurances && Array.isArray(extractRow.insurances) && extractRow.insurances.length > 0) {
    const ins = extractRow.insurances[0];
    if (ins.insurance_type) record.insurance_type = ins.insurance_type;
    if (ins.medicaid_number) record.medicaid_number = ins.medicaid_number;
  }
  if (extractRow.diagnoses && Array.isArray(extractRow.diagnoses) && extractRow.diagnoses.length > 0) {
    const dx = extractRow.diagnoses[0];
    if (dx.code) record.diagnosis_code = dx.code;
    if (dx.start_date) record.diagnosis_start_date = dx.start_date;
  }

  return record;
}

// ============================================
// Helpers
// ============================================

/**
 * Format a value for the validation engine.
 * Dates become YYYYMMDD strings; everything else becomes a trimmed string.
 */
function formatForValidation(value: any, columnName: string): string {
  if (value === null || value === undefined) return '';

  // Date columns: convert to YYYYMMDD
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10).replace(/-/g, '');
  }

  const str = String(value).trim();

  // If it looks like an ISO date string from PostgreSQL, convert to YYYYMMDD
  if (isDateColumn(columnName) && /^\d{4}-\d{2}-\d{2}/.test(str)) {
    return str.slice(0, 10).replace(/-/g, '');
  }

  return str;
}

/** Heuristic: column names that contain 'date' are date fields */
function isDateColumn(columnName: string): boolean {
  return columnName.includes('date') || columnName === 'first_available_appointment';
}

// ============================================
// Cache Invalidation
// ============================================

export function invalidateFieldMetadataCache(): void {
  ehrFieldMapCache.clear();
  agencySegmentCache.clear();
  validationKeyCache = null;
}
