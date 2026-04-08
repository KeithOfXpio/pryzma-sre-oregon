'use client';

/* Batch History — /batches
 *
 * PIPELINE ROLE: HISTORY — view past submission batches.
 *
 * ADT mode: Shows HL7 submission batches with ACK/NAK message status.
 * VIDES mode: Shows VIDES SFTP upload batches with WaMS response status.
 */

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  FileText,
  CheckCircle,
  XCircle,
  Clock,
  Download,
  RefreshCw,
  AlertTriangle,
  Search,
  Send,
  Mail,
  CheckCheck,
  Ban,
  Upload,
} from 'lucide-react';
import PageHeader from '@/components/PageHeader';
import Drawer from '@/components/ui/Drawer';
import InteractionModal from '@/components/ui/InteractionModal';
import Pagination from '@/components/ui/Pagination';
import StatusBadge from '@/components/ui/StatusBadge';
import { useSubmissionType } from '@/lib/submission-type-context';
import { useRole } from '@/lib/role-context';

// =============================================================================
// ADT Types
// =============================================================================

interface Batch {
  id: number;
  batch_id: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  total_records: number;
  valid_records: number;
  rejected_records: number;
  nak_rejected_count: number;
  nak_accepted_count: number;
  hl7_file_path: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}

interface MessageAck {
  ack_code: string;
  ack_type: string | null;
  error_code: string | null;
  error_segment: string | null;
  error_field: string | null;
  error_message: string | null;
  received_at: string;
}

interface HL7Message {
  id: number;
  message_control_id: string;
  message_type: string;
  patient_name: string | null;
  consumer_id: string | null;
  status: string;
  validation_status: string;
  validation_errors: { field: string; error: string }[] | null;
  sent_at: string | null;
  ack_received_at: string | null;
  created_at: string;
  ack: MessageAck | null;
}

interface MessageSummary {
  total: number;
  pending: number;
  sent: number;
  accepted: number;
  rejected: number;
}

// =============================================================================
// VIDES Types
// =============================================================================

interface VidesBatch {
  id: number;
  batch_id: string;
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'partial';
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
  response_status: string | null;
}

