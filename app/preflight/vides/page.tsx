'use client';

/* /app/preflight/vides/page.tsx — VIDES Preflight Validation
 *
 * PURPOSE: Run pre-submission validation against all pending VIDES
 * assessments before releasing them to the SFTP pipeline. Staff
 * review FATAL errors (blockers) and WARNING errors (advisories),
 * then mark corrections as fixed.
 *
 * VIDES-ONLY — no isVIDES guards. ADT preflight lives at /preflight/adt/.
 * API target: /api/vides/preflight  (Phase 3 moves to /api/vides/preflight)
 *
 * ADR-001 §3 — mode encoded in URL, not context state. */

import { useState, useEffect, useCallback } from 'react';
import { useRole } from '@/lib/role-context';
import { useSubmissionType } from '@/lib/submission-type-context';
import PageHeader from '@/components/PageHeader';
import {
  Button,
  StatusBadge,
  SearchInput,
  AlertBanner,
} from '@/components/ui';
import {
  ShieldCheckIcon,
  ExclamationTriangleIcon,
  CheckCircleIcon,
  ArrowPathIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  XCircleIcon,
  InformationCircleIcon,
} from '@heroicons/react/24/outline';

/* ── Types ──────────────────────────────────────────────────────────── */

type AssessmentType = 'adult' | 'child' | 'infant';

interface VidesPreflightError {
  id: number;
  assessment_id: number;
  patient_id: number;
  error_code: string;
  error_field: string;
  error_section: string;
  error_message: string;
  original_value: string | null;
  severity: 'FATAL' | 'WARNING';
  status: string;
  fixed_value: string | null;
  fixed_at: string | null;
  fixed_by: string | null;
  consumer_id: string;
  first_name: string;
  last_name: string;
  assessment_type: AssessmentType;
  record_id: string;
  medicaid: string | null;
  ssn: string | null;
  wams_person_id: string | null;
  days_old: number;
}

interface VidesPreflightBatch {
  id: number;
  preflight_id: string;
  status: string;
  total_assessments: number;
  valid_assessments: number;
  error_assessments: number;
  adult_count: number;
  child_count: number;
  infant_count: number;
  fix_file_path: string | null;
  created_at: string;
  completed_at: string | null;
}

interface PendingCounts {
  adultCount:  number;
  childCount:  number;
  infantCount: number;
  total:       number;
}

/* ── Constants ──────────────────────────────────────────────────────── */

const ASSESSMENT_COLORS: Record<AssessmentType, { dot: string; label: string; text: string }> = {
  adult:  { dot: 'bg-teal-500',   label: 'Adult',  text: 'text-teal-700'   },
  child:  { dot: 'bg-blue-500',   label: 'Child',  text: 'text-blue-700'   },
  infant: { dot: 'bg-purple-500', label: 'Infant', text: 'text-purple-700' },
};

/* Known VIDES validation rules for the reference panel */
const VIDES_RULES = [
  { code: 'VIDES_001', severity: 'FATAL',   section: 'Identity',   desc: 'Matching identifier (Medicaid/SSN/WaMS ID) must be present' },
  { code: 'VIDES_002', severity: 'WARNING', section: 'Identity',   desc: 'SSN missing — Medicaid ID used as primary identifier' },
  { code: 'VIDES_003', severity: 'FATAL',   section: 'Record',     desc: 'Record ID must be unique within the submission' },
  { code: 'VIDES_004', severity: 'FATAL',   section: 'Identity',   desc: 'Consumer ID not found in patient database' },
  { code: 'VIDES_005', severity: 'FATAL',   section: 'Record',     desc: 'Action type must be N (new) or U (update)' },
  { code: 'VIDES_006', severity: 'FATAL',   section: 'Record',     desc: 'Assessment type must match patient age at record date' },
  { code: 'VIDES_S0_0E', severity: 'FATAL', section: 'Section 0', desc: 'Date of birth required' },
  { code: 'VIDES_S0_0F', severity: 'FATAL', section: 'Section 0', desc: 'Gender required' },
  { code: 'VIDES_S0_0G', severity: 'FATAL', section: 'Section 0', desc: 'Race required' },
  { code: 'VIDES_RANGE_*', severity: 'FATAL', section: 'Responses', desc: 'Scale responses must be 1–5 (per WaMS specification)' },
];

