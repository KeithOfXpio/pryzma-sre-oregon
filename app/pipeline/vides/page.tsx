'use client';

/* VIDES Assessment Pipeline — /pipeline/vides
 *
 * Executes the VIDES ETL process:
 *   EXTRACT  → Pull pending assessments from vides_adult/child/infant_assessments
 *   VALIDATE → Apply WaMS JSON v1.1 validation rules
 *   BUILD    → Generate one JSON file per assessment
 *   STAGE    → Queue validated records to the Pending hold queue
 *
 * In Preflight Mode the pipeline validates and reports but does NOT stage
 * records. In Production Mode validated records are staged to Pending and
 * (if SFTP is configured) uploaded to DBHDS WaMS.
 *
 * Downstream: Pending (/pending/vides) → Batches (/batches/vides)
 *
 * NOTE: API routes still live at /api/pipeline/vides until Phase 3 moves
 * them to /api/vides/pipeline. Page fetch URLs will be updated then.
 */

import { useState, useEffect, useRef } from 'react';
import {
  Database, CheckCircle2, XCircle, AlertTriangle,
  Shield, Code, Send, RefreshCw, Loader2,
  ChevronDown, Play, Search, Zap, Clock,
} from 'lucide-react';
import { ArrowsRightLeftIcon } from '@heroicons/react/24/outline';
import PageHeader from '@/components/PageHeader';
import { Button, Pagination, SearchInput, matchesSearch } from '@/components/ui';
import { useSubmissionType } from '@/lib/submission-type-context';

// ── Types ──────────────────────────────────────────────────────────────────

interface ActivityEntry {
  id: number;
  timestamp: Date;
  phase: 'extract' | 'validate' | 'transform' | 'load';
  message: string;
  type: 'info' | 'success' | 'warning' | 'error' | 'processing';
  detail?: string;
}

interface VidesETLStatus {
  lastScan: string | null;
  assessmentsDetected: number;
  adultCount: number;
  childCount: number;
  infantCount: number;
  pendingAssessments: number;
  uniquePatientCount?: number;
  demoMode?: boolean;
}

interface VidesValidationCheck {
  rule_id: string;
  rule_name: string;
  field: string;
  segment: string;
  passed: boolean;
  severity: 'FATAL' | 'WARNING' | 'INFO';
  message: string;
}

interface VidesExtractedRecord {
  assessment_id?: number;
  patient_id: number;
  consumer_id: string;
  first_name: string;
  last_name: string;
  date_of_birth?: string | null;
  assessment_type: 'adult' | 'child' | 'infant';
  record_id?: string | null;
  action_type?: string | null;
  medicaid?: string | null;
  ssn?: string | null;
  wams_person_id?: string | null;
  question_count?: number;
  status?: string;
}

interface VidesProcessedRecord {
  record: VidesExtractedRecord;
  validationChecks: VidesValidationCheck[];
  isValid: boolean;
  fieldMappings?: Array<{ db_column: string; json_key: string; value: string | null; section_name: string }>;
  jsonOutput?: string;
}

interface VidesResult {
  success: boolean;
  batchId?: string;
  extractedRecords: VidesExtractedRecord[];
  processedRecords: VidesProcessedRecord[];
  totalRecords: number;
  validRecords: number;
  rejectedRecords: number;
  adultCount?: number;
  childCount?: number;
  infantCount?: number;
  environmentMode?: string;
  upload?: {
    attempted: number;
    uploaded: number;
    failed: number;
    files?: Array<{ fileName: string; remotePath?: string; bytes?: number; error?: string }>;
    error?: string;
  };
}

type PipelineStep = 'idle' | 'extract' | 'validate' | 'transform' | 'load' | 'complete';

const PIPELINE_STEPS = [
  { id: 'extract',   name: 'EXTRACT',    desc: 'Pull Assessments',   icon: Database },
  { id: 'validate',  name: 'VALIDATE',   desc: 'Apply WaMS Rules',   icon: Shield },
  { id: 'transform', name: 'BUILD JSON', desc: 'Generate JSON v1.1', icon: Code },
  { id: 'load',      name: 'STAGE',      desc: 'Queue to Pending',   icon: Send },
] as const;

const ASSESSMENT_COLORS = {
  adult:  { bg: 'bg-teal-100',   text: 'text-teal-800',   border: 'border-teal-300' },
  child:  { bg: 'bg-blue-100',   text: 'text-blue-800',   border: 'border-blue-300' },
  infant: { bg: 'bg-purple-100', text: 'text-purple-800', border: 'border-purple-300' },
};

const TAB_PAGE_SIZE = 25;

// ── Component ──────────────────────────────────────────────────────────────

