'use client';

/* Pending Messages — /pending
 *
 * PIPELINE ROLE: GATEKEEPER step.
 *
 * Pending controls WHEN validated records are released for submission.
 * It is NOT responsible for fixing errors — that role belongs to the
 * Pre-Flight page (/preflight). By the time records reach Pending,
 * they have already passed validation.
 *
 * Core responsibilities:
 *  1. Hold validated records until scheduled release time or manual
 *     approval by operations staff
 *  2. Allow hold/release of individual records or groups
 *  3. Verify supporting documents are attached before release
 *  4. Notify end users in NextGen of pending submissions or issues
 *  5. Mark records as eligible for the next submission batch
 *
 * IMPORTANT — "Release" ≠ "Send to DBHDS":
 *   Releasing a record (manually or via auto-expiry of the hold duration)
 *   sets hold_status to 'manually_released' or 'auto_released'. This makes
 *   the record ELIGIBLE for the next submission batch — it does NOT
 *   immediately transmit anything to DBHDS. Actual transmission to DBHDS
 *   happens only when a batch is generated (scheduled or via the
 *   "Run New Batch" button on the Batches page), which sweeps all released
 *   records and submits them as a unit.
 *
 *   Hold lifecycle: holding → manually_released | auto_released → submitted
 *   'submitted' is set only when submission_hold_queue.submission_batch_id
 *   is populated by the batch generation step.
 *
 * ADT mode: Holds HL7 messages in submission_hold_queue. Released records
 *   are picked up by POST /api/batches/submit, which generates an HL7
 *   batch file and transmits to DBHDS EDW via Direct API or Mirth Connect.
 *
 * VIDES mode: Holds staged VIDES JSON files. Released records are picked
 *   up by POST /api/batches/vides/submit, which uploads JSON files to
 *   DBHDS WaMS via SFTP, then polls for response (5-min intervals,
 *   30-min timeout).
 *
 * Compare with Pre-Flight (/preflight): Pre-Flight is the ERROR FIX
 * step where data quality staff identify and correct validation errors
 * BEFORE records are staged. Pending is the GATEKEEPER that controls
 * release timing AFTER records have passed validation.
 *
 * KEY DESIGN DECISIONS:
 *
 * SERVER-SIDE GROUPING — The API returns pre-grouped rows (one per
 * patient) with aggregate stats. Individual messages are fetched
 * on demand when a group is expanded. This keeps the initial load
 * fast even with thousands of records.
 *
 * SORTABLE COLUMN HEADERS — Click a column header to sort groups.
 * Click again to toggle direction. Shift+click a second column
 * for a secondary (tiebreaker) sort.
 *
 * ADT_COLORS / adtColor() — Maps HL7 ADT message types (A01, A03,
 * A05, A08) to Tailwind classes backed by CSS custom properties
 * defined in globals.css (--adt-admit, --adt-discharge, etc.).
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
import { useSubmissionType } from '@/lib/submission-type-context';
import {
  Button,
  Card,
  StatusBadge,
  InteractionModal,
  Drawer,
  Pagination,
  AlertBanner,
} from '@/components/ui';
import type { ButtonVariant } from '@/components/ui';
import PageHeader from '@/components/PageHeader';
import { ClockIcon as HeroClockIcon, CalendarDaysIcon, ExclamationTriangleIcon, BellAlertIcon, PaperAirplaneIcon } from '@heroicons/react/24/outline';

/* ── Types ── */

/** Server-side patient group (one row per patient from listGrouped) */
interface PatientGroup {
  patient_id: number;
  patient_name: string;
  consumer_id: string;
  message_count: number;
  earliest_date: string;
  latest_date: string;
  earliest_hold_until: string;
  latest_hold_until: string;
  worst_status: string;
  error_count: number;
  warning_count: number;
  doc_pending_count: number;
  preflight_batch_id: number | null;
  preflight_id: string | null;
  primary_message_type: string;
  primary_message_type_label: string;
}

/** Individual message within an expanded group */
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
  preflight_batch_id?: number | null;
  preflight_id?: string | null;
  preflight_error_count?: number;
  preflight_warning_count?: number;
  // Data Currency timestamps (from detail endpoint)
  visit_ng_created?: string | null;
  visit_ng_modified?: string | null;
  patient_ng_created?: string | null;
  patient_ng_modified?: string | null;
  preflight_batched_at?: string | null;
  hl7_sent_at?: string | null;
}

