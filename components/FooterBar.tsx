'use client';

import { useRole } from '@/lib/role-context';

export default function FooterBar() {
  const { currentCustomer, currentAgency } = useRole();

  const agencyName = currentCustomer?.agency_name || 'DBHDS';
  const agencyCode = currentCustomer?.agency_reporting_code || currentAgency.code;
  const ehrSystem = currentCustomer?.ehr_system || 'NextGen';

  return (
    <footer className="bg-gray-800 text-gray-200 py-4 mt-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row justify-between items-center text-sm">
          <div>
            Pryzma State Reporting Engine &mdash; {agencyName} Submission
          </div>
          <div className="flex items-center space-x-4 mt-2 sm:mt-0">
            <span>HL7 v2.8</span>
            <span>|</span>
            <span>Agency: {agencyCode}</span>
            <span>|</span>
            <span>{ehrSystem}</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
