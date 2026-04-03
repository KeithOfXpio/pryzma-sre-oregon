'use client';

import { ReactNode } from 'react';
import { RoleProvider } from '@/lib/role-context';
import { SubmissionTypeProvider } from '@/lib/submission-type-context';

interface ProvidersProps {
  children: ReactNode;
}

export default function Providers({ children }: ProvidersProps) {
  return (
    <RoleProvider>
      <SubmissionTypeProvider>
        {children}
      </SubmissionTypeProvider>
    </RoleProvider>
  );
}
