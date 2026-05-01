'use client';

/* ADT Pre-flight Dashboard — /preflight/adt
 *
 * PIPELINE ROLE: ERROR FIX step (ADT HL7 path only).
 *
 * Pre-Flight is where data quality staff identify and correct errors
 * BEFORE records enter the submission pipeline. It is NOT a gatekeeper
 * — that role belongs to the Pending page.
 *
 * Core responsibilities:
 *  1. Run validation (dry run) against DBHDS agency rules without submitting
 *  2. Surface errors with severity (FATAL blocks submission, WARNING
 *     flags for review) and show exactly which fields need correction
 *  3. Generate downloadable fix files (XLSX/CSV) so staff can track
 *     what needs correcting in their EHR (NextGen)
 *  4. Provide a "Fix" action per record to mark corrections applied
 *  5. Provide "Retry Failed" to re-validate previously failed records
 *     and verify that corrections in the EHR have cleared the errors
 *  6. Track preflight batch history — trend of error counts over time
 *     so staff can see whether data quality is improving
 *  7. Surface State NAK errors (DBHDS rejections) alongside preflight
 *     errors so all ADT error sources appear in one place
 *
 * ADT mode: Validates patient demographics, visit data, ZAA segment
 *   fields against DBHDS rules. Fix files contain HL7 field references.
 *
 * Compare with Pending (/pending): Pending is the GATEKEEPER — it
 * holds validated records and controls WHEN they are released for
 * submission (scheduled or manual). Pre-Flight is the ERROR FIX step
 * that happens BEFORE records ever reach Pending.
 */

import { useState, useEffect, useCallback } from 'react';
import PageHeader from '@/components/PageHeader';
import Button from '@/components/ui/Button';
import InteractionModal from '@/components/ui/InteractionModal';
import { ShieldCheckIcon } from '@heroicons/react/24/outline';
import { useRole } from '@/lib/role-context';

interface PreflightBatch {
  id: number;
  preflight_id: string;
  status: string;
  total_records: number;
  valid_records: number;
  error_records: number;
  fix_file_path: string | null;
  fix_file_generated_at: string | null;
  notifications_sent: boolean;
  scheduled_submission_time: string;
  created_at: string;
  completed_at: string | null;
}

interface PreflightError {
  id: number;
  patient_id: number;
  visit_id: number;
  error_code: string;
  error_field: string;
  error_segment: string;
  error_message: string;
  original_value: string | null;
  valid_values_json: string;
  fixed_value: string | null;
  fixed_at: string | null;
  fixed_by: string | null;
  status: string;
  priority: number;
  consumer_id: string;
  first_name: string;
  last_name: string;
  visit_number: string;
  message_type?: string;  // A01, A03, A05, A08
  created_at?: string;
  days_old?: number;
  error_source?: string; // 'preflight' or 'state_nak'
  fix_hint?: string; // For NAK errors
}

interface PreflightData {
  batch: PreflightBatch | null;
  errors: PreflightError[];
  notifications: Array<{
    id: number;
    notification_type: string;
    status: string;
    sent_at: string | null;
    error_message: string | null;
  }>;
  progress: {
    total: number;
    fixed: number;
    pending: number;
    fatalPending: number;
    percentFixed: number;
  };
  recentBatches?: PreflightBatch[];
  summary?: {
    total_batches: number;
    total_records: number;
    total_valid: number;
    total_errors: number;
  };
  pendingErrorCount?: number;
}

const PREFLIGHT_API_BASE = '/api/adt/preflight';

