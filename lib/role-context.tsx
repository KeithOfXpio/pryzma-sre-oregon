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
  config_json?: {
    brand_color?: string;
    receivingApp?: string;
    batchReceivingApp?: string;
    [key: string]: unknown;
  };
}

/** Default brand color when none is configured */
const DEFAULT_BRAND_COLOR = '#1E40AF';

export interface RoleContextType {
  // Existing fields (backward-compat)
  viewMode: 'admin' | 'user';
  currentAgency: Agency;
  setViewMode: (mode: 'admin' | 'user') => void;
  isAdmin: boolean;

  // Customer fields
  currentCustomer: Customer | null;
  availableCustomers: Customer[];
  setCurrentCustomer: (customer: Customer) => void;
  customerId: number | null;
  agencyId: number | null;
  loading: boolean;

  // Brand color from the active customer's config_json
  brandColor: string;
}

// ── Fairfax Defaults ──

// Default placeholder — real values come from DB via /api/customers
const FAIRFAX_AGENCY: Agency = {
  code: '',
  name: '',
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
  brandColor: DEFAULT_BRAND_COLOR,
});

// ── Provider ──

export function RoleProvider({ children }: { children: ReactNode }) {
  const [viewMode, setViewMode] = useState<'admin' | 'user'>('admin');
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [allCustomers, setAllCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);

  // Fetch customers on mount
  useEffect(() => {
    let cancelled = false;

    async function loadCustomer() {
      try {
        const res = await fetch('/api/customers');
        if (!res.ok) throw new Error('Failed to fetch customers');
        const data = await res.json();
        const list: Customer[] = data.customers || [];

        if (cancelled) return;

        // Default to Fairfax CSB if present, otherwise first customer.
        if (list.length > 0) {
          const fairfax = list.find(c => c.code === 'fairfax_csb');
          setCustomer(fairfax || list[0]);
          setAllCustomers(list);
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
  // agency_name comes from state_agencies table (e.g. "DBHDS"), not the customer name
  const currentAgency: Agency = customer
    ? { code: customer.agency_code, name: customer.agency_name }
    : FAIRFAX_AGENCY;

  // Resolve brand color from customer's config_json
  const brandColor = customer?.config_json?.brand_color || DEFAULT_BRAND_COLOR;

  // Set CSS custom property so any component can use var(--customer-color)
  useEffect(() => {
    document.documentElement.style.setProperty('--customer-color', brandColor);
  }, [brandColor]);

  return (
    <RoleContext.Provider
      value={{
        viewMode,
        currentAgency,
        setViewMode,
        isAdmin: viewMode === 'admin',
        currentCustomer: customer,
        availableCustomers: allCustomers,
        setCurrentCustomer: setCustomer,
        customerId: customer?.id ?? null,
        agencyId: customer?.agency_id ?? null,
        loading,
        brandColor,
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
