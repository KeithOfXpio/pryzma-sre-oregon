'use client';

import { createContext, useContext, useState, ReactNode } from 'react';

interface Agency {
  code: string;
  name: string;
}

interface RoleContextType {
  viewMode: 'admin' | 'user';
  currentAgency: Agency;
  setViewMode: (mode: 'admin' | 'user') => void;
  isAdmin: boolean;
}

const defaultAgency: Agency = {
  code: '23A',
  name: 'Fairfax-Falls Church CSB',
};

const RoleContext = createContext<RoleContextType>({
  viewMode: 'admin',
  currentAgency: defaultAgency,
  setViewMode: () => {},
  isAdmin: true,
});

export function RoleProvider({ children }: { children: ReactNode }) {
  const [viewMode, setViewMode] = useState<'admin' | 'user'>('admin');

  return (
    <RoleContext.Provider
      value={{
        viewMode,
        currentAgency: defaultAgency,
        setViewMode,
        isAdmin: viewMode === 'admin',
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
