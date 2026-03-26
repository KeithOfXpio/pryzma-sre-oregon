'use client';

/* Pending Messages — /pending
 *
 * PIPELINE ROLE: This page sits between validation and submission.
 * After the extract API accepts records and the pre-flight check runs,
 * HL7 messages enter the hold queue (submission_hold_queue table).
 * Staff use this page to review held messages, verify supporting
 * documents are attached, and release messages into the next
 * submission batch — or flag them for correction in the EHR.
 *
 * KEY DESIGN DECISIONS:
 *
 * ADT_COLORS / adtColor() — Maps HL7 ADT message types (A01, A03,
 * A05, A08) to Tailwind classes backed by CSS custom properties
 * defined in globals.css (--adt-admit, --adt-discharge, etc.).
 * The same tokens are used on the Dashboard stat cards, so colors
 * stay consistent across pages.  To add a new message type, add
 * CSS vars in globals.css, Tailwind entries in tailwind.config.ts,
 * and a row here in ADT_COLORS.
 *
 * document_gate — A computed field, NOT a direct DB column.  The API
 * route (/api/pending/route.ts) derives it from two real columns:
 *   - document_locked_at is present  -> 'present'  (doc attached)
 *   - document_required but not locked -> 'pending' (awaiting doc)
 *   - document_required is false      -> 'not_required'
 *
 * DETAIL DRAWER — Validation errors are shown prominently at the top
 * of the drawer so staff immediately see what needs fixing before
 * they can release a message. */

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRole } from '@/lib/role-context';
import {
  Button,
  Card,
  StatusBadge,
  ConfirmDialog,
  Drawer,
  Pagination,
  AlertBanner,
} from '@/components/ui';
import type { ButtonVariant } from '@/components/ui';
import PageHeader from '@/components/PageHeader';
import { ClockIcon as HeroClockIcon, CalendarDaysIcon, XMarkIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline';

/* ── Types ── */

interface PendingRecord {
  id: number;
  message_control_id: string;
  message_type: string;
  message_type_label: string;
  patient_id: number;
  patient_name: string;
  first_name?: string;
  last_name?: string;
  consumer_id: string;
  record_date: string;
  hold_status: string;
  hold_entered_at: string;
  hold_until: string;
  hold_extensions: number;
  validation_status: string;
  validation_passed?: boolean;
  validation_errors?: string[];
  validation_errors_json?: any;
  document_gate: string;
  document_required?: boolean;
  document_locked_at?: string;
  flagged_reason?: string;
  admission_date?: string;
  discharge_date?: string;
  demographics?: Record<string, string>;
  visit_info?: Record<string, string>;
  hold_history?: Array<{ action: string; user: string; timestamp: string; notes?: string }>;
}

interface PendingSummary {
  holding: number;
  awaiting_document: number;
  flagged_for_review: number;
  total_active: number;
}

interface PendingListResponse {
  records: PendingRecord[];
  total: number;
  limit: number;
  offset: number;
  summary: PendingSummary;
  lock_warning?: string;
}

interface Filters {
  status: string;
  message_type: string;
  date_from: string;
  date_to: string;
  expiring_within_days: string;
  validation: string;
  document_gate: string;
  search: string;
}

interface ActionDialog {
  action: 'release' | 'extend' | 'flag' | 'release_group';
  record?: PendingRecord;
  groupKey?: string;
  groupPatientName?: string;
  groupDate?: string;
  groupCount?: number;
}

/* ── ADT Message Type Colors ──────────────────────────────────────────
 * Each entry maps an HL7 ADT event code to Tailwind utility classes
 * backed by design tokens in globals.css (e.g. --adt-admit).
 * The same tokens drive Dashboard stat cards, keeping colors in sync.
 * To add a new type: globals.css vars -> tailwind.config.ts -> here. */

const ADT_COLORS: Record<string, { text: string; bg: string; surface: string; label: string }> = {
  A01: { text: 'text-adt-admit',    bg: 'bg-adt-admit',    surface: 'bg-adt-admit-surface',    label: 'Admission' },
  A03: { text: 'text-adt-discharge', bg: 'bg-adt-discharge', surface: 'bg-adt-discharge-surface', label: 'Discharge' },
  A05: { text: 'text-adt-preadmit',  bg: 'bg-adt-preadmit',  surface: 'bg-adt-preadmit-surface',  label: 'Pre-Admit' },
  A08: { text: 'text-adt-update',    bg: 'bg-adt-update',    surface: 'bg-adt-update-surface',    label: 'Update' },
};

function adtColor(messageType: string) {
  return ADT_COLORS[messageType] || { text: 'text-gray-500', bg: 'bg-gray-500', surface: 'bg-gray-50', label: messageType };
}

/* ── Helpers ── */

const DEFAULT_FILTERS: Filters = {
  status: '',
  message_type: '',
  date_from: '',
  date_to: '',
  expiring_within_days: '',
  validation: '',
  document_gate: '',
  search: '',
};

const DEFAULT_LIMIT = 50;

function formatDate(iso: string): string {
  if (!iso) return '--';
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatDateTime(iso: string): string {
  if (!iso) return '--';
  const d = new Date(iso);
  return d.toLocaleString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit',
  });
}

