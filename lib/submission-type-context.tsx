'use client';

/**
 * SubmissionTypeContext — route reader
 *
 * The URL is the single source of truth for the active submission mode.
 * This context reads the pathname to derive isADT / isVIDES / typeCode;
 * it does NOT hold mode as mutable state.
 *
 * Mode switching is a navigation action — links to /pipeline/adt or
 * /pipeline/vides — not a call to setCurrentType().
 *
 * availableTypes is still fetched from /api/submission-types so the NavBar
 * knows which mode links to render for the current customer.
 *
 * ADR-001 §3.4
 */

import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { useRole } from '@/lib/role-context';

// ── Types ──────────────────────────────────────────────────────────────────

export interface SubmissionType {
  id: number;
  customer_id: number;
  submission_type: string;   // 'adt' | 'vides' | 'isp'
  display_name: string;      // 'ADT HL7' | 'VIDES Assessment' | 'ISP'
  active: boolean;
  builder_key: string | null;
  transport_type: string | null;
  config_json: Record<string, unknown> | null;
  sort_order: number;
  color: string | null;      // hex color for PageHeader background (migration 027)
}

export interface SubmissionTypeContextType {
  /** Submission type record matching the current URL mode */
  currentType: SubmissionType | null;
  /** All active submission types for the current customer — drives NavBar links */
  availableTypes: SubmissionType[];
  /** Current type code derived from URL: 'adt' | 'vides' | 'isp' */
  typeCode: string;
  /** True when the URL contains /adt/ or no mode segment (ADT is the default) */
  isADT: boolean;
  /** True when the URL contains /vides/ */
  isVIDES: boolean;
  /** Brand color for the current mode, from customer_submission_types.color */
  color: string | null;
  /** True while availableTypes is loading from the API */
  loading: boolean;
}

// ── Default context (used outside provider — should not happen in practice) ──

const SubmissionTypeContext = createContext<SubmissionTypeContextType>({
  currentType: null,
  availableTypes: [],
  typeCode: 'adt',
  isADT: true,
  isVIDES: false,
  color: null,
  loading: true,
});

// ── Provider ───────────────────────────────────────────────────────────────

export function SubmissionTypeProvider({ children }: { children: ReactNode }) {
  const { customerId } = useRole();
  const pathname = usePathname();

  const [availableTypes, setAvailableTypes] = useState<SubmissionType[]>([]);
  const [loading, setLoading] = useState(true);

  // ── Derive mode from URL ──
  const isVIDES = pathname.includes('/vides');
  const isISP   = pathname.includes('/isp');
  const isADT   = !isVIDES && !isISP;
  const typeCode = isVIDES ? 'vides' : isISP ? 'isp' : 'adt';

  // ── Fetch available types when customer changes ──
  const loadTypes = useCallback(async (custId: number) => {
    try {
      setLoading(true);
      const res = await fetch(`/api/submission-types?customer_id=${custId}`);
      if (!res.ok) throw new Error('Failed to fetch submission types');
      const data = await res.json();
      setAvailableTypes(data.submissionTypes || []);
    } catch (err) {
      console.error('Failed to load submission types:', err);
      setAvailableTypes([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (customerId) {
      loadTypes(customerId);
    }
  }, [customerId, loadTypes]);

  // ── Derive currentType from URL mode + availableTypes ──
  const currentType =
    availableTypes.find(t => t.submission_type === typeCode) ??
    (availableTypes.length > 0 ? availableTypes[0] : null);

  const color = currentType?.color ?? null;

  return (
    <SubmissionTypeContext.Provider
      value={{
        currentType,
        availableTypes,
        typeCode,
        isADT,
        isVIDES,
        color,
        loading,
      }}
    >
      {children}
    </SubmissionTypeContext.Provider>
  );
}

// ── Hook ───────────────────────────────────────────────────────────────────

export function useSubmissionType() {
  const context = useContext(SubmissionTypeContext);
  if (!context) {
    throw new Error('useSubmissionType must be used within a SubmissionTypeProvider');
  }
  return context;
}
