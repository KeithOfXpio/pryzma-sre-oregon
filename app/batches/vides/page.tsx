'use client';

/* /app/batches/vides/page.tsx — VIDES Batch History
 *
 * PURPOSE: Shows the history of VIDES assessment batches submitted
 * to WaMS via SFTP. Staff can review per-batch assessment breakdowns,
 * SFTP file paths, and WaMS response statuses.
 *
 * VIDES-ONLY — no isVIDES guards. ADT batch history lives at /batches/adt/.
 * API target: /api/vides/batches  (Phase 3 moves to /api/vides/batches)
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
  Pagination,
  Drawer,
  AlertBanner,
  InteractionModal,
} from '@/components/ui';
import {
  ArchiveBoxIcon,
  ArrowPathIcon,
  CheckCircleIcon,
  XCircleIcon,
  ClockIcon,
  ChevronRightIcon,
  ServerStackIcon,
  DocumentTextIcon,
  CloudArrowUpIcon,
} from '@heroicons/react/24/outline';

/* ── Types ──────────────────────────────────────────────────────────── */

type AssessmentType = 'adult' | 'child' | 'infant';

type BatchStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'partial';
type ResponseStatus = 'accepted' | 'partial_reject' | 'pending_response';

interface VidesBatch {
  id: number;
  batch_id: string;
  status: BatchStatus;
  total_assessments: number;
  adult_count: number;
  child_count: number;
  infant_count: number;
  accepted_count: number;
  rejected_count: number;
  sftp_file_path: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
  response_status: ResponseStatus | null;
}

interface VidesBatchAssessment {
  id: number;
  record_id: string;
  patient_name: string;
  consumer_id: string;
  assessment_type: AssessmentType;
  question_count: number;
  status: string;
  json_file_name: string;
  sent_at: string | null;
  response_received_at: string | null;
  response_code: string | null;
  response_message: string | null;
  medicaid: string | null;
  ssn: string | null;
  wams_person_id: string | null;
}

interface BatchDetail {
  batch: VidesBatch;
  assessments: VidesBatchAssessment[];
  summary: {
    total: number;
    accepted: number;
    rejected: number;
    pending: number;
  };
}

/* ── Constants ──────────────────────────────────────────────────────── */

const ASSESSMENT_COLORS: Record<AssessmentType, { dot: string; label: string; text: string; bg: string }> = {
  adult:  { dot: 'bg-teal-500',   label: 'Adult',  text: 'text-teal-700',   bg: 'bg-teal-50'   },
  child:  { dot: 'bg-blue-500',   label: 'Child',  text: 'text-blue-700',   bg: 'bg-blue-50'   },
  infant: { dot: 'bg-purple-500', label: 'Infant', text: 'text-purple-700', bg: 'bg-purple-50' },
};

const BATCH_STATUS_COLORS: Record<BatchStatus, string> = {
  pending:    'yellow',
  processing: 'blue',
  completed:  'green',
  failed:     'red',
  partial:    'orange',
};

const RESPONSE_STATUS_COLORS: Record<ResponseStatus, string> = {
  accepted:        'green',
  partial_reject:  'orange',
  pending_response:'yellow',
};

const PAGE_SIZE = 20;