function daysRemaining(holdUntil: string): number {
  const now = new Date();
  const until = new Date(holdUntil);
  const diff = until.getTime() - now.getTime();
  return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
}

function daysRemainingLabel(holdUntil: string): string {
  const days = daysRemaining(holdUntil);
  if (days === 0) return 'Expiring today';
  if (days === 1) return '1 day left';
  return `${days} days left`;
}

function groupKey(record: PendingRecord): string {
  return `${record.patient_id}-${record.record_date}`;
}

/* ── Icons ── */

function ChevronIcon({ expanded }: { expanded: boolean }) {
  return (
    <svg
      className={`h-4 w-4 text-[var(--text-muted)] transition-transform duration-fast ${expanded ? 'rotate-90' : ''}`}
      fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
    </svg>
  );
}

function DotsIcon() {
  return (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round"
        d="M12 6.75a.75.75 0 110-1.5.75.75 0 010 1.5zM12 12.75a.75.75 0 110-1.5.75.75 0 010 1.5zM12 18.75a.75.75 0 110-1.5.75.75 0 010 1.5z" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg className="h-12 w-12 text-[var(--text-muted)]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
      <path strokeLinecap="round" strokeLinejoin="round"
        d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  );
}

function LoadingSpinner() {
  return (
    <div className="flex items-center justify-center py-16">
      <svg className="animate-spin h-8 w-8 text-primary" fill="none" viewBox="0 0 24 24">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
      </svg>
    </div>
  );
}

/* ── Main Component ── */

