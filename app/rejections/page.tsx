'use client';

import { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  AlertTriangle,
  RefreshCw,
  Filter,
  CheckCircle2,
  XCircle,
  Wrench,
  ChevronDown,
  ChevronUp,
  FileText,
  Search,
  AlertCircle,
  Code,
  Calendar,
  X,
  Send,
  RotateCcw,
} from 'lucide-react';
import PageHeader from '@/components/PageHeader';
import Pagination from '@/components/ui/Pagination';
import StatusBadge from '@/components/ui/StatusBadge';
import Button from '@/components/ui/Button';
import InteractionModal from '@/components/ui/InteractionModal';
import { ArrowUturnLeftIcon } from '@heroicons/react/24/outline';

interface ValidValue {
  code: string;
  description: string;
}

interface Rejection {
  id: number;
  patient_id: number | null;
  first_name: string | null;
  last_name: string | null;
  consumer_id: string | null;
  batch_id: number;
  batch_number: string;
  error_source: string;
  error_category: string;
  error_code: string | null;
  error_field: string | null;
  error_segment: string | null;
  error_description: string;
  current_value: string | null;
  valid_values: ValidValue[] | null;
  suggested_fix: string | null;
  fix_type: string | null;
  status: string;
  priority: number;
  assigned_to: string | null;
  created_at: string;
}

interface Summary {
  total: number;
  pending: number;
  in_progress: number;
  fixed: number;
  dismissed: number;
}

interface CategoryBreakdown {
  error_category: string;
  total: number;
  pending: number;
}

const CATEGORY_LABELS: Record<string, { label: string; icon: typeof AlertTriangle; color: string }> = {
  dbhds_rejection: { label: 'State Rejection', icon: XCircle, color: 'red' },
  invalid_code: { label: 'Invalid Code', icon: Code, color: 'red' },
  missing_field: { label: 'Missing Required', icon: AlertCircle, color: 'orange' },
  format_error: { label: 'Format Error', icon: FileText, color: 'yellow' },
  date_error: { label: 'Date Error', icon: Calendar, color: 'blue' },
  fatal: { label: 'Fatal Error', icon: XCircle, color: 'red' },
  behavioral_health: { label: 'Behavioral Health', icon: AlertTriangle, color: 'orange' },
  visit: { label: 'Visit/Episode', icon: Calendar, color: 'blue' },
  diagnosis: { label: 'Diagnosis', icon: FileText, color: 'yellow' },
  demographics: { label: 'Demographics', icon: AlertCircle, color: 'blue' },
  other: { label: 'Other', icon: AlertTriangle, color: 'gray' },
};

// Full Tailwind class mappings - required for JIT compiler to see full class names
const COLOR_BG_100: Record<string, string> = {
  red: 'bg-red-100',
  orange: 'bg-orange-100',
  yellow: 'bg-yellow-100',
  blue: 'bg-blue-100',
  gray: 'bg-gray-100',
};

const COLOR_TEXT_600: Record<string, string> = {
  red: 'text-red-600',
  orange: 'text-orange-600',
  yellow: 'text-yellow-600',
  blue: 'text-blue-600',
  gray: 'text-gray-600',
};

const STATUS_FILTERS = [
  { value: '', label: 'All Pending' },
  { value: 'pending', label: 'Pending' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'fixed', label: 'Fixed (Ready to Resubmit)' },
  { value: 'resubmitted', label: 'Resubmitted' },
  { value: 'dismissed', label: 'Dismissed' },
];

