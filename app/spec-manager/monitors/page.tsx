'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Globe,
  ArrowLeft,
  Plus,
  ExternalLink,
  CheckCircle,
  AlertTriangle,
  Clock,
  RefreshCw,
  Settings,
  Trash2,
  Play,
  Pause,
} from 'lucide-react';

interface URLMonitor {
  id: number;
  name: string;
  url: string;
  agency: string;
  status: 'active' | 'paused' | 'error';
  lastCheck: string;
  lastChange: string | null;
  checkInterval: string;
  changeDetected: boolean;
}

// Demo monitors
const DEMO_MONITORS: URLMonitor[] = [
  {
    id: 1,
    name: 'DBHDS EDW Interface Spec',
    url: 'https://dbhds.virginia.gov/library/document-library/office-of-data-quality-and-visualization/enterprise-data-warehouse/interface-design/',
    agency: 'Virginia DBHDS',
    status: 'active',
    lastCheck: '2026-01-27T14:30:00',
    lastChange: '2026-01-15T09:00:00',
    checkInterval: 'Daily',
    changeDetected: false,
  },
  {
    id: 2,
    name: 'DBHDS Code Tables',
    url: 'https://dbhds.virginia.gov/library/code-tables/',
    agency: 'Virginia DBHDS',
    status: 'active',
    lastCheck: '2026-01-27T14:30:00',
    lastChange: '2026-01-20T11:30:00',
    checkInterval: 'Daily',
    changeDetected: true,
  },
  {
    id: 3,
    name: 'CMS TEDS Requirements',
    url: 'https://www.samhsa.gov/data/data-we-collect/teds',
    agency: 'SAMHSA',
    status: 'active',
    lastCheck: '2026-01-27T06:00:00',
    lastChange: null,
    checkInterval: 'Weekly',
    changeDetected: false,
  },
  {
    id: 4,
    name: 'HL7 v2.8 Standard',
    url: 'https://www.hl7.org/implement/standards/product_brief.cfm?product_id=185',
    agency: 'HL7 International',
    status: 'paused',
    lastCheck: '2026-01-20T12:00:00',
    lastChange: null,
    checkInterval: 'Monthly',
    changeDetected: false,
  },
];