export default function PendingDashboard() {
  const { customerId, currentCustomer, currentAgency, brandColor } = useRole();

  // Data
  const [records, setRecords] = useState<PendingRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState<PendingSummary>({ holding: 0, awaiting_document: 0, flagged_for_review: 0, total_active: 0 });
  const [lockWarning, setLockWarning] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dbUnavailable, setDbUnavailable] = useState(false);
  // Filters + pagination
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [offset, setOffset] = useState(0);
  const limit = DEFAULT_LIMIT;
  // UI state
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
  const [selectedRecord, setSelectedRecord] = useState<PendingRecord | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [actionDialog, setActionDialog] = useState<ActionDialog | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [openMenuId, setOpenMenuId] = useState<number | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  // Hold Duration modal
  const [showHoldDuration, setShowHoldDuration] = useState(false);
  const [holdDays, setHoldDays] = useState(3);

  // Close action menu on outside click
  useEffect(() => {
    if (openMenuId === null) return;
    function handleClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpenMenuId(null);
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [openMenuId]);

  // Fetch records from API
  const fetchRecords = useCallback(async () => {
    if (!customerId) return;

    setLoading(true);
    setError(null);

    const params = new URLSearchParams();
    params.set('customer_id', String(customerId));
    params.set('limit', String(limit));
    params.set('offset', String(offset));

    Object.entries(filters).forEach(([k, v]) => { if (v) params.set(k, v); });

    try {
      const res = await fetch(`/api/pending?${params.toString()}`);
      const data = await res.json();

      // Treat any failure as "no data available" — the hold queue table
      // may not exist yet, or the database may be unreachable.  Either way,
      // the page should render its empty state, not an error banner.
      if (!res.ok) {
        setRecords([]);
        setTotal(0);
        setSummary({ holding: 0, awaiting_document: 0, flagged_for_review: 0, total_active: 0 });
        setDbUnavailable(true);
        return;
      }

      setRecords(data.records);
      setTotal(data.total);
      setSummary(data.summary);
      setLockWarning(data.lock_warning ?? null);
      setDbUnavailable(data.db_unavailable === true);
    } catch (err) {
      // Network-level failures (server unreachable, etc.)
      setRecords([]);
      setTotal(0);
      setSummary({ holding: 0, awaiting_document: 0, flagged_for_review: 0, total_active: 0 });
      setDbUnavailable(true);
    } finally {
      setLoading(false);
    }
  }, [customerId, filters, offset, limit]);

  useEffect(() => {
    fetchRecords();
  }, [fetchRecords]);

  const updateFilter = useCallback((key: keyof Filters, value: string) => {
    setFilters(prev => ({ ...prev, [key]: value }));
    setOffset(0);
  }, []);

  function clearFilters() {
    setFilters(DEFAULT_FILTERS);
    setOffset(0);
  }

  const hasActiveFilters = Object.values(filters).some(v => v !== '');

  // Group records by patient + date
  const groups = new Map<string, PendingRecord[]>();
  for (const record of records) {
    const key = groupKey(record);
    const existing = groups.get(key);
    if (existing) {
      existing.push(record);
    } else {
      groups.set(key, [record]);
    }
  }

  function toggleGroup(key: string) {
    setExpandedGroups(prev => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }

  async function openRecordDrawer(record: PendingRecord) {
    setSelectedRecord(record);
    setDrawerOpen(true);

    // Fetch full detail from /api/pending/[id]
    try {
      const res = await fetch(`/api/pending/${record.id}`);
      if (res.ok) {
        const data = await res.json();
        setSelectedRecord(data.record);
      }
    } catch {
      } // Keep existing record data if detail fetch fails
  }

  function openAction(action: ActionDialog['action'], record: PendingRecord) {
    setOpenMenuId(null);
    setActionError(null);
    setActionDialog({ action, record });
  }

  function openGroupRelease(key: string, groupRecords: PendingRecord[]) {
    const first = groupRecords[0];
    setActionError(null);
    setActionDialog({
      action: 'release_group',
      groupKey: key,
      groupPatientName: first.patient_name,
      groupDate: first.record_date,
      groupCount: groupRecords.length,
      record: first, // Use first record for patient_id + record_date
    });
  }

  const [extendDays, setExtendDays] = useState(5);
  const [flagReason, setFlagReason] = useState('');

  async function executeAction() {
    if (!actionDialog || !customerId) return;

    setActionLoading(true);
    setActionError(null);

    const { action, record } = actionDialog;

    const body: Record<string, unknown> = {
      action: action === 'release_group' ? 'release_group' : action,
      customer_id: customerId,
      user: 'current_user', // Would come from auth in production
    };

    if (action === 'release_group' && record) {
      body.patient_id = record.patient_id;
      body.record_date = record.record_date;
    } else if (record) {
      body.id = record.id;
    }

    if (action === 'extend') {
      body.days = extendDays;
    }

    if (action === 'flag') {
      body.reason = flagReason;
    }

    try {
      const res = await fetch('/api/pending', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (res.status === 409) {
        // Lock conflict — show the error in the dialog, do not close
        const data = await res.json();
        setActionError(
          `${data.message || 'This record is locked by another user.'} Try again in a few minutes.`
        );
        setActionLoading(false);
        return;
      }

      if (!res.ok) {
        throw new Error(`Action failed (${res.status})`);
      }

      // Success — close dialog, refetch
      setActionDialog(null);
      setExtendDays(5);
      setFlagReason('');
      fetchRecords();

      // If the drawer is open for this record, refresh it
      if (drawerOpen && selectedRecord && record && selectedRecord.id === record.id) {
        setDrawerOpen(false);
        setSelectedRecord(null);
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setActionLoading(false);
    }
  }

  function closeActionDialog() {
    setActionDialog(null);
    setActionError(null);
    setExtendDays(5);
    setFlagReason('');
  }

  const agencyName = currentCustomer?.agency_name || currentAgency.name || 'the state agency';

  /* ── Render ── */
  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-5">

      {/* Page Header */}
      <PageHeader
        title="Pending Messages"
        subtitle={`HL7 messages held ${holdDays} day${holdDays !== 1 ? 's' : ''} before submission to ${agencyName}`}
        icon={<HeroClockIcon className="w-6 h-6" />}
        actions={
          <button
            onClick={() => setShowHoldDuration(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium bg-gray-800 text-white rounded hover:bg-gray-900 transition-colors"
          >
            <CalendarDaysIcon className="w-3.5 h-3.5" />
            Hold Duration
          </button>
        }
      />

      {/* Alert Banners */}
      {dbUnavailable && (
        <AlertBanner variant="info" message="Database not connected. Showing empty state — no hold queue data available." />
      )}
      {lockWarning && (
        <AlertBanner variant="warning" message={lockWarning} />
      )}
      {error && !loading && (
        <AlertBanner variant="danger" message={error} dismissible={false} />
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <div className="flex items-center gap-3">
            <div className="h-2 w-2 rounded-full bg-warning shrink-0" />
            <div>
              <p className="text-xs text-[var(--text-secondary)]">Holding</p>
              <p className="text-xl font-bold text-[var(--text-primary)]">{summary.holding ?? 0}</p>
            </div>
          </div>
        </Card>
        <Card>
          <div className="flex items-center gap-3">
            <div className="h-2 w-2 rounded-full bg-info shrink-0" />
            <div>
              <p className="text-xs text-[var(--text-secondary)]">Awaiting Document</p>
              <p className="text-xl font-bold text-[var(--text-primary)]">{summary.awaiting_document ?? 0}</p>
            </div>
          </div>
        </Card>
        <Card>
          <div className="flex items-center gap-3">
            <div className="h-2 w-2 rounded-full bg-danger shrink-0" />
            <div>
              <p className="text-xs text-[var(--text-secondary)]">Flagged</p>
              <p className="text-xl font-bold text-[var(--text-primary)]">{summary.flagged_for_review ?? 0}</p>
            </div>
          </div>
        </Card>
        <Card>
          <div className="flex items-center gap-3">
            <div className="h-2 w-2 rounded-full bg-primary shrink-0" />
            <div>
              <p className="text-xs text-[var(--text-secondary)]">Total Active</p>
              <p className="text-xl font-bold text-[var(--text-primary)]">{summary.total_active ?? 0}</p>
            </div>
          </div>
        </Card>
      </div>

      {/* Filter Bar */}
      <div className="bg-surface rounded-lg border border-border p-4">
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3 items-end">
          {/* Status */}
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Status</label>
            <select
              value={filters.status}
              onChange={e => updateFilter('status', e.target.value)}
              className="w-full px-2 py-1.5 text-sm rounded-md border border-border bg-surface text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-focus"
            >
              <option value="">All</option>
              <option value="holding">Holding</option>
              <option value="awaiting_document">Awaiting Document</option>
              <option value="flagged_for_review">Flagged for Review</option>
              <option value="manually_released">Released</option>
            </select>
          </div>

          {/* Message Type */}
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Message Type</label>
            <select
              value={filters.message_type}
              onChange={e => updateFilter('message_type', e.target.value)}
              className="w-full px-2 py-1.5 text-sm rounded-md border border-border bg-surface text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-focus"
            >
              <option value="">All</option>
              <option value="A01">A01 - Admission</option>
              <option value="A03">A03 - Discharge</option>
              <option value="A05">A05 - Pre-Admit</option>
              <option value="A08">A08 - Update</option>
            </select>
          </div>

          {/* Date From */}
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">From</label>
            <input
              type="date"
              value={filters.date_from}
              onChange={e => updateFilter('date_from', e.target.value)}
              className="w-full px-2 py-1.5 text-sm rounded-md border border-border bg-surface text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-focus"
            />
          </div>

          {/* Date To */}
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">To</label>
            <input
              type="date"
              value={filters.date_to}
              onChange={e => updateFilter('date_to', e.target.value)}
              className="w-full px-2 py-1.5 text-sm rounded-md border border-border bg-surface text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-focus"
            />
          </div>

          {/* Hold Expiring */}
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Expiring</label>
            <select
              value={filters.expiring_within_days}
              onChange={e => updateFilter('expiring_within_days', e.target.value)}
              className="w-full px-2 py-1.5 text-sm rounded-md border border-border bg-surface text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-focus"
            >
              <option value="">All</option>
              <option value="0">Today</option>
              <option value="2">Within 2 days</option>
              <option value="7">Within 7 days</option>
            </select>
          </div>

          {/* Search */}
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Search</label>
            <input
              type="text"
              value={filters.search}
              onChange={e => updateFilter('search', e.target.value)}
              placeholder="Name, ID, Control ID..."
              className="w-full px-2 py-1.5 text-sm rounded-md border border-border bg-surface text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-focus"
            />
          </div>

          {/* Clear */}
          <div className="flex items-end">
            {hasActiveFilters && (
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                Clear filters
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Results Table */}
      <div className="bg-surface rounded-lg border border-border overflow-hidden">

        {/* Table header row */}
        <div className="hidden md:grid grid-cols-[2rem_1fr_8rem_7rem_6rem_6rem_6rem_6rem_3rem] gap-2 px-4 py-2 text-xs font-medium text-[var(--text-secondary)] border-b border-border bg-surface-muted">
          <span>{/* chevron */}</span>
          <span>Patient / Message</span>
          <span>Consumer ID</span>
          <span>Date</span>
          <span>Status</span>
          <span>Hold Until</span>
          <span>Validation</span>
          <span>Doc Gate</span>
          <span>{/* actions */}</span>
        </div>

        {/* Loading state */}
        {loading && <LoadingSpinner />}

        {/* Empty state */}
        {!loading && records.length === 0 && !error && (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <ClockIcon />
            <p className="mt-4 text-base font-medium text-[var(--text-primary)]">
              No messages in the hold queue
            </p>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Messages will appear here when records enter the submission hold pool.
            </p>
          </div>
        )}

        {/* Grouped rows */}
        {!loading && Array.from(groups.entries()).map(([key, groupRecords]) => {
          const first = groupRecords[0];
          const isExpanded = expandedGroups.has(key);
          const messageCount = groupRecords.length;

          return (
            <div key={key} className="border-b border-border last:border-b-0">

              {/* Group header row */}
              <div
                className="grid grid-cols-[2rem_1fr_8rem_7rem_6rem_6rem_6rem_6rem_3rem] gap-2 px-4 py-2.5 items-center hover:bg-surface-muted cursor-pointer transition-colors"
                onClick={() => toggleGroup(key)}
              >
                <ChevronIcon expanded={isExpanded} />

                {/* Patient name + message count + type + validation warning */}
                <div className="min-w-0 flex items-center gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-medium text-sm text-[var(--text-primary)] truncate">
                        {messageCount} message{messageCount !== 1 ? 's' : ''}
                      </span>
                      <span className="text-sm text-[var(--text-muted)]">
                        ({first.patient_name} &mdash; {first.consumer_id} &mdash;{' '}
                        <span className={adtColor(first.message_type).text + ' font-medium'}>
                          {first.message_type_label || first.message_type}
                        </span>)
                      </span>
                      {groupRecords.some(r => r.validation_status === 'failed' || r.validation_passed === false) && (
                        <ExclamationTriangleIcon className="w-4 h-4 text-orange-500 flex-shrink-0" title="Validation errors" />
                      )}
                    </div>
                  </div>
                </div>

                <span className="text-sm text-[var(--text-secondary)] truncate">
                  {first.consumer_id}
                </span>

                <span className="text-sm text-[var(--text-secondary)]">
                  {formatDate(first.record_date)}
                </span>

                <div onClick={e => e.stopPropagation()}>
                  {messageCount > 1 && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => openGroupRelease(key, groupRecords)}
                    >
                      Release All
                    </Button>
                  )}
                </div>
                <span />
                <span />
                <span />
                <span />
              </div>

              {/* Expanded message rows */}
              {isExpanded && groupRecords.map(record => (
                <div
                  key={record.id}
                  className="grid grid-cols-[2rem_1fr_8rem_7rem_6rem_6rem_6rem_6rem_3rem] gap-2 px-4 py-2 items-center bg-surface-muted/50 hover:bg-surface-hover cursor-pointer transition-colors border-t border-border/50"
                  onClick={() => openRecordDrawer(record)}
                >
                  {/* Indent spacer */}
                  <span />

                  {/* Message control ID + type */}
                  <div className="min-w-0 pl-4">
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-[var(--text-muted)]">Msg ID</span>
                      <span className="text-sm text-[var(--text-primary)] font-mono truncate">
                        {record.message_control_id}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-[var(--text-muted)]">Type</span>
                      <span className={`text-xs font-medium ${adtColor(record.message_type).text}`}>
                        {record.message_type} — {record.message_type_label || record.message_type}
                      </span>
                    </div>
                  </div>

                  <span className="text-sm text-[var(--text-secondary)]">
                    {record.consumer_id}
                  </span>

                  <span className="text-sm text-[var(--text-secondary)]">
                    {formatDate(record.record_date)}
                  </span>

                  {/* Hold status */}
                  <StatusBadge status={record.hold_status} size="sm" />

                  {/* Hold until + days remaining */}
                  <div className="min-w-0">
                    <span className="text-xs text-[var(--text-secondary)] block truncate">
                      {formatDate(record.hold_until)}
                    </span>
                    <span className={`text-[10px] ${daysRemaining(record.hold_until) <= 1 ? 'text-danger' : 'text-[var(--text-muted)]'}`}>
                      {daysRemainingLabel(record.hold_until)}
                    </span>
                  </div>

                  {/* Validation */}
                  <StatusBadge status={record.validation_status} size="sm" />

                  {/* Document gate */}
                  {record.document_gate === 'locked' || record.document_gate === 'present' || record.document_gate === 'not_required' ? (
                    <StatusBadge status="passed" size="sm" label="Present" />
                  ) : (
                    <StatusBadge status="failed" size="sm" label="Not Present" />
                  )}

                  {/* Actions menu */}
                  <div className="relative" onClick={e => e.stopPropagation()} ref={openMenuId === record.id ? menuRef : undefined}>
                    <button
                      className="p-1 rounded hover:bg-surface-hover transition-colors"
                      onClick={() => setOpenMenuId(openMenuId === record.id ? null : record.id)}
                      aria-label="Actions"
                    >
                      <DotsIcon />
                    </button>

                    {openMenuId === record.id && (
                      <div className="absolute right-0 top-full mt-1 z-30 bg-surface border border-border rounded-md shadow-md py-1 min-w-[140px]">
                        <button
                          className="w-full text-left px-3 py-1.5 text-sm text-[var(--text-primary)] hover:bg-surface-muted transition-colors"
                          onClick={() => openAction('release', record)}
                        >
                          Release Now
                        </button>
                        <button
                          className="w-full text-left px-3 py-1.5 text-sm text-[var(--text-primary)] hover:bg-surface-muted transition-colors"
                          onClick={() => openAction('extend', record)}
                        >
                          Extend Hold
                        </button>
                        <button
                          className="w-full text-left px-3 py-1.5 text-sm text-[var(--text-primary)] hover:bg-surface-muted transition-colors"
                          onClick={() => openAction('flag', record)}
                        >
                          Flag for Review
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          );
        })}
      </div>

      {/* Pagination */}
      {!loading && total > 0 && (
        <Pagination
          total={total}
          limit={limit}
          offset={offset}
          onChange={setOffset}
        />
      )}

      {/* Confirm Dialog */}
      {actionDialog && (
        <ConfirmDialog
          open={!!actionDialog}
          onClose={closeActionDialog}
          onConfirm={executeAction}
          title={
            actionDialog.action === 'release' ? 'Release Message' :
            actionDialog.action === 'extend' ? 'Extend Hold' :
            actionDialog.action === 'flag' ? 'Flag for Review' :
            'Release All in Group'
          }
          confirmLabel={
            actionDialog.action === 'release' ? 'Release' :
            actionDialog.action === 'extend' ? 'Extend' :
            actionDialog.action === 'flag' ? 'Flag' :
            'Release All'
          }
          confirmVariant={
            (actionDialog.action === 'release' || actionDialog.action === 'release_group'
              ? 'success'
              : actionDialog.action === 'flag'
                ? 'danger'
                : 'warning') as ButtonVariant
          }
          loading={actionLoading}
          error={actionError}
        >
          {/* Release single message */}
          {actionDialog.action === 'release' && actionDialog.record && (
            <p>
              Release <strong>{actionDialog.record.message_control_id}</strong>{' '}
              ({actionDialog.record.message_type} for {actionDialog.record.patient_name})?
              This message will be included in the next submission batch.
            </p>
          )}

          {/* Extend hold */}
          {actionDialog.action === 'extend' && actionDialog.record && (
            <div className="space-y-3">
              <p>
                Extend hold for <strong>{actionDialog.record.message_control_id}</strong>{' '}
                ({actionDialog.record.message_type} for {actionDialog.record.patient_name}).
              </p>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Extend by
                </label>
                <div className="flex gap-2">
                  {[2, 5, 7].map(d => (
                    <button
                      key={d}
                      onClick={() => setExtendDays(d)}
                      className={[
                        'px-3 py-1 text-sm rounded-md border transition-colors',
                        extendDays === d
                          ? 'border-primary bg-primary-surface text-primary font-medium'
                          : 'border-border bg-surface text-[var(--text-secondary)] hover:bg-surface-muted',
                      ].join(' ')}
                    >
                      {d} days
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={extendDays}
                    onChange={e => setExtendDays(Number(e.target.value))}
                    className="w-16 px-2 py-1 text-sm rounded-md border border-border bg-surface text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-focus"
                    aria-label="Custom days"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Flag for review */}
          {actionDialog.action === 'flag' && actionDialog.record && (
            <div className="space-y-3">
              <p>
                Flag <strong>{actionDialog.record.message_control_id}</strong>{' '}
                ({actionDialog.record.message_type} for {actionDialog.record.patient_name}) for review.
              </p>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Reason <span className="text-danger">*</span>
                </label>
                <textarea
                  value={flagReason}
                  onChange={e => setFlagReason(e.target.value)}
                  rows={3}
                  placeholder="Describe the issue..."
                  className="w-full px-3 py-2 text-sm rounded-md border border-border bg-surface text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-focus resize-none"
                />
              </div>
            </div>
          )}

          {/* Release group */}
          {actionDialog.action === 'release_group' && (
            <p>
              Release all <strong>{actionDialog.groupCount}</strong> messages for{' '}
              <strong>{actionDialog.groupPatientName}</strong> on{' '}
              {formatDate(actionDialog.groupDate || '')}?
              These messages will be included in the next submission batch.
            </p>
          )}
        </ConfirmDialog>
      )}

      {/* Detail Drawer */}
      <Drawer
        open={drawerOpen}
        onClose={() => { setDrawerOpen(false); setSelectedRecord(null); }}
        title={selectedRecord
          ? `${selectedRecord.patient_name} — ${selectedRecord.consumer_id}`
          : 'Message Detail'}
      >
        {selectedRecord && (
          <div className="space-y-5">

            {/* Header: Patient + Message Type */}
            <div className="bg-gray-50 rounded-lg p-4 -mt-1">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-base font-bold text-[var(--text-primary)]">
                  {selectedRecord.patient_name}
                </h3>
                <StatusBadge status={selectedRecord.hold_status} />
              </div>
              <div className="flex items-center gap-3 text-sm text-[var(--text-secondary)]">
                <span className="font-mono">{selectedRecord.consumer_id}</span>
                <span className="text-[var(--text-muted)]">&bull;</span>
                <span className={`font-medium ${adtColor(selectedRecord.message_type).text}`}>
                  {selectedRecord.message_type} — {selectedRecord.message_type_label || selectedRecord.message_type}
                </span>
                {selectedRecord.admission_date && (
                  <>
                    <span className="text-[var(--text-muted)]">&bull;</span>
                    <span>Admitted {formatDate(selectedRecord.admission_date)}</span>
                  </>
                )}
                {selectedRecord.discharge_date && (
                  <>
                    <span className="text-[var(--text-muted)]">&bull;</span>
                    <span>Discharged {formatDate(selectedRecord.discharge_date)}</span>
                  </>
                )}
              </div>
              <div className="mt-2 text-xs text-[var(--text-muted)] font-mono">
                {selectedRecord.message_control_id}
              </div>
            </div>

            {/* Validation Errors — prominent, shown first when present */}
            {(selectedRecord.validation_status === 'failed' || selectedRecord.validation_passed === false) && (
              <div className="bg-orange-50 border border-orange-200 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <ExclamationTriangleIcon className="w-5 h-5 text-orange-500" />
                  <h3 className="text-sm font-semibold text-orange-800">Validation Errors — Needs Correction</h3>
                </div>
                {selectedRecord.validation_errors && selectedRecord.validation_errors.length > 0 ? (
                  <ul className="space-y-1.5">
                    {selectedRecord.validation_errors.map((err, i) => (
                      <li key={i} className="text-sm text-orange-900 flex items-start gap-2">
                        <span className="shrink-0 mt-0.5 text-orange-400">&#x2022;</span>
                        {err}
                      </li>
                    ))}
                  </ul>
                ) : selectedRecord.validation_errors_json ? (
                  <ul className="space-y-1.5">
                    {(Array.isArray(selectedRecord.validation_errors_json)
                      ? selectedRecord.validation_errors_json
                      : typeof selectedRecord.validation_errors_json === 'string'
                        ? (() => { try { return JSON.parse(selectedRecord.validation_errors_json); } catch { return []; } })()
                        : []
                    ).map((err: any, i: number) => (
                      <li key={i} className="text-sm text-orange-900 flex items-start gap-2">
                        <span className="shrink-0 mt-0.5 text-orange-400">&#x2022;</span>
                        {typeof err === 'string' ? err : `${err.field || err.rule_id || 'Error'}: ${err.message || err.error_message || JSON.stringify(err)}`}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-orange-700">Validation failed — details not available.</p>
                )}
              </div>
            )}

            {/* Hold Info section */}
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-2">Hold Information</h3>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                <dt className="text-[var(--text-secondary)]">Status</dt>
                <dd><StatusBadge status={selectedRecord.hold_status} size="sm" /></dd>

                <dt className="text-[var(--text-secondary)]">Entered</dt>
                <dd className="text-[var(--text-primary)]">{formatDateTime(selectedRecord.hold_entered_at)}</dd>

                <dt className="text-[var(--text-secondary)]">Hold Until</dt>
                <dd className="text-[var(--text-primary)]">
                  {formatDateTime(selectedRecord.hold_until)}
                  <span className={`ml-2 text-xs ${daysRemaining(selectedRecord.hold_until) <= 1 ? 'text-danger' : 'text-[var(--text-muted)]'}`}>
                    ({daysRemainingLabel(selectedRecord.hold_until)})
                  </span>
                </dd>

                <dt className="text-[var(--text-secondary)]">Extensions</dt>
                <dd className="text-[var(--text-primary)]">{selectedRecord.hold_extensions}</dd>
              </dl>
            </div>

            {/* Document Gate */}
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-2">Document Gate</h3>
              <div className="flex items-center gap-2">
                {selectedRecord.document_gate === 'locked' || selectedRecord.document_gate === 'present' || selectedRecord.document_gate === 'not_required' || selectedRecord.document_locked_at ? (
                  <>
                    <StatusBadge status="passed" size="sm" label="Present" />
                    {selectedRecord.document_locked_at && (
                      <span className="text-xs text-[var(--text-muted)]">
                        Locked {formatDateTime(selectedRecord.document_locked_at)}
                      </span>
                    )}
                  </>
                ) : (
                  <StatusBadge status="failed" size="sm" label="Not Present" />
                )}
              </div>
            </div>

            {/* Patient Demographics (from detail endpoint) */}
            {selectedRecord.demographics && (
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-2">Patient Demographics</h3>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                  {Object.entries(selectedRecord.demographics).map(([key, value]) => (
                    <div key={key} className="contents">
                      <dt className="text-[var(--text-secondary)] capitalize">
                        {key.replace(/_/g, ' ')}
                      </dt>
                      <dd className="text-[var(--text-primary)]">{value || '--'}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}

            {/* Visit Info (from detail endpoint) */}
            {selectedRecord.visit_info && (
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-2">Visit Information</h3>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                  {Object.entries(selectedRecord.visit_info).map(([key, value]) => (
                    <div key={key} className="contents">
                      <dt className="text-[var(--text-secondary)] capitalize">
                        {key.replace(/_/g, ' ')}
                      </dt>
                      <dd className="text-[var(--text-primary)]">{value || '--'}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}

            {/* Flagged reason */}
            {selectedRecord.flagged_reason && (
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-2">Flag Reason</h3>
                <p className="text-sm text-[var(--text-secondary)] bg-danger-surface border border-danger rounded-md p-3">
                  {selectedRecord.flagged_reason}
                </p>
              </div>
            )}

            {/* Hold History (from detail endpoint) */}
            {selectedRecord.hold_history && selectedRecord.hold_history.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-2">Hold History</h3>
                <div className="space-y-2">
                  {selectedRecord.hold_history.map((entry, i) => (
                    <div key={i} className="text-sm border-l-2 border-border pl-3 py-1">
                      <span className="font-medium text-[var(--text-primary)] capitalize">
                        {entry.action.replace(/_/g, ' ')}
                      </span>
                      <span className="text-[var(--text-muted)] ml-2">
                        by {entry.user} &middot; {formatDateTime(entry.timestamp)}
                      </span>
                      {entry.notes && (
                        <p className="text-[var(--text-secondary)] mt-0.5">{entry.notes}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Drawer action buttons */}
            <div className="flex gap-2 pt-3 border-t border-border">
              <Button
                variant="success"
                size="sm"
                onClick={() => { setDrawerOpen(false); openAction('release', selectedRecord); }}
              >
                Release Now
              </Button>
              <Button
                variant="warning"
                size="sm"
                onClick={() => { setDrawerOpen(false); openAction('extend', selectedRecord); }}
              >
                Extend Hold
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={() => { setDrawerOpen(false); openAction('flag', selectedRecord); }}
              >
                Flag for Review
              </Button>
            </div>
          </div>
        )}
      </Drawer>

      {/* Hold Duration Modal */}
      {showHoldDuration && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-sm w-full overflow-hidden">
            <div className="bg-gradient-to-r from-gray-700 to-gray-800 px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <CalendarDaysIcon className="w-6 h-6 text-white" />
                <h2 className="text-lg font-bold text-white">Hold Duration</h2>
              </div>
              <button
                onClick={() => setShowHoldDuration(false)}
                className="text-white/80 hover:text-white"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-sm text-gray-600">
                Set the default number of days new messages are held in the pending queue before automatic release.
              </p>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Days to Hold</label>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={0}
                    max={7}
                    value={holdDays}
                    onChange={(e) => setHoldDays(Number(e.target.value))}
                    className="flex-1 accent-gray-800"
                  />
                  <span className="text-2xl font-bold text-gray-900 w-8 text-center">{holdDays}</span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex-1 flex justify-between text-xs text-gray-400 mt-1">
                    <span>0</span>
                    <span>1</span>
                    <span>2</span>
                    <span>3</span>
                    <span>4</span>
                    <span>5</span>
                    <span>6</span>
                    <span>7</span>
                  </div>
                  <span className="w-8" />
                </div>
              </div>

              {holdDays === 0 && (
                <div className="flex items-start gap-2 p-3 bg-amber-50 border border-amber-200 rounded-lg">
                  <ExclamationTriangleIcon className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                  <p className="text-sm text-amber-800">
                    A <strong>0-day</strong> hold duration means no records will be held in the pending queue. Messages will be released for submission immediately.
                  </p>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  onClick={() => setShowHoldDuration(false)}
                  className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded hover:bg-gray-200 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={() => setShowHoldDuration(false)}
                  className="px-4 py-2 text-sm font-medium text-white bg-gray-800 rounded hover:bg-gray-900 transition-colors"
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
