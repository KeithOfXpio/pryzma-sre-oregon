'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  History,
  RefreshCw,
  FileText,
  CheckCircle2,
  Clock,
  Calendar,
  User,
  ArrowRight,
  AlertTriangle,
  Zap,
  XCircle,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  GitBranch,
  Activity,
} from 'lucide-react';

interface VersionHistory {
  id: number;
  title: string;
  version: string | null;
  effective_date: string | null;
  expiration_date: string | null;
  status: string;
  created_at: string;
  is_current: boolean;
  change_count: number;
}

interface ImplementationEvent {
  id: number;
  action_type: string;
  description: string;
  performed_by: string | null;
  created_at: string;
  agency_code: string | null;
  change_severity: string | null;
  can_rollback: boolean;
  rolled_back: boolean;
}

interface Summary {
  totalVersions: number;
  activeVersion: string | null;
  productionDate: string | null;
  totalEvents: number;
  lastActivity: string | null;
}

export default function ChangeLogPage() {
  const [versions, setVersions] = useState<VersionHistory[]>([]);
  const [timeline, setTimeline] = useState<ImplementationEvent[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'versions' | 'timeline'>('versions');
  const [expandedVersion, setExpandedVersion] = useState<number | null>(null);

  useEffect(() => {
    fetchChangelog();
  }, []);

  async function fetchChangelog() {
    setLoading(true);
    try {
      const response = await fetch('/api/spec-manager/changelog');
      if (response.ok) {
        const data = await response.json();
        setVersions(data.data.versions || []);
        setTimeline(data.data.timeline || []);
        setSummary(data.data.summary || null);
      }
    } catch (error) {
      console.error('Failed to fetch changelog:', error);
    } finally {
      setLoading(false);
    }
  }

  const getStatusBadge = (status: string, isCurrent: boolean) => {
    if (isCurrent) {
      return (
        <span className="inline-flex items-center gap-1 px-3 py-1 bg-green-100 text-green-800 rounded-full text-sm font-bold">
          <CheckCircle2 className="w-4 h-4" /> IN PRODUCTION
        </span>
      );
    }
    switch (status) {
      case 'active':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-1 bg-blue-100 text-blue-800 rounded-full text-xs font-bold">
            <CheckCircle2 className="w-3 h-3" /> Active
          </span>
        );
      case 'pending':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-1 bg-yellow-100 text-yellow-800 rounded-full text-xs font-bold">
            <Clock className="w-3 h-3" /> Pending
          </span>
        );
      case 'archived':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-1 bg-gray-100 text-gray-600 rounded-full text-xs font-bold">
            Archived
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

  const getActionIcon = (actionType: string) => {
    switch (actionType) {
      case 'change_detected':
        return <AlertTriangle className="w-4 h-4 text-yellow-600" />;
      case 'change_reviewed':
        return <CheckCircle2 className="w-4 h-4 text-blue-600" />;
      case 'change_implemented':
        return <Zap className="w-4 h-4 text-green-600" />;
      case 'document_uploaded':
        return <FileText className="w-4 h-4 text-purple-600" />;
      case 'document_analyzed':
        return <Activity className="w-4 h-4 text-purple-600" />;
      case 'agency_created':
      case 'agency_updated':
        return <GitBranch className="w-4 h-4 text-indigo-600" />;
      case 'rollback':
        return <RotateCcw className="w-4 h-4 text-red-600" />;
      default:
        return <Clock className="w-4 h-4 text-gray-600" />;
    }
  };

  const getSeverityColor = (severity: string | null) => {
    switch (severity) {
      case 'breaking':
        return 'border-l-red-500 bg-red-50';
      case 'major':
        return 'border-l-orange-500 bg-orange-50';
      case 'minor':
        return 'border-l-yellow-500 bg-yellow-50';
      default:
        return 'border-l-gray-300 bg-white';
    }
  };

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  const formatDateTime = (dateStr: string | null) => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="bg-white rounded-xl shadow-lg p-6 mb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <History className="w-10 h-10 text-indigo-600" />
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Change Log</h1>
              <p className="text-gray-800">
                Version history and implementation timeline
              </p>
            </div>
          </div>
          <button
            onClick={fetchChangelog}
            className="flex items-center gap-2 px-4 py-2 bg-gray-100 text-gray-900 font-bold rounded-lg hover:bg-gray-200"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {/* Summary Stats */}
        {summary && (
          <div className="flex items-center gap-6 mt-4 pt-4 border-t-2 border-gray-200">
            <div className="flex items-center gap-2">
              <GitBranch className="w-5 h-5 text-indigo-600" />
              <span className="text-gray-900 font-bold">{summary.totalVersions}</span>
              <span className="text-gray-600">Versions</span>
            </div>
            {summary.activeVersion && (
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-green-600" />
                <span className="text-gray-900 font-bold">V{summary.activeVersion}</span>
                <span className="text-gray-600">Active</span>
              </div>
            )}
            {summary.productionDate && (
              <div className="flex items-center gap-2">
                <Calendar className="w-5 h-5 text-purple-600" />
                <span className="text-gray-600">Production:</span>
                <span className="text-gray-900 font-bold">{formatDate(summary.productionDate)}</span>
              </div>
            )}
            <div className="flex items-center gap-2">
              <Activity className="w-5 h-5 text-blue-600" />
              <span className="text-gray-900 font-bold">{summary.totalEvents}</span>
              <span className="text-gray-600">Events</span>
            </div>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="bg-white rounded-xl shadow-lg mb-6">
        <div className="flex border-b-2 border-gray-200">
          <button
            onClick={() => setActiveTab('versions')}
            className={`flex-1 px-6 py-4 font-bold text-center transition-colors ${
              activeTab === 'versions'
                ? 'text-indigo-600 border-b-2 border-indigo-600 -mb-0.5'
                : 'text-gray-600 hover:text-gray-800'
            }`}
          >
            <div className="flex items-center justify-center gap-2">
              <GitBranch className="w-5 h-5" />
              Version History
            </div>
          </button>
          <button
            onClick={() => setActiveTab('timeline')}
            className={`flex-1 px-6 py-4 font-bold text-center transition-colors ${
              activeTab === 'timeline'
                ? 'text-indigo-600 border-b-2 border-indigo-600 -mb-0.5'
                : 'text-gray-600 hover:text-gray-800'
            }`}
          >
            <div className="flex items-center justify-center gap-2">
              <Activity className="w-5 h-5" />
              Implementation Timeline
            </div>
          </button>
        </div>

        {/* Content */}
        <div className="p-6">
          {loading ? (
            <div className="text-center py-12">
              <RefreshCw className="w-8 h-8 mx-auto text-indigo-600 animate-spin mb-2" />
              <p className="text-gray-800">Loading changelog...</p>
            </div>
          ) : activeTab === 'versions' ? (
            /* Version History */
            <div className="space-y-4">
              {versions.length === 0 ? (
                <div className="text-center py-12">
                  <GitBranch className="w-12 h-12 mx-auto text-gray-600 mb-3" />
                  <p className="text-gray-800 font-medium">No version history yet</p>
                  <p className="text-gray-600 text-sm">Upload specification documents to track versions</p>
                </div>
              ) : (
                versions.map((version, index) => (
                  <div
                    key={version.id}
                    className={`border-2 rounded-xl overflow-hidden ${
                      version.is_current ? 'border-green-500' : 'border-gray-200'
                    }`}
                  >
                    <div
                      className={`p-4 cursor-pointer hover:bg-gray-50 ${
                        version.is_current ? 'bg-green-50' : ''
                      }`}
                      onClick={() => setExpandedVersion(expandedVersion === version.id ? null : version.id)}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-4">
                          <div className="flex items-center gap-2">
                            {index < versions.length - 1 && (
                              <div className="w-0.5 h-full bg-gray-300 absolute left-6 top-full" />
                            )}
                            <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                              version.is_current ? 'bg-green-500' : 'bg-indigo-500'
                            }`}>
                              <span className="text-white font-bold text-sm">
                                {version.version ? `V${version.version}` : '?'}
                              </span>
                            </div>
                          </div>
                          <div>
                            <div className="flex items-center gap-3">
                              <h3 className="font-bold text-gray-900">{version.title}</h3>
                              {getStatusBadge(version.status, version.is_current)}
                            </div>
                            <div className="flex items-center gap-4 mt-1 text-sm text-gray-600">
                              <span className="flex items-center gap-1">
                                <Calendar className="w-4 h-4" />
                                {version.effective_date
                                  ? `Effective: ${formatDate(version.effective_date)}`
                                  : `Created: ${formatDate(version.created_at)}`
                                }
                              </span>
                              {version.expiration_date && (
                                <span className="flex items-center gap-1 text-red-600">
                                  <XCircle className="w-4 h-4" />
                                  Expired: {formatDate(version.expiration_date)}
                                </span>
                              )}
                              <span className="flex items-center gap-1">
                                <AlertTriangle className="w-4 h-4" />
                                {version.change_count} changes
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          {expandedVersion === version.id ? (
                            <ChevronUp className="w-5 h-5 text-gray-600" />
                          ) : (
                            <ChevronDown className="w-5 h-5 text-gray-600" />
                          )}
                        </div>
                      </div>
                    </div>

                    {expandedVersion === version.id && (
                      <div className="border-t-2 border-gray-200 p-4 bg-gray-50">
                        <div className="grid grid-cols-2 gap-6">
                          <div>
                            <h4 className="font-bold text-gray-900 mb-3">Version Details</h4>
                            <dl className="space-y-2 text-sm">
                              <div className="flex justify-between">
                                <dt className="text-gray-600">Version:</dt>
                                <dd className="font-mono font-bold text-gray-900">{version.version || 'Not Set'}</dd>
                              </div>
                              <div className="flex justify-between">
                                <dt className="text-gray-600">Status:</dt>
                                <dd className="font-medium text-gray-900">{version.status}</dd>
                              </div>
                              <div className="flex justify-between">
                                <dt className="text-gray-600">Effective Date:</dt>
                                <dd className="font-medium text-gray-900">{formatDate(version.effective_date)}</dd>
                              </div>
                              <div className="flex justify-between">
                                <dt className="text-gray-600">Expiration Date:</dt>
                                <dd className="font-medium text-gray-900">{formatDate(version.expiration_date)}</dd>
                              </div>
                              <div className="flex justify-between">
                                <dt className="text-gray-600">Associated Changes:</dt>
                                <dd className="font-medium text-gray-900">{version.change_count}</dd>
                              </div>
                            </dl>
                          </div>
                          <div>
                            <h4 className="font-bold text-gray-900 mb-3">Actions</h4>
                            <div className="space-y-2">
                              <Link
                                href={`/spec-manager/changes?document=${version.id}`}
                                className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white font-bold rounded-lg hover:bg-indigo-700"
                              >
                                <AlertTriangle className="w-4 h-4" />
                                View Changes
                              </Link>
                              {version.is_current && (
                                <div className="px-4 py-2 bg-green-100 text-green-800 rounded-lg text-sm">
                                  This is the current production version
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          ) : (
            /* Implementation Timeline */
            <div className="relative">
              {timeline.length === 0 ? (
                <div className="text-center py-12">
                  <Activity className="w-12 h-12 mx-auto text-gray-600 mb-3" />
                  <p className="text-gray-800 font-medium">No implementation events yet</p>
                  <p className="text-gray-600 text-sm">Events will appear here as changes are detected and implemented</p>
                </div>
              ) : (
                <div className="space-y-0">
                  {/* Timeline line */}
                  <div className="absolute left-6 top-0 bottom-0 w-0.5 bg-gray-200" />

                  {timeline.map((event, index) => (
                    <div
                      key={event.id}
                      className={`relative pl-14 pb-6 ${
                        index === timeline.length - 1 ? '' : ''
                      }`}
                    >
                      {/* Timeline dot */}
                      <div className={`absolute left-4 w-5 h-5 rounded-full border-2 border-white shadow flex items-center justify-center ${
                        event.rolled_back ? 'bg-gray-400' :
                        event.action_type.includes('implement') ? 'bg-green-500' :
                        event.action_type.includes('detect') ? 'bg-yellow-500' :
                        event.action_type.includes('review') ? 'bg-blue-500' :
                        'bg-gray-500'
                      }`}>
                        <div className="w-2 h-2 bg-white rounded-full" />
                      </div>

                      <div className={`border-l-4 rounded-r-lg p-4 ${getSeverityColor(event.change_severity)}`}>
                        <div className="flex items-start justify-between">
                          <div className="flex items-start gap-3">
                            {getActionIcon(event.action_type)}
                            <div>
                              <p className="font-medium text-gray-900">{event.description}</p>
                              <div className="flex items-center gap-3 mt-1 text-sm text-gray-600">
                                <span className="flex items-center gap-1">
                                  <Clock className="w-3 h-3" />
                                  {formatDateTime(event.created_at)}
                                </span>
                                {event.performed_by && (
                                  <span className="flex items-center gap-1">
                                    <User className="w-3 h-3" />
                                    {event.performed_by}
                                  </span>
                                )}
                                {event.agency_code && (
                                  <span className="px-2 py-0.5 bg-gray-200 text-gray-700 rounded text-xs font-mono">
                                    {event.agency_code}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            {event.rolled_back && (
                              <span className="px-2 py-1 bg-red-100 text-red-700 rounded text-xs font-bold">
                                ROLLED BACK
                              </span>
                            )}
                            {event.can_rollback && !event.rolled_back && (
                              <button className="px-2 py-1 text-xs text-gray-700 hover:text-red-600 flex items-center gap-1">
                                <RotateCcw className="w-3 h-3" />
                                Rollback
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Quick Links */}
      <div className="bg-gray-100 rounded-xl p-4">
        <div className="flex items-center justify-between">
          <span className="text-gray-600 font-medium">Quick Links:</span>
          <div className="flex items-center gap-4">
            <Link
              href="/spec-manager/changes"
              className="flex items-center gap-1 text-indigo-600 font-bold hover:underline"
            >
              View All Changes <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/spec-manager/documents"
              className="flex items-center gap-1 text-indigo-600 font-bold hover:underline"
            >
              Document Library <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
