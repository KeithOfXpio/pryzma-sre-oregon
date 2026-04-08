'use client';

import React, { useCallback } from 'react';

/* ═══════════════════════════════════════════════════════════
   SearchInput — Shared search box with multi-token AND logic

   Features:
   - Search icon (left) + clear button (right)
   - Multi-token matching: "Amanda Allen" matches records where
     ANY searchable field contains "amanda" AND any field contains "allen"
   - Consistent styling across all pages

   Usage:
     <SearchInput
       value={search}
       onChange={setSearch}
       placeholder="Search by name, ID, or error..."
     />

   Matching helper (use for filtering):
     import { matchesSearch } from '@/components/ui/SearchInput';

     const filtered = records.filter(r =>
       matchesSearch(search, [r.first_name, r.last_name, r.consumer_id])
     );
   ═══════════════════════════════════════════════════════════ */

export interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;           // Override wrapper className
}

/**
 * Multi-token AND search matcher.
 *
 * Splits the query into whitespace-separated tokens and returns true only if
 * EVERY token appears in at least one of the provided field values.
 *
 * Examples:
 *   matchesSearch("Amanda Allen", ["Amanda", "Allen", "VOL-1280"]) → true
 *   matchesSearch("amanda vol", ["Amanda", "Allen", "VOL-1280"])   → true
 *   matchesSearch("Amanda Smith", ["Amanda", "Allen", "VOL-1280"]) → false
 *   matchesSearch("", [...])                                       → true  (no filter)
 */
export function matchesSearch(query: string, fieldValues: (string | null | undefined)[]): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;

  const tokens = q.split(/\s+/);
  const haystack = fieldValues
    .filter(Boolean)
    .map(v => (v as string).toLowerCase());

  return tokens.every(token =>
    haystack.some(field => field.includes(token))
  );
}

export default function SearchInput({
  value,
  onChange,
  placeholder = 'Search...',
  className,
}: SearchInputProps) {
  const handleClear = useCallback(() => onChange(''), [onChange]);

  return (
    <div className={className ?? 'relative'}>
      {/* Search icon */}
      <svg
        className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={2}
      >
        <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
      </svg>

      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full pl-10 pr-10 py-2.5 border border-gray-300 rounded-lg text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-400 focus:border-transparent"
      />

      {/* Clear button */}
      {value && (
        <button
          onClick={handleClear}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
          aria-label="Clear search"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      )}
    </div>
  );
}
