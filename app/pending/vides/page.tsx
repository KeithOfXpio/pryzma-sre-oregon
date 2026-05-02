'use client';

/* /app/pending/vides/page.tsx — VIDES Assessment Queue
 *
 * PURPOSE: Displays VIDES assessments currently held before SFTP submission
 * to WaMS. Assessments are grouped by patient. Staff can release, extend
 * holds, flag records for review, or notify clinicians via NextGen tasks.
 *
 * Records appear here only after passing VIDES pre-flight (status='queued').
 * Raw unprocessed assessments belong in /preflight/vides, not here.
 *
 * VIDES-ONLY — no isVIDES guards. ADT hold queue lives at /pending/adt/.
 * API target: /api/vides/pending
 *
 * ADR-001 §3 — mode encoded in URL, not context state.
 * Filtering (search, status, type) is client-side over the loaded list. */

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useRole } from '@/lib/role-context';
import { useSubmissionType } from '@/lib/submission-type-context';
import PageHeader from '@/components/PageHeader';
import {
  Button,
  StatusBadge,
  SearchInput,
  Pagination,
  Drawer,
  AlertBanner,
  InteractionModal,
} from '@/components/ui';
import {
  ClockIcon,
  FlagIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  UserCircleIcon,
  IdentificationIcon,
  CalendarDaysIcon,
  ArrowPathIcon,
  BoltIcon,
  BellIcon,
  ShieldCheckIcon,
  InformationCircleIcon,
} from '@heroicons/react/24/outline';

/* ── Types ──────────────────────────────────────────────────────────── */

type AssessmentType = 'adult' | 'child' | 'infant';

interface VidesPendingGroup {
  patient_id: number;
  patient_name: string;
  consumer_id: string;
  assessment_count: number;
  adult_count: number;
  child_count: number;
  infant_count: number;
  earliest_date: string;
  latest_date: string;
  earliest_hold_until: string;
  latest_hold_until: string;
  worst_status: string;
  error_count: number;
  warning_count: number;
  primary_assessment_type: string;
  preflight_batch_id: number | null;
  preflight_id: string | null;
  medicaid: string | null;
  ssn: string | null;
  wams_person_id: string | null;
}

interface VidesPendingAssessment {
  id: number;
  vides_queue_id: number;
  patient_id: number;
  patient_name: string;
  consumer_id: string;
  assessment_type: AssessmentType;
  record_id: string;
  hold_status: string;
  hold_entered_at: string;
  hold_until: string;
  hold_extensions: number;
  validation_status: string;
  validation_passed: boolean;
  error_count: number;
  warning_count: number;
  record_date: string;
  flagged_reason: string | null;
  medicaid: string | null;
  ssn: string | null;
  wams_person_id: string | null;
  question_count: number;
  json_file_name: string;
  preflight_batch_id: number | null;
  preflight_id: string | null;
}

interface VidesPendingSummary {
  holding: number;
  flagged_for_review: number;
  ready_to_release: number;
  releasable_count: number;
  total_active: number;
  adult_count: number;
  child_count: number;
  infant_count: number;
}

/* ── Constants ──────────────────────────────────────────────────────── */

const ASSESSMENT_COLORS: Record<AssessmentType, { bg: string; text: string; dot: string; label: string }> = {
  adult:  { bg: 'bg-teal-50',   text: 'text-teal-700',   dot: 'bg-teal-500',   label: 'Adult'  },
  child:  { bg: 'bg-blue-50',   text: 'text-blue-700',   dot: 'bg-blue-500',   label: 'Child'  },
  infant: { bg: 'bg-purple-50', text: 'text-purple-700', dot: 'bg-purple-500', label: 'Infant' },
};

const STATUS_COLORS: Record<string, string> = {
  holding:            'yellow',
  flagged_for_review: 'red',
  ready_to_release:   'green',
  trapped:            'orange',
  manually_released:  'blue',
  auto_released:      'gray',
};

const STATUS_ROW_BG: Record<string, string> = {
  holding:            'bg-yellow-50 hover:bg-yellow-100',
  flagged_for_review: 'bg-red-50    hover:bg-red-100',
  ready_to_release:   'bg-green-50  hover:bg-green-100',
  trapped:            'bg-orange-50 hover:bg-orange-100',
  manually_released:  'bg-blue-50   hover:bg-blue-100',
  auto_released:      'bg-gray-50   hover:bg-gray-100',
};

const PAGE_SIZE = 25;

/* ── Helpers ────────────────────────────────────────────────────────── */

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function maskSSN(ssn: string | null | undefined): string {
  if (!ssn) return '—';
  const digits = ssn.replace(/\D/g, '');
  if (digits.length === 9) return `***-**-${digits.slice(-4)}`;
  return `***${ssn.slice(-4)}`;
}

function getRowBorderClass(group: VidesPendingGroup): string {
  if (group.worst_status === 'flagged_for_review') return 'border-l-4 border-l-red-500';
  if (group.error_count > 0)                        return 'border-l-4 border-l-red-400';
  if (!group.medicaid && !group.ssn && !group.wams_person_id) return 'border-l-4 border-l-amber-400';
  if (group.worst_status === 'ready_to_release')    return 'border-l-4 border-l-green-400';
  return 'border-l-4 border-l-green-300';
}

