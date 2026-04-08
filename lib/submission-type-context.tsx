'use client';

import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { useRole } from '@/lib/role-context';

// ── Types ──

export interface SubmissionType {
  id: number;
  customer_id: number;
  submission_type: string;   // 'adt', 'vides', 'isp'
  display_name: string;      // 'ADT HL7', 'VIDES Assessment', 'ISP'
  active: boolean;
  builder_key: string | null;
  transport_type: string | null;
  config_json: Record<string, unknown> | null;
  sort_order: number;
}

export interface SubmissionTypeContextType {
  /** Currently selected submission type */
  currentType: SubmissionType | null;
  /** All active submission types for the current customer */
  availableTypes: SubmissionType[];
  /** Switch submission type */
  setCurrentType: (type: SubmissionType) => void;
  /** Convenience: current type code ('adt', 'vides', 'isp') */
  typeCode: string;
  /** Convenience: is the current type ADT? */
  isADT: boolean;
  /** Convenience: is the current type VIDES? */
  isVIDES: boolean;
  /** Loading state */
  loading: boolean;
}

const SubmissionTypeContext = createContext<SubmissionTypeContextType>({
  currentType: null,
  availableTypes: [],
  setCurrentType: () => {},
  typeCode: 'adt',
  isADT: true,
  isVIDES: false,
  loading: true,
});

// ── Provider ──

export function SubmissionTypeProvider({ children }: { children: ReactNode }) {
  const { customerId } = useRole();
  const [currentType, setCurrentType] = useState<SubmissionType | null>(null);
  const [availableTypes, setAvailableTypes] = useState<SubmissionType[]>([]);
  const [loading, setLoading] = useState(true);

  // Fetch submission types when customer changes
  const loadTypes = useCallback(async (custId: number) => {
    try {
      setLoading(true);
      const res = await fetch(`/api/submission-types?customer_id=${custId}`);
      if (!res.ok) throw new Error('Failed to fetch submission types');
      const data = await res.json();
      const types: SubmissionType[] = data.submissionTypes || [];

      setAvailableTypes(types);

      // Default to ADT if available, otherwise first type
      if (types.length > 0) {
        const adt = types.find(t => t.submission_type === 'adt');
        setCurrentType(adt || types[0]);
      } else {
        // Fallback: no types configured — synthesize an ADT default
        setCurrentType({
          id: 0,
          customer_id: custId,
          submission_type: 'adt',
          display_name: 'ADT HL7',
          active: true,
          builder_key: 'hl7_v28',
          transport_type: 'direct_api',
          config_json: null,
          sort_order: 1,
        });
        setAvailableTypes([]);
      }
    } catch (err) {
      console.error('Failed to load submission types:', err);
      // Fallback to ADT on error so the UI doesn't break
      setCurrentType({
        id: 0,
        customer_id: custId,
        submission_type: 'adt',
        display_name: 'ADT HL7',
        active: true,
        builder_key: 'hl7_v28',
        transport_type: 'direct_api',
        config_json: null,
        sort_order: 1,
      });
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

  const typeCode = currentType?.submission_type || 'adt';

  return (
    <SubmissionTypeContext.Provider
      value={{
        currentType,
        availableTypes,
        setCurrentType,
        typeCode,
        isADT: typeCode === 'adt',
        isVIDES: typeCode === 'vides',
        loading,
      }}
    >
      {children}
    </SubmissionTypeContext.Provider>
  );
}

export function useSubmissionType() {
  const context = useContext(SubmissionTypeContext);
  if (!context) {
    throw new Error('useSubmissionType must be used within a SubmissionTypeProvider');
  }
  return context;
}
