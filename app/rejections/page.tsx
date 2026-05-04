'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';

interface Rejection {
  id: number;
  batch_id: number;
  batch_number?: string;
  file_type?: string;
  client_profile_id?: number;
  transaction_id: string;
  segment: string;
  field_number: number;
  field_name: string;
  error_code: string;
  error_message: string;
  severity: string;
  submitted_value?: string;
  ai_suggestion?: string;
  fixed: boolean;
  created_at: string;
}

interface PipelineStatus {
  total_clients: number;
  by_status: {
    pending: number;
    submitted: number;
    accepted: number;
    rejected: number;
    fixed: number;
  };
  next_batch_would_contain: number;
  rejections: {
    open_rejections: number;
    resolved_rejections: number;
    clients_with_rejections: number;
  };
}

export default function RejectionsPage() {
  const router = useRouter();
  const [rejections, setRejections] = useState<Rejection[]>([]);
  const [pipelineStatus, setPipelineStatus] = useState<PipelineStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [genResult, setGenResult] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'open' | 'fixed'>('all');

  const loadData = useCallback(async () => {
    try {
      const [rejRes, statusRes] = await Promise.all([
        fetch('/api/rejections').then(r => r.json()),
        fetch('/api/pipeline').then(r => r.json()),
      ]);
      setRejections(rejRes.rejections || []);
      setPipelineStatus(statusRes);
    } catch {
      // silently handle
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const generateCorrections = async () => {
    setGenerating(true);
    setGenResult(null);
    try {
      // Get the first provider's facility_id from the pipeline status
      const res = await fetch('/api/pipeline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ facility_id: 'auto', mode: 'corrections' }),
      });
      const data = await res.json();
      if (data.status === 'no_records') {
        setGenResult('No corrected records ready for resubmission.');
      } else if (data.status === 'success') {
        setGenResult(`Corrections file generated: ${data.file_name} (${data.total_transactions} transactions)`);
        loadData(); // Refresh status
      } else {
        setGenResult(data.error || 'Failed to generate corrections file.');
      }
    } catch {
      setGenResult('Error generating corrections file.');
    } finally {
      setGenerating(false);
    }
  };

  const filteredRejections = rejections.filter(r => {
    if (filter === 'open') return !r.fixed;
    if (filter === 'fixed') return r.fixed;
    return true;
  });

  const fixedCount = pipelineStatus?.by_status?.fixed || 0;
  const rejectedCount = pipelineStatus?.by_status?.rejected || 0;

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-gray-900 mb-2">Rejection Queue</h1>
      <p className="text-gray-600 mb-6">Records rejected by ROADS with errors from results.xml</p>

      {/* Status summary cards */}
      {pipelineStatus && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6">
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
            <div className="text-2xl font-bold text-yellow-700">{rejectedCount}</div>
            <div className="text-sm text-yellow-600">Rejected (awaiting fix)</div>
          </div>
          <div className="bg-green-50 border border-green-200 rounded-lg p-4">
            <div className="text-2xl font-bold text-green-700">{fixedCount}</div>
            <div className="text-sm text-green-600">Fixed (ready to resubmit)</div>
          </div>
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <div className="text-2xl font-bold text-blue-700">{pipelineStatus.by_status?.accepted || 0}</div>
            <div className="text-sm text-blue-600">Accepted by OHA</div>
          </div>
          <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
            <div className="text-2xl font-bold text-gray-700">{pipelineStatus.by_status?.submitted || 0}</div>
            <div className="text-sm text-gray-600">Awaiting results</div>
          </div>
          <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
            <div className="text-2xl font-bold text-purple-700">{pipelineStatus.rejections?.open_rejections || 0}</div>
            <div className="text-sm text-purple-600">Open rejection errors</div>
          </div>
        </div>
      )}

      {/* Actions bar */}
      <div className="flex items-center gap-4 mb-6">
        <div className="flex gap-2">
          <button
            onClick={() => setFilter('all')}
            className={`px-3 py-1.5 rounded text-sm font-medium ${
              filter === 'all' ? 'bg-gray-800 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            All
          </button>
          <button
            onClick={() => setFilter('open')}
            className={`px-3 py-1.5 rounded text-sm font-medium ${
              filter === 'open' ? 'bg-red-700 text-white' : 'bg-red-50 text-red-700 hover:bg-red-100'
            }`}
          >
            Open
          </button>
          <button
            onClick={() => setFilter('fixed')}
            className={`px-3 py-1.5 rounded text-sm font-medium ${
              filter === 'fixed' ? 'bg-green-700 text-white' : 'bg-green-50 text-green-700 hover:bg-green-100'
            }`}
          >
            Fixed
          </button>
        </div>

        <div className="flex-1" />

        {fixedCount > 0 && (
          <button
            onClick={generateCorrections}
            disabled={generating}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {generating ? 'Generating...' : `Generate Corrections File (${fixedCount} records)`}
          </button>
        )}
      </div>

      {genResult && (
        <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-lg text-sm text-blue-800">
          {genResult}
        </div>
      )}

      {/* Rejections table */}
      <div className="bg-white rounded-lg shadow">
        {loading ? (
          <div className="p-6 text-center text-gray-500">Loading...</div>
        ) : filteredRejections.length === 0 ? (
          <div className="p-6 text-center text-gray-500">
            {filter === 'all'
              ? 'No rejections. Records will appear here after processing results.xml from OHA.'
              : filter === 'open'
                ? 'No open rejections. All errors have been resolved.'
                : 'No fixed rejections yet.'}
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-2 text-left">Batch</th>
                <th className="px-4 py-2 text-left">Transaction</th>
                <th className="px-4 py-2 text-left">Segment</th>
                <th className="px-4 py-2 text-left">Field</th>
                <th className="px-4 py-2 text-left">Error</th>
                <th className="px-4 py-2 text-left">Value</th>
                <th className="px-4 py-2 text-left">Status</th>
                <th className="px-4 py-2 text-left">Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredRejections.map(r => (
                <tr key={r.id} className="border-t">
                  <td className="px-4 py-2">{r.batch_number || r.batch_id}</td>
                  <td className="px-4 py-2 font-mono text-xs">{r.transaction_id}</td>
                  <td className="px-4 py-2">{r.segment || '-'}</td>
                  <td className="px-4 py-2">{r.field_name ? `${r.field_name}${r.field_number ? ` (#${r.field_number})` : ''}` : '-'}</td>
                  <td className="px-4 py-2 text-red-700">{r.error_message}</td>
                  <td className="px-4 py-2 font-mono text-xs">{r.submitted_value || '-'}</td>
                  <td className="px-4 py-2">
                    {r.fixed ? (
                      <span className="bg-green-100 text-green-800 px-2 py-0.5 rounded text-xs">Fixed</span>
                    ) : (
                      <span className="bg-red-100 text-red-800 px-2 py-0.5 rounded text-xs">Open</span>
                    )}
                  </td>
                  <td className="px-4 py-2">
                    {!r.fixed && r.client_profile_id && (
                      <button
                        onClick={() => {
                          // Collect all error field names for this client_profile_id
                          const clientErrors = rejections
                            .filter(rej => rej.client_profile_id === r.client_profile_id && !rej.fixed)
                            .map(rej => rej.field_name)
                            .filter(Boolean);
                          const uniqueErrors = Array.from(new Set(clientErrors));
                          const params = new URLSearchParams({
                            fix: String(r.client_profile_id),
                            errors: uniqueErrors.join(','),
                          });
                          router.push(`/advancedmd-sim?${params.toString()}`);
                        }}
                        className="px-3 py-1 rounded text-xs font-semibold text-white hover:opacity-90 transition-opacity whitespace-nowrap"
                        style={{ backgroundColor: '#fc6719' }}
                      >
                        Fix in AdvancedMD
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