function RejectionsContent() {
  const searchParams = useSearchParams();
  const batchIdFromUrl = searchParams.get('batch');

  const [rejections, setRejections] = useState<Rejection[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [categories, setCategories] = useState<CategoryBreakdown[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [expandingId, setExpandingId] = useState<number | null>(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [batchFilter, setBatchFilter] = useState<string | null>(batchIdFromUrl);
  const [searchTerm, setSearchTerm] = useState('');
  const [updating, setUpdating] = useState<number | null>(null);
  const [resubmitting, setResubmitting] = useState(false);
  const [fixModal, setFixModal] = useState<{ rejectionId: number; field: string } | null>(null);
  const [fixInputValue, setFixInputValue] = useState('');
  const [pageOffset, setPageOffset] = useState(0);
  const PAGE_SIZE = 25;

  useEffect(() => {
    // Update batch filter when URL changes
    setBatchFilter(batchIdFromUrl);
  }, [batchIdFromUrl]);

  useEffect(() => {
    fetchData();
  }, [statusFilter, categoryFilter, batchFilter]);

  async function fetchData() {
    setLoading(true);
    try {
      // Fetch summary stats (not filtered by batch)
      const summaryRes = await fetch('/api/rejections?summary=true');
      if (summaryRes.ok) {
        const summaryData = await summaryRes.json();
        setSummary(summaryData.data.summary);
        setCategories(summaryData.data.byCategory || []);
      }

      // Fetch rejections list
      let url = '/api/rejections?';
      if (statusFilter) url += `status=${statusFilter}&`;
      if (categoryFilter) url += `category=${categoryFilter}&`;
      if (batchFilter) url += `batch=${batchFilter}&`;

      const rejectionsRes = await fetch(url);
      if (rejectionsRes.ok) {
        const rejectionsData = await rejectionsRes.json();
        setRejections(rejectionsData.data || []);
      }
    } catch (error) {
      console.error('Failed to fetch data:', error);
    } finally {
      setLoading(false);
    }
  }

  async function applyFix(id: number, fixedValue: string) {
    setUpdating(id);
    try {
      const response = await fetch('/api/rejections', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id,
          action: 'fix',
          fixed_value: fixedValue,
          fixed_by: 'user',
        }),
      });

      if (response.ok) {
        fetchData();
      }
    } catch (error) {
      console.error('Failed to apply fix:', error);
    } finally {
      setUpdating(null);
    }
  }

  async function dismissRejection(id: number, reason: string) {
    setUpdating(id);
    try {
      const response = await fetch('/api/rejections', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id,
          action: 'dismiss',
          dismissed_reason: reason,
          dismissed_by: 'user',
        }),
      });

      if (response.ok) {
        fetchData();
      }
    } catch (error) {
      console.error('Failed to dismiss:', error);
    } finally {
      setUpdating(null);
    }
  }

  async function undoAction(id: number) {
    setUpdating(id);
    try {
      const response = await fetch('/api/rejections', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, action: 'undo' }),
      });
      if (response.ok) {
        fetchData();
      }
    } catch (error) {
      console.error('Failed to undo:', error);
    } finally {
      setUpdating(null);
    }
  }

  async function resubmitRejection(id: number) {
    setUpdating(id);
    try {
      const response = await fetch('/api/rejections/resubmit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rejection_ids: [id] }),
      });

      if (response.ok) {
        fetchData();
      }
    } catch (error) {
      console.error('Failed to resubmit:', error);
    } finally {
      setUpdating(null);
    }
  }

  async function resubmitAllFixed() {
    const fixedIds = rejections.filter(r => r.status === 'fixed').map(r => r.id);
    if (fixedIds.length === 0) {
      alert('No fixed rejections to resubmit');
      return;
    }

    setResubmitting(true);
    try {
      const response = await fetch('/api/rejections/resubmit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rejection_ids: fixedIds }),
      });

      if (response.ok) {
        const result = await response.json();
        alert(`${result.data.submitted} rejection(s) queued for resubmission`);
        fetchData();
      }
    } catch (error) {
      console.error('Failed to resubmit all:', error);
    } finally {
      setResubmitting(false);
    }
  }

  // Count fixed rejections for the resubmit button
  const fixedCount = rejections.filter(r => r.status === 'fixed').length;

  // Reset to first page when filters or search change
  useEffect(() => {
    setPageOffset(0);
  }, [searchTerm, statusFilter, categoryFilter, batchFilter]);

  const filteredRejections = rejections.filter(r => {
    if (!searchTerm) return true;
    const search = searchTerm.toLowerCase();
    return (
      r.consumer_id?.toLowerCase().includes(search) ||
      r.first_name?.toLowerCase().includes(search) ||
      r.last_name?.toLowerCase().includes(search) ||
      r.error_description.toLowerCase().includes(search) ||
      r.error_field?.toLowerCase().includes(search)
    );
  });

  const pagedRejections = filteredRejections.slice(pageOffset, pageOffset + PAGE_SIZE);

  const getCategoryInfo = (category: string) => {
    return CATEGORY_LABELS[category] || CATEGORY_LABELS.other;
  };

  const getPriorityBadge = (priority: number) => {
    if (priority >= 2) {
      return <span className="px-2 py-0.5 bg-red-100 text-red-800 rounded text-xs font-bold">HIGH</span>;
    }
    if (priority === 1) {
      return <span className="px-2 py-0.5 bg-yellow-100 text-yellow-800 rounded text-xs font-bold">MED</span>;
    }
    return null;
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <PageHeader
        title="Rejection Queue"
        subtitle="Review and fix records rejected by DBHDS"
        icon={<AlertTriangle className="w-7 h-7" />}
        actions={
          <div className="flex items-center gap-3">
            {fixedCount > 0 && (
              <button
                onClick={resubmitAllFixed}
                disabled={resubmitting}
                className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium bg-green-600 text-white rounded hover:bg-green-700 disabled:opacity-50 transition-colors"
              >
                {resubmitting ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                Resubmit All Fixed ({fixedCount})
              </button>
            )}
            <button
              onClick={fetchData}
              className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium bg-gray-100 text-gray-900 rounded hover:bg-gray-200 transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        }
      />

        {/* Summary Stats */}
      {summary && (
        <div className="grid grid-cols-5 gap-4 mb-6">
          <div className="text-center p-3 bg-gray-50 rounded-lg">
            <div className="text-2xl font-bold text-gray-900">{summary.total}</div>
            <div className="text-sm text-gray-600 font-medium">Total</div>
          </div>
          <div className="text-center p-3 bg-orange-50 rounded-lg border-2 border-orange-200">
            <div className="text-2xl font-bold text-orange-800">{summary.pending}</div>
            <div className="text-sm text-orange-700 font-medium">Pending</div>
          </div>
          <div className="text-center p-3 bg-blue-50 rounded-lg">
            <div className="text-2xl font-bold text-blue-800">{summary.in_progress}</div>
            <div className="text-sm text-blue-700 font-medium">In Progress</div>
          </div>
          <div className="text-center p-3 bg-green-50 rounded-lg">
            <div className="text-2xl font-bold text-green-800">{summary.fixed}</div>
            <div className="text-sm text-green-700 font-medium">Fixed</div>
          </div>
          <div className="text-center p-3 bg-gray-50 rounded-lg">
            <div className="text-2xl font-bold text-gray-600">{summary.dismissed}</div>
            <div className="text-sm text-gray-600 font-medium">Dismissed</div>
          </div>
        </div>
      )}

      {/* Batch Filter Banner */}
      {batchFilter && (
        <div className="bg-blue-50 border-2 border-blue-200 rounded-xl p-4 mb-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <FileText className="w-5 h-5 text-blue-600" />
            <span className="text-blue-900 font-medium">
              Showing rejections from <span className="font-bold">Batch #{batchFilter}</span>
            </span>
          </div>
          <Link
            href="/rejections"
            className="flex items-center gap-1 px-3 py-1 bg-blue-100 text-blue-700 font-bold rounded-lg hover:bg-blue-200"
          >
            <X className="w-4 h-4" />
            Clear Filter
          </Link>
        </div>
      )}

      {/* Category Breakdown */}
      {categories.length > 0 && (
        <div className="bg-white rounded-xl shadow-lg p-4 mb-6">
          <h3 className="font-bold text-gray-900 mb-3">Errors by Category <span className="font-normal text-sm text-gray-500">(click to filter list)</span></h3>
          <div className="flex gap-3 flex-wrap">
            {categories.map((cat) => {
              const info = getCategoryInfo(cat.error_category);
              const Icon = info.icon;
              return (
                <button
                  key={cat.error_category}
                  onClick={() => setCategoryFilter(cat.error_category === categoryFilter ? '' : cat.error_category)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-lg border-2 transition-colors ${
                    categoryFilter === cat.error_category
                      ? 'border-purple-500 bg-purple-50'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${COLOR_TEXT_600[info.color] || 'text-gray-600'}`} />
                  <span className="font-medium text-gray-900">{info.label}</span>
                  <span className="px-2 py-0.5 bg-gray-100 text-gray-800 rounded-full text-sm font-bold">
                    {cat.pending}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white rounded-xl shadow-lg p-4 mb-6">
        <div className="flex items-center gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-600" />
            <input
              type="text"
              placeholder="Search by name, ID, or error..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border-2 border-gray-300 rounded-lg focus:border-purple-500 focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-2">
            <Filter className="w-5 h-5 text-gray-700" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 border-2 border-gray-300 rounded-lg focus:border-purple-500 focus:outline-none"
            >
              {STATUS_FILTERS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Rejections List */}
      <div className="space-y-4">
        {loading ? (
          <div className="bg-white rounded-xl shadow-lg p-8 text-center">
            <RefreshCw className="w-8 h-8 mx-auto text-purple-600 animate-spin mb-2" />
            <p className="text-gray-600">Loading rejections...</p>
          </div>
        ) : filteredRejections.length === 0 ? (
          <div className="bg-white rounded-xl shadow-lg p-8 text-center">
            <CheckCircle2 className="w-12 h-12 mx-auto text-green-500 mb-3" />
            <p className="text-gray-900 font-bold text-lg">All Clear!</p>
            <p className="text-gray-600">No pending rejections to review.</p>
          </div>
        ) : (
          pagedRejections.map((rejection) => {
            const catInfo = getCategoryInfo(rejection.error_category);
            const CatIcon = catInfo.icon;

            return (
              <div
                key={rejection.id}
                className={`bg-white rounded-xl shadow-lg border-l-4 overflow-hidden ${
                  rejection.priority >= 2 ? 'border-red-500' :
                  rejection.priority === 1 ? 'border-yellow-500' :
                  'border-gray-300'
                }`}
              >
                {/* Header */}
                <div
                  className="p-4 cursor-pointer hover:bg-gray-50"
                  onClick={() => {
                    if (expandedId === rejection.id) {
                      setExpandedId(null);
                      setExpandingId(null);
                    } else {
                      setExpandingId(rejection.id);
                      // Defer the expand to the next frame so the spinner renders first
                      requestAnimationFrame(() => {
                        setExpandedId(rejection.id);
                        setExpandingId(null);
                      });
                    }
                  }}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className={`p-2 ${COLOR_BG_100[catInfo.color] || 'bg-gray-100'} rounded-lg`}>
                        <CatIcon className={`w-5 h-5 ${COLOR_TEXT_600[catInfo.color] || 'text-gray-600'}`} />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          {rejection.first_name && rejection.last_name ? (
                            <span className="font-bold text-gray-900">
                              {rejection.first_name} {rejection.last_name}
                            </span>
                          ) : (
                            <span className="font-bold text-gray-700">Unknown Patient</span>
                          )}
                          {rejection.consumer_id && (
                            <span className="text-sm font-mono text-gray-600">
                              ({rejection.consumer_id})
                            </span>
                          )}
                          {getPriorityBadge(rejection.priority)}
                        </div>
                        <p className="text-gray-800 mt-1">{rejection.error_description}</p>
                        <div className="flex items-center gap-3 mt-1 text-sm text-gray-700">
                          <span>{catInfo.label}</span>
                          {rejection.error_field && (
                            <>
                              <span className="text-gray-600">•</span>
                              <span className="font-mono">{rejection.error_segment}-{rejection.error_field}</span>
                            </>
                          )}
                          <span className="text-gray-600">•</span>
                          <span>Batch #{rejection.batch_number}</span>
                          <span className="text-gray-600">•</span>
                          <span className="font-medium">{new Date(rejection.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      {/* Undo button for dismissed and fixed statuses */}
                      {(rejection.status === 'dismissed' || rejection.status === 'fixed') && (
                        <Button
                          variant="outline"
                          size="sm"
                          icon={<ArrowUturnLeftIcon className="w-3.5 h-3.5" />}
                          loading={updating === rejection.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            undoAction(rejection.id);
                          }}
                        >
                          Undo
                        </Button>
                      )}

                      {/* Status badge */}
                      <StatusBadge status={rejection.status} />

                      {/* Resubmit button for fixed rejections */}
                      {rejection.status === 'fixed' && (
                        <Button
                          variant="success"
                          size="sm"
                          icon={<Send className="w-3 h-3" />}
                          loading={updating === rejection.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            resubmitRejection(rejection.id);
                          }}
                        >
                          Resubmit
                        </Button>
                      )}
                      {expandingId === rejection.id ? (
                        <RefreshCw className="w-5 h-5 text-gray-400 animate-spin" />
                      ) : expandedId === rejection.id ? (
                        <ChevronUp className="w-5 h-5 text-gray-600" />
                      ) : (
                        <ChevronDown className="w-5 h-5 text-gray-600" />
                      )}
                    </div>
                  </div>
                </div>

                {/* Expanded Details */}
                {expandedId === rejection.id && (
                  <div className="border-t-2 border-gray-200 p-4 bg-gray-50">
                    <div className="grid grid-cols-2 gap-6">
                      <div>
                        <h4 className="font-bold text-gray-900 mb-2">Error Details</h4>
                        <dl className="space-y-2 text-sm">
                          <div>
                            <dt className="text-gray-600">Field:</dt>
                            <dd className="font-mono font-bold text-gray-900">
                              {rejection.error_segment && rejection.error_field
                                ? `${rejection.error_segment}-${rejection.error_field}`
                                : 'Not specified'}
                            </dd>
                          </div>
                          {rejection.current_value && (
                            <div>
                              <dt className="text-gray-600">Current Value:</dt>
                              <dd className="font-mono bg-red-50 text-red-800 px-2 py-1 rounded">
                                {rejection.current_value}
                              </dd>
                            </div>
                          )}
                          {rejection.error_code && (
                            <div>
                              <dt className="text-gray-600">Error Code:</dt>
                              <dd className="font-mono text-gray-900">{rejection.error_code}</dd>
                            </div>
                          )}
                          <div>
                            <dt className="text-gray-600">Source:</dt>
                            <dd className="text-gray-900 capitalize">{rejection.error_source}</dd>
                          </div>
                        </dl>
                      </div>
                      <div>
                        {rejection.suggested_fix && (
                          <div className="mb-4">
                            <h4 className="font-bold text-gray-900 mb-2">Suggested Fix</h4>
                            <p className="text-gray-800 bg-green-50 p-3 rounded-lg border border-green-200">
                              {rejection.suggested_fix}
                            </p>
                          </div>
                        )}
                        {rejection.valid_values && rejection.valid_values.length > 0 && (
                          <div>
                            <h4 className="font-bold text-gray-900 mb-2">Valid Values (click to apply)</h4>
                            <div className="flex flex-wrap gap-2">
                              {rejection.valid_values.slice(0, 10).map((val) => (
                                <button
                                  key={typeof val === 'string' ? val : val.code}
                                  onClick={() => applyFix(rejection.id, typeof val === 'string' ? val : val.code)}
                                  disabled={updating === rejection.id}
                                  className="px-3 py-2 bg-white border-2 border-gray-300 rounded-lg text-sm hover:border-green-500 hover:bg-green-50 disabled:opacity-50 text-left"
                                >
                                  <span className="font-mono font-bold text-green-700">
                                    {typeof val === 'string' ? val : val.code}
                                  </span>
                                  {typeof val === 'object' && val.description && (
                                    <span className="text-gray-600 ml-2">- {val.description}</span>
                                  )}
                                </button>
                              ))}
                              {rejection.valid_values.length > 10 && (
                                <span className="px-3 py-1 text-gray-700 text-sm">
                                  +{rejection.valid_values.length - 10} more
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Actions */}
                    {rejection.status === 'pending' && (
                      <div className="flex items-center justify-between mt-4 pt-4 border-t border-gray-200">
                        <Link
                          href={`/patients/${rejection.patient_id}`}
                          className="text-purple-600 font-bold hover:underline"
                        >
                          View Patient Record
                        </Link>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="neutral"
                            size="sm"
                            onClick={() => dismissRejection(rejection.id, 'False positive')}
                            disabled={updating === rejection.id}
                          >
                            Dismiss
                          </Button>
                          {rejection.fix_type === 'select_code' && rejection.valid_values ? (
                            <select
                              onChange={(e) => {
                                if (e.target.value) applyFix(rejection.id, e.target.value);
                              }}
                              disabled={updating === rejection.id}
                              className="px-4 py-2 border-2 border-green-500 rounded-lg font-bold bg-green-50 text-green-800"
                            >
                              <option value="">Select Fix...</option>
                              {rejection.valid_values.map((val) => (
                                <option
                                  key={typeof val === 'string' ? val : val.code}
                                  value={typeof val === 'string' ? val : val.code}
                                >
                                  {typeof val === 'string' ? val : `${val.code} - ${val.description}`}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <Button
                              variant="success"
                              size="sm"
                              icon={<Wrench className="w-4 h-4" />}
                              disabled={updating === rejection.id}
                              onClick={() => {
                                setFixModal({
                                  rejectionId: rejection.id,
                                  field: rejection.error_field
                                    ? `${rejection.error_segment || ''}-${rejection.error_field}`
                                    : 'this field',
                                });
                                setFixInputValue('');
                              }}
                            >
                              Apply Fix
                            </Button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}

        {/* Pagination */}
        {filteredRejections.length > PAGE_SIZE && (
          <Pagination
            total={filteredRejections.length}
            limit={PAGE_SIZE}
            offset={pageOffset}
            onChange={(newOffset) => {
              setPageOffset(newOffset);
              setExpandedId(null);
              setExpandingId(null);
            }}
          />
        )}
      </div>

      {/* Apply Fix Modal */}
      <InteractionModal
        open={!!fixModal}
        onClose={() => setFixModal(null)}
        onConfirm={() => {
          if (fixModal && fixInputValue.trim()) {
            applyFix(fixModal.rejectionId, fixInputValue.trim());
            setFixModal(null);
          }
        }}
        title="Apply Fix"
        confirmLabel="Apply"
        confirmVariant="success"
        confirmDisabled={!fixInputValue.trim()}
      >
        <p className="mb-3">
          Enter the corrected value for <span className="font-mono font-semibold">{fixModal?.field}</span>:
        </p>
        <input
          type="text"
          value={fixInputValue}
          onChange={(e) => setFixInputValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && fixInputValue.trim() && fixModal) {
              applyFix(fixModal.rejectionId, fixInputValue.trim());
              setFixModal(null);
            }
          }}
          className="w-full border border-border rounded-md px-3 py-2 text-sm focus:ring-2 focus:ring-focus focus:border-focus outline-none"
          placeholder="Corrected value..."
          autoFocus
        />
      </InteractionModal>
    </div>
  );
}

// Loading fallback for Suspense
function RejectionsLoading() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="bg-white rounded-xl shadow-lg p-8 text-center">
        <RefreshCw className="w-8 h-8 mx-auto text-purple-600 animate-spin mb-2" />
        <p className="text-gray-600">Loading rejection queue...</p>
      </div>
    </div>
  );
}

// Wrap with Suspense for useSearchParams
export default function RejectionsPage() {
  return (
    <Suspense fallback={<RejectionsLoading />}>
      <RejectionsContent />
    </Suspense>
  );
}
