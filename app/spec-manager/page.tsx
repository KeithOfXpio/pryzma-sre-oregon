'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Building2,
  FileText,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Upload,
  Globe,
  Users,
  ArrowRight,
  RefreshCw,
  Search,
  Plus,
  XCircle,
  Eye,
  Settings,
  Bell,
  TrendingUp,
  Map,
  History,
} from 'lucide-react';

interface DashboardStats {
  totalAgencies: number;
  activeAgencies: number;
  pendingChanges: number;
  breakingChanges: number;
  documentsThisMonth: number;
  monitorsActive: number;
  lastCheckTime: string | null;
}

interface RecentChange {
  id: number;
  agency_code: string;
  agency_name: string;
  change_type: string;
  severity: string;
  description: string;
  status: string;
  created_at: string;
}

interface Agency {
  id: number;
  code: string;
  name: string;
  state_code: string;
  active: number;
  document_count: number;
  pending_changes: number;
  last_spec_check: string | null;
}

export default function SpecManagerDashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [recentChanges, setRecentChanges] = useState<RecentChange[]>([]);
  const [agencies, setAgencies] = useState<Agency[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    fetchDashboardData();
  }, []);

  async function fetchDashboardData() {
    setLoading(true);
    try {
      const response = await fetch('/api/spec-manager/stats');
      if (response.ok) {
        const data = await response.json();
        setStats(data.stats);
        setRecentChanges(data.recentChanges || []);
        setAgencies(data.agencies || []);
      } else {
        // Demo data if API not ready
        setStats({
          totalAgencies: 1,
          activeAgencies: 1,
          pendingChanges: 0,
          breakingChanges: 0,
          documentsThisMonth: 0,
          monitorsActive: 0,
          lastCheckTime: null,
        });
        setAgencies([{
          id: 1,
          code: 'DBHDS',
          name: 'Virginia DBHDS',
          state_code: 'VA',
          active: 1,
          document_count: 0,
          pending_changes: 0,
          last_spec_check: null,
        }]);
      }
    } catch (error) {
      console.error('Failed to fetch dashboard data:', error);
      // Set demo data on error
      setStats({
        totalAgencies: 1,
        activeAgencies: 1,
        pendingChanges: 0,
        breakingChanges: 0,
        documentsThisMonth: 0,
        monitorsActive: 0,
        lastCheckTime: null,
      });
    } finally {
      setLoading(false);
    }
  }

  const getSeverityBadge = (severity: string) => {
    switch (severity) {
      case 'breaking':
        return <span className="px-2 py-1 bg-red-200 text-red-800 rounded-full text-xs font-bold">BREAKING</span>;
      case 'major':
        return <span className="px-2 py-1 bg-orange-200 text-orange-800 rounded-full text-xs font-bold">MAJOR</span>;
      case 'minor':
        return <span className="px-2 py-1 bg-yellow-200 text-yellow-800 rounded-full text-xs font-bold">MINOR</span>;
      default:
        return <span className="px-2 py-1 bg-gray-200 text-gray-800 rounded-full text-xs font-bold">{severity.toUpperCase()}</span>;
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'detected':
        return <AlertTriangle className="w-5 h-5 text-yellow-600" />;
      case 'reviewed':
        return <Eye className="w-5 h-5 text-blue-600" />;
      case 'approved':
        return <CheckCircle2 className="w-5 h-5 text-green-600" />;
      case 'implemented':
        return <CheckCircle2 className="w-5 h-5 text-green-600" />;
      case 'rejected':
        return <XCircle className="w-5 h-5 text-red-600" />;
      default:
        return <Clock className="w-5 h-5 text-gray-600" />;
    }
  };

  const filteredAgencies = agencies.filter(agency =>
    agency.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    agency.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
    agency.state_code.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // Group agencies by state
  const stateGroups = filteredAgencies.reduce((acc, agency) => {
    if (!acc[agency.state_code]) {
      acc[agency.state_code] = [];
    }
    acc[agency.state_code].push(agency);
    return acc;
  }, {} as Record<string, Agency[]>);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="bg-white rounded-xl shadow-lg p-6 mb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-purple-100 rounded-xl flex items-center justify-center">
              <Map className="w-7 h-7 text-purple-600" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">XPIO Spec Manager</h1>
              <p className="text-gray-800">
                State Reporting Change Management System
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={fetchDashboardData}
              className="flex items-center gap-2 px-4 py-2 bg-gray-100 text-gray-900 font-bold rounded-lg hover:bg-gray-200"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <Link
              href="/spec-manager/agencies/new"
              className="flex items-center gap-2 px-4 py-2 bg-purple-600 text-white font-bold rounded-lg hover:bg-purple-700"
            >
              <Plus className="w-4 h-4" />
              Add Agency
            </Link>
          </div>
        </div>
      </div>

      {/* Stats Cards */}
      {stats && (
        <div className="grid grid-cols-6 gap-4 mb-6">
          <div className="bg-blue-100 border-2 border-blue-300 rounded-xl p-4 text-center">
            <Building2 className="w-8 h-8 mx-auto text-blue-600 mb-2" />
            <div className="text-3xl font-bold text-blue-800">{stats.totalAgencies}</div>
            <div className="text-sm font-bold text-blue-700">Total Agencies</div>
          </div>
          <div className="bg-green-100 border-2 border-green-300 rounded-xl p-4 text-center">
            <CheckCircle2 className="w-8 h-8 mx-auto text-green-600 mb-2" />
            <div className="text-3xl font-bold text-green-800">{stats.activeAgencies}</div>
            <div className="text-sm font-bold text-green-700">Active</div>
          </div>
          <div className="bg-yellow-100 border-2 border-yellow-300 rounded-xl p-4 text-center">
            <Clock className="w-8 h-8 mx-auto text-yellow-600 mb-2" />
            <div className="text-3xl font-bold text-yellow-800">{stats.pendingChanges}</div>
            <div className="text-sm font-bold text-yellow-700">Pending Changes</div>
          </div>
          <div className="bg-red-100 border-2 border-red-300 rounded-xl p-4 text-center">
            <AlertTriangle className="w-8 h-8 mx-auto text-red-600 mb-2" />
            <div className="text-3xl font-bold text-red-800">{stats.breakingChanges}</div>
            <div className="text-sm font-bold text-red-700">Breaking Changes</div>
          </div>
          <div className="bg-purple-100 border-2 border-purple-300 rounded-xl p-4 text-center">
            <FileText className="w-8 h-8 mx-auto text-purple-600 mb-2" />
            <div className="text-3xl font-bold text-purple-800">{stats.documentsThisMonth}</div>
            <div className="text-sm font-bold text-purple-700">Docs This Month</div>
          </div>
          <div className="bg-indigo-100 border-2 border-indigo-300 rounded-xl p-4 text-center">
            <Globe className="w-8 h-8 mx-auto text-indigo-600 mb-2" />
            <div className="text-3xl font-bold text-indigo-800">{stats.monitorsActive}</div>
            <div className="text-sm font-bold text-indigo-700">URL Monitors</div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-3 gap-6">
        {/* Recent Changes Panel */}
        <div className="col-span-2 bg-white rounded-xl shadow-lg border-2 border-gray-200 overflow-hidden">
          <div className="bg-gray-100 p-4 border-b-2 border-gray-200 flex items-center justify-between">
            <h2 className="font-bold text-gray-900 text-lg flex items-center gap-2">
              <Bell className="w-5 h-5 text-purple-600" />
              Recent Changes Requiring Review
            </h2>
            <Link href="/spec-manager/changes" className="text-purple-600 font-bold text-sm hover:underline flex items-center gap-1">
              View All <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="divide-y divide-gray-200">
            {recentChanges.length === 0 ? (
              <div className="p-8 text-center">
                <CheckCircle2 className="w-12 h-12 mx-auto text-green-500 mb-3" />
                <p className="text-gray-800 font-medium">No pending changes!</p>
                <p className="text-gray-600 text-sm">All specifications are up to date.</p>
              </div>
            ) : (
              recentChanges.slice(0, 5).map((change) => (
                <Link
                  key={change.id}
                  href={`/spec-manager/changes/${change.id}`}
                  className="p-4 flex items-center gap-4 hover:bg-gray-50"
                >
                  {getStatusIcon(change.status)}
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-gray-900">{change.agency_code}:</span>
                      <span className="text-gray-800">{change.description}</span>
                    </div>
                    <div className="text-sm text-gray-600 mt-1">
                      {change.change_type} • {new Date(change.created_at).toLocaleDateString()}
                    </div>
                  </div>
                  {getSeverityBadge(change.severity)}
                </Link>
              ))
            )}
          </div>
        </div>

        {/* Quick Actions Panel */}
        <div className="bg-white rounded-xl shadow-lg border-2 border-gray-200 overflow-hidden">
          <div className="bg-gray-100 p-4 border-b-2 border-gray-200">
            <h2 className="font-bold text-gray-900 text-lg flex items-center gap-2">
              <Settings className="w-5 h-5 text-purple-600" />
              Quick Actions
            </h2>
          </div>
          <div className="p-4 space-y-3">
            <Link
              href="/spec-manager/documents/upload"
              className="w-full flex items-center gap-3 p-3 bg-purple-50 border-2 border-purple-200 rounded-lg hover:bg-purple-100"
            >
              <Upload className="w-5 h-5 text-purple-600" />
              <span className="font-bold text-purple-800">Upload New Spec Document</span>
            </Link>
            <Link
              href="/spec-manager/agencies"
              className="w-full flex items-center gap-3 p-3 bg-blue-50 border-2 border-blue-200 rounded-lg hover:bg-blue-100"
            >
              <Building2 className="w-5 h-5 text-blue-600" />
              <span className="font-bold text-blue-800">Manage Agencies</span>
            </Link>
            <Link
              href="/spec-manager/stakeholders"
              className="w-full flex items-center gap-3 p-3 bg-green-50 border-2 border-green-200 rounded-lg hover:bg-green-100"
            >
              <Users className="w-5 h-5 text-green-600" />
              <span className="font-bold text-green-800">Manage Stakeholders</span>
            </Link>
            <Link
              href="/spec-manager/monitors"
              className="w-full flex items-center gap-3 p-3 bg-indigo-50 border-2 border-indigo-200 rounded-lg hover:bg-indigo-100"
            >
              <Globe className="w-5 h-5 text-indigo-600" />
              <span className="font-bold text-indigo-800">URL Monitors</span>
            </Link>
            <Link
              href="/spec-manager/changelog"
              className="w-full flex items-center gap-3 p-3 bg-orange-50 border-2 border-orange-200 rounded-lg hover:bg-orange-100"
            >
              <History className="w-5 h-5 text-orange-600" />
              <span className="font-bold text-orange-800">Change Log</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Agencies by State */}
      <div className="mt-6 bg-white rounded-xl shadow-lg border-2 border-gray-200 overflow-hidden">
        <div className="bg-gray-100 p-4 border-b-2 border-gray-200 flex items-center justify-between">
          <h2 className="font-bold text-gray-900 text-lg flex items-center gap-2">
            <Building2 className="w-5 h-5 text-purple-600" />
            Agencies by State
          </h2>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-600" />
            <input
              type="text"
              placeholder="Search agencies..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-4 py-2 border-2 border-gray-300 rounded-lg text-sm focus:border-purple-500 focus:outline-none"
            />
          </div>
        </div>
        <div className="p-6">
          {Object.keys(stateGroups).length === 0 ? (
            <div className="text-center py-8">
              <Building2 className="w-12 h-12 mx-auto text-gray-600 mb-3" />
              <p className="text-gray-800 font-medium">No agencies found</p>
              <Link
                href="/spec-manager/agencies/new"
                className="mt-3 inline-flex items-center gap-2 text-purple-600 font-bold hover:underline"
              >
                <Plus className="w-4 h-4" /> Add your first agency
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-6 gap-4">
              {Object.entries(stateGroups).map(([stateCode, stateAgencies]) => (
                <div key={stateCode} className="relative">
                  <Link
                    href={`/spec-manager/agencies?state=${stateCode}`}
                    className={`block p-4 rounded-xl border-2 text-center hover:shadow-md transition-shadow ${
                      stateAgencies.some(a => a.pending_changes > 0)
                        ? 'bg-yellow-50 border-yellow-300'
                        : 'bg-gray-50 border-gray-200'
                    }`}
                  >
                    <div className="text-2xl font-bold text-gray-900">{stateCode}</div>
                    <div className="text-sm text-gray-600">{stateAgencies.length} {stateAgencies.length === 1 ? 'agency' : 'agencies'}</div>
                    {stateAgencies.some(a => a.pending_changes > 0) && (
                      <div className="absolute -top-2 -right-2 w-5 h-5 bg-yellow-500 rounded-full flex items-center justify-center">
                        <span className="text-xs font-bold text-white">!</span>
                      </div>
                    )}
                  </Link>
                </div>
              ))}
              <Link
                href="/spec-manager/agencies/new"
                className="p-4 rounded-xl border-2 border-dashed border-gray-300 text-center hover:border-purple-400 hover:bg-purple-50 flex flex-col items-center justify-center"
              >
                <Plus className="w-6 h-6 text-gray-600 mb-1" />
                <div className="text-sm font-bold text-gray-600">Add State</div>
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Implementation Status */}
      <div className="mt-6 bg-white rounded-xl shadow-lg border-2 border-gray-200 overflow-hidden">
        <div className="bg-gray-100 p-4 border-b-2 border-gray-200">
          <h2 className="font-bold text-gray-900 text-lg flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-purple-600" />
            Implementation Status
          </h2>
        </div>
        <div className="p-6">
          <div className="grid grid-cols-4 gap-6">
            <div className="text-center">
              <div className="text-4xl font-bold text-green-600">{agencies.filter(a => a.active).length}</div>
              <div className="text-sm font-bold text-gray-600">Production Ready</div>
              <div className="mt-2 h-2 bg-gray-200 rounded-full overflow-hidden">
                <div className="h-full bg-green-500" style={{ width: `${(agencies.filter(a => a.active).length / Math.max(agencies.length, 1)) * 100}%` }}></div>
              </div>
            </div>
            <div className="text-center">
              <div className="text-4xl font-bold text-blue-600">0</div>
              <div className="text-sm font-bold text-gray-600">In Testing</div>
              <div className="mt-2 h-2 bg-gray-200 rounded-full overflow-hidden">
                <div className="h-full bg-blue-500" style={{ width: '0%' }}></div>
              </div>
            </div>
            <div className="text-center">
              <div className="text-4xl font-bold text-yellow-600">0</div>
              <div className="text-sm font-bold text-gray-600">In Development</div>
              <div className="mt-2 h-2 bg-gray-200 rounded-full overflow-hidden">
                <div className="h-full bg-yellow-500" style={{ width: '0%' }}></div>
              </div>
            </div>
            <div className="text-center">
              <div className="text-4xl font-bold text-gray-600">0</div>
              <div className="text-sm font-bold text-gray-600">Not Started</div>
              <div className="mt-2 h-2 bg-gray-200 rounded-full overflow-hidden">
                <div className="h-full bg-gray-500" style={{ width: '0%' }}></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