function hasAnyIdentifier(g: { medicaid?: string | null; ssn?: string | null; wams_person_id?: string | null }): boolean {
  return !!(g.medicaid || g.ssn || g.wams_person_id);
}

function AssessmentTypePill({ type }: { type: AssessmentType }) {
  const c = ASSESSMENT_COLORS[type] ?? ASSESSMENT_COLORS.adult;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${c.bg} ${c.text}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${c.dot}`} />
      {c.label}
    </span>
  );
}

/* ── Main Component ─────────────────────────────────────────────────── */

export default function VidesPendingPage() {
  const { customerId } = useRole();
  const { color }      = useSubmissionType();

  /* data — all groups loaded from API; filtering is client-side */
  const [allGroups, setAllGroups]   = useState<VidesPendingGroup[]>([]);
  const [summary, setSummary]       = useState<VidesPendingSummary | null>(null);
  const [loading, setLoading]       = useState(true);
  const [error, setError]           = useState<string | null>(null);

  /* selected patient detail */
  const [selectedPatient, setSelectedPatient]               = useState<VidesPendingGroup | null>(null);
  const [patientAssessments, setPatientAssessments]         = useState<VidesPendingAssessment[]>([]);
  const [patientAssessmentsLoading, setPatientAssessmentsLoading] = useState(false);
  const [drawerOpen, setDrawerOpen]                         = useState(false);

  /* filters / pagination */
  const [searchQuery, setSearchQuery]   = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter]     = useState<string>('all');
  const [currentPage, setCurrentPage]   = useState(1);

  /* action state */
  const [actionLoading, setActionLoading] = useState<number | string | null>(null);
  const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  /* expanded groups */
  const [expandedGroups, setExpandedGroups] = useState<Set<number>>(new Set());

  /* ── Modal state ─────────────────────────────────────────────────── */

  const [releaseAllModal, setReleaseAllModal]     = useState(false);
  const [releaseCleanModal, setReleaseCleanModal] = useState(false);
  const [notifyAllModal, setNotifyAllModal]       = useState(false);

  const [releaseGroupModal, setReleaseGroupModal] = useState<{ open: boolean; group: VidesPendingGroup | null }>({ open: false, group: null });
  const [releaseModal, setReleaseModal]           = useState<{ open: boolean; assessment: VidesPendingAssessment | null }>({ open: false, assessment: null });
  const [extendModal, setExtendModal]             = useState<{ open: boolean; assessment: VidesPendingAssessment | null }>({ open: false, assessment: null });
  const [flagModal, setFlagModal]                 = useState<{ open: boolean; assessment: VidesPendingAssessment | null }>({ open: false, assessment: null });
  const [notifyModal, setNotifyModal]             = useState<{ open: boolean; assessment: VidesPendingAssessment | null }>({ open: false, assessment: null });

  const [extendDays, setExtendDays] = useState(7);
  const [flagReason, setFlagReason] = useState('');

  /* ── Client-side filtering ──────────────────────────────────────── */

  const filteredGroups = useMemo(() => {
    let result = allGroups;

    if (statusFilter !== 'all') {
      result = result.filter(g => g.worst_status === statusFilter);
    }

    if (typeFilter !== 'all') {
      result = result.filter(g =>
        typeFilter === 'adult'  ? g.adult_count  > 0 :
        typeFilter === 'child'  ? g.child_count  > 0 :
        typeFilter === 'infant' ? g.infant_count > 0 :
        true
      );
    }

    if (searchQuery.trim()) {
      const tokens = searchQuery.toLowerCase().split(/\s+/).filter(Boolean);
      result = result.filter(g => {
        const haystack = [g.patient_name, g.consumer_id, g.wams_person_id ?? ''].join(' ').toLowerCase();
        return tokens.every(t => haystack.includes(t));
      });
    }

    return result;
  }, [allGroups, statusFilter, typeFilter, searchQuery]);

  const totalPages = Math.ceil(filteredGroups.length / PAGE_SIZE);
  const pageGroups = filteredGroups.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  /* ── Data fetching ──────────────────────────────────────────────── */

  const fetchGroups = useCallback(async () => {
    if (!customerId) return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ customer_id: String(customerId) });
      const res    = await fetch(`/api/vides/pending?${params}`);
      const data   = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load assessments');
      setAllGroups(data.groups ?? []);
      setSummary(data.summary ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [customerId]);

  useEffect(() => { fetchGroups(); }, [fetchGroups]);

  const fetchPatientAssessments = async (group: VidesPendingGroup) => {
    setSelectedPatient(group);
    setDrawerOpen(true);
    setPatientAssessmentsLoading(true);
    try {
      const params = new URLSearchParams({
        customer_id: String(customerId),
        patient_id:  String(group.patient_id),
      });
      const res  = await fetch(`/api/vides/pending?${params}`);
      const data = await res.json();
      setPatientAssessments(data.assessments ?? []);
    } catch {
      setPatientAssessments([]);
    } finally {
      setPatientAssessmentsLoading(false);
    }
  };

  /* ── Actions ────────────────────────────────────────────────────── */

  const callAction = async (body: Record<string, unknown>, key: number | string) => {
    setActionLoading(key);
    setActionMessage(null);
    try {
      const res  = await fetch('/api/vides/pending', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ customer_id: customerId, ...body }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Action failed');
      setActionMessage({ type: 'success', text: data.message || 'Done.' });
      await fetchGroups();
      if (selectedPatient) await fetchPatientAssessments(selectedPatient);
    } catch (err) {
      setActionMessage({ type: 'error', text: err instanceof Error ? err.message : 'Action failed' });
    } finally {
      setActionLoading(null);
    }
  };

  /* ── Modal confirm handlers ──────────────────────────────────────── */

  const confirmReleaseAll = () => {
    setReleaseAllModal(false);
    callAction({ action: 'release_all' }, 'release_all');
  };

  const confirmReleaseClean = () => {
    setReleaseCleanModal(false);
    callAction({ action: 'release_clean' }, 'release_clean');
  };

  const confirmReleaseGroup = () => {
    if (!releaseGroupModal.group) return;
    const { group } = releaseGroupModal;
    setReleaseGroupModal({ open: false, group: null });
    callAction({ action: 'release_group', patient_id: group.patient_id }, `rg-${group.patient_id}`);
  };

  const confirmRelease = () => {
    if (!releaseModal.assessment) return;
    const a = releaseModal.assessment;
    setReleaseModal({ open: false, assessment: null });
    callAction({ action: 'release', vides_queue_id: a.vides_queue_id, id: a.id }, a.id);
  };

  const confirmExtend = () => {
    if (!extendModal.assessment) return;
    const a = extendModal.assessment;
    setExtendModal({ open: false, assessment: null });
    callAction({ action: 'extend', vides_queue_id: a.vides_queue_id, id: a.id, days: extendDays }, `ext-${a.id}`);
  };

  const confirmFlag = () => {
    if (!flagModal.assessment || !flagReason.trim()) return;
    const a = flagModal.assessment;
    setFlagModal({ open: false, assessment: null });
    callAction({ action: 'flag', vides_queue_id: a.vides_queue_id, id: a.id, reason: flagReason }, `flag-${a.id}`);
    setFlagReason('');
  };

  const confirmNotify = () => {
    if (!notifyModal.assessment) return;
    const a = notifyModal.assessment;
    setNotifyModal({ open: false, assessment: null });
    callAction({ action: 'notify', vides_queue_id: a.vides_queue_id }, `notify-${a.id}`);
  };

  /* ── Render helpers ─────────────────────────────────────────────── */

  const toggleGroup = (patientId: number) => {
    setExpandedGroups(prev => {
      const next = new Set(prev);
      next.has(patientId) ? next.delete(patientId) : next.add(patientId);
      return next;
    });
  };

  /* ── Summary cards ──────────────────────────────────────────────── */

  const summaryCards = summary ? [
    { label: 'Holding',          value: summary.holding,            color: 'text-yellow-600' },
    { label: 'Flagged',          value: summary.flagged_for_review,  color: 'text-red-600'    },
    { label: 'Ready to Release', value: summary.ready_to_release,   color: 'text-green-600'  },
    { label: 'Total Active',     value: summary.total_active,       color: 'text-gray-700'   },
  ] : [];

  // releasable_count = error_count = 0, not yet released, not flagged (hold timing is not a gate)
  const releasableCount = summary?.releasable_count ?? 0;

  /* ── JSX ────────────────────────────────────────────────────────── */

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <PageHeader
        icon={<ClockIcon className="w-7 h-7" />}
        title="VIDES Assessment Queue"
        subtitle="Review held assessments and release for SFTP submission to WaMS"
        accentColor={color ?? '#065f46'}
        backHref="/pipeline/vides"
        backLabel="VIDES Pipeline"
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="success"
              onClick={() => setReleaseCleanModal(true)}
              disabled={loading || releasableCount === 0}
            >
              <ShieldCheckIcon className="w-4 h-4" />
              Release Clean{releasableCount > 0 ? ` (${releasableCount})` : ''}
            </Button>
            <Button
              variant="neutral"
              onClick={() => setNotifyAllModal(true)}
              disabled={loading || allGroups.length === 0}
            >
              <BellIcon className="w-4 h-4" />
              Notify Users
            </Button>
            <Button variant="neutral" onClick={fetchGroups} disabled={loading}>
              <ArrowPathIcon className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>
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

      {/* Summary cards */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
          {summaryCards.map(card => (
            <div key={card.label} className="bg-white rounded-lg shadow-sm border border-gray-100 p-4">
              <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">{card.label}</p>
              <p className={`text-2xl font-bold ${card.color}`}>{card.value}</p>
            </div>
          ))}
        </div>
      )}

      {/* Assessment type breakdown */}
      {summary && (summary.adult_count + summary.child_count + summary.infant_count) > 0 && (
        <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-4 mb-6">
          <p className="text-xs text-gray-500 uppercase tracking-wide mb-3">Assessments by Type</p>
          <div className="flex gap-6">
            {(['adult', 'child', 'infant'] as AssessmentType[]).map(type => {
              const count = summary[`${type}_count` as keyof VidesPendingSummary] as number;
              const c     = ASSESSMENT_COLORS[type];
              return (
                <div key={type} className="flex items-center gap-2">
                  <span className={`w-3 h-3 rounded-full ${c.dot}`} />
                  <span className="text-sm text-gray-600">{c.label}:</span>
                  <span className="text-sm font-semibold text-gray-800">{count}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-4 mb-4">
        <div className="flex flex-wrap items-center gap-3">
          <SearchInput
            value={searchQuery}
            onChange={val => { setSearchQuery(val); setCurrentPage(1); }}
            placeholder="Search patient, consumer ID, WaMS ID…"
            className="flex-1 min-w-[240px]"
          />
          <select
            value={statusFilter}
            onChange={e => { setStatusFilter(e.target.value); setCurrentPage(1); }}
            className="text-sm border border-gray-200 rounded px-2 py-1.5 text-gray-700"
          >
            <option value="all">All Statuses</option>
            <option value="holding">Holding</option>
            <option value="flagged_for_review">Flagged for Review</option>
            <option value="ready_to_release">Ready to Release</option>
            <option value="trapped">Trapped (Errors)</option>
          </select>
          <select
            value={typeFilter}
            onChange={e => { setTypeFilter(e.target.value); setCurrentPage(1); }}
            className="text-sm border border-gray-200 rounded px-2 py-1.5 text-gray-700"
          >
            <option value="all">All Types</option>
            <option value="adult">Adult</option>
            <option value="child">Child</option>
            <option value="infant">Infant</option>
          </select>
          {filteredGroups.length !== allGroups.length && (
            <span className="text-xs text-gray-400">
              {filteredGroups.length} of {allGroups.length} shown
            </span>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg shadow-md overflow-hidden">
        {/* Header */}
        <div className="grid grid-cols-[auto_1fr_140px_140px_120px_120px] gap-4 px-4 py-2 bg-gray-50 border-b border-gray-200 text-xs font-medium text-gray-500 uppercase tracking-wide">
          <div className="w-5" />
          <div>Patient / Assessments</div>
          <div>Hold Until</div>
          <div>Identifiers</div>
          <div>Status</div>
          <div className="text-right">Actions</div>
        </div>

        {loading ? (
          <div className="p-12 text-center text-gray-400">
            <ArrowPathIcon className="w-8 h-8 animate-spin mx-auto mb-2" />
            Loading assessments…
          </div>
        ) : error ? (
          <div className="p-12 text-center text-red-500">{error}</div>
        ) : allGroups.length === 0 ? (
          <div className="p-12 text-center text-gray-400">
            <CheckCircleIcon className="w-12 h-12 mx-auto mb-3 text-green-300" />
            <p className="font-medium text-gray-500">No assessments in queue</p>
            <p className="text-sm mt-1">Run VIDES pre-flight to validate and queue assessments for release.</p>
          </div>
        ) : pageGroups.length === 0 ? (
          <div className="p-12 text-center text-gray-400">
            <p className="font-medium text-gray-500">No assessments match the current filters.</p>
          </div>
        ) : (
          <div>
            {pageGroups.map(group => {
              const expanded    = expandedGroups.has(group.patient_id);
              const statusColor = STATUS_COLORS[group.worst_status] ?? 'gray';
              const borderClass = getRowBorderClass(group);

              return (
                <div key={group.patient_id} className={`border-b border-gray-100 last:border-0 ${borderClass}`}>
                  {/* Group row */}
                  <div className={`grid grid-cols-[auto_1fr_140px_140px_120px_120px] gap-4 px-4 py-3 transition-colors items-center ${STATUS_ROW_BG[group.worst_status] ?? 'bg-white hover:bg-gray-50'}`}>
                    {/* Expand toggle */}
                    <button
                      onClick={() => toggleGroup(group.patient_id)}
                      className="text-gray-400 hover:text-gray-600"
                    >
                      {expanded
                        ? <ChevronDownIcon  className="w-5 h-5" />
                        : <ChevronRightIcon className="w-5 h-5" />
                      }
                    </button>

                    {/* Patient info */}
                    <div>
                      <button
                        onClick={() => fetchPatientAssessments(group)}
                        className="text-sm font-semibold text-blue-700 hover:underline text-left"
                      >
                        {group.patient_name}
                      </button>
                      <div className="flex flex-wrap items-center gap-2 mt-0.5">
                        <span className="text-xs text-gray-400">{group.consumer_id}</span>
                        <span className="text-xs text-gray-300">·</span>
                        <span className="text-xs text-gray-500">{group.assessment_count} assessment{group.assessment_count !== 1 ? 's' : ''}</span>
                        {group.adult_count  > 0 && <AssessmentTypePill type="adult"  />}
                        {group.child_count  > 0 && <AssessmentTypePill type="child"  />}
                        {group.infant_count > 0 && <AssessmentTypePill type="infant" />}
                      </div>
                      {(group.error_count > 0 || group.warning_count > 0) && (
                        <div className="flex gap-2 mt-1">
                          {group.error_count > 0 && (
                            <span className="text-xs text-red-600 flex items-center gap-1">
                              <ExclamationTriangleIcon className="w-3 h-3" />
                              {group.error_count} fatal error{group.error_count !== 1 ? 's' : ''}
                            </span>
                          )}
                          {group.warning_count > 0 && (
                            <span className="text-xs text-amber-600">
                              {group.warning_count} warning{group.warning_count !== 1 ? 's' : ''}
                            </span>
                          )}
                        </div>
                      )}
                      {!hasAnyIdentifier(group) && group.error_count === 0 && (
                        <div className="mt-1">
                          <StatusBadge color="orange">No WaMS identifiers</StatusBadge>
                        </div>
                      )}
                      {group.worst_status === 'flagged_for_review' && (
                        <div className="mt-1 flex items-center gap-1 text-xs text-red-600">
                          <FlagIcon className="w-3 h-3" /> Flagged for review
                        </div>
                      )}
                    </div>

                    {/* Hold until */}
                    <div className="text-sm text-gray-600">
                      <div>{formatDate(group.earliest_hold_until)}</div>
                      {group.earliest_hold_until !== group.latest_hold_until && (
                        <div className="text-xs text-gray-400">to {formatDate(group.latest_hold_until)}</div>
                      )}
                    </div>

                    {/* Identifiers */}
                    <div className="text-xs text-gray-500 space-y-0.5">
                      {group.medicaid        && <div><span className="text-gray-400">Med:</span> {group.medicaid}</div>}
                      {group.ssn             && <div><span className="text-gray-400">SSN:</span> {maskSSN(group.ssn)}</div>}
                      {group.wams_person_id  && <div><span className="text-gray-400">WaMS:</span> {group.wams_person_id}</div>}
                      {!hasAnyIdentifier(group) && (
                        <span className="text-amber-500">No identifiers</span>
                      )}
                    </div>

                    {/* Status */}
                    <div>
                      <StatusBadge color={statusColor as 'yellow' | 'red' | 'green' | 'blue' | 'gray' | 'orange'}>
                        {group.worst_status.replace(/_/g, ' ')}
                      </StatusBadge>
                    </div>

                    {/* Actions */}
                    <div className="flex justify-end">
                      <Button
                        variant="neutral"
                        size="sm"
                        onClick={() => fetchPatientAssessments(group)}
                      >
                        Detail
                      </Button>
                    </div>
                  </div>

                  {/* Expanded assessment rows */}
                  {expanded && (
                    <div className="border-t border-gray-100 bg-gray-50/50">
                      {/* Release All for this group (when multiple assessments) */}
                      {group.assessment_count > 1 && (
                        <div className="px-8 pt-2.5 pb-1 flex items-center gap-2">
                          <Button
                            variant="success"
                            size="sm"
                            onClick={() => setReleaseGroupModal({ open: true, group })}
                            disabled={actionLoading === `rg-${group.patient_id}` || group.error_count >= group.assessment_count}
                          >
                            <BoltIcon className="w-3.5 h-3.5" />
                            Release All ({group.assessment_count})
                          </Button>
                        </div>
                      )}
                      {/* sub-table header */}
                      <div className="grid grid-cols-[32px_1fr_120px_100px_100px_200px] gap-3 px-8 py-1.5 text-xs font-medium text-gray-400 uppercase tracking-wide">
                        <div />
                        <div>Assessment</div>
                        <div>Record Date</div>
                        <div>Type</div>
                        <div>Status</div>
                        <div className="text-right">Actions</div>
                      </div>
                      <ExpandedAssessmentRows
                        group={group}
                        customerId={customerId}
                        onRelease={(a) => setReleaseModal({ open: true, assessment: a })}
                        onExtend={(a)  => { setExtendDays(7); setExtendModal({ open: true, assessment: a }); }}
                        onNotify={(a)  => setNotifyModal({ open: true, assessment: a })}
                        actionLoading={actionLoading}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="px-4 py-3 border-t border-gray-100">
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={setCurrentPage}
              totalItems={filteredGroups.length}
              pageSize={PAGE_SIZE}
            />
          </div>
        )}
      </div>

      {/* Patient Detail Drawer */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={selectedPatient?.patient_name ?? 'Assessment Detail'}
        width="lg"
      >
        {selectedPatient && (
          <PatientDetailDrawer
            group={selectedPatient}
            assessments={patientAssessments}
            loading={patientAssessmentsLoading}
            onRelease={(a) => setReleaseModal({ open: true, assessment: a })}
            onExtend={(a)  => { setExtendDays(7); setExtendModal({ open: true, assessment: a }); }}
            onFlag={(a)    => { setFlagReason(''); setFlagModal({ open: true, assessment: a }); }}
            onNotify={(a)  => setNotifyModal({ open: true, assessment: a })}
            actionLoading={actionLoading}
          />
        )}
      </Drawer>

      {/* ── Modals ────────────────────────────────────────────────── */}

      {/* Release All */}
      <InteractionModal
        open={releaseAllModal}
        onClose={() => setReleaseAllModal(false)}
        onConfirm={confirmReleaseAll}
        title="Release All Assessments"
        confirmLabel="Release All"
        confirmVariant="success"
        confirmIcon={<BoltIcon className="w-4 h-4" />}
        loading={actionLoading === 'release_all'}
      >
        <p>Release <strong>all {allGroups.length}</strong> queued assessment group{allGroups.length !== 1 ? 's' : ''} for SFTP submission to WaMS?</p>
        <p className="mt-2 text-xs text-gray-400">Assessments with FATAL errors will remain trapped — only error-free records will be released.</p>
      </InteractionModal>

      {/* Release Clean */}
      <InteractionModal
        open={releaseCleanModal}
        onClose={() => setReleaseCleanModal(false)}
        onConfirm={confirmReleaseClean}
        title="Release Clean Assessments"
        confirmLabel={`Release Clean (${releasableCount})`}
        confirmVariant="success"
        confirmIcon={<ShieldCheckIcon className="w-4 h-4" />}
        loading={actionLoading === 'release_clean'}
      >
        <p>Release <strong>{releasableCount}</strong> clean assessment{releasableCount !== 1 ? 's' : ''} (no FATAL errors, not flagged) for SFTP submission to WaMS?</p>
        <p className="mt-2 text-xs text-gray-400">Assessments with warnings will be included. Flagged assessments will remain in the queue.</p>
      </InteractionModal>

      {/* Release Group */}
      <InteractionModal
        open={releaseGroupModal.open}
        onClose={() => setReleaseGroupModal({ open: false, group: null })}
        onConfirm={confirmReleaseGroup}
        title="Release Patient Assessments"
        confirmLabel="Release All"
        confirmVariant="success"
        loading={actionLoading === `rg-${releaseGroupModal.group?.patient_id}`}
      >
        {releaseGroupModal.group && (
          <p>Release all <strong>{releaseGroupModal.group.assessment_count}</strong> assessments for <strong>{releaseGroupModal.group.patient_name}</strong> for SFTP submission?</p>
        )}
      </InteractionModal>

      {/* Release Single */}
      <InteractionModal
        open={releaseModal.open}
        onClose={() => setReleaseModal({ open: false, assessment: null })}
        onConfirm={confirmRelease}
        title="Release Assessment"
        confirmLabel="Release"
        confirmVariant="success"
        loading={actionLoading === releaseModal.assessment?.id}
      >
        {releaseModal.assessment && (
          <p>Release <strong>{releaseModal.assessment.record_id}</strong> for SFTP submission to WaMS?</p>
        )}
      </InteractionModal>

      {/* Extend Hold */}
      <InteractionModal
        open={extendModal.open}
        onClose={() => setExtendModal({ open: false, assessment: null })}
        onConfirm={confirmExtend}
        title="Extend Hold"
        confirmLabel="Extend"
        confirmVariant="warning"
        loading={actionLoading === `ext-${extendModal.assessment?.id}`}
      >
        {extendModal.assessment && (
          <div>
            <p className="mb-3">Extend the hold for <strong>{extendModal.assessment.record_id}</strong>.</p>
            <label className="block text-sm font-medium text-gray-700 mb-1">Extend by</label>
            <select
              value={extendDays}
              onChange={e => setExtendDays(Number(e.target.value))}
              className="w-full text-sm border border-gray-200 rounded px-3 py-1.5"
            >
              {[1, 3, 7, 14, 30].map(d => (
                <option key={d} value={d}>{d} day{d !== 1 ? 's' : ''}</option>
              ))}
            </select>
            <p className="mt-2 text-xs text-gray-400">
              Current hold until: {formatDate(extendModal.assessment.hold_until)}
            </p>
          </div>
        )}
      </InteractionModal>

      {/* Flag */}
      <InteractionModal
        open={flagModal.open}
        onClose={() => setFlagModal({ open: false, assessment: null })}
        onConfirm={confirmFlag}
        title="Flag for Review"
        confirmLabel="Flag"
        confirmVariant="danger"
        confirmIcon={<FlagIcon className="w-4 h-4" />}
        confirmDisabled={!flagReason.trim()}
        loading={actionLoading === `flag-${flagModal.assessment?.id}`}
      >
        {flagModal.assessment && (
          <div>
            <p className="mb-3">Flag <strong>{flagModal.assessment.record_id}</strong> for review.</p>
            <label className="block text-sm font-medium text-gray-700 mb-1">Reason <span className="text-red-500">*</span></label>
            <textarea
              value={flagReason}
              onChange={e => setFlagReason(e.target.value)}
              placeholder="Describe the reason for flagging this assessment…"
              rows={3}
              className="w-full text-sm border border-gray-200 rounded px-3 py-2 resize-none"
              autoFocus
            />
          </div>
        )}
      </InteractionModal>

      {/* Notify Single */}
      <InteractionModal
        open={notifyModal.open}
        onClose={() => setNotifyModal({ open: false, assessment: null })}
        onConfirm={confirmNotify}
        title="Notify Clinician"
        confirmLabel="Send Notification"
        confirmVariant="primary"
        confirmIcon={<BellIcon className="w-4 h-4" />}
        loading={actionLoading === `notify-${notifyModal.assessment?.id}`}
      >
        {notifyModal.assessment && (
          <div>
            <p>Send a NextGen task to the clinician for <strong>{notifyModal.assessment.record_id}</strong>.</p>
            <p className="mt-2 text-xs text-gray-400">The task will ask staff to provide or correct the missing WaMS identifier (Medicaid ID, SSN, or WaMS Person ID) before this assessment can be submitted.</p>
            <p className="mt-2 text-xs text-amber-600">Notify is not yet connected to the NextGen task API.</p>
          </div>
        )}
      </InteractionModal>

      {/* Notify All (header button) */}
      <InteractionModal
        open={notifyAllModal}
        onClose={() => setNotifyAllModal(false)}
        title="Notify Users"
        confirmLabel="Send Notifications"
        confirmVariant="primary"
        confirmIcon={<BellIcon className="w-4 h-4" />}
        onConfirm={() => setNotifyAllModal(false)}
      >
        <p>Send NextGen task notifications to staff for all patients with queued VIDES assessments that have missing or incomplete identifiers.</p>
        <p className="mt-2 text-xs text-gray-400">This will create tasks in NextGen for clinicians to correct missing Medicaid IDs, SSNs, or WaMS Person IDs before submission.</p>
        <p className="mt-2 text-xs text-amber-600">Notify Users is not yet connected to the NextGen task API.</p>
      </InteractionModal>
    </div>
  );
}

/* ── ExpandedAssessmentRows ─────────────────────────────────────────── */

function ExpandedAssessmentRows({
  group,
  customerId,
  onRelease,
  onExtend,
  onNotify,
  actionLoading,
}: {
  group: VidesPendingGroup;
  customerId: number | null;
  onRelease:  (a: VidesPendingAssessment) => void;
  onExtend:   (a: VidesPendingAssessment) => void;
  onNotify:   (a: VidesPendingAssessment) => void;
  actionLoading: number | string | null;
}) {
  const [assessments, setAssessments] = useState<VidesPendingAssessment[]>([]);
  const [loading, setLoading]         = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          customer_id: String(customerId),
          patient_id:  String(group.patient_id),
        });
        const res  = await fetch(`/api/vides/pending?${params}`);
        const data = await res.json();
        setAssessments(data.assessments ?? []);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [group.patient_id, customerId]);

  if (loading) {
    return (
      <div className="px-8 py-3 text-sm text-gray-400">
        <ArrowPathIcon className="w-4 h-4 animate-spin inline mr-2" />Loading…
      </div>
    );
  }

  return (
    <>
      {assessments.map(a => {
        const statusColor = STATUS_COLORS[a.hold_status] ?? 'gray';
        return (
          <div key={a.id} className="border-t border-gray-100 first:border-0">
            <div className={`grid grid-cols-[32px_1fr_120px_100px_100px_200px] gap-3 px-8 py-2.5 items-center ${STATUS_ROW_BG[a.hold_status] ?? 'bg-white hover:bg-gray-50'}`}>
              <div />
              <div>
                <div className="text-sm font-medium text-gray-700">{a.record_id}</div>
                <div className="text-xs text-gray-400">{a.question_count} questions · {a.json_file_name}</div>
                {a.flagged_reason && (
                  <div className="text-xs text-red-600 mt-0.5 flex items-center gap-1">
                    <FlagIcon className="w-3 h-3" /> {a.flagged_reason}
                  </div>
                )}
              </div>
              <div className="text-sm text-gray-600">{formatDate(a.record_date)}</div>
              <div><AssessmentTypePill type={a.assessment_type} /></div>
              <div>
                <StatusBadge color={statusColor as 'yellow' | 'red' | 'green' | 'blue' | 'gray'}>
                  {a.hold_status.replace(/_/g, ' ')}
                </StatusBadge>
                {a.error_count > 0 && (
                  <div className="text-xs text-red-500 mt-0.5">{a.error_count} error{a.error_count !== 1 ? 's' : ''}</div>
                )}
              </div>
              <div className="flex justify-end gap-1 flex-wrap">
                <Button variant="success" size="sm" onClick={() => onRelease(a)}
                  disabled={actionLoading === a.id || a.error_count > 0}>Release</Button>
                <Button variant="warning" size="sm" onClick={() => onExtend(a)}>Extend</Button>
                <Button variant="neutral" size="sm" onClick={() => onNotify(a)}>
                  <BellIcon className="w-3 h-3" />
                </Button>
              </div>
            </div>
          </div>
        );
      })}
    </>
  );
}

/* ── PatientDetailDrawer ────────────────────────────────────────────── */

function PatientDetailDrawer({
  group,
  assessments,
  loading,
  onRelease,
  onExtend,
  onFlag,
  onNotify,
  actionLoading,
}: {
  group: VidesPendingGroup;
  assessments: VidesPendingAssessment[];
  loading: boolean;
  onRelease: (a: VidesPendingAssessment) => void;
  onExtend:  (a: VidesPendingAssessment) => void;
  onFlag:    (a: VidesPendingAssessment) => void;
  onNotify:  (a: VidesPendingAssessment) => void;
  actionLoading: number | string | null;
}) {
  const allIdentifiersMissing = !hasAnyIdentifier(group);

  return (
    <div className="space-y-6">
      {/* Patient summary */}
      <div className="bg-gray-50 rounded-lg p-4 space-y-2">
        <div className="flex items-center gap-2">
          <UserCircleIcon className="w-5 h-5 text-gray-400" />
          <span className="font-semibold text-gray-800">{group.patient_name}</span>
          <span className="text-sm text-gray-400">{group.consumer_id}</span>
        </div>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <div>
            <span className="text-gray-500">Assessments: </span>
            <span className="font-medium">{group.assessment_count}</span>
          </div>
          <div>
            <span className="text-gray-500">Date range: </span>
            <span className="font-medium">{formatDate(group.earliest_date)} – {formatDate(group.latest_date)}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 mt-2">
          {group.adult_count  > 0 && <AssessmentTypePill type="adult"  />}
          {group.child_count  > 0 && <AssessmentTypePill type="child"  />}
          {group.infant_count > 0 && <AssessmentTypePill type="infant" />}
        </div>
      </div>

      {/* WaMS matching identifiers */}
      <div>
        <h3 className="text-sm font-semibold text-gray-700 mb-2 flex items-center gap-1">
          <IdentificationIcon className="w-4 h-4" />
          WaMS Matching Identifiers
        </h3>

        {/* Cascade rule callout */}
        <div className="mb-2 px-3 py-2 rounded-lg bg-blue-50 border border-blue-100 flex items-start gap-2 text-xs text-blue-700">
          <InformationCircleIcon className="w-4 h-4 mt-0.5 flex-shrink-0" />
          <span>WaMS tries identifiers in order: Medicaid ID → SSN → WaMS Person ID. At least one must be present for submission.</span>
        </div>

        <div className="bg-white border border-gray-200 rounded-lg divide-y divide-gray-100">
          {[
            { label: 'Medicaid ID',    value: group.medicaid,                         priority: 1 },
            { label: 'SSN',            value: group.ssn ? maskSSN(group.ssn) : null,  priority: 2 },
            { label: 'WaMS Person ID', value: group.wams_person_id,                   priority: 3 },
          ].map(row => (
            <div key={row.label} className="flex items-center justify-between px-4 py-2.5">
              <div className="flex items-center gap-2">
                <span className="text-xs text-gray-400 w-4">{row.priority}.</span>
                <span className="text-sm text-gray-500">{row.label}</span>
              </div>
              {row.value ? (
                <span className="text-sm font-mono font-medium text-gray-700">{row.value}</span>
              ) : (
                <span className="text-xs text-gray-400">Not on record</span>
              )}
            </div>
          ))}
        </div>

        {allIdentifiersMissing && (
          <div className="mt-2 px-3 py-2 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2 text-xs text-red-700">
            <ExclamationTriangleIcon className="w-4 h-4 mt-0.5 flex-shrink-0" />
            <span>No identifiers on record — this assessment cannot be submitted to WaMS. Notify the clinician to add at least one identifier.</span>
          </div>
        )}
      </div>

      {/* Individual assessments */}
      <div>
        <h3 className="text-sm font-semibold text-gray-700 mb-2 flex items-center gap-1">
          <CalendarDaysIcon className="w-4 h-4" />
          Assessments ({group.assessment_count})
        </h3>

        {loading ? (
          <div className="py-4 text-center text-gray-400 text-sm">
            <ArrowPathIcon className="w-5 h-5 animate-spin inline mr-2" />Loading…
          </div>
        ) : assessments.length === 0 ? (
          <div className="py-4 text-center text-gray-400 text-sm">No assessments found.</div>
        ) : (
          <div className="space-y-3">
            {assessments.map(a => {
              const statusColor = STATUS_COLORS[a.hold_status] ?? 'gray';
              return (
                <div key={a.id} className="border border-gray-200 rounded-lg p-3">
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-gray-800">{a.record_id}</span>
                        <AssessmentTypePill type={a.assessment_type} />
                      </div>
                      <div className="text-xs text-gray-400 mt-0.5">
                        {a.question_count} questions · {formatDate(a.record_date)} · Hold until {formatDate(a.hold_until)}
                        {a.hold_extensions > 0 && ` (${a.hold_extensions} extension${a.hold_extensions !== 1 ? 's' : ''})`}
                      </div>
                      {a.flagged_reason && (
                        <div className="text-xs text-red-600 mt-0.5 flex items-center gap-1">
                          <FlagIcon className="w-3 h-3" />
                          {a.flagged_reason}
                        </div>
                      )}
                    </div>
                    <StatusBadge color={statusColor as 'yellow' | 'red' | 'green' | 'blue' | 'gray'}>
                      {a.hold_status.replace(/_/g, ' ')}
                    </StatusBadge>
                  </div>

                  {/* Validation summary */}
                  {(a.error_count > 0 || a.warning_count > 0) && (
                    <div className="flex gap-3 text-xs mb-2">
                      {a.error_count > 0 && (
                        <span className="text-red-600 flex items-center gap-1">
                          <ExclamationTriangleIcon className="w-3.5 h-3.5" />
                          {a.error_count} fatal error{a.error_count !== 1 ? 's' : ''}
                        </span>
                      )}
                      {a.warning_count > 0 && (
                        <span className="text-amber-600">{a.warning_count} warning{a.warning_count !== 1 ? 's' : ''}</span>
                      )}
                    </div>
                  )}

                  {/* Actions */}
                  <div className="flex gap-2 flex-wrap">
                    <Button variant="success" size="sm" onClick={() => onRelease(a)}
                      disabled={actionLoading === a.id || a.error_count > 0}>Release</Button>
                    <Button variant="warning" size="sm" onClick={() => onExtend(a)}>Extend Hold</Button>
                    <Button variant="danger"  size="sm" onClick={() => onFlag(a)}>Flag</Button>
                    <Button variant="neutral" size="sm" onClick={() => onNotify(a)}>
                      <BellIcon className="w-3.5 h-3.5" />
                      Notify
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
