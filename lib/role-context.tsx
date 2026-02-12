'use client';

import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';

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

  // New multi-customer fields
  currentCustomer: Customer | null;
  availableCustomers: Customer[];
  setCurrentCustomer: (customer: Customer) => void;
  customerId: number | null;
  agencyId: number | null;
  loading: boolean;
}

// ── Defaults ──

const defaultAgency: Agency = {
  code: '23A',
  name: 'Fairfax-Falls Church CSB',
};

const RoleContext = createContext<RoleContextType>({
  viewMode: 'admin',
  currentAgency: defaultAgency,
  setViewMode: () => {},
  isAdmin: true,
  currentCustomer: null,
  availableCustomers: [],
  setCurrentCustomer: () => {},
  customerId: null,
  agencyId: null,
  loading: true,
});

// ── LocalStorage key for admin customer selection ──
const CUSTOMER_STORAGE_KEY = 'pryzma_selected_customer_id';

// ── Provider ──

export function RoleProvider({ children }: { children: ReactNode }) {
  const [viewMode, setViewMode] = useState<'admin' | 'user'>('admin');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [currentCustomer, setCurrentCustomerState] = useState<Customer | null>(null);
  const [loading, setLoading] = useState(true);

  // Fetch available customers on mount
  useEffect(() => {
    let cancelled = false;

    async function loadCustomers() {
      try {
        const res = await fetch('/api/customers');
        if (!res.ok) throw new Error('Failed to fetch customers');
        const data = await res.json();
        const list: Customer[] = data.customers || [];

        if (cancelled) return;
        setCustomers(list);

        if (list.length > 0) {
          // Restore admin's previous selection from localStorage
          const savedId = localStorage.getItem(CUSTOMER_STORAGE_KEY);
          const saved = savedId ? list.find(c => c.id === parseInt(savedId, 10)) : null;
          setCurrentCustomerState(saved || list[0]);
        }
      } catch (err) {
        console.error('Failed to load customers:', err);
        // Fallback: no customers loaded, currentCustomer stays null
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadCustomers();
    return () => { cancelled = true; };
  }, []);

  const setCurrentCustomer = useCallback((customer: Customer) => {
    setCurrentCustomerState(customer);
    localStorage.setItem(CUSTOMER_STORAGE_KEY, String(customer.id));
  }, []);

  // Derive backward-compat `currentAgency` from the selected customer
  const currentAgency: Agency = currentCustomer
    ? { code: currentCustomer.agency_reporting_code, name: currentCustomer.name }
    : defaultAgency;

  return (
    <RoleContext.Provider
      value={{
        viewMode,
        currentAgency,
        setViewMode,
        isAdmin: viewMode === 'admin',
        currentCustomer,
        availableCustomers: customers,
        setCurrentCustomer,
        customerId: currentCustomer?.id ?? null,
        agencyId: currentCustomer?.agency_id ?? null,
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
