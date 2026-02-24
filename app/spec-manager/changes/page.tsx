'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  RefreshCw,
  Filter,
  CheckCircle2,
  Clock,
  AlertCircle,
  XCircle,
  ChevronDown,
  ChevronUp,
  Building2,
  FileText,
  Wrench,
  Send,
  Zap,
  ExternalLink,
  Loader2,
  Settings,
  Download,
  FileSpreadsheet,
} from 'lucide-react';

interface Change {
  id: number;
  agency_id: number;
  agency_code: string;
  agency_name: string;
  state_code: string;
  document_id: number | null;
  document_title: string | null;
  change_type: string;
  severity: string;
  description: string;
  old_value: string | null;
  new_value: string | null;
  technical_impact: string | null;
  implementation_notes: string | null;
  status: string;
  detected_by: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  change_category: string | null;
  affected_field: string | null;
  days_old: number;
}

const SEVERITY_OPTIONS = [
  { value: '', label: 'All Severities' },
  { value: 'breaking', label: 'Breaking' },
  { value: 'major', label: 'Major' },
  { value: 'minor', label: 'Minor' },
  { value: 'informational', label: 'Informational' },
];

const STATUS_OPTIONS = [
  { value: '', label: 'All Statuses' },
  { value: 'detected', label: 'Detected' },
  { value: 'pending', label: 'Pending Review' },
  { value: 'reviewed', label: 'Reviewed' },
  { value: 'implemented', label: 'Implemented' },
  { value: 'nextgen_flagged', label: 'NextGen Flagged' },
  { value: 'dismissed', label: 'Dismissed' },
];

const CATEGORY_OPTIONS = [
  { value: '', label: 'All Categories' },
  { value: 'engine_fixable', label: 'Engine Fixable' },
  { value: 'nextgen_required', label: 'NextGen Required' },
  { value: 'documentation_only', label: 'Documentation Only' },
];

const AGE_OPTIONS = [
  { value: '', label: 'All Ages' },
  { value: 'new', label: 'New (< 1 day)' },
  { value: 'recent', label: 'Recent (1-3 days)' },
  { value: 'week', label: 'This Week (4-7 days)' },
  { value: 'old', label: 'Old (> 7 days)' },
  { value: 'stale', label: 'Stale (> 14 days)' },
];

