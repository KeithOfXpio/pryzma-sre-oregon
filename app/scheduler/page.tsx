'use client';

/* Batch Scheduler — /scheduler
 *
 * PIPELINE ROLE: ORCHESTRATION — configure and monitor batch schedules.
 *
 * ADT mode: Schedules HL7 batch generation + submission to DBHDS via Mirth.
 * VIDES mode: Schedules VIDES assessment packaging + SFTP upload to WaMS.
 *
 * Sections:
 *   1. Today's Stats — summary cards for the current day
 *   2. Workflow Mode — toggle between Pre-flight and Production
 *   3. Configured Schedules — visual timeline + table of scheduled batch runs
 *   4. Recent Batch Runs — paginated history of completed batches
 */

import { useState, useEffect, useCallback } from 'react';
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
  Upload,
} from 'lucide-react';
import PageHeader from '@/components/PageHeader';
import Pagination from '@/components/ui/Pagination';
import StatusBadge from '@/components/ui/StatusBadge';
import InteractionModal from '@/components/ui/InteractionModal';
import Button from '@/components/ui/Button';
import { useSubmissionType } from '@/lib/submission-type-context';

interface BatchSchedule {
  id: number;
  schedule_name: string;
  run_time: string;
  enabled: boolean;
  last_run: string | null;
  next_run: string | null;
  description: string;
  schedule_type: string | null;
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

const RUNS_PAGE_SIZE = 10;

export default function SchedulerPage() {
  const { isVIDES } = useSubmissionType();

  const [schedules, setSchedules] = useState<BatchSchedule[]>([]);
  const [recentRuns, setRecentRuns] = useState<RecentBatchRun[]>([]);
  const [totalRuns, setTotalRuns] = useState(0);
  const [runsOffset, setRunsOffset] = useState(0);
  const [stats, setStats] = useState<SchedulerStats | null>(null);
  const [workflowMode, setWorkflowMode] = useState<'preflight' | 'production'>('production');
  const [loading, setLoading] = useState(true);
  const [runningBatch, setRunningBatch] = useState<string | null>(null);
  const [togglingSchedule, setTogglingSchedule] = useState<number | null>(null);
  const [switchingMode, setSwitchingMode] = useState(false);

  // New Schedule modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newScheduleName, setNewScheduleName] = useState('');
  const [newScheduleTime, setNewScheduleTime] = useState('08:00');
  const [newScheduleType, setNewScheduleType] = useState<string>('production');
  const [newScheduleDescription, setNewScheduleDescription] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const fetchSchedulerData = useCallback(async (offset = 0) => {
    setLoading(true);
    try {
      const subType = isVIDES ? 'vides' : 'adt';
      const response = await fetch(`/api/scheduler/schedule?runs_limit=${RUNS_PAGE_SIZE}&runs_offset=${offset}&submission_type=${subType}`);
      if (response.ok) {
        const data = await response.json();
        setSchedules(data.schedules || []);
        setRecentRuns(data.recentRuns || []);
        setTotalRuns(data.totalRuns ?? data.recentRuns?.length ?? 0);
        setStats(data.stats || null);
        setWorkflowMode(data.workflowMode || 'production');
      } else {
        // Demo fallback if API not ready
        setSchedules([
          { id: 1, schedule_name: 'preflight_11am', run_time: '11:00', enabled: true, last_run: null, next_run: '2026-01-27T11:00:00', description: 'Pre-flight validation - generate fix file for clinicians', schedule_type: 'preflight' },
          { id: 2, schedule_name: 'submission_3pm', run_time: '15:00', enabled: true, last_run: null, next_run: '2026-01-27T15:00:00', description: 'Submit corrected batch to DBHDS (records fixed since 11am)', schedule_type: 'submission' },
          { id: 3, schedule_name: 'morning_batch_1', run_time: '07:00', enabled: true, last_run: '2026-01-26T07:05:23', next_run: '2026-01-27T07:00:00', description: 'First morning batch - captures overnight changes', schedule_type: 'production' },
          { id: 4, schedule_name: 'morning_batch_2', run_time: '10:00', enabled: true, last_run: '2026-01-26T10:03:15', next_run: '2026-01-27T10:00:00', description: 'Mid-morning batch - captures early appointments', schedule_type: 'production' },
          { id: 5, schedule_name: 'afternoon_batch_1', run_time: '13:00', enabled: true, last_run: '2026-01-26T13:06:42', next_run: '2026-01-27T13:00:00', description: 'After-lunch batch - captures morning activity', schedule_type: 'production' },
          { id: 6, schedule_name: 'afternoon_batch_2', run_time: '16:00', enabled: true, last_run: '2026-01-26T16:02:38', next_run: '2026-01-27T16:00:00', description: 'Late afternoon batch - captures afternoon activity', schedule_type: 'production' },
          { id: 7, schedule_name: 'evening_batch', run_time: '19:00', enabled: true, last_run: '2026-01-26T19:04:11', next_run: '2026-01-27T19:00:00', description: 'End of day batch - final daily submission', schedule_type: 'production' },
        ]);
        setStats({
          todayRuns: 5,
          todayRecords: 51,
          todayRejections: 5,
          pendingRecords: 3,
          nextScheduledRun: '2026-01-27T07:00:00',
        });
        setTotalRuns(0);
      }
    } catch (error) {
      console.error('Failed to fetch scheduler data:', error);
    } finally {
      setLoading(false);
    }
  }, [isVIDES]);

  useEffect(() => {
    fetchSchedulerData(runsOffset);
  }, [runsOffset, fetchSchedulerData]);

  // Reset on submission type switch
  useEffect(() => {
    setRunsOffset(0);
  }, [isVIDES]);

  function handleRunsPageChange(newOffset: number) {
    setRunsOffset(newOffset);
  }

  async function switchWorkflowMode(mode: 'preflight' | 'production') {
    setSwitchingMode(true);
    try {
      const response = await fetch('/api/scheduler/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'set-workflow-mode',
          workflowMode: mode,
        }),
      });
      if (response.ok) {
        setWorkflowMode(mode);
        await fetchSchedulerData(runsOffset);
      }
    } catch (error) {
      console.error('Failed to switch workflow mode:', error);
    } finally {
      setSwitchingMode(false);
    }
  }

  async function toggleSchedule(scheduleId: number, currentEnabled: boolean) {
    setTogglingSchedule(scheduleId);
    try {
      const response = await fetch('/api/scheduler/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'toggle',
          scheduleId,
          enabled: !currentEnabled,
        }),
      });
      if (response.ok) {
        await fetchSchedulerData(runsOffset);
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
        await fetchSchedulerData(runsOffset);
      }
    } catch (error) {
      console.error('Failed to run batch:', error);
    } finally {
      setRunningBatch(null);
    }
  }

  function openCreateModal() {
    setNewScheduleName('');
    setNewScheduleTime('08:00');
    setNewScheduleType('production');
    setNewScheduleDescription('');
    setCreateError(null);
    setShowCreateModal(true);
  }

  async function createSchedule() {
    if (!newScheduleName.trim() || !newScheduleTime) return;

    setCreating(true);
    setCreateError(null);
    try {
      const response = await fetch('/api/scheduler/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create',
          scheduleName: newScheduleName.trim().toLowerCase().replace(/\s+/g, '_'),
          runTime: newScheduleTime,
          scheduleType: newScheduleType,
          description: newScheduleDescription.trim() || undefined,
          enabled: true,
        }),
      });
      if (response.ok) {
        setShowCreateModal(false);
        await fetchSchedulerData(runsOffset);
      } else {
        const data = await response.json();
        setCreateError(data.error || 'Failed to create schedule');
      }
    } catch (error) {
      setCreateError('Network error — could not create schedule');
    } finally {
      setCreating(false);
    }
  }

  const getTimeIcon = (runTime: string) => {
    const hour = parseInt(runTime.split(':')[0], 10);
    if (hour < 10) return <Sunrise className="w-5 h-5 text-orange-500" />;
    if (hour < 14) return <Sun className="w-5 h-5 text-yellow-500" />;
    if (hour < 18) return <Sunset className="w-5 h-5 text-orange-600" />;
    return <Moon className="w-5 h-5 text-indigo-500" />;
  };

  const formatTime = (time: string) => {
    const [hours, minutes] = time.split(':');
    const hour = parseInt(hours, 10);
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

  // =========================================================================
  // Render
  // =========================================================================

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <PageHeader
        title={isVIDES ? 'VIDES Batch Scheduler' : 'Batch Scheduler'}
        subtitle={
          isVIDES
            ? schedules.length > 0
              ? `${schedules.filter(s => s.enabled).length} Active Schedules — VIDES assessment packaging`
              : 'WaMS VIDES Assessment Submission Workflow'
            : schedules.length > 0
              ? `${schedules.filter(s => s.enabled).length} Active Schedules — ${workflowMode === 'preflight' ? 'Pre-flight Workflow' : 'Production Workflow'}`
              : 'DBHDS State Reporting Workflow'
        }
        icon={<Calendar className="w-7 h-7" />}
        actions={
          <>
            <button
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium bg-primary text-white rounded hover:bg-primary-hover transition-colors"
            >
              <Calendar className="w-4 h-4" />
              New Schedule
            </button>
            <button
              onClick={() => fetchSchedulerData(runsOffset)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium bg-surface-muted text-[var(--text-primary)] rounded hover:bg-surface-hover transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              onClick={() => runBatchNow('manual')}
              disabled={runningBatch !== null}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium bg-success text-white rounded hover:bg-success-hover disabled:opacity-50 transition-colors"
            >
              {runningBatch === 'manual' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Zap className="w-4 h-4" />
              )}
              Run Batch Now
            </button>
          </>
        }
      />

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
            <div className="text-sm font-bold text-green-700">
              {isVIDES ? 'Assessments Processed' : 'Records Processed'}
            </div>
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

      {/* Workflow Mode Toggle */}
      <div className="bg-white rounded-xl shadow-lg border-2 border-gray-200 p-4 mb-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-bold text-gray-900 text-lg">Workflow Mode</h2>
            <p className="text-sm text-gray-700">
              {isVIDES
                ? workflowMode === 'preflight'
                  ? 'Validate assessments before SFTP upload'
                  : 'Direct SFTP uploads throughout the day'
                : workflowMode === 'preflight'
                  ? '11am validation with fix file, 3pm corrected submission'
                  : 'Direct batch submissions throughout the day'}
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => switchWorkflowMode('preflight')}
              disabled={switchingMode || workflowMode === 'preflight'}
              className={`px-4 py-2 rounded-lg font-bold transition-colors ${
                workflowMode === 'preflight'
                  ? 'bg-purple-600 text-white'
                  : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
              } disabled:opacity-50`}
            >
              {switchingMode ? <Loader2 className="w-4 h-4 animate-spin inline mr-1" /> : null}
              Pre-flight Mode
            </button>
            <button
              onClick={() => switchWorkflowMode('production')}
              disabled={switchingMode || workflowMode === 'production'}
              className={`px-4 py-2 rounded-lg font-bold transition-colors ${
                workflowMode === 'production'
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
              } disabled:opacity-50`}
            >
              {switchingMode ? <Loader2 className="w-4 h-4 animate-spin inline mr-1" /> : null}
              Production Mode
            </button>
          </div>
        </div>
      </div>

      {/* Configured Schedules */}
      <div className="bg-white rounded-xl shadow-lg border-2 border-gray-200 overflow-hidden mb-6">
        <div className="bg-gray-100 p-4 border-b-2 border-gray-200">
          <h2 className="font-bold text-gray-900 text-lg flex items-center gap-2">
            <Clock className="w-5 h-5 text-blue-600" />
            Configured Schedules ({schedules.filter(s => s.enabled).length} active)
          </h2>
          <p className="text-sm text-gray-700 mt-1">
            {isVIDES
              ? 'Scheduled times for assessment packaging and SFTP upload'
              : 'Batches run at scheduled times to capture and submit changes'}
          </p>
        </div>

        {/* Visual Timeline */}
        {schedules.length > 0 && (
          <div className="p-6 overflow-x-auto">
            <div className="relative" style={{ minWidth: `${Math.max(schedules.length * 140, 400)}px` }}>
              {/* Timeline line */}
              <div className="absolute top-8 left-0 right-0 h-2 bg-gray-200 rounded-full"></div>

              {/* Timeline markers */}
              <div className="relative flex justify-between">
                {schedules.map((schedule) => {
                  const isActive = schedule.enabled;
                  const today = new Date().toISOString().split('T')[0];
                  const isPast = new Date(`${today}T${schedule.run_time}:00`) < new Date();
                  return (
                    <div key={schedule.id} className="flex flex-col items-center flex-1 min-w-[120px]">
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
                      <div className={`mt-3 text-xl font-bold ${isActive ? 'text-gray-900' : 'text-gray-600'}`}>
                        {formatTime(schedule.run_time)}
                      </div>

                      {/* Description */}
                      <div className={`mt-1 text-xs text-center px-2 ${isActive ? 'text-gray-700' : 'text-gray-600'}`}>
                        {schedule.description?.split(' - ')[0] || schedule.schedule_name}
                      </div>

                      {/* Schedule Type Badge */}
                      {schedule.schedule_type && schedule.schedule_type !== 'production' && (
                        <div className="mt-1">
                          <span className={`px-2 py-0.5 rounded text-xs font-bold ${
                            schedule.schedule_type === 'preflight'
                              ? 'bg-purple-200 text-purple-800'
                              : 'bg-orange-200 text-orange-800'
                          }`}>
                            {schedule.schedule_type.toUpperCase()}
                          </span>
                        </div>
                      )}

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
        )}

        {/* Schedule Table */}
        <div className="border-t-2 border-gray-200">
          <table className="w-full">
            <thead>
              <tr className="bg-gray-50 border-b-2 border-gray-200">
                <th className="text-left p-4 font-bold text-gray-900">Batch</th>
                <th className="text-center p-4 font-bold text-gray-900">Type</th>
                <th className="text-center p-4 font-bold text-gray-900">Time</th>
                <th className="text-left p-4 font-bold text-gray-900">Description</th>
                <th className="text-center p-4 font-bold text-gray-900">Last Run</th>
                <th className="text-center p-4 font-bold text-gray-900">Status</th>
                <th className="text-center p-4 font-bold text-gray-900">Actions</th>
              </tr>
            </thead>
            <tbody>
              {schedules.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center">
                    <Clock className="w-12 h-12 mx-auto text-gray-400 mb-3" />
                    <p className="text-gray-600 font-medium">No schedules configured</p>
                    <p className="text-gray-500 text-sm mt-1">
                      {isVIDES
                        ? 'VIDES assessment upload schedules will appear here once configured'
                        : 'Batch schedules will appear here once configured'}
                    </p>
                  </td>
                </tr>
              ) : (
                schedules.map((schedule) => (
                  <tr key={schedule.id} className={`border-b border-gray-200 ${schedule.enabled ? '' : 'bg-gray-50 opacity-60'}`}>
                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        {getTimeIcon(schedule.run_time)}
                        <span className="font-bold text-gray-900">
                          {schedule.schedule_name.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                        </span>
                      </div>
                    </td>
                    <td className="p-4 text-center">
                      <span className={`px-2 py-1 rounded text-xs font-bold ${
                        schedule.schedule_type === 'preflight'
                          ? 'bg-purple-200 text-purple-800'
                          : schedule.schedule_type === 'submission'
                            ? 'bg-orange-200 text-orange-800'
                            : 'bg-blue-200 text-blue-800'
                      }`}>
                        {(schedule.schedule_type || 'production').toUpperCase()}
                      </span>
                    </td>
                    <td className="p-4 text-center">
                      <span className="text-2xl font-bold text-gray-900">{formatTime(schedule.run_time)}</span>
                    </td>
                    <td className="p-4 text-gray-800">{schedule.description}</td>
                    <td className="p-4 text-center">
                      {schedule.last_run ? (
                        <div>
                          <div className="font-bold text-gray-900">
                            {new Date(schedule.last_run).toLocaleDateString()}
                          </div>
                          <div className="text-xs text-gray-600">
                            {new Date(schedule.last_run).toLocaleTimeString()}
                          </div>
                        </div>
                      ) : (
                        <span className="text-gray-700">Never</span>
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
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Batch Runs — paginated */}
      <div className="bg-white rounded-xl shadow-lg border-2 border-gray-200 overflow-hidden">
        <div className="bg-gray-100 p-4 border-b-2 border-gray-200 flex items-center justify-between">
          <h2 className="font-bold text-gray-900 text-lg flex items-center gap-2">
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
              <Clock className="w-12 h-12 mx-auto text-gray-600 mb-3" />
              <p className="text-gray-800 font-medium">No batch runs recorded yet</p>
              <p className="text-gray-600 text-sm">
                {isVIDES
                  ? 'VIDES assessment batches will appear here once they run'
                  : 'Batches will appear here once they run'}
              </p>
            </div>
          ) : (
            recentRuns.map((run) => (
              <div key={run.id} className="p-4 flex items-center gap-4 hover:bg-gray-50">
                {run.status === 'completed' ? (
                  <CheckCircle2 className="w-6 h-6 text-green-500 flex-shrink-0" />
                ) : run.status === 'failed' ? (
                  <XCircle className="w-6 h-6 text-red-500 flex-shrink-0" />
                ) : (
                  <Loader2 className="w-6 h-6 text-blue-500 animate-spin flex-shrink-0" />
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3">
                    <span className="font-bold text-gray-900">{run.batch_id}</span>
                    <span className="px-2 py-1 bg-blue-100 text-blue-800 rounded text-xs font-bold">
                      {run.schedule_name?.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()) || 'Manual'}
                    </span>
                  </div>
                  <div className="text-sm text-gray-700 mt-1">
                    <span className="text-green-700 font-bold">{run.valid_records}</span> valid,{' '}
                    <span className="text-red-700 font-bold">{run.rejected_records}</span> rejected
                    {' | '}
                    {run.completed_at ? new Date(run.completed_at).toLocaleString() : 'In progress'}
                  </div>
                </div>
                <Link
                  href={`/batches?id=${run.batch_id}`}
                  className="px-3 py-2 bg-gray-100 text-gray-900 font-bold rounded-lg hover:bg-gray-200 text-sm flex-shrink-0"
                >
                  <FileText className="w-4 h-4 inline mr-1" />
                  Details
                </Link>
              </div>
            ))
          )}
        </div>

        {/* Pagination */}
        {totalRuns > RUNS_PAGE_SIZE && (
          <div className="px-4 border-t border-gray-200">
            <Pagination
              total={totalRuns}
              limit={RUNS_PAGE_SIZE}
              offset={runsOffset}
              onChange={handleRunsPageChange}
            />
          </div>
        )}
      </div>

      {/* New Schedule Modal */}
      <InteractionModal
        open={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onConfirm={createSchedule}
        title="New Batch Schedule"
        icon={<Calendar className="w-5 h-5" />}
        confirmLabel="Create Schedule"
        confirmVariant="primary"
        confirmDisabled={!newScheduleName.trim() || !newScheduleTime}
        loading={creating}
        error={createError}
        maxWidth="max-w-lg"
      >
        <div className="space-y-4">
          {/* Schedule Name */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Schedule Name</label>
            <input
              type="text"
              value={newScheduleName}
              onChange={(e) => setNewScheduleName(e.target.value)}
              placeholder="e.g. morning_batch_1"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              autoFocus
            />
            <p className="text-xs text-gray-500 mt-1">Spaces will be converted to underscores</p>
          </div>

          {/* Run Time */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Run Time</label>
            <input
              type="time"
              value={newScheduleTime}
              onChange={(e) => setNewScheduleTime(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          {/* Schedule Type */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Schedule Type</label>
            <select
              value={newScheduleType}
              onChange={(e) => setNewScheduleType(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="production">Production — direct batch submission</option>
              <option value="preflight">Pre-flight — validation only, generates fix file</option>
              <option value="submission">Submission — submit corrected records from pre-flight</option>
            </select>
          </div>

          {/* Description */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Description <span className="text-gray-400">(optional)</span></label>
            <input
              type="text"
              value={newScheduleDescription}
              onChange={(e) => setNewScheduleDescription(e.target.value)}
              placeholder="e.g. First morning batch — captures overnight changes"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>
        </div>
      </InteractionModal>

      {/* Help Section */}
      <div className="mt-6 bg-blue-50 border-2 border-blue-200 rounded-xl p-6">
        <h3 className="font-bold text-blue-900 mb-3 flex items-center gap-2">
          <Settings className="w-5 h-5" />
          {isVIDES ? 'About the VIDES Schedule' : 'About the Batch Schedule'}
        </h3>
        <div className="grid grid-cols-2 gap-6 text-sm text-blue-800">
          <div>
            <h4 className="font-bold mb-2">
              {workflowMode === 'preflight' ? 'Pre-flight Workflow' : 'Production Workflow'}
            </h4>
            {workflowMode === 'preflight' ? (
              <ul className="space-y-1 list-disc list-inside">
                {isVIDES ? (
                  <>
                    <li><strong>11:00 AM</strong> - Pre-flight validation of assessments</li>
                    <li>Error report generated for data quality staff</li>
                    <li>Staff correct assessment errors before 3pm</li>
                    <li><strong>3:00 PM</strong> - Corrected assessments uploaded via SFTP</li>
                    <li>Unfixed assessments held for next day</li>
                  </>
                ) : (
                  <>
                    <li><strong>11:00 AM</strong> - Pre-flight validation runs</li>
                    <li>Fix file (XLSX) generated for clinicians</li>
                    <li>Notifications sent via email, SFTP, NextGen API</li>
                    <li>Clinicians correct errors before 3pm</li>
                    <li><strong>3:00 PM</strong> - Corrected records submitted to DBHDS</li>
                    <li>Unfixed records held for next day</li>
                  </>
                )}
              </ul>
            ) : (
              <ul className="space-y-1 list-disc list-inside">
                {schedules.filter(s => s.enabled && s.schedule_type === 'production').map(s => (
                  <li key={s.id}>
                    <strong>{formatTime(s.run_time)}</strong> - {s.description?.split(' - ')[0] || s.schedule_name}
                  </li>
                ))}
                {schedules.filter(s => s.enabled && s.schedule_type === 'production').length === 0 && (
                  <li>No production schedules configured</li>
                )}
              </ul>
            )}
          </div>
          <div>
            <h4 className="font-bold mb-2">How It Works</h4>
            {isVIDES ? (
              <ul className="space-y-1 list-disc list-inside">
                <li>Each batch collects new/changed VIDES assessments</li>
                <li>Assessments are validated against WaMS submission rules</li>
                <li>Valid assessments are packaged as JSON files</li>
                <li>JSON files are uploaded to DBHDS via SFTP</li>
                <li>WaMS responses are polled and rejections queued for review</li>
              </ul>
            ) : (
              <ul className="space-y-1 list-disc list-inside">
                <li>Each batch scans for new/changed records since last run</li>
                <li>Records are validated against 70+ DBHDS rules</li>
                <li>Valid records are converted to HL7 v2.8 messages</li>
                <li>Messages are queued for transmission via Mirth Connect</li>
                <li>Rejections appear in the Rejection Queue for remediation</li>
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