interface VidesBatchAssessment {
  id: number;
  record_id: string;
  patient_name: string;
  consumer_id: string;
  assessment_type: 'adult' | 'child' | 'infant';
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

interface VidesBatchSummary {
  total: number;
  accepted: number;
  rejected: number;
  pending: number;
}

const PAGE_SIZE = 50;

export default function BatchesPage() {
  const { isVIDES } = useSubmissionType();
  const { customerId } = useRole();
  const batchesApiBase = isVIDES ? '/api/batches/vides' : '/api/batches';

  // ADT state
  const [batches, setBatches] = useState<Batch[]>([]);
  const [messages, setMessages] = useState<HL7Message[]>([]);
  const [messageSummary, setMessageSummary] = useState<MessageSummary | null>(null);
  const [selectedBatch, setSelectedBatch] = useState<Batch | null>(null);

  // VIDES state
  const [videsBatches, setVidesBatches] = useState<VidesBatch[]>([]);
  const [videsAssessments, setVidesAssessments] = useState<VidesBatchAssessment[]>([]);
  const [videsBatchSummary, setVidesBatchSummary] = useState<VidesBatchSummary | null>(null);
  const [selectedVidesBatch, setSelectedVidesBatch] = useState<VidesBatch | null>(null);

  // Shared state
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  // Run New Batch modal state
  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [releasedCount, setReleasedCount] = useState<{ total: number; manuallyReleased: number; autoReleased: number } | null>(null);
  const [submitResult, setSubmitResult] = useState<{ batchId: string; totalRecords: number } | null>(null);

  const fetchBatches = useCallback(async (newOffset: number) => {
    setLoading(true);
    try {
      const response = await fetch(`${batchesApiBase}?limit=${PAGE_SIZE}&offset=${newOffset}`);
      if (response.ok) {
        const data = await response.json();
        if (isVIDES) {
          setVidesBatches(data.batches || []);
        } else {
          setBatches(data.batches || []);
        }
        setTotal(data.total || 0);
      } else {
        if (isVIDES) setVidesBatches([]); else setBatches([]);
        setTotal(0);
      }
    } catch {
      if (isVIDES) setVidesBatches([]); else setBatches([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [batchesApiBase, isVIDES]);

  useEffect(() => {
    fetchBatches(offset);
  }, [offset, fetchBatches]);

  // Reset when switching submission type
  useEffect(() => {
    setOffset(0);
    setSearchTerm('');
    setDrawerOpen(false);
    setSelectedBatch(null);
    setSelectedVidesBatch(null);
  }, [isVIDES]);

  function handlePageChange(newOffset: number) {
    setOffset(newOffset);
  }

  // ---------------------------------------------------------------------------
  // ADT — view batch detail (HL7 messages)
  // ---------------------------------------------------------------------------
  async function viewBatchDetails(batch: Batch) {
    setSelectedBatch(batch);
    setDrawerOpen(true);
    setMessagesLoading(true);

    try {
      const msgResponse = await fetch(`/api/batches/${batch.id}/messages`);
      if (msgResponse.ok) {
        const msgData = await msgResponse.json();
        setMessages(msgData.data?.messages || []);
        setMessageSummary(msgData.data?.summary || null);
      } else {
        setMessages([]);
        setMessageSummary(null);
      }
    } catch {
      setMessages([]);
      setMessageSummary(null);
    } finally {
      setMessagesLoading(false);
    }
  }

  // ---------------------------------------------------------------------------
  // VIDES — view batch detail (assessments + WaMS responses)
  // ---------------------------------------------------------------------------
  async function viewVidesBatchDetails(batch: VidesBatch) {
    setSelectedVidesBatch(batch);
    setDrawerOpen(true);
    setMessagesLoading(true);

    try {
      const res = await fetch(`${batchesApiBase}?id=${batch.id}`);
      if (res.ok) {
        const data = await res.json();
        setVidesAssessments(data.assessments || []);
        setVidesBatchSummary(data.summary || null);
      } else {
        setVidesAssessments([]);
        setVidesBatchSummary(null);
      }
    } catch {
      setVidesAssessments([]);
      setVidesBatchSummary(null);
    } finally {
      setMessagesLoading(false);
    }
  }

  function closeDrawer() {
    setDrawerOpen(false);
    setSelectedBatch(null);
    setSelectedVidesBatch(null);
  }

  // ---------------------------------------------------------------------------
  // Status helpers
  // ---------------------------------------------------------------------------

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed':
        return <CheckCircle className="w-5 h-5 text-green-500" />;
      case 'failed':
        return <XCircle className="w-5 h-5 text-red-500" />;
      case 'processing':
        return <RefreshCw className="w-5 h-5 text-yellow-500 animate-spin" />;
      case 'partial':
        return <AlertTriangle className="w-5 h-5 text-yellow-500" />;
      default:
        return <Clock className="w-5 h-5 text-gray-600" />;
    }
  };

  const getMessageStatusIcon = (status: string, ackCode?: string | null) => {
    if (ackCode === 'AA') return <CheckCheck className="w-4 h-4 text-green-500" />;
    if (ackCode === 'AE' || ackCode === 'AR' || status === 'rejected') return <Ban className="w-4 h-4 text-red-500" />;
    if (status === 'sent') return <Send className="w-4 h-4 text-blue-500" />;
    if (status === 'pending') return <Clock className="w-4 h-4 text-yellow-500" />;
    return <Mail className="w-4 h-4 text-gray-600" />;
  };

  const getAckStatus = (ackCode: string): string => {
    const map: Record<string, string> = { AA: 'accepted', AE: 'error', AR: 'rejected' };
    return map[ackCode] || 'pending';
  };

  const getValidationErrorCount = (msg: HL7Message): number => {
    return msg.validation_errors?.length ?? 0;
  };

  const getVidesResponseStatus = (status: string): string => {
    const map: Record<string, string> = {
      accepted: 'accepted',
      rejected: 'rejected',
      pending_response: 'pending',
      sent: 'pending',
    };
    return map[status] || 'pending';
  };

  const getVidesResponseBadge = (responseStatus: string | null): string => {
    const map: Record<string, string> = {
      accepted: 'accepted',
      partial_reject: 'warning',
      pending_response: 'pending',
    };
    return map[responseStatus || ''] || 'pending';
  };

  const getAssessmentTypeBadge = (type: string) => {
    const colors: Record<string, string> = {
      adult: 'bg-blue-100 text-blue-700',
      child: 'bg-purple-100 text-purple-700',
      infant: 'bg-pink-100 text-pink-700',
    };
    return (
      <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${colors[type] || 'bg-gray-100 text-gray-700'}`}>
        {type.charAt(0).toUpperCase() + type.slice(1)}
      </span>
    );
  };

  // ---------------------------------------------------------------------------
  // Filtered data
  // ---------------------------------------------------------------------------

  const filteredBatches = batches.filter(
    (batch) =>
      batch.batch_id.toLowerCase().includes(searchTerm.toLowerCase()) ||
      batch.status.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const filteredVidesBatches = videsBatches.filter(
    (batch) =>
      batch.batch_id.toLowerCase().includes(searchTerm.toLowerCase()) ||
      batch.status.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // ---------------------------------------------------------------------------
  // Identifier display helper (VIDES)
  // ---------------------------------------------------------------------------
  const formatIdentifiers = (medicaid: string | null, ssn: string | null, wamsPersonId: string | null) => {
    const parts: string[] = [];
    if (medicaid) parts.push(`MCD: ${medicaid}`);
    if (ssn) parts.push(`SSN: ***-**-${ssn.slice(-4)}`);
    if (wamsPersonId) parts.push(`WaMS: ${wamsPersonId}`);
    return parts.length > 0 ? parts.join(' | ') : 'No identifiers';
  };

  // ---------------------------------------------------------------------------
  // Run New Batch — fetch released count, then confirm and submit
  // ---------------------------------------------------------------------------
  async function openSubmitModal() {
    setSubmitModalOpen(true);
    setSubmitError(null);
    setSubmitResult(null);
    setReleasedCount(null);

    if (!customerId) {
      setSubmitError('No customer selected.');
      return;
    }

    try {
      const res = await fetch(`/api/batches/submit?customer_id=${customerId}`);
      if (!res.ok) throw new Error('Failed to fetch released count');
      const data = await res.json();
      setReleasedCount({
        total: data.releasedCount,
        manuallyReleased: data.manuallyReleased,
        autoReleased: data.autoReleased,
      });
    } catch (err) {
      setSubmitError(String(err));
    }
  }

  async function confirmSubmitBatch() {
    if (!customerId) return;
    setSubmitLoading(true);
    setSubmitError(null);

    try {
      const res = await fetch('/api/batches/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customer_id: customerId }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        setSubmitError(data.message || data.error || 'Batch creation failed');
        return;
      }

      setSubmitResult({ batchId: data.batchId, totalRecords: data.totalRecords });
      // Refresh batch list to show the new batch
      fetchBatches(0);
      setOffset(0);
    } catch (err) {
      setSubmitError(String(err));
    } finally {
      setSubmitLoading(false);
    }
  }

  // ===========================================================================
  // Render
  // ===========================================================================

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <PageHeader
        title={isVIDES ? 'VIDES Batch History' : 'Batch History'}
        subtitle={isVIDES ? 'View past VIDES assessment submissions and WaMS responses' : 'View past submissions and validation results'}
        icon={isVIDES ? <Upload className="w-7 h-7" /> : <FileText className="w-7 h-7" />}
        actions={
          <button
            onClick={openSubmitModal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium bg-primary text-white rounded hover:bg-primary-hover transition-colors"
          >
            <Send className="w-4 h-4" />
            Run New Batch
          </button>
        }
      />

      <div className="bg-white rounded-xl shadow-lg overflow-hidden">
        {/* Search */}
        <div className="p-4 border-b border-gray-200">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-600" />
            <input
              type="text"
              placeholder={isVIDES ? 'Search VIDES batches...' : 'Search batches...'}
              aria-label="Search batches"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>
        </div>

        {/* ================================================================= */}
        {/* VIDES Batch Table                                                  */}
        {/* ================================================================= */}
        {isVIDES ? (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-800 uppercase">
                    Batch ID
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-800 uppercase">
                    Status
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-800 uppercase">
                    Assessments
                  </th>
                  <th className="px-4 py-3 text-center text-xs font-medium text-gray-800 uppercase">
                    Types
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-800 uppercase">
                    WaMS Response
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-800 uppercase">
                    Completed
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-gray-600">
                      <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2" />
                      Loading batches...
                    </td>
                  </tr>
                ) : filteredVidesBatches.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-gray-600">
                      <Upload className="w-12 h-12 mx-auto mb-2 opacity-50" />
                      No VIDES batches found
                    </td>
                  </tr>
                ) : (
                  filteredVidesBatches.map((batch) => (
                    <tr
                      key={batch.id}
                      className={`hover:bg-gray-50 cursor-pointer ${
                        selectedVidesBatch?.id === batch.id ? 'bg-blue-50' : ''
                      }`}
                      onClick={() => viewVidesBatchDetails(batch)}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          {getStatusIcon(batch.status)}
                          <span className="font-medium text-gray-900">{batch.batch_id}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={batch.status === 'partial' ? 'warning' : batch.status} />
                      </td>
                      <td className="px-4 py-3 text-right text-sm text-gray-900">
                        {batch.total_assessments}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <div className="flex items-center justify-center gap-1.5 text-xs text-gray-600">
                          {batch.adult_count > 0 && (
                            <span className="bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded">
                              {batch.adult_count}A
                            </span>
                          )}
                          {batch.child_count > 0 && (
                            <span className="bg-purple-50 text-purple-700 px-1.5 py-0.5 rounded">
                              {batch.child_count}C
                            </span>
                          )}
                          {batch.infant_count > 0 && (
                            <span className="bg-pink-50 text-pink-700 px-1.5 py-0.5 rounded">
                              {batch.infant_count}I
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {batch.response_status === 'accepted' ? (
                          <span className="inline-flex items-center gap-1 text-sm text-green-600">
                            <CheckCircle className="w-4 h-4" />
                            All Accepted
                          </span>
                        ) : batch.response_status === 'partial_reject' ? (
                          <span className="inline-flex items-center gap-1 text-sm text-red-600">
                            <AlertTriangle className="w-4 h-4" />
                            {batch.rejected_count} Rejected
                          </span>
                        ) : batch.response_status === 'pending_response' ? (
                          <span className="inline-flex items-center gap-1 text-sm text-yellow-600">
                            <Clock className="w-4 h-4" />
                            Awaiting Response
                          </span>
                        ) : (
                          <span className="text-sm text-gray-400">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-900">
                        {batch.completed_at
                          ? new Date(batch.completed_at).toLocaleString()
                          : '-'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          /* ================================================================= */
          /* ADT Batch Table                                                    */
          /* ================================================================= */
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-800 uppercase">
                    Batch ID
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-800 uppercase">
                    Status
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-800 uppercase">
                    Batch Records
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-800 uppercase">
                    Rejected
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-800 uppercase">
                    Completed
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-gray-600">
                      <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2" />
                      Loading batches...
                    </td>
                  </tr>
                ) : filteredBatches.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-gray-600">
                      <FileText className="w-12 h-12 mx-auto mb-2 opacity-50" />
                      No batches found
                    </td>
                  </tr>
                ) : (
                  filteredBatches.map((batch) => (
                    <tr
                      key={batch.id}
                      className={`hover:bg-gray-50 cursor-pointer ${
                        selectedBatch?.id === batch.id ? 'bg-blue-50' : ''
                      }`}
                      onClick={() => viewBatchDetails(batch)}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          {getStatusIcon(batch.status)}
                          <span className="font-medium text-gray-900">{batch.batch_id}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          status={batch.status === 'failed' ? 'failed' : batch.status}
                        />
                      </td>
                      <td className="px-4 py-3 text-right text-sm text-gray-900">
                        {batch.total_records}
                      </td>
                      <td className="px-4 py-3 text-right text-sm">
                        {batch.nak_rejected_count > 0 ? (
                          <span className="font-semibold text-[var(--danger)]">
                            {batch.nak_rejected_count}
                          </span>
                        ) : (
                          <span className="text-gray-400">0</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-900">
                        {batch.completed_at
                          ? new Date(batch.completed_at).toLocaleString()
                          : '-'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {total > 0 && (
          <div className="px-4 border-t border-gray-200">
            <Pagination
              total={total}
              limit={PAGE_SIZE}
              offset={offset}
              onChange={handlePageChange}
            />
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* VIDES Batch Detail Drawer                                              */}
      {/* ===================================================================== */}
      {isVIDES ? (
        <Drawer
          open={drawerOpen}
          onClose={closeDrawer}
          title={selectedVidesBatch ? `Batch ${selectedVidesBatch.batch_id}` : 'Batch Details'}
        >
          {selectedVidesBatch && (
            <div className="space-y-6">
              {/* Batch Status */}
              <div className="flex items-center gap-3">
                {selectedVidesBatch.status === 'completed' ? (
                  <>
                    <CheckCircle className="w-5 h-5 text-[var(--success)]" />
                    <span className="text-sm text-[var(--text-secondary)]">
                      SFTP upload completed &mdash; {selectedVidesBatch.total_assessments} assessments submitted
                    </span>
                  </>
                ) : selectedVidesBatch.status === 'processing' ? (
                  <>
                    <RefreshCw className="w-5 h-5 text-yellow-500 animate-spin" />
                    <span className="text-sm text-yellow-600">
                      Batch processing &mdash; SFTP upload in progress
                    </span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-5 h-5 text-[var(--danger)]" />
                    <span className="text-sm text-[var(--danger)]">
                      Batch failed &mdash; SFTP upload error
                    </span>
                  </>
                )}
              </div>

              {/* SFTP Path */}
              {selectedVidesBatch.sftp_file_path && (
                <div>
                  <label className="text-xs text-gray-800 uppercase font-medium">SFTP Upload Path</label>
                  <div className="flex items-center gap-2 mt-1">
                    <Upload className="w-4 h-4 text-gray-600" />
                    <span className="text-sm text-gray-700 font-mono truncate">
                      {selectedVidesBatch.sftp_file_path}
                    </span>
                  </div>
                </div>
              )}

              {/* Assessment Type Breakdown */}
              <div>
                <label className="text-xs text-gray-800 uppercase font-medium">Assessment Types</label>
                <div className="flex items-center gap-3 mt-1">
                  {selectedVidesBatch.adult_count > 0 && (
                    <span className="text-sm text-blue-700">
                      {selectedVidesBatch.adult_count} Adult
                    </span>
                  )}
                  {selectedVidesBatch.child_count > 0 && (
                    <span className="text-sm text-purple-700">
                      {selectedVidesBatch.child_count} Child
                    </span>
                  )}
                  {selectedVidesBatch.infant_count > 0 && (
                    <span className="text-sm text-pink-700">
                      {selectedVidesBatch.infant_count} Infant
                    </span>
                  )}
                </div>
              </div>

              {/* Timing */}
              <div>
                <label className="text-xs text-gray-800 uppercase font-medium">Timing</label>
                <div className="text-sm text-gray-700 mt-1">
                  {selectedVidesBatch.started_at && (
                    <div>Started: {new Date(selectedVidesBatch.started_at).toLocaleString()}</div>
                  )}
                  {selectedVidesBatch.completed_at && (
                    <div>Completed: {new Date(selectedVidesBatch.completed_at).toLocaleString()}</div>
                  )}
                </div>
              </div>

              {/* WaMS Response Status */}
              <div className="pt-4 border-t border-gray-200">
                <h3 className="text-sm font-semibold text-gray-900 mb-3">WaMS Response Status</h3>
                {messagesLoading ? (
                  <div className="text-center py-4">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-gray-600" />
                    <p className="text-sm text-gray-600">Loading assessments...</p>
                  </div>
                ) : videsBatchSummary && videsAssessments.length > 0 ? (
                  <>
                    {/* Summary — Total / Accepted / Rejected / Pending */}
                    <div className="grid grid-cols-4 gap-2 mb-4">
                      <div className="bg-gray-50 p-2 rounded text-center">
                        <div className="text-lg font-bold text-gray-900">{videsBatchSummary.total}</div>
                        <div className="text-xs text-gray-600">Total</div>
                      </div>
                      <div className="bg-green-50 p-2 rounded text-center">
                        <div className="text-lg font-bold text-green-600">{videsBatchSummary.accepted}</div>
                        <div className="text-xs text-green-700">Accepted</div>
                      </div>
                      <div className="bg-red-50 p-2 rounded text-center">
                        <div className="text-lg font-bold text-red-600">{videsBatchSummary.rejected}</div>
                        <div className="text-xs text-red-700">Rejected</div>
                      </div>
                      <div className="bg-yellow-50 p-2 rounded text-center">
                        <div className="text-lg font-bold text-yellow-600">{videsBatchSummary.pending}</div>
                        <div className="text-xs text-yellow-700">Pending</div>
                      </div>
                    </div>

                    {/* Assessment List */}
                    <div className="space-y-2">
                      {videsAssessments.map((assessment) => (
                        <div
                          key={assessment.id}
                          className={`p-3 rounded-lg border ${
                            assessment.status === 'accepted'
                              ? 'bg-green-50 border-green-200'
                              : assessment.status === 'rejected'
                              ? 'bg-red-50 border-red-200'
                              : assessment.status === 'sent' || assessment.status === 'pending_response'
                              ? 'bg-yellow-50 border-yellow-200'
                              : 'bg-gray-50 border-gray-200'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              {assessment.status === 'accepted' ? (
                                <CheckCheck className="w-4 h-4 text-green-500" />
                              ) : assessment.status === 'rejected' ? (
                                <Ban className="w-4 h-4 text-red-500" />
                              ) : (
                                <Clock className="w-4 h-4 text-yellow-500" />
                              )}
                              <div>
                                <div className="font-mono text-xs text-gray-700">
                                  {assessment.record_id}
                                </div>
                                <div className="text-sm font-medium text-gray-900">
                                  {assessment.patient_name}
                                  <span className="text-gray-700 text-xs ml-1">({assessment.consumer_id})</span>
                                </div>
                                <div className="text-xs text-gray-500 mt-0.5">
                                  {formatIdentifiers(assessment.medicaid, assessment.ssn, assessment.wams_person_id)}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              {getAssessmentTypeBadge(assessment.assessment_type)}
                              <span className="text-xs text-gray-500">{assessment.question_count}Q</span>
                              <StatusBadge status={getVidesResponseStatus(assessment.status)} size="sm" />
                            </div>
                          </div>

                          {/* JSON file name */}
                          <div className="mt-1.5 text-xs text-gray-500 font-mono">
                            {assessment.json_file_name}
                          </div>

                          {/* Rejection details */}
                          {assessment.status === 'rejected' && assessment.response_message && (
                            <div className="mt-2 pt-2 border-t border-red-200">
                              <div className="text-xs text-red-700">
                                <span className="font-medium">WaMS Response ({assessment.response_code}):</span>{' '}
                                {assessment.response_message}
                              </div>
                            </div>
                          )}

                          {/* Accepted confirmation */}
                          {assessment.status === 'accepted' && assessment.response_received_at && (
                            <div className="mt-1.5 text-xs text-green-600">
                              Accepted {new Date(assessment.response_received_at).toLocaleString()}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <div className="text-center py-4 text-gray-700 text-sm">
                    <Upload className="w-8 h-8 mx-auto mb-2 opacity-50" />
                    No assessment data available
                  </div>
                )}
              </div>
            </div>
          )}
        </Drawer>
      ) : (
        /* ===================================================================== */
        /* ADT Batch Detail Drawer                                                */
        /* ===================================================================== */
        <Drawer
          open={drawerOpen}
          onClose={closeDrawer}
          title={selectedBatch ? `Batch ${selectedBatch.batch_id}` : 'Batch Details'}
        >
          {selectedBatch && (
            <div className="space-y-6">
              {/* Batch Format Status */}
              <div className="flex items-center gap-3">
                {selectedBatch.status === 'completed' ? (
                  <>
                    <CheckCircle className="w-5 h-5 text-[var(--success)]" />
                    <span className="text-sm text-[var(--text-secondary)]">
                      Batch format validated &mdash; {selectedBatch.total_records} records submitted, no structural errors
                    </span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-5 h-5 text-[var(--danger)]" />
                    <span className="text-sm text-[var(--danger)]">
                      Batch failed &mdash; structural errors in HL7 format
                    </span>
                  </>
                )}
              </div>

              {/* HL7 File */}
              {selectedBatch.hl7_file_path && (
                <div>
                  <label className="text-xs text-gray-800 uppercase font-medium">HL7 File</label>
                  <div className="flex items-center gap-2 mt-1">
                    <FileText className="w-4 h-4 text-gray-600" />
                    <span className="text-sm text-gray-700 truncate">
                      {selectedBatch.hl7_file_path.split('/').pop()}
                    </span>
                    <button className="text-blue-600 hover:text-blue-800">
                      <Download className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* Timing */}
              <div>
                <label className="text-xs text-gray-800 uppercase font-medium">Timing</label>
                <div className="text-sm text-gray-700 mt-1">
                  {selectedBatch.started_at && (
                    <div>Started: {new Date(selectedBatch.started_at).toLocaleString()}</div>
                  )}
                  {selectedBatch.completed_at && (
                    <div>Completed: {new Date(selectedBatch.completed_at).toLocaleString()}</div>
                  )}
                </div>
              </div>

              {/* Message Status (ACK/NAK) */}
              <div className="pt-4 border-t border-gray-200">
                <h3 className="text-sm font-semibold text-gray-900 mb-3">Message Status (ACK/NAK)</h3>
                {messagesLoading ? (
                  <div className="text-center py-4">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-gray-600" />
                    <p className="text-sm text-gray-600">Loading messages...</p>
                  </div>
                ) : messageSummary && messages.length > 0 ? (
                  <>
                    {/* Message Summary */}
                    <div className="grid grid-cols-3 gap-2 mb-4">
                      <div className="bg-gray-50 p-2 rounded text-center">
                        <div className="text-lg font-bold text-gray-900">{messageSummary.total}</div>
                        <div className="text-xs text-gray-600">Total</div>
                      </div>
                      <div className="bg-green-50 p-2 rounded text-center">
                        <div className="text-lg font-bold text-green-600">{messageSummary.accepted}</div>
                        <div className="text-xs text-green-700">Accepted</div>
                      </div>
                      <div className="bg-red-50 p-2 rounded text-center">
                        <div className="text-lg font-bold text-red-600">{messageSummary.rejected}</div>
                        <div className="text-xs text-red-700">Rejected</div>
                      </div>
                    </div>

                    {/* Rejection link */}
                    {messageSummary.rejected > 0 && (
                      <Link
                        href={`/rejections?batch=${selectedBatch.id}`}
                        className="w-full flex items-center justify-center gap-2 px-4 py-2 mb-4 bg-red-600 text-white rounded-lg hover:bg-red-700 font-medium text-sm"
                      >
                        <AlertTriangle className="w-4 h-4" />
                        View {messageSummary.rejected} Rejection{messageSummary.rejected !== 1 ? 's' : ''} in Queue
                      </Link>
                    )}

                    {/* Message List */}
                    <div className="space-y-2">
                      {messages.map((msg) => {
                        const errorCount = getValidationErrorCount(msg);
                        return (
                          <div
                            key={msg.id}
                            className={`p-3 rounded-lg border ${
                              msg.ack?.ack_code === 'AA'
                                ? 'bg-green-50 border-green-200'
                                : msg.ack?.ack_code === 'AE' || msg.ack?.ack_code === 'AR'
                                ? 'bg-red-50 border-red-200'
                                : msg.status === 'sent'
                                ? 'bg-blue-50 border-blue-200'
                                : 'bg-gray-50 border-gray-200'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                {getMessageStatusIcon(msg.status, msg.ack?.ack_code)}
                                <div>
                                  <div className="font-mono text-xs text-gray-700">
                                    {msg.message_control_id}
                                  </div>
                                  <div className="text-sm font-medium text-gray-900">
                                    {msg.patient_name || 'Unknown Patient'}
                                    {msg.consumer_id && (
                                      <span className="text-gray-700 text-xs ml-1">({msg.consumer_id})</span>
                                    )}
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="text-xs text-gray-700">{msg.message_type}</span>
                                {msg.ack && <StatusBadge status={getAckStatus(msg.ack.ack_code)} size="sm" />}
                              </div>
                            </div>
                            {/* ACK error details if rejected */}
                            {msg.ack && (msg.ack.ack_code === 'AE' || msg.ack.ack_code === 'AR') && msg.ack.error_message && (
                              <div className="mt-2 pt-2 border-t border-red-200">
                                <div className="text-xs text-red-700">
                                  <span className="font-medium">Error:</span> {msg.ack.error_message}
                                </div>
                                {msg.ack.error_segment && msg.ack.error_field && (
                                  <div className="text-xs text-red-600 mt-1">
                                    Field: <span className="font-mono">{msg.ack.error_segment}-{msg.ack.error_field}</span>
                                  </div>
                                )}
                              </div>
                            )}
                            {/* Validation error count */}
                            {errorCount > 0 && !msg.ack && (
                              <div className="mt-2 pt-2 border-t border-gray-200 text-xs text-[var(--danger)]">
                                {errorCount} validation error{errorCount !== 1 ? 's' : ''}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <div className="text-center py-4 text-gray-700 text-sm">
                    <Mail className="w-8 h-8 mx-auto mb-2 opacity-50" />
                    No message data available
                  </div>
                )}
              </div>
            </div>
          )}
        </Drawer>
      )}
      {/* Run New Batch confirmation modal */}
      <InteractionModal
        open={submitModalOpen}
        onClose={() => { setSubmitModalOpen(false); setSubmitResult(null); }}
        onConfirm={submitResult ? undefined : confirmSubmitBatch}
        title={submitResult ? 'Batch Created' : 'Run New Batch'}
        icon={submitResult ? <CheckCircle className="w-5 h-5 text-green-600" /> : <Send className="w-5 h-5 text-blue-600" />}
        confirmLabel="Submit Batch"
        confirmVariant="success"
        confirmDisabled={!releasedCount || releasedCount.total === 0}
        confirmIcon={<Send className="w-4 h-4" />}
        loading={submitLoading}
        error={submitError}
      >
        {submitResult ? (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-green-700 bg-green-50 rounded-lg p-3">
              <CheckCircle className="w-5 h-5" />
              <span className="font-medium">Batch {submitResult.batchId} created successfully</span>
            </div>
            <p className="text-sm text-gray-600">
              {submitResult.totalRecords} record{submitResult.totalRecords !== 1 ? 's' : ''} submitted for processing.
            </p>
          </div>
        ) : releasedCount === null && !submitError ? (
          <div className="text-center py-4">
            <RefreshCw className="w-5 h-5 mx-auto mb-2 animate-spin text-gray-400" />
            <p className="text-sm text-gray-500">Checking released records...</p>
          </div>
        ) : releasedCount && releasedCount.total === 0 ? (
          <div className="space-y-2">
            <p className="text-sm text-gray-700">
              No released records are available for submission.
            </p>
            <p className="text-sm text-gray-500">
              Release records from the <Link href="/pending" className="text-blue-600 hover:underline">Pending page</Link> first,
              or run a Pre-Flight in Production mode to auto-release clean records.
            </p>
          </div>
        ) : releasedCount ? (
          <div className="space-y-3">
            <p className="text-sm text-gray-700">
              Create a new submission batch from <span className="font-semibold">{releasedCount.total}</span> released record{releasedCount.total !== 1 ? 's' : ''}?
            </p>
            <div className="bg-gray-50 rounded-lg p-3 space-y-1">
              {releasedCount.manuallyReleased > 0 && (
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">Manually released</span>
                  <span className="font-medium">{releasedCount.manuallyReleased}</span>
                </div>
              )}
              {releasedCount.autoReleased > 0 && (
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">Auto-released</span>
                  <span className="font-medium">{releasedCount.autoReleased}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-medium border-t pt-1 mt-1">
                <span>Total</span>
                <span>{releasedCount.total}</span>
              </div>
            </div>
            <p className="text-xs text-gray-500">
              Records with unresolved fatal errors are excluded automatically.
            </p>
          </div>
        ) : null}
      </InteractionModal>
    </div>
  );
}