export default function ChangesPage() {
  const [changes, setChanges] = useState<Change[]>([]);
  const [loading, setLoading] = useState(true);
  const [severityFilter, setSeverityFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('detected');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [ageFilter, setAgeFilter] = useState('');
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [updating, setUpdating] = useState<number | null>(null);
  const [applying, setApplying] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [exportingNextGen, setExportingNextGen] = useState(false);
  const [nextgenStats, setNextgenStats] = useState<{ total: number; breaking: number; major: number; stale: number } | null>(null);

  useEffect(() => {
    fetchChanges();
    fetchNextGenStats();
  }, [severityFilter, statusFilter, categoryFilter, ageFilter]);

  async function fetchNextGenStats() {
    try {
      const response = await fetch('/api/spec-manager/nextgen-export');
      if (response.ok) {
        const data = await response.json();
        setNextgenStats(data.data);
      }
    } catch (error) {
      console.error('Failed to fetch NextGen stats:', error);
    }
  }

  async function exportToNextGen() {
    setExportingNextGen(true);
    try {
      const response = await fetch('/api/spec-manager/nextgen-export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ exportAll: true }),
      });

      if (response.ok) {
        // Download the file
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `NextGen_EHR_Impact_${new Date().toISOString().slice(0, 10).replace(/-/g, '')}.xlsx`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        a.remove();
      } else {
        const error = await response.json();
        alert(`Failed to export: ${error.error}`);
      }
    } catch (error) {
      console.error('Failed to export to NextGen:', error);
      alert('Failed to generate NextGen export. Please try again.');
    } finally {
      setExportingNextGen(false);
    }
  }

  async function fetchChanges() {
    setLoading(true);
    try {
      let url = '/api/spec-manager/changes?';
      if (severityFilter) url += `severity=${severityFilter}&`;
      if (statusFilter) url += `status=${statusFilter}&`;
      if (categoryFilter) url += `category=${categoryFilter}&`;

      const response = await fetch(url);
      if (response.ok) {
        const data = await response.json();
        let filteredChanges = data.data || [];

        // Apply age filter client-side
        if (ageFilter) {
          filteredChanges = filteredChanges.filter((c: Change) => {
            const days = c.days_old;
            switch (ageFilter) {
              case 'new': return days < 1;
              case 'recent': return days >= 1 && days <= 3;
              case 'week': return days >= 4 && days <= 7;
              case 'old': return days > 7 && days <= 14;
              case 'stale': return days > 14;
              default: return true;
            }
          });
        }

        setChanges(filteredChanges);
        setSelectedIds([]);
      }
    } catch (error) {
      console.error('Failed to fetch changes:', error);
    } finally {
      setLoading(false);
    }
  }

  async function applySelectedChanges() {
    if (selectedIds.length === 0) return;

    setApplying(true);
    try {
      const response = await fetch('/api/spec-manager/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ changeIds: selectedIds }),
      });

      if (response.ok) {
        const result = await response.json();
        alert(`Applied ${result.counts.applied} changes successfully. ${result.counts.failed} failed, ${result.counts.nextgenFlagged} flagged for NextGen.`);
        fetchChanges();
      } else {
        const error = await response.json();
        alert(`Failed to apply changes: ${error.error}`);
      }
    } catch (error) {
      console.error('Failed to apply changes:', error);
      alert('Failed to apply changes. Please try again.');
    } finally {
      setApplying(false);
    }
  }

  function toggleSelectChange(id: number) {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  }

  function selectAllEngineFixable() {
    const engineFixableIds = changes
      .filter(c => c.change_category === 'engine_fixable' && c.status === 'detected')
      .map(c => c.id);
    setSelectedIds(engineFixableIds);
  }

  async function updateChangeStatus(changeId: number, newStatus: string) {
    setUpdating(changeId);
    try {
      const response = await fetch('/api/spec-manager/changes', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: changeId, status: newStatus }),
      });

      if (response.ok) {
        fetchChanges();
      }
    } catch (error) {
      console.error('Failed to update change:', error);
    } finally {
      setUpdating(null);
    }
  }

  const getSeverityBadge = (severity: string) => {
    switch (severity) {
      case 'breaking':
        return (
          <span className="inline-flex items-center gap-1 px-3 py-1 bg-red-100 text-red-800 rounded-full text-sm font-bold">
            <XCircle className="w-4 h-4" /> BREAKING
          </span>
        );
      case 'major':
        return (
          <span className="inline-flex items-center gap-1 px-3 py-1 bg-orange-100 text-orange-800 rounded-full text-sm font-bold">
            <AlertCircle className="w-4 h-4" /> MAJOR
          </span>
        );
      case 'minor':
        return (
          <span className="inline-flex items-center gap-1 px-3 py-1 bg-yellow-100 text-yellow-800 rounded-full text-sm font-bold">
            <AlertTriangle className="w-4 h-4" /> MINOR
          </span>
        );
      default:
        return (
          <span className="px-3 py-1 bg-blue-100 text-blue-800 rounded-full text-sm font-bold">
            INFO
          </span>
        );
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'detected':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-1 bg-purple-100 text-purple-800 rounded-full text-xs font-bold">
            <Clock className="w-3 h-3" /> New
          </span>
        );
      case 'reviewed':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-1 bg-blue-100 text-blue-800 rounded-full text-xs font-bold">
            <CheckCircle2 className="w-3 h-3" /> Reviewed
          </span>
        );
      case 'implemented':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-1 bg-green-100 text-green-800 rounded-full text-xs font-bold">
            <Wrench className="w-3 h-3" /> Implemented
          </span>
        );
      case 'nextgen_flagged':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-1 bg-orange-100 text-orange-800 rounded-full text-xs font-bold">
            <ExternalLink className="w-3 h-3" /> NextGen
          </span>
        );
      case 'dismissed':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-1 bg-gray-100 text-gray-600 rounded-full text-xs font-bold">
            Dismissed
          </span>
        );
      default:
        return (
          <span className="px-2 py-1 bg-gray-100 text-gray-800 rounded-full text-xs font-bold">
            {status}
          </span>
        );
    }
  };

  const getCategoryBadge = (category: string | null) => {
    switch (category) {
      case 'engine_fixable':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-1 bg-green-100 text-green-800 rounded-full text-xs font-bold">
            <Zap className="w-3 h-3" /> Auto-Fix
          </span>
        );
      case 'nextgen_required':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-1 bg-orange-100 text-orange-800 rounded-full text-xs font-bold">
            <ExternalLink className="w-3 h-3" /> NextGen
          </span>
        );
      case 'documentation_only':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-1 bg-blue-100 text-blue-800 rounded-full text-xs font-bold">
            <FileText className="w-3 h-3" /> Docs Only
          </span>
        );
      default:
        return null;
    }
  };

  const getAgeBadge = (daysOld: number) => {
    if (daysOld < 1) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-1 bg-green-100 text-green-800 rounded-full text-xs font-bold">
          <Clock className="w-3 h-3" /> NEW
        </span>
      );
    } else if (daysOld <= 3) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-1 bg-blue-100 text-blue-800 rounded-full text-xs font-bold">
          <Clock className="w-3 h-3" /> {daysOld}d
        </span>
      );
    } else if (daysOld <= 7) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-1 bg-yellow-100 text-yellow-800 rounded-full text-xs font-bold">
          <Clock className="w-3 h-3" /> {daysOld}d
        </span>
      );
    } else if (daysOld <= 14) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-1 bg-orange-100 text-orange-800 rounded-full text-xs font-bold">
          <AlertTriangle className="w-3 h-3" /> {daysOld}d
        </span>
      );
    } else {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-1 bg-red-100 text-red-800 rounded-full text-xs font-bold">
          <AlertTriangle className="w-3 h-3" /> {daysOld}d STALE
        </span>
      );
    }
  };

  const breakingCount = changes.filter(c => c.severity === 'breaking').length;
  const majorCount = changes.filter(c => c.severity === 'major').length;
  const engineFixableCount = changes.filter(c => c.change_category === 'engine_fixable').length;
  const nextgenRequiredCount = changes.filter(c => c.change_category === 'nextgen_required').length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="bg-white rounded-xl shadow-lg p-6 mb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <AlertTriangle className="w-10 h-10 text-yellow-600" />
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Specification Changes</h1>
              <p className="text-gray-800">
                Review and manage detected changes across all agencies
              </p>
            </div>
          </div>
          <button
            onClick={fetchChanges}
            className="flex items-center gap-2 px-4 py-2 bg-gray-100 text-gray-900 font-bold rounded-lg hover:bg-gray-200"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {/* Summary Stats */}
        <div className="flex items-center justify-between mt-4 pt-4 border-t-2 border-gray-200">
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2">
              <Zap className="w-5 h-5 text-green-600" />
              <span className="text-gray-900 font-bold">{engineFixableCount}</span>
              <span className="text-gray-600">Auto-Fixable</span>
            </div>
            <div className="flex items-center gap-2">
              <ExternalLink className="w-5 h-5 text-orange-600" />
              <span className="text-gray-900 font-bold">{nextgenRequiredCount}</span>
              <span className="text-gray-600">NextGen Required</span>
            </div>
            <div className="flex items-center gap-2">
              <XCircle className="w-5 h-5 text-red-600" />
              <span className="text-gray-900 font-bold">{breakingCount}</span>
              <span className="text-gray-600">Breaking</span>
            </div>
            <div className="flex items-center gap-2">
              <Clock className="w-5 h-5 text-purple-600" />
              <span className="text-gray-900 font-bold">{changes.length}</span>
              <span className="text-gray-600">Total</span>
            </div>
          </div>

          {/* NextGen Export Button */}
          {nextgenStats && nextgenStats.total > 0 && (
            <button
              onClick={exportToNextGen}
              disabled={exportingNextGen}
              className="flex items-center gap-2 px-4 py-2 bg-orange-600 text-white font-bold rounded-lg hover:bg-orange-700 disabled:opacity-50"
            >
              {exportingNextGen ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileSpreadsheet className="w-4 h-4" />
              )}
              Export to NextGen ({nextgenStats.total})
              {nextgenStats.breaking > 0 && (
                <span className="bg-red-500 text-white text-xs px-2 py-0.5 rounded-full ml-1">
                  {nextgenStats.breaking} BREAKING
                </span>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl shadow-lg p-4 mb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Filter className="w-5 h-5 text-gray-700" />
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-2 border-2 border-gray-300 rounded-lg focus:border-purple-500 focus:outline-none"
            >
              {CATEGORY_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="px-3 py-2 border-2 border-gray-300 rounded-lg focus:border-purple-500 focus:outline-none"
            >
              {SEVERITY_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 border-2 border-gray-300 rounded-lg focus:border-purple-500 focus:outline-none"
            >
              {STATUS_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
            <select
              value={ageFilter}
              onChange={(e) => setAgeFilter(e.target.value)}
              className="px-3 py-2 border-2 border-gray-300 rounded-lg focus:border-purple-500 focus:outline-none"
            >
              {AGE_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
          {engineFixableCount > 0 && (
            <div className="flex items-center gap-2">
              <button
                onClick={selectAllEngineFixable}
                className="px-3 py-2 text-sm bg-gray-100 text-gray-700 font-bold rounded-lg hover:bg-gray-200"
              >
                Select All Auto-Fixable ({engineFixableCount})
              </button>
              <button
                onClick={applySelectedChanges}
                disabled={applying || selectedIds.length === 0}
                className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white font-bold rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {applying ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Settings className="w-4 h-4" />
                )}
                Apply Selected ({selectedIds.length})
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Changes List */}
      <div className="space-y-4">
        {loading ? (
          <div className="bg-white rounded-xl shadow-lg p-8 text-center">
            <RefreshCw className="w-8 h-8 mx-auto text-purple-600 animate-spin mb-2" />
            <p className="text-gray-800">Loading changes...</p>
          </div>
        ) : changes.length === 0 ? (
          <div className="bg-white rounded-xl shadow-lg p-8 text-center">
            <CheckCircle2 className="w-12 h-12 mx-auto text-green-500 mb-3" />
            <p className="text-gray-900 font-bold text-lg">All Clear!</p>
            <p className="text-gray-600">No pending changes require review.</p>
          </div>
        ) : (
          changes.map((change) => (
            <div
              key={change.id}
              className={`bg-white rounded-xl shadow-lg border-l-4 overflow-hidden ${
                change.severity === 'breaking' ? 'border-red-500' :
                change.severity === 'major' ? 'border-orange-500' :
                change.severity === 'minor' ? 'border-yellow-500' :
                'border-blue-500'
              }`}
            >
              {/* Header */}
              <div
                className="p-4 cursor-pointer hover:bg-gray-50"
                onClick={() => setExpandedId(expandedId === change.id ? null : change.id)}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    {change.change_category === 'engine_fixable' && change.status === 'detected' && (
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(change.id)}
                        onChange={(e) => {
                          e.stopPropagation();
                          toggleSelectChange(change.id);
                        }}
                        onClick={(e) => e.stopPropagation()}
                        className="w-5 h-5 rounded border-2 border-gray-300 text-green-600 focus:ring-green-500"
                      />
                    )}
                    {getSeverityBadge(change.severity)}
                    {getCategoryBadge(change.change_category)}
                    {getAgeBadge(change.days_old)}
                    <div>
                      <h3 className="font-bold text-gray-900">{change.description}</h3>
                      <div className="flex items-center gap-3 mt-1 text-sm text-gray-600">
                        <span className="flex items-center gap-1">
                          <Building2 className="w-4 h-4" />
                          {change.agency_name}
                        </span>
                        <span className="text-gray-600">•</span>
                        <span>{change.change_type}</span>
                        {change.affected_field && (
                          <>
                            <span className="text-gray-600">•</span>
                            <span className="font-mono text-xs bg-gray-100 px-1 rounded">{change.affected_field}</span>
                          </>
                        )}
                        <span className="text-gray-600">•</span>
                        <span>{new Date(change.created_at).toLocaleDateString()}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    {getStatusBadge(change.status)}
                    {expandedId === change.id ? (
                      <ChevronUp className="w-5 h-5 text-gray-600" />
                    ) : (
                      <ChevronDown className="w-5 h-5 text-gray-600" />
                    )}
                  </div>
                </div>
              </div>

              {/* Expanded Details */}
              {expandedId === change.id && (
                <div className="border-t-2 border-gray-200 p-4 bg-gray-50">
                  {/* NextGen EHR Impact Banner */}
                  {change.change_category === 'nextgen_required' && (
                    <div className="mb-4 p-4 bg-orange-50 border-l-4 border-orange-500 rounded-r-lg">
                      <div className="flex items-start gap-3">
                        <ExternalLink className="w-6 h-6 text-orange-600 flex-shrink-0 mt-0.5" />
                        <div>
                          <h4 className="font-bold text-orange-800 text-lg">NextGen EHR Update Required</h4>
                          <p className="text-orange-700 text-sm mt-1">
                            This change requires modifications in NextGen EHR forms, fields, or validation rules.
                            Use the &quot;Export to NextGen&quot; button above to generate a detailed requirements document.
                          </p>
                          {change.affected_field && (
                            <div className="mt-2 flex items-center gap-2">
                              <span className="text-orange-700 font-medium">Affected Field:</span>
                              <span className="font-mono text-sm bg-orange-100 text-orange-900 px-2 py-1 rounded">
                                {change.affected_field}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-6">
                    <div>
                      <h4 className="font-bold text-gray-900 mb-2">Change Details</h4>
                      <dl className="space-y-2 text-sm">
                        <div>
                          <dt className="text-gray-600">Change Type:</dt>
                          <dd className="font-medium text-gray-900">{change.change_type}</dd>
                        </div>
                        {change.old_value && (
                          <div>
                            <dt className="text-gray-600">Old Value:</dt>
                            <dd className="font-mono bg-red-50 text-red-800 px-2 py-1 rounded">{change.old_value}</dd>
                          </div>
                        )}
                        {change.new_value && (
                          <div>
                            <dt className="text-gray-600">New Value:</dt>
                            <dd className="font-mono bg-green-50 text-green-800 px-2 py-1 rounded">{change.new_value}</dd>
                          </div>
                        )}
                        {change.document_title && (
                          <div>
                            <dt className="text-gray-600">Source Document:</dt>
                            <dd className="flex items-center gap-1">
                              <FileText className="w-4 h-4 text-purple-600" />
                              <span className="text-gray-900">{change.document_title}</span>
                            </dd>
                          </div>
                        )}
                      </dl>
                    </div>
                    <div>
                      {change.technical_impact && (
                        <div className="mb-4">
                          <h4 className="font-bold text-gray-900 mb-2 flex items-center gap-2">
                            <AlertCircle className="w-4 h-4 text-red-500" />
                            Technical Impact
                          </h4>
                          <p className="text-gray-800 text-sm bg-red-50 rounded p-3 border border-red-200">
                            {change.technical_impact}
                          </p>
                        </div>
                      )}
                      {change.implementation_notes && (
                        <div>
                          <h4 className="font-bold text-gray-900 mb-2 flex items-center gap-2">
                            <Wrench className="w-4 h-4 text-blue-500" />
                            Implementation Notes
                          </h4>
                          <p className="text-gray-800 text-sm bg-blue-50 rounded p-3 border border-blue-200">
                            {change.implementation_notes}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center justify-between mt-4 pt-4 border-t border-gray-200">
                    <Link
                      href={`/spec-manager/agencies/${change.agency_id}`}
                      className="text-purple-600 font-bold hover:underline"
                    >
                      View Agency →
                    </Link>
                    <div className="flex items-center gap-2">
                      {change.status === 'detected' && (
                        <>
                          <button
                            onClick={() => updateChangeStatus(change.id, 'reviewed')}
                            disabled={updating === change.id}
                            className="flex items-center gap-1 px-4 py-2 bg-blue-600 text-white font-bold rounded-lg hover:bg-blue-700 disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            Mark Reviewed
                          </button>
                          <button
                            onClick={() => updateChangeStatus(change.id, 'dismissed')}
                            disabled={updating === change.id}
                            className="px-4 py-2 bg-gray-200 text-gray-700 font-bold rounded-lg hover:bg-gray-300 disabled:opacity-50"
                          >
                            Dismiss
                          </button>
                        </>
                      )}
                      {change.status === 'reviewed' && (
                        <>
                          <button
                            onClick={() => updateChangeStatus(change.id, 'implemented')}
                            disabled={updating === change.id}
                            className="flex items-center gap-1 px-4 py-2 bg-green-600 text-white font-bold rounded-lg hover:bg-green-700 disabled:opacity-50"
                          >
                            <Wrench className="w-4 h-4" />
                            Mark Implemented
                          </button>
                          <button
                            className="flex items-center gap-1 px-4 py-2 bg-purple-600 text-white font-bold rounded-lg hover:bg-purple-700"
                          >
                            <Send className="w-4 h-4" />
                            Notify Stakeholders
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
