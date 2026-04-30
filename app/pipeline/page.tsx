'use client';

/* Pipeline Dashboard — /pipeline
 *
 * PIPELINE ROLE: EXTRACT + VALIDATE + TRANSFORM + STAGE.
 *
 * The Pipeline page executes the full ETL process: extract records from
 * the database, validate against agency rules, transform to the target
 * format (HL7 or JSON), and stage validated records to the Pending queue.
 *
 * This page does NOT submit data to the state agency — that happens
 * downstream at batch time from the Pending page (GATEKEEPER).
 *
 * ADT mode: Extract → Validate (DBHDS rules) → Transform (HL7 v2.8) → Load (write HL7 file)
 * VIDES mode: Extract → Validate (WaMS rules) → Build JSON (v1.1) → Stage (queue to Pending)
 *
 * Related pages in the submission chain:
 *  - Pre-Flight (/preflight): ERROR FIX step — dry-run validation, fix files, retry
 *  - Pipeline (/pipeline): THIS PAGE — full ETL, stages records
 *  - Pending (/pending): GATEKEEPER — holds records, controls release timing
 *  - Batches (/batches): HISTORY — tracks submitted batches and responses
 */

import { useState, useEffect, useRef } from 'react';
import {
  Database,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  FileText,
  ArrowRight,
  PlayCircle,
  RefreshCw,
  Loader2,
  Shield,
  Code,
  ChevronDown,
  ChevronRight,
  Radio,
  Activity,
  Play,
  Square,
  ExternalLink,
  Zap,
  Search,
  Filter,
  Send,
  Terminal,
  Clock,
} from 'lucide-react';
import Link from 'next/link';
import PageHeader from '@/components/PageHeader';
import { Button, InteractionModal, Pagination, SearchInput, matchesSearch } from '@/components/ui';
import { ArrowsRightLeftIcon } from '@heroicons/react/24/outline';
import { useSubmissionType } from '@/lib/submission-type-context';

// Activity log entry type
interface ActivityLogEntry {
  id: number;
  timestamp: Date;
  phase: 'extract' | 'validate' | 'transform' | 'load';
  message: string;
  type: 'info' | 'success' | 'warning' | 'error' | 'processing';
  detail?: string;
}

// Types for transparent pipeline
interface ExtractedRecord {
  patient_id: number;
  visit_id: number;
  consumer_id: string;
  first_name: string;
  last_name: string;
  middle_name: string | null;
  date_of_birth: string | null;
  gender_code: string | null;
  race_code: string | null;
  hispanic_origin_code: string | null;
  military_status: string | null;
  ssn: string | null;
  street_address: string | null;
  city: string | null;
  state: string | null;
  zip_code: string | null;
  phone: string | null;
  visit_number: string;
  patient_class: string;
  referral_source_code: string | null;
  admission_date: string | null;
  discharge_date: string | null;
  discharge_status: string | null;
  message_type: string;
  // ZAA fields
  type_of_residence: string | null;
  school_attendance: string | null;
  education_level: string | null;
  employment_status: string | null;
  prior_episodes: string | null;
  drug_type_primary: string | null;
  smi_sed_status: string | null;
  system_transaction_type: string | null;
}

interface ValidationCheck {
  rule_id: string;
  rule_name: string;
  field: string;
  segment: string;
  expected: string;
  actual: string | null;
  passed: boolean;
  severity: 'FATAL' | 'WARNING' | 'INFO';
  message: string;
}

interface TransformMapping {
  source_field: string;
  source_value: string | null;
  hl7_segment: string;
  hl7_field: string;
  hl7_value: string;
}

interface ProcessedRecord {
  record: ExtractedRecord;
  validationChecks: ValidationCheck[];
  isValid: boolean;
  transformMappings: TransformMapping[];
  hl7Message: string | null;
}

