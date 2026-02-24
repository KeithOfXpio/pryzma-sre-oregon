'use client';

import { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Building2,
  Plus,
  Search,
  RefreshCw,
  ChevronRight,
  FileText,
  AlertTriangle,
  CheckCircle2,
  Globe,
  Settings,
  Clock,
} from 'lucide-react';

interface Agency {
  id: number;
  code: string;
  name: string;
  full_name: string | null;
  state_code: string;
  agency_type: string;
  website_url: string | null;
  spec_url: string | null;
  hl7_version: string;
  active: number;
  document_count: number;
  pending_changes: number;
  code_table_count: number;
  active_monitors: number;
  last_spec_check: string | null;
  created_at: string;
}

export default function AgenciesPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center">Loading...</div>}>
      <AgenciesContent />
    </Suspense>
  );
}

function AgenciesContent() {
  const searchParams = useSearchParams();
  const stateFilter = searchParams.get('state');

  const [agencies, setAgencies] = useState<Agency[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [showInactive, setShowInactive] = useState(false);

  useEffect(() => {
    fetchAgencies();
  }, [stateFilter, showInactive]);

  async function fetchAgencies() {
    setLoading(true);
    try {
      let url = '/api/spec-manager/agencies?';
      if (stateFilter) url += `state=${stateFilter}&`;
      if (!showInactive) url += 'active=true&';

      const response = await fetch(url);
      if (response.ok) {
        const data = await response.json();
        setAgencies(data.data || []);
      }
    } catch (error) {
      console.error('Failed to fetch agencies:', error);
    } finally {
      setLoading(false);
    }
  }

  const filteredAgencies = agencies.filter(agency =>
    agency.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    agency.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
    agency.state_code.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (agency.full_name && agency.full_name.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="bg-white rounded-xl shadow-lg p-6 mb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Building2 className="w-10 h-10 text-purple-600" />
            <div>
              <h1 className="text-2xl font-bold text-gray-900">
                State Agencies
                {stateFilter && <span className="text-purple-600 ml-2">({stateFilter})</span>}
              </h1>
              <p className="text-gray-800">
                Manage state reporting agencies and their specifications
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={fetchAgencies}
              className="flex items-center gap-2 px-4 py-2 bg-gray-100 text-gray-900 font-bold rounded-lg hover:bg-gray-200"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <Link
              href="/spec-manager/agencies/new"
              className="flex items-center gap-2 px-4 py-2 bg-purple-600 text-white font-bold rounded-lg hover:bg-purple-700"
            >
              <Plus className="w-4 h-4" />
              Add Agency
            </Link>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl shadow-lg p-4 mb-6">
        <div className="flex items-center gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-600" />
            <input
              type="text"
              placeholder="Search by name, code, or state..."
              aria-label="Search agencies by name, code, or state"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border-2 border-gray-300 rounded-lg focus:border-purple-500 focus:outline-none"
            />
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(e) => setShowInactive(e.target.checked)}
              className="w-4 h-4 rounded border-gray-300 text-purple-600 focus:ring-purple-500"
            />
            <span className="text-gray-800 font-medium">Show Inactive</span>
          </label>
          {stateFilter && (
            <Link
              href="/spec-manager/agencies"
              className="px-4 py-2 bg-gray-100 text-gray-900 font-bold rounded-lg hover:bg-gray-200"
            >
              Clear State Filter
            </Link>
          )}
        </div>
      </div>

      {/* Agencies Table */}
      <div className="bg-white rounded-xl shadow-lg border-2 border-gray-200 overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="bg-gray-100 border-b-2 border-gray-200">
              <th className="text-left p-4 font-bold text-gray-900">Agency</th>
              <th className="text-center p-4 font-bold text-gray-900">State</th>
              <th className="text-center p-4 font-bold text-gray-900">Status</th>
              <th className="text-center p-4 font-bold text-gray-900">Documents</th>
              <th className="text-center p-4 font-bold text-gray-900">Code Tables</th>
              <th className="text-center p-4 font-bold text-gray-900">Changes</th>
              <th className="text-center p-4 font-bold text-gray-900">Monitors</th>
              <th className="text-center p-4 font-bold text-gray-900">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={8} className="p-8 text-center">
                  <RefreshCw className="w-8 h-8 mx-auto text-purple-600 animate-spin mb-2" />
                  <p className="text-gray-800">Loading agencies...</p>
                </td>
              </tr>
            ) : filteredAgencies.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-8 text-center">
                  <Building2 className="w-12 h-12 mx-auto text-gray-600 mb-3" />
                  <p className="text-gray-800 font-medium">No agencies found</p>
                  <Link
                    href="/spec-manager/agencies/new"
                    className="mt-3 inline-flex items-center gap-2 text-purple-600 font-bold hover:underline"
                  >
                    <Plus className="w-4 h-4" /> Add your first agency
                  </Link>
                </td>
              </tr>
            ) : (
              filteredAgencies.map((agency) => (
                <tr key={agency.id} className="border-b border-gray-200 hover:bg-gray-50">
                  <td className="p-4">
                    <Link href={`/spec-manager/agencies/${agency.id}`} className="block">
                      <div className="font-bold text-gray-900 text-lg">{agency.name}</div>
                      <div className="text-sm text-gray-600 font-mono">{agency.code}</div>
                      {agency.full_name && (
                        <div className="text-xs text-gray-700 mt-1">{agency.full_name}</div>
                      )}
                    </Link>
                  </td>
                  <td className="p-4 text-center">
                    <span className="inline-block px-3 py-1 bg-blue-100 text-blue-800 rounded-full font-bold">
                      {agency.state_code}
                    </span>
                  </td>
                  <td className="p-4 text-center">
                    {agency.active ? (
                      <span className="inline-flex items-center gap-1 px-3 py-1 bg-green-100 text-green-800 rounded-full font-bold">
                        <CheckCircle2 className="w-4 h-4" /> Active
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-3 py-1 bg-gray-100 text-gray-600 rounded-full font-bold">
                        <Clock className="w-4 h-4" /> Inactive
                      </span>
                    )}
                  </td>
                  <td className="p-4 text-center">
                    <div className="flex items-center justify-center gap-1">
                      <FileText className="w-4 h-4 text-purple-600" />
                      <span className="font-bold text-gray-900">{agency.document_count}</span>
                    </div>
                  </td>
                  <td className="p-4 text-center">
                    <span className="font-bold text-gray-900">{agency.code_table_count}</span>
                  </td>
                  <td className="p-4 text-center">
                    {agency.pending_changes > 0 ? (
                      <span className="inline-flex items-center gap-1 px-3 py-1 bg-yellow-100 text-yellow-800 rounded-full font-bold">
                        <AlertTriangle className="w-4 h-4" /> {agency.pending_changes}
                      </span>
                    ) : (
                      <span className="text-gray-700">0</span>
                    )}
                  </td>
                  <td className="p-4 text-center">
                    <div className="flex items-center justify-center gap-1">
                      <Globe className="w-4 h-4 text-indigo-600" />
                      <span className="font-bold text-gray-900">{agency.active_monitors}</span>
                    </div>
                  </td>
                  <td className="p-4 text-center">
                    <Link
                      href={`/spec-manager/agencies/${agency.id}`}
                      className="inline-flex items-center gap-1 px-3 py-2 bg-purple-100 text-purple-700 rounded-lg font-bold hover:bg-purple-200"
                    >
                      <Settings className="w-4 h-4" />
                      Manage
                      <ChevronRight className="w-4 h-4" />
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Stats Summary */}
      {!loading && filteredAgencies.length > 0 && (
        <div className="mt-6 bg-gray-100 rounded-xl p-4">
          <div className="flex items-center justify-between text-sm text-gray-800">
            <span>
              Showing {filteredAgencies.length} of {agencies.length} agencies
            </span>
            <span>
              Total Documents: {filteredAgencies.reduce((sum, a) => sum + a.document_count, 0)} |
              Total Pending Changes: {filteredAgencies.reduce((sum, a) => sum + a.pending_changes, 0)}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
