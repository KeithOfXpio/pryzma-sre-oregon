'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Users,
  FileText,
  Clock,
  AlertTriangle,
  ArrowRight,
  PlayCircle,
  CheckCircle,
  XCircle,
  RefreshCw,
} from 'lucide-react';

interface DashboardStats {
  totalPatients: number;
  totalAdmissions: number;
  totalDischarges: number;
  pendingRecords: number;
  lastBatchTime: string | null;
  nextBatchTime: string | null;
  recentErrors: number;
}

interface RecentBatch {
  id: number;
  batch_id: string;
  status: string;
  total_records: number;
  valid_records: number;
  rejected_records: number;
  completed_at: string;
}

export default function Dashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [recentBatches, setRecentBatches] = useState<RecentBatch[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  async function fetchDashboardData() {
    try {
      const response = await fetch('/api/stats');
      if (response.ok) {
        const data = await response.json();
        setStats({
          totalPatients: data.totalPatients || 0,
          totalAdmissions: data.totalAdmissions || 0,
          totalDischarges: data.totalDischarges || 0,
          pendingRecords: data.pendingRecords || 0,
          lastBatchTime: data.lastBatchTime || null,
          nextBatchTime: data.nextBatchTime || null,
          recentErrors: data.recentErrors || 0,
        });
        setRecentBatches(data.recentBatches || []);
      }
    } catch (error) {
      console.error('Failed to fetch dashboard data:', error);
    } finally {
      setLoading(false);
    }
  }

  const statCards = [
    {
      title: 'Total Patients',
      value: stats?.totalPatients || 0,
      icon: Users,
      color: 'bg-blue-500',
      link: '/admission',
    },
    {
      title: 'Admissions (A01)',
      value: stats?.totalAdmissions || 0,
      icon: FileText,
      color: 'bg-green-500',
      link: '/batches',
    },
    {
      title: 'Discharges (A03)',
      value: stats?.totalDischarges || 0,
      icon: FileText,
      color: 'bg-purple-500',
      link: '/batches',
    },
    {
      title: 'Pending Records',
      value: stats?.pendingRecords || 0,
      icon: Clock,
      color: 'bg-yellow-500',
      link: '/pipeline',
    },
    {
      title: 'Pending Rejections',
      value: stats?.recentErrors || 0,
      icon: AlertTriangle,
      color: stats?.recentErrors ? 'bg-red-500' : 'bg-gray-400',
      link: '/rejections',
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Hero Section */}
      <div className="bg-gradient-to-r from-blue-600 to-blue-800 rounded-xl shadow-lg p-8 mb-8 text-white">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center">
          <div>
            <h1 className="text-3xl font-bold mb-2">
              Pryzma State Reporting Engine
            </h1>
            <p className="text-blue-100 text-lg mb-4">
              Virginia DBHDS ADT Submission - Fairfax-Falls Church CSB (23A)
            </p>
            <div className="flex flex-wrap gap-2">
              <span className="bg-blue-900/50 px-3 py-1 rounded-full text-sm">
                HL7 v2.8
              </span>
              <span className="bg-blue-900/50 px-3 py-1 rounded-full text-sm">
                ADT: A01, A03, A05, A08
              </span>
              <span className="bg-blue-900/50 px-3 py-1 rounded-full text-sm">
                70+ Validation Rules
              </span>
            </div>
          </div>
          <div className="mt-4 md:mt-0 flex flex-col gap-2">
            <Link
              href="/admission"
              className="flex items-center gap-2 bg-white text-blue-700 px-6 py-3 rounded-lg font-semibold hover:bg-blue-50 transition-colors"
            >
              <FileText className="w-5 h-5" />
              New CSB Admission
            </Link>
            <Link
              href="/pipeline"
              className="flex items-center gap-2 bg-blue-900/50 text-white px-6 py-3 rounded-lg font-semibold hover:bg-blue-900/70 transition-colors"
            >
              <PlayCircle className="w-5 h-5" />
              Run Pipeline
            </Link>
          </div>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
        {statCards.map((card, index) => (
          <Link
            key={index}
            href={card.link}
            className="bg-white rounded-lg shadow-md p-6 hover:shadow-lg transition-shadow"
          >
            <div className="flex items-center justify-between mb-2">
              <div
                className={`${card.color} p-2 rounded-lg`}
              >
                <card.icon className="w-6 h-6 text-white" />
              </div>
              <ArrowRight className="w-4 h-4 text-gray-400" />
            </div>
            <div className="text-2xl font-bold text-black">
              {loading ? '...' : card.value}
            </div>
            <div className="text-sm font-medium text-black">{card.title}</div>
          </Link>
        ))}
      </div>

      {/* Pipeline Flow Diagram */}
      <div className="bg-white rounded-xl shadow-lg p-6 mb-8">
        <h2 className="text-xl font-bold text-black mb-4">
          State Reporting Pipeline
        </h2>
        <div className="flex flex-wrap items-center justify-center gap-2 md:gap-4">
          {[
            { name: 'NextGen EHR', desc: 'Extract', color: 'bg-blue-500' },
            { name: 'Validate', desc: '70+ Rules', color: 'bg-yellow-500' },
            { name: 'Transform', desc: 'Code Mapping', color: 'bg-purple-500' },
            { name: 'Build HL7', desc: 'v2.8 ADT', color: 'bg-green-500' },
            { name: 'Mirth', desc: 'Integration', color: 'bg-orange-500' },
            { name: 'DBHDS', desc: 'State', color: 'bg-red-500' },
          ].map((stage, index, arr) => (
            <div key={stage.name} className="flex items-center">
              <div className="flex flex-col items-center">
                <div
                  className={`${stage.color} text-white px-4 py-2 rounded-lg text-center min-w-[100px]`}
                >
                  <div className="font-semibold text-sm">{stage.name}</div>
                  <div className="text-xs opacity-80">{stage.desc}</div>
                </div>
              </div>
              {index < arr.length - 1 && (
                <ArrowRight className="w-6 h-6 text-gray-400 mx-1" />
              )}
            </div>
          ))}
        </div>
        <div className="mt-4 text-center">
          <Link
            href="/pipeline"
            className="text-blue-600 hover:text-blue-800 font-medium inline-flex items-center gap-1"
          >
            View Production Pipeline <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>

      {/* Recent Batches and Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Recent Batches */}
        <div className="bg-white rounded-xl shadow-lg p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-bold text-black">Recent Batches</h2>
            <Link
              href="/batches"
              className="text-blue-600 hover:text-blue-800 text-sm font-medium"
            >
              View All
            </Link>
          </div>
          {recentBatches.length === 0 ? (
            <div className="text-center py-8 text-black">
              <Clock className="w-12 h-12 mx-auto mb-2 text-gray-500" />
              <p className="font-medium">No batches processed yet</p>
              <p className="text-sm mt-1 text-gray-700">
                Submit an admission to start processing
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {recentBatches.map((batch) => (
                <div
                  key={batch.id}
                  className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
                >
                  <div className="flex items-center gap-3">
                    {batch.status === 'completed' ? (
                      <CheckCircle className="w-5 h-5 text-green-500" />
                    ) : batch.status === 'failed' ? (
                      <XCircle className="w-5 h-5 text-red-500" />
                    ) : (
                      <RefreshCw className="w-5 h-5 text-yellow-500 animate-spin" />
                    )}
                    <div>
                      <div className="font-bold text-sm text-black">{batch.batch_id}</div>
                      <div className="text-xs text-gray-700 font-medium">
                        {batch.valid_records}/{batch.total_records} valid
                      </div>
                    </div>
                  </div>
                  <div className="text-xs text-gray-700 font-medium">
                    {new Date(batch.completed_at).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Quick Actions */}
        <div className="bg-white rounded-xl shadow-lg p-6">
          <h2 className="text-xl font-bold text-black mb-4">Quick Actions</h2>
          <div className="space-y-3">
            <Link
              href="/admission"
              className="flex items-center justify-between p-4 bg-blue-50 rounded-lg hover:bg-blue-100 transition-colors"
            >
              <div className="flex items-center gap-3">
                <FileText className="w-6 h-6 text-blue-600" />
                <div>
                  <div className="font-semibold text-blue-900">
                    New CSB Admission Form
                  </div>
                  <div className="text-sm text-blue-700">
                    Create A01 admission record
                  </div>
                </div>
              </div>
              <ArrowRight className="w-5 h-5 text-blue-600" />
            </Link>

            <Link
              href="/pipeline"
              className="flex items-center justify-between p-4 bg-green-50 rounded-lg hover:bg-green-100 transition-colors"
            >
              <div className="flex items-center gap-3">
                <PlayCircle className="w-6 h-6 text-green-600" />
                <div>
                  <div className="font-semibold text-green-900">
                    Run Pipeline Now
                  </div>
                  <div className="text-sm text-green-700">
                    Process pending records
                  </div>
                </div>
              </div>
              <ArrowRight className="w-5 h-5 text-green-600" />
            </Link>

            <Link
              href="/batches"
              className="flex items-center justify-between p-4 bg-purple-50 rounded-lg hover:bg-purple-100 transition-colors"
            >
              <div className="flex items-center gap-3">
                <Clock className="w-6 h-6 text-purple-600" />
                <div>
                  <div className="font-semibold text-purple-900">
                    View Batch History
                  </div>
                  <div className="text-sm text-purple-700">
                    Review past submissions
                  </div>
                </div>
              </div>
              <ArrowRight className="w-5 h-5 text-purple-600" />
            </Link>

            <Link
              href="/rejections"
              className="flex items-center justify-between p-4 bg-red-50 rounded-lg hover:bg-red-100 transition-colors"
            >
              <div className="flex items-center gap-3">
                <AlertTriangle className="w-6 h-6 text-red-600" />
                <div>
                  <div className="font-semibold text-red-900">
                    Manage Rejections
                  </div>
                  <div className="text-sm text-red-700">
                    Fix and resubmit rejected records
                  </div>
                </div>
              </div>
              <ArrowRight className="w-5 h-5 text-red-600" />
            </Link>
          </div>

          {/* Scheduler Status */}
          <div className="mt-6 p-4 bg-gray-50 rounded-lg">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <RefreshCw className="w-5 h-5 text-black" />
                <span className="font-bold text-black">
                  Scheduler Status
                </span>
              </div>
              <span className="px-2 py-1 bg-green-100 text-green-800 rounded-full text-xs font-bold">
                Active
              </span>
            </div>
            <div className="mt-2 text-sm text-black font-medium">
              5x Daily (7am, 10am, 1pm, 4pm, 7pm) | Processes new/changed records
            </div>
            {stats?.nextBatchTime && (
              <div className="mt-1 text-sm text-gray-700 font-medium">
                Next run: {stats.nextBatchTime}
              </div>
            )}
            <Link
              href="/scheduler"
              className="mt-2 text-blue-600 hover:text-blue-800 text-sm font-medium inline-flex items-center gap-1"
            >
              Manage Schedule <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        </div>
      </div>

      {/* DBHDS Requirements Summary */}
      <div className="mt-8 bg-white rounded-xl shadow-lg p-6">
        <h2 className="text-xl font-bold text-black mb-4">
          DBHDS Reporting Requirements
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div>
            <h3 className="font-bold text-black mb-2">Message Types</h3>
            <ul className="text-sm text-black space-y-1">
              <li>A01 - Admit/Visit Notification</li>
              <li>A03 - Discharge/End Visit</li>
              <li>A05 - Pre-Admit</li>
              <li>A08 - Update Patient Information</li>
            </ul>
          </div>
          <div>
            <h3 className="font-bold text-black mb-2">HL7 Segments</h3>
            <ul className="text-sm text-black space-y-1">
              <li>MSH - Message Header</li>
              <li>EVN - Event Type</li>
              <li>PID - Patient Identification</li>
              <li>PV1 - Patient Visit</li>
              <li>ZAA - Behavioral Health (52 fields)</li>
              <li>DG1 - Diagnosis</li>
              <li>IN1 - Insurance</li>
            </ul>
          </div>
          <div>
            <h3 className="font-bold text-black mb-2">Validation</h3>
            <ul className="text-sm text-black space-y-1">
              <li>70+ DBHDS Business Rules</li>
              <li>Required field validation</li>
              <li>Code table lookups</li>
              <li>Cross-field logic checks</li>
              <li>Date range validation</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