export default function MonitorsPage() {
  const [monitors] = useState<URLMonitor[]>(DEMO_MONITORS);
  const [refreshing, setRefreshing] = useState<number | null>(null);

  const handleRefresh = async (id: number) => {
    setRefreshing(id);
    // Simulate check
    await new Promise((resolve) => setTimeout(resolve, 2000));
    setRefreshing(null);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-4">
          <Link
            href="/spec-manager"
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <ArrowLeft className="w-5 h-5 text-gray-600" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
              <Globe className="w-6 h-6 text-indigo-600" />
              URL Monitors
            </h1>
            <p className="text-gray-700">
              Monitor specification URLs for changes
            </p>
          </div>
        </div>
        <button className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700">
          <Plus className="w-4 h-4" />
          Add Monitor
        </button>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-4 gap-4 mb-6">
        <div className="bg-white rounded-lg shadow p-4 border-2 border-gray-200">
          <div className="text-2xl font-bold text-gray-900">{monitors.length}</div>
          <div className="text-sm text-gray-700">Total Monitors</div>
        </div>
        <div className="bg-white rounded-lg shadow p-4 border-2 border-green-200">
          <div className="text-2xl font-bold text-green-600">
            {monitors.filter((m) => m.status === 'active').length}
          </div>
          <div className="text-sm text-gray-700">Active</div>
        </div>
        <div className="bg-white rounded-lg shadow p-4 border-2 border-yellow-200">
          <div className="text-2xl font-bold text-yellow-600">
            {monitors.filter((m) => m.changeDetected).length}
          </div>
          <div className="text-sm text-gray-700">Changes Detected</div>
        </div>
        <div className="bg-white rounded-lg shadow p-4 border-2 border-gray-200">
          <div className="text-2xl font-bold text-gray-600">
            {monitors.filter((m) => m.status === 'paused').length}
          </div>
          <div className="text-sm text-gray-700">Paused</div>
        </div>
      </div>

      {/* Monitors List */}
      <div className="space-y-4">
        {monitors.map((monitor) => (
          <div
            key={monitor.id}
            className={`bg-white rounded-xl shadow-lg border-2 p-6 ${
              monitor.changeDetected
                ? 'border-yellow-400 bg-yellow-50'
                : monitor.status === 'error'
                ? 'border-red-300'
                : 'border-gray-200'
            }`}
          >
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-2">
                  <h3 className="font-bold text-gray-900 text-lg">{monitor.name}</h3>
                  {monitor.changeDetected && (
                    <span className="px-2 py-1 bg-yellow-200 text-yellow-800 rounded-full text-xs font-bold">
                      CHANGE DETECTED
                    </span>
                  )}
                  <span
                    className={`px-2 py-1 rounded-full text-xs font-medium ${
                      monitor.status === 'active'
                        ? 'bg-green-100 text-green-700'
                        : monitor.status === 'paused'
                        ? 'bg-gray-100 text-gray-600'
                        : 'bg-red-100 text-red-700'
                    }`}
                  >
                    {monitor.status.toUpperCase()}
                  </span>
                </div>

                <a
                  href={monitor.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-blue-600 hover:underline flex items-center gap-1 mb-3"
                >
                  {monitor.url.length > 80 ? monitor.url.substring(0, 80) + '...' : monitor.url}
                  <ExternalLink className="w-3 h-3" />
                </a>

                <div className="flex items-center gap-6 text-sm text-gray-700">
                  <div className="flex items-center gap-1">
                    <Clock className="w-4 h-4" />
                    Check: {monitor.checkInterval}
                  </div>
                  <div className="flex items-center gap-1">
                    {monitor.status === 'active' ? (
                      <CheckCircle className="w-4 h-4 text-green-500" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-yellow-500" />
                    )}
                    Last: {new Date(monitor.lastCheck).toLocaleDateString()}
                  </div>
                  {monitor.lastChange && (
                    <div className="flex items-center gap-1 text-yellow-600 font-medium">
                      <AlertTriangle className="w-4 h-4" />
                      Changed: {new Date(monitor.lastChange).toLocaleDateString()}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleRefresh(monitor.id)}
                  disabled={refreshing === monitor.id}
                  className="p-2 hover:bg-gray-100 rounded-lg disabled:opacity-50"
                  title="Check Now"
                >
                  <RefreshCw
                    className={`w-5 h-5 text-gray-700 ${
                      refreshing === monitor.id ? 'animate-spin' : ''
                    }`}
                  />
                </button>
                <button
                  className="p-2 hover:bg-gray-100 rounded-lg"
                  title={monitor.status === 'active' ? 'Pause' : 'Resume'}
                >
                  {monitor.status === 'active' ? (
                    <Pause className="w-5 h-5 text-gray-700" />
                  ) : (
                    <Play className="w-5 h-5 text-green-500" />
                  )}
                </button>
                <button className="p-2 hover:bg-gray-100 rounded-lg" title="Settings">
                  <Settings className="w-5 h-5 text-gray-700" />
                </button>
                <button className="p-2 hover:bg-red-100 rounded-lg" title="Delete">
                  <Trash2 className="w-5 h-5 text-red-500" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Info Box */}
      <div className="mt-8 bg-indigo-50 border-2 border-indigo-200 rounded-xl p-6">
        <h3 className="font-bold text-indigo-800 mb-2">How URL Monitoring Works</h3>
        <p className="text-indigo-700 text-sm mb-3">
          URL monitors periodically check specification pages for content changes. When a change
          is detected, stakeholders with notifications enabled will receive an alert. This helps
          ensure your system stays compliant with the latest state reporting requirements.
        </p>
        <ul className="text-sm text-indigo-700 space-y-1">
          <li>&#8226; <strong>Daily checks</strong> recommended for critical spec documents</li>
          <li>&#8226; <strong>Weekly checks</strong> suitable for stable reference documents</li>
          <li>&#8226; <strong>Change detection</strong> uses content hashing to identify updates</li>
        </ul>
      </div>
    </div>
  );
}
