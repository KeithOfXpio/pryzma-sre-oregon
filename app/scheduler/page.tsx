'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Clock,
  Calendar,
  Play,
  Pause,
  RefreshCw,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Settings,
  History,
  Zap,
  Sun,
  Sunrise,
  Sunset,
  Moon,
  ArrowRight,
  FileText,
  Loader2,
} from 'lucide-react';

interface BatchSchedule {
  id: number;
  schedule_name: string;
  run_time: string;
  enabled: number;
  last_run: string | null;
  next_run: string | null;
  description: string;
}

interface RecentBatchRun {
  id: number;
  batch_id: string;
  schedule_name: string;
  status: string;
  total_records: number;
  valid_records: number;
  rejected_records: number;
  started_at: string;
  completed_at: string;
}

interface SchedulerStats {
  todayRuns: number;
  todayRecords: number;
  todayRejections: number;
  pendingRecords: number;
  nextScheduledRun: string | null;
}

export default function SchedulerPage() {
  const [schedules, setSchedules] = useState<BatchSchedule[]>([]);
  const [recentRuns, setRecentRuns] = useState<RecentBatchRun[]>([]);
  const [stats, setStats] = useState<SchedulerStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [runningBatch, setRunningBatch] = useState<string | null>(null);
  const [togglingSchedule, setTogglingSchedule] = useState<number | null>(null);

  useEffect(() => {
    fetchSchedulerData();
  }, []);

  async function fetchSchedulerData() {
    setLoading(true);
    try {
      const response = await fetch('/api/scheduler/schedule');
      if (response.ok) {
        const data = await response.json();
        setSchedules(data.schedules || []);
        setRecentRuns(data.recentRuns || []);
        setStats(data.stats || null);
      } else {
        // Demo data if API not ready
        setSchedules([
          { id: 1, schedule_name: 'morning_batch_1', run_time: '07:00', enabled: 1, last_run: '2026-01-26T07:05:23', next_run: '2026-01-27T07:00:00', description: 'First morning batch - captures overnight changes' },
          { id: 2, schedule_name: 'morning_batch_2', run_time: '10:00', enabled: 1, last_run: '2026-01-26T10:03:15', next_run: '2026-01-27T10:00:00', description: 'Mid-morning batch - captures early appointments' },
          { id: 3, schedule_name: 'afternoon_batch_1', run_time: '13:00', enabled: 1, last_run: '2026-01-26T13:06:42', next_run: '2026-01-27T13:00:00', description: 'After-lunch batch - captures morning activity' },
          { id: 4, schedule_name: 'afternoon_batch_2', run_time: '16:00', enabled: 1, last_run: '2026-01-26T16:02:38', next_run: '2026-01-27T16:00:00', description: 'Late afternoon batch - captures afternoon activity' },
          { id: 5, schedule_name: 'evening_batch', run_time: '19:00', enabled: 1, last_run: '2026-01-26T19:04:11', next_run: '2026-01-27T19:00:00', description: 'End of day batch - final daily submission' },
        ]);
        setStats({
          todayRuns: 5,
          todayRecords: 51,
          todayRejections: 5,
          pendingRecords: 3,
          nextScheduledRun: '2026-01-27T07:00:00',
        });
      }
    } catch (error) {
      console.error('Failed to fetch scheduler data:', error);
    } finally {
      setLoading(false);
    }
  }

  async function toggleSchedule(scheduleId: number, currentEnabled: number) {
    setTogglingSchedule(scheduleId);
    try {
      const response = await fetch('/api/scheduler/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'toggle',
          scheduleId,
          enabled: currentEnabled === 1 ? 0 : 1,
        }),
      });
      if (response.ok) {
        await fetchSchedulerData();
      }
    } catch (error) {
      console.error('Failed to toggle schedule:', error);
    } finally {
      setTogglingSchedule(null);
    }
  }

  async function runBatchNow(scheduleName: string) {
    setRunningBatch(scheduleName);
    try {
      const response = await fetch('/api/scheduler/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'run-now',
          scheduleName,
        }),
      });
      if (response.ok) {
        await fetchSchedulerData();
      }
    } catch (error) {
      console.error('Failed to run batch:', error);
    } finally {
      setRunningBatch(null);
    }
  }

  const getTimeIcon = (runTime: string) => {
    const hour = parseInt(runTime.split(':')[0]);
    if (hour < 10) return <Sunrise className="w-5 h-5 text-orange-500" />;
    if (hour < 14) return <Sun className="w-5 h-5 text-yellow-500" />;
    if (hour < 18) return <Sunset className="w-5 h-5 text-orange-600" />;
    return <Moon className="w-5 h-5 text-indigo-500" />;
  };

  const formatTime = (time: string) => {
    const [hours, minutes] = time.split(':');
    const hour = parseInt(hours);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const hour12 = hour % 12 || 12;
    return `${hour12}:${minutes} ${ampm}`;
  };

  const getNextRunCountdown = (nextRun: string | null) => {
    if (!nextRun) return 'Not scheduled';
    const next = new Date(nextRun);
    const now = new Date();
    const diff = next.getTime() - now.getTime();
    if (diff < 0) return 'Overdue';
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    if (hours > 0) return `in ${hours}h ${minutes}m`;
    return `in ${minutes}m`;
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="bg-white rounded-xl shadow-lg p-6 mb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-blue-100 rounded-xl flex items-center justify-center">
              <Calendar className="w-7 h-7 text-blue-600" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-black">Batch Scheduler</h1>
              <p className="text-gray-800">
                5 Daily Batches - DBHDS State Reporting Workflow
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={fetchSchedulerData}
              className="flex items-center gap-2 px-4 py-2 bg-gray-100 text-black font-bold rounded-lg hover:bg-gray-200"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              onClick={() => runBatchNow('manual')}
              disabled={runningBatch !== null}
              className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white font-bold rounded-lg hover:bg-green-700 disabled:opacity-50"
            >
              {runningBatch === 'manual' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Zap className="w-4 h-4" />
              )}
              Run Batch Now
            </button>
          </div>
        </div>
      </div>

      {/* Today's Stats */}
      {stats && (
        <div className="grid grid-cols-5 gap-4 mb-6">
          <div className="bg-blue-100 border-2 border-blue-300 rounded-xl p-4 text-center">
            <Clock className="w-8 h-8 mx-auto text-blue-600 mb-2" />
            <div className="text-3xl font-bold text-blue-800">{stats.todayRuns}</div>
            <div className="text-sm font-bold text-blue-700">Batches Today</div>
          </div>
          <div className="bg-green-100 border-2 border-green-300 rounded-xl p-4 text-center">
            <CheckCircle2 className="w-8 h-8 mx-auto text-green-600 mb-2" />
            <div className="text-3xl font-bold text-green-800">{stats.todayRecords}</div>
            <div className="text-sm font-bold text-green-700">Records Processed</div>
          </div>
          <div className="bg-red-100 border-2 border-red-300 rounded-xl p-4 text-center">
            <XCircle className="w-8 h-8 mx-auto text-red-600 mb-2" />
            <div className="text-3xl font-bold text-red-800">{stats.todayRejections}</div>
            <div className="text-sm font-bold text-red-700">Rejections</div>
          </div>
          <div className="bg-yellow-100 border-2 border-yellow-300 rounded-xl p-4 text-center">
            <AlertTriangle className="w-8 h-8 mx-auto text-yellow-600 mb-2" />
            <div className="text-3xl font-bold text-yellow-800">{stats.pendingRecords}</div>
            <div className="text-sm font-bold text-yellow-700">Pending Changes</div>
          </div>
          <div className="bg-purple-100 border-2 border-purple-300 rounded-xl p-4 text-center">
            <Calendar className="w-8 h-8 mx-auto text-purple-600 mb-2" />
            <div className="text-lg font-bold text-purple-800">
              {stats.nextScheduledRun ? getNextRunCountdown(stats.nextScheduledRun) : 'N/A'}
            </div>
            <div className="text-sm font-bold text-purple-700">Next Batch</div>
          </div>
        </div>
      )}

      {/* Daily Schedule Timeline */}
      <div className="bg-white rounded-xl shadow-lg border-2 border-gray-200 overflow-hidden mb-6">
        <div className="bg-gray-100 p-4 border-b-2 border-gray-200">
          <h2 className="font-bold text-black text-lg flex items-center gap-2">
            <Clock className="w-5 h-5 text-blue-600" />
            Daily Batch Schedule (5x per day)
          </h2>
          <p className="text-sm text-gray-700 mt-1">
            Per Pryzma/NextGen workflow - batches run at fixed times to capture changes
          </p>
        </div>

        {/* Visual Timeline */}
        <div className="p-6">
          <div className="relative">
            {/* Timeline line */}
            <div className="absolute top-8 left-0 right-0 h-2 bg-gray-200 rounded-full"></div>

            {/* Timeline markers */}
            <div className="relative flex justify-between">
              {schedules.map((schedule, index) => {
                const isActive = schedule.enabled === 1;
                const isPast = new Date(`2026-01-26T${schedule.run_time}:00`) < new Date();
                return (
                  <div key={schedule.id} className="flex flex-col items-center" style={{ width: '18%' }}>
                    {/* Marker */}
                    <div className={`w-16 h-16 rounded-full flex items-center justify-center z-10 border-4 ${
                      isActive
                        ? isPast
                          ? 'bg-green-500 border-green-300'
                          : 'bg-blue-500 border-blue-300'
                        : 'bg-gray-300 border-gray-200'
                    }`}>
                      {getTimeIcon(schedule.run_time)}
                    </div>

                    {/* Time */}
                    <div className={`mt-3 text-xl font-bold ${isActive ? 'text-black' : 'text-gray-400'}`}>
                      {formatTime(schedule.run_time)}
                    </div>

                    {/* Description */}
                    <div className={`mt-1 text-xs text-center px-2 ${isActive ? 'text-gray-700' : 'text-gray-400'}`}>
                      {schedule.description.split(' - ')[0]}
                    </div>

                    {/* Status */}
                    <div className="mt-2">
                      {isActive ? (
                        <span className="px-2 py-1 bg-green-200 text-green-800 rounded-full text-xs font-bold">
                          ACTIVE
                        </span>
                      ) : (
                        <span className="px-2 py-1 bg-gray-200 text-gray-600 rounded-full text-xs font-bold">
                          DISABLED
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Schedule Table */}
        <div className="border-t-2 border-gray-200">
          <table className="w-full">
            <thead>
              <tr className="bg-gray-50 border-b-2 border-gray-200">
                <th className="text-left p-4 font-bold text-black">Batch</th>
                <th className="text-center p-4 font-bold text-black">Time</th>
                <th className="text-left p-4 font-bold text-black">Description</th>
                <th className="text-center p-4 font-bold text-black">Last Run</th>
                <th className="text-center p-4 font-bold text-black">Status</th>
                <th className="text-center p-4 font-bold text-black">Actions</th>
              </tr>
            </thead>
            <tbody>
              {schedules.map((schedule) => (
                <tr key={schedule.id} className={`border-b border-gray-200 ${schedule.enabled ? '' : 'bg-gray-50 opacity-60'}`}>
                  <td className="p-4">
                    <div className="flex items-center gap-3">
                      {getTimeIcon(schedule.run_time)}
                      <span className="font-bold text-black">
                        {schedule.schedule_name.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                      </span>
                    </div>
                  </td>
                  <td className="p-4 text-center">
                    <span className="text-2xl font-bold text-black">{formatTime(schedule.run_time)}</span>
                  </td>
                  <td className="p-4 text-gray-800">{schedule.description}</td>
                  <td className="p-4 text-center">
                    {schedule.last_run ? (
                      <div>
                        <div className="font-bold text-black">
                          {new Date(schedule.last_run).toLocaleDateString()}
                        </div>
                        <div className="text-xs text-gray-600">
                          {new Date(schedule.last_run).toLocaleTimeString()}
                        </div>
                      </div>
                    ) : (
                      <span className="text-gray-500">Never</span>
                    )}
                  </td>
                  <td className="p-4 text-center">
                    <button
                      onClick={() => toggleSchedule(schedule.id, schedule.enabled)}
                      disabled={togglingSchedule === schedule.id}
                      className={`px-4 py-2 rounded-lg font-bold text-sm transition-colors ${
                        schedule.enabled
                          ? 'bg-green-200 text-green-800 hover:bg-green-300'
                          : 'bg-gray-200 text-gray-600 hover:bg-gray-300'
                      }`}
                    >
                      {togglingSchedule === schedule.id ? (
                        <Loader2 className="w-4 h-4 animate-spin inline" />
                      ) : schedule.enabled ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 inline mr-1" />
                          Enabled
                        </>
                      ) : (
                        <>
                          <Pause className="w-4 h-4 inline mr-1" />
                          Disabled
                        </>
                      )}
                    </button>
                  </td>
                  <td className="p-4 text-center">
                    <button
                      onClick={() => runBatchNow(schedule.schedule_name)}
                      disabled={runningBatch !== null || !schedule.enabled}
                      className="px-3 py-2 bg-blue-600 text-white font-bold rounded-lg hover:bg-blue-700 disabled:opacity-50 text-sm"
                    >
                      {runningBatch === schedule.schedule_name ? (
                        <Loader2 className="w-4 h-4 animate-spin inline" />
                      ) : (
                        <>
                          <Play className="w-4 h-4 inline mr-1" />
                          Run Now
                        </>
                      )}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Batch Runs */}
      <div className="bg-white rounded-xl shadow-lg border-2 border-gray-200 overflow-hidden">
        <div className="bg-gray-100 p-4 border-b-2 border-gray-200 flex items-center justify-between">
          <h2 className="font-bold text-black text-lg flex items-center gap-2">
            <History className="w-5 h-5 text-blue-600" />
            Recent Batch Runs
          </h2>
          <Link href="/batches" className="text-blue-600 font-bold text-sm hover:underline flex items-center gap-1">
            View All Batches <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
        <div className="divide-y divide-gray-200">
          {recentRuns.length === 0 ? (
            <div className="p-8 text-center">
              <Clock className="w-12 h-12 mx-auto text-gray-400 mb-3" />
              <p className="text-gray-800 font-medium">No batch runs recorded yet</p>
              <p className="text-gray-600 text-sm">Batches will appear here once they run</p>
            </div>
          ) : (
            recentRuns.slice(0, 10).map((run) => (
              <div key={run.id} className="p-4 flex items-center gap-4 hover:bg-gray-50">
                {run.status === 'completed' ? (
                  <CheckCircle2 className="w-6 h-6 text-green-500" />
                ) : run.status === 'failed' ? (
                  <XCircle className="w-6 h-6 text-red-500" />
                ) : (
                  <Loader2 className="w-6 h-6 text-blue-500 animate-spin" />
                )}
                <div className="flex-1">
                  <div className="flex items-center gap-3">
                    <span className="font-bold text-black">{run.batch_id}</span>
                    <span className="px-2 py-1 bg-blue-100 text-blue-800 rounded text-xs font-bold">
                      {run.schedule_name?.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()) || 'Manual'}
                    </span>
                  </div>
                  <div className="text-sm text-gray-700 mt-1">
                    <span className="text-green-700 font-bold">{run.valid_records}</span> valid,{' '}
                    <span className="text-red-700 font-bold">{run.rejected_records}</span> rejected
                    {' | '}
                    {new Date(run.completed_at).toLocaleString()}
                  </div>
                </div>
                <Link
                  href={`/batches?id=${run.batch_id}`}
                  className="px-3 py-2 bg-gray-100 text-black font-bold rounded-lg hover:bg-gray-200 text-sm"
                >
                  <FileText className="w-4 h-4 inline mr-1" />
                  Details
                </Link>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Help Section */}
      <div className="mt-6 bg-blue-50 border-2 border-blue-200 rounded-xl p-6">
        <h3 className="font-bold text-blue-900 mb-3 flex items-center gap-2">
          <Settings className="w-5 h-5" />
          About the 5x Daily Batch Schedule
        </h3>
        <div className="grid grid-cols-2 gap-6 text-sm text-blue-800">
          <div>
            <h4 className="font-bold mb-2">Why 5 Batches?</h4>
            <ul className="space-y-1 list-disc list-inside">
              <li><strong>7:00 AM</strong> - Captures overnight admissions/discharges</li>
              <li><strong>10:00 AM</strong> - Captures early morning appointments</li>
              <li><strong>1:00 PM</strong> - Catches up on morning clinical activity</li>
              <li><strong>4:00 PM</strong> - Captures afternoon appointments</li>
              <li><strong>7:00 PM</strong> - Final daily sweep before end of business</li>
            </ul>
          </div>
          <div>
            <h4 className="font-bold mb-2">How It Works</h4>
            <ul className="space-y-1 list-disc list-inside">
              <li>Each batch scans for new/changed records since last run</li>
              <li>Records are validated against 70+ DBHDS rules</li>
              <li>Valid records are converted to HL7 v2.8 messages</li>
              <li>Messages are queued for transmission via Mirth Connect</li>
              <li>Rejections appear in the Rejection Queue for remediation</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
