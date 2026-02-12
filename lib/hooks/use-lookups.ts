'use client';

import { useState, useEffect } from 'react';
import { useRole } from '@/lib/role-context';

export interface LookupOption {
  code: string;
  description: string;
  display_order?: number;
}

interface LookupCache {
  [agencyId: number]: {
    [tableName: string]: {
      data: LookupOption[];
      expires: number;
    };
  };
}

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const lookupCache: LookupCache = {};

/**
 * React hook to load a single lookup table for the current agency.
 * Reads agencyId from RoleContext and fetches from /api/lookups.
 *
 * Usage:
 *   const { options, loading } = useLookup('gender');
 */
export function useLookup(tableName: string): {
  options: LookupOption[];
  loading: boolean;
  error: string | null;
} {
  const { agencyId } = useRole();
  const [options, setOptions] = useState<LookupOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!agencyId || !tableName) {
      setLoading(false);
      return;
    }

    let cancelled = false;

    async function load() {
      // Check cache
      const cached = lookupCache[agencyId!]?.[tableName];
      if (cached && cached.expires > Date.now()) {
        setOptions(cached.data);
        setLoading(false);
        return;
      }

      try {
        const res = await fetch(`/api/lookups?agency_id=${agencyId}&table=${encodeURIComponent(tableName)}`);
        if (!res.ok) throw new Error(`Failed to fetch lookup: ${tableName}`);
        const data = await res.json();

        if (cancelled) return;

        const values: LookupOption[] = data.values || [];

        // Store in cache
        if (!lookupCache[agencyId!]) lookupCache[agencyId!] = {};
        lookupCache[agencyId!][tableName] = {
          data: values,
          expires: Date.now() + CACHE_TTL_MS,
        };

        setOptions(values);
        setError(null);
      } catch (err) {
        if (!cancelled) {
          setError(String(err));
          setOptions([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => { cancelled = true; };
  }, [agencyId, tableName]);

  return { options, loading, error };
}

/**
 * React hook to load multiple lookup tables at once for the current agency.
 * Returns a map of tableName -> LookupOption[].
 *
 * Usage:
 *   const { tables, loading } = useLookups(['gender', 'race', 'hispanic_origin']);
 *   const genderOptions = tables.gender || [];
 */
export function useLookups(tableNames: string[]): {
  tables: Record<string, LookupOption[]>;
  loading: boolean;
  error: string | null;
} {
  const { agencyId } = useRole();
  const [tables, setTables] = useState<Record<string, LookupOption[]>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Stable key so effect doesn't re-fire on every render
  const tableKey = tableNames.sort().join(',');

  useEffect(() => {
    if (!agencyId || tableNames.length === 0) {
      setLoading(false);
      return;
    }

    let cancelled = false;

    async function load() {
      try {
        // Check which tables are already cached
        const uncached: string[] = [];
        const result: Record<string, LookupOption[]> = {};

        for (const name of tableNames) {
          const cached = lookupCache[agencyId!]?.[name];
          if (cached && cached.expires > Date.now()) {
            result[name] = cached.data;
          } else {
            uncached.push(name);
          }
        }

        if (uncached.length > 0) {
          // Fetch all tables for this agency in one call, then pick what we need
          const res = await fetch(`/api/lookups?agency_id=${agencyId}`);
          if (!res.ok) throw new Error('Failed to fetch lookups');
          const data = await res.json();

          if (cancelled) return;

          const allTables: Record<string, LookupOption[]> = data.tables || {};

          // Cache all fetched tables and pick the ones we need
          if (!lookupCache[agencyId!]) lookupCache[agencyId!] = {};
          for (const [name, values] of Object.entries(allTables)) {
            const valuesArray = values as LookupOption[];
            lookupCache[agencyId!][name] = {
              data: valuesArray,
              expires: Date.now() + CACHE_TTL_MS,
            };
          }

          for (const name of uncached) {
            result[name] = (allTables[name] as LookupOption[]) || [];
          }
        }

        if (!cancelled) {
          setTables(result);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(String(err));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agencyId, tableKey]);

  return { tables, loading, error };
}

/** Invalidate the client-side lookup cache (e.g., after admin edits) */
export function invalidateLookupCache(agencyId?: number): void {
  if (agencyId !== undefined) {
    delete lookupCache[agencyId];
  } else {
    for (const key of Object.keys(lookupCache)) {
      delete lookupCache[Number(key)];
    }
  }
}