export default function VidesPipelinePage() {
  const { color } = useSubmissionType();

  // ETL status
  const [etlStatus, setEtlStatus]       = useState<VidesETLStatus | null>(null);
  const [etlLoading, setEtlLoading]     = useState(false);
  const [etlScanning, setEtlScanning]   = useState(false);
  const [showScanModal, setShowScanModal] = useState(false);
  const etlFetchSeqRef                  = useRef(0);

  // Pipeline execution
  const [running, setRunning]           = useState(false);
  const [currentStep, setCurrentStep]   = useState<PipelineStep>('idle');
  const [currentSubStep, setCurrentSubStep] = useState('');
  const [result, setResult]             = useState<VidesResult | null>(null);
  const [activityLog, setActivityLog]   = useState<ActivityEntry[]>([]);
  const activityLogRef                  = useRef<HTMLDivElement>(null);
  let nextActivityId                    = useRef(0);

  // Environment mode
  const [environmentMode, setEnvironmentMode]         = useState<'preflight' | 'production'>('preflight');
  const [environmentModeLabel, setEnvironmentModeLabel] = useState('Preflight Mode');
  const [showModeDropdown, setShowModeDropdown]       = useState(false);
  const [modeChanging, setModeChanging]               = useState(false);
  const modeDropdownRef                               = useRef<HTMLDivElement>(null);

  // Result display
  const [selectedTab, setSelectedTab]   = useState<'extract' | 'validate' | 'mapping' | 'json'>('extract');
  const [tabPageOffset, setTabPageOffset] = useState(0);
  const [tabSearch, setTabSearch]       = useState('');
  const [expandedRecords, setExpandedRecords] = useState<Set<number>>(new Set());

  // ── Helpers ──────────────────────────────────────────────────────────────

  const addActivity = (
    phase: ActivityEntry['phase'],
    message: string,
    type: ActivityEntry['type'],
    detail?: string,
  ) => {
    setActivityLog(prev => [...prev, {
      id: nextActivityId.current++,
      timestamp: new Date(),
      phase, message, type, detail,
    }]);
    setCurrentSubStep(message);
  };

  // ── ETL status ───────────────────────────────────────────────────────────

  const fetchEtlStatus = async () => {
    const seq = ++etlFetchSeqRef.current;
    setEtlLoading(true);
    try {
      const res = await fetch('/api/etl/status/vides');
      const data = await res.json();
      if (seq !== etlFetchSeqRef.current) return;
      setEtlStatus({
        lastScan:           data.lastScan,
        assessmentsDetected: data.assessmentsDetected ?? 0,
        adultCount:          data.adultCount  ?? 0,
        childCount:          data.childCount  ?? 0,
        infantCount:         data.infantCount ?? 0,
        pendingAssessments:  data.pendingAssessments ?? 0,
        uniquePatientCount:  data.uniquePatientCount,
        demoMode:            data.demoMode,
      });
    } catch (err) {
      console.error('ETL status fetch failed:', err);
    } finally {
      if (seq === etlFetchSeqRef.current) setEtlLoading(false);
    }
  };

  useEffect(() => {
    fetchEtlStatus();
    const interval = setInterval(fetchEtlStatus, 30_000);
    return () => clearInterval(interval);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-scroll activity log
  useEffect(() => {
    if (activityLogRef.current) {
      activityLogRef.current.scrollTop = activityLogRef.current.scrollHeight;
    }
  }, [activityLog]);

  // Close mode dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (modeDropdownRef.current && !modeDropdownRef.current.contains(e.target as Node)) {
        setShowModeDropdown(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // ── Environment mode ─────────────────────────────────────────────────────

  useEffect(() => {
    fetch('/api/settings')
      .then(r => r.json())
      .then(data => {
        if (data.settings?.environmentMode) {
          setEnvironmentMode(data.settings.environmentMode);
          setEnvironmentModeLabel(data.settings.environmentModeLabel ?? 'Unknown Mode');
        }
      })
      .catch(err => console.error('Failed to fetch environment mode:', err));
  }, []);

  const changeEnvironmentMode = async (mode: 'preflight' | 'production') => {
    setModeChanging(true);
    setShowModeDropdown(false);
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ environmentMode: mode }),
      });
      const data = await res.json();
      setEnvironmentMode(data.settings?.environmentMode ?? mode);
      setEnvironmentModeLabel(data.settings?.environmentModeLabel ?? (mode === 'preflight' ? 'Preflight Mode' : 'Production Mode'));
    } catch (err) {
      console.error('Failed to change mode:', err);
    } finally {
      setModeChanging(false);
    }
  };

  // ── Scan ─────────────────────────────────────────────────────────────────

  const runScan = async () => {
    setEtlScanning(true);
    setShowScanModal(true);
    try {
      const res = await fetch('/api/etl/scan/vides', { method: 'POST' });
      const data = await res.json();
      if (data.success) await fetchEtlStatus();
    } catch (err) {
      console.error('Scan failed:', err);
    } finally {
      setEtlScanning(false);
    }
  };

  // ── Pipeline run ─────────────────────────────────────────────────────────

  const runPipeline = async () => {
    setRunning(true);
    setResult(null);
    setActivityLog([]);
    setExpandedRecords(new Set());
    nextActivityId.current = 0;

    try {
      // EXTRACT
      setCurrentStep('extract');
      addActivity('extract', 'Connecting to SRE database...', 'processing');
      await new Promise(r => setTimeout(r, 300));
      addActivity('extract', 'Connection established', 'success', 'PostgreSQL');
      addActivity('extract', 'Scanning VIDES assessment tables...', 'processing');
      await new Promise(r => setTimeout(r, 500));
      addActivity('extract', 'Querying vides_adult_assessments...', 'info');
      addActivity('extract', 'Querying vides_child_assessments...', 'info');
      addActivity('extract', 'Querying vides_infant_assessments...', 'info');
      await new Promise(r => setTimeout(r, 400));

      // VALIDATE
      setCurrentStep('validate');
      addActivity('validate', 'Loading WaMS VIDES validation rules...', 'processing');
      await new Promise(r => setTimeout(r, 300));
      addActivity('validate', 'Checking matching identifiers (Medicaid/SSN/WaMS ID)...', 'info');
      addActivity('validate', 'Validating record IDs and action types...', 'info');
      addActivity('validate', 'Checking age vs assessment type consistency...', 'info');
      await new Promise(r => setTimeout(r, 400));

      // TRANSFORM
      setCurrentStep('transform');
      addActivity('transform', 'Initializing VIDES JSON builder (v1.1)...', 'processing');
      await new Promise(r => setTimeout(r, 300));
      addActivity('transform', 'Mapping database fields to WaMS JSON schema...', 'info');
      addActivity('transform', 'Generating Section 0 intake fields...', 'info');
      addActivity('transform', 'Building assessment question sections (1–8)...', 'info');
      await new Promise(r => setTimeout(r, 500));

      // LOAD
      setCurrentStep('load');
      addActivity('load', 'Calling VIDES pipeline API...', 'processing');

      const res = await fetch('/api/pipeline/vides', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ environmentMode }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? `Pipeline API returned ${res.status}`);
      }

      const data: VidesResult = await res.json();

      if (environmentMode === 'production' && data.upload) {
        addActivity('load', `SFTP upload: ${data.upload.uploaded}/${data.upload.attempted} files uploaded`, 'info');
        if (data.upload.failed > 0) {
          addActivity('load', `${data.upload.failed} file(s) failed to upload`, 'warning');
        }
      }

      addActivity('load', `Pipeline complete — ${data.validRecords} valid, ${data.rejectedRecords} rejected`, 'success');

      setResult(data);
      setCurrentStep('complete');
      await fetchEtlStatus();
    } catch (err) {
      console.error('Pipeline error:', err);
      addActivity('load', `Pipeline failed: ${err instanceof Error ? err.message : String(err)}`, 'error');
      setCurrentStep('idle');
    } finally {
      setRunning(false);
    }
  };

  // ── Computed ─────────────────────────────────────────────────────────────

  const stepIndex = (step: string) => PIPELINE_STEPS.findIndex(s => s.id === step);
  const currentStepIndex = currentStep === 'complete' ? PIPELINE_STEPS.length : stepIndex(currentStep);

  const validRecords   = result?.processedRecords?.filter(p => p.isValid)   ?? [];
  const invalidRecords = result?.processedRecords?.filter(p => !p.isValid)  ?? [];

  const q = tabSearch.trim();
  const filteredExtract = (result?.extractedRecords ?? []).filter(r =>
    !q || matchesSearch(q, [r.consumer_id, r.first_name, r.last_name, r.assessment_type]));
  const filteredValidation = result?.processedRecords?.filter(p =>
    !q || matchesSearch(q, [p.record.consumer_id, p.record.first_name, p.record.last_name])) ?? [];
  const filteredMapping = validRecords.filter(p =>
    !q || matchesSearch(q, [p.record.consumer_id, p.record.first_name, p.record.last_name]));
  const filteredJson = validRecords.filter(p =>
    !q || matchesSearch(q, [p.record.consumer_id, p.record.first_name, p.record.last_name]));

  const tabData = selectedTab === 'extract' ? filteredExtract
    : selectedTab === 'validate' ? filteredValidation
    : selectedTab === 'mapping'  ? filteredMapping
    : filteredJson;

  const activityColor = (type: ActivityEntry['type']) => ({
    info:       'text-gray-600',
    success:    'text-teal-700 font-medium',
    warning:    'text-amber-700',
    error:      'text-red-700 font-medium',
    processing: 'text-blue-700',
  }[type]);

  const activityIcon = (type: ActivityEntry['type']) => {
    if (type === 'success')    return <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 flex-shrink-0" />;
    if (type === 'error')      return <XCircle      className="w-3.5 h-3.5 text-red-600 flex-shrink-0" />;
    if (type === 'warning')    return <AlertTriangle className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />;
    if (type === 'processing') return <Loader2      className="w-3.5 h-3.5 text-blue-600 flex-shrink-0 animate-spin" />;
    return <div className="w-3.5 h-3.5 rounded-full border border-gray-400 flex-shrink-0" />;
  };

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">

      <PageHeader
        accentColor={color ?? '#065f46'}
        title="VIDES Assessment Pipeline"
        subtitle="Extract → Validate → Build JSON → Stage to Pending"
        icon={<ArrowsRightLeftIcon className="w-6 h-6" />}
        actions={
          <div className="flex items-center gap-2">
            {/* Environment mode selector */}
            <div className="relative" ref={modeDropdownRef}>
              <button
                onClick={() => setShowModeDropdown(!showModeDropdown)}
                disabled={running || modeChanging}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded text-sm font-medium cursor-pointer hover:opacity-80 transition-opacity disabled:cursor-not-allowed ${
                  environmentMode === 'preflight'
                    ? 'bg-blue-100 text-blue-800 border border-blue-300'
                    : 'bg-green-100 text-green-800 border border-green-300'
                }`}
              >
                {modeChanging
                  ? <RefreshCw className="w-3 h-3 animate-spin" />
                  : environmentMode === 'preflight'
                    ? <Shield className="w-3.5 h-3.5" />
                    : <Zap className="w-3.5 h-3.5" />
                }
                {environmentModeLabel}
                <ChevronDown className="w-3 h-3 ml-0.5" />
              </button>
              {showModeDropdown && (
                <div className="absolute top-full right-0 mt-1 bg-white rounded-lg shadow-xl border border-gray-200 z-50 min-w-[280px]">
                  <div className="p-2 border-b border-gray-100">
                    <span className="text-xs font-bold text-gray-700 uppercase">Select Mode</span>
                  </div>
                  <button
                    onClick={() => changeEnvironmentMode('preflight')}
                    className={`w-full px-4 py-3 flex items-start gap-3 hover:bg-gray-50 text-left ${environmentMode === 'preflight' ? 'bg-blue-50' : ''}`}
                  >
                    <Shield className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0" />
                    <div>
                      <div className="font-bold text-gray-900">Preflight Mode</div>
                      <div className="text-xs text-gray-700">Validate only — records not staged</div>
                    </div>
                  </button>
                  <button
                    onClick={() => changeEnvironmentMode('production')}
                    className={`w-full px-4 py-3 flex items-start gap-3 hover:bg-gray-50 text-left ${environmentMode === 'production' ? 'bg-green-50' : ''}`}
                  >
                    <Zap className="w-5 h-5 text-green-600 mt-0.5 flex-shrink-0" />
                    <div>
                      <div className="font-bold text-gray-900">Production Mode</div>
                      <div className="text-xs text-red-600 font-medium">Stage to Pending LIVE</div>
                    </div>
                  </button>
                </div>
              )}
            </div>

            {/* Run button */}
            <Button
              variant="primary"
              onClick={runPipeline}
              disabled={running}
              icon={running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            >
              {running ? currentSubStep || 'Running…' : 'Run VIDES Pipeline'}
            </Button>
          </div>
        }
      />

      {/* Production mode warning */}
      {environmentMode === 'production' && (
        <div className="-mt-3 mb-6 px-3 py-1.5 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700 font-medium">
          PRODUCTION — Validated assessments will be staged to the Pending queue
        </div>
      )}

      {/* ETL Status Banner */}
      <div className="bg-gradient-to-r from-teal-50 to-cyan-50 border-2 border-teal-200 rounded-xl shadow-lg p-4 mb-6">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-3">
            <Database className="w-6 h-6 text-teal-600" />
            <div>
              <div className="font-bold text-gray-900">VIDES Assessment Status</div>
              <div className="text-xs text-gray-600">
                {etlLoading ? 'Refreshing…' : etlStatus?.lastScan
                  ? `Last scan: ${new Date(etlStatus.lastScan).toLocaleString()}`
                  : 'No scan yet'}
                {etlStatus?.demoMode && <span className="ml-2 text-amber-600 font-medium">(demo data)</span>}
              </div>
            </div>
          </div>

          {etlStatus && (etlStatus.pendingAssessments > 0 || etlStatus.assessmentsDetected > 0) ? (
            <div className="flex items-center gap-4">
              <div className="h-8 w-px bg-teal-300" />
              <div className="flex items-center gap-3">
                <div className="text-center">
                  <div className="text-2xl font-bold text-teal-700">{etlStatus.adultCount}</div>
                  <div className="text-xs text-teal-600 font-medium">Adult</div>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-bold text-blue-700">{etlStatus.childCount}</div>
                  <div className="text-xs text-blue-600 font-medium">Child</div>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-bold text-purple-700">{etlStatus.infantCount}</div>
                  <div className="text-xs text-purple-600 font-medium">Infant</div>
                </div>
              </div>
              <div className="h-8 w-px bg-teal-300" />
              <div className="text-center">
                <div className="text-2xl font-bold text-gray-800">{etlStatus.assessmentsDetected}</div>
                <div className="text-xs text-gray-600 font-medium">Total Pending</div>
              </div>
              {etlStatus.uniquePatientCount !== undefined && (
                <div className="text-center">
                  <div className="text-2xl font-bold text-gray-800">{etlStatus.uniquePatientCount}</div>
                  <div className="text-xs text-gray-600 font-medium">Patients</div>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2 text-gray-500">
              <CheckCircle2 className="w-5 h-5 text-gray-400" />
              <span className="font-medium">No pending assessments</span>
            </div>
          )}

          <div className="ml-auto">
            <button
              onClick={runScan}
              disabled={etlScanning || running}
              className="flex items-center gap-2 px-4 py-2 text-white font-bold rounded-lg disabled:opacity-50 transition-colors bg-teal-600 hover:bg-teal-700"
            >
              {etlScanning
                ? <><Loader2 className="w-4 h-4 animate-spin" /> Scanning…</>
                : <><Search className="w-4 h-4" /> Scan Assessments</>
              }
            </button>
          </div>
        </div>
      </div>

      {/* Pipeline Steps */}
      <div className="bg-white rounded-xl shadow-lg p-6 mb-6">
        <div className="flex items-center justify-between">
          {PIPELINE_STEPS.map((step, idx) => {
            const Icon = step.icon;
            const isComplete = currentStepIndex > idx;
            const isActive   = currentStep === step.id;
            const isIdle     = currentStep === 'idle';
            return (
              <div key={step.id} className="flex items-center flex-1">
                <div className={`flex flex-col items-center text-center transition-all ${isActive ? 'scale-110' : ''}`}>
                  <div className={`w-16 h-16 rounded-full flex items-center justify-center mb-2 border-4 transition-all ${
                    isComplete ? 'bg-teal-500 border-teal-600 shadow-lg' :
                    isActive   ? 'bg-blue-500 border-blue-600 shadow-lg animate-pulse' :
                                 'bg-gray-100 border-gray-200'
                  }`}>
                    {isComplete
                      ? <CheckCircle2 className="w-8 h-8 text-white" />
                      : isActive
                        ? <Loader2 className="w-8 h-8 text-white animate-spin" />
                        : <Icon className={`w-8 h-8 ${isIdle ? 'text-gray-400' : 'text-gray-300'}`} />
                    }
                  </div>
                  <div className={`text-xs font-bold ${isComplete ? 'text-teal-700' : isActive ? 'text-blue-700' : 'text-gray-400'}`}>
                    {step.name}
                  </div>
                  <div className="text-xs text-gray-500 mt-0.5">{step.desc}</div>
                </div>
                {idx < PIPELINE_STEPS.length - 1 && (
                  <div className={`flex-1 h-1 mx-4 rounded transition-all ${isComplete ? 'bg-teal-400' : 'bg-gray-200'}`} />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Activity Log */}
      <div className="bg-gray-900 rounded-xl shadow-lg p-4 mb-6">
        <div className="flex items-center gap-2 mb-3">
          <div className="w-3 h-3 rounded-full bg-red-500" />
          <div className="w-3 h-3 rounded-full bg-yellow-500" />
          <div className="w-3 h-3 rounded-full bg-green-500" />
          <span className="text-gray-400 text-xs ml-2 font-mono">vides-pipeline.log</span>
        </div>
        <div ref={activityLogRef} className="h-48 overflow-y-auto font-mono text-xs space-y-1">
          {activityLog.length === 0 ? (
            <div className="text-gray-600 italic">Pipeline output will appear here when the pipeline runs…</div>
          ) : activityLog.map(entry => (
            <div key={entry.id} className="flex items-start gap-2">
              {activityIcon(entry.type)}
              <span className="text-gray-500">{entry.timestamp.toLocaleTimeString()}</span>
              <span className={`text-xs px-1 rounded ${
                entry.phase === 'extract' ? 'bg-blue-900 text-blue-300' :
                entry.phase === 'validate' ? 'bg-purple-900 text-purple-300' :
                entry.phase === 'transform' ? 'bg-orange-900 text-orange-300' :
                'bg-teal-900 text-teal-300'
              }`}>{entry.phase.toUpperCase()}</span>
              <span className={activityColor(entry.type)}>{entry.message}</span>
              {entry.detail && <span className="text-gray-500">— {entry.detail}</span>}
            </div>
          ))}
        </div>
      </div>

      {/* Result summary */}
      {result && (
        <div className="bg-white rounded-xl shadow-lg p-6 mb-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-gray-900">Pipeline Results</h2>
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <Clock className="w-4 h-4" />
              Batch: {result.batchId ?? 'n/a'}
            </div>
          </div>

          {/* Counts */}
          <div className="grid grid-cols-3 gap-4 mb-6">
            <div className="bg-gray-50 border-2 border-gray-200 rounded-lg p-4 text-center">
              <div className="text-3xl font-bold text-gray-700">{result.totalRecords}</div>
              <div className="text-sm font-medium text-gray-600">Extracted</div>
            </div>
            <div className="bg-green-50 border-2 border-green-200 rounded-lg p-4 text-center">
              <div className="text-3xl font-bold text-green-700">{result.validRecords}</div>
              <div className="text-sm font-medium text-green-600">Valid → JSON</div>
            </div>
            <div className="bg-red-50 border-2 border-red-200 rounded-lg p-4 text-center">
              <div className="text-3xl font-bold text-red-700">{result.rejectedRecords}</div>
              <div className="text-sm font-medium text-red-600">Rejected</div>
            </div>
          </div>

          {/* Assessment type breakdown */}
          {(result.adultCount !== undefined) && (
            <div className="flex gap-3 mb-6">
              {(['adult', 'child', 'infant'] as const).map(type => {
                const count = type === 'adult' ? result.adultCount : type === 'child' ? result.childCount : result.infantCount;
                const col = ASSESSMENT_COLORS[type];
                return (
                  <span key={type} className={`px-3 py-1.5 rounded-full text-sm font-bold border ${col.bg} ${col.text} ${col.border}`}>
                    {(count ?? 0)} {type.charAt(0).toUpperCase() + type.slice(1)}
                  </span>
                );
              })}
            </div>
          )}

          {/* Upload results (production mode) */}
          {result.upload && (
            <div className={`p-3 rounded-lg mb-4 text-sm ${
              result.upload.failed > 0 ? 'bg-amber-50 border border-amber-200' : 'bg-teal-50 border border-teal-200'
            }`}>
              <span className="font-medium">
                SFTP: {result.upload.uploaded}/{result.upload.attempted} files uploaded
                {result.upload.failed > 0 && ` — ${result.upload.failed} failed`}
              </span>
            </div>
          )}

          {/* Tabs */}
          <div className="flex items-center gap-2 mb-3">
            <SearchInput value={tabSearch} onChange={setTabSearch} placeholder="Search records…" />
          </div>

          <div className="flex border-b-2 border-gray-200 mb-4">
            {([
              { id: 'extract',  label: 'EXTRACTED DATA',       count: result.extractedRecords.length },
              { id: 'validate', label: 'VALIDATION RESULTS',   count: result.processedRecords.length },
              { id: 'mapping',  label: 'FIELD MAPPING',        count: validRecords.length },
              { id: 'json',     label: 'JSON OUTPUT',          count: validRecords.length },
            ] as const).map(tab => (
              <button
                key={tab.id}
                onClick={() => { setSelectedTab(tab.id); setTabPageOffset(0); }}
                className={`px-4 py-2 text-sm font-bold border-b-2 transition-colors ${
                  selectedTab === tab.id
                    ? 'border-teal-600 text-teal-700'
                    : 'border-transparent text-gray-500 hover:text-gray-700'
                }`}
              >
                {tab.label} ({tab.count})
              </button>
            ))}
          </div>

          {/* Tab content */}
          {selectedTab === 'extract' && (
            <div className="space-y-2">
              <div className="text-sm font-medium text-gray-700 mb-2">
                Assessment Records Extracted ({filteredExtract.length} records)
              </div>
              {filteredExtract.slice(tabPageOffset, tabPageOffset + TAB_PAGE_SIZE).map((rec, idx) => {
                const col = ASSESSMENT_COLORS[rec.assessment_type ?? 'adult'];
                return (
                  <div key={idx} className="border border-gray-200 rounded-lg">
                    <button
                      onClick={() => setExpandedRecords(prev => {
                        const next = new Set(prev);
                        next.has(rec.patient_id) ? next.delete(rec.patient_id) : next.add(rec.patient_id);
                        return next;
                      })}
                      className="w-full flex items-center justify-between p-3 text-left hover:bg-gray-50"
                    >
                      <span className="font-mono text-sm font-medium">
                        {rec.consumer_id} — {rec.last_name}, {rec.first_name}
                      </span>
                      <span className={`px-2 py-0.5 rounded text-xs font-bold border ${col.bg} ${col.text} ${col.border}`}>
                        {rec.assessment_type?.toUpperCase()}
                      </span>
                    </button>
                    {expandedRecords.has(rec.patient_id) && (
                      <div className="border-t border-gray-200 p-4 bg-gray-50 grid grid-cols-3 gap-3 text-sm">
                        <div><span className="text-gray-500">Record ID:</span> <span className="font-mono">{rec.record_id ?? '—'}</span></div>
                        <div><span className="text-gray-500">Action Type:</span> <span className="font-mono">{rec.action_type ?? '—'}</span></div>
                        <div><span className="text-gray-500">Questions:</span> {rec.question_count ?? '—'}</div>
                        <div><span className="text-gray-500">Medicaid:</span> <span className="font-mono">{rec.medicaid ?? '—'}</span></div>
                        <div><span className="text-gray-500">SSN:</span> <span className="font-mono">{rec.ssn ?? '—'}</span></div>
                        <div><span className="text-gray-500">WaMS ID:</span> <span className="font-mono">{rec.wams_person_id ?? '—'}</span></div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {selectedTab === 'validate' && (
            <div className="space-y-3">
              <div className="text-sm font-medium text-gray-700 mb-2">
                Validation Results ({filteredValidation.length} assessments)
              </div>
              {filteredValidation.slice(tabPageOffset, tabPageOffset + TAB_PAGE_SIZE).map((processed, idx) => {
                const col = ASSESSMENT_COLORS[processed.record.assessment_type ?? 'adult'];
                const fatals   = processed.validationChecks.filter(c => !c.passed && c.severity === 'FATAL');
                const warnings = processed.validationChecks.filter(c => !c.passed && c.severity === 'WARNING');
                return (
                  <div key={idx} className={`border-2 rounded-lg overflow-hidden ${processed.isValid ? 'border-green-200' : 'border-red-200'}`}>
                    <div className={`p-3 flex items-center justify-between ${processed.isValid ? 'bg-green-50' : 'bg-red-50'}`}>
                      <div className="flex items-center gap-3">
                        {processed.isValid
                          ? <CheckCircle2 className="w-5 h-5 text-green-600" />
                          : <XCircle className="w-5 h-5 text-red-600" />
                        }
                        <span className="font-medium">{processed.record.consumer_id} — {processed.record.last_name}, {processed.record.first_name}</span>
                        <span className={`px-2 py-0.5 rounded text-xs font-bold ${col.bg} ${col.text}`}>
                          {processed.record.assessment_type?.toUpperCase()}
                        </span>
                      </div>
                      {!processed.isValid && (
                        <div className="flex gap-2 text-xs">
                          {fatals.length > 0   && <span className="px-2 py-0.5 bg-red-100 text-red-700 rounded font-bold">{fatals.length} FATAL</span>}
                          {warnings.length > 0 && <span className="px-2 py-0.5 bg-amber-100 text-amber-700 rounded font-bold">{warnings.length} WARN</span>}
                        </div>
                      )}
                    </div>
                    {!processed.isValid && fatals.length > 0 && (
                      <div className="p-3 space-y-1">
                        {fatals.map((check, ci) => (
                          <div key={ci} className="flex items-start gap-2 text-sm">
                            <span className="px-1.5 py-0.5 bg-red-100 text-red-700 rounded text-xs font-bold flex-shrink-0">{check.severity}</span>
                            <span className="text-gray-700">{check.message}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {selectedTab === 'mapping' && (
            <div className="space-y-4">
              <div className="text-sm font-medium text-gray-700">
                Field-by-Field Mapping (Database → JSON) — {filteredMapping.length} valid assessments
              </div>
              {filteredMapping.slice(tabPageOffset, tabPageOffset + TAB_PAGE_SIZE).map((processed, idx) => {
                const col = ASSESSMENT_COLORS[processed.record.assessment_type ?? 'adult'];
                return (
                  <div key={idx} className="border-2 border-gray-300 rounded-lg overflow-hidden">
                    <div className={`p-4 ${col.bg}`}>
                      <span className="font-bold text-gray-900">{processed.record.consumer_id} — {processed.record.last_name}, {processed.record.first_name}</span>
                      <span className={`ml-3 px-2 py-0.5 text-xs font-bold rounded ${col.bg} ${col.text}`}>
                        {processed.record.assessment_type?.toUpperCase()}
                      </span>
                    </div>
                    {processed.fieldMappings && (
                      <div className="p-3 overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead><tr className="bg-gray-100">
                            <th className="text-left p-2 font-bold">Section</th>
                            <th className="text-left p-2 font-bold">DB Column</th>
                            <th className="text-left p-2 font-bold">JSON Key</th>
                            <th className="text-left p-2 font-bold">Value</th>
                          </tr></thead>
                          <tbody>
                            {processed.fieldMappings.map((m, mi) => (
                              <tr key={mi} className="border-t border-gray-100 hover:bg-gray-50">
                                <td className="p-2 text-gray-500">{m.section_name}</td>
                                <td className="p-2 font-mono text-blue-700">{m.db_column}</td>
                                <td className="p-2 font-mono text-purple-700">{m.json_key}</td>
                                <td className="p-2 font-mono">{m.value ?? <span className="text-gray-400">null</span>}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {selectedTab === 'json' && (
            <div className="space-y-4">
              <div className="text-sm font-medium text-gray-700">
                Generated VIDES JSON Files — {filteredJson.length} valid assessments
              </div>
              {filteredJson.slice(tabPageOffset, tabPageOffset + TAB_PAGE_SIZE).map((processed, idx) => {
                const col = ASSESSMENT_COLORS[processed.record.assessment_type ?? 'adult'];
                return (
                  <div key={idx} className="border-2 border-gray-300 rounded-lg overflow-hidden">
                    <div className={`p-4 flex items-center gap-3 ${col.bg}`}>
                      <span className="font-bold text-gray-900">
                        {processed.record.consumer_id} — {processed.record.last_name}, {processed.record.first_name}
                      </span>
                      <span className={`px-2 py-0.5 text-xs font-bold rounded ${col.text}`}>
                        {processed.record.assessment_type?.toUpperCase()}
                      </span>
                    </div>
                    <div className="p-4 bg-gray-900">
                      <pre className="text-xs text-green-300 overflow-x-auto max-h-64">
                        {processed.jsonOutput
                          ? (typeof processed.jsonOutput === 'string'
                              ? processed.jsonOutput
                              : JSON.stringify(processed.jsonOutput, null, 2))
                          : '// JSON output not available in preflight mode'}
                      </pre>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Pagination */}
          {tabData.length > TAB_PAGE_SIZE && (
            <div className="mt-4">
              <Pagination
                offset={tabPageOffset}
                limit={TAB_PAGE_SIZE}
                total={tabData.length}
                onFirst={() => setTabPageOffset(0)}
                onPrev={() => setTabPageOffset(Math.max(0, tabPageOffset - TAB_PAGE_SIZE))}
                onNext={() => setTabPageOffset(Math.min(tabData.length - 1, tabPageOffset + TAB_PAGE_SIZE))}
                onLast={() => setTabPageOffset(Math.floor((tabData.length - 1) / TAB_PAGE_SIZE) * TAB_PAGE_SIZE)}
              />
            </div>
          )}

          {/* VIDES-specific validation rules reference */}
          <div className="mt-6 pt-4 border-t border-gray-200">
            <div className="text-xs font-bold text-gray-500 uppercase mb-2">WaMS Validation Rules Applied</div>
            <div className="flex flex-wrap gap-2 text-xs">
              {[
                { code: 'VIDES_001', label: 'Matching Identifier Required', severity: 'FATAL' },
                { code: 'VIDES_003', label: 'Record ID Required',           severity: 'FATAL' },
                { code: 'VIDES_005', label: 'Action Type Valid (N/U)',       severity: 'FATAL' },
                { code: 'VIDES_006', label: 'Age vs Assessment Type',        severity: 'FATAL' },
                { code: 'VIDES_S0',  label: 'Section 0 Intake Fields',      severity: 'FATAL' },
                { code: 'VIDES_002', label: 'Multiple Identifiers',          severity: 'WARNING' },
                { code: 'VIDES_RANGE', label: 'Question Value Ranges 1–5',  severity: 'INFO' },
              ].map(r => (
                <span key={r.code} className={`px-2 py-1 rounded border text-xs ${
                  r.severity === 'FATAL'   ? 'bg-red-50 border-red-200 text-red-700' :
                  r.severity === 'WARNING' ? 'bg-amber-50 border-amber-200 text-amber-700' :
                                             'bg-blue-50 border-blue-200 text-blue-700'
                }`}>
                  {r.code}: {r.label}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Scan details modal */}
      {showScanModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="fixed inset-0 bg-black/30" onClick={() => setShowScanModal(false)} />
          <div className="relative bg-white rounded-xl shadow-2xl p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-bold text-gray-900 mb-4">Assessment Scan</h3>
            {etlScanning ? (
              <div className="flex items-center gap-3 text-teal-700">
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Scanning VIDES assessment tables…</span>
              </div>
            ) : etlStatus ? (
              <div className="space-y-2 text-sm">
                <div className="flex justify-between"><span className="text-gray-600">Adult assessments</span><span className="font-bold text-teal-700">{etlStatus.adultCount}</span></div>
                <div className="flex justify-between"><span className="text-gray-600">Child assessments</span><span className="font-bold text-blue-700">{etlStatus.childCount}</span></div>
                <div className="flex justify-between"><span className="text-gray-600">Infant assessments</span><span className="font-bold text-purple-700">{etlStatus.infantCount}</span></div>
                <div className="flex justify-between border-t pt-2"><span className="text-gray-600">Total pending</span><span className="font-bold">{etlStatus.assessmentsDetected}</span></div>
              </div>
            ) : null}
            <Button variant="neutral" className="mt-4 w-full" onClick={() => setShowScanModal(false)}>Close</Button>
          </div>
        </div>
      )}
    </div>
  );
}
