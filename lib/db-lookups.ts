// Cached DB Lookup Provider
// Loads code tables from PostgreSQL with in-memory caching (5-min TTL)
// Used by validation engine and UI components via /api/lookups endpoint

import { codeTableQueries } from './db';

export interface LookupOption {
  code: string;
  description: string;
  display_text?: string;
}

interface CacheEntry<T> {
  data: T;
  expires: number;
}

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

// In-memory cache keyed by "agencyId:tableName" or "agencyId:*" for bulk
const codeValueCache = new Map<string, CacheEntry<LookupOption[]>>();
const allTablesCache = new Map<number, CacheEntry<Record<string, LookupOption[]>>>();
const validCodesCache = new Map<string, CacheEntry<Set<string>>>();

// ============================================
// Single Table Lookup
// ============================================

/**
 * Get code values for a specific table and agency.
 * Returns LookupOption[] compatible with existing lookups.ts format.
 * Cached for 5 minutes.
 */
export async function getCodeValues(
  agencyId: number,
  tableName: string
): Promise<LookupOption[]> {
  const cacheKey = `${agencyId}:${tableName}`;
  const cached = codeValueCache.get(cacheKey);

  if (cached && cached.expires > Date.now()) {
    return cached.data;
  }

  const rows = await codeTableQueries.getValuesByAgencyAndTable(agencyId, tableName);
  const options: LookupOption[] = rows.map((r: any) => ({
    code: r.code,
    description: r.description,
    display_text: r.display_text || r.description,
  }));

  codeValueCache.set(cacheKey, {
    data: options,
    expires: Date.now() + CACHE_TTL_MS,
  });

  return options;
}

// ============================================
// Bulk Load All Tables for Agency
// ============================================

/**
 * Bulk-load all code tables for an agency in a single query.
 * Returns a map of tableName -> LookupOption[].
 * Used by the validation engine to avoid N+1 queries.
 * Cached for 5 minutes.
 */
export async function getAllCodeTablesForAgency(
  agencyId: number
): Promise<Record<string, LookupOption[]>> {
  const cached = allTablesCache.get(agencyId);

  if (cached && cached.expires > Date.now()) {
    return cached.data;
  }

  const rows = await codeTableQueries.getAllValuesForAgency(agencyId);
  const tables: Record<string, LookupOption[]> = {};

  for (const row of rows as any[]) {
    if (!tables[row.table_name]) {
      tables[row.table_name] = [];
    }
    tables[row.table_name].push({
      code: row.code,
      description: row.description,
      display_text: row.display_text || row.description,
    });
  }

  allTablesCache.set(agencyId, {
    data: tables,
    expires: Date.now() + CACHE_TTL_MS,
  });

  // Also populate individual caches from bulk data
  for (const [tableName, options] of Object.entries(tables)) {
    codeValueCache.set(`${agencyId}:${tableName}`, {
      data: options,
      expires: Date.now() + CACHE_TTL_MS,
    });
  }

  return tables;
}

// ============================================
// Valid Code Set (for fast validation checks)
// ============================================

/**
 * Get a Set of valid codes for fast membership checks during validation.
 * Cached for 5 minutes.
 */
export async function getValidCodeSet(
  agencyId: number,
  tableName: string
): Promise<Set<string>> {
  const cacheKey = `${agencyId}:${tableName}:codes`;
  const cached = validCodesCache.get(cacheKey);

  if (cached && cached.expires > Date.now()) {
    return cached.data;
  }

  const rows = await codeTableQueries.getValidCodes(agencyId, tableName);
  const codes = new Set<string>((rows as any[]).map(r => r.code));

  validCodesCache.set(cacheKey, {
    data: codes,
    expires: Date.now() + CACHE_TTL_MS,
  });

  return codes;
}

/**
 * Bulk-load valid code sets for all tables for an agency.
 * Returns a map of tableName -> Set<string>.
 * More efficient than calling getValidCodeSet per table.
 */
export async function getAllValidCodeSets(
  agencyId: number
): Promise<Record<string, Set<string>>> {
  const allTables = await getAllCodeTablesForAgency(agencyId);
  const result: Record<string, Set<string>> = {};

  for (const [tableName, options] of Object.entries(allTables)) {
    const codes = new Set<string>(options.map(o => o.code));
    result[tableName] = codes;

    // Also populate individual code set cache
    validCodesCache.set(`${agencyId}:${tableName}:codes`, {
      data: codes,
      expires: Date.now() + CACHE_TTL_MS,
    });
  }

  return result;
}

// ============================================
// Cache Management
// ============================================

/**
 * Invalidate cached lookups.
 * @param agencyId - If provided, only invalidate for that agency. Otherwise invalidate all.
 */
export function invalidateCache(agencyId?: number): void {
  if (agencyId !== undefined) {
    // Invalidate specific agency
    const prefix = `${agencyId}:`;
    Array.from(codeValueCache.keys()).forEach(key => {
      if (key.startsWith(prefix)) {
        codeValueCache.delete(key);
      }
    });
    Array.from(validCodesCache.keys()).forEach(key => {
      if (key.startsWith(prefix)) {
        validCodesCache.delete(key);
      }
    });
    allTablesCache.delete(agencyId);
  } else {
    // Invalidate everything
    codeValueCache.clear();
    validCodesCache.clear();
    allTablesCache.clear();
  }
}

/**
 * Get cache stats for monitoring/debugging.
 */
export function getCacheStats(): {
  codeValueEntries: number;
  allTablesEntries: number;
  validCodesEntries: number;
} {
  return {
    codeValueEntries: codeValueCache.size,
    allTablesEntries: allTablesCache.size,
    validCodesEntries: validCodesCache.size,
  };
}