/* ── Helpers ────────────────────────────────────────────────────────── */

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function duration(start: string | null, end: string | null): string {
  if (!start || !end) return '—';
  const ms = new Date(end).getTime() - new Date(start).getTime();
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.round(ms / 60000)}m`;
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

function BatchStatusBadge({ status }: { status: BatchStatus }) {
  const color = BATCH_STATUS_COLORS[status] ?? 'gray';
  return (
    <StatusBadge color={color as 'yellow' | 'blue' | 'green' | 'red' | 'gray'}>
      {status}
    </StatusBadge>
  );
}

function ResponseStatusBadge({ status }: { status: ResponseStatus | null }) {
  if (!status) return <span className="text-xs text-gray-400">—</span>;
  const color = RESPONSE_STATUS_COLORS[status] ?? 'gray';
  return (
    <StatusBadge color={color as 'green' | 'yellow' | 'gray'}>
      {status.replace(/_/g, ' ')}
    </StatusBadge>
  );
}

/* ── Main Component ─────────────────────────────────────────────────── */

export default function VidesBatchesPage() {
  const { customerId } = useRole();
  const { color }      = useSubmissionType();

  /* list */
  const [batches, setBatches]   = useState<VidesBatch[]>([]);
  const [total, setTotal]       = useState(0);
  const [loading, setLoading]   = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);

  /* filters / pagination */
  const [searchQuery, setSearchQuery]     = useState('');
  const [statusFilter, setStatusFilter]   = useState<string>('all');
  const [currentPage, setCurrentPage]     = useState(1);

  /* detail drawer */
  const [selectedBatch, setSelectedBatch] = useState<VidesBatch | null>(null);
  const [batchDetail, setBatchDetail]     = useState<BatchDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [drawerOpen, setDrawerOpen]       = useState(false);

  /* action message */
  const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  /* ── Fetch list ─────────────────────────────────────────────────── */

  const fetchBatches = useCallback(async () => {
    if (!customerId) return;
    setLoading(true);
    setDataError(null);
    try {
      const params = new URLSearchParams({
        customer_id: String(customerId),
        limit:  String(PAGE_SIZE),
        offset: String((currentPage - 1) * PAGE_SIZE),
      });
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (searchQuery)            params.set('search', searchQuery);

      const res  = await fetch(`/api/vides/batches?${params}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load batches');
      setBatches(data.batches ?? []);
      setTotal(data.total ?? 0);
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [customerId, currentPage, statusFilter, searchQuery]);

  useEffect(() => { fetchBatches(); }, [fetchBatches]);

  /* ── Fetch detail ───────────────────────────────────────────────── */

  const openDetail = async (batch: VidesBatch) => {
    setSelectedBatch(batch);
    setDrawerOpen(true);
    setDetailLoading(true);
    setBatchDetail(null);
    try {
      const res  = await fetch(`/api/vides/batches?customer_id=${customerId}&id=${batch.batch_id}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load batch detail');
      setBatchDetail({
        batch:       data.batch,
        assessments: data.assessments ?? [],
        summary:     data.summary ?? { total: 0, accepted: 0, rejected: 0, pending: 0 },
      });
    } catch (err) {
      setActionMessage({ type: 'error', text: err instanceof Error ? err.message : 'Failed to load batch detail' });
    } finally {
      setDetailLoading(false);
    }
  };

  const totalPages = Math.ceil(total / PAGE_SIZE);

  /* ── Generate Batch state ───────────────────────────────────────── */

  const [previewLoading, setPreviewLoading] = useState(false);
  const [batchPreview, setBatchPreview] = useState<{
    adult: number; child: number; infant: number; total: number;
    customerName: string; csbCode: string;
  } | null>(null);
  const [confirmOpen, setConfirmOpen]     = useState(false);
  const [generating, setGenerating]       = useState(false);
  const [noRecordsReason, setNoRecordsReason] = useState<string | null>(null);

  const handleGenerateBatch = async () => {
    if (!customerId) return;
    setPreviewLoading(true);
    setNoRecordsReason(null);
    setActionMessage(null);
    try {
      const res  = await fetch(`/api/vides/batches?preview=true&customer_id=${customerId}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to check queue');
      if (data.total === 0) {
        setNoRecordsReason(data.reason || 'No records are ready for batch submission.');
      } else {
        setBatchPreview(data);
        setConfirmOpen(true);
      }
    } catch (err) {
      setActionMessage({ type: 'error', text: err instanceof Error ? err.message : 'Failed to check queue' });
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleConfirmBatch = async () => {
    if (!customerId || !batchPreview) return;
    setGenerating(true);
    try {
      const res  = await fetch('/api/vides/batches', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ customer_id: customerId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Batch creation failed');
      setConfirmOpen(false);
      setBatchPreview(null);
      const { adultCount: a, childCount: c, infantCount: i, totalAssessments: t, batchId } = data;
      setActionMessage({
        type: 'success',
        text: `Batch ${batchId} submitted — ${t} assessment${t !== 1 ? 's' : ''} (${a} adult, ${c} child, ${i} infant). Awaiting WaMS response.`,
      });
      fetchBatches();
    } catch (err) {
      setActionMessage({ type: 'error', text: err instanceof Error ? err.message : 'Batch submission failed' });
    } finally {
      setGenerating(false);
    }
  };

  /* ── JSX ────────────────────────────────────────────────────────── */

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <PageHeader
        icon={<ArchiveBoxIcon className="w-7 h-7" />}
        title="VIDES Batch History"
        subtitle="Review submitted assessment batches and WaMS SFTP response status"
        accentColor={color ?? '#065f46'}
        backHref="/pipeline/vides"
        backLabel="VIDES Pipeline"
        actions={
          <div className="flex items-center gap-2">
            <Button variant="neutral" onClick={fetchBatches} disabled={loading}>
              <ArrowPathIcon className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            <Button
              variant="primary"
              onClick={handleGenerateBatch}
              disabled={previewLoading || generating}
            >
              <CloudArrowUpIcon className={`w-4 h-4 ${previewLoading ? 'animate-pulse' : ''}`} />
              {previewLoading ? 'Checking…' : 'Generate Batch'}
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

      {/* No batchable records — shown when Generate Batch finds nothing to submit */}
      {noRecordsReason && (
        <AlertBanner
          variant="warning"
          message={noRecordsReason}
          onDismiss={() => setNoRecordsReason(null)}
          className="mb-4"
        />
      )}

      {/* Filters */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-4 mb-4">
        <div className="flex flex-wrap items-center gap-3">
          <SearchInput
            value={searchQuery}
            onChange={val => { setSearchQuery(val); setCurrentPage(1); }}
            placeholder="Search batch ID, SFTP path…"
            className="flex-1 min-w-[240px]"
          />
          <select
            value={statusFilter}
            onChange={e => { setStatusFilter(e.target.value); setCurrentPage(1); }}
            className="text-sm border border-gray-200 rounded px-2 py-1.5 text-gray-700"
          >
            <option value="all">All Statuses</option>
            <option value="completed">Completed</option>
            <option value="partial">Partial</option>
            <option value="failed">Failed</option>
            <option value="processing">Processing</option>
            <option value="pending">Pending</option>
          </select>
          <span className="text-sm text-gray-400">{total} batch{total !== 1 ? 'es' : ''}</span>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg shadow-md overflow-hidden">
        {/* Header */}
        <div className="grid grid-cols-[1fr_100px_120px_120px_140px_120px_100px] gap-4 px-4 py-2 bg-gray-50 border-b border-gray-200 text-xs font-medium text-gray-500 uppercase tracking-wide">
          <div>Batch</div>
          <div className="text-right">Assessments</div>
          <div>Types</div>
          <div>SFTP Status</div>
          <div>WaMS Response</div>
          <div>Completed</div>
          <div className="text-right">Duration</div>
        </div>

        {loading ? (
          <div className="p-12 text-center text-gray-400">
            <ArrowPathIcon className="w-8 h-8 animate-spin mx-auto mb-2" />
            Loading batches…
          </div>
        ) : dataError ? (
          <div className="p-12 text-center text-red-500">{dataError}</div>
        ) : batches.length === 0 ? (
          <div className="p-12 text-center text-gray-400">
            <ArchiveBoxIcon className="w-12 h-12 mx-auto mb-3 text-gray-200" />
            <p className="font-medium text-gray-500">No batches yet</p>
            <p className="text-sm mt-1">Run the VIDES pipeline to create the first batch.</p>
          </div>
        ) : (
          <div>
            {batches.map(batch => (
              <div key={batch.id} className="grid grid-cols-[1fr_100px_120px_120px_140px_120px_100px] gap-4 px-4 py-3 border-b border-gray-100 last:border-0 items-center hover:bg-gray-50 transition-colors">
                {/* Batch ID */}
                <div>
                  <button
                    onClick={() => openDetail(batch)}
                    className="text-sm font-mono font-semibold text-blue-700 hover:underline text-left"
                  >
                    {batch.batch_id}
                  </button>
                  <div className="text-xs text-gray-400 mt-0.5">{formatDate(batch.created_at)}</div>
                  {batch.sftp_file_path && (
                    <div className="text-xs text-gray-400 truncate max-w-[200px] mt-0.5" title={batch.sftp_file_path}>
                      <ServerStackIcon className="w-3 h-3 inline mr-1" />
                      {batch.sftp_file_path.split('/').pop()}
                    </div>
                  )}
                </div>

                {/* Assessments */}
                <div className="text-right">
                  <span className="text-sm font-semibold text-gray-700">{batch.total_assessments}</span>
                  {batch.rejected_count > 0 && (
                    <div className="text-xs text-red-500">{batch.rejected_count} rejected</div>
                  )}
                  {batch.accepted_count > 0 && (
                    <div className="text-xs text-green-600">{batch.accepted_count} accepted</div>
                  )}
                </div>

                {/* Type breakdown */}
                <div className="flex flex-col gap-0.5">
                  {batch.adult_count  > 0 && (
                    <span className="text-xs flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-teal-500" />
                      {batch.adult_count} adult
                    </span>
                  )}
                  {batch.child_count  > 0 && (
                    <span className="text-xs flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-blue-500" />
                      {batch.child_count} child
                    </span>
                  )}
                  {batch.infant_count > 0 && (
                    <span className="text-xs flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-purple-500" />
                      {batch.infant_count} infant
                    </span>
                  )}
                </div>

                {/* SFTP status */}
                <div>
                  <BatchStatusBadge status={batch.status} />
                </div>

                {/* WaMS response */}
                <div>
                  <ResponseStatusBadge status={batch.response_status} />
                </div>

                {/* Completed */}
                <div className="text-xs text-gray-500">{formatDateTime(batch.completed_at)}</div>

                {/* Duration */}
                <div className="text-right text-xs text-gray-500">
                  {duration(batch.started_at, batch.completed_at)}
                  <div className="mt-1">
                    <Button variant="ghost" size="sm" onClick={() => openDetail(batch)}>
                      <ChevronRightIcon className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="px-4 py-3 border-t border-gray-100">
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={setCurrentPage}
              totalItems={total}
              pageSize={PAGE_SIZE}
            />
          </div>
        )}
      </div>

      {/* Generate Batch confirmation modal */}
      <InteractionModal
        open={confirmOpen}
        onClose={() => { setConfirmOpen(false); setBatchPreview(null); }}
        onConfirm={handleConfirmBatch}
        title="Submit VIDES Batch to DBHDS"
        confirmLabel="Submit Batch"
        confirmVariant="primary"
        confirmIcon={<CloudArrowUpIcon className="w-4 h-4" />}
        loading={generating}
        maxWidth="max-w-sm"
      >
        {batchPreview && (
          <div className="space-y-4">
            <p className="text-sm text-gray-700">
              This will upload{' '}
              <strong>{batchPreview.total} assessment{batchPreview.total !== 1 ? 's' : ''}</strong>{' '}
              to DBHDS WaMS via SFTP for{' '}
              <strong>{batchPreview.customerName}</strong> (CSB {batchPreview.csbCode}).
            </p>

            <div className="bg-gray-50 rounded-lg p-3 space-y-1.5">
              {batchPreview.adult > 0 && (
                <div className="flex items-center gap-2 text-sm text-teal-700">
                  <span className="w-2 h-2 rounded-full bg-teal-500 flex-shrink-0" />
                  {batchPreview.adult} adult assessment{batchPreview.adult !== 1 ? 's' : ''}
                </div>
              )}
              {batchPreview.child > 0 && (
                <div className="flex items-center gap-2 text-sm text-blue-700">
                  <span className="w-2 h-2 rounded-full bg-blue-500 flex-shrink-0" />
                  {batchPreview.child} child assessment{batchPreview.child !== 1 ? 's' : ''}
                </div>
              )}
              {batchPreview.infant > 0 && (
                <div className="flex items-center gap-2 text-sm text-purple-700">
                  <span className="w-2 h-2 rounded-full bg-purple-500 flex-shrink-0" />
                  {batchPreview.infant} infant assessment{batchPreview.infant !== 1 ? 's' : ''}
                </div>
              )}
            </div>

            <p className="text-xs text-gray-500 leading-relaxed">
              Once submitted, individual record acceptance or rejection is determined
              by the WaMS response file. Records remain pending until DBHDS responds.
            </p>
          </div>
        )}
      </InteractionModal>

      {/* Batch Detail Drawer */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={selectedBatch ? `Batch ${selectedBatch.batch_id}` : 'Batch Detail'}
        width="lg"
      >
        {detailLoading ? (
          <div className="py-12 text-center text-gray-400">
            <ArrowPathIcon className="w-8 h-8 animate-spin mx-auto mb-2" />
            Loading batch detail…
          </div>
        ) : batchDetail ? (
          <BatchDetailPanel detail={batchDetail} />
        ) : null}
      </Drawer>
    </div>
  );
}

/* ── BatchDetailPanel ───────────────────────────────────────────────── */

function BatchDetailPanel({ detail }: { detail: BatchDetail }) {
  const { batch, assessments, summary } = detail;
  const [typeFilter, setTypeFilter]     = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const filtered = assessments.filter(a => {
    if (typeFilter   !== 'all' && a.assessment_type !== typeFilter)   return false;
    if (statusFilter !== 'all' && a.status          !== statusFilter) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Batch summary */}
      <div className="bg-gray-50 rounded-lg p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-gray-500 uppercase tracking-wide">Batch ID</p>
            <p className="text-sm font-mono font-semibold text-gray-800 mt-0.5">{batch.batch_id}</p>
          </div>
          <div className="text-right">
            <BatchStatusBadge status={batch.status} />
            {batch.response_status && (
              <div className="mt-1">
                <ResponseStatusBadge status={batch.response_status} />
              </div>
            )}
          </div>
        </div>

        {/* Stats row */}
        <div className="grid grid-cols-4 gap-3">
          {[
            { label: 'Total',    value: summary.total,    color: 'text-gray-700'  },
            { label: 'Accepted', value: summary.accepted, color: 'text-green-600' },
            { label: 'Rejected', value: summary.rejected, color: 'text-red-600'   },
            { label: 'Pending',  value: summary.pending,  color: 'text-yellow-600' },
          ].map(s => (
            <div key={s.label} className="text-center">
              <p className={`text-lg font-bold ${s.color}`}>{s.value}</p>
              <p className="text-xs text-gray-400">{s.label}</p>
            </div>
          ))}
        </div>

        {/* Type breakdown */}
        <div className="flex gap-4">
          {batch.adult_count  > 0 && (
            <span className="flex items-center gap-1 text-sm text-teal-700">
              <span className="w-2 h-2 rounded-full bg-teal-500" />
              {batch.adult_count} adult
            </span>
          )}
          {batch.child_count  > 0 && (
            <span className="flex items-center gap-1 text-sm text-blue-700">
              <span className="w-2 h-2 rounded-full bg-blue-500" />
              {batch.child_count} child
            </span>
          )}
          {batch.infant_count > 0 && (
            <span className="flex items-center gap-1 text-sm text-purple-700">
              <span className="w-2 h-2 rounded-full bg-purple-500" />
              {batch.infant_count} infant
            </span>
          )}
        </div>
      </div>

      {/* SFTP path */}
      {batch.sftp_file_path && (
        <div>
          <p className="text-xs text-gray-500 uppercase tracking-wide mb-1 flex items-center gap-1">
            <ServerStackIcon className="w-3.5 h-3.5" />
            SFTP File Path
          </p>
          <code className="block text-xs font-mono bg-gray-50 border border-gray-200 rounded px-3 py-2 text-gray-600 break-all">
            {batch.sftp_file_path}
          </code>
        </div>
      )}

      {/* Timing */}
      <div className="grid grid-cols-2 gap-4 text-sm">
        <div>
          <p className="text-xs text-gray-400">Started</p>
          <p className="text-gray-700">{formatDateTime(batch.started_at)}</p>
        </div>
        <div>
          <p className="text-xs text-gray-400">Completed</p>
          <p className="text-gray-700">{formatDateTime(batch.completed_at)}</p>
        </div>
      </div>

      {/* Assessments */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-gray-700 flex items-center gap-1">
            <DocumentTextIcon className="w-4 h-4" />
            Assessments ({assessments.length})
          </h3>
          <div className="flex gap-2">
            <select
              value={typeFilter}
              onChange={e => setTypeFilter(e.target.value)}
              className="text-xs border border-gray-200 rounded px-2 py-1 text-gray-600"
            >
              <option value="all">All Types</option>
              <option value="adult">Adult</option>
              <option value="child">Child</option>
              <option value="infant">Infant</option>
            </select>
            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value)}
              className="text-xs border border-gray-200 rounded px-2 py-1 text-gray-600"
            >
              <option value="all">All Statuses</option>
              <option value="accepted">Accepted</option>
              <option value="rejected">Rejected</option>
              <option value="sent">Sent</option>
              <option value="pending_response">Pending</option>
            </select>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="py-6 text-center text-gray-400 text-sm">No assessments match the filters.</div>
        ) : (
          <div className="space-y-2">
            {filtered.map(a => {
              const responseOk = a.response_code && ['200', '201', 'AA'].includes(a.response_code);
              const responseErr = a.response_code && !responseOk;

              return (
                <div key={a.id} className="border border-gray-200 rounded-lg p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="text-sm font-medium text-gray-800">{a.patient_name}</span>
                        <span className="text-xs text-gray-400">{a.consumer_id}</span>
                        <AssessmentTypePill type={a.assessment_type} />
                      </div>
                      <div className="text-xs text-gray-500">
                        {a.record_id} · {a.question_count} questions
                      </div>
                      <div className="text-xs text-gray-400 font-mono mt-0.5 truncate">{a.json_file_name}</div>

                      {/* Identifiers */}
                      <div className="flex gap-3 mt-1 text-xs text-gray-400">
                        {a.medicaid && <span>Med: {a.medicaid}</span>}
                        {a.wams_person_id && <span>WaMS: {a.wams_person_id}</span>}
                      </div>

                      {/* Response */}
                      {(a.response_code || a.response_message) && (
                        <div className={`mt-1.5 text-xs ${responseErr ? 'text-red-600' : 'text-green-600'}`}>
                          {responseOk && <CheckCircleIcon className="w-3.5 h-3.5 inline mr-1" />}
                          {responseErr && <XCircleIcon className="w-3.5 h-3.5 inline mr-1" />}
                          {a.response_code && <code className="mr-1">{a.response_code}</code>}
                          {a.response_message}
                        </div>
                      )}
                      {a.sent_at && (
                        <div className="text-xs text-gray-400 mt-0.5 flex items-center gap-1">
                          <ClockIcon className="w-3 h-3" />
                          Sent {formatDateTime(a.sent_at)}
                          {a.response_received_at && ` · Response ${formatDateTime(a.response_received_at)}`}
                        </div>
                      )}
                    </div>

                    {/* Status badge */}
                    <div className="flex-shrink-0">
                      <StatusBadge color={
                        a.status === 'accepted' ? 'green' :
                        a.status === 'rejected' ? 'red'   :
                        a.status === 'sent'     ? 'blue'  : 'yellow'
                      }>
                        {a.status.replace(/_/g, ' ')}
                      </StatusBadge>
                    </div>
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