/* ── Helpers ────────────────────────────────────────────────────────── */

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function SeverityBadge({ severity }: { severity: 'FATAL' | 'WARNING' }) {
  if (severity === 'FATAL') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-red-100 text-red-700">
        <XCircleIcon className="w-3.5 h-3.5" />
        FATAL
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-amber-100 text-amber-700">
      <ExclamationTriangleIcon className="w-3.5 h-3.5" />
      WARNING
    </span>
  );
}

function AssessmentTypePill({ type }: { type: AssessmentType }) {
  const c = ASSESSMENT_COLORS[type] ?? ASSESSMENT_COLORS.adult;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 ${c.text}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${c.dot}`} />
      {c.label}
    </span>
  );
}

/* ── Main Component ─────────────────────────────────────────────────── */

export default function VidesPreflightPage() {
  const { customerId } = useRole();
  const { color }      = useSubmissionType();

  /* current state */
  const [currentBatch, setCurrentBatch]     = useState<VidesPreflightBatch | null>(null);
  const [errors, setErrors]                 = useState<VidesPreflightError[]>([]);
  const [recentBatches, setRecentBatches]   = useState<VidesPreflightBatch[]>([]);
  const [pendingCounts, setPendingCounts]   = useState<PendingCounts | null>(null);
  const [trappedCount, setTrappedCount]     = useState<number>(0);
  const [loading, setLoading]               = useState(true);
  const [runningPreflight, setRunningPreflight] = useState(false);
  const [dataError, setDataError]           = useState<string | null>(null);
  const [actionMessage, setActionMessage]   = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  /* filters */
  const [searchQuery, setSearchQuery]         = useState('');
  const [severityFilter, setSeverityFilter]   = useState<string>('all');
  const [sectionFilter, setSectionFilter]     = useState<string>('all');
  const [statusFilter, setStatusFilter]       = useState<string>('pending');

  /* fix UI */
  const [fixingIds, setFixingIds]           = useState<Set<number>>(new Set());
  const [fixedBy, setFixedBy]               = useState('');

  /* expand/collapse */
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set(['FATAL']));
  const [showRules, setShowRules]               = useState(false);
  const [activeTab, setActiveTab]               = useState<'errors' | 'history'>('errors');

  /* ── Fetch ──────────────────────────────────────────────────────── */

  const fetchState = useCallback(async () => {
    if (!customerId) return;
    setLoading(true);
    setDataError(null);
    try {
      const res  = await fetch(`/api/vides/preflight?customer_id=${customerId}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load preflight state');
      setCurrentBatch(data.currentBatch  ?? null);
      setErrors(data.errors              ?? []);
      setRecentBatches(data.recentBatches ?? []);
      setPendingCounts(data.pendingCounts ?? null);
      setTrappedCount(data.trappedCount   ?? 0);
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [customerId]);

  useEffect(() => { fetchState(); }, [fetchState]);

  /* ── Run preflight ──────────────────────────────────────────────── */

  const runPreflight = async () => {
    if (!customerId) return;
    setRunningPreflight(true);
    setActionMessage(null);
    try {
      const res  = await fetch('/api/vides/preflight', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ customer_id: customerId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Preflight failed');
      setCurrentBatch(data.batch ?? null);
      setErrors(data.errors      ?? []);
      const recheckSuffix = (data.recheckCount ?? 0) > 0
        ? ` ${data.recheckCount} previously-trapped record${data.recheckCount !== 1 ? 's' : ''} cleared after identifier reconciliation.`
        : '';
      const msg = data.batch?.status === 'all_clean'
        ? `✓ All ${data.batch.total_assessments} assessments passed validation.${recheckSuffix}`
        : `Preflight complete — ${data.errors?.length ?? 0} issue${data.errors?.length !== 1 ? 's' : ''} found.${recheckSuffix}`;
      setActionMessage({ type: 'success', text: msg });
      await fetchState();
    } catch (err) {
      setActionMessage({ type: 'error', text: err instanceof Error ? err.message : 'Preflight failed' });
    } finally {
      setRunningPreflight(false);
    }
  };

  /* ── Mark fixed ─────────────────────────────────────────────────── */

  const markFixed = async (ids: number[]) => {
    if (!customerId || ids.length === 0) return;
    setFixingIds(prev => new Set([...prev, ...ids]));
    try {
      const res  = await fetch('/api/vides/preflight', {
        method:  'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ customer_id: customerId, errorIds: ids, fixedBy: fixedBy || 'staff' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to mark fixed');
      setActionMessage({ type: 'success', text: `${data.fixedCount} error${data.fixedCount !== 1 ? 's' : ''} marked as fixed.` });
      await fetchState();
    } catch (err) {
      setActionMessage({ type: 'error', text: err instanceof Error ? err.message : 'Failed to mark fixed' });
    } finally {
      setFixingIds(prev => { const s = new Set(prev); ids.forEach(id => s.delete(id)); return s; });
    }
  };

  /* ── Derived / filter ───────────────────────────────────────────── */

  const filteredErrors = errors.filter(e => {
    if (statusFilter   !== 'all'     && e.status    !== statusFilter)   return false;
    if (severityFilter !== 'all'     && e.severity  !== severityFilter) return false;
    if (sectionFilter  !== 'all'     && e.error_section !== sectionFilter) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      return (
        `${e.first_name} ${e.last_name}`.toLowerCase().includes(q) ||
        e.consumer_id.toLowerCase().includes(q) ||
        e.record_id.toLowerCase().includes(q) ||
        e.error_code.toLowerCase().includes(q) ||
        e.error_message.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const fatalErrors   = filteredErrors.filter(e => e.severity === 'FATAL');
  const warnErrors    = filteredErrors.filter(e => e.severity === 'WARNING');
  const pendingErrors = filteredErrors.filter(e => e.status === 'pending');
  const sections      = [...new Set(errors.map(e => e.error_section))].sort();

  const allPendingIds  = pendingErrors.map(e => e.id);
  const fatalPendingIds = fatalErrors.filter(e => e.status === 'pending').map(e => e.id);

  /* ── JSX ────────────────────────────────────────────────────────── */

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <PageHeader
        icon={<ShieldCheckIcon className="w-7 h-7" />}
        title="VIDES Pre-flight Validation"
        subtitle="Validate pending assessments before SFTP submission to WaMS"
        accentColor={color ?? '#065f46'}
        backHref="/pipeline/vides"
        backLabel="VIDES Pipeline"
        actions={
          <Button
            variant="primary"
            onClick={runPreflight}
            disabled={runningPreflight || ((pendingCounts?.total ?? 0) === 0 && trappedCount === 0)}
          >
            {runningPreflight ? (
              <><ArrowPathIcon className="w-4 h-4 animate-spin" />Running…</>
            ) : (
              <><ShieldCheckIcon className="w-4 h-4" />Run Pre-flight</>
            )}
          </Button>
        }
      />

      {/* Action feedback */}
      {actionMessage && (
        <AlertBanner
          variant={actionMessage.type === 'success' ? 'info' : 'warning'}
          message={actionMessage.text}
          onDismiss={() => setActionMessage(null)}
          className="mb-4"
        />
      )}

      {/* Pending counts */}
      {pendingCounts && (
        <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-4 mb-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">Assessments Pending Validation</p>
              <div className="flex items-center gap-4">
                <span className="text-2xl font-bold text-gray-800">{pendingCounts.total}</span>
                <div className="flex gap-3 text-sm">
                  {pendingCounts.adultCount  > 0 && (
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-teal-500" />
                      {pendingCounts.adultCount} adult
                    </span>
                  )}
                  {pendingCounts.childCount  > 0 && (
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-blue-500" />
                      {pendingCounts.childCount} child
                    </span>
                  )}
                  {pendingCounts.infantCount > 0 && (
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-purple-500" />
                      {pendingCounts.infantCount} infant
                    </span>
                  )}
                </div>
              </div>
            </div>
            {pendingCounts.total === 0 && (
              <div className="flex items-center gap-2 text-sm text-green-600">
                <CheckCircleIcon className="w-5 h-5" />
                No pending assessments — hold queue is empty.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Current batch summary */}
      {currentBatch && (
        <div className={`rounded-lg border p-4 mb-6 ${
          currentBatch.status === 'all_clean'
            ? 'bg-green-50 border-green-200'
            : currentBatch.status === 'errors_found'
              ? 'bg-red-50 border-red-200'
              : 'bg-gray-50 border-gray-200'
        }`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {currentBatch.status === 'all_clean'
                ? <CheckCircleIcon className="w-6 h-6 text-green-500" />
                : <ExclamationTriangleIcon className="w-6 h-6 text-red-500" />
              }
              <div>
                <p className="text-sm font-semibold text-gray-800">
                  {currentBatch.status === 'all_clean'
                    ? 'All assessments passed validation'
                    : `${currentBatch.error_assessments} of ${currentBatch.total_assessments} assessments have errors`
                  }
                </p>
                <p className="text-xs text-gray-500 mt-0.5">
                  Batch {currentBatch.preflight_id} · Run {formatDateTime(currentBatch.created_at)}
                </p>
              </div>
            </div>
            <div className="flex gap-4 text-sm">
              <div className="text-center">
                <div className="font-bold text-gray-700">{currentBatch.total_assessments}</div>
                <div className="text-xs text-gray-400">Total</div>
              </div>
              <div className="text-center">
                <div className="font-bold text-green-600">{currentBatch.valid_assessments}</div>
                <div className="text-xs text-gray-400">Valid</div>
              </div>
              <div className="text-center">
                <div className="font-bold text-red-600">{currentBatch.error_assessments}</div>
                <div className="text-xs text-gray-400">Errors</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="border-b border-gray-200 mb-6">
        <nav className="flex gap-6">
          {([['errors', 'Validation Errors'], ['history', 'Run History']] as const).map(([tab, label]) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`pb-3 text-sm font-medium border-b-2 transition-colors ${
                activeTab === tab
                  ? 'border-teal-600 text-teal-700'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              {label}
              {tab === 'errors' && errors.length > 0 && (
                <span className="ml-1.5 px-1.5 py-0.5 rounded-full text-xs bg-red-100 text-red-600">
                  {errors.length}
                </span>
              )}
            </button>
          ))}
        </nav>
      </div>

      {activeTab === 'errors' ? (
        <>
          {loading ? (
            <div className="py-12 text-center text-gray-400">
              <ArrowPathIcon className="w-8 h-8 animate-spin mx-auto mb-2" />
              Loading validation results…
            </div>
          ) : dataError ? (
            <div className="py-12 text-center text-red-500">{dataError}</div>
          ) : errors.length === 0 ? (
            <div className="py-12 text-center text-gray-400">
              <ShieldCheckIcon className="w-12 h-12 mx-auto mb-3 text-green-300" />
              <p className="font-medium text-gray-500">
                {currentBatch ? 'No errors found — all assessments passed.' : 'Run a pre-flight check to validate pending assessments.'}
              </p>
            </div>
          ) : (
            <>
              {/* Filters + bulk actions */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-4 mb-4">
                <div className="flex flex-wrap items-center gap-3 mb-3">
                  <SearchInput
                    value={searchQuery}
                    onChange={val => setSearchQuery(val)}
                    placeholder="Search patient, consumer ID, error code…"
                    className="flex-1 min-w-[240px]"
                  />
                  <select
                    value={severityFilter}
                    onChange={e => setSeverityFilter(e.target.value)}
                    className="text-sm border border-gray-200 rounded px-2 py-1.5 text-gray-700"
                  >
                    <option value="all">All Severities</option>
                    <option value="FATAL">Fatal Only</option>
                    <option value="WARNING">Warning Only</option>
                  </select>
                  <select
                    value={sectionFilter}
                    onChange={e => setSectionFilter(e.target.value)}
                    className="text-sm border border-gray-200 rounded px-2 py-1.5 text-gray-700"
                  >
                    <option value="all">All Sections</option>
                    {sections.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <select
                    value={statusFilter}
                    onChange={e => setStatusFilter(e.target.value)}
                    className="text-sm border border-gray-200 rounded px-2 py-1.5 text-gray-700"
                  >
                    <option value="all">All Statuses</option>
                    <option value="pending">Pending Fix</option>
                    <option value="fixed">Fixed</option>
                  </select>
                </div>

                {/* Bulk actions */}
                {allPendingIds.length > 0 && (
                  <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-gray-100">
                    <div className="flex items-center gap-2">
                      <label className="text-sm text-gray-600">Fixed by:</label>
                      <input
                        type="text"
                        value={fixedBy}
                        onChange={e => setFixedBy(e.target.value)}
                        placeholder="Staff name or initials"
                        className="text-sm border border-gray-200 rounded px-2 py-1 w-40"
                      />
                    </div>
                    <Button
                      variant="success"
                      size="sm"
                      onClick={() => markFixed(fatalPendingIds)}
                      disabled={fatalPendingIds.length === 0}
                    >
                      Mark {fatalPendingIds.length} Fatal as Fixed
                    </Button>
                    <Button
                      variant="neutral"
                      size="sm"
                      onClick={() => markFixed(allPendingIds)}
                    >
                      Mark All {allPendingIds.length} as Fixed
                    </Button>
                  </div>
                )}
              </div>

              {/* Error counts summary */}
              <div className="flex gap-4 mb-4 text-sm">
                <span className="flex items-center gap-1.5 text-red-600 font-medium">
                  <XCircleIcon className="w-4 h-4" />
                  {fatalErrors.length} fatal
                </span>
                <span className="flex items-center gap-1.5 text-amber-600">
                  <ExclamationTriangleIcon className="w-4 h-4" />
                  {warnErrors.length} warning{warnErrors.length !== 1 ? 's' : ''}
                </span>
                <span className="text-gray-400">
                  {filteredErrors.filter(e => e.status === 'fixed').length} fixed
                </span>
              </div>

              {/* Severity groups */}
              {(['FATAL', 'WARNING'] as const).map(sev => {
                const sevErrors = filteredErrors.filter(e => e.severity === sev);
                if (sevErrors.length === 0) return null;
                const expanded  = expandedSections.has(sev);
                const pendingInGroup = sevErrors.filter(e => e.status === 'pending').length;

                return (
                  <div key={sev} className="mb-4 bg-white rounded-lg shadow-sm border border-gray-100 overflow-hidden">
                    {/* Group header */}
                    <button
                      onClick={() => setExpandedSections(prev => {
                        const s = new Set(prev);
                        s.has(sev) ? s.delete(sev) : s.add(sev);
                        return s;
                      })}
                      className={`w-full flex items-center justify-between px-4 py-3 text-left ${
                        sev === 'FATAL' ? 'bg-red-50' : 'bg-amber-50'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        {expanded
                          ? <ChevronDownIcon  className="w-4 h-4 text-gray-400" />
                          : <ChevronRightIcon className="w-4 h-4 text-gray-400" />
                        }
                        <SeverityBadge severity={sev} />
                        <span className="text-sm font-medium text-gray-700">
                          {sevErrors.length} error{sevErrors.length !== 1 ? 's' : ''}
                        </span>
                        {pendingInGroup > 0 && (
                          <span className="text-xs text-gray-500">({pendingInGroup} pending)</span>
                        )}
                      </div>
                      {pendingInGroup > 0 && (
                        <Button
                          variant={sev === 'FATAL' ? 'danger' : 'warning'}
                          size="sm"
                          onClick={e => { e.stopPropagation(); markFixed(sevErrors.filter(er => er.status === 'pending').map(er => er.id)); }}
                        >
                          Mark {pendingInGroup} as Fixed
                        </Button>
                      )}
                    </button>

                    {/* Error rows */}
                    {expanded && (
                      <div className="divide-y divide-gray-100">
                        {sevErrors.map(err => (
                          <div key={err.id} className={`px-4 py-3 ${err.status === 'fixed' ? 'opacity-60' : ''}`}>
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex-1 min-w-0">
                                {/* Patient + assessment */}
                                <div className="flex flex-wrap items-center gap-2 mb-1">
                                  <span className="text-sm font-semibold text-gray-800">
                                    {err.first_name} {err.last_name}
                                  </span>
                                  <span className="text-xs text-gray-400">{err.consumer_id}</span>
                                  <AssessmentTypePill type={err.assessment_type} />
                                  <span className="text-xs text-gray-400">{err.record_id}</span>
                                </div>
                                {/* Error detail */}
                                <div className="flex flex-wrap items-center gap-2">
                                  <code className="text-xs px-1.5 py-0.5 bg-gray-100 rounded font-mono text-gray-600">
                                    {err.error_code}
                                  </code>
                                  <span className="text-xs text-gray-400">·</span>
                                  <span className="text-xs text-gray-500">{err.error_section}</span>
                                  {err.error_field && (
                                    <>
                                      <span className="text-xs text-gray-400">·</span>
                                      <code className="text-xs text-gray-500 font-mono">{err.error_field}</code>
                                    </>
                                  )}
                                </div>
                                <p className="text-sm text-gray-700 mt-1">{err.error_message}</p>
                                {err.original_value && (
                                  <p className="text-xs text-gray-400 mt-0.5">
                                    Current value: <code className="font-mono">{err.original_value}</code>
                                  </p>
                                )}
                                {err.status === 'fixed' && (
                                  <p className="text-xs text-green-600 mt-0.5">
                                    ✓ Fixed by {err.fixed_by} on {formatDateTime(err.fixed_at)}
                                    {err.fixed_value && ` → ${err.fixed_value}`}
                                  </p>
                                )}
                              </div>

                              {/* Per-error fix action */}
                              {err.status === 'pending' && (
                                <Button
                                  variant="success"
                                  size="sm"
                                  onClick={() => markFixed([err.id])}
                                  disabled={fixingIds.has(err.id)}
                                >
                                  {fixingIds.has(err.id) ? <ArrowPathIcon className="w-3.5 h-3.5 animate-spin" /> : '✓ Fixed'}
                                </Button>
                              )}
                              {err.status === 'fixed' && (
                                <CheckCircleIcon className="w-5 h-5 text-green-400 flex-shrink-0" />
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </>
          )}

          {/* Validation rules reference */}
          <div className="mt-6 bg-white rounded-lg shadow-sm border border-gray-100 overflow-hidden">
            <button
              onClick={() => setShowRules(!showRules)}
              className="w-full flex items-center justify-between px-4 py-3 bg-gray-50 hover:bg-gray-100 transition-colors text-left"
            >
              <div className="flex items-center gap-2">
                <InformationCircleIcon className="w-5 h-5 text-gray-400" />
                <span className="text-sm font-medium text-gray-700">VIDES Validation Rules Reference</span>
              </div>
              {showRules ? <ChevronDownIcon className="w-4 h-4 text-gray-400" /> : <ChevronRightIcon className="w-4 h-4 text-gray-400" />}
            </button>
            {showRules && (
              <div className="divide-y divide-gray-100">
                {VIDES_RULES.map(rule => (
                  <div key={rule.code} className="flex items-start gap-3 px-4 py-2.5">
                    <SeverityBadge severity={rule.severity as 'FATAL' | 'WARNING'} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <code className="text-xs font-mono px-1.5 py-0.5 bg-gray-100 rounded text-gray-600">{rule.code}</code>
                        <span className="text-xs text-gray-400">{rule.section}</span>
                      </div>
                      <p className="text-sm text-gray-600 mt-0.5">{rule.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      ) : (
        /* History tab */
        <div className="bg-white rounded-lg shadow-md overflow-hidden">
          <div className="grid grid-cols-[1fr_100px_100px_100px_140px_100px] gap-4 px-4 py-2 bg-gray-50 border-b border-gray-200 text-xs font-medium text-gray-500 uppercase tracking-wide">
            <div>Batch ID</div>
            <div className="text-right">Assessments</div>
            <div className="text-right">Valid</div>
            <div className="text-right">Errors</div>
            <div>Run At</div>
            <div>Status</div>
          </div>
          {recentBatches.length === 0 ? (
            <div className="p-8 text-center text-gray-400 text-sm">No preflight runs yet.</div>
          ) : (
            recentBatches.map(batch => (
              <div key={batch.id} className="grid grid-cols-[1fr_100px_100px_100px_140px_100px] gap-4 px-4 py-3 border-b border-gray-100 last:border-0 items-center hover:bg-gray-50">
                <div>
                  <span className="text-sm font-mono text-gray-700">{batch.preflight_id}</span>
                  <div className="flex gap-2 mt-0.5">
                    {batch.adult_count  > 0 && <span className="text-xs text-teal-600">{batch.adult_count}A</span>}
                    {batch.child_count  > 0 && <span className="text-xs text-blue-600">{batch.child_count}C</span>}
                    {batch.infant_count > 0 && <span className="text-xs text-purple-600">{batch.infant_count}I</span>}
                  </div>
                </div>
                <div className="text-right text-sm font-medium text-gray-700">{batch.total_assessments}</div>
                <div className="text-right text-sm text-green-600">{batch.valid_assessments}</div>
                <div className="text-right text-sm text-red-600">{batch.error_assessments}</div>
                <div className="text-xs text-gray-500">{formatDateTime(batch.created_at)}</div>
                <div>
                  <StatusBadge color={batch.status === 'all_clean' ? 'green' : batch.status === 'errors_found' ? 'red' : 'gray'}>
                    {batch.status.replace(/_/g, ' ')}
                  </StatusBadge>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
