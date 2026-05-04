'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertOctagon,
  Database,
  ShieldOff,
  CheckCircle2,
  Wrench,
  Loader2,
  Filter,
  Users,
} from 'lucide-react';

interface IntakeError {
  id: number;
  client_profile_id: number | null;
  client_id: string | null;
  last_name: string | null;
  first_name: string | null;
  facility_id: string | null;
  segment: string | null;
  field_name: string | null;
  error_message: string;
  source: 'validation' | 'storage' | 'auth' | 'identity';
  resolved: boolean;
  resolved_at: string | null;
  created_at: string;
}

interface Counts {
  open_count: number;
  resolved_count: number;
  storage_errors: number;
  validation_errors: number;
}

export default function IntakeErrorsPage() {
  const router = useRouter();
  const [errors, setErrors] = useState<IntakeError[]>([]);
  const [counts, setCounts] = useState<Counts>({ open_count: 0, resolved_count: 0, storage_errors: 0, validation_errors: 0 });
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'open' | 'all' | 'resolved'>('open');
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const includeResolved = filter !== 'open';
      const res = await fetch(`/api/intake-errors?include_resolved=${includeResolved}`);
      const data = await res.json();
      let rows: IntakeError[] = data.errors || [];
      if (filter === 'resolved') rows = rows.filter(e => e.resolved);
      setErrors(rows);
      setCounts(data.counts || { open_count: 0, resolved_count: 0, storage_errors: 0, validation_errors: 0 });
    } catch {
      // silently fail
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => { load(); }, [load]);

  async function markResolved(id: number) {
    setBusyId(id);
    try {
      await fetch('/api/intake-errors', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: [id] }),
      });
      await load();
    } finally {
      setBusyId(null);
    }
  }

  function fixInAdvancedMD(err: IntakeError) {
    if (!err.client_profile_id) return;
    const params = new URLSearchParams({
      fix: String(err.client_profile_id),
      errors: err.field_name || '',
    });
    router.push(`/advancedmd-sim?${params.toString()}`);
  }

  const sourceIcon = (s: string) => {
    if (s === 'storage') return <Database className="w-3 h-3 text-amber-700" />;
    if (s === 'auth') return <ShieldOff className="w-3 h-3 text-red-700" />;
    if (s === 'identity') return <Users className="w-3 h-3 text-purple-700" />;
    return <AlertOctagon className="w-3 h-3 text-orange-700" />;
  };

  const sourceLabel = (s: string) => {
    if (s === 'storage') return 'Storage';
    if (s === 'auth') return 'Auth';
    if (s === 'identity') return 'Identity';
    return 'Validation';
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-gray-900 mb-2 flex items-center gap-2">
            <AlertOctagon className="w-6 h-6 text-orange-600" />
            Intake Errors
          </h1>
          <p className="text-sm text-gray-600">
            Records caught at the Pryzma boundary <strong>before</strong> submission to ROADS.
            Distinct from <a href="/rejections" className="text-green-700 underline">OHA rejections</a> —
            those land after a STATUS file is sent. These never reach OHA.
          </p>
        </div>

        {/* Tiles */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
          <div className="bg-white rounded-lg border border-gray-200 p-4">
            <div className="text-3xl font-bold text-orange-700">{counts.open_count}</div>
            <div className="text-xs text-gray-600 uppercase tracking-wider">Open</div>
          </div>
          <div className="bg-white rounded-lg border border-gray-200 p-4">
            <div className="text-3xl font-bold text-amber-700">{counts.storage_errors}</div>
            <div className="text-xs text-gray-600 uppercase tracking-wider flex items-center gap-1"><Database className="w-3 h-3" /> Storage</div>
          </div>
          <div className="bg-white rounded-lg border border-gray-200 p-4">
            <div className="text-3xl font-bold text-red-700">{counts.validation_errors}</div>
            <div className="text-xs text-gray-600 uppercase tracking-wider flex items-center gap-1"><AlertOctagon className="w-3 h-3" /> Validation</div>
          </div>
          <div className="bg-white rounded-lg border border-gray-200 p-4">
            <div className="text-3xl font-bold text-green-700">{counts.resolved_count}</div>
            <div className="text-xs text-gray-600 uppercase tracking-wider flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> Resolved</div>
          </div>
        </div>

        {/* Filter */}
        <div className="flex items-center gap-2 mb-3">
          <Filter className="w-4 h-4 text-gray-500" />
          {(['open', 'all', 'resolved'] as const).map(f => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-3 py-1 rounded text-xs font-medium capitalize ${
                filter === f ? 'bg-green-700 text-white' : 'bg-white border border-gray-300 text-gray-700 hover:bg-gray-50'
              }`}
            >
              {f}
            </button>
          ))}
        </div>

        {/* Table */}
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-gray-500"><Loader2 className="w-5 h-5 animate-spin inline mr-2" /> Loading...</div>
          ) : errors.length === 0 ? (
            <div className="p-8 text-center text-gray-500">
              <CheckCircle2 className="w-8 h-8 text-green-500 mx-auto mb-2" />
              No {filter !== 'all' ? filter : ''} intake errors. EHR data has been clean.
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr className="text-left text-xs text-gray-500 uppercase tracking-wider">
                  <th className="px-4 py-2 w-32">When</th>
                  <th className="px-4 py-2 w-24">Source</th>
                  <th className="px-4 py-2 w-32">Client</th>
                  <th className="px-4 py-2 w-20">Segment</th>
                  <th className="px-4 py-2">Error</th>
                  <th className="px-4 py-2 w-24">Status</th>
                  <th className="px-4 py-2 w-44">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {errors.map(e => (
                  <tr key={e.id} className={e.resolved ? 'bg-gray-50/50 text-gray-500' : ''}>
                    <td className="px-4 py-2 text-xs font-mono">{new Date(e.created_at).toLocaleString()}</td>
                    <td className="px-4 py-2">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gray-100 text-xs font-medium">
                        {sourceIcon(e.source)} {sourceLabel(e.source)}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-xs">
                      {e.client_id ? (
                        <>
                          <div className="font-mono">{e.client_id}</div>
                          {e.last_name && <div className="text-gray-500">{e.last_name}, {e.first_name}</div>}
                        </>
                      ) : <span className="text-gray-400">—</span>}
                    </td>
                    <td className="px-4 py-2 font-mono text-xs">{e.segment || '—'}</td>
                    <td className="px-4 py-2 text-xs text-gray-700">{e.error_message}</td>
                    <td className="px-4 py-2">
                      {e.resolved ? (
                        <span className="bg-green-100 text-green-800 px-2 py-0.5 rounded text-xs">Resolved</span>
                      ) : (
                        <span className="bg-orange-100 text-orange-800 px-2 py-0.5 rounded text-xs">Open</span>
                      )}
                    </td>
                    <td className="px-4 py-2">
                      {!e.resolved && (
                        <div className="flex items-center gap-1.5">
                          {e.client_profile_id && (
                            <button
                              onClick={() => fixInAdvancedMD(e)}
                              className="px-2 py-1 rounded text-xs font-semibold text-white hover:opacity-90 flex items-center gap-1"
                              style={{ backgroundColor: '#fc6719' }}
                            >
                              <Wrench className="w-3 h-3" />
                              Fix
                            </button>
                          )}
                          <button
                            onClick={() => markResolved(e.id)}
                            disabled={busyId === e.id}
                            className="px-2 py-1 rounded text-xs font-medium bg-gray-100 hover:bg-gray-200 text-gray-700 disabled:opacity-50"
                          >
                            {busyId === e.id ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Dismiss'}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
