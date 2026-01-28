'use client';

import { ReactNode } from 'react';
import { RoleProvider } from '@/lib/role-context';

interface ProvidersProps {
  children: ReactNode;
}

export default function Providers({ children }: ProvidersProps) {
  return <RoleProvider>{children}</RoleProvider>;
}