export default function AdtPreflightDashboard() {
  const { customerId } = useRole();
  const [data, setData] = useState<PreflightData | null>(null);
  const [selectedBatchId, setSelectedBatchId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [timeRemaining, setTimeRemaining] = useState<string>('');
  const [fixingErrors, setFixingErrors] = useState<Set<number>>(new Set());
  const [activeTab, setActiveTab] = useState<'preflight' | 'state_nak'>('preflight');
  const [stateNakErrors, setStateNakErrors] = useState<PreflightError[]>([]);

  // Fix modal state
  const [fixModalOpen, setFixModalOpen] = useState(false);
  const [fixModalErrorId, setFixModalErrorId] = useState<number | null>(null);
  const [fixModalValue, setFixModalValue] = useState('');
  const [fixModalOriginal, setFixModalOriginal] = useState('');
  const [fixModalField, setFixModalField] = useState('');

  const openFixModal = (errId: number, originalValue: string | null, fieldName: string) => {
    setFixModalErrorId(errId);
    setFixModalValue(originalValue || '');
    setFixModalOriginal(originalValue || '(empty)');
    setFixModalField(fieldName);
    setFixModalOpen(true);
  };

  const closeFixModal = () => {
    setFixModalOpen(false);
    setFixModalErrorId(null);
    setFixModalValue('');
    setFixModalOriginal('');
    setFixModalField('');
  };

  const confirmFix = () => {
    if (fixModalErrorId !== null && fixModalValue) {
      handleMarkFixed(fixModalErrorId, fixModalValue);
      closeFixModal();
    }
  };

  const fetchData = useCallback(async () => {
    try {
      const customerParam = customerId ? `&customer_id=${customerId}` : '';
      const url = selectedBatchId
        ? `${PREFLIGHT_API_BASE}?id=${selectedBatchId}&error_source=preflight${customerParam}`
        : `${PREFLIGHT_API_BASE}?error_source=preflight${customerParam}`;

      const response = await fetch(url);
      if (!response.ok) throw new Error('Failed to fetch preflight data');

      const result = await response.json();
      setData(result);
      setError(null);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  }, [selectedBatchId, customerId]);

  const fetchStateNakErrors = useCallback(async () => {
    try {
      const response = await fetch('/api/rejections?error_source=state_nak');
      if (!response.ok) throw new Error('Failed to fetch state NAK errors');

      const result = await response.json();
      setStateNakErrors(result.errors || []);
    } catch (err) {
      console.error('Failed to fetch state NAK errors:', err);
    }
  }, []);

  useEffect(() => {
    fetchData();
    fetchStateNakErrors();
    const interval = setInterval(() => {
      fetchData();
      fetchStateNakErrors();
    }, 30000); // Refresh every 30 seconds
    return () => clearInterval(interval);
  }, [fetchData, fetchStateNakErrors]);

  // Update countdown timer
  useEffect(() => {
    if (!data?.batch?.scheduled_submission_time) return;

    const updateTimer = () => {
      const now = new Date();
      const submission = new Date(data.batch!.scheduled_submission_time);
      const diff = submission.getTime() - now.getTime();

      if (diff <= 0) {
        setTimeRemaining('Submission time passed');
        return;
      }

      const hours = Math.floor(diff / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      setTimeRemaining(`${hours}h ${minutes}m remaining`);
    };

    updateTimer();
    const interval = setInterval(updateTimer, 60000);
    return () => clearInterval(interval);
  }, [data?.batch?.scheduled_submission_time]);

  const handleRunPreflight = async () => {
    setLoading(true);
    try {
      const response = await fetch(PREFLIGHT_API_BASE, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ generateFile: true, sendNotifications: true }),
      });

      if (!response.ok) throw new Error('Failed to run preflight');

      const result = await response.json();
      setSelectedBatchId(result.preflightId);
      await fetchData();
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  };

  const handleMarkFixed = async (errorId: number, fixedValue: string) => {
    setFixingErrors(prev => new Set(prev).add(errorId));
    try {
      const response = await fetch(PREFLIGHT_API_BASE, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          errorIds: [errorId],
          fixedValue,
          fixedBy: 'dashboard',
        }),
      });

      if (!response.ok) throw new Error('Failed to mark as fixed');

      await fetchData();
    } catch (err) {
      setError(String(err));
    } finally {
      setFixingErrors(prev => {
        const next = new Set(prev);
        next.delete(errorId);
        return next;
      });
    }
  };

  const handleRetryNotifications = async () => {
    if (!data?.batch?.preflight_id) return;

    try {
      const response = await fetch('/api/pipeline/notify', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ preflightId: data.batch.preflight_id }),
      });

      if (!response.ok) throw new Error('Failed to retry notifications');

      await fetchData();
    } catch (err) {
      setError(String(err));
    }
  };

  if (loading && !data) {
    return (
      <div className="min-h-screen bg-gray-50 p-8">
        <div className="max-w-7xl mx-auto">
          <div className="animate-pulse">
            <div className="h-8 bg-gray-200 rounded w-1/4 mb-4"></div>
            <div className="h-64 bg-gray-200 rounded"></div>
          </div>
        </div>
      </div>
    );
  }

  const batch = data?.batch;
  const errors = data?.errors || [];
  const progress = data?.progress;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const fatalErrors = errors.filter((e: any) => e.priority === 1 && e.status === 'pending');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const warnings = errors.filter((e: any) => e.priority > 1 && e.status === 'pending');
  const fixedErrors = errors.filter(e => e.status === 'fixed');

  // State NAK error stats
  const pendingStateNakErrors = stateNakErrors.filter(e => e.status === 'pending');
  const totalPendingErrors = errors.filter(e => e.status === 'pending').length + pendingStateNakErrors.length;

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <PageHeader
            title="ADT Pre-flight"
            subtitle="DBHDS validation | 11am validation | 3pm submission"
            icon={<ShieldCheckIcon className="w-7 h-7" />}
            accentColor="#4f46e5"
            actions={
              <button
                onClick={handleRunPreflight}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium bg-primary text-white rounded hover:bg-primary-hover disabled:opacity-50 transition-colors"
              >
                {loading ? 'Running...' : 'Run Pre-flight Now'}
              </button>
            }
          />
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded-lg mb-6">
            {error}
          </div>
        )}

        {/* Summary Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg shadow-lg p-6 border border-blue-200">
            <div className="text-sm font-semibold text-blue-700 mb-1">Pre-flight Errors</div>
            <div className="text-3xl font-bold text-blue-900">
              {errors.filter(e => e.status === 'pending').length}
            </div>
            <div className="flex gap-3 mt-2 text-sm font-medium">
              <span className="text-red-600">{fatalErrors.length} fatal</span>
              <span className="text-yellow-600">{warnings.length} warnings</span>
            </div>
          </div>

          <div className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-lg shadow-lg p-6 border border-purple-200">
            <div className="text-sm font-semibold text-purple-700 mb-1">State NAK Errors</div>
            <div className="text-3xl font-bold text-purple-900">
              {pendingStateNakErrors.length}
            </div>
            <div className="text-sm text-purple-700 mt-2">
              From DBHDS rejections
            </div>
          </div>

          <div className="bg-gradient-to-br from-orange-50 to-orange-100 rounded-lg shadow-lg p-6 border border-orange-200">
            <div className="text-sm font-semibold text-orange-700 mb-1">Total Pending Fixes</div>
            <div className="text-3xl font-bold text-orange-900">
              {totalPendingErrors}
            </div>
            <div className="text-sm text-orange-700 mt-2">
              Across all error sources
            </div>
          </div>
        </div>

        {/* Summary Cards */}
        {batch ? (
          <>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
              <div className="bg-white rounded-lg shadow p-6">
                <div className="text-sm font-semibold text-gray-700 mb-1">Pre-flight ID</div>
                <div className="text-lg font-bold text-gray-900">{batch.preflight_id}</div>
                <div className="text-sm text-gray-700 mt-2">
                  {new Date(batch.created_at).toLocaleString()}
                </div>
              </div>

              <div className="bg-white rounded-lg shadow p-6">
                <div className="text-sm font-semibold text-gray-700 mb-1">Submission Deadline</div>
                <div className="text-lg font-bold text-orange-600">{timeRemaining}</div>
                <div className="text-sm text-gray-700 mt-2">
                  {batch.scheduled_submission_time ? new Date(batch.scheduled_submission_time).toLocaleTimeString() : '—'}
                </div>
              </div>

              <div className="bg-white rounded-lg shadow p-6">
                <div className="text-sm font-semibold text-gray-700 mb-1">Total Records</div>
                <div className="text-3xl font-bold text-gray-900">{batch.total_records}</div>
                <div className="flex gap-4 mt-2 text-sm font-medium">
                  <span className="text-green-600">{batch.valid_records} valid</span>
                  <span className="text-red-600">{batch.error_records} errors</span>
                </div>
              </div>

              <div className="bg-white rounded-lg shadow p-6">
                <div className="text-sm font-semibold text-gray-700 mb-1">Fix Progress</div>
                <div className="text-3xl font-bold text-blue-600">{progress?.percentFixed || 0}%</div>
                <div className="w-full bg-gray-200 rounded-full h-2 mt-3">
                  <div
                    className="bg-blue-600 h-2 rounded-full transition-all"
                    style={{ width: `${progress?.percentFixed || 0}%` }}
                  ></div>
                </div>
              </div>
            </div>

            {/* Status Banner */}
            {fatalErrors.length > 0 ? (
              <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="text-2xl">&#9888;</span>
                  <div>
                    <div className="font-semibold text-red-800">
                      {fatalErrors.length} fatal error{fatalErrors.length !== 1 ? 's' : ''} require attention
                    </div>
                    <div className="text-sm text-red-700">
                      Records with unfixed fatal errors will NOT be submitted today
                    </div>
                  </div>
                </div>
                {batch.fix_file_path && (
                  <a
                    href={`/api/pipeline/fix-file?id=${batch.preflight_id}`}
                    className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
                  >
                    Download Fix File
                  </a>
                )}
              </div>
            ) : (
              <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-6 flex items-center gap-3">
                <span className="text-2xl">&#10003;</span>
                <div>
                  <div className="font-semibold text-green-800">All records ready for submission</div>
                  <div className="text-sm text-green-700">
                    {batch.valid_records} records will be submitted at 3pm
                  </div>
                </div>
              </div>
            )}

            {/* Notification Status */}
            <div className="bg-white rounded-lg shadow mb-8">
              <div className="px-6 py-4 border-b border-gray-200 flex justify-between items-center">
                <h2 className="text-lg font-semibold text-gray-900">Notification Status</h2>
                <button
                  onClick={handleRetryNotifications}
                  className="text-sm text-blue-600 hover:text-blue-800"
                >
                  Retry Failed
                </button>
              </div>
              <div className="p-6">
                <div className="grid grid-cols-3 gap-4">
                  {['email', 'sftp', 'api_push'].map(type => {
                    const notification = data?.notifications?.find(n => n.notification_type === type);
                    const status = notification?.status || 'pending';
                    // Use full Tailwind class names for JIT compiler
                    const statusBgClass = status === 'sent' ? 'bg-green-500' : status === 'failed' ? 'bg-red-500' : 'bg-yellow-500';

                    return (
                      <div key={type} className="flex items-center gap-3">
                        <div className={`w-3 h-3 rounded-full ${statusBgClass}`}></div>
                        <div>
                          <div className="font-semibold text-gray-900 capitalize">
                            {type.replace('_', ' ')}
                          </div>
                          <div className="text-sm text-gray-700">
                            {status === 'sent' && notification?.sent_at
                              ? new Date(notification.sent_at).toLocaleTimeString()
                              : status}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Tabs */}
            <div className="bg-white rounded-lg shadow mb-8">
              <div className="border-b border-gray-200">
                <div className="flex">
                  <button
                    onClick={() => setActiveTab('preflight')}
                    className={`px-6 py-4 font-semibold text-sm transition-colors relative ${
                      activeTab === 'preflight'
                        ? 'text-blue-600 border-b-2 border-blue-600'
                        : 'text-gray-600 hover:text-gray-800'
                    }`}
                  >
                    Pre-flight Errors
                    {errors.filter(e => e.status === 'pending').length > 0 && (
                      <span className="ml-2 px-2 py-1 text-xs font-bold rounded-full bg-blue-100 text-blue-800">
                        {errors.filter(e => e.status === 'pending').length}
                      </span>
                    )}
                  </button>
                  <button
                    onClick={() => setActiveTab('state_nak')}
                    className={`px-6 py-4 font-semibold text-sm transition-colors relative ${
                      activeTab === 'state_nak'
                        ? 'text-purple-600 border-b-2 border-purple-600'
                        : 'text-gray-600 hover:text-gray-800'
                    }`}
                  >
                    State Rejections (NAK)
                    {pendingStateNakErrors.length > 0 && (
                      <span className="ml-2 px-2 py-1 text-xs font-bold rounded-full bg-purple-100 text-purple-800">
                        {pendingStateNakErrors.length}
                      </span>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Pre-flight Errors Tab */}
            {activeTab === 'preflight' && errors.length > 0 && (
              <div className="bg-white rounded-lg shadow">
                <div className="px-6 py-4 border-b border-gray-200 bg-blue-50">
                  <h2 className="text-lg font-semibold text-blue-900">
                    Pre-flight Validation Errors
                  </h2>
                  <div className="flex gap-4 mt-2 text-sm">
                    <span className="text-red-600">{fatalErrors.length} fatal</span>
                    <span className="text-yellow-600">{warnings.length} warnings</span>
                    <span className="text-green-600">{fixedErrors.length} fixed</span>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-gray-100">
                      <tr>
                        <th className="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase">Priority</th>
                        <th className="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase">Age</th>
                        <th className="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase">Type</th>
                        <th className="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase">Patient</th>
                        <th className="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase">Visit</th>
                        <th className="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase">Field</th>
                        <th className="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase">Current Value</th>
                        <th className="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase">Error</th>
                        <th className="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase">Status</th>
                        <th className="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                      {errors.slice(0, 50).map((err: any) => (
                        <tr key={err.id} className={err.status === 'fixed' ? 'bg-green-50' : ''}>
                          <td className="px-4 py-3">
                            <span className={`px-2 py-1 text-xs font-medium rounded ${
                              err.priority === 1 ? 'bg-red-100 text-red-800' : 'bg-yellow-100 text-yellow-800'
                            }`}>
                              {err.priority === 1 ? 'FATAL' : 'WARNING'}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            {(() => {
                              const daysOld = err.days_old || 0;
                              if (daysOld < 1) return <span className="px-2 py-1 text-xs font-medium rounded bg-green-100 text-green-800">NEW</span>;
                              if (daysOld <= 3) return <span className="px-2 py-1 text-xs font-medium rounded bg-blue-100 text-blue-800">{daysOld}d</span>;
                              if (daysOld <= 7) return <span className="px-2 py-1 text-xs font-medium rounded bg-yellow-100 text-yellow-800">{daysOld}d</span>;
                              if (daysOld <= 14) return <span className="px-2 py-1 text-xs font-medium rounded bg-orange-100 text-orange-800">{daysOld}d</span>;
                              return <span className="px-2 py-1 text-xs font-medium rounded bg-red-100 text-red-800">{daysOld}d STALE</span>;
                            })()}
                          </td>
                          <td className="px-4 py-3">
                            <span className={`px-2 py-1 text-xs font-bold rounded ${
                              err.message_type === 'A01' ? 'bg-blue-100 text-blue-800' :
                              err.message_type === 'A03' ? 'bg-purple-100 text-purple-800' :
                              err.message_type === 'A05' ? 'bg-teal-100 text-teal-800' :
                              err.message_type === 'A08' ? 'bg-indigo-100 text-indigo-800' :
                              'bg-gray-100 text-gray-800'
                            }`}>
                              {err.message_type || 'A01'}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-gray-900">{err.consumer_id}</div>
                            <div className="text-sm text-gray-700">{err.last_name}, {err.first_name}</div>
                          </td>
                          <td className="px-4 py-3 text-sm text-gray-900">{err.visit_number}</td>
                          <td className="px-4 py-3">
                            <div className="font-mono text-sm text-gray-900">{err.error_field}</div>
                            <div className="text-xs text-gray-700">{err.error_segment}</div>
                          </td>
                          <td className="px-4 py-3 text-sm font-mono text-gray-900">
                            {err.original_value || '(empty)'}
                          </td>
                          <td className="px-4 py-3 text-sm text-gray-800 max-w-xs truncate" title={err.error_message}>
                            {err.error_message}
                          </td>
                          <td className="px-4 py-3">
                            <span className={`px-2 py-1 text-xs font-medium rounded ${
                              err.status === 'fixed' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'
                            }`}>
                              {err.status}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            {err.status !== 'fixed' && (
                              <Button
                                variant="primary"
                                size="sm"
                                onClick={() => openFixModal(err.id, err.original_value, err.error_field)}
                                loading={fixingErrors.has(err.id)}
                              >
                                Fix
                              </Button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {errors.length > 50 && (
                  <div className="px-6 py-4 border-t border-gray-200 text-sm text-gray-700">
                    Showing 50 of {errors.length} errors.{' '}
                    <a
                      href={`/api/pipeline/fix-file?id=${batch.preflight_id}`}
                      className="text-blue-600 hover:text-blue-800 font-medium"
                    >
                      Download full fix file
                    </a>
                  </div>
                )}
              </div>
            )}

            {/* State NAK Errors Tab */}
            {activeTab === 'state_nak' && (
              <div className="bg-white rounded-lg shadow">
                <div className="px-6 py-4 border-b border-gray-200 bg-purple-50">
                  <h2 className="text-lg font-semibold text-purple-900">State Rejections (NAK Errors from DBHDS)</h2>
                  <div className="flex gap-4 mt-2 text-sm">
                    <span className="text-purple-600">{pendingStateNakErrors.length} pending</span>
                    <span className="text-green-600">
                      {stateNakErrors.filter(e => e.status === 'fixed').length} fixed
                    </span>
                  </div>
                </div>
                {stateNakErrors.length > 0 ? (
                  <>
                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead className="bg-gray-100">
                          <tr>
                            <th className="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase">Age</th>
                            <th className="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase">DBHDS Code</th>
                            <th className="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase">Patient</th>
                            <th className="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase">Visit</th>
                            <th className="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase">Field/Segment</th>
                            <th className="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase">Current Value</th>
                            <th className="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase">Error Message</th>
                            <th className="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase">Fix Hint</th>
                            <th className="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase">Status</th>
                            <th className="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200">
                          {stateNakErrors.slice(0, 50).map(err => (
                            <tr key={err.id} className={err.status === 'fixed' ? 'bg-green-50' : 'bg-purple-50/30'}>
                              <td className="px-4 py-3">
                                {(() => {
                                  const daysOld = err.days_old || 0;
                                  if (daysOld < 1) return <span className="px-2 py-1 text-xs font-medium rounded bg-green-100 text-green-800">NEW</span>;
                                  if (daysOld <= 3) return <span className="px-2 py-1 text-xs font-medium rounded bg-blue-100 text-blue-800">{daysOld}d</span>;
                                  if (daysOld <= 7) return <span className="px-2 py-1 text-xs font-medium rounded bg-yellow-100 text-yellow-800">{daysOld}d</span>;
                                  if (daysOld <= 14) return <span className="px-2 py-1 text-xs font-medium rounded bg-orange-100 text-orange-800">{daysOld}d</span>;
                                  return <span className="px-2 py-1 text-xs font-medium rounded bg-red-100 text-red-800">{daysOld}d CRITICAL</span>;
                                })()}
                              </td>
                              <td className="px-4 py-3">
                                <span className="px-2 py-1 text-xs font-bold rounded bg-purple-100 text-purple-800 font-mono">
                                  {err.error_code}
                                </span>
                              </td>
                              <td className="px-4 py-3">
                                <div className="font-semibold text-gray-900">{err.consumer_id}</div>
                                <div className="text-sm text-gray-700">
                                  {err.last_name}, {err.first_name}
                                </div>
                              </td>
                              <td className="px-4 py-3 text-sm text-gray-900">{err.visit_number}</td>
                              <td className="px-4 py-3">
                                <div className="font-mono text-sm text-gray-900">{err.error_field}</div>
                                <div className="text-xs text-gray-700">{err.error_segment}</div>
                              </td>
                              <td className="px-4 py-3 text-sm font-mono text-gray-900">
                                {err.original_value || '(empty)'}
                              </td>
                              <td className="px-4 py-3 text-sm text-gray-800 max-w-xs truncate" title={err.error_message}>
                                {err.error_message}
                              </td>
                              <td className="px-4 py-3">
                                {err.fix_hint ? (
                                  <div className="text-xs text-blue-700 bg-blue-50 p-2 rounded border border-blue-200">
                                    {err.fix_hint}
                                  </div>
                                ) : (
                                  <span className="text-xs text-gray-700">No hint available</span>
                                )}
                              </td>
                              <td className="px-4 py-3">
                                <span className={`px-2 py-1 text-xs font-medium rounded ${
                                  err.status === 'fixed'
                                    ? 'bg-green-100 text-green-800'
                                    : 'bg-purple-100 text-purple-800'
                                }`}>
                                  {err.status}
                                </span>
                              </td>
                              <td className="px-4 py-3">
                                {err.status !== 'fixed' && (
                                  <Button
                                    variant="primary"
                                    size="sm"
                                    onClick={() => openFixModal(err.id, err.original_value, err.error_field)}
                                    loading={fixingErrors.has(err.id)}
                                  >
                                    Fix
                                  </Button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {stateNakErrors.length > 50 && (
                      <div className="px-6 py-4 border-t border-gray-200 text-sm text-gray-700">
                        Showing 50 of {stateNakErrors.length} state NAK errors.
                      </div>
                    )}
                  </>
                ) : (
                  <div className="px-6 py-12 text-center text-gray-700">
                    <div className="text-4xl mb-4">&#10003;</div>
                    <div className="text-lg font-semibold text-green-800">No state rejections found</div>
                    <div className="text-sm text-gray-600 mt-2">
                      All submissions have been accepted by DBHDS
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        ) : (
          /* No batch selected — show recent batches and state NAK errors */
          <>
            {/* Tabs — shown even without a selected batch */}
            <div className="bg-white rounded-lg shadow mb-8">
              <div className="border-b border-gray-200">
                <div className="flex">
                  <button
                    onClick={() => setActiveTab('preflight')}
                    className={`px-6 py-4 font-semibold text-sm transition-colors relative ${
                      activeTab === 'preflight'
                        ? 'text-blue-600 border-b-2 border-blue-600'
                        : 'text-gray-600 hover:text-gray-800'
                    }`}
                  >
                    Recent Pre-flight Batches
                  </button>
                  <button
                    onClick={() => setActiveTab('state_nak')}
                    className={`px-6 py-4 font-semibold text-sm transition-colors relative ${
                      activeTab === 'state_nak'
                        ? 'text-purple-600 border-b-2 border-purple-600'
                        : 'text-gray-600 hover:text-gray-800'
                    }`}
                  >
                    State Rejections (NAK)
                    {pendingStateNakErrors.length > 0 && (
                      <span className="ml-2 px-2 py-1 text-xs font-bold rounded-full bg-purple-100 text-purple-800">
                        {pendingStateNakErrors.length}
                      </span>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {activeTab === 'preflight' ? (
              <div className="bg-white rounded-lg shadow">
                <div className="px-6 py-4 border-b border-gray-200">
                  <h2 className="text-lg font-semibold text-gray-900">Recent Pre-flight Batches</h2>
                </div>
                {data?.recentBatches && data.recentBatches.length > 0 ? (
                  <div className="divide-y divide-gray-200">
                    {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                    {data.recentBatches.map((b: any) => (
                      <div
                        key={b.id}
                        className="px-6 py-4 hover:bg-gray-50 cursor-pointer"
                        onClick={() => setSelectedBatchId(b.preflight_id)}
                      >
                        <div className="flex justify-between items-center">
                          <div>
                            <div className="font-semibold text-gray-900">{b.preflight_id}</div>
                            <div className="text-sm text-gray-700">
                              {new Date(b.created_at).toLocaleString()}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="flex gap-4 text-sm font-medium">
                              <span className="text-green-600">{b.valid_records} valid</span>
                              <span className="text-red-600">{b.error_records} errors</span>
                            </div>
                            <div className={`text-xs mt-1 font-medium ${
                              b.status === 'all_clean' ? 'text-green-600' : 'text-orange-600'
                            }`}>
                              {b.status.replace('_', ' ')}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="px-6 py-12 text-center text-gray-700">
                    No pre-flight batches found for today.
                    <button
                      onClick={handleRunPreflight}
                      className="block mx-auto mt-4 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                    >
                      Run Pre-flight Now
                    </button>
                  </div>
                )}

                {/* Summary Stats */}
                {data?.summary && (
                  <div className="px-6 py-4 border-t border-gray-200 bg-gray-50">
                    <div className="grid grid-cols-4 gap-4 text-center">
                      <div>
                        <div className="text-2xl font-bold text-gray-900">
                          {data.summary.total_batches}
                        </div>
                        <div className="text-xs font-medium text-gray-600">Batches Today</div>
                      </div>
                      <div>
                        <div className="text-2xl font-bold text-gray-900">
                          {data.summary.total_records}
                        </div>
                        <div className="text-xs font-medium text-gray-600">Total Records</div>
                      </div>
                      <div>
                        <div className="text-2xl font-bold text-green-600">
                          {data.summary.total_valid}
                        </div>
                        <div className="text-xs font-medium text-gray-600">Valid</div>
                      </div>
                      <div>
                        <div className="text-2xl font-bold text-red-600">
                          {data.pendingErrorCount || 0}
                        </div>
                        <div className="text-xs font-medium text-gray-600">Pending Errors</div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* State NAK Errors Tab when no batch selected */
              <div className="bg-white rounded-lg shadow">
                <div className="px-6 py-4 border-b border-gray-200 bg-purple-50">
                  <h2 className="text-lg font-semibold text-purple-900">State Rejections (NAK Errors from DBHDS)</h2>
                  <div className="flex gap-4 mt-2 text-sm">
                    <span className="text-purple-600">{pendingStateNakErrors.length} pending</span>
                    <span className="text-green-600">
                      {stateNakErrors.filter(e => e.status === 'fixed').length} fixed
                    </span>
                  </div>
                </div>
                {stateNakErrors.length > 0 ? (
                  <>
                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead className="bg-gray-100">
                          <tr>
                            <th className="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase">Age</th>
                            <th className="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase">DBHDS Code</th>
                            <th className="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase">Patient</th>
                            <th className="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase">Visit</th>
                            <th className="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase">Field/Segment</th>
                            <th className="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase">Current Value</th>
                            <th className="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase">Error Message</th>
                            <th className="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase">Fix Hint</th>
                            <th className="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase">Status</th>
                            <th className="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200">
                          {stateNakErrors.slice(0, 50).map(err => (
                            <tr key={err.id} className={err.status === 'fixed' ? 'bg-green-50' : 'bg-purple-50/30'}>
                              <td className="px-4 py-3">
                                {(() => {
                                  const daysOld = err.days_old || 0;
                                  if (daysOld < 1) return <span className="px-2 py-1 text-xs font-medium rounded bg-green-100 text-green-800">NEW</span>;
                                  if (daysOld <= 3) return <span className="px-2 py-1 text-xs font-medium rounded bg-blue-100 text-blue-800">{daysOld}d</span>;
                                  if (daysOld <= 7) return <span className="px-2 py-1 text-xs font-medium rounded bg-yellow-100 text-yellow-800">{daysOld}d</span>;
                                  if (daysOld <= 14) return <span className="px-2 py-1 text-xs font-medium rounded bg-orange-100 text-orange-800">{daysOld}d</span>;
                                  return <span className="px-2 py-1 text-xs font-medium rounded bg-red-100 text-red-800">{daysOld}d CRITICAL</span>;
                                })()}
                              </td>
                              <td className="px-4 py-3">
                                <span className="px-2 py-1 text-xs font-bold rounded bg-purple-100 text-purple-800 font-mono">
                                  {err.error_code}
                                </span>
                              </td>
                              <td className="px-4 py-3">
                                <div className="font-semibold text-gray-900">{err.consumer_id}</div>
                                <div className="text-sm text-gray-700">
                                  {err.last_name}, {err.first_name}
                                </div>
                              </td>
                              <td className="px-4 py-3 text-sm text-gray-900">{err.visit_number}</td>
                              <td className="px-4 py-3">
                                <div className="font-mono text-sm text-gray-900">{err.error_field}</div>
                                <div className="text-xs text-gray-700">{err.error_segment}</div>
                              </td>
                              <td className="px-4 py-3 text-sm font-mono text-gray-900">
                                {err.original_value || '(empty)'}
                              </td>
                              <td className="px-4 py-3 text-sm text-gray-800 max-w-xs truncate" title={err.error_message}>
                                {err.error_message}
                              </td>
                              <td className="px-4 py-3">
                                {err.fix_hint ? (
                                  <div className="text-xs text-blue-700 bg-blue-50 p-2 rounded border border-blue-200">
                                    {err.fix_hint}
                                  </div>
                                ) : (
                                  <span className="text-xs text-gray-700">No hint available</span>
                                )}
                              </td>
                              <td className="px-4 py-3">
                                <span className={`px-2 py-1 text-xs font-medium rounded ${
                                  err.status === 'fixed'
                                    ? 'bg-green-100 text-green-800'
                                    : 'bg-purple-100 text-purple-800'
                                }`}>
                                  {err.status}
                                </span>
                              </td>
                              <td className="px-4 py-3">
                                {err.status !== 'fixed' && (
                                  <Button
                                    variant="primary"
                                    size="sm"
                                    onClick={() => openFixModal(err.id, err.original_value, err.error_field)}
                                    loading={fixingErrors.has(err.id)}
                                  >
                                    Fix
                                  </Button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {stateNakErrors.length > 50 && (
                      <div className="px-6 py-4 border-t border-gray-200 text-sm text-gray-700">
                        Showing 50 of {stateNakErrors.length} state NAK errors.
                      </div>
                    )}
                  </>
                ) : (
                  <div className="px-6 py-12 text-center text-gray-700">
                    <div className="text-4xl mb-4">&#10003;</div>
                    <div className="text-lg font-semibold text-green-800">No state rejections found</div>
                    <div className="text-sm text-gray-600 mt-2">
                      All submissions have been accepted by DBHDS
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* Fix Error Modal */}
      <InteractionModal
        open={fixModalOpen}
        onClose={closeFixModal}
        onConfirm={confirmFix}
        title="Fix Validation Error"
        confirmLabel="Apply Fix"
        confirmVariant="primary"
        confirmDisabled={!fixModalValue.trim()}
      >
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Field</label>
            <div className="text-sm font-mono bg-gray-50 px-3 py-2 rounded border border-gray-200">
              {fixModalField}
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Original Value</label>
            <div className="text-sm font-mono bg-gray-50 px-3 py-2 rounded border border-gray-200 text-gray-500">
              {fixModalOriginal}
            </div>
          </div>
          <div>
            <label htmlFor="fix-value-input" className="block text-sm font-medium text-gray-700 mb-1">
              Corrected Value
            </label>
            <input
              id="fix-value-input"
              type="text"
              value={fixModalValue}
              onChange={(e) => setFixModalValue(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm text-sm font-mono focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Enter' && fixModalValue.trim()) confirmFix();
              }}
            />
          </div>
        </div>
      </InteractionModal>
    </div>
  );
}