interface PendingSummary {
  holding: number;
  awaiting_document: number;
  flagged_for_review: number;
  total_active: number;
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

interface SortState {
  sort_by: string;
  sort_dir: 'asc' | 'desc';
  sort2_by: string;
  sort2_dir: 'asc' | 'desc';
}

interface ActionDialog {
  action: 'release' | 'extend' | 'flag' | 'release_group';
  record?: PendingRecord;
  groupKey?: string;
  groupPatientName?: string;
  groupDate?: string;
  groupCount?: number;
  patientId?: number;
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

const DEFAULT_SORT: SortState = {
  sort_by: 'hold_until',
  sort_dir: 'asc',
  sort2_by: '',
  sort2_dir: 'asc',
};

const DEFAULT_LIMIT = 50;

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '--';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '--';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '--';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '--';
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
  if (days === 0) return 'Ready';
  if (days === 1) return '1 day left';
  return `${days} days left`;
}

/** Left-border color based on validation status */
function validationBorderClass(record: PendingRecord): string {
  if (daysRemaining(record.hold_until) === 0 && record.validation_passed !== false) return 'border-l-4 border-l-blue-500';
  if (record.validation_passed === false || record.validation_status === 'failed') return 'border-l-4 border-l-red-500';
  if ((record.preflight_error_count || 0) > 0) return 'border-l-4 border-l-amber-500';
  return 'border-l-4 border-l-green-500';
}

/** Left-border color for a patient group row */
function groupBorderClass(group: PatientGroup): string {
  if (group.error_count > 0) return 'border-l-4 border-l-red-500';
  if (group.warning_count > 0) return 'border-l-4 border-l-amber-500';
  if (daysRemaining(group.earliest_hold_until) === 0) return 'border-l-4 border-l-blue-500';
  return 'border-l-4 border-l-green-500';
}

/** Lighter left-border + tinted bg for all child rows (detail, loading, bulk actions) */
function groupDetailClasses(group: PatientGroup): string {
  if (group.error_count > 0) return 'border-l-4 border-l-red-300 bg-red-50/60';
  if (group.warning_count > 0) return 'border-l-4 border-l-amber-300 bg-amber-50/60';
  if (daysRemaining(group.earliest_hold_until) === 0) return 'border-l-4 border-l-blue-300 bg-blue-50/60';
  return 'border-l-4 border-l-green-300 bg-green-50/60';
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

function SortArrow({ active, dir, secondary }: { active: boolean; dir: 'asc' | 'desc'; secondary?: boolean }) {
  if (!active) return null;
  return (
    <span className={`inline-flex items-center ml-0.5 ${secondary ? 'text-blue-400' : 'text-primary'}`}>
      {dir === 'asc' ? '▲' : '▼'}
      {secondary && <span className="text-[9px] ml-0.5 font-bold">2</span>}
    </span>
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

/* ── Sortable Column Header ── */

const ADT_SORT_COLUMNS: { key: string; label: string }[] = [
  { key: 'patient_name', label: 'Patient / Message' },
  { key: 'consumer_id', label: 'Consumer ID' },
  { key: 'date', label: 'Date' },
  { key: 'status', label: 'Status' },
  { key: 'hold_until', label: 'Hold Until' },
  { key: 'error_count', label: 'Validation' },
  { key: 'batch', label: 'Batch' },
];

const VIDES_SORT_COLUMNS: { key: string; label: string }[] = [
  { key: 'patient_name', label: 'Patient / Assessment' },
  { key: 'consumer_id', label: 'Consumer ID' },
  { key: 'date', label: 'Date' },
  { key: 'status', label: 'Status' },
  { key: 'hold_until', label: 'Hold Until' },
  { key: 'error_count', label: 'Validation' },
];

/* ── Main Component ── */

export default function PendingDashboard() {
  const { customerId, currentCustomer, currentAgency, brandColor } = useRole();
  const { isVIDES } = useSubmissionType();

  // VIDES and ADT use separate pending API endpoints
  const pendingApiBase = isVIDES ? '/api/pending/vides' : '/api/pending';
  const SORT_COLUMNS = isVIDES ? VIDES_SORT_COLUMNS : ADT_SORT_COLUMNS;

  // Data — server-side groups
  const [groups, setGroups] = useState<PatientGroup[]>([]);
  const [totalGroups, setTotalGroups] = useState(0);
  const [totalMessages, setTotalMessages] = useState(0);
  const [summary, setSummary] = useState<PendingSummary>({ holding: 0, awaiting_document: 0, flagged_for_review: 0, total_active: 0 });
  const [lockWarning, setLockWarning] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dbUnavailable, setDbUnavailable] = useState(false);

  // Expanded group messages cache: patient_id -> messages[]
  const [groupMessages, setGroupMessages] = useState<Map<number, PendingRecord[]>>(new Map());
  const [loadingGroups, setLoadingGroups] = useState<Set<number>>(new Set());

  // Filters + pagination + sort
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [sort, setSort] = useState<SortState>(DEFAULT_SORT);
  const [offset, setOffset] = useState(0);
  const limit = DEFAULT_LIMIT;

  // UI state
  const [expandedGroups, setExpandedGroups] = useState<Set<number>>(new Set());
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
  // Bulk Release Clean modal
  const [showBulkRelease, setShowBulkRelease] = useState(false);
  const [bulkReleaseLoading, setBulkReleaseLoading] = useState(false);
  const [bulkReleaseResult, setBulkReleaseResult] = useState<{ released_count: number } | null>(null);

  // Notification modal
  const [notifyModal, setNotifyModal] = useState<{
    mode: 'batch' | 'single';
    patientGroup?: PatientGroup;
    record?: PendingRecord;
  } | null>(null);
  const [notifyMessage, setNotifyMessage] = useState('');
  const [notifyLoading, setNotifyLoading] = useState(false);
  const [notifyError, setNotifyError] = useState<string | null>(null);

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

  // Fetch groups from API
  const fetchGroups = useCallback(async () => {
    if (!customerId) return;

    setLoading(true);
    setError(null);

    const params = new URLSearchParams();
    params.set('customer_id', String(customerId));
    params.set('limit', String(limit));
    params.set('offset', String(offset));

    // Add sort params
    if (sort.sort_by) { params.set('sort_by', sort.sort_by); params.set('sort_dir', sort.sort_dir); }
    if (sort.sort2_by) { params.set('sort2_by', sort.sort2_by); params.set('sort2_dir', sort.sort2_dir); }

    // Add filter params
    Object.entries(filters).forEach(([k, v]) => { if (v) params.set(k, v); });

    try {
      const res = await fetch(`${pendingApiBase}?${params.toString()}`);
      const data = await res.json();

      if (!res.ok) {
        setGroups([]);
        setTotalGroups(0);
        setTotalMessages(0);
        setSummary({ holding: 0, awaiting_document: 0, flagged_for_review: 0, total_active: 0 });
        setDbUnavailable(true);
        return;
      }

      setGroups(data.groups || []);
      setTotalGroups(data.total_groups || 0);
      setTotalMessages(data.total_messages || data.total_assessments || 0);
      setSummary(data.summary);
      setLockWarning(data.lock_warning ?? null);
      setDbUnavailable(data.db_unavailable === true);
    } catch (err) {
      setGroups([]);
      setTotalGroups(0);
      setTotalMessages(0);
      setSummary({ holding: 0, awaiting_document: 0, flagged_for_review: 0, total_active: 0 });
      setDbUnavailable(true);
    } finally {
      setLoading(false);
    }
  }, [customerId, filters, sort, offset, limit, pendingApiBase]);

  useEffect(() => {
    fetchGroups();
  }, [fetchGroups]);

  // Fetch individual messages for an expanded group
  const fetchGroupMessages = useCallback(async (patientId: number) => {
    if (!customerId) return;

    setLoadingGroups(prev => new Set(prev).add(patientId));

    try {
      const params = new URLSearchParams();
      params.set('customer_id', String(customerId));
      params.set('patient_id', String(patientId));

      const res = await fetch(`${pendingApiBase}?${params.toString()}`);
      const data = await res.json();

      if (res.ok && (data.messages || data.assessments)) {
        setGroupMessages(prev => new Map(prev).set(patientId, data.messages || data.assessments));
      }
    } catch {
      // Keep group expanded, just no messages
    } finally {
      setLoadingGroups(prev => {
        const next = new Set(prev);
        next.delete(patientId);
        return next;
      });
    }
  }, [customerId, pendingApiBase]);

  const updateFilter = useCallback((key: keyof Filters, value: string) => {
    setFilters(prev => ({ ...prev, [key]: value }));
    setOffset(0);
    // Clear expanded groups when filters change
    setExpandedGroups(new Set());
    setGroupMessages(new Map());
  }, []);

  function clearFilters() {
    setFilters(DEFAULT_FILTERS);
    setOffset(0);
    setExpandedGroups(new Set());
    setGroupMessages(new Map());
  }

  const hasActiveFilters = Object.values(filters).some(v => v !== '');

  // Sort handler — click for primary sort, Shift+click for secondary
  function handleColumnSort(columnKey: string, e: React.MouseEvent) {
    setOffset(0);
    setExpandedGroups(new Set());
    setGroupMessages(new Map());

    if (e.shiftKey && sort.sort_by && sort.sort_by !== columnKey) {
      // Shift+click: set secondary sort
      setSort(prev => ({
        ...prev,
        sort2_by: columnKey,
        sort2_dir: prev.sort2_by === columnKey
          ? (prev.sort2_dir === 'asc' ? 'desc' : 'asc')
          : 'asc',
      }));
    } else {
      // Normal click: set primary sort, clear secondary
      setSort(prev => ({
        sort_by: columnKey,
        sort_dir: prev.sort_by === columnKey
          ? (prev.sort_dir === 'asc' ? 'desc' : 'asc')
          : 'asc',
        sort2_by: '',
        sort2_dir: 'asc',
      }));
    }
  }

  // Toggle group expansion
  function toggleGroup(patientId: number) {
    setExpandedGroups(prev => {
      const next = new Set(prev);
      if (next.has(patientId)) {
        next.delete(patientId);
      } else {
        next.add(patientId);
        // Fetch messages if not already cached
        if (!groupMessages.has(patientId)) {
          fetchGroupMessages(patientId);
        }
      }
      return next;
    });
  }

  const [drawerPreflightErrors, setDrawerPreflightErrors] = useState<any[]>([]);

  async function openRecordDrawer(record: PendingRecord) {
    setSelectedRecord(record);
    setDrawerOpen(true);
    setDrawerPreflightErrors([]);

    try {
      const res = await fetch(`/api/pending/${record.id}`);
      if (res.ok) {
        const data = await res.json();
        setSelectedRecord(data.record);
        setDrawerPreflightErrors(data.preflightErrors || []);
      }
    } catch {
      // Keep existing record data if detail fetch fails
    }
  }

  function openAction(action: ActionDialog['action'], record: PendingRecord) {
    setOpenMenuId(null);
    setActionError(null);
    setActionDialog({ action, record });
  }

  function openGroupRelease(group: PatientGroup) {
    const messages = groupMessages.get(group.patient_id) || [];
    const first = messages[0];
    setActionError(null);
    setActionDialog({
      action: 'release_group',
      groupKey: String(group.patient_id),
      groupPatientName: group.patient_name,
      groupDate: group.earliest_date,
      groupCount: group.message_count,
      patientId: group.patient_id,
      record: first, // Use first message for patient_id + record_date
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
      user: 'current_user',
    };

    if (action === 'release_group') {
      body.patient_id = actionDialog.patientId || record?.patient_id;
      body.record_date = record?.record_date || actionDialog.groupDate;
    } else if (record) {
      body.id = record.id;
    }

    if (action === 'extend') body.days = extendDays;
    if (action === 'flag') body.reason = flagReason;

    try {
      const res = await fetch(pendingApiBase, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (res.status === 409) {
        const data = await res.json();
        setActionError(`${data.message || 'This record is locked by another user.'} Try again in a few minutes.`);
        setActionLoading(false);
        return;
      }

      if (!res.ok) throw new Error(`Action failed (${res.status})`);

      // Success — close dialog, refetch
      setActionDialog(null);
      setExtendDays(5);
      setFlagReason('');
      // Clear cached messages so they re-fetch
      setGroupMessages(new Map());
      fetchGroups();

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

  // Bulk Release Clean handlers
  async function executeBulkReleaseClean() {
    if (!customerId) return;
    setBulkReleaseLoading(true);
    try {
      const res = await fetch(pendingApiBase, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'bulk_release_clean',
          customer_id: customerId,
          user: 'current_user',
        }),
      });
      if (!res.ok) throw new Error(`Action failed (${res.status})`);
      const data = await res.json();
      setBulkReleaseResult({ released_count: data.released_count || 0 });
      setGroupMessages(new Map());
      fetchGroups();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Bulk release failed');
    } finally {
      setBulkReleaseLoading(false);
    }
  }

  // Notification handlers
  function openBatchNotify() {
    setNotifyMessage('');
    setNotifyError(null);
    setNotifyModal({ mode: 'batch' });
  }

  function openSingleNotify(group: PatientGroup) {
    setNotifyMessage('');
    setNotifyError(null);
    setNotifyModal({ mode: 'single', patientGroup: group });
  }

  function openRecordNotify(record: PendingRecord) {
    setNotifyMessage('');
    setNotifyError(null);
    setNotifyModal({ mode: 'single', record });
  }

  async function executeNotify() {
    if (!notifyModal || !customerId) return;
    setNotifyLoading(true);
    setNotifyError(null);

    try {
      const body: Record<string, unknown> = {
        customer_id: customerId,
        custom_message: notifyMessage.trim() || undefined,
      };

      if (notifyModal.mode === 'single') {
        body.patient_id = notifyModal.patientGroup?.patient_id || notifyModal.record?.patient_id;
      }

      const res = await fetch('/api/pending/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Notification failed (${res.status})`);
      }

      setNotifyModal(null);
      setNotifyMessage('');
    } catch (err) {
      setNotifyError(err instanceof Error ? err.message : 'Notification failed');
    } finally {
      setNotifyLoading(false);
    }
  }

  const agencyName = currentCustomer?.agency_name || currentAgency.name || 'the state agency';

  /* ── Render ── */
  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-5">

      {/* Page Header */}
      <PageHeader
        title={isVIDES ? 'VIDES Assessments Pending' : 'Pending Messages'}
        subtitle={isVIDES
          ? `VIDES assessments held ${holdDays} day${holdDays !== 1 ? 's' : ''} before SFTP upload to ${agencyName}`
          : `HL7 messages held ${holdDays} day${holdDays !== 1 ? 's' : ''} before submission to ${agencyName}`}
        icon={<HeroClockIcon className="w-6 h-6" />}
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={() => { setShowBulkRelease(true); setBulkReleaseResult(null); }}
              disabled={totalMessages === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium bg-green-600 text-white rounded hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <PaperAirplaneIcon className="w-3.5 h-3.5" />
              Release Clean
            </button>
            <button
              onClick={openBatchNotify}
              disabled={totalMessages === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <BellAlertIcon className="w-3.5 h-3.5" />
              Notify Users
            </button>
            <button
              onClick={() => setShowHoldDuration(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium bg-gray-800 text-white rounded hover:bg-gray-900 transition-colors"
            >
              <CalendarDaysIcon className="w-3.5 h-3.5" />
              Hold Duration
            </button>
          </div>
        }
      />

      {/* Lock Warning */}
      {lockWarning && <AlertBanner variant="warning" message={lockWarning} />}

      {/* DB Unavailable Warning */}
      {dbUnavailable && (
        <AlertBanner
          variant="info"
          message="Database connection unavailable. The pending queue will appear once the database is reachable."
        />
      )}

      {/* Error Banner */}
      {error && <AlertBanner variant="danger" message={error} />}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card>
          <div className="flex items-center gap-3">
            <div className="h-2 w-2 rounded-full bg-warning shrink-0" />
            <div>
              <p className="text-xs text-[var(--text-secondary)]">Holding</p>
              <p className="text-xl font-bold text-[var(--text-primary)]">{summary.holding ?? 0}</p>
            </div>
          </div>
        </Card>
        {isVIDES ? (
          <Card>
            <div className="flex items-center gap-3">
              <div className="h-2 w-2 rounded-full bg-success shrink-0" />
              <div>
                <p className="text-xs text-[var(--text-secondary)]">Ready to Release</p>
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                <p className="text-xl font-bold text-[var(--text-primary)]">{(summary as any).ready_to_release ?? 0}</p>
              </div>
            </div>
          </Card>
        ) : (
          <Card>
            <div className="flex items-center gap-3">
              <div className="h-2 w-2 rounded-full bg-primary shrink-0" />
              <div>
                <p className="text-xs text-[var(--text-secondary)]">Awaiting Document</p>
                <p className="text-xl font-bold text-[var(--text-primary)]">{summary.awaiting_document ?? 0}</p>
              </div>
            </div>
          </Card>
        )}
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
              {/* VIDES: show assessment type breakdown */}
              {isVIDES && (
                <div className="flex gap-2 mt-0.5 text-[10px]">
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  <span className="text-blue-600">{(summary as any).adult_count ?? 0} adult</span>
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  <span className="text-purple-600">{(summary as any).child_count ?? 0} child</span>
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  <span className="text-pink-600">{(summary as any).infant_count ?? 0} infant</span>
                </div>
              )}
            </div>
          </div>
        </Card>
      </div>

      {/* Filter Bar */}
      <div className="bg-surface rounded-lg border border-border p-4">
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-3 items-end">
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

          {/* Message Type / Assessment Type */}
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              {isVIDES ? 'Assessment Type' : 'Message Type'}
            </label>
            <select
              value={filters.message_type}
              onChange={e => updateFilter('message_type', e.target.value)}
              className="w-full px-2 py-1.5 text-sm rounded-md border border-border bg-surface text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-focus"
            >
              {isVIDES ? (
                <>
                  <option value="">All</option>
                  <option value="adult">Adult</option>
                  <option value="child">Child</option>
                  <option value="infant">Infant</option>
                </>
              ) : (
                <>
                  <option value="">All</option>
                  <option value="A01">A01 - Admission</option>
                  <option value="A03">A03 - Discharge</option>
                  <option value="A05">A05 - Pre-Admit</option>
                  <option value="A08">A08 - Update</option>
                </>
              )}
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

          {/* Validation */}
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Validation</label>
            <select
              value={filters.validation}
              onChange={e => updateFilter('validation', e.target.value)}
              className="w-full px-2 py-1.5 text-sm rounded-md border border-border bg-surface text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-focus"
            >
              <option value="">All</option>
              <option value="passed">Passed</option>
              <option value="failed">Has Errors</option>
              <option value="warnings_only">Warnings Only</option>
            </select>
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

      {/* Results info */}
      {!loading && totalGroups > 0 && (
        <div className="text-xs text-[var(--text-muted)] px-1">
          {totalGroups} patient group{totalGroups !== 1 ? 's' : ''} &middot; {totalMessages} total {isVIDES ? 'assessment' : 'message'}{totalMessages !== 1 ? 's' : ''}
          {sort.sort_by && (
            <span className="ml-2">
              Sorted by <span className="font-medium text-[var(--text-secondary)]">{SORT_COLUMNS.find(c => c.key === sort.sort_by)?.label || sort.sort_by}</span>
              {sort.sort_dir === 'desc' ? ' (desc)' : ' (asc)'}
              {sort.sort2_by && (
                <>, then <span className="font-medium text-[var(--text-secondary)]">{SORT_COLUMNS.find(c => c.key === sort.sort2_by)?.label || sort.sort2_by}</span>
                {sort.sort2_dir === 'desc' ? ' (desc)' : ' (asc)'}</>
              )}
            </span>
          )}
        </div>
      )}

      {/* Results Table */}
      <div className="bg-surface rounded-lg border border-border overflow-hidden">

        {/* Sortable column headers */}
        <div className={`hidden md:grid gap-2 px-4 py-2 text-xs font-medium text-[var(--text-secondary)] border-b border-border bg-surface-muted select-none ${
          isVIDES
            ? 'grid-cols-[2rem_1fr_8rem_7rem_6rem_6rem_6rem_8rem]'
            : 'grid-cols-[2rem_1fr_8rem_7rem_6rem_6rem_6rem_5rem]'
        }`}>
          <span>{/* chevron */}</span>
          {SORT_COLUMNS.map(col => (
            <span
              key={col.key}
              className="cursor-pointer hover:text-[var(--text-primary)] transition-colors"
              onClick={(e) => handleColumnSort(col.key, e)}
              title={`Sort by ${col.label}. Shift+click for secondary sort.`}
            >
              {col.label}
              <SortArrow active={sort.sort_by === col.key} dir={sort.sort_dir} />
              <SortArrow active={sort.sort2_by === col.key} dir={sort.sort2_dir} secondary />
            </span>
          ))}
          {/* Actions column header spacer — VIDES has fewer sort columns so needs explicit spacer */}
          {isVIDES && <span />}
        </div>

        {/* Loading state */}
        {loading && <LoadingSpinner />}

        {/* Empty state */}
        {!loading && groups.length === 0 && !error && (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <ClockIcon />
            <p className="mt-4 text-base font-medium text-[var(--text-primary)]">
              {isVIDES ? 'No assessments in the hold queue' : 'No messages in the hold queue'}
            </p>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              {isVIDES
                ? 'Assessments will appear here when VIDES records pass pre-flight validation and are staged.'
                : 'Messages will appear here when records enter the submission hold pool.'}
            </p>
          </div>
        )}

        {/* Grouped rows */}
        {!loading && groups.map(group => {
          const isExpanded = expandedGroups.has(group.patient_id);
          const messages = groupMessages.get(group.patient_id) || [];
          const isLoadingMessages = loadingGroups.has(group.patient_id);

          return (
            <div key={group.patient_id} className="border-b border-border last:border-b-0">

              {/* Group header row */}
              <div
                className={`grid gap-2 px-4 py-2.5 items-center hover:bg-surface-muted cursor-pointer transition-colors ${groupBorderClass(group)} ${
                  isVIDES
                    ? 'grid-cols-[2rem_1fr_8rem_7rem_6rem_6rem_6rem_8rem]'
                    : 'grid-cols-[2rem_1fr_8rem_7rem_6rem_6rem_6rem_5rem]'
                }`}
                onClick={() => toggleGroup(group.patient_id)}
              >
                <ChevronIcon expanded={isExpanded} />

                {/* Patient name + count + type */}
                <div className="min-w-0 overflow-hidden">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                    <span className="font-medium text-sm text-[var(--text-primary)] shrink-0">
                      {isVIDES
                        ? `${(group as any).assessment_count ?? group.message_count} assessment${((group as any).assessment_count ?? group.message_count) !== 1 ? 's' : ''}`
                        : `${group.message_count} message${group.message_count !== 1 ? 's' : ''}`}
                    </span>
                    <span className="text-sm text-[var(--text-muted)] truncate min-w-0">
                      ({group.patient_name} &mdash; {group.consumer_id} &mdash;{' '}
                      {isVIDES ? (
                        <span className={`font-medium ${
                          (group as any).primary_assessment_type === 'adult' ? 'text-blue-600' :
                          (group as any).primary_assessment_type === 'child' ? 'text-purple-600' :
                          (group as any).primary_assessment_type === 'infant' ? 'text-pink-600' :
                          'text-gray-600'
                        }`}>
                          {((group as any).primary_assessment_type || 'unknown').toUpperCase()}
                        </span>
                      ) : (
                        <span className={adtColor(group.primary_message_type).text + ' font-medium'}>
                          {group.primary_message_type_label}
                        </span>
                      )})
                    </span>
                  </div>
                  {/* VIDES: matching identifiers shown under patient line */}
                  {isVIDES && (
                    <div className="flex items-center gap-3 mt-0.5 text-xs text-[var(--text-muted)]">
                      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                      {(group as any).medicaid && <span>MCD: <span className="font-mono text-[var(--text-secondary)]">{(group as any).medicaid}</span></span>}
                      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                      {(group as any).ssn && <span>SSN: <span className="font-mono text-[var(--text-secondary)]">{(group as any).ssn}</span></span>}
                      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                      {(group as any).wams_person_id && <span>WaMS: <span className="font-mono text-[var(--text-secondary)]">{(group as any).wams_person_id}</span></span>}
                      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                      {!(group as any).medicaid && !(group as any).ssn && !(group as any).wams_person_id && <span className="text-danger">No matching identifiers</span>}
                    </div>
                  )}
                </div>

                {/* Consumer ID */}
                <span className="text-sm text-[var(--text-secondary)] truncate" title={group.consumer_id}>{group.consumer_id}</span>

                {/* Date */}
                <span className="text-sm text-[var(--text-secondary)]">{formatDate(group.earliest_date)}</span>

                {/* Worst status in group */}
                <StatusBadge status={group.worst_status} size="sm" />

                {/* Earliest hold until */}
                <div className="min-w-0">
                  {daysRemaining(group.earliest_hold_until) === 0 ? (
                    <span className="inline-flex items-center px-2 py-0.5 text-xs font-medium rounded-full bg-blue-100 text-blue-700">
                      Ready
                    </span>
                  ) : (
                    <>
                      <span className="text-xs text-[var(--text-secondary)] block truncate">
                        {formatDate(group.earliest_hold_until)}
                      </span>
                      <span className={`text-[10px] ${daysRemaining(group.earliest_hold_until) <= 1 ? 'text-danger' : 'text-[var(--text-muted)]'}`}>
                        {daysRemainingLabel(group.earliest_hold_until)}
                      </span>
                    </>
                  )}
                </div>

                {/* Validation summary */}
                <div className="min-w-0">
                  {group.error_count > 0 ? (
                    <StatusBadge status="failed" size="sm" fill label={`${group.error_count} Error${group.error_count !== 1 ? 's' : ''}`} />
                  ) : group.warning_count > 0 ? (
                    <StatusBadge status="warning" size="sm" fill label={`${group.warning_count} Warn`} />
                  ) : (
                    <StatusBadge status="passed" size="sm" fill />
                  )}
                </div>

                {/* Batch — ADT only (VIDES shows identifiers under patient name) */}
                {!isVIDES && (
                  <span className="text-xs text-[var(--text-muted)] font-mono truncate">
                    {group.preflight_batch_id ? `#${group.preflight_batch_id}` : '--'}
                  </span>
                )}

                {/* Actions column spacer for VIDES group rows */}
                {isVIDES && <span />}
              </div>

              {/* Expanded: loading indicator */}
              {isExpanded && isLoadingMessages && (
                <div className={`px-8 py-3 border-t border-border/50 ${groupDetailClasses(group)}`}>
                  <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                    <svg className="animate-spin h-3 w-3" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Loading messages...
                  </div>
                </div>
              )}

              {/* Expanded message rows */}
              {isExpanded && !isLoadingMessages && messages.map(record => (
                <div
                  key={record.id}
                  className={`grid gap-2 px-4 py-2 items-center cursor-pointer transition-colors border-t border-border/50 ${groupDetailClasses(group)} ${
                    isVIDES
                      ? 'grid-cols-[2rem_1fr_8rem_7rem_6rem_6rem_6rem_8rem]'
                      : 'grid-cols-[2rem_1fr_8rem_7rem_6rem_6rem_6rem_5rem]'
                  }`}
                  onClick={() => openRecordDrawer(record)}
                >
                  {/* Indent spacer */}
                  <span />

                  {/* Message/Assessment ID + type + preflight info */}
                  <div className="min-w-0 pl-4 overflow-hidden">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs text-[var(--text-muted)] shrink-0">{isVIDES ? 'Record' : 'Msg ID'}</span>
                      <span className="text-sm text-[var(--text-primary)] font-mono truncate min-w-0">
                        {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                        {isVIDES ? ((record as any).record_id || '(pending)') : (record.message_control_id || '(pending)')}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs text-[var(--text-muted)] shrink-0">Type</span>
                      {isVIDES ? (
                        <span className={`text-xs font-medium ${
                          (record as any).assessment_type === 'adult' ? 'text-blue-600' :
                          (record as any).assessment_type === 'child' ? 'text-purple-600' :
                          (record as any).assessment_type === 'infant' ? 'text-pink-600' :
                          'text-gray-600'
                        }`}>
                          {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                          {((record as any).assessment_type || 'unknown').toUpperCase()}
                          {(record as any).question_count ? ` — ${(record as any).question_count} questions` : ''}
                        </span>
                      ) : (
                        <span className={`text-xs font-medium ${adtColor(record.message_type).text}`}>
                          {record.message_type} — {record.message_type_label || record.message_type}
                        </span>
                      )}
                      {record.preflight_batch_id && (
                        <>
                          <span className="text-[var(--text-muted)]">&middot;</span>
                          <span className="text-[10px] text-[var(--text-muted)] font-mono">
                            Batch #{record.preflight_batch_id}
                            {record.preflight_id ? ` (${record.preflight_id})` : ''}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <span className="text-sm text-[var(--text-secondary)] truncate min-w-0">
                    {record.consumer_id}
                  </span>

                  <span className="text-sm text-[var(--text-secondary)] truncate min-w-0">
                    {formatDate(record.record_date)}
                  </span>

                  {/* Hold status */}
                  <StatusBadge status={record.hold_status} size="sm" />

                  {/* Hold until + days remaining */}
                  <div className="min-w-0">
                    {daysRemaining(record.hold_until) === 0 ? (
                      <span className="inline-flex items-center px-2 py-0.5 text-xs font-medium rounded-full bg-blue-100 text-blue-700">
                        Ready
                      </span>
                    ) : (
                      <>
                        <span className="text-xs text-[var(--text-secondary)] block truncate">
                          {formatDate(record.hold_until)}
                        </span>
                        <span className={`text-[10px] ${daysRemaining(record.hold_until) <= 1 ? 'text-danger' : 'text-[var(--text-muted)]'}`}>
                          {daysRemainingLabel(record.hold_until)}
                        </span>
                      </>
                    )}
                  </div>

                  {/* Validation — errors take priority over warnings */}
                  <div className="min-w-0">
                    {(record.preflight_error_count || 0) > 0 ? (
                      <StatusBadge status="failed" size="sm" fill label={`${record.preflight_error_count} Error${record.preflight_error_count !== 1 ? 's' : ''}`} />
                    ) : (record.preflight_warning_count || 0) > 0 ? (
                      <StatusBadge status="warning" size="sm" fill label={`${record.preflight_warning_count} Warn`} />
                    ) : (
                      <StatusBadge status={record.validation_status || 'passed'} size="sm" fill />
                    )}
                  </div>

                  {/* Actions */}
                  <div className="relative flex items-center gap-1" onClick={e => e.stopPropagation()} ref={openMenuId === record.id ? menuRef : undefined}>
                    <Button
                      variant="primary"
                      size="sm"
                      icon={<BellAlertIcon className="w-3.5 h-3.5" />}
                      onClick={() => openRecordNotify(record)}
                    >
                      Notify
                    </Button>
                    {/* Context menu — ADT only (VIDES uses the detail drawer instead) */}
                    {!isVIDES && (
                      <>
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
                      </>
                    )}
                  </div>
                </div>
              ))}

              {/* Release All button for expanded groups with 2+ messages */}
              {isExpanded && !isLoadingMessages && messages.length >= 2 && (
                <div className={`px-8 py-2 border-t border-border/50 ${groupDetailClasses(group)} flex justify-end gap-2`}>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={(e) => { e.stopPropagation(); openGroupRelease(group); }}
                  >
                    Release All ({messages.length})
                  </Button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Pagination */}
      {!loading && totalGroups > 0 && (
        <Pagination
          total={totalGroups}
          limit={limit}
          offset={offset}
          onChange={setOffset}
        />
      )}

      {/* Action Confirm Dialog */}
      {actionDialog && (
        <InteractionModal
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
          {/* Release single message/assessment */}
          {actionDialog.action === 'release' && actionDialog.record && (
            <p>
              {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
              Release <strong>{isVIDES ? (actionDialog.record as any).record_id : actionDialog.record.message_control_id}</strong>{' '}
              {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
              ({isVIDES ? (actionDialog.record as any).assessment_type?.toUpperCase() : actionDialog.record.message_type} for {actionDialog.record.patient_name})?
              {isVIDES
                ? ' This assessment will be included in the next SFTP upload batch.'
                : ' This message will be included in the next submission batch.'}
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
        </InteractionModal>
      )}

      {/* Detail Drawer */}
      <Drawer
        open={drawerOpen}
        onClose={() => { setDrawerOpen(false); setSelectedRecord(null); }}
        title={selectedRecord
          ? `${selectedRecord.patient_name || [selectedRecord.last_name, selectedRecord.first_name].filter(Boolean).join(', ') || 'Unknown'} — ${selectedRecord.consumer_id || '--'}`
          : 'Message Detail'}
      >
        {selectedRecord && (
          <div className="space-y-5">

            {/* Header: Patient + Message Type */}
            <div className="bg-gray-50 rounded-lg p-4 -mt-1">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-base font-bold text-[var(--text-primary)]">
                  {selectedRecord.patient_name || [selectedRecord.last_name, selectedRecord.first_name].filter(Boolean).join(', ') || 'Unknown'}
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

            {/* Data Currency — EHR source, preflight, and submission timestamps */}
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-2">Data Currency</h3>
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm">
                {/* NextGen: show most recent of create vs modify */}
                {(() => {
                  const ngTimestamp = selectedRecord.visit_ng_modified || selectedRecord.visit_ng_created || selectedRecord.patient_ng_modified || selectedRecord.patient_ng_created;
                  const label = selectedRecord.visit_ng_modified || selectedRecord.patient_ng_modified
                    ? 'Last Modified (NextGen)' : 'Created (NextGen)';
                  return (
                    <>
                      <dt className="text-[var(--text-secondary)]">{label}</dt>
                      <dd>
                        {ngTimestamp
                          ? <span className="text-[var(--text-primary)]">{formatDateTime(ngTimestamp)}</span>
                          : <span className="text-[var(--text-muted)] italic">Not available</span>}
                      </dd>
                    </>
                  );
                })()}

                <dt className="text-[var(--text-secondary)]">Preflight Batched</dt>
                <dd className="text-[var(--text-primary)]">
                  {selectedRecord.preflight_batched_at
                    ? formatDateTime(selectedRecord.preflight_batched_at)
                    : <span className="text-[var(--text-muted)] italic">Not preflighted</span>}
                </dd>

                <dt className="text-[var(--text-secondary)]">Sent to DBHDS</dt>
                <dd>
                  {selectedRecord.hl7_sent_at
                    ? <span className="text-[var(--text-primary)]">{formatDateTime(selectedRecord.hl7_sent_at)}</span>
                    : <span className="text-[var(--text-muted)] italic">Not sent</span>}
                </dd>
              </dl>
            </div>

            {/* Preflight Errors — detailed breakdown from preflight_error_status */}
            {drawerPreflightErrors.length > 0 && (
              <div className="bg-orange-50 border border-orange-200 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-3">
                  <ExclamationTriangleIcon className="w-5 h-5 text-orange-500" />
                  <h3 className="text-sm font-semibold text-orange-800">
                    Pre-flight Issues ({(() => {
                      const errors = drawerPreflightErrors.filter((e: any) => e.priority === 1).length;
                      const warnings = drawerPreflightErrors.filter((e: any) => e.priority > 1).length;
                      const parts = [];
                      if (errors > 0) parts.push(`${errors} error${errors !== 1 ? 's' : ''}`);
                      if (warnings > 0) parts.push(`${warnings} warning${warnings !== 1 ? 's' : ''}`);
                      return parts.join(', ') || drawerPreflightErrors.length;
                    })()})
                  </h3>
                  {selectedRecord.preflight_id && (
                    <span className="text-[10px] font-mono text-orange-500 ml-auto">{selectedRecord.preflight_id}</span>
                  )}
                </div>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-xs text-orange-700 border-b border-orange-200">
                      <th className="text-left py-1 pr-2">Field</th>
                      <th className="text-left py-1 pr-2">Error</th>
                      <th className="text-left py-1 pr-2">Current</th>
                      <th className="text-left py-1">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {drawerPreflightErrors.map((err: any) => (
                      <tr key={err.id} className="border-b border-orange-100 last:border-b-0">
                        <td className="py-1.5 pr-2 font-mono text-xs text-orange-900">{err.error_field}</td>
                        <td className="py-1.5 pr-2 text-xs text-orange-800">{err.error_message}</td>
                        <td className="py-1.5 pr-2 text-xs text-orange-600 font-mono">{err.original_value || '--'}</td>
                        <td className="py-1.5">
                          {err.status === 'fixed' ? (
                            <span className="inline-flex items-center px-1.5 py-0 text-[10px] font-medium rounded-full bg-green-100 text-green-700">Fixed</span>
                          ) : (
                            <span className="inline-flex items-center px-1.5 py-0 text-[10px] font-medium rounded-full bg-red-100 text-red-700">
                              {err.priority === 1 ? 'Fatal' : 'Warning'}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Fallback: Validation Errors from hold queue snapshot (when no preflight detail available) */}
            {drawerPreflightErrors.length === 0 && (selectedRecord.validation_status === 'failed' || selectedRecord.validation_passed === false) && (
              <div className="bg-orange-50 border border-orange-200 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <ExclamationTriangleIcon className="w-5 h-5 text-orange-500" />
                  <h3 className="text-sm font-semibold text-orange-800">Validation Errors — Needs Correction</h3>
                </div>
                {selectedRecord.validation_errors_json ? (
                  <ul className="space-y-1.5">
                    {(Array.isArray(selectedRecord.validation_errors_json)
                      ? selectedRecord.validation_errors_json
                      : typeof selectedRecord.validation_errors_json === 'string'
                        ? (() => { try { return JSON.parse(selectedRecord.validation_errors_json); } catch { return []; } })()
                        : []
                    ).map((err: any, i: number) => (
                      <li key={i} className="text-sm text-orange-900 flex items-start gap-2">
                        <span className="shrink-0 mt-0.5 text-orange-400">&#x2022;</span>
                        {typeof err === 'string' ? err : `${err.field || err.code || 'Error'}: ${err.message || JSON.stringify(err)}`}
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
                <dd className="text-[var(--text-primary)]">{selectedRecord.hold_extensions ?? 0}</dd>

                {selectedRecord.preflight_batch_id && (
                  <>
                    <dt className="text-[var(--text-secondary)]">Preflight Batch</dt>
                    <dd className="text-[var(--text-primary)] font-mono text-xs">
                      #{selectedRecord.preflight_batch_id}
                      {selectedRecord.preflight_id ? ` (${selectedRecord.preflight_id})` : ''}
                    </dd>
                  </>
                )}
              </dl>
            </div>

            {/* Document Gate — ADT only. For VIDES, the assessment itself is the document. */}
            {isVIDES ? (
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-2">Assessment Document</h3>
                <div className="flex items-center gap-2">
                  <StatusBadge status="passed" size="sm" label="Present" />
                  <span className="text-xs text-[var(--text-muted)]">
                    VIDES assessment is the submission document
                  </span>
                </div>
              </div>
            ) : (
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
            )}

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
                variant="primary"
                size="sm"
                onClick={() => { setDrawerOpen(false); openRecordNotify(selectedRecord); }}
              >
                <BellAlertIcon className="w-3.5 h-3.5 mr-1 inline" />
                Notify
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
      <InteractionModal
        open={showHoldDuration}
        onClose={() => setShowHoldDuration(false)}
        onConfirm={() => setShowHoldDuration(false)}
        title="Hold Duration"
        icon={<CalendarDaysIcon className="w-5 h-5" />}
        confirmLabel="Save"
        maxWidth="max-w-sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-[var(--text-secondary)]">
            Set the default number of days new messages are held in the pending queue before automatic release.
          </p>

          <div>
            <label className="block text-sm font-medium text-[var(--text-primary)] mb-2">Days to Hold</label>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={0}
                max={7}
                value={holdDays}
                onChange={(e) => setHoldDays(Number(e.target.value))}
                className="flex-1 accent-gray-800"
              />
              <span className="text-2xl font-bold text-[var(--text-primary)] w-8 text-center">{holdDays}</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex-1 flex justify-between text-xs text-[var(--text-muted)] mt-1">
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
        </div>
      </InteractionModal>

      {/* Notification Modal */}
      <InteractionModal
        open={!!notifyModal}
        onClose={() => { setNotifyModal(null); setNotifyMessage(''); setNotifyError(null); }}
        onConfirm={executeNotify}
        title={notifyModal?.mode === 'batch' ? 'Notify All Users' : `Notify User — ${notifyModal?.patientGroup?.patient_name || notifyModal?.record?.patient_name || ''}`}
        icon={<BellAlertIcon className="w-5 h-5" />}
        confirmLabel={notifyModal?.mode === 'batch' ? 'Send All Notifications' : 'Send Notification'}
        confirmVariant="primary"
        confirmIcon={<PaperAirplaneIcon className="w-4 h-4" />}
        maxWidth="max-w-lg"
        loading={notifyLoading}
        error={notifyError}
      >
        <div className="space-y-4">
          {notifyModal?.mode === 'batch' ? (
            <>
              <p className="text-sm text-[var(--text-secondary)]">
                Send task notifications to NextGen users for all <strong>{totalMessages}</strong> pending messages
                across <strong>{totalGroups}</strong> patient groups.
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                One task per patient will be created in NextGen, assigned to the clinician who last modified the record.
                Patients who already have an active notification will be skipped.
              </p>
            </>
          ) : (
            <p className="text-sm text-[var(--text-secondary)]">
              Send a task notification to the NextGen clinician responsible for{' '}
              <strong>{notifyModal?.patientGroup?.patient_name || notifyModal?.record?.patient_name}</strong>
              {notifyModal?.patientGroup?.consumer_id && ` (${notifyModal.patientGroup.consumer_id})`}
              {notifyModal?.record?.consumer_id && ` (${notifyModal.record.consumer_id})`}.
            </p>
          )}

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Custom Message <span className="text-[var(--text-muted)]">(optional)</span>
            </label>
            <textarea
              value={notifyMessage}
              onChange={e => setNotifyMessage(e.target.value)}
              rows={3}
              placeholder="Add context for the clinician — e.g., which fields need correction, supporting documents needed..."
              className="w-full px-3 py-2 text-sm rounded-md border border-border bg-surface text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-focus resize-none"
            />
          </div>

          {notifyModal?.patientGroup && (notifyModal.patientGroup.error_count > 0 || notifyModal.patientGroup.warning_count > 0) && (
            <div className="text-xs text-[var(--text-muted)] bg-surface-muted rounded-md p-2">
              The notification will include: {notifyModal.patientGroup.error_count > 0 && `${notifyModal.patientGroup.error_count} error${notifyModal.patientGroup.error_count !== 1 ? 's' : ''}`}
              {notifyModal.patientGroup.error_count > 0 && notifyModal.patientGroup.warning_count > 0 && ', '}
              {notifyModal.patientGroup.warning_count > 0 && `${notifyModal.patientGroup.warning_count} warning${notifyModal.patientGroup.warning_count !== 1 ? 's' : ''}`}
              {' '}from pre-flight validation.
            </div>
          )}
        </div>
      </InteractionModal>

      {/* Bulk Release Clean confirmation modal */}
      <InteractionModal
        open={showBulkRelease}
        onClose={() => setShowBulkRelease(false)}
        onConfirm={bulkReleaseResult ? undefined : executeBulkReleaseClean}
        title={bulkReleaseResult ? 'Records Released' : 'Release Clean Records'}
        confirmLabel="Release All Clean"
        confirmVariant="success"
        confirmIcon={<PaperAirplaneIcon className="w-4 h-4" />}
        loading={bulkReleaseLoading}
        error={actionError}
      >
        {bulkReleaseResult ? (
          <div className="space-y-2">
            <p className="text-sm text-green-700 bg-green-50 rounded-lg p-3">
              {bulkReleaseResult.released_count} record{bulkReleaseResult.released_count !== 1 ? 's' : ''} released for submission.
            </p>
            <p className="text-xs text-gray-500">
              These records are now available for batch creation on the Batches page.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-gray-700">
              Release all records that have <span className="font-semibold">no errors</span> and are currently in <span className="font-semibold">holding</span> status?
            </p>
            <div className="bg-gray-50 rounded-lg p-3 text-xs text-gray-600 space-y-1">
              <p>Records with fatal validation errors will not be released.</p>
              <p>Records awaiting documents or flagged for review will not be released.</p>
              <p>Released records will be available for the next batch submission.</p>
            </div>
          </div>
        )}
      </InteractionModal>
    </div>
  );
}