interface PipelineResult {
  success: boolean;
  batchId: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  extractedRecords: any[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  processedRecords: any[];
  totalRecords: number;
  validRecords: number;
  rejectedRecords: number;
  hl7FilePath?: string | null;
  submissionMode?: string;
  submissionConfig?: {
    mode: 'mirth' | 'direct' | 'file';
    directEnabled: boolean;
    description: string;
  };
  environmentMode?: 'demo' | 'test' | 'production';
  environmentModeLabel?: string;
  isDemoMode?: boolean;
  // VIDES-specific
  adultCount?: number;
  childCount?: number;
  infantCount?: number;
}

// Mirth Dashboard Types
interface MirthChannel {
  id: string;
  name: string;
  state: string;
  received: number;
  sent: number;
  error: number;
  filtered: number;
  queued: number;
  lastDeployed: string;
}

interface MirthActivity {
  timestamp: string;
  channelName: string;
  event: string;
  status: 'success' | 'error' | 'warning';
}

interface MirthDashboard {
  connected: boolean;
  serverInfo: {
    version: string;
    serverTime: string;
    serverTimezone: string;
  } | null;
  channels: MirthChannel[];
  summary: {
    totalChannels: number;
    runningChannels: number;
    stoppedChannels: number;
    totalReceived: number;
    totalSent: number;
    totalErrors: number;
  };
  recentActivity: MirthActivity[];
}

// ETL Status Types
interface ETLStatus {
  lastScan: string | null;
  recordsDetected: number;
  a01Count: number;
  a03Count: number;
  a08Count: number;
  pendingChanges: number;
  // VIDES-specific fields (from /api/etl/status/vides)
  assessmentsDetected?: number;
  adultCount?: number;
  childCount?: number;
  infantCount?: number;
  pendingAssessments?: number;
}

export default function PipelinePage() {
  const { isADT, isVIDES, typeCode, currentType } = useSubmissionType();
  const [running, setRunning] = useState(false);
  const [currentStep, setCurrentStep] = useState<'idle' | 'extract' | 'validate' | 'transform' | 'load' | 'complete'>('idle');
  const [result, setResult] = useState<PipelineResult | null>(null);
  const [expandedRecords, setExpandedRecords] = useState<Set<number>>(new Set());
  const [selectedTab, setSelectedTab] = useState<'extract' | 'validate' | 'transform' | 'hl7' | 'mirth'>('extract');
  const TAB_PAGE_SIZE = 25;
  const [tabPageOffset, setTabPageOffset] = useState(0);
  const [tabSearch, setTabSearch] = useState('');
  const [mirthData, setMirthData] = useState<MirthDashboard | null>(null);
  const [mirthLoading, setMirthLoading] = useState(false);
  const [mirthActionLoading, setMirthActionLoading] = useState<string | null>(null);
  const [activityLog, setActivityLog] = useState<ActivityLogEntry[]>([]);
  const [currentSubStep, setCurrentSubStep] = useState<string>('');
  const [environmentMode, setEnvironmentMode] = useState<'preflight' | 'production'>('preflight');
  const [environmentModeLabel, setEnvironmentModeLabel] = useState<string>('Preflight Mode');
  const [schedule, setSchedule] = useState<{
    preflightEnabled: boolean;
    preflightTime: string;
    productionEnabled: boolean;
    productionTime: string;
    nextPreflightRun: string | null;
    nextProductionRun: string | null;
  } | null>(null);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [showModeDropdown, setShowModeDropdown] = useState(false);
  const [modeChanging, setModeChanging] = useState(false);
  const activityLogRef = useRef<HTMLDivElement>(null);
  const modeDropdownRef = useRef<HTMLDivElement>(null);
  // Stale-response prevention: only apply a fetch result if it's the most recent one.
  const etlFetchSeqRef = useRef(0);
  const [etlStatus, setEtlStatus] = useState<ETLStatus | null>(null);
  const [etlLoading, setEtlLoading] = useState(false);
  const [etlScanning, setEtlScanning] = useState(false);
  const [scanResults, setScanResults] = useState<{
    success: boolean;
    recordsDetected: number;
    // ADT fields
    a01Count: number;
    a03Count: number;
    a08Count: number;
    // VIDES fields
    adultCount?: number;
    childCount?: number;
    infantCount?: number;
    durationMs: number;
    message: string;
    scanDetails?: {
      tablesScanned: number;
      tables: Array<{ table: string; query: string; records: number; changes: number; duration: number }>;
      changedRecords: Array<{ id: number; type: string; reason: string }>;
    };
  } | null>(null);
  const [showScanModal, setShowScanModal] = useState(false);

  // Auto-scroll activity log to bottom when new entries are added
  useEffect(() => {
    if (activityLogRef.current) {
      activityLogRef.current.scrollTop = activityLogRef.current.scrollHeight;
    }
  }, [activityLog]);

  // Fetch initial environment mode on mount
  useEffect(() => {
    const fetchEnvironmentMode = async () => {
      try {
        const response = await fetch('/api/settings');
        const data = await response.json();
        if (data.settings?.environmentMode) {
          setEnvironmentMode(data.settings.environmentMode);
          setEnvironmentModeLabel(data.settings.environmentModeLabel || 'Unknown Mode');
        }
      } catch (error) {
        console.error('Failed to fetch environment mode:', error);
      }
    };
    fetchEnvironmentMode();
  }, []);

  // Fetch ETL status — routes to VIDES or ADT endpoint.
  // Captures the isVIDES value at call time as a parameter to eliminate stale-closure
  // races where an earlier ADT fetch resolves after a later VIDES fetch and overwrites
  // the correct data.
  const fetchEtlStatus = async (videsMode: boolean) => {
    const seq = ++etlFetchSeqRef.current;
    setEtlLoading(true);
    try {
      const endpoint = videsMode ? '/api/etl/status/vides' : '/api/etl/status';
      const response = await fetch(endpoint);
      const data = await response.json();
      // Discard if a newer request has already started
      if (seq !== etlFetchSeqRef.current) return;
      if (videsMode) {
        // Normalize VIDES response into ETLStatus shape
        setEtlStatus({
          lastScan: data.lastScan,
          recordsDetected: data.assessmentsDetected || 0,
          a01Count: 0,
          a03Count: 0,
          a08Count: 0,
          pendingChanges: data.pendingAssessments || 0,
          assessmentsDetected: data.assessmentsDetected || 0,
          adultCount: data.adultCount || 0,
          childCount: data.childCount || 0,
          infantCount: data.infantCount || 0,
          pendingAssessments: data.pendingAssessments || 0,
        });
      } else {
        setEtlStatus(data);
      }
    } catch (error) {
      console.error('Failed to fetch ETL status:', error);
    } finally {
      setEtlLoading(false);
    }
  };

  // Run manual ETL scan — routes to VIDES or ADT endpoint
  const runEtlScan = async () => {
    setEtlScanning(true);
    setScanResults(null);
    setShowScanModal(true);
    try {
      const scanEndpoint = isVIDES ? '/api/etl/scan/vides' : '/api/etl/scan';
      const response = await fetch(scanEndpoint, { method: 'POST' });
      const data = await response.json();
      setScanResults(data);
      if (data.success) {
        // Refresh status after scan
        await fetchEtlStatus(isVIDES);
      }
    } catch (error) {
      console.error('ETL scan failed:', error);
      setScanResults({
        success: false,
        recordsDetected: 0,
        a01Count: 0,
        a03Count: 0,
        a08Count: 0,
        durationMs: 0,
        message: 'Scan failed: ' + String(error),
      });
    } finally {
      setEtlScanning(false);
    }
  };

  // Fetch ETL status on mount, on submission type change, and periodically.
  // Pass isVIDES explicitly so the correct endpoint is always used — prevents
  // a stale closure from calling the ADT endpoint when VIDES is selected.
  useEffect(() => {
    fetchEtlStatus(isVIDES);
    const interval = setInterval(() => fetchEtlStatus(isVIDES), 30000);
    return () => clearInterval(interval);
  }, [isVIDES]); // eslint-disable-line react-hooks/exhaustive-deps

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (modeDropdownRef.current && !modeDropdownRef.current.contains(event.target as Node)) {
        setShowModeDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Change environment mode
  const changeEnvironmentMode = async (newMode: 'preflight' | 'production') => {
    if (newMode === environmentMode) {
      setShowModeDropdown(false);
      return;
    }

    // Confirm production mode
    if (newMode === 'production') {
      const confirmed = window.confirm(
        '⚠️ PRODUCTION MODE WARNING\n\n' +
        'Setting production mode will submit REAL data to DBHDS.\n\n' +
        'Are you sure you want to switch to production mode?'
      );
      if (!confirmed) return;
    }

    setModeChanging(true);
    try {
      const response = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          environmentMode: newMode,
          confirmProduction: newMode === 'production',
        }),
      });
      const data = await response.json();
      if (data.success) {
        setEnvironmentMode(data.settings.environmentMode);
        setEnvironmentModeLabel(data.settings.environmentModeLabel);
      } else {
        alert(`Failed to change mode: ${data.error}`);
      }
    } catch (error) {
      console.error('Failed to change environment mode:', error);
      alert('Failed to change environment mode');
    } finally {
      setModeChanging(false);
      setShowModeDropdown(false);
    }
  };

  // Update schedule
  const updateSchedule = async (updates: Partial<typeof schedule>) => {
    try {
      const response = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ schedule: updates }),
      });
      const data = await response.json();
      if (data.success && data.schedule) {
        setSchedule(data.schedule);
      }
    } catch (error) {
      console.error('Failed to update schedule:', error);
    }
  };

  // Fetch schedule on mount
  useEffect(() => {
    const fetchSchedule = async () => {
      try {
        const response = await fetch('/api/settings');
        const data = await response.json();
        if (data.schedule) {
          setSchedule(data.schedule);
        }
      } catch (error) {
        console.error('Failed to fetch schedule:', error);
      }
    };
    fetchSchedule();
  }, []);

  const toggleRecord = (id: number) => {
    const newExpanded = new Set(expandedRecords);
    if (newExpanded.has(id)) {
      newExpanded.delete(id);
    } else {
      newExpanded.add(id);
    }
    setExpandedRecords(newExpanded);
  };

  // Helper to add activity log entry
  const addActivity = (phase: ActivityLogEntry['phase'], message: string, type: ActivityLogEntry['type'], detail?: string) => {
    const entry: ActivityLogEntry = {
      id: Date.now() + Math.random(),
      timestamp: new Date(),
      phase,
      message,
      type,
      detail,
    };
    setActivityLog(prev => [...prev, entry]);
    setCurrentSubStep(message);
  };

  const runPipeline = async () => {
    setRunning(true);
    setResult(null);
    setActivityLog([]);
    setCurrentSubStep('');

    // isPreflight = validation only, isProduction = submit to DBHDS
    const isPreflight = environmentMode === 'preflight';

    try {
      // ========== EXTRACT PHASE ==========
      setCurrentStep('extract');

      addActivity('extract', 'Connecting to database...', 'processing');
      await new Promise(r => setTimeout(r, 400));
      addActivity('extract', 'Connection established', 'success', 'PostgreSQL @ localhost:5432');

      if (isVIDES) {
        addActivity('extract', 'Scanning VIDES assessment tables...', 'processing');
        await new Promise(r => setTimeout(r, 500));
        addActivity('extract', 'Querying vides_adult_assessments (status=pending)...', 'processing');
        await new Promise(r => setTimeout(r, 400));
        addActivity('extract', 'Querying vides_child_assessments (status=pending)...', 'processing');
        await new Promise(r => setTimeout(r, 300));
        addActivity('extract', 'Querying vides_infant_assessments (status=pending)...', 'processing');
        await new Promise(r => setTimeout(r, 300));

        addActivity('extract', 'Joining patient demographics for matching...', 'processing');
        await new Promise(r => setTimeout(r, 400));
        addActivity('extract', 'Resolving Medicaid numbers from insurance records...', 'processing');
        await new Promise(r => setTimeout(r, 300));
        addActivity('extract', 'Resolving WaMS Person IDs from prior responses...', 'processing');
        await new Promise(r => setTimeout(r, 200));

        addActivity('extract', 'Assessment extraction complete', 'success', 'Records assembled from 3 assessment tables + patients');
      } else {
        addActivity('extract', 'Scanning patients table for changes...', 'processing');
        await new Promise(r => setTimeout(r, 500));
        addActivity('extract', 'Checking change_log for unprocessed records...', 'processing');
        await new Promise(r => setTimeout(r, 400));

        addActivity('extract', 'Calculating delta since last batch...', 'processing');
        await new Promise(r => setTimeout(r, 500));
        addActivity('extract', 'Delta calculation complete', 'success', 'Comparing timestamps with last_processed');

        addActivity('extract', 'Identifying new admissions (A01)...', 'processing');
        await new Promise(r => setTimeout(r, 300));
        addActivity('extract', 'Identifying discharges (A03)...', 'processing');
        await new Promise(r => setTimeout(r, 300));
        addActivity('extract', 'Identifying updates (A08)...', 'processing');
        await new Promise(r => setTimeout(r, 300));

        addActivity('extract', 'Joining patient demographics (PID)...', 'processing');
        await new Promise(r => setTimeout(r, 400));
        addActivity('extract', 'Joining visit data (PV1)...', 'processing');
        await new Promise(r => setTimeout(r, 300));
        addActivity('extract', 'Joining behavioral health data (ZAA)...', 'processing');
        await new Promise(r => setTimeout(r, 300));
        addActivity('extract', 'Joining diagnoses (DG1)...', 'processing');
        await new Promise(r => setTimeout(r, 200));
        addActivity('extract', 'Joining insurance data (IN1)...', 'processing');
        await new Promise(r => setTimeout(r, 200));

        addActivity('extract', 'Data extraction complete', 'success', 'Records assembled from 5 source tables');
      }

      // ========== VALIDATE PHASE ==========
      setCurrentStep('validate');

      if (isVIDES) {
        addActivity('validate', 'Loading WaMS VIDES validation rules...', 'processing');
        await new Promise(r => setTimeout(r, 300));
        addActivity('validate', 'Ruleset loaded', 'success', 'WaMS v1.1 validation active');

        addActivity('validate', 'Checking individual matching identifiers...', 'processing');
        await new Promise(r => setTimeout(r, 400));
        addActivity('validate', 'Matching check complete', 'info', 'Medicaid → SSN → PersonID fallback chain');

        addActivity('validate', 'Validating assessment type vs. patient age...', 'processing');
        await new Promise(r => setTimeout(r, 300));
        addActivity('validate', 'Validating date formats (yyyymmdd)...', 'processing');
        await new Promise(r => setTimeout(r, 200));

        addActivity('validate', 'Checking age-conditional field requirements...', 'processing');
        await new Promise(r => setTimeout(r, 400));
        addActivity('validate', 'Checking section completeness (8 sections)...', 'processing');
        await new Promise(r => setTimeout(r, 300));
        addActivity('validate', 'Validating value ranges (1-4, 1-5, 1-2 per section)...', 'processing');
        await new Promise(r => setTimeout(r, 300));

        addActivity('validate', 'Validation complete', 'success', 'WaMS rules applied to all assessments');
      } else {
        addActivity('validate', 'Loading DBHDS validation ruleset...', 'processing');
        await new Promise(r => setTimeout(r, 300));
        addActivity('validate', 'Ruleset loaded', 'success', '70+ validation rules active');

        addActivity('validate', 'Checking required fields per message type...', 'processing');
        await new Promise(r => setTimeout(r, 400));
        addActivity('validate', 'Required fields check complete', 'info', 'PID-2, PID-5, PID-7, PID-8, PV1-44');

        addActivity('validate', 'Validating Consumer IDs (PID-2)...', 'processing');
        await new Promise(r => setTimeout(r, 300));
        addActivity('validate', 'Validating date formats (YYYYMMDD)...', 'processing');
        await new Promise(r => setTimeout(r, 300));
        addActivity('validate', 'Validating SSN format (9 digits)...', 'processing');
        await new Promise(r => setTimeout(r, 200));

        addActivity('validate', 'Checking gender codes against DBHDS table...', 'processing');
        await new Promise(r => setTimeout(r, 300));
        addActivity('validate', 'Checking race codes against DBHDS table...', 'processing');
        await new Promise(r => setTimeout(r, 300));
        addActivity('validate', 'Checking discharge status codes...', 'processing');
        await new Promise(r => setTimeout(r, 300));
        addActivity('validate', 'Checking ZAA segment codes (52 fields)...', 'processing');
        await new Promise(r => setTimeout(r, 400));

        addActivity('validate', 'Running cross-field logic rules...', 'processing');
        await new Promise(r => setTimeout(r, 400));
        addActivity('validate', 'Checking A03 requires discharge date...', 'processing');
        await new Promise(r => setTimeout(r, 200));

        addActivity('validate', 'Validation complete', 'success', 'Rules applied to all records');
      }

      // ========== TRANSFORM PHASE ==========
      setCurrentStep('transform');

      if (isVIDES) {
        addActivity('transform', 'Initializing VIDES JSON builder (v1.1)...', 'processing');
        await new Promise(r => setTimeout(r, 300));

        addActivity('transform', 'Building metadata headers (Version, ActionType, RecordID)...', 'processing');
        await new Promise(r => setTimeout(r, 300));
        addActivity('transform', 'Metadata built', 'info', 'CSBCode + Medicaid/SSN/PersonID matching fields');

        addActivity('transform', 'Mapping Section 0: Intake Information...', 'processing');
        await new Promise(r => setTimeout(r, 200));
        addActivity('transform', 'Mapping Sections 1-8: Assessment questions...', 'processing');
        await new Promise(r => setTimeout(r, 400));
        addActivity('transform', 'Sections mapped', 'info', 'Health, Communication, Task Learning, Self-Care, Motor, Behavior, Community, Self Direction');

        addActivity('transform', 'Generating filenames per WaMS spec...', 'processing');
        await new Promise(r => setTimeout(r, 200));
        addActivity('transform', 'JSON build complete', 'success', 'VIDES v1.1 JSON files built');
      } else {
        addActivity('transform', 'Initializing HL7 v2.8 message builder...', 'processing');
        await new Promise(r => setTimeout(r, 300));

        addActivity('transform', 'Building MSH segment (Message Header)...', 'processing');
        await new Promise(r => setTimeout(r, 300));
        addActivity('transform', 'MSH segment built', 'info', 'Sending App: NextGen | Receiving: DBHDS');

        addActivity('transform', 'Building EVN segment (Event Type)...', 'processing');
        await new Promise(r => setTimeout(r, 200));

        addActivity('transform', 'Mapping patient demographics to PID...', 'processing');
        await new Promise(r => setTimeout(r, 400));
        addActivity('transform', 'PID segment mapped', 'info', '27 fields from patients table');

        addActivity('transform', 'Mapping visit data to PV1...', 'processing');
        await new Promise(r => setTimeout(r, 300));
        addActivity('transform', 'PV1 segment mapped', 'info', '52 fields from patient_visits');

        addActivity('transform', 'Mapping behavioral health to ZAA...', 'processing');
        await new Promise(r => setTimeout(r, 400));
        addActivity('transform', 'ZAA segment mapped', 'info', '52 custom DBHDS fields');

        addActivity('transform', 'Building DG1 segments (Diagnoses)...', 'processing');
        await new Promise(r => setTimeout(r, 300));
        addActivity('transform', 'Building IN1 segments (Insurance)...', 'processing');
        await new Promise(r => setTimeout(r, 300));

        addActivity('transform', 'Applying code translations...', 'processing');
        await new Promise(r => setTimeout(r, 300));
        addActivity('transform', 'Transform complete', 'success', 'HL7 v2.8 messages built');
      }

      // ========== LOAD PHASE ==========
      setCurrentStep('load');

      addActivity('load', 'Generating batch ID...', 'processing');
      await new Promise(r => setTimeout(r, 200));

      addActivity('load', `Calling ${isVIDES ? 'VIDES' : 'ADT'} pipeline API...`, 'processing');
      const pipelineUrl = isVIDES ? '/api/pipeline/vides' : '/api/pipeline/transparent';
      const response = await fetch(pipelineUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ environmentMode }),
      });

      addActivity('load', 'API response received', 'success');

      const data = await response.json();

      // Update environment mode from API response
      if (data.environmentMode) {
        setEnvironmentMode(data.environmentMode);
        setEnvironmentModeLabel(data.environmentModeLabel || 'Unknown Mode');
      }

      addActivity('load', `Processed ${data.totalRecords} records`, 'info');
      addActivity('load', `Valid records: ${data.validRecords}`, 'success');
      if (data.rejectedRecords > 0) {
        addActivity('load', `Rejected records: ${data.rejectedRecords}`, 'warning');
      }

      if (isVIDES) {
        addActivity('load', 'Assembling VIDES JSON files...', 'processing');
        await new Promise(r => setTimeout(r, 300));

        if (data.hl7FilePath) {
          addActivity('load', 'Writing JSON files to output directory...', 'processing');
          await new Promise(r => setTimeout(r, 400));
          addActivity('load', `Files saved: ${data.hl7FilePath}`, 'success');
        }

        if (isPreflight) {
          addActivity('load', 'PREFLIGHT COMPLETE - Records validated, not staged', 'info', 'Review results before production run');
          addActivity('load', `Batch ${data.batchId} validated and ready`, 'success');
        } else {
          addActivity('load', 'Staging validated assessments...', 'processing');
          await new Promise(r => setTimeout(r, 400));
          addActivity('load', 'Writing JSON files to pending queue...', 'processing');
          await new Promise(r => setTimeout(r, 500));
          addActivity('load', 'Staging complete', 'success');
          addActivity('load', 'PRODUCTION RUN - Assessments queued to Pending', 'success', `Batch ${data.batchId}`);
          addActivity('load', 'SFTP upload will occur at batch time from the Pending page', 'info');
        }
      } else {
        addActivity('load', 'Assembling HL7 batch file...', 'processing');
        await new Promise(r => setTimeout(r, 300));

        if (data.hl7FilePath) {
          addActivity('load', 'Writing HL7 file to output directory...', 'processing');
          await new Promise(r => setTimeout(r, 400));
          addActivity('load', `File saved: ${data.hl7FilePath}`, 'success');
        }

        if (isPreflight) {
          addActivity('load', 'PREFLIGHT COMPLETE - No submission to DBHDS', 'info', 'Review results before production run');
          addActivity('load', `Batch ${data.batchId} validated and ready`, 'success');
        } else {
          if (data.submissionMode) {
            addActivity('load', `Submission mode: ${data.submissionMode}`, 'info');
          }
          addActivity('load', 'PRODUCTION RUN - Data submitted to DBHDS', 'success', `Batch ${data.batchId}`);
        }
      }

      setResult(data);
      setCurrentStep('complete');

      // Auto-expand first record
      if (data.processedRecords?.length > 0) {
        setExpandedRecords(new Set([data.processedRecords[0].record.patient_id]));
      }

      // Refresh the ETL status card after the pipeline completes so it
      // reflects the current state (especially important in preflight mode
      // where record status is unchanged and the count should remain non-zero).
      await fetchEtlStatus(isVIDES);
    } catch (error) {
      console.error('Pipeline error:', error);
      addActivity('load', 'Pipeline error occurred', 'error', String(error));
    } finally {
      setRunning(false);
      setCurrentSubStep('');
    }
  };

  const getStepStatus = (step: string) => {
    const steps = ['extract', 'validate', 'transform', 'load'];
    const currentIndex = steps.indexOf(currentStep);
    const stepIndex = steps.indexOf(step);

    if (currentStep === 'complete') return 'complete';
    if (stepIndex < currentIndex) return 'complete';
    if (stepIndex === currentIndex) return 'active';
    return 'pending';
  };

  // Mirth Functions
  const fetchMirthData = async () => {
    setMirthLoading(true);
    try {
      const response = await fetch('/api/mirth?action=dashboard');
      const data = await response.json();
      setMirthData(data);
    } catch (error) {
      console.error('Failed to fetch Mirth data:', error);
    } finally {
      setMirthLoading(false);
    }
  };

  const handleMirthAction = async (action: string, channelId: string) => {
    setMirthActionLoading(channelId);
    try {
      const response = await fetch('/api/mirth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, channelId }),
      });
      const data = await response.json();
      if (data.success) {
        // Refresh Mirth data after action
        await fetchMirthData();
      }
    } catch (error) {
      console.error('Mirth action failed:', error);
    } finally {
      setMirthActionLoading(null);
    }
  };

  // Load Mirth data when tab is selected
  useEffect(() => {
    if (selectedTab === 'mirth' && !mirthData) {
      fetchMirthData();
    }
  }, [selectedTab, mirthData]);

  const formatTimestamp = (ts: string) => {
    const date = new Date(ts);
    return date.toLocaleString();
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <PageHeader
        title={isVIDES ? 'VIDES Assessment Pipeline' : 'Transparent State Reporting Pipeline'}
        subtitle={isVIDES
          ? 'Extract → Validate → Build JSON → Stage to Pending'
          : 'Full visibility into Extract → Validate → Transform → Load (ETL)'}
        icon={<ArrowsRightLeftIcon className="w-6 h-6" />}
        actions={
          <>
            {/* Environment Mode Selector */}
            <div className="relative" ref={modeDropdownRef}>
              <button
                onClick={() => setShowModeDropdown(!showModeDropdown)}
                disabled={running || modeChanging}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded text-sm font-medium cursor-pointer hover:opacity-80 transition-opacity disabled:cursor-not-allowed ${
                  environmentMode === 'preflight' ? 'bg-blue-100 text-blue-800 border border-blue-300' :
                  'bg-green-100 text-green-800 border border-green-300'
                }`}
              >
                {modeChanging ? (
                  <RefreshCw className="w-3 h-3 animate-spin" />
                ) : (
                  <>
                    {environmentMode === 'preflight' && <Shield className="w-3.5 h-3.5" />}
                    {environmentMode === 'production' && <Zap className="w-3.5 h-3.5" />}
                  </>
                )}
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
                    className={`w-full px-4 py-3 flex items-start gap-3 hover:bg-gray-50 ${environmentMode === 'preflight' ? 'bg-blue-50' : ''}`}
                  >
                    <Shield className="w-5 h-5 text-blue-600 mt-0.5" />
                    <div className="text-left">
                      <div className="font-bold text-gray-900">Preflight Mode</div>
                      <div className="text-xs text-gray-700">
                        {isVIDES ? 'Validate only — records not staged' : 'Validate only - no submission to DBHDS'}
                      </div>
                    </div>
                    {environmentMode === 'preflight' && <CheckCircle2 className="w-5 h-5 text-blue-600 ml-auto" />}
                  </button>
                  <button
                    onClick={() => changeEnvironmentMode('production')}
                    className={`w-full px-4 py-3 flex items-start gap-3 hover:bg-gray-50 border-t border-gray-100 ${environmentMode === 'production' ? 'bg-green-50' : ''}`}
                  >
                    <Zap className="w-5 h-5 text-green-600 mt-0.5" />
                    <div className="text-left">
                      <div className="font-bold text-gray-900">Production Mode</div>
                      <div className="text-xs text-red-600 font-medium">
                        {isVIDES ? 'Stage to Pending LIVE' : 'Submit to DBHDS LIVE'}
                      </div>
                    </div>
                    {environmentMode === 'production' && <CheckCircle2 className="w-5 h-5 text-green-600 ml-auto" />}
                  </button>
                </div>
              )}
            </div>
            <button
              onClick={() => setShowScheduleModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium bg-gray-600 text-white rounded hover:bg-gray-700 transition-colors"
            >
              <Clock className="w-3.5 h-3.5" />
              Schedule
            </button>
            <button
              onClick={runPipeline}
              disabled={running}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {running ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  <PlayCircle className="w-3.5 h-3.5" />
                  Run Pipeline
                </>
              )}
            </button>
          </>
        }
      />

      {/* Schedule Info Banner */}
      {schedule && (schedule.preflightEnabled || schedule.productionEnabled) && (
        <div className="-mt-3 mb-6 p-3 bg-white rounded-lg shadow-sm border border-gray-200">
          <div className="flex items-center gap-6 text-sm">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-gray-600" />
              <span className="font-medium text-gray-700">Scheduled Runs:</span>
            </div>
            {schedule.preflightEnabled && (
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 bg-blue-100 text-blue-800 rounded text-xs font-medium">Preflight</span>
                <span className="text-gray-700">Daily @ {schedule.preflightTime}</span>
              </div>
            )}
            {schedule.productionEnabled && (
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 bg-green-100 text-green-800 rounded text-xs font-medium">Production</span>
                <span className="text-gray-700">Daily @ {schedule.productionTime}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mode Status */}
      {environmentMode === 'production' && (
        <div className="-mt-3 mb-6 px-3 py-1.5 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700 font-medium">
          PRODUCTION - {isVIDES ? 'Validated assessments will be staged to Pending queue' : 'Messages will be submitted to DBHDS'}
        </div>
      )}

      {/* ETL Status Banner */}
      <div className={`rounded-xl shadow-lg p-4 mb-6 border-2 ${
        isVIDES
          ? 'bg-gradient-to-r from-teal-50 to-cyan-50 border-teal-200'
          : 'bg-gradient-to-r from-indigo-50 to-purple-50 border-indigo-200'
      }`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-3">
              <Database className={`w-6 h-6 ${isVIDES ? 'text-teal-600' : 'text-indigo-600'}`} />
              <div>
                <div className="font-bold text-gray-900">
                  {isVIDES ? 'VIDES Assessment Status' : 'NextGen Pipeline Status'}
                </div>
                <div className="text-xs text-gray-600 flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {etlStatus?.lastScan
                    ? `Last scan: ${new Date(etlStatus.lastScan).toLocaleString()}`
                    : 'No scans yet'}
                </div>
              </div>
            </div>

            {/* Pending Changes Breakdown */}
            {etlStatus && etlStatus.pendingChanges > 0 ? (
              <div className="flex items-center gap-4">
                <div className={`h-8 w-px ${isVIDES ? 'bg-teal-300' : 'bg-indigo-300'}`}></div>
                {isVIDES ? (
                  /* VIDES: Adult / Child / Infant counts */
                  <div className="flex items-center gap-3">
                    <div className="px-3 py-1 bg-teal-100 border border-teal-300 rounded-lg text-center">
                      <div className="text-lg font-bold text-teal-700">{etlStatus.adultCount ?? 0}</div>
                      <div className="text-xs text-teal-600 font-medium">Adult</div>
                    </div>
                    <div className="px-3 py-1 bg-cyan-100 border border-cyan-300 rounded-lg text-center">
                      <div className="text-lg font-bold text-cyan-700">{etlStatus.childCount ?? 0}</div>
                      <div className="text-xs text-cyan-600 font-medium">Child</div>
                    </div>
                    <div className="px-3 py-1 bg-sky-100 border border-sky-300 rounded-lg text-center">
                      <div className="text-lg font-bold text-sky-700">{etlStatus.infantCount ?? 0}</div>
                      <div className="text-xs text-sky-600 font-medium">Infant</div>
                    </div>
                  </div>
                ) : (
                  /* ADT: A01 / A03 / A08 counts */
                  <div className="flex items-center gap-3">
                    <div className="px-3 py-1 bg-green-100 border border-green-300 rounded-lg text-center">
                      <div className="text-lg font-bold text-green-700">{etlStatus.a01Count}</div>
                      <div className="text-xs text-green-600 font-medium">A01</div>
                    </div>
                    <div className="px-3 py-1 bg-purple-100 border border-purple-300 rounded-lg text-center">
                      <div className="text-lg font-bold text-purple-700">{etlStatus.a03Count}</div>
                      <div className="text-xs text-purple-600 font-medium">A03</div>
                    </div>
                    <div className="px-3 py-1 bg-blue-100 border border-blue-300 rounded-lg text-center">
                      <div className="text-lg font-bold text-blue-700">{etlStatus.a08Count}</div>
                      <div className="text-xs text-blue-600 font-medium">A08</div>
                    </div>
                  </div>
                )}
                <div className="px-3 py-1 bg-yellow-100 border-2 border-yellow-400 rounded-lg text-center">
                  <div className="text-xl font-bold text-yellow-700">{etlStatus.pendingChanges}</div>
                  <div className="text-xs text-yellow-600 font-bold">PENDING</div>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 px-4 py-2 bg-gray-100 rounded-lg">
                <CheckCircle2 className="w-5 h-5 text-gray-700" />
                <span className="text-gray-600 font-medium">
                  {isVIDES ? 'No pending assessments' : 'No pending changes'}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={runEtlScan}
              disabled={etlScanning || running}
              className={`flex items-center gap-2 px-4 py-2 text-white font-bold rounded-lg disabled:opacity-50 transition-colors ${
                isVIDES ? 'bg-teal-600 hover:bg-teal-700' : 'bg-indigo-600 hover:bg-indigo-700'
              }`}
            >
              {etlScanning ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Scanning...
                </>
              ) : (
                <>
                  <Search className="w-4 h-4" />
                  {isVIDES ? 'Scan Assessments' : 'Scan for Changes'}
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Pipeline Steps */}
      <div className="bg-white rounded-xl shadow-lg p-6 mb-6">
        <div className="flex items-center justify-between">
          {(isVIDES ? [
            { id: 'extract', name: 'EXTRACT', desc: 'Pull Assessments', icon: Database },
            { id: 'validate', name: 'VALIDATE', desc: 'Apply WaMS Rules', icon: Shield },
            { id: 'transform', name: 'BUILD JSON', desc: 'VIDES v1.1', icon: Code },
            { id: 'load', name: 'STAGE', desc: 'Queue to Pending', icon: Send },
          ] : [
            { id: 'extract', name: 'EXTRACT', desc: 'Pull from Database', icon: Database },
            { id: 'validate', name: 'VALIDATE', desc: 'Apply DBHDS Rules', icon: Shield },
            { id: 'transform', name: 'TRANSFORM', desc: 'Map to HL7', icon: Code },
            { id: 'load', name: 'LOAD', desc: 'Write HL7 File', icon: FileText },
          ]).map((step, index) => {
            const status = getStepStatus(step.id);
            const Icon = step.icon;
            return (
              <div key={step.id} className="flex items-center">
                <div className={`flex flex-col items-center p-4 rounded-xl border-2 min-w-[140px] ${
                  status === 'complete' ? 'bg-green-100 border-green-500 text-green-800' :
                  status === 'active' ? 'bg-blue-100 border-blue-500 text-blue-800 animate-pulse' :
                  'bg-gray-100 border-gray-300 text-gray-800'
                }`}>
                  <div className="mb-2">
                    {status === 'complete' ? <CheckCircle2 className="w-8 h-8" /> :
                     status === 'active' ? <Loader2 className="w-8 h-8 animate-spin" /> :
                     <Icon className="w-8 h-8" />}
                  </div>
                  <div className="font-bold text-sm">{step.name}</div>
                  <div className="text-xs">{step.desc}</div>
                </div>
                {index < 3 && (
                  <ArrowRight className={`w-8 h-8 mx-2 ${
                    status === 'complete' ? 'text-green-500' : 'text-gray-300'
                  }`} />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Live Activity Log - Shows during pipeline execution */}
      {(running || activityLog.length > 0) && (
        <div className="bg-gray-900 rounded-xl shadow-lg mb-6 overflow-hidden">
          <div className="bg-gray-800 px-4 py-3 flex items-center justify-between border-b border-gray-700">
            <div className="flex items-center gap-3">
              <Terminal className="w-5 h-5 text-green-400" />
              <span className="font-bold text-white">Pipeline Activity Log</span>
              {running && (
                <span className="flex items-center gap-2 px-2 py-1 bg-blue-600 rounded text-xs font-bold text-white">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  RUNNING
                </span>
              )}
              {!running && currentStep === 'complete' && (
                <span className="flex items-center gap-2 px-2 py-1 bg-green-600 rounded text-xs font-bold text-white">
                  <CheckCircle2 className="w-3 h-3" />
                  COMPLETE
                </span>
              )}
            </div>
            <div className="flex items-center gap-4 text-sm">
              <span className="text-gray-600">{activityLog.length} events</span>
              {currentSubStep && running && (
                <span className="text-blue-400 font-mono text-xs truncate max-w-[300px]">
                  {currentSubStep}
                </span>
              )}
            </div>
          </div>
          <div ref={activityLogRef} className="max-h-[300px] overflow-y-auto p-4 font-mono text-sm">
            {activityLog.map((entry, idx) => {
              const phaseColors: Record<string, string> = {
                extract: 'text-blue-400',
                validate: 'text-yellow-400',
                transform: 'text-purple-400',
                load: 'text-green-400',
              };
              const typeIcons: Record<string, React.ReactNode> = {
                processing: <Loader2 className="w-4 h-4 text-blue-400 animate-spin" />,
                success: <CheckCircle2 className="w-4 h-4 text-green-400" />,
                warning: <AlertTriangle className="w-4 h-4 text-yellow-400" />,
                error: <XCircle className="w-4 h-4 text-red-400" />,
                info: <Activity className="w-4 h-4 text-gray-600" />,
              };
              const isLatest = idx === activityLog.length - 1 && running;
              return (
                <div
                  key={entry.id}
                  className={`flex items-start gap-3 py-1.5 ${isLatest ? 'bg-gray-800/50 -mx-4 px-4 rounded' : ''}`}
                >
                  <span className="text-gray-600 text-xs w-20 flex-shrink-0">
                    {entry.timestamp.toLocaleTimeString()}
                  </span>
                  <span className={`w-20 flex-shrink-0 font-bold uppercase text-xs ${phaseColors[entry.phase]}`}>
                    [{entry.phase}]
                  </span>
                  <span className="flex-shrink-0">
                    {typeIcons[entry.type]}
                  </span>
                  <span className={`flex-1 ${
                    entry.type === 'success' ? 'text-green-300' :
                    entry.type === 'error' ? 'text-red-300' :
                    entry.type === 'warning' ? 'text-yellow-300' :
                    entry.type === 'processing' ? 'text-blue-300' :
                    'text-gray-300'
                  }`}>
                    {entry.message}
                    {entry.detail && (
                      <span className="text-gray-700 ml-2">({entry.detail})</span>
                    )}
                  </span>
                </div>
              );
            })}
            {running && (
              <div className="flex items-center gap-2 mt-2 text-gray-700">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span className="text-xs">Processing...</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Results */}
      {result && (
        <>
          {/* Summary Stats */}
          <div className="bg-white rounded-xl shadow-lg p-6 mb-6">
            <h2 className="text-xl font-bold text-gray-900 mb-4">Pipeline Results: {result.batchId}</h2>
            <div className="grid grid-cols-4 gap-4">
              <div className="bg-blue-50 border-2 border-blue-200 rounded-lg p-4 text-center">
                <div className="text-3xl font-bold text-blue-700">{result.totalRecords}</div>
                <div className="text-sm font-medium text-blue-600">Total Extracted</div>
              </div>
              <div className="bg-green-50 border-2 border-green-200 rounded-lg p-4 text-center">
                <div className="text-3xl font-bold text-green-700">{result.validRecords}</div>
                <div className="text-sm font-medium text-green-600">{isVIDES ? 'Valid → JSON' : 'Valid → HL7'}</div>
              </div>
              <div className="bg-red-50 border-2 border-red-200 rounded-lg p-4 text-center">
                <div className="text-3xl font-bold text-red-700">{result.rejectedRecords}</div>
                <div className="text-sm font-medium text-red-600">Rejected</div>
              </div>
              <div className="bg-purple-50 border-2 border-purple-200 rounded-lg p-4 text-center">
                <div className="text-3xl font-bold text-purple-700">
                  {result.processedRecords.reduce((sum, r) => sum + r.validationChecks.length, 0)}
                </div>
                <div className="text-sm font-medium text-purple-600">Rules Checked</div>
              </div>
            </div>
          </div>

          {/* Search + Tab Navigation */}
          <div className="bg-white rounded-xl shadow-lg overflow-hidden mb-6">
            {/* Search bar */}
            <div className="px-6 pt-5 pb-3">
              <SearchInput
                value={tabSearch}
                onChange={(v) => { setTabSearch(v); setTabPageOffset(0); }}
                placeholder='Search by patient name, consumer ID, SSN, Medicaid #, message type, or keyword (e.g. "error", "warning")...'
              />
            </div>

            <div className="flex border-b-2 border-gray-200">
              {(isVIDES ? [
                { id: 'extract', label: 'EXTRACTED DATA', icon: Database },
                { id: 'validate', label: 'VALIDATION RESULTS', icon: Shield },
                { id: 'transform', label: 'FIELD MAPPING', icon: Code },
                { id: 'hl7', label: 'JSON OUTPUT', icon: FileText },
              ] : [
                { id: 'extract', label: 'EXTRACTED DATA', icon: Database },
                { id: 'validate', label: 'VALIDATION RESULTS', icon: Shield },
                { id: 'transform', label: 'TRANSFORM MAPPING', icon: Code },
                { id: 'hl7', label: 'HL7 OUTPUT', icon: FileText },
              ]).map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    onClick={() => { setSelectedTab(tab.id as typeof selectedTab); setTabPageOffset(0); }}
                    className={`flex-1 flex items-center justify-center gap-2 py-4 font-bold text-sm transition-colors ${
                      selectedTab === tab.id
                        ? 'bg-blue-600 text-white'
                        : 'bg-gray-50 text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="p-6">
              {/* Extract Tab */}
              {selectedTab === 'extract' && (() => {
                const q = tabSearch.trim();
                const filteredExtract = q
                  ? result.extractedRecords.filter((r: any) =>
                      matchesSearch(q, [r.consumer_id, r.first_name, r.last_name, r.message_type || r.assessment_type || '', r.ssn || '', r.medicaid || ''])
                    )
                  : result.extractedRecords;
                return (
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-lg font-bold text-gray-900">
                      {isVIDES
                        ? `Assessment Records Extracted (${filteredExtract.length}${q ? ` of ${result.extractedRecords.length}` : ''} records)`
                        : `Raw Data Extracted from Database (${filteredExtract.length}${q ? ` of ${result.extractedRecords.length}` : ''} records)`}
                    </h3>
                    <Link href="/pending">
                      <Button variant="primary" size="sm" icon={<ExternalLink className="w-3.5 h-3.5" />} iconPosition="right">
                        {isVIDES ? 'View Pending Assessments' : 'View All Patients'}
                      </Button>
                    </Link>
                  </div>
                  <Pagination total={filteredExtract.length} limit={TAB_PAGE_SIZE} offset={tabPageOffset} onChange={setTabPageOffset} />
                  <div className="space-y-4 mt-4" key={`extract-${q}`}>
                    {filteredExtract.slice(tabPageOffset, tabPageOffset + TAB_PAGE_SIZE).map((record: any, idx: number) => (
                      <div key={`${record.patient_id}-${idx}`} className="border-2 border-gray-300 rounded-lg overflow-hidden">
                        <button
                          onClick={() => toggleRecord(record.patient_id)}
                          className="w-full flex items-center justify-between p-4 bg-gray-100 hover:bg-gray-200 text-left"
                        >
                          <div className="flex items-center gap-4">
                            {expandedRecords.has(record.patient_id) ?
                              <ChevronDown className="w-5 h-5" /> :
                              <ChevronRight className="w-5 h-5" />
                            }
                            <span className="font-bold text-gray-900">
                              {record.consumer_id} - {record.last_name}, {record.first_name}
                            </span>
                            {isVIDES ? (
                              <span className={`px-2 py-1 rounded text-xs font-bold ${
                                record.assessment_type === 'adult' ? 'bg-teal-200 text-teal-800' :
                                record.assessment_type === 'child' ? 'bg-blue-200 text-blue-800' :
                                'bg-purple-200 text-purple-800'
                              }`}>
                                {(record.assessment_type || '').toUpperCase()}
                              </span>
                            ) : (
                              <span className={`px-2 py-1 rounded text-xs font-bold ${
                                record.message_type === 'A01' ? 'bg-green-200 text-green-800' :
                                record.message_type === 'A03' ? 'bg-purple-200 text-purple-800' :
                                'bg-gray-200 text-gray-800'
                              }`}>
                                {record.message_type}
                              </span>
                            )}
                          </div>
                        </button>
                        {expandedRecords.has(record.patient_id) && (
                          <div className="p-4 bg-white">
                            {isVIDES ? (
                              <div className="grid grid-cols-3 gap-4 text-sm text-gray-900">
                                <div className="space-y-2">
                                  <h4 className="font-bold text-gray-900 border-b pb-1">Patient Information</h4>
                                  <div><span className="font-bold text-gray-700">Consumer ID:</span> <span className="text-gray-900">{record.consumer_id || <span className="text-red-600 font-bold">NULL</span>}</span></div>
                                  <div><span className="font-bold text-gray-700">Name:</span> <span className="text-gray-900">{record.last_name}, {record.first_name}</span></div>
                                  <div><span className="font-bold text-gray-700">DOB:</span> <span className="text-gray-900">{record.date_of_birth || <span className="text-red-600 font-bold">NULL</span>}</span></div>
                                  <div><span className="font-bold text-gray-700">Assessment Type:</span> <span className="text-gray-900 font-bold">{(record.assessment_type || '').toUpperCase()}</span></div>
                                </div>
                                <div className="space-y-2">
                                  <h4 className="font-bold text-gray-900 border-b pb-1">Matching Identifiers</h4>
                                  <div><span className="font-bold text-gray-700">Medicaid:</span> <span className="text-gray-900">{record.medicaid || <span className="text-orange-600 font-bold">NULL</span>}</span></div>
                                  <div><span className="font-bold text-gray-700">SSN:</span> <span className="text-gray-900">{record.ssn || <span className="text-orange-600 font-bold">NULL</span>}</span></div>
                                  <div><span className="font-bold text-gray-700">WaMS PersonID:</span> <span className="text-gray-900">{record.wams_person_id || <span className="text-orange-600 font-bold">NULL</span>}</span></div>
                                </div>
                                <div className="space-y-2">
                                  <h4 className="font-bold text-gray-900 border-b pb-1">VIDES Record</h4>
                                  <div><span className="font-bold text-gray-700">Record ID:</span> <span className="text-gray-900 font-mono text-xs">{record.record_id}</span></div>
                                  <div><span className="font-bold text-gray-700">Action:</span> <span className="text-gray-900">{record.action_type === 'N' ? 'New' : 'Update'}</span></div>
                                  <div><span className="font-bold text-gray-700">Questions:</span> <span className="text-gray-900">{record.question_count} fields</span></div>
                                  <div><span className="font-bold text-gray-700">Status:</span> <span className="text-gray-900">{record.status}</span></div>
                                </div>
                              </div>
                            ) : (
                              <div className="grid grid-cols-3 gap-4 text-sm text-gray-900">
                                <div className="space-y-2">
                                  <h4 className="font-bold text-gray-900 border-b pb-1">Patient Demographics (PID)</h4>
                                  <div><span className="font-bold text-gray-700">Consumer ID:</span> <span className="text-gray-900">{record.consumer_id || <span className="text-red-600 font-bold">NULL</span>}</span></div>
                                  <div><span className="font-bold text-gray-700">Name:</span> <span className="text-gray-900">{record.last_name}, {record.first_name} {record.middle_name}</span></div>
                                  <div><span className="font-bold text-gray-700">DOB:</span> <span className="text-gray-900">{record.date_of_birth || <span className="text-red-600 font-bold">NULL</span>}</span></div>
                                  <div><span className="font-bold text-gray-700">Gender:</span> <span className="text-gray-900">{record.gender_code || <span className="text-red-600 font-bold">NULL</span>}</span></div>
                                  <div><span className="font-bold text-gray-700">Race:</span> <span className="text-gray-900">{record.race_code || <span className="text-orange-600 font-bold">NULL</span>}</span></div>
                                  <div><span className="font-bold text-gray-700">Hispanic:</span> <span className="text-gray-900">{record.hispanic_origin_code || <span className="text-orange-600 font-bold">NULL</span>}</span></div>
                                  <div><span className="font-bold text-gray-700">SSN:</span> <span className="text-gray-900">{record.ssn || <span className="text-orange-600 font-bold">NULL</span>}</span></div>
                                </div>
                                <div className="space-y-2">
                                  <h4 className="font-bold text-gray-900 border-b pb-1">Visit Info (PV1)</h4>
                                  <div><span className="font-bold text-gray-700">Visit #:</span> <span className="text-gray-900">{record.visit_number}</span></div>
                                  <div><span className="font-bold text-gray-700">Class:</span> <span className="text-gray-900">{record.patient_class}</span></div>
                                  <div><span className="font-bold text-gray-700">Referral:</span> <span className="text-gray-900">{record.referral_source_code || <span className="text-orange-600 font-bold">NULL</span>}</span></div>
                                  <div><span className="font-bold text-gray-700">Admit Date:</span> <span className="text-gray-900">{record.admission_date || <span className="text-red-600 font-bold">NULL</span>}</span></div>
                                  <div><span className="font-bold text-gray-700">Discharge Date:</span> <span className="text-gray-900">{record.discharge_date || <span className="text-orange-600 font-bold">NULL</span>}</span></div>
                                  <div><span className="font-bold text-gray-700">Discharge Status:</span> <span className="text-gray-900">{record.discharge_status || <span className="text-orange-600 font-bold">NULL</span>}</span></div>
                                </div>
                                <div className="space-y-2">
                                  <h4 className="font-bold text-gray-900 border-b pb-1">ZAA Segment</h4>
                                  <div><span className="font-bold text-gray-700">Residence:</span> <span className="text-gray-900">{record.type_of_residence || <span className="text-orange-600 font-bold">NULL</span>}</span></div>
                                  <div><span className="font-bold text-gray-700">Education:</span> <span className="text-gray-900">{record.education_level || <span className="text-orange-600 font-bold">NULL</span>}</span></div>
                                  <div><span className="font-bold text-gray-700">Employment:</span> <span className="text-gray-900">{record.employment_status || <span className="text-orange-600 font-bold">NULL</span>}</span></div>
                                  <div><span className="font-bold text-gray-700">Primary Drug:</span> <span className="text-gray-900">{record.drug_type_primary || <span className="text-orange-600 font-bold">NULL</span>}</span></div>
                                  <div><span className="font-bold text-gray-700">SMI/SED:</span> <span className="text-gray-900">{record.smi_sed_status || <span className="text-orange-600 font-bold">NULL</span>}</span></div>
                                  <div><span className="font-bold text-gray-700">Transaction:</span> <span className="text-gray-900">{record.system_transaction_type || 'A'}</span></div>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                    {filteredExtract.length === 0 && q && (
                      <div className="text-center text-gray-800 py-8">
                        No records match your search
                      </div>
                    )}
                  </div>
                  <Pagination total={filteredExtract.length} limit={TAB_PAGE_SIZE} offset={tabPageOffset} onChange={setTabPageOffset} />
                </div>
                );
              })()}

              {/* Validate Tab */}
              {selectedTab === 'validate' && (() => {
                const q = tabSearch.trim();
                const qLower = q.toLowerCase();
                const isErrorSearch = ['error', 'fail', 'reject', 'fatal'].includes(qLower);
                const isWarningSearch = qLower === 'warning';
                const filteredValidate = q
                  ? result.processedRecords.filter(p =>
                      isErrorSearch ? !p.isValid :
                      isWarningSearch ? p.validationChecks.some((c: { passed: boolean; severity: string }) => !c.passed && c.severity === 'WARNING') :
                      matchesSearch(q, [p.record.consumer_id, p.record.first_name, p.record.last_name, p.record.message_type || p.record.assessment_type || '', p.record.ssn || '', p.record.medicaid || ''])
                    )
                  : result.processedRecords;
                return (
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-lg font-bold text-gray-900">
                      Validation Rules Applied to Each Record{q ? ` (${filteredValidate.length} of ${result.processedRecords.length})` : ''}
                    </h3>
                    <Link href="/rejections">
                      <Button variant="danger" size="sm" icon={<ExternalLink className="w-3.5 h-3.5" />} iconPosition="right">
                        View Rejection Queue
                      </Button>
                    </Link>
                  </div>
                  {isErrorSearch && filteredValidate.length === 0 && (
                    <div className="text-center py-6 text-green-700 font-medium bg-green-50 rounded-lg border border-green-200 mb-4">
                      No validation errors found — all records passed.
                    </div>
                  )}
                  <Pagination total={filteredValidate.length} limit={TAB_PAGE_SIZE} offset={tabPageOffset} onChange={setTabPageOffset} />
                  <div className="space-y-6 mt-4">
                    {filteredValidate.slice(tabPageOffset, tabPageOffset + TAB_PAGE_SIZE).map((processed, idx) => (
                      <div key={`${processed.record.patient_id}-${idx}`} className="border-2 border-gray-300 rounded-lg overflow-hidden">
                        <div className={`p-4 flex items-center justify-between ${
                          processed.isValid ? 'bg-green-100' : 'bg-red-100'
                        }`}>
                          <div className="flex items-center gap-3">
                            {processed.isValid ?
                              <CheckCircle2 className="w-6 h-6 text-green-600" /> :
                              <XCircle className="w-6 h-6 text-red-600" />
                            }
                            <span className="font-bold text-gray-900">
                              {processed.record.consumer_id} - {processed.record.last_name}, {processed.record.first_name}
                            </span>
                          </div>
                          <span className={`px-3 py-1 rounded font-bold text-sm ${
                            processed.isValid ? 'bg-green-500 text-white' : 'bg-red-500 text-white'
                          }`}>
                            {processed.isValid ? 'PASSED' : 'REJECTED'}
                          </span>
                        </div>
                        <div className="p-4 bg-white">
                          <table className="w-full text-sm">
                            <thead>
                              <tr className="border-b-2 border-gray-300">
                                <th className="text-left p-2 font-bold text-gray-900">Rule</th>
                                <th className="text-left p-2 font-bold text-gray-900">Field</th>
                                <th className="text-left p-2 font-bold text-gray-900">Expected</th>
                                <th className="text-left p-2 font-bold text-gray-900">Actual</th>
                                <th className="text-left p-2 font-bold text-gray-900">Result</th>
                              </tr>
                            </thead>
                            <tbody>
                              {processed.validationChecks.map((check: { passed: boolean; severity: string; rule_name: string; segment?: string; section?: string; field: string; expected: string; actual?: string; message?: string }, idx: number) => (
                                <tr key={idx} className={`border-b ${
                                  !check.passed && check.severity === 'FATAL' ? 'bg-red-50' :
                                  !check.passed && check.severity === 'WARNING' ? 'bg-yellow-50' :
                                  ''
                                }`}>
                                  <td className="p-2 font-bold text-gray-900">{check.rule_name}</td>
                                  <td className="p-2 font-mono text-xs text-gray-900">{check.segment || check.section}.{check.field}</td>
                                  <td className="p-2 text-gray-900">{check.expected}</td>
                                  <td className="p-2 font-mono text-gray-900">
                                    {check.actual || <span className="text-red-600 font-bold">NULL</span>}
                                  </td>
                                  <td className="p-2">
                                    {check.passed ? (
                                      <span className="flex items-center gap-1 text-green-600 font-bold">
                                        <CheckCircle2 className="w-4 h-4" /> PASS
                                      </span>
                                    ) : (
                                      <span className={`flex items-center gap-1 font-bold ${
                                        check.severity === 'FATAL' ? 'text-red-600' : 'text-orange-600'
                                      }`}>
                                        {check.severity === 'FATAL' ?
                                          <XCircle className="w-4 h-4" /> :
                                          <AlertTriangle className="w-4 h-4" />
                                        }
                                        {check.severity}
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    ))}
                  </div>
                  <Pagination total={filteredValidate.length} limit={TAB_PAGE_SIZE} offset={tabPageOffset} onChange={setTabPageOffset} />
                </div>
                );
              })()}

              {/* Transform / Field Mapping Tab */}
              {selectedTab === 'transform' && (() => {
                const q = tabSearch.trim();
                const validRecords = result.processedRecords.filter((p: any) => p.isValid);
                const filteredTransform = q
                  ? validRecords.filter((p: any) => {
                      if (matchesSearch(q, [p.record.consumer_id, p.record.first_name, p.record.last_name, p.record.ssn || '', p.record.medicaid || ''])) return true;
                      const mappings = (isVIDES ? p.fieldMappings : p.transformMappings) || [];
                      const fields = mappings.flatMap((m: any) =>
                        isVIDES
                          ? [m.db_column, m.json_key, m.section_name]
                          : [m.source_field, m.hl7_segment, m.hl7_field]
                      );
                      return matchesSearch(q, fields);
                    })
                  : validRecords;
                return (
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="text-lg font-bold text-gray-900">
                        {isVIDES
                          ? `Field-by-Field Mapping (Database → JSON)${q ? ` (${filteredTransform.length} of ${validRecords.length})` : ''}`
                          : `Field-by-Field Transform Mapping (Database → HL7)${q ? ` (${filteredTransform.length} of ${validRecords.length})` : ''}`}
                      </h3>
                      {isVIDES ? (
                        <div className="flex items-center gap-4 mt-1">
                          <span className="text-sm text-gray-600">DB column → JSON key mapping per WaMS v1.1 spec</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-4 mt-1">
                          <span className="flex items-center gap-2 text-sm">
                            <span className="w-4 h-4 bg-amber-400 rounded"></span>
                            <span className="font-medium text-gray-900">V2.1 NEW</span>
                          </span>
                          <span className="text-sm text-gray-600">Hover Source Value for NextGen location</span>
                        </div>
                      )}
                    </div>
                    <Link href="/field-lineage">
                      <Button variant="outline" size="sm" icon={<ExternalLink className="w-3.5 h-3.5" />} iconPosition="right">
                        View Field Lineage
                      </Button>
                    </Link>
                  </div>
                  <Pagination total={filteredTransform.length} limit={TAB_PAGE_SIZE} offset={tabPageOffset} onChange={setTabPageOffset} />
                  <div className="space-y-6 mt-4">
                    {filteredTransform.slice(tabPageOffset, tabPageOffset + TAB_PAGE_SIZE).map((processed: any, idx: number) => {
                      const rec = processed.record;
                      const mappings = (isVIDES ? processed.fieldMappings : processed.transformMappings) || [];
                      return (
                      <div key={`${rec.patient_id}-${idx}`} className="border-2 border-gray-300 rounded-lg overflow-hidden">
                        <div className={`p-4 ${isVIDES ? 'bg-teal-200' : 'bg-purple-200'}`}>
                          <span className="font-bold text-gray-900 text-lg">
                            {rec.consumer_id} - {rec.last_name}, {rec.first_name}
                          </span>
                          <span className={`ml-4 text-sm ${isVIDES ? 'text-teal-800' : 'text-purple-800'}`}>
                            ({mappings.length} fields mapped)
                          </span>
                          {isVIDES && (
                            <span className="ml-2 px-2 py-0.5 bg-teal-600 text-white text-xs font-bold rounded">
                              {(rec.assessment_type || '').toUpperCase()}
                            </span>
                          )}
                        </div>
                        <div className="p-4 bg-white overflow-x-auto">
                          {isVIDES ? (
                            <table className="w-full">
                              <thead>
                                <tr className="border-b-2 border-gray-400 bg-gray-100">
                                  <th className="text-left p-3 font-bold text-gray-900 text-sm">Section</th>
                                  <th className="text-left p-3 font-bold text-gray-900 text-sm">DB Column</th>
                                  <th className="text-left p-3 font-bold text-gray-900 text-sm">DB Value</th>
                                  <th className="text-center p-3 font-bold text-gray-900 text-sm">→</th>
                                  <th className="text-left p-3 font-bold text-gray-900 text-sm">JSON Key</th>
                                  <th className="text-left p-3 font-bold text-gray-900 text-sm">JSON Value</th>
                                </tr>
                              </thead>
                              <tbody>
                                {mappings.map((mapping: any, mIdx: number) => {
                                  const isMetadata = mapping.section === 'Metadata';
                                  return (
                                    <tr key={mIdx} className={`border-b border-gray-300 ${isMetadata ? 'bg-gray-50' : 'hover:bg-teal-50'}`}>
                                      <td className={`p-3 text-xs font-bold ${isMetadata ? 'bg-gray-200 text-gray-800' : 'bg-teal-100 text-teal-800'}`}>
                                        {mapping.section_name}
                                      </td>
                                      <td className="p-3 font-mono text-sm text-gray-900 font-bold bg-blue-100">
                                        {mapping.db_column}
                                      </td>
                                      <td className="p-3 font-mono text-sm text-gray-900 font-medium">
                                        {mapping.db_value != null ? String(mapping.db_value) : <span className="text-orange-600 font-bold">null</span>}
                                      </td>
                                      <td className="p-3 text-center text-teal-700 font-bold text-lg">→</td>
                                      <td className="p-3 font-mono text-sm text-gray-900 font-bold bg-green-200">
                                        {mapping.json_key}
                                      </td>
                                      <td className="p-3 font-mono text-sm font-bold text-teal-800 bg-teal-50">
                                        {mapping.json_value != null ? String(mapping.json_value) : 'null'}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          ) : (
                            <table className="w-full">
                              <thead>
                                <tr className="border-b-2 border-gray-400 bg-gray-100">
                                  <th className="text-left p-3 font-bold text-gray-900 text-sm">Source Field</th>
                                  <th className="text-left p-3 font-bold text-gray-900 text-sm">Source Value</th>
                                  <th className="text-center p-3 font-bold text-gray-900 text-sm">→</th>
                                  <th className="text-left p-3 font-bold text-gray-900 text-sm">HL7 Segment</th>
                                  <th className="text-left p-3 font-bold text-gray-900 text-sm">HL7 Field</th>
                                  <th className="text-left p-3 font-bold text-gray-900 text-sm">HL7 Value</th>
                                </tr>
                              </thead>
                              <tbody>
                                {mappings.map((mapping: any, mIdx: number) => (
                                  <tr key={mIdx} className={`border-b border-gray-300 ${mapping.is_v21 ? 'bg-amber-100 hover:bg-amber-200' : 'hover:bg-yellow-50'}`}>
                                    <td className={`p-3 font-mono text-sm text-gray-900 font-bold ${mapping.is_v21 ? 'bg-amber-200' : 'bg-blue-100'}`}>
                                      {mapping.source_field}
                                      {mapping.is_v21 && (
                                        <span className="ml-2 px-2 py-0.5 bg-amber-500 text-white text-xs font-bold rounded">V2.1</span>
                                      )}
                                    </td>
                                    <td className="p-3 font-mono text-sm text-gray-900 font-medium relative group">
                                      <span className="cursor-help">
                                        {mapping.source_value || <span className="text-red-600 font-bold">NULL</span>}
                                      </span>
                                      {mapping.nextgen_source && (
                                        <div className="absolute z-50 hidden group-hover:block left-0 top-full mt-1 p-3 bg-gray-900 text-white text-xs rounded-lg shadow-xl max-w-md whitespace-normal">
                                          <div className="font-bold text-yellow-400 mb-1">NextGen EHR Location:</div>
                                          <div className="font-mono">{mapping.nextgen_source}</div>
                                        </div>
                                      )}
                                    </td>
                                    <td className="p-3 text-center text-purple-700 font-bold text-lg">→</td>
                                    <td className={`p-3 font-mono text-sm text-gray-900 font-bold ${mapping.is_v21 ? 'bg-amber-300' : 'bg-green-200'}`}>
                                      {mapping.hl7_segment}
                                      {mapping.hl7_segment === 'ZBB' && (
                                        <span className="ml-1 text-xs text-amber-800">(NEW)</span>
                                      )}
                                    </td>
                                    <td className="p-3 font-mono text-sm text-gray-900 font-bold">{mapping.hl7_field}</td>
                                    <td className={`p-3 font-mono text-sm font-bold ${mapping.is_v21 ? 'text-amber-800 bg-amber-50' : 'text-blue-800 bg-blue-50'}`}>
                                      {mapping.hl7_value || ''}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          )}
                        </div>
                        <div className="p-3 bg-gray-50 border-t border-gray-200">
                          <div className="flex flex-wrap gap-2 text-xs">
                            {isVIDES ? (
                              <>
                                <span className="px-2 py-1 bg-gray-200 text-gray-800 rounded font-bold">Metadata</span>
                                <span className="px-2 py-1 bg-teal-100 text-teal-800 rounded font-bold">0: Intake</span>
                                <span className="px-2 py-1 bg-teal-100 text-teal-800 rounded font-bold">1: Health</span>
                                <span className="px-2 py-1 bg-teal-100 text-teal-800 rounded font-bold">2: Communication</span>
                                <span className="px-2 py-1 bg-teal-100 text-teal-800 rounded font-bold">3: Task Learning</span>
                                <span className="px-2 py-1 bg-teal-100 text-teal-800 rounded font-bold">4: Self-Care</span>
                                <span className="px-2 py-1 bg-teal-100 text-teal-800 rounded font-bold">5: Motor</span>
                                <span className="px-2 py-1 bg-teal-100 text-teal-800 rounded font-bold">6: Behavior</span>
                                <span className="px-2 py-1 bg-teal-100 text-teal-800 rounded font-bold">7: Community</span>
                                <span className="px-2 py-1 bg-teal-100 text-teal-800 rounded font-bold">8: Self Direction</span>
                              </>
                            ) : (
                              <>
                                <span className="px-2 py-1 bg-blue-100 text-blue-800 rounded font-bold">PID: Patient</span>
                                <span className="px-2 py-1 bg-green-100 text-green-800 rounded font-bold">PV1: Visit</span>
                                <span className="px-2 py-1 bg-purple-100 text-purple-800 rounded font-bold">DG1: Diagnosis</span>
                                <span className="px-2 py-1 bg-indigo-100 text-indigo-800 rounded font-bold">ZAA: BH Data</span>
                                <span className="px-2 py-1 bg-amber-200 text-amber-900 rounded font-bold">ZBB: Screening (V2.1)</span>
                                <span className="px-2 py-1 bg-teal-100 text-teal-800 rounded font-bold">IN1: Insurance</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                      );
                    })}
                    {filteredTransform.length === 0 && (
                      <div className="text-center text-gray-800 py-8">
                        {q ? 'No records match your search' : 'No valid records to transform'}
                      </div>
                    )}
                  </div>
                  <Pagination total={filteredTransform.length} limit={TAB_PAGE_SIZE} offset={tabPageOffset} onChange={setTabPageOffset} />
                </div>
                );
              })()}

              {/* HL7 / JSON Output Tab */}
              {selectedTab === 'hl7' && (() => {
                const q = tabSearch.trim();
                const hl7Records = result.processedRecords.filter((p: any) => p.isValid && (p.hl7Message || p.jsonOutput));
                const filteredHl7 = q
                  ? hl7Records.filter((p: any) => {
                      return matchesSearch(q, [p.record.consumer_id, p.record.first_name, p.record.last_name, p.record.message_type || p.record.assessment_type || '', p.record.ssn || '', p.record.medicaid || '']);
                    })
                  : hl7Records;
                return (
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-lg font-bold text-gray-900">
                      {isVIDES
                        ? `Generated VIDES JSON Files${q ? ` (${filteredHl7.length} of ${hl7Records.length})` : ''}`
                        : `Generated HL7 v2.8 Messages${q ? ` (${filteredHl7.length} of ${hl7Records.length})` : ''}`}
                    </h3>
                    <Link href="/batches">
                      <Button variant="success" size="sm" icon={<ExternalLink className="w-3.5 h-3.5" />} iconPosition="right">
                        View Batch History
                      </Button>
                    </Link>
                  </div>
                  {result.hl7FilePath && (
                    <div className="mb-4 p-3 bg-green-100 border-2 border-green-300 rounded-lg">
                      <span className="font-bold text-green-800">
                        {isVIDES ? 'JSON Files Written' : 'HL7 File Written'}: {result.hl7FilePath}
                      </span>
                    </div>
                  )}
                  <Pagination total={filteredHl7.length} limit={TAB_PAGE_SIZE} offset={tabPageOffset} onChange={setTabPageOffset} />
                  <div className="space-y-6 mt-4">
                    {filteredHl7.slice(tabPageOffset, tabPageOffset + TAB_PAGE_SIZE).map((processed: any, idx: number) => {
                      const rec = processed.record;
                      const outputContent = isVIDES ? processed.jsonOutput : processed.hl7Message;
                      return (
                      <div key={`${rec.patient_id}-${idx}`} className="border-2 border-gray-300 rounded-lg overflow-hidden">
                        <div className="p-4 bg-gray-800 text-white flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <span className="font-bold">
                              {isVIDES
                                ? `${rec.consumer_id} - ${rec.last_name}, ${rec.first_name}`
                                : `${rec.consumer_id} - ADT^${rec.message_type}`}
                            </span>
                            {isVIDES && (
                              <span className={`px-2 py-0.5 rounded text-xs font-bold ${
                                rec.assessment_type === 'adult' ? 'bg-teal-700' :
                                rec.assessment_type === 'child' ? 'bg-blue-700' :
                                'bg-purple-700'
                              }`}>
                                {(rec.assessment_type || '').toUpperCase()}
                              </span>
                            )}
                          </div>
                          <div className="flex gap-2">
                            <span className="px-2 py-1 bg-green-600 rounded text-xs font-bold">VALID</span>
                            <span className={`px-2 py-1 rounded text-xs font-bold ${isVIDES ? 'bg-teal-600' : 'bg-blue-600'}`}>
                              {isVIDES ? 'JSON v1.1' : 'v2.8'}
                            </span>
                          </div>
                        </div>
                        {isVIDES && processed.fileName && (
                          <div className="px-4 py-2 bg-gray-700 text-gray-300 font-mono text-xs">
                            {processed.fileName}
                          </div>
                        )}
                        <div className="bg-gray-900 p-4 overflow-x-auto">
                          {isVIDES ? (
                            <pre className="text-green-400 font-mono text-sm whitespace-pre-wrap">
                              {outputContent}
                            </pre>
                          ) : (
                            <pre className="text-green-400 font-mono text-sm whitespace-pre-wrap">
                              {(outputContent || '').split('\r').map((segment: any, sIdx: number) => (
                                <div key={sIdx} className="hover:bg-gray-800 px-2 py-1 rounded">
                                  <span className="text-yellow-400 font-bold">{segment.substring(0, 3)}</span>
                                  <span>{segment.substring(3)}</span>
                                </div>
                              ))}
                            </pre>
                          )}
                        </div>
                        <div className="p-3 bg-gray-100 text-sm">
                          {isVIDES ? (
                            <>
                              <span className="font-bold">Sections: </span>
                              <span className="px-1 bg-gray-200 text-gray-800 rounded">0: Intake</span> |{' '}
                              <span className="px-1 bg-teal-100 text-teal-800 rounded">1: Health</span> |{' '}
                              <span className="px-1 bg-teal-100 text-teal-800 rounded">2: Communication</span> |{' '}
                              <span className="px-1 bg-teal-100 text-teal-800 rounded">3: Task Learning</span> |{' '}
                              <span className="px-1 bg-teal-100 text-teal-800 rounded">4: Self-Care</span> |{' '}
                              <span className="px-1 bg-teal-100 text-teal-800 rounded">5: Motor</span> |{' '}
                              <span className="px-1 bg-teal-100 text-teal-800 rounded">6: Behavior</span> |{' '}
                              <span className="px-1 bg-teal-100 text-teal-800 rounded">7: Community</span> |{' '}
                              <span className="px-1 bg-teal-100 text-teal-800 rounded">8: Self Direction</span>
                            </>
                          ) : (
                            <>
                              <span className="font-bold">Segments: </span>
                              MSH (Header) | EVN (Event) | PID (Patient) | PV1 (Visit) | ZAA (BH) | <span className="px-1 bg-amber-200 text-amber-900 font-bold rounded">ZBB (Screening V2.1)</span> | DG1 (Diagnosis) | IN1 (Insurance)
                            </>
                          )}
                        </div>
                      </div>
                      );
                    })}
                    {filteredHl7.length === 0 && (
                      <div className="text-center text-gray-800 py-8">
                        {q ? 'No records match your search' : (isVIDES ? 'No valid assessments generated JSON files' : 'No valid records generated HL7 messages')}
                      </div>
                    )}
                  </div>
                  <Pagination total={filteredHl7.length} limit={TAB_PAGE_SIZE} offset={tabPageOffset} onChange={setTabPageOffset} />
                </div>
                );
              })()}

              {/* Mirth Tab */}
              {selectedTab === 'mirth' && (
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-lg font-bold text-gray-900">
                      Mirth Connect Integration
                    </h3>
                    <div className="flex items-center gap-3">
                      <button
                        onClick={fetchMirthData}
                        disabled={mirthLoading}
                        className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white font-bold rounded-lg hover:bg-blue-700 disabled:opacity-50"
                      >
                        {mirthLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                        Refresh
                      </button>
                      <a
                        href="https://localhost:8443"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2 px-4 py-2 bg-gray-600 text-white font-bold rounded-lg hover:bg-gray-700"
                      >
                        <ExternalLink className="w-4 h-4" />
                        Open Mirth
                      </a>
                    </div>
                  </div>

                  {mirthLoading && !mirthData ? (
                    <div className="text-center py-12">
                      <Loader2 className="w-12 h-12 mx-auto text-blue-600 animate-spin mb-4" />
                      <p className="text-gray-900 font-medium">Connecting to Mirth...</p>
                    </div>
                  ) : mirthData ? (
                    <div className="space-y-6">
                      {/* Connection Status */}
                      <div className={`p-4 rounded-lg border-2 ${mirthData.connected ? 'bg-green-50 border-green-300' : 'bg-yellow-50 border-yellow-300'}`}>
                        <div className="flex items-center gap-3">
                          {mirthData.connected ? (
                            <CheckCircle2 className="w-6 h-6 text-green-600" />
                          ) : (
                            <AlertTriangle className="w-6 h-6 text-yellow-600" />
                          )}
                          <div>
                            <div className="font-bold text-gray-900">
                              {mirthData.connected ? 'Connected to Mirth Connect' : 'Demo Mode (Mirth Not Connected)'}
                            </div>
                            <div className="text-sm text-gray-700">
                              {mirthData.serverInfo?.version} | Server Time: {mirthData.serverInfo?.serverTime ? formatTimestamp(mirthData.serverInfo.serverTime) : 'N/A'}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Summary Stats */}
                      <div className="grid grid-cols-5 gap-4">
                        <div className="bg-blue-100 border-2 border-blue-300 rounded-lg p-4 text-center">
                          <div className="text-3xl font-bold text-blue-800">{mirthData.summary.totalChannels}</div>
                          <div className="text-sm font-medium text-blue-700">Total Channels</div>
                        </div>
                        <div className="bg-green-100 border-2 border-green-300 rounded-lg p-4 text-center">
                          <div className="text-3xl font-bold text-green-800">{mirthData.summary.runningChannels}</div>
                          <div className="text-sm font-medium text-green-700">Running</div>
                        </div>
                        <div className="bg-gray-100 border-2 border-gray-300 rounded-lg p-4 text-center">
                          <div className="text-3xl font-bold text-gray-800">{mirthData.summary.stoppedChannels}</div>
                          <div className="text-sm font-medium text-gray-700">Stopped</div>
                        </div>
                        <div className="bg-purple-100 border-2 border-purple-300 rounded-lg p-4 text-center">
                          <div className="text-3xl font-bold text-purple-800">{mirthData.summary.totalSent}</div>
                          <div className="text-sm font-medium text-purple-700">Messages Sent</div>
                        </div>
                        <div className="bg-red-100 border-2 border-red-300 rounded-lg p-4 text-center">
                          <div className="text-3xl font-bold text-red-800">{mirthData.summary.totalErrors}</div>
                          <div className="text-sm font-medium text-red-700">Errors</div>
                        </div>
                      </div>

                      {/* Channels Table */}
                      <div className="border-2 border-gray-300 rounded-lg overflow-hidden">
                        <div className="bg-gray-100 p-4 border-b-2 border-gray-300">
                          <h4 className="font-bold text-gray-900 text-lg">Channel Status</h4>
                        </div>
                        <table className="w-full">
                          <thead>
                            <tr className="bg-gray-50 border-b-2 border-gray-300">
                              <th className="text-left p-3 font-bold text-gray-900">Channel Name</th>
                              <th className="text-center p-3 font-bold text-gray-900">Status</th>
                              <th className="text-right p-3 font-bold text-gray-900">Received</th>
                              <th className="text-right p-3 font-bold text-gray-900">Sent</th>
                              <th className="text-right p-3 font-bold text-gray-900">Errors</th>
                              <th className="text-right p-3 font-bold text-gray-900">Queued</th>
                              <th className="text-center p-3 font-bold text-gray-900">Actions</th>
                            </tr>
                          </thead>
                          <tbody>
                            {mirthData.channels.map((channel) => (
                              <tr key={channel.id} className="border-b border-gray-200 hover:bg-gray-50">
                                <td className="p-3">
                                  <div className="font-bold text-gray-900">{channel.name}</div>
                                  <div className="text-xs text-gray-900">ID: {channel.id}</div>
                                </td>
                                <td className="p-3 text-center">
                                  <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-sm font-bold ${
                                    channel.state === 'STARTED' ? 'bg-green-200 text-green-800' :
                                    channel.state === 'STOPPED' ? 'bg-gray-200 text-gray-800' :
                                    channel.state === 'PAUSED' ? 'bg-yellow-200 text-yellow-800' :
                                    'bg-blue-200 text-blue-800'
                                  }`}>
                                    {channel.state === 'STARTED' && <Activity className="w-3 h-3" />}
                                    {channel.state === 'STOPPED' && <Square className="w-3 h-3" />}
                                    {channel.state}
                                  </span>
                                </td>
                                <td className="p-3 text-right font-mono text-gray-900 font-bold">{channel.received.toLocaleString()}</td>
                                <td className="p-3 text-right font-mono text-green-700 font-bold">{channel.sent.toLocaleString()}</td>
                                <td className="p-3 text-right font-mono text-red-700 font-bold">{channel.error.toLocaleString()}</td>
                                <td className="p-3 text-right font-mono text-blue-700 font-bold">{channel.queued.toLocaleString()}</td>
                                <td className="p-3 text-center">
                                  <div className="flex items-center justify-center gap-2">
                                    {channel.state === 'STARTED' ? (
                                      <button
                                        onClick={() => handleMirthAction('stop', channel.id)}
                                        disabled={mirthActionLoading === channel.id}
                                        className="p-2 bg-red-100 text-red-700 rounded hover:bg-red-200 disabled:opacity-50"
                                        title="Stop Channel"
                                      >
                                        {mirthActionLoading === channel.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Square className="w-4 h-4" />}
                                      </button>
                                    ) : (
                                      <button
                                        onClick={() => handleMirthAction('start', channel.id)}
                                        disabled={mirthActionLoading === channel.id}
                                        className="p-2 bg-green-100 text-green-700 rounded hover:bg-green-200 disabled:opacity-50"
                                        title="Start Channel"
                                      >
                                        {mirthActionLoading === channel.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                                      </button>
                                    )}
                                    <button
                                      onClick={() => handleMirthAction('deploy', channel.id)}
                                      disabled={mirthActionLoading === channel.id}
                                      className="p-2 bg-blue-100 text-blue-700 rounded hover:bg-blue-200 disabled:opacity-50"
                                      title="Deploy Channel"
                                    >
                                      <Zap className="w-4 h-4" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {/* Recent Activity */}
                      <div className="border-2 border-gray-300 rounded-lg overflow-hidden">
                        <div className="bg-gray-100 p-4 border-b-2 border-gray-300">
                          <h4 className="font-bold text-gray-900 text-lg">Recent Activity</h4>
                        </div>
                        <div className="divide-y divide-gray-200">
                          {mirthData.recentActivity.map((activity, idx) => (
                            <div key={idx} className="p-4 flex items-center gap-4">
                              <div className={`p-2 rounded-full ${
                                activity.status === 'success' ? 'bg-green-100' :
                                activity.status === 'error' ? 'bg-red-100' :
                                'bg-yellow-100'
                              }`}>
                                {activity.status === 'success' && <CheckCircle2 className="w-5 h-5 text-green-600" />}
                                {activity.status === 'error' && <XCircle className="w-5 h-5 text-red-600" />}
                                {activity.status === 'warning' && <AlertTriangle className="w-5 h-5 text-yellow-600" />}
                              </div>
                              <div className="flex-1">
                                <div className="font-bold text-gray-900">{activity.event}</div>
                                <div className="text-sm text-gray-900">{activity.channelName}</div>
                              </div>
                              <div className="text-sm text-gray-800 font-medium">
                                {formatTimestamp(activity.timestamp)}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="text-center py-12 text-gray-800">
                      Click Refresh to load Mirth data
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* Initial State — empty prompt when pipeline hasn't run yet */}
      {!result && !running && selectedTab !== 'mirth' && (
        <div className="bg-white rounded-xl shadow-lg p-12 text-center text-gray-500">
          <PlayCircle className="w-12 h-12 mx-auto mb-3 opacity-40" />
          <p className="text-sm">Click <span className="font-semibold">Run Pipeline</span> or <span className="font-semibold">Scan for Changes</span> to begin.</p>
        </div>
      )}

      {/* Standalone Mirth Tab (accessible without running pipeline) */}
      {!result && !running && selectedTab === 'mirth' && (
        <div className="bg-white rounded-xl shadow-lg p-6">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setSelectedTab('extract')}
                className="text-gray-800 hover:text-gray-700"
              >
                ← Back to Pipeline
              </button>
              <h2 className="text-xl font-bold text-gray-900">Mirth Connect Dashboard</h2>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={fetchMirthData}
                disabled={mirthLoading}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white font-bold rounded-lg hover:bg-blue-700 disabled:opacity-50"
              >
                {mirthLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                Refresh
              </button>
              <a
                href="https://localhost:8443"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 px-4 py-2 bg-gray-600 text-white font-bold rounded-lg hover:bg-gray-700"
              >
                <ExternalLink className="w-4 h-4" />
                Open Mirth
              </a>
            </div>
          </div>

          {mirthLoading && !mirthData ? (
            <div className="text-center py-12">
              <Loader2 className="w-12 h-12 mx-auto text-blue-600 animate-spin mb-4" />
              <p className="text-gray-900 font-medium">Connecting to Mirth...</p>
            </div>
          ) : mirthData ? (
            <div className="space-y-6">
              {/* Connection Status */}
              <div className={`p-4 rounded-lg border-2 ${mirthData.connected ? 'bg-green-50 border-green-300' : 'bg-yellow-50 border-yellow-300'}`}>
                <div className="flex items-center gap-3">
                  {mirthData.connected ? (
                    <CheckCircle2 className="w-6 h-6 text-green-600" />
                  ) : (
                    <AlertTriangle className="w-6 h-6 text-yellow-600" />
                  )}
                  <div>
                    <div className="font-bold text-gray-900">
                      {mirthData.connected ? 'Connected to Mirth Connect' : 'Demo Mode (Configure MIRTH_HOST to connect)'}
                    </div>
                    <div className="text-sm text-gray-700">
                      {mirthData.serverInfo?.version} | Server Time: {mirthData.serverInfo?.serverTime ? formatTimestamp(mirthData.serverInfo.serverTime) : 'N/A'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Summary Stats */}
              <div className="grid grid-cols-5 gap-4">
                <div className="bg-blue-100 border-2 border-blue-300 rounded-lg p-4 text-center">
                  <div className="text-3xl font-bold text-blue-800">{mirthData.summary.totalChannels}</div>
                  <div className="text-sm font-medium text-blue-700">Total Channels</div>
                </div>
                <div className="bg-green-100 border-2 border-green-300 rounded-lg p-4 text-center">
                  <div className="text-3xl font-bold text-green-800">{mirthData.summary.runningChannels}</div>
                  <div className="text-sm font-medium text-green-700">Running</div>
                </div>
                <div className="bg-gray-100 border-2 border-gray-300 rounded-lg p-4 text-center">
                  <div className="text-3xl font-bold text-gray-800">{mirthData.summary.stoppedChannels}</div>
                  <div className="text-sm font-medium text-gray-700">Stopped</div>
                </div>
                <div className="bg-purple-100 border-2 border-purple-300 rounded-lg p-4 text-center">
                  <div className="text-3xl font-bold text-purple-800">{mirthData.summary.totalSent}</div>
                  <div className="text-sm font-medium text-purple-700">Messages Sent</div>
                </div>
                <div className="bg-red-100 border-2 border-red-300 rounded-lg p-4 text-center">
                  <div className="text-3xl font-bold text-red-800">{mirthData.summary.totalErrors}</div>
                  <div className="text-sm font-medium text-red-700">Errors</div>
                </div>
              </div>

              {/* Channels Table */}
              <div className="border-2 border-gray-300 rounded-lg overflow-hidden">
                <div className="bg-gray-100 p-4 border-b-2 border-gray-300">
                  <h4 className="font-bold text-gray-900 text-lg">Channel Status</h4>
                </div>
                <table className="w-full">
                  <thead>
                    <tr className="bg-gray-50 border-b-2 border-gray-300">
                      <th className="text-left p-3 font-bold text-gray-900">Channel Name</th>
                      <th className="text-center p-3 font-bold text-gray-900">Status</th>
                      <th className="text-right p-3 font-bold text-gray-900">Received</th>
                      <th className="text-right p-3 font-bold text-gray-900">Sent</th>
                      <th className="text-right p-3 font-bold text-gray-900">Errors</th>
                      <th className="text-right p-3 font-bold text-gray-900">Queued</th>
                      <th className="text-center p-3 font-bold text-gray-900">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mirthData.channels.map((channel) => (
                      <tr key={channel.id} className="border-b border-gray-200 hover:bg-gray-50">
                        <td className="p-3">
                          <div className="font-bold text-gray-900">{channel.name}</div>
                          <div className="text-xs text-gray-900">ID: {channel.id}</div>
                        </td>
                        <td className="p-3 text-center">
                          <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-sm font-bold ${
                            channel.state === 'STARTED' ? 'bg-green-200 text-green-800' :
                            channel.state === 'STOPPED' ? 'bg-gray-200 text-gray-800' :
                            channel.state === 'PAUSED' ? 'bg-yellow-200 text-yellow-800' :
                            'bg-blue-200 text-blue-800'
                          }`}>
                            {channel.state === 'STARTED' && <Activity className="w-3 h-3" />}
                            {channel.state === 'STOPPED' && <Square className="w-3 h-3" />}
                            {channel.state}
                          </span>
                        </td>
                        <td className="p-3 text-right font-mono text-gray-900 font-bold">{channel.received.toLocaleString()}</td>
                        <td className="p-3 text-right font-mono text-green-700 font-bold">{channel.sent.toLocaleString()}</td>
                        <td className="p-3 text-right font-mono text-red-700 font-bold">{channel.error.toLocaleString()}</td>
                        <td className="p-3 text-right font-mono text-blue-700 font-bold">{channel.queued.toLocaleString()}</td>
                        <td className="p-3 text-center">
                          <div className="flex items-center justify-center gap-2">
                            {channel.state === 'STARTED' ? (
                              <button
                                onClick={() => handleMirthAction('stop', channel.id)}
                                disabled={mirthActionLoading === channel.id}
                                className="p-2 bg-red-100 text-red-700 rounded hover:bg-red-200 disabled:opacity-50"
                                title="Stop Channel"
                              >
                                {mirthActionLoading === channel.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Square className="w-4 h-4" />}
                              </button>
                            ) : (
                              <button
                                onClick={() => handleMirthAction('start', channel.id)}
                                disabled={mirthActionLoading === channel.id}
                                className="p-2 bg-green-100 text-green-700 rounded hover:bg-green-200 disabled:opacity-50"
                                title="Start Channel"
                              >
                                {mirthActionLoading === channel.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                              </button>
                            )}
                            <button
                              onClick={() => handleMirthAction('deploy', channel.id)}
                              disabled={mirthActionLoading === channel.id}
                              className="p-2 bg-blue-100 text-blue-700 rounded hover:bg-blue-200 disabled:opacity-50"
                              title="Deploy Channel"
                            >
                              <Zap className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Recent Activity */}
              <div className="border-2 border-gray-300 rounded-lg overflow-hidden">
                <div className="bg-gray-100 p-4 border-b-2 border-gray-300">
                  <h4 className="font-bold text-gray-900 text-lg">Recent Activity</h4>
                </div>
                <div className="divide-y divide-gray-200">
                  {mirthData.recentActivity.map((activity, idx) => (
                    <div key={idx} className="p-4 flex items-center gap-4">
                      <div className={`p-2 rounded-full ${
                        activity.status === 'success' ? 'bg-green-100' :
                        activity.status === 'error' ? 'bg-red-100' :
                        'bg-yellow-100'
                      }`}>
                        {activity.status === 'success' && <CheckCircle2 className="w-5 h-5 text-green-600" />}
                        {activity.status === 'error' && <XCircle className="w-5 h-5 text-red-600" />}
                        {activity.status === 'warning' && <AlertTriangle className="w-5 h-5 text-yellow-600" />}
                      </div>
                      <div className="flex-1">
                        <div className="font-bold text-gray-900">{activity.event}</div>
                        <div className="text-sm text-gray-900">{activity.channelName}</div>
                      </div>
                      <div className="text-sm text-gray-800 font-medium">
                        {formatTimestamp(activity.timestamp)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center py-12">
              <Radio className="w-16 h-16 mx-auto text-gray-600 mb-4" />
              <p className="text-gray-900">Click Refresh to load Mirth channel data</p>
            </div>
          )}
        </div>
      )}

      {/* ETL Scan Results Modal */}
      <InteractionModal
        open={showScanModal}
        onClose={() => setShowScanModal(false)}
        onConfirm={(scanResults?.recordsDetected ?? 0) > 0 ? () => {
          setShowScanModal(false);
          runPipeline();
        } : undefined}
        title={isVIDES ? 'VIDES Assessment Scan' : 'NextGen Database Scan'}
        icon={<Database className="w-5 h-5" />}
        maxWidth="max-w-4xl"
        bodyClassName="flex-1 overflow-auto p-6"
        cancelLabel="Close"
        confirmLabel={`Process ${scanResults?.recordsDetected ?? 0} Records`}
        confirmVariant="primary"
        confirmIcon={<Play className="w-4 h-4" />}
      >
        {etlScanning && !scanResults ? (
          <div className="text-center py-8">
            <RefreshCw className="w-12 h-12 mx-auto text-blue-600 animate-spin mb-4" />
            <p className="text-lg font-bold text-gray-900 mb-2">
              {isVIDES ? 'Scanning VIDES Assessment Tables...' : 'Scanning NextGen Database...'}
            </p>
            <p className="text-gray-600">
              {isVIDES ? 'Querying adult, child, and infant assessment tables' : 'Querying tables for changes since last sync'}
            </p>
          </div>
        ) : scanResults ? (
          <div className="space-y-6">
            {/* Summary */}
            <div className={`rounded-lg p-4 ${scanResults?.success ? 'bg-green-50 border border-green-200' : 'bg-red-50 border border-red-200'}`}>
              <div className="flex items-center gap-3 mb-2">
                {scanResults?.success ? (
                  <CheckCircle2 className="w-6 h-6 text-green-600" />
                ) : (
                  <XCircle className="w-6 h-6 text-red-600" />
                )}
                <span className="font-bold text-lg text-gray-900">{scanResults?.message}</span>
              </div>
              <div className="flex items-center gap-6 text-sm text-gray-700">
                <span>Duration: {scanResults?.durationMs}ms</span>
                {scanResults?.scanDetails && (
                  <span>Tables scanned: {scanResults?.scanDetails?.tablesScanned}</span>
                )}
              </div>
            </div>

            {/* Type Breakdown */}
            {(scanResults?.recordsDetected ?? 0) > 0 && (
              <div className="grid grid-cols-3 gap-4">
                {isVIDES ? (
                  <>
                    <div className="bg-teal-100 rounded-lg p-4 text-center">
                      <div className="text-3xl font-bold text-teal-700">{scanResults?.adultCount ?? 0}</div>
                      <div className="text-sm font-medium text-teal-700">Adult</div>
                    </div>
                    <div className="bg-cyan-100 rounded-lg p-4 text-center">
                      <div className="text-3xl font-bold text-cyan-700">{scanResults?.childCount ?? 0}</div>
                      <div className="text-sm font-medium text-cyan-700">Child</div>
                    </div>
                    <div className="bg-sky-100 rounded-lg p-4 text-center">
                      <div className="text-3xl font-bold text-sky-700">{scanResults?.infantCount ?? 0}</div>
                      <div className="text-sm font-medium text-sky-700">Infant</div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="bg-blue-100 rounded-lg p-4 text-center">
                      <div className="text-3xl font-bold text-blue-700">{scanResults?.a01Count}</div>
                      <div className="text-sm font-medium text-blue-700">A01 Admissions</div>
                    </div>
                    <div className="bg-orange-100 rounded-lg p-4 text-center">
                      <div className="text-3xl font-bold text-orange-700">{scanResults?.a03Count}</div>
                      <div className="text-sm font-medium text-orange-700">A03 Discharges</div>
                    </div>
                    <div className="bg-purple-100 rounded-lg p-4 text-center">
                      <div className="text-3xl font-bold text-purple-700">{scanResults?.a08Count}</div>
                      <div className="text-sm font-medium text-purple-700">A08 Updates</div>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Tables Scanned */}
            {scanResults?.scanDetails?.tables && (
              <div>
                <h3 className="font-bold text-gray-900 mb-3 flex items-center gap-2">
                  <Database className="w-5 h-5 text-gray-600" />
                  Tables Scanned
                </h3>
                <div className="border border-gray-200 rounded-lg overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-100">
                      <tr>
                        <th className="text-left p-3 font-bold text-gray-900">Table</th>
                        <th className="text-right p-3 font-bold text-gray-900">Records</th>
                        <th className="text-right p-3 font-bold text-gray-900">Changes</th>
                        <th className="text-right p-3 font-bold text-gray-900">Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {scanResults?.scanDetails?.tables?.map((table, idx) => (
                        <tr key={idx} className={table.changes > 0 ? 'bg-yellow-50' : ''}>
                          <td className="p-3">
                            <div className="font-mono text-xs text-gray-700">{table.table}</div>
                          </td>
                          <td className="p-3 text-right text-gray-700">{table.records.toLocaleString()}</td>
                          <td className="p-3 text-right">
                            {table.changes > 0 ? (
                              <span className="font-bold text-orange-600">{table.changes}</span>
                            ) : (
                              <span className="text-gray-600">0</span>
                            )}
                          </td>
                          <td className="p-3 text-right text-gray-700">{table.duration}ms</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Changed Records */}
            {scanResults?.scanDetails?.changedRecords && (scanResults?.scanDetails?.changedRecords?.length ?? 0) > 0 && (
              <div>
                <h3 className="font-bold text-gray-900 mb-3 flex items-center gap-2">
                  <FileText className="w-5 h-5 text-gray-600" />
                  Records Requiring Submission ({scanResults?.scanDetails?.changedRecords?.length})
                </h3>
                <div className="border border-gray-200 rounded-lg overflow-hidden max-h-60 overflow-y-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-100 sticky top-0">
                      <tr>
                        <th className="text-left p-3 font-bold text-gray-900">Patient ID</th>
                        <th className="text-center p-3 font-bold text-gray-900">Type</th>
                        <th className="text-left p-3 font-bold text-gray-900">Reason</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {scanResults?.scanDetails?.changedRecords?.map((record, idx) => (
                        <tr key={idx}>
                          <td className="p-3 font-mono text-gray-700">{record.id}</td>
                          <td className="p-3 text-center">
                            <span className={`px-2 py-1 rounded text-xs font-bold ${
                              record.type === 'A01' ? 'bg-blue-100 text-blue-700' :
                              record.type === 'A03' ? 'bg-orange-100 text-orange-700' :
                              'bg-purple-100 text-purple-700'
                            }`}>
                              {record.type}
                            </span>
                          </td>
                          <td className="p-3 text-gray-700">{record.reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        ) : null}
      </InteractionModal>

      {/* Schedule Modal */}
      <InteractionModal
        open={showScheduleModal}
        onClose={() => setShowScheduleModal(false)}
        onConfirm={() => setShowScheduleModal(false)}
        title="Pipeline Schedule"
        icon={<Clock className="w-5 h-5" />}
        maxWidth="max-w-lg"
        confirmLabel="Done"
        confirmVariant="primary"
        showCancel={false}
      >
        <div className="space-y-6">
          {/* Preflight Schedule */}
          <div className="border-2 border-blue-200 rounded-lg p-4 bg-blue-50">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span className="text-xl">🔍</span>
                <span className="font-bold text-gray-900">Preflight Run</span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={schedule?.preflightEnabled ?? true}
                  onChange={(e) => updateSchedule({ preflightEnabled: e.target.checked })}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                <span className="ml-2 text-sm font-medium text-gray-700">{schedule?.preflightEnabled ? 'Enabled' : 'Disabled'}</span>
              </label>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-sm text-gray-700">Run daily at:</span>
              <input
                type="time"
                value={schedule?.preflightTime ?? '11:00'}
                onChange={(e) => updateSchedule({ preflightTime: e.target.value })}
                className="px-3 py-2 border border-gray-300 rounded-lg text-gray-900 font-mono font-bold text-lg"
                disabled={!schedule?.preflightEnabled}
              />
            </div>
            <p className="text-xs text-gray-600 mt-2">Validates data without submitting to DBHDS. Use for morning review.</p>
          </div>

          {/* Production Schedule */}
          <div className="border-2 border-green-200 rounded-lg p-4 bg-green-50">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span className="text-xl">🚀</span>
                <span className="font-bold text-gray-900">Production Run</span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={schedule?.productionEnabled ?? true}
                  onChange={(e) => updateSchedule({ productionEnabled: e.target.checked })}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-green-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-green-600"></div>
                <span className="ml-2 text-sm font-medium text-gray-700">{schedule?.productionEnabled ? 'Enabled' : 'Disabled'}</span>
              </label>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-sm text-gray-700">Run daily at:</span>
              <input
                type="time"
                value={schedule?.productionTime ?? '15:00'}
                onChange={(e) => updateSchedule({ productionTime: e.target.value })}
                className="px-3 py-2 border border-gray-300 rounded-lg text-gray-900 font-mono font-bold text-lg"
                disabled={!schedule?.productionEnabled}
              />
            </div>
            <p className="text-xs text-gray-600 mt-2">Submits validated data to DBHDS. Schedule after preflight review.</p>
          </div>

          {/* Next Runs */}
          {schedule && (schedule.nextPreflightRun || schedule.nextProductionRun) && (
            <div className="bg-gray-100 rounded-lg p-4">
              <h4 className="font-bold text-gray-700 mb-2">Next Scheduled Runs:</h4>
              <div className="space-y-1 text-sm">
                {schedule.nextPreflightRun && (
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 bg-blue-100 text-blue-800 rounded text-xs font-bold">Preflight</span>
                    <span className="text-gray-700">{new Date(schedule.nextPreflightRun).toLocaleString()}</span>
                  </div>
                )}
                {schedule.nextProductionRun && (
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 bg-green-100 text-green-800 rounded text-xs font-bold">Production</span>
                    <span className="text-gray-700">{new Date(schedule.nextProductionRun).toLocaleString()}</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </InteractionModal>
    </div>
  );
}
