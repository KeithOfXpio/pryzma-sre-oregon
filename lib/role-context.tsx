'use client';

import { createContext, useContext, useState, useEffect, ReactNode } from 'react';

// ── Types ──

/** Lightweight agency shape — backward-compat with original code */
export interface Agency {
  code: string;
  name: string;
}

/** Full customer record from /api/customers */
export interface Customer {
  id: number;
  code: string;
  name: string;
  short_name: string;
  agency_id: number;
  agency_code: string;
  agency_name: string;
  state_code: string;
  ehr_system: string;
  submission_format: string;
  agency_reporting_code: string;
  timezone: string;
  active: boolean;
}

export interface RoleContextType {
  // Existing fields (backward-compat)
  viewMode: 'admin' | 'user';
  currentAgency: Agency;
  setViewMode: (mode: 'admin' | 'user') => void;
  isAdmin: boolean;

  // Customer fields — single Fairfax customer
  currentCustomer: Customer | null;
  availableCustomers: Customer[];
  setCurrentCustomer: (customer: Customer) => void;
  customerId: number | null;
  agencyId: number | null;
  loading: boolean;
}

// ── Fairfax Defaults ──

const FAIRFAX_AGENCY: Agency = {
  code: '23A',
  name: 'Fairfax-Falls Church CSB',
};

const RoleContext = createContext<RoleContextType>({
  viewMode: 'admin',
  currentAgency: FAIRFAX_AGENCY,
  setViewMode: () => {},
  isAdmin: true,
  currentCustomer: null,
  availableCustomers: [],
  setCurrentCustomer: () => {},
  customerId: null,
  agencyId: null,
  loading: true,
});

// ── Provider ──

export function RoleProvider({ children }: { children: ReactNode }) {
  const [viewMode, setViewMode] = useState<'admin' | 'user'>('admin');
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [loading, setLoading] = useState(true);

  // Fetch the Fairfax customer on mount (for dynamic id/agency_id)
  useEffect(() => {
    let cancelled = false;

    async function loadCustomer() {
      try {
        const res = await fetch('/api/customers');
        if (!res.ok) throw new Error('Failed to fetch customers');
        const data = await res.json();
        const list: Customer[] = data.customers || [];

        if (cancelled) return;

        // Use the first customer (Fairfax) — this is a single-customer instance
        if (list.length > 0) {
          setCustomer(list[0]);
        }
      } catch (err) {
        console.error('Failed to load customer:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadCustomer();
    return () => { cancelled = true; };
  }, []);

  // Derive backward-compat `currentAgency` from the loaded customer
  const currentAgency: Agency = customer
    ? { code: customer.agency_reporting_code, name: customer.name }
    : FAIRFAX_AGENCY;

  return (
    <RoleContext.Provider
      value={{
        viewMode,
        currentAgency,
        setViewMode,
        isAdmin: viewMode === 'admin',
        currentCustomer: customer,
        availableCustomers: customer ? [customer] : [],
        setCurrentCustomer: setCustomer,
        customerId: customer?.id ?? null,
        agencyId: customer?.agency_id ?? null,
        loading,
      }}
    >
      {children}
    </RoleContext.Provider>
  );
}

export function useRole() {
  const context = useContext(RoleContext);
  if (!context) {
    throw new Error('useRole must be used within a RoleProvider');
  }
  return context;
}
