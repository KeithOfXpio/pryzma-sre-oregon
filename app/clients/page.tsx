'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Users,
  Search,
  RefreshCw,
  AlertTriangle,
  User,
  Calendar,
  MapPin,
  Filter,
  ChevronRight,
} from 'lucide-react';

interface ClientProfile {
  id: number;
  facility_id: string;
  client_id: string;
  last_name: string;
  first_name: string;
  middle_name?: string;
  date_of_birth: string;
  gender_identity: string;
  county_of_residence: string;
  client_tx_status: string;
  treatment_type: string;
  created_at: string;
  updated_at: string;
}

const TX_TYPE_COLORS: Record<string, string> = {
  'BH': 'bg-green-100 text-green-800 border-green-200',
  'SUD': 'bg-blue-100 text-blue-800 border-blue-200',
  'CO': 'bg-purple-100 text-purple-800 border-purple-200',
  'MHC': 'bg-orange-100 text-orange-800 border-orange-200',
  'MOB': 'bg-red-100 text-red-800 border-red-200',
  'INV': 'bg-yellow-100 text-yellow-800 border-yellow-200',
  'STAB': 'bg-teal-100 text-teal-800 border-teal-200',
  'BHRN': 'bg-indigo-100 text-indigo-800 border-indigo-200',
  'ASMT': 'bg-gray-100 text-gray-800 border-gray-200',
};

const TX_STATUS_COLORS: Record<string, string> = {
  'A': 'bg-green-100 text-green-800',
  'O': 'bg-green-100 text-green-800',
  'open': 'bg-green-100 text-green-800',
  'active': 'bg-green-100 text-green-800',
  'C': 'bg-gray-100 text-gray-600',
  'closed': 'bg-gray-100 text-gray-600',
  'D': 'bg-red-100 text-red-700',
  'discharged': 'bg-red-100 text-red-700',
};

export default function ClientsPage() {
  const router = useRouter();
  const [clients, setClients] = useState<ClientProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  function loadClients() {
    setLoading(true);
    setError('');
    fetch('/api/v1/extract?list=true')
      .then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then(data => setClients(data.clients || []))
      .catch(err => setError(`Failed to load clients: ${err.message}`))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadClients();
  }, []);

  const treatmentTypes = Array.from(new Set(clients.map(c => c.treatment_type).filter(Boolean)));
  const statusTypes = Array.from(new Set(clients.map(c => c.client_tx_status).filter(Boolean)));

  const filtered = clients.filter(c => {
    const matchesSearch = !search ||
      c.client_id?.toLowerCase().includes(search.toLowerCase()) ||
      c.last_name?.toLowerCase().includes(search.toLowerCase()) ||
      c.first_name?.toLowerCase().includes(search.toLowerCase()) ||
      c.county_of_residence?.toLowerCase().includes(search.toLowerCase());
    const matchesType = !typeFilter || c.treatment_type === typeFilter;
    const matchesStatus = !statusFilter || c.client_tx_status === statusFilter;
    return matchesSearch && matchesType && matchesStatus;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Users className="w-6 h-6 text-green-600" />
            Client Profiles
            {!loading && (
              <span className="text-sm font-normal text-gray-400 bg-gray-100 px-2.5 py-0.5 rounded-full">
                {filtered.length}{filtered.length !== clients.length ? ` / ${clients.length}` : ''} records
              </span>
            )}
          </h1>
          <p className="text-gray-500 mt-1">All client records in the ROADS system</p>
        </div>
        <button
          onClick={loadClients}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors text-gray-700 disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 mb-6">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search by name, client ID, county..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none"
            />
          </div>
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-gray-400" />
            <select
              value={typeFilter}
              onChange={e => setTypeFilter(e.target.value)}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none"
            >
              <option value="">All Treatment Types</option>
              {treatmentTypes.map(t => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value)}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none"
            >
              <option value="">All Statuses</option>
              {statusTypes.map(s => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          {(search || typeFilter || statusFilter) && (
            <button
              onClick={() => { setSearch(''); setTypeFilter(''); setStatusFilter(''); }}
              className="text-sm text-green-700 hover:text-green-900 font-medium"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-800 p-4 rounded-lg mb-6 text-sm">
          <AlertTriangle className="w-5 h-5 flex-shrink-0" />
          <span>{error}</span>
          <button onClick={loadClients} className="ml-auto text-red-600 hover:text-red-800 font-medium flex items-center gap-1">
            <RefreshCw className="w-3 h-3" /> Retry
          </button>
        </div>
      )}

      {/* Table */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200">
        {loading ? (
          <div className="p-10 text-center text-gray-400">
            <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-3" />
            <p className="text-sm">Loading client profiles...</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-gray-400">
            <User className="w-12 h-12 mx-auto mb-3 opacity-40" />
            <p className="text-sm font-medium">
              {clients.length === 0
                ? 'No client profiles yet'
                : `No clients match your filters`}
            </p>
            {clients.length === 0 && (
              <p className="text-xs mt-1">
                Records arrive via <code className="bg-gray-100 px-1 rounded">POST /api/v1/extract</code> or seed endpoint.
              </p>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-500 text-xs uppercase tracking-wide">
                <tr>
                  <th className="px-4 py-3 text-left">Client ID</th>
                  <th className="px-4 py-3 text-left">Name</th>
                  <th className="px-4 py-3 text-left">DOB</th>
                  <th className="px-4 py-3 text-left">Gender</th>
                  <th className="px-4 py-3 text-left">County</th>
                  <th className="px-4 py-3 text-left">Tx Status</th>
                  <th className="px-4 py-3 text-left">Treatment Type</th>
                  <th className="px-4 py-3 text-right w-10"></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((c, i) => (
                  <tr key={c.id}
                      onClick={() => router.push(`/clients/${c.id}`)}
                      className={`border-t border-gray-50 hover:bg-emerald-50 cursor-pointer transition-colors ${i % 2 === 0 ? 'bg-white' : 'bg-gray-50/30'}`}
                      title="Open patient audit view">
                    <td className="px-4 py-2.5 font-mono text-xs text-green-700">{c.client_id}</td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-full bg-green-100 text-green-700 flex items-center justify-center text-xs font-bold flex-shrink-0">
                          {(c.first_name?.[0] || '') + (c.last_name?.[0] || '')}
                        </div>
                        <span className="font-medium text-gray-900">
                          {c.last_name}, {c.first_name} {c.middle_name || ''}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-gray-600 flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-gray-400" />
                      {c.date_of_birth}
                    </td>
                    <td className="px-4 py-2.5 text-gray-600">{c.gender_identity}</td>
                    <td className="px-4 py-2.5 text-gray-600 flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-gray-400" />
                      {c.county_of_residence}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${
                        TX_STATUS_COLORS[c.client_tx_status?.toLowerCase()] || TX_STATUS_COLORS[c.client_tx_status] || 'bg-gray-100 text-gray-700'
                      }`}>
                        {c.client_tx_status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <span className={`inline-block px-2 py-0.5 rounded border text-xs font-medium ${
                        TX_TYPE_COLORS[c.treatment_type] || 'bg-gray-100 text-gray-700 border-gray-200'
                      }`}>
                        {c.treatment_type}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <ChevronRight className="w-4 h-4 text-gray-400 inline" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
