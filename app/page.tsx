'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
  Users,
  FileText,
  AlertTriangle,
  Building2,
  CheckCircle,
  ArrowRight,
  PlayCircle,
  RefreshCw,
  ShieldCheck,
  Clock,
  Database,
  Upload,
  Server,
  FileCheck,
  Activity,
  BarChart3,
  TrendingUp,
  ChevronDown,
  ChevronUp,
  XCircle,
  X,
  Eye,
  Wrench,
  Zap,
  Gauge,
  Layers,
  Timer,
} from 'lucide-react';
import {
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Legend,
} from 'recharts';

/* =========================================================================
   Types
   ========================================================================= */

interface Stats {
  total_clients: number;
  batches: { file_type: string; status: string; count: string }[];
  active_rejections: number;
  active_providers: number;
}

interface PipelineData {
  total_clients: number;
  by_status: Record<string, number>;
  next_batch_would_contain: number;
  rejections: {
    open_rejections: string | number;
    resolved_rejections: string | number;
    clients_with_rejections: string | number;
  };
  last_batch: Batch | null;
  recent_batches: Batch[];
}

interface Batch {
  id: number;
  batch_number: string;
  file_type: string;
  file_name?: string;
  file_path?: string;
  facility_id?: string;
  total_records: number;
  total_transactions: number;
  accepted_records?: number;
  rejected_records?: number;
  status: string;
  is_certification: boolean;
  created_at: string;
  results_xml_path?: string;
}

interface Rejection {
  id: number;
  segment_type?: string;
  segment?: string;
  field_name?: string;
  error_code?: string;
  error_message?: string;
  client_profile_id?: number;
  batch_id?: number;
  transaction_id?: string;
  severity?: string;
  fixed?: boolean;
  fixed_at?: string;
  created_at?: string;
  ai_suggestion?: string;
  batch_number?: string;
  file_type?: string;
}

interface ClientRecord {
  id: number;
  client_id: string;
  first_name: string;
  last_name: string;
  treatment_type: string;
  submission_status: string;
  facility_id?: string;
  updated_at?: string;
  created_at?: string;
  last_submitted_at?: string;
  last_batch_id?: number;
  date_of_birth?: string;
  county_of_residence?: string;
  gender_identity?: string;
}

/* =========================================================================
   Constants
   ========================================================================= */

const PIPELINE_STAGES = [
  {
    key: 'ehr',
    label: 'EHR System',
    icon: Database,
    color: 'bg-blue-500',
    desc: 'Patient data originates in the provider EHR system (e.g., CareLogic, EPIC, NextGen).',
  },
  {
    key: 'extract',
    label: 'Extract',
    icon: Upload,
    color: 'bg-green-500',
    desc: 'Pryzma receives patient records via API push or scheduled extract from the EHR.',
  },
  {
    key: 'validate',
    label: 'Validate',
    icon: CheckCircle,
    color: 'bg-yellow-500',
    desc: 'Records are validated against OHA ROADS business rules: required fields, code tables, date logic, and cross-field checks.',
  },
  {
    key: 'build',
    label: 'Build File',
    icon: FileText,
    color: 'bg-orange-500',
    desc: 'Valid records are assembled into ROADS EDI v2 delimited files (STATUS or SERVICE) with HDR, CPD, BHD, ADD, TRL segments.',
  },
  {
    key: 'sftp',
    label: 'SFTP',
    icon: Server,
    color: 'bg-purple-500',
    desc: 'Generated files are transmitted to OHA via secure SFTP. Certification files go to the test directory; production files to the live directory.',
  },
  {
    key: 'oha',
    label: 'OHA ROADS',
    icon: ShieldCheck,
    color: 'bg-green-700',
    desc: 'Oregon Health Authority processes the file and returns accept/reject responses. Rejected records enter the rejection queue.',
  },
];

const STATUS_COLORS: Record<string, string> = {
  pending: '#94a3b8',
  submitted: '#3b82f6',
  accepted: '#16a34a',
  rejected: '#dc2626',
  fixed: '#f59e0b',
};

const STATUS_LABELS: Record<string, string> = {
  pending: 'Pending',
  submitted: 'Submitted',
  accepted: 'Accepted',
  rejected: 'Rejected',
  fixed: 'Fixed',
};

const FUNNEL_STAGES = [
  { key: 'received', label: 'EHR Received', color: '#3b82f6', statusKeys: ['pending', 'submitted', 'accepted', 'rejected', 'fixed'] },
  { key: 'validated', label: 'Pryzma Validated', color: '#6366f1', statusKeys: ['submitted', 'accepted', 'rejected', 'fixed'] },
  { key: 'submitted', label: 'Submitted to ROADS', color: '#8b5cf6', statusKeys: ['submitted', 'accepted', 'rejected'] },
  { key: 'accepted', label: 'Accepted by OHA', color: '#16a34a', statusKeys: ['accepted'] },
];

const TREATMENT_TYPE_LABELS: Record<string, string> = {
  assessment: 'Assessment',
  behavioral_health: 'Behavioral Health',
  sud: 'Substance Use Disorder',
  co_occurring: 'Co-Occurring',
  mh_crisis: 'MH Crisis',
  mobile_crisis: 'Mobile Crisis',
  involuntary: 'Involuntary',
  stabilization_intake: 'Stabilization Intake',
  stabilization_discharge: 'Stabilization Discharge',
  bhrn: 'BHRN',
  reald: 'REALD',
};

const TREATMENT_TYPE_COLORS: Record<string, string> = {
  assessment: '#94a3b8',
  behavioral_health: '#16a34a',
  sud: '#3b82f6',
  co_occurring: '#8b5cf6',
  mh_crisis: '#f59e0b',
  mobile_crisis: '#ef4444',
  involuntary: '#a855f7',
  stabilization_intake: '#06b6d4',
  stabilization_discharge: '#0891b2',
  bhrn: '#14b8a6',
  reald: '#6366f1',
};

const SEGMENT_COLORS: Record<string, string> = {
  CPD: '#3b82f6',
  BHD: '#16a34a',
  ADD: '#f59e0b',
  MCD: '#ef4444',
  MOB: '#a855f7',
  INS: '#8b5cf6',
  SSI: '#06b6d4',
  SSD: '#0891b2',
  BRN: '#14b8a6',
  RLD: '#6366f1',
};

const ERROR_TYPE_COLORS: Record<string, string> = {
  REQUIRED_FIELD: '#ef4444',
  INVALID_VALUE: '#f59e0b',
  INVALID_FORMAT: '#3b82f6',
  DATE_ERROR: '#8b5cf6',
  CODE_TABLE: '#06b6d4',
  CROSS_FIELD: '#a855f7',
  LENGTH: '#14b8a6',
  OTHER: '#94a3b8',
};

/* =========================================================================
   DrillDownModal - Reusable slide-in panel
   ========================================================================= */

function DrillDownModal({
  open,
  onClose,
  title,
  headerColor,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  headerColor?: string;
  children: React.ReactNode;
}) {
  const backdropRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (open) window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        ref={backdropRef}
        className="absolute inset-0 bg-black/30 backdrop-blur-sm transition-opacity duration-300"
        onClick={onClose}
      />
      {/* Panel */}
      <div
        className="relative w-full max-w-[600px] bg-white shadow-2xl flex flex-col animate-slide-in-right"
        style={{ animation: 'slideInRight 300ms ease-out forwards' }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-6 py-4 border-b border-gray-200 flex-shrink-0"
          style={{ backgroundColor: headerColor || '#f8fafc' }}
        >
          <h3 className={`text-lg font-semibold ${headerColor ? 'text-white' : 'text-gray-900'}`}>
            {title}
          </h3>
          <button
            onClick={onClose}
            className={`p-1.5 rounded-lg transition-colors ${
              headerColor
                ? 'hover:bg-white/20 text-white'
                : 'hover:bg-gray-100 text-gray-500'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        {/* Scrollable content */}
        <div className="flex-1 overflow-y-auto p-6">
          {children}
        </div>
      </div>
      <style>{`
        @keyframes slideInRight {
          from { transform: translateX(100%); opacity: 0; }
          to { transform: translateX(0); opacity: 1; }
        }
      `}</style>
    </div>
  );
}

/* =========================================================================
   Main Dashboard Page
   ========================================================================= */

export default function DashboardPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [pipelineData, setPipelineData] = useState<PipelineData | null>(null);
  const [rejections, setRejections] = useState<Rejection[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedStage, setSelectedStage] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [expandedBatch, setExpandedBatch] = useState<number | null>(null);

  // Drill-down modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTitle, setModalTitle] = useState('');
  const [modalColor, setModalColor] = useState<string | undefined>(undefined);
  const [modalContent, setModalContent] = useState<React.ReactNode>(null);

  const openModal = useCallback((title: string, content: React.ReactNode, color?: string) => {
    setModalTitle(title);
    setModalContent(content);
    setModalColor(color);
    setModalOpen(true);
  }, []);

  const closeModal = useCallback(() => {
    setModalOpen(false);
  }, []);

  useEffect(() => {
    Promise.all([
      fetch('/api/stats').then(r => r.json()).catch(() => null),
      fetch('/api/pipeline').then(r => r.json()).catch(() => ({
        by_status: { pending: 0, submitted: 0, accepted: 0, rejected: 0, fixed: 0 },
        recent_batches: [],
        total_clients: 0,
        rejections: { open_rejections: 0, resolved_rejections: 0, clients_with_rejections: 0 },
      })),
      fetch('/api/rejections').then(r => r.json()).catch(() => ({ rejections: [] })),
      fetch('/api/v1/extract').then(r => r.json()).catch(() => ({ clients: [] })),
    ]).then(([statsData, pipeData, rejData, clientData]) => {
      if (statsData && !statsData.error) setStats(statsData);
      if (pipeData && !pipeData.error) {
        setPipelineData(pipeData);
        setBatches((pipeData.recent_batches || []).slice(0, 10));
      }
      if (rejData && !rejData.error) {
        setRejections(rejData.rejections || []);
      }
      if (clientData && !clientData.error) {
        setClients(clientData.clients || []);
      }
    }).catch(() => setError('Failed to load dashboard data'))
      .finally(() => setLoading(false));
  }, []);

  const totalBatches = stats?.batches?.reduce((sum, b) => sum + parseInt(b.count), 0) || 0;
  const statusBatches = stats?.batches?.filter(b => b.file_type === 'STATUS').reduce((s, b) => s + parseInt(b.count), 0) || 0;
  const serviceBatches = stats?.batches?.filter(b => b.file_type === 'SERVICE').reduce((s, b) => s + parseInt(b.count), 0) || 0;

  const stage = PIPELINE_STAGES.find(s => s.key === selectedStage);

  const byStatus = pipelineData?.by_status || { pending: 0, submitted: 0, accepted: 0, rejected: 0, fixed: 0 };

  // Compute acceptance rate
  const totalRecords = Object.values(byStatus).reduce((a, b) => a + b, 0);
  const acceptedRecords = byStatus.accepted || 0;
  const acceptanceRate = totalRecords > 0 ? Math.round((acceptedRecords / totalRecords) * 100) : 0;

  // Compute treatment type distribution from clients
  const treatmentCounts: Record<string, number> = {};
  for (const c of clients) {
    const tt = c.treatment_type || 'unknown';
    treatmentCounts[tt] = (treatmentCounts[tt] || 0) + 1;
  }

  // Compute segment error breakdown from rejections
  const segmentErrors: Record<string, Record<string, number>> = {};
  for (const rej of rejections) {
    const seg = rej.segment_type || rej.segment || 'Unknown';
    const errType = categorizeError(rej.error_code || rej.error_message || '');
    if (!segmentErrors[seg]) segmentErrors[seg] = {};
    segmentErrors[seg][errType] = (segmentErrors[seg][errType] || 0) + 1;
  }

  // Compute correction turnaround metrics
  const fixedRejections = rejections.filter(r => r.fixed && r.fixed_at && r.created_at);
  const turnaroundHours: number[] = [];
  for (const r of fixedRejections) {
    const created = new Date(r.created_at!).getTime();
    const fixed = new Date(r.fixed_at!).getTime();
    const hours = (fixed - created) / (1000 * 60 * 60);
    if (hours >= 0) turnaroundHours.push(hours);
  }
  const avgTurnaround = turnaroundHours.length > 0
    ? turnaroundHours.reduce((a, b) => a + b, 0) / turnaroundHours.length
    : 0;
  const fastestTurnaround = turnaroundHours.length > 0
    ? Math.min(...turnaroundHours)
    : 0;
  const openRejectionCount = rejections.filter(r => !r.fixed).length;

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Oregon ROADS Dashboard</h1>
          <p className="text-gray-500 mt-1">
            Resilience Outcomes Analysis &amp; Data Submission &mdash; EDI v2
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href="/pipeline"
            className="inline-flex items-center gap-2 px-4 py-2 bg-green-700 text-white rounded-lg hover:bg-green-800 transition-colors text-sm font-medium shadow-sm"
          >
            <PlayCircle className="w-4 h-4" />
            Run Preflight
          </Link>
          <Link
            href="/certification"
            className="inline-flex items-center gap-2 px-4 py-2 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 transition-colors text-sm font-medium shadow-sm"
          >
            <ShieldCheck className="w-4 h-4" />
            Generate CERT File
          </Link>
          <Link
            href="/rejections"
            className="inline-flex items-center gap-2 px-4 py-2 border border-red-300 text-red-700 rounded-lg hover:bg-red-50 transition-colors text-sm font-medium"
          >
            <AlertTriangle className="w-4 h-4" />
            View Rejections
          </Link>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-800 p-3 rounded-lg mb-6 text-sm">{error}</div>
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
        <StatsCard
          title="Active Providers"
          value={loading ? '...' : String(stats?.active_providers || 0)}
          icon={Building2}
          color="green"
        />
        <StatsCard
          title="Client Records"
          value={loading ? '...' : String(stats?.total_clients || 0)}
          icon={Users}
          color="blue"
        />
        <StatsCard
          title="Total Batches"
          value={loading ? '...' : String(totalBatches)}
          subtitle={`STATUS: ${statusBatches} | SERVICE: ${serviceBatches}`}
          icon={FileText}
          color="indigo"
        />
        <StatsCard
          title="Active Rejections"
          value={loading ? '...' : String(stats?.active_rejections || 0)}
          icon={AlertTriangle}
          color="red"
        />
      </div>

      {/* ROW 1: Pipeline Funnel + Acceptance Rate Gauge */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 mb-8">
        <div className="lg:col-span-3 bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-6 flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-green-600" />
            Submission Pipeline Funnel
          </h2>
          {loading ? (
            <SkeletonBar />
          ) : (
            <SubmissionFunnel
              byStatus={byStatus}
              clients={clients}
              rejections={rejections}
              batches={batches}
              openModal={openModal}
            />
          )}
        </div>

        {/* 9. Acceptance Rate Gauge */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 flex flex-col items-center justify-center">
          <h2 className="text-sm font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <Gauge className="w-4 h-4 text-green-600" />
            Acceptance Rate
          </h2>
          {loading ? (
            <SkeletonDonut />
          ) : (
            <AcceptanceRateGauge
              rate={acceptanceRate}
              accepted={acceptedRecords}
              total={totalRecords}
            />
          )}
        </div>
      </div>

      {/* Pipeline Flow Visualization (existing) */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 mb-8">
        <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
          <RefreshCw className="w-5 h-5 text-green-600" />
          Pipeline Flow
        </h2>
        <div className="flex items-center justify-between gap-1 overflow-x-auto pb-2">
          {PIPELINE_STAGES.map((s, i) => {
            const Icon = s.icon;
            const isSelected = selectedStage === s.key;
            return (
              <div key={s.key} className="flex items-center flex-shrink-0">
                <button
                  onClick={() => setSelectedStage(isSelected ? null : s.key)}
                  className={`flex flex-col items-center px-4 py-3 rounded-lg transition-all cursor-pointer border-2 min-w-[100px] ${
                    isSelected
                      ? 'border-green-500 bg-green-50 shadow-md'
                      : 'border-transparent hover:bg-gray-50 hover:border-gray-200'
                  }`}
                >
                  <div className={`w-10 h-10 ${s.color} text-white rounded-full flex items-center justify-center mb-1.5`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-medium text-gray-700">{s.label}</span>
                </button>
                {i < PIPELINE_STAGES.length - 1 && (
                  <ArrowRight className="w-4 h-4 text-gray-300 flex-shrink-0 mx-1" />
                )}
              </div>
            );
          })}
        </div>
        {stage && (
          <div className="mt-4 bg-green-50 border border-green-200 rounded-lg p-4">
            <h3 className="font-semibold text-green-900 text-sm">{stage.label}</h3>
            <p className="text-sm text-green-800 mt-1">{stage.desc}</p>
          </div>
        )}
      </div>

      {/* ROW 2: Donut (1/3) + Treatment Type Distribution (2/3) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        {/* 2. Record Status Donut Chart */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <Activity className="w-5 h-5 text-green-600" />
            Record Status
          </h2>
          {loading ? (
            <SkeletonDonut />
          ) : (
            <StatusDonutChart
              byStatus={byStatus}
              clients={clients}
              openModal={openModal}
            />
          )}
        </div>

        {/* 6. Treatment Type Distribution */}
        <div className="lg:col-span-2 bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <Layers className="w-5 h-5 text-green-600" />
            Treatment Type Distribution
          </h2>
          {loading ? (
            <SkeletonBars />
          ) : (
            <TreatmentTypeChart
              treatmentCounts={treatmentCounts}
              clients={clients}
              openModal={openModal}
            />
          )}
        </div>
      </div>

      {/* ROW 3: Error Heatmap (1/2) + Segment Error Breakdown (1/2) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        {/* 3. Error Heatmap */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-red-500" />
            Top Rejection Errors
          </h2>
          {loading ? (
            <SkeletonBars />
          ) : (
            <ErrorHeatmap
              rejections={rejections}
              openModal={openModal}
            />
          )}
        </div>

        {/* 7. Segment Error Breakdown */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-orange-500" />
            Segment Error Breakdown
          </h2>
          {loading ? (
            <SkeletonBars />
          ) : (
            <SegmentErrorBreakdown
              segmentErrors={segmentErrors}
              rejections={rejections}
              openModal={openModal}
            />
          )}
        </div>
      </div>

      {/* ROW 4: Correction Turnaround (full width) */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 mb-8">
        <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
          <Timer className="w-5 h-5 text-green-600" />
          Correction Turnaround
        </h2>
        {loading ? (
          <SkeletonBar />
        ) : (
          <CorrectionTurnaround
            avgHours={avgTurnaround}
            fastestHours={fastestTurnaround}
            openCount={openRejectionCount}
            fixedRejections={fixedRejections}
          />
        )}
      </div>

      {/* ROW 5: Submission Timeline (full width, clickable) */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 mb-8">
        <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
          <TrendingUp className="w-5 h-5 text-green-600" />
          Submission Timeline (Last 30 Days)
        </h2>
        {loading ? (
          <SkeletonBar />
        ) : (
          <SubmissionTimeline
            batches={batches}
            openModal={openModal}
          />
        )}
      </div>

      {/* ROW 6: ROADS File Activity Log (full width, expandable) */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 mb-8">
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
            <FileCheck className="w-5 h-5 text-green-600" />
            ROADS File Activity Log
          </h2>
          <Link href="/pipeline" className="text-sm text-green-700 hover:text-green-900 font-medium flex items-center gap-1">
            View All <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
        {loading ? (
          <div className="p-6">
            <SkeletonBars />
          </div>
        ) : batches.length === 0 ? (
          <div className="p-8 text-center text-gray-400">
            <FileText className="w-10 h-10 mx-auto mb-2 opacity-50" />
            <p className="text-sm">No submissions yet. Generate your first file from the Pipeline page.</p>
          </div>
        ) : (
          <ActivityLogTable
            batches={batches}
            expandedBatch={expandedBatch}
            onToggle={setExpandedBatch}
            rejections={rejections}
            openModal={openModal}
          />
        )}
      </div>

      {/* Transaction Types */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-3 bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <FileCheck className="w-5 h-5 text-green-600" />
            Transaction Types
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-x-8 gap-y-2">
            {[
              { type: 'Assessment Only', segs: 'CPD', color: 'bg-gray-100 text-gray-700' },
              { type: 'Behavioral Health', segs: 'CPD + BHD', color: 'bg-green-100 text-green-700' },
              { type: 'Substance Use', segs: 'CPD + BHD + ADD', color: 'bg-blue-100 text-blue-700' },
              { type: 'MH Crisis', segs: 'CPD + MCD', color: 'bg-orange-100 text-orange-700' },
              { type: 'Mobile Crisis', segs: 'CPD + MCD + MOB', color: 'bg-red-100 text-red-700' },
              { type: 'Involuntary', segs: 'CPD + INS', color: 'bg-purple-100 text-purple-700' },
              { type: 'Stabilization', segs: 'CPD + SSI + SSD', color: 'bg-yellow-100 text-yellow-700' },
              { type: 'BHRN', segs: 'CPD + BRN', color: 'bg-teal-100 text-teal-700' },
              { type: 'REALD', segs: 'CPD + RLD', color: 'bg-indigo-100 text-indigo-700' },
            ].map(({ type, segs, color }) => (
              <div key={type} className="flex items-center justify-between py-1.5 border-b border-gray-50 last:border-0">
                <span className="text-sm text-gray-700">{type}</span>
                <code className={`text-xs px-2 py-0.5 rounded font-medium ${color}`}>{segs}</code>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Drill-Down Modal */}
      <DrillDownModal
        open={modalOpen}
        onClose={closeModal}
        title={modalTitle}
        headerColor={modalColor}
      >
        {modalContent}
      </DrillDownModal>
    </div>
  );
}

/* =========================================================================
   Helper: categorize error type from error code/message
   ========================================================================= */

function categorizeError(errorStr: string): string {
  const s = errorStr.toUpperCase();
  if (s.includes('REQUIRED') || s.includes('MISSING')) return 'REQUIRED_FIELD';
  if (s.includes('INVALID') && s.includes('VALUE')) return 'INVALID_VALUE';
  if (s.includes('FORMAT') || s.includes('PATTERN')) return 'INVALID_FORMAT';
  if (s.includes('DATE') || s.includes('CCYYMMDD')) return 'DATE_ERROR';
  if (s.includes('CODE') || s.includes('TABLE')) return 'CODE_TABLE';
  if (s.includes('CROSS') || s.includes('DEPEND')) return 'CROSS_FIELD';
  if (s.includes('LENGTH') || s.includes('TOO LONG') || s.includes('TOO SHORT')) return 'LENGTH';
  return 'OTHER';
}

/* =========================================================================
   Helper: format hours to human-readable
   ========================================================================= */

function formatHours(hours: number): string {
  if (hours < 1) return `${Math.round(hours * 60)}m`;
  if (hours < 24) return `${hours.toFixed(1)}h`;
  const days = hours / 24;
  if (days < 1.1) return '1 day';
  return `${days.toFixed(1)} days`;
}

/* =========================================================================
   9. Acceptance Rate Gauge
   ========================================================================= */

function AcceptanceRateGauge({
  rate,
  accepted,
  total,
}: {
  rate: number;
  accepted: number;
  total: number;
}) {
  const gaugeColor = rate >= 90 ? '#16a34a' : rate >= 70 ? '#f59e0b' : '#dc2626';
  const bgColor = rate >= 90 ? '#dcfce7' : rate >= 70 ? '#fef3c7' : '#fee2e2';

  // SVG arc for semi-circle gauge
  const radius = 70;
  const cx = 90;
  const cy = 90;
  const startAngle = Math.PI;
  const endAngle = 0;
  const sweepAngle = startAngle - (startAngle - endAngle) * (rate / 100);

  const bgArcStartX = cx + radius * Math.cos(startAngle);
  const bgArcStartY = cy - radius * Math.sin(startAngle);
  const bgArcEndX = cx + radius * Math.cos(endAngle);
  const bgArcEndY = cy - radius * Math.sin(endAngle);

  const arcEndX = cx + radius * Math.cos(sweepAngle);
  const arcEndY = cy - radius * Math.sin(sweepAngle);

  const largeArcFlag = rate > 50 ? 1 : 0;

  if (total === 0) {
    return (
      <div className="text-center py-6 text-gray-400">
        <Gauge className="w-10 h-10 mx-auto mb-2 opacity-50" />
        <p className="text-sm">No records yet</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center">
      <svg width="180" height="110" viewBox="0 0 180 110">
        {/* Background arc */}
        <path
          d={`M ${bgArcStartX} ${bgArcStartY} A ${radius} ${radius} 0 0 1 ${bgArcEndX} ${bgArcEndY}`}
          fill="none"
          stroke="#e5e7eb"
          strokeWidth="14"
          strokeLinecap="round"
        />
        {/* Value arc */}
        {rate > 0 && (
          <path
            d={`M ${bgArcStartX} ${bgArcStartY} A ${radius} ${radius} 0 ${largeArcFlag} 1 ${arcEndX} ${arcEndY}`}
            fill="none"
            stroke={gaugeColor}
            strokeWidth="14"
            strokeLinecap="round"
          />
        )}
        {/* Center text */}
        <text x={cx} y={cy - 10} textAnchor="middle" className="text-3xl font-bold" fill={gaugeColor} fontSize="32">
          {rate}%
        </text>
      </svg>
      <div
        className="mt-2 text-center px-3 py-1.5 rounded-lg text-xs font-medium"
        style={{ backgroundColor: bgColor, color: gaugeColor }}
      >
        {accepted.toLocaleString()} of {total.toLocaleString()} accepted
      </div>
    </div>
  );
}

/* =========================================================================
   1. Submission Pipeline Funnel (with drill-down)
   ========================================================================= */

function SubmissionFunnel({
  byStatus,
  clients,
  rejections,
  batches,
  openModal,
}: {
  byStatus: Record<string, number>;
  clients: ClientRecord[];
  rejections: Rejection[];
  batches: Batch[];
  openModal: (title: string, content: React.ReactNode, color?: string) => void;
}) {
  const totalReceived = Object.values(byStatus).reduce((a, b) => a + b, 0);

  if (totalReceived === 0) {
    return (
      <div className="text-center py-8 text-gray-400">
        <Database className="w-10 h-10 mx-auto mb-2 opacity-50" />
        <p className="text-sm">No records in the pipeline yet</p>
      </div>
    );
  }

  const stages = FUNNEL_STAGES.map(stage => {
    const count = stage.statusKeys.reduce((sum, key) => sum + (byStatus[key] || 0), 0);
    return { ...stage, count };
  });

  const rejectedCount = byStatus.rejected || 0;
  const maxCount = stages[0].count || 1;

  const handleStageClick = (stageKey: string, stageLabel: string, color: string) => {
    let filteredClients: ClientRecord[] = [];
    let extraContent: React.ReactNode = null;

    if (stageKey === 'received') {
      filteredClients = clients;
      extraContent = (
        <p className="text-xs text-gray-500 mb-4">
          All records received from EHR systems, across all statuses.
        </p>
      );
    } else if (stageKey === 'validated') {
      filteredClients = clients.filter(c =>
        ['submitted', 'accepted', 'rejected', 'fixed'].includes(c.submission_status)
      );
    } else if (stageKey === 'submitted') {
      filteredClients = clients.filter(c =>
        ['submitted', 'accepted', 'rejected'].includes(c.submission_status)
      );
      extraContent = (
        <div className="mb-4 text-xs text-gray-500">
          Records submitted to OHA ROADS. Recent batches:
          <div className="mt-2 space-y-1">
            {batches.slice(0, 5).map(b => (
              <div key={b.id} className="flex items-center gap-2 text-xs bg-gray-50 px-2 py-1 rounded">
                <span className="font-mono">{b.batch_number}</span>
                <span className="text-gray-400">|</span>
                <span>{b.total_records} records</span>
                <StatusBadge status={b.status} />
              </div>
            ))}
          </div>
        </div>
      );
    } else if (stageKey === 'accepted') {
      filteredClients = clients.filter(c => c.submission_status === 'accepted');
      extraContent = (
        <p className="text-xs text-gray-500 mb-4">Records accepted by OHA ROADS.</p>
      );
    }

    openModal(
      `${stageLabel} - ${filteredClients.length} Records`,
      <div>
        {extraContent}
        <ClientRecordTable records={filteredClients} />
      </div>,
      color,
    );
  };

  const handleRejectedClick = () => {
    const rejectedClients = clients.filter(c => c.submission_status === 'rejected');
    openModal(
      `Rejected by OHA - ${rejectedClients.length} Records`,
      <div>
        <p className="text-xs text-gray-500 mb-4">
          Records rejected by OHA that require correction before resubmission.
        </p>
        {rejectedClients.length === 0 ? (
          <div className="text-center py-6 text-gray-400 text-sm">
            No rejected client records found. Check the rejection queue for error details.
          </div>
        ) : (
          <ClientRecordTable records={rejectedClients} />
        )}
        {rejections.length > 0 && (
          <div className="mt-4 border-t pt-4">
            <h4 className="text-sm font-semibold text-gray-700 mb-2">Error Summary</h4>
            <div className="space-y-1">
              {rejections.slice(0, 10).map(r => (
                <div key={r.id} className="text-xs bg-red-50 px-3 py-1.5 rounded flex items-center gap-2">
                  <span className="font-mono text-red-600">{r.segment_type || r.segment}.{r.field_name}</span>
                  <span className="text-gray-500 truncate">{r.error_message}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>,
      '#dc2626',
    );
  };

  return (
    <div className="space-y-3">
      {stages.map((stageItem, i) => {
        const widthPct = Math.max((stageItem.count / maxCount) * 100, 12);
        const dropOff = i > 0 ? stages[i - 1].count - stageItem.count : 0;

        return (
          <div key={stageItem.key} className="relative">
            <div className="flex items-center gap-4">
              <div className="w-40 text-right flex-shrink-0">
                <span className="text-sm font-medium text-gray-700">{stageItem.label}</span>
              </div>
              <div className="flex-1 relative">
                <button
                  onClick={() => handleStageClick(stageItem.key, stageItem.label, stageItem.color)}
                  className="w-full text-left group"
                >
                  <div
                    className="h-10 rounded-lg flex items-center px-4 transition-all duration-500 group-hover:opacity-80 cursor-pointer"
                    style={{
                      width: `${widthPct}%`,
                      backgroundColor: stageItem.color,
                      minWidth: '80px',
                    }}
                  >
                    <span className="text-white font-bold text-sm">{stageItem.count.toLocaleString()}</span>
                    <Eye className="w-3.5 h-3.5 text-white/60 ml-auto opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>
                </button>
              </div>
              {dropOff > 0 && (
                <span className="text-xs text-gray-400 flex-shrink-0 w-24">
                  -{dropOff.toLocaleString()} drop-off
                </span>
              )}
            </div>
          </div>
        );
      })}

      {/* Rejected branch */}
      {rejectedCount > 0 && (
        <div className="flex items-center gap-4">
          <div className="w-40 text-right flex-shrink-0">
            <span className="text-sm font-medium text-red-600">Rejected by OHA</span>
          </div>
          <div className="flex-1 relative">
            <button
              onClick={handleRejectedClick}
              className="w-full text-left group"
            >
              <div
                className="h-10 rounded-lg flex items-center px-4 group-hover:opacity-80 cursor-pointer"
                style={{
                  width: `${Math.max((rejectedCount / maxCount) * 100, 12)}%`,
                  backgroundColor: '#dc2626',
                  minWidth: '80px',
                }}
              >
                <span className="text-white font-bold text-sm">{rejectedCount.toLocaleString()}</span>
                <Eye className="w-3.5 h-3.5 text-white/60 ml-auto opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
            </button>
          </div>
          <span className="text-xs text-red-400 flex-shrink-0 w-24">
            <XCircle className="w-3 h-3 inline mr-1" />
            needs fix
          </span>
        </div>
      )}
    </div>
  );
}

/* =========================================================================
   2. Record Status Donut Chart (with drill-down)
   ========================================================================= */

function StatusDonutChart({
  byStatus,
  clients,
  openModal,
}: {
  byStatus: Record<string, number>;
  clients: ClientRecord[];
  openModal: (title: string, content: React.ReactNode, color?: string) => void;
}) {
  const total = Object.values(byStatus).reduce((a, b) => a + b, 0);

  if (total === 0) {
    return (
      <div className="text-center py-12 text-gray-400">
        <Activity className="w-10 h-10 mx-auto mb-2 opacity-50" />
        <p className="text-sm">No records yet</p>
      </div>
    );
  }

  const data = Object.entries(byStatus)
    .filter(([, count]) => count > 0)
    .map(([status, count]) => ({
      name: STATUS_LABELS[status] || status,
      value: count,
      color: STATUS_COLORS[status] || '#94a3b8',
      statusKey: status,
    }));

  const handleSegmentClick = (statusKey: string, label: string, color: string) => {
    const filtered = clients.filter(c => c.submission_status === statusKey);
    openModal(
      `${label} Records - ${filtered.length}`,
      <div>
        <p className="text-xs text-gray-500 mb-4">
          All client records with status: {label}
        </p>
        <ClientRecordTable records={filtered} showViewLink />
      </div>,
      color,
    );
  };

  return (
    <div>
      <div className="relative">
        <ResponsiveContainer width="100%" height={220}>
          <PieChart>
            <Pie
              data={data}
              cx="50%"
              cy="50%"
              innerRadius={60}
              outerRadius={90}
              paddingAngle={2}
              dataKey="value"
              stroke="none"
              cursor="pointer"
              onClick={(_, index) => {
                const entry = data[index];
                if (entry) handleSegmentClick(entry.statusKey, entry.name, entry.color);
              }}
            >
              {data.map((entry, i) => (
                <Cell key={i} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip
              formatter={(value) => [Number(value).toLocaleString()]}
              contentStyle={{ borderRadius: '8px', border: '1px solid #e5e7eb', fontSize: '13px' }}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="text-center">
            <div className="text-2xl font-bold text-gray-900">{total.toLocaleString()}</div>
            <div className="text-xs text-gray-500">Total</div>
          </div>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        {data.map(entry => (
          <button
            key={entry.name}
            onClick={() => handleSegmentClick(entry.statusKey, entry.name, entry.color)}
            className="flex items-center gap-2 text-sm hover:bg-gray-50 px-1 py-0.5 rounded transition-colors text-left"
          >
            <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: entry.color }} />
            <span className="text-gray-600 truncate">{entry.name}</span>
            <span className="ml-auto font-medium text-gray-900">{entry.value.toLocaleString()}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* =========================================================================
   3. Error Heatmap (with drill-down)
   ========================================================================= */

function ErrorHeatmap({
  rejections,
  openModal,
}: {
  rejections: Rejection[];
  openModal: (title: string, content: React.ReactNode, color?: string) => void;
}) {
  if (!rejections || rejections.length === 0) {
    return (
      <div className="text-center py-12 text-gray-400">
        <CheckCircle className="w-10 h-10 mx-auto mb-2 opacity-50 text-green-300" />
        <p className="text-sm">No errors recorded yet</p>
        <p className="text-xs text-gray-300 mt-1">Rejection errors will appear here after OHA processing</p>
      </div>
    );
  }

  // Aggregate errors by segment.field_name or error_message
  const errorCounts: Record<string, number> = {};
  const errorGroups: Record<string, Rejection[]> = {};
  for (const rej of rejections) {
    const label = rej.segment_type && rej.field_name
      ? `${rej.segment_type}.${rej.field_name}`
      : rej.error_message || rej.error_code || `Error #${rej.id}`;
    errorCounts[label] = (errorCounts[label] || 0) + 1;
    if (!errorGroups[label]) errorGroups[label] = [];
    errorGroups[label].push(rej);
  }

  const sorted = Object.entries(errorCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([name, count]) => ({ name, count }));

  const maxCount = sorted[0]?.count || 1;

  const handleBarClick = (errorName: string) => {
    const errorRecs = errorGroups[errorName] || [];
    openModal(
      `${errorName} - ${errorRecs.length} Occurrences`,
      <div>
        <p className="text-xs text-gray-500 mb-4">
          All patients with this rejection error.
        </p>
        <div className="space-y-2">
          {errorRecs.map((r, i) => (
            <div key={i} className="bg-gray-50 rounded-lg p-3 text-sm">
              <div className="flex items-center justify-between mb-1">
                <span className="font-medium text-gray-900">
                  {r.transaction_id || `Client #${r.client_profile_id || 'Unknown'}`}
                </span>
                <span className={`text-xs px-2 py-0.5 rounded ${r.fixed ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                  {r.fixed ? 'Fixed' : 'Open'}
                </span>
              </div>
              <div className="text-xs text-gray-500 space-y-0.5">
                <div><span className="font-medium">Segment:</span> {r.segment_type || r.segment}</div>
                <div><span className="font-medium">Field:</span> {r.field_name || '-'}</div>
                <div><span className="font-medium">Error:</span> {r.error_message || r.error_code}</div>
                {r.ai_suggestion && (
                  <div className="mt-1 bg-blue-50 px-2 py-1 rounded text-blue-700">
                    <Zap className="w-3 h-3 inline mr-1" />
                    {r.ai_suggestion}
                  </div>
                )}
              </div>
              {!r.fixed && r.client_profile_id && (
                <Link
                  href={`/rejections?client=${r.client_profile_id}`}
                  className="inline-flex items-center gap-1 mt-2 text-xs text-blue-600 hover:text-blue-800 font-medium"
                >
                  <Wrench className="w-3 h-3" />
                  Fix in AdvancedMD
                </Link>
              )}
            </div>
          ))}
        </div>
      </div>,
      '#dc2626',
    );
  };

  return (
    <div className="space-y-2">
      {sorted.map((item, i) => (
        <button
          key={i}
          onClick={() => handleBarClick(item.name)}
          className="flex items-center gap-3 w-full text-left group hover:bg-gray-50 rounded p-0.5 transition-colors"
        >
          <div className="w-40 text-right flex-shrink-0">
            <span className="text-xs font-mono text-gray-600 truncate block" title={item.name}>
              {item.name.length > 25 ? item.name.slice(0, 25) + '...' : item.name}
            </span>
          </div>
          <div className="flex-1">
            <div
              className="h-7 rounded flex items-center px-2 transition-all group-hover:opacity-80"
              style={{
                width: `${Math.max((item.count / maxCount) * 100, 8)}%`,
                backgroundColor: `rgba(220, 38, 38, ${0.3 + (item.count / maxCount) * 0.7})`,
                minWidth: '32px',
              }}
            >
              <span className="text-xs font-bold text-white">{item.count}</span>
            </div>
          </div>
        </button>
      ))}
    </div>
  );
}

/* =========================================================================
   4. Submission Timeline (with drill-down)
   ========================================================================= */

function SubmissionTimeline({
  batches,
  openModal,
}: {
  batches: Batch[];
  openModal: (title: string, content: React.ReactNode, color?: string) => void;
}) {
  // Aggregate batches by date
  const dateMap: Record<string, { accepted: number; rejected: number }> = {};
  const batchesByDate: Record<string, Batch[]> = {};

  // Build date range for last 30 days
  const now = new Date();
  for (let i = 29; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const key = d.toISOString().split('T')[0];
    dateMap[key] = { accepted: 0, rejected: 0 };
    batchesByDate[key] = [];
  }

  for (const batch of batches) {
    if (!batch.created_at) continue;
    const dateKey = new Date(batch.created_at).toISOString().split('T')[0];
    if (dateMap[dateKey]) {
      if (batch.status === 'accepted') {
        dateMap[dateKey].accepted += batch.total_records || 0;
      } else if (batch.status === 'rejected') {
        dateMap[dateKey].rejected += batch.total_records || 0;
      } else {
        dateMap[dateKey].accepted += batch.total_records || 0;
      }
      batchesByDate[dateKey].push(batch);
    }
  }

  const chartData = Object.entries(dateMap).map(([date, vals]) => ({
    date: new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    fullDate: date,
    Accepted: vals.accepted,
    Rejected: vals.rejected,
  }));

  const hasData = chartData.some(d => d.Accepted > 0 || d.Rejected > 0);

  if (!hasData) {
    return (
      <div className="text-center py-12 text-gray-400">
        <TrendingUp className="w-10 h-10 mx-auto mb-2 opacity-50" />
        <p className="text-sm">No submission data in the last 30 days</p>
        <p className="text-xs text-gray-300 mt-1">Timeline will populate as batches are processed</p>
      </div>
    );
  }

  const handleChartClick = (data: any) => {
    if (!data || !data.activePayload || !data.activePayload[0]) return;
    const payload = data.activePayload[0].payload;
    const fullDate = payload.fullDate;
    const dateBatches = batchesByDate[fullDate] || [];
    const displayDate = new Date(fullDate).toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });

    openModal(
      `Activity on ${displayDate}`,
      <div>
        <div className="flex gap-4 mb-4">
          <div className="bg-green-50 rounded-lg px-3 py-2 flex-1 text-center">
            <div className="text-lg font-bold text-green-700">{payload.Accepted}</div>
            <div className="text-xs text-green-600">Accepted</div>
          </div>
          <div className="bg-red-50 rounded-lg px-3 py-2 flex-1 text-center">
            <div className="text-lg font-bold text-red-700">{payload.Rejected}</div>
            <div className="text-xs text-red-600">Rejected</div>
          </div>
        </div>
        {dateBatches.length === 0 ? (
          <div className="text-center py-6 text-gray-400 text-sm">
            No batch details available for this date.
          </div>
        ) : (
          <div className="space-y-3">
            {dateBatches.map(b => {
              const passRate = b.total_records > 0
                ? Math.round(((b.accepted_records || 0) / b.total_records) * 100)
                : b.status === 'accepted' ? 100 : 0;
              return (
                <div key={b.id} className="bg-gray-50 rounded-lg p-3">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-mono text-sm font-medium text-gray-800">{b.batch_number}</span>
                    <StatusBadge status={b.status} />
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs text-gray-600">
                    <div>
                      <span className="text-gray-400">File:</span>
                      <span className="ml-1">{b.file_name || b.file_type}</span>
                    </div>
                    <div>
                      <span className="text-gray-400">Records:</span>
                      <span className="ml-1 font-medium">{b.total_records}</span>
                    </div>
                    <div>
                      <span className="text-gray-400">Pass Rate:</span>
                      <span className="ml-1 font-medium">{passRate}%</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>,
    );
  };

  return (
    <ResponsiveContainer width="100%" height={260}>
      <AreaChart
        data={chartData}
        margin={{ top: 5, right: 20, left: 0, bottom: 5 }}
        onClick={handleChartClick}
        style={{ cursor: 'pointer' }}
      >
        <defs>
          <linearGradient id="gradAccepted" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#16a34a" stopOpacity={0.3} />
            <stop offset="95%" stopColor="#16a34a" stopOpacity={0} />
          </linearGradient>
          <linearGradient id="gradRejected" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#dc2626" stopOpacity={0.3} />
            <stop offset="95%" stopColor="#dc2626" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
        <XAxis
          dataKey="date"
          tick={{ fontSize: 11, fill: '#94a3b8' }}
          tickLine={false}
          interval="preserveStartEnd"
        />
        <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
        <Tooltip
          contentStyle={{ borderRadius: '8px', border: '1px solid #e5e7eb', fontSize: '13px' }}
        />
        <Legend wrapperStyle={{ fontSize: '12px' }} />
        <Area
          type="monotone"
          dataKey="Accepted"
          stroke="#16a34a"
          strokeWidth={2}
          fill="url(#gradAccepted)"
        />
        <Area
          type="monotone"
          dataKey="Rejected"
          stroke="#dc2626"
          strokeWidth={2}
          fill="url(#gradRejected)"
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

/* =========================================================================
   5. ROADS File Activity Log (with expanded drill-down)
   ========================================================================= */

function ActivityLogTable({
  batches,
  expandedBatch,
  onToggle,
  rejections,
  openModal,
}: {
  batches: Batch[];
  expandedBatch: number | null;
  onToggle: (id: number | null) => void;
  rejections: Rejection[];
  openModal: (title: string, content: React.ReactNode, color?: string) => void;
}) {
  const handleRowClick = (batch: Batch) => {
    const batchRejections = rejections.filter(r => r.batch_id === batch.id);

    openModal(
      `Batch ${batch.batch_number} Details`,
      <div>
        {/* File Info */}
        <div className="bg-gray-50 rounded-lg p-4 mb-4">
          <h4 className="text-sm font-semibold text-gray-700 mb-3">File Information</h4>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <span className="text-gray-400 block">File Name</span>
              <span className="font-mono text-gray-700">{batch.file_name || `${batch.file_type}_${batch.batch_number}`}</span>
            </div>
            <div>
              <span className="text-gray-400 block">File Type</span>
              <span className="text-gray-700">{batch.file_type}</span>
            </div>
            <div>
              <span className="text-gray-400 block">Facility ID</span>
              <span className="font-mono text-gray-700">{batch.facility_id || '-'}</span>
            </div>
            <div>
              <span className="text-gray-400 block">Created</span>
              <span className="text-gray-700">
                {batch.created_at ? new Date(batch.created_at).toLocaleString() : '-'}
              </span>
            </div>
            <div>
              <span className="text-gray-400 block">Total Records</span>
              <span className="font-bold text-gray-700">{batch.total_records}</span>
            </div>
            <div>
              <span className="text-gray-400 block">Total Transactions</span>
              <span className="font-bold text-gray-700">{batch.total_transactions}</span>
            </div>
          </div>
        </div>

        {/* Status */}
        <div className="flex items-center gap-3 mb-4">
          <span className="text-sm text-gray-600">Status:</span>
          <StatusBadge status={batch.status} />
          {batch.is_certification && (
            <span className="text-xs text-yellow-700 bg-yellow-100 px-2 py-0.5 rounded font-medium">CERT</span>
          )}
        </div>

        {/* Transaction breakdown (rejections for this batch) */}
        {batchRejections.length > 0 && (
          <div className="mb-4">
            <h4 className="text-sm font-semibold text-gray-700 mb-2">
              Transaction Errors ({batchRejections.length})
            </h4>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {batchRejections.map(r => (
                <div key={r.id} className="bg-red-50 rounded-lg p-3 text-xs">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-mono font-medium text-red-800">{r.transaction_id || '-'}</span>
                    <span className={`px-2 py-0.5 rounded ${r.fixed ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                      {r.fixed ? 'Fixed' : 'Open'}
                    </span>
                  </div>
                  <div className="text-red-600">
                    {r.segment_type || r.segment}.{r.field_name}: {r.error_message}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Action links */}
        <div className="flex gap-2 mt-4 pt-4 border-t">
          {batch.results_xml_path && (
            <span className="inline-flex items-center gap-1 text-xs text-blue-600 bg-blue-50 px-3 py-1.5 rounded-lg font-medium">
              <FileText className="w-3 h-3" />
              results.xml available
            </span>
          )}
          {batch.status === 'rejected' && (
            <Link
              href="/rejections"
              className="inline-flex items-center gap-1 text-xs text-white bg-red-600 px-3 py-1.5 rounded-lg font-medium hover:bg-red-700 transition-colors"
            >
              <RefreshCw className="w-3 h-3" />
              View Rejection Queue
            </Link>
          )}
        </div>
      </div>,
    );
  };

  return (
    <table className="w-full text-sm">
      <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
        <tr>
          <th className="px-4 py-2.5 text-left w-8"></th>
          <th className="px-4 py-2.5 text-left">File Name</th>
          <th className="px-4 py-2.5 text-left">Date</th>
          <th className="px-4 py-2.5 text-center">Records</th>
          <th className="px-4 py-2.5 text-center">Accepted</th>
          <th className="px-4 py-2.5 text-center">Rejected</th>
          <th className="px-4 py-2.5 text-left">Pass Rate</th>
          <th className="px-4 py-2.5 text-left">Status</th>
        </tr>
      </thead>
      {batches.map((b, i) => {
          const isExpanded = expandedBatch === b.id;
          const accepted = b.accepted_records ?? (b.status === 'accepted' ? b.total_records : 0);
          const rejected = b.rejected_records ?? (b.status === 'rejected' ? b.total_records : 0);
          const total = b.total_records || 1;
          const passRate = total > 0 && (b.status === 'accepted' || b.status === 'rejected')
            ? Math.round((accepted / total) * 100)
            : b.status === 'accepted' ? 100 : b.status === 'rejected' ? 0 : null;

          return (
            <tbody key={b.id}>
              <tr
                className={`border-t border-gray-50 cursor-pointer hover:bg-gray-50 transition-colors ${
                  i % 2 === 0 ? 'bg-white' : 'bg-gray-50/50'
                }`}
                onClick={() => onToggle(isExpanded ? null : b.id)}
              >
                <td className="px-4 py-2.5 text-gray-400">
                  {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </td>
                <td className="px-4 py-2.5">
                  <span className="font-mono text-xs text-gray-700">{b.batch_number}</span>
                  {b.is_certification && (
                    <span className="ml-2 text-xs text-yellow-700 bg-yellow-100 px-1.5 py-0.5 rounded">CERT</span>
                  )}
                </td>
                <td className="px-4 py-2.5 text-gray-500 text-xs">
                  {b.created_at ? new Date(b.created_at).toLocaleDateString() : '-'}
                </td>
                <td className="px-4 py-2.5 text-center text-gray-700 font-medium">{b.total_records}</td>
                <td className="px-4 py-2.5 text-center text-green-700 font-medium">{accepted}</td>
                <td className="px-4 py-2.5 text-center text-red-600 font-medium">{rejected}</td>
                <td className="px-4 py-2.5">
                  {passRate !== null ? (
                    <PassRateBar rate={passRate} />
                  ) : (
                    <span className="text-xs text-gray-400">Pending</span>
                  )}
                </td>
                <td className="px-4 py-2.5">
                  <StatusBadge status={b.status} />
                </td>
              </tr>
              {isExpanded && (
                <tr className="bg-slate-50 border-t border-gray-100">
                  <td colSpan={8} className="px-6 py-4">
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs mb-4">
                      <div>
                        <span className="text-gray-400 uppercase tracking-wider">File Type</span>
                        <p className="mt-1 font-medium text-gray-700">{b.file_type}</p>
                      </div>
                      <div>
                        <span className="text-gray-400 uppercase tracking-wider">Transactions</span>
                        <p className="mt-1 font-medium text-gray-700">{b.total_transactions}</p>
                      </div>
                      <div>
                        <span className="text-gray-400 uppercase tracking-wider">Batch Number</span>
                        <p className="mt-1 font-mono font-medium text-gray-700">{b.batch_number}</p>
                      </div>
                      <div>
                        <span className="text-gray-400 uppercase tracking-wider">Created</span>
                        <p className="mt-1 font-medium text-gray-700">
                          {b.created_at ? new Date(b.created_at).toLocaleString() : '-'}
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRowClick(b);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs text-green-700 bg-green-50 hover:bg-green-100 px-3 py-1.5 rounded-lg font-medium transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      View Full Details
                    </button>
                  </td>
                </tr>
              )}
            </tbody>
          );
      })}
    </table>
  );
}

/* =========================================================================
   6. Treatment Type Distribution (horizontal bar chart)
   ========================================================================= */

function TreatmentTypeChart({
  treatmentCounts,
  clients,
  openModal,
}: {
  treatmentCounts: Record<string, number>;
  clients: ClientRecord[];
  openModal: (title: string, content: React.ReactNode, color?: string) => void;
}) {
  const data = Object.entries(treatmentCounts)
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([type, count]) => ({
      name: TREATMENT_TYPE_LABELS[type] || type,
      typeKey: type,
      count,
      fill: TREATMENT_TYPE_COLORS[type] || '#94a3b8',
    }));

  if (data.length === 0) {
    return (
      <div className="text-center py-12 text-gray-400">
        <Layers className="w-10 h-10 mx-auto mb-2 opacity-50" />
        <p className="text-sm">No treatment type data available</p>
        <p className="text-xs text-gray-300 mt-1">Client records will be categorized as they are received</p>
      </div>
    );
  }

  const handleBarClick = (entry: any) => {
    if (!entry || !entry.typeKey) return;
    const typeKey = entry.typeKey;
    const label = TREATMENT_TYPE_LABELS[typeKey] || typeKey;
    const filtered = clients.filter(c => c.treatment_type === typeKey);
    openModal(
      `${label} - ${filtered.length} Records`,
      <div>
        <p className="text-xs text-gray-500 mb-4">
          All client records with treatment type: {label}
        </p>
        <ClientRecordTable records={filtered} showViewLink />
      </div>,
      TREATMENT_TYPE_COLORS[typeKey],
    );
  };

  return (
    <ResponsiveContainer width="100%" height={Math.max(data.length * 44 + 40, 200)}>
      <BarChart
        data={data}
        layout="vertical"
        margin={{ top: 5, right: 30, left: 120, bottom: 5 }}
        onClick={(state: any) => {
          if (state && state.activePayload && state.activePayload[0]) {
            handleBarClick(state.activePayload[0].payload);
          }
        }}
        style={{ cursor: 'pointer' }}
      >
        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
        <XAxis type="number" tick={{ fontSize: 11, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
        <YAxis
          type="category"
          dataKey="name"
          tick={{ fontSize: 12, fill: '#64748b' }}
          tickLine={false}
          axisLine={false}
          width={110}
        />
        <Tooltip
          contentStyle={{ borderRadius: '8px', border: '1px solid #e5e7eb', fontSize: '13px' }}
          formatter={(value) => [Number(value).toLocaleString(), 'Records']}
        />
        <Bar dataKey="count" radius={[0, 4, 4, 0]} barSize={28}>
          {data.map((entry, i) => (
            <Cell key={i} fill={entry.fill} cursor="pointer" />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/* =========================================================================
   7. Segment Error Breakdown (stacked bar chart)
   ========================================================================= */

function SegmentErrorBreakdown({
  segmentErrors,
  rejections,
  openModal,
}: {
  segmentErrors: Record<string, Record<string, number>>;
  rejections: Rejection[];
  openModal: (title: string, content: React.ReactNode, color?: string) => void;
}) {
  const segments = Object.keys(segmentErrors);

  if (segments.length === 0) {
    return (
      <div className="text-center py-12 text-gray-400">
        <CheckCircle className="w-10 h-10 mx-auto mb-2 opacity-50 text-green-300" />
        <p className="text-sm">No segment errors</p>
        <p className="text-xs text-gray-300 mt-1">Error breakdowns per segment will appear here</p>
      </div>
    );
  }

  // Collect all error types across all segments
  const allErrorTypes = new Set<string>();
  for (const errs of Object.values(segmentErrors)) {
    for (const errType of Object.keys(errs)) {
      allErrorTypes.add(errType);
    }
  }
  const errorTypeArray = Array.from(allErrorTypes);

  // Build chart data
  const chartData = segments
    .map(seg => {
      const row: Record<string, any> = { segment: seg };
      let total = 0;
      for (const errType of errorTypeArray) {
        row[errType] = segmentErrors[seg][errType] || 0;
        total += row[errType];
      }
      row.total = total;
      return row;
    })
    .sort((a, b) => b.total - a.total);

  const handleBarClick = (data: any) => {
    if (!data || !data.activePayload || !data.activePayload[0]) return;
    const seg = data.activePayload[0].payload.segment;
    const segRejections = rejections.filter(r => (r.segment_type || r.segment) === seg);

    openModal(
      `${seg} Segment Errors - ${segRejections.length}`,
      <div>
        <p className="text-xs text-gray-500 mb-4">
          All rejection errors for the {seg} segment.
        </p>
        <div className="space-y-2">
          {segRejections.map((r, i) => (
            <div key={i} className="bg-gray-50 rounded-lg p-3 text-xs">
              <div className="flex items-center justify-between mb-1">
                <span className="font-mono font-medium text-gray-800">{r.field_name || '-'}</span>
                <span className="text-xs px-2 py-0.5 rounded bg-orange-100 text-orange-700">
                  {categorizeError(r.error_code || r.error_message || '')}
                </span>
              </div>
              <div className="text-gray-600">{r.error_message || r.error_code}</div>
              {r.transaction_id && (
                <div className="text-gray-400 mt-1">Transaction: {r.transaction_id}</div>
              )}
            </div>
          ))}
        </div>
      </div>,
      SEGMENT_COLORS[seg] || '#64748b',
    );
  };

  return (
    <ResponsiveContainer width="100%" height={Math.max(chartData.length * 44 + 60, 200)}>
      <BarChart
        data={chartData}
        layout="vertical"
        margin={{ top: 5, right: 30, left: 50, bottom: 5 }}
        onClick={handleBarClick}
        style={{ cursor: 'pointer' }}
      >
        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
        <XAxis type="number" tick={{ fontSize: 11, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
        <YAxis
          type="category"
          dataKey="segment"
          tick={{ fontSize: 12, fill: '#64748b', fontFamily: 'monospace' }}
          tickLine={false}
          axisLine={false}
          width={50}
        />
        <Tooltip
          contentStyle={{ borderRadius: '8px', border: '1px solid #e5e7eb', fontSize: '13px' }}
        />
        <Legend wrapperStyle={{ fontSize: '11px' }} />
        {errorTypeArray.map(errType => (
          <Bar
            key={errType}
            dataKey={errType}
            stackId="errors"
            fill={ERROR_TYPE_COLORS[errType] || '#94a3b8'}
            barSize={28}
            radius={[0, 0, 0, 0]}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

/* =========================================================================
   8. Correction Turnaround
   ========================================================================= */

function CorrectionTurnaround({
  avgHours,
  fastestHours,
  openCount,
  fixedRejections,
}: {
  avgHours: number;
  fastestHours: number;
  openCount: number;
  fixedRejections: Rejection[];
}) {
  // Build sparkline from fixed rejections (group by day)
  const dailyTurnaround: Record<string, { totalHours: number; count: number }> = {};
  for (const r of fixedRejections) {
    if (!r.fixed_at) continue;
    const day = new Date(r.fixed_at).toISOString().split('T')[0];
    if (!dailyTurnaround[day]) dailyTurnaround[day] = { totalHours: 0, count: 0 };
    const created = new Date(r.created_at!).getTime();
    const fixed = new Date(r.fixed_at!).getTime();
    const hours = (fixed - created) / (1000 * 60 * 60);
    if (hours >= 0) {
      dailyTurnaround[day].totalHours += hours;
      dailyTurnaround[day].count += 1;
    }
  }

  const sparkData = Object.entries(dailyTurnaround)
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-14) // last 14 days
    .map(([date, vals]) => ({
      date: new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      avgHours: vals.count > 0 ? Math.round((vals.totalHours / vals.count) * 10) / 10 : 0,
    }));

  return (
    <div>
      {/* Metric cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-center">
          <Clock className="w-5 h-5 text-blue-600 mx-auto mb-2" />
          <div className="text-2xl font-bold text-blue-900">
            {avgHours > 0 ? formatHours(avgHours) : '--'}
          </div>
          <div className="text-xs text-blue-600 mt-1">Avg Fix Turnaround</div>
        </div>
        <div className="bg-green-50 border border-green-200 rounded-xl p-4 text-center">
          <Zap className="w-5 h-5 text-green-600 mx-auto mb-2" />
          <div className="text-2xl font-bold text-green-900">
            {fastestHours > 0 ? formatHours(fastestHours) : '--'}
          </div>
          <div className="text-xs text-green-600 mt-1">Fastest Fix</div>
        </div>
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-center">
          <AlertTriangle className="w-5 h-5 text-red-600 mx-auto mb-2" />
          <div className="text-2xl font-bold text-red-900">{openCount}</div>
          <div className="text-xs text-red-600 mt-1">Open Rejections</div>
        </div>
      </div>

      {/* Sparkline */}
      {sparkData.length > 1 ? (
        <div>
          <h4 className="text-xs font-medium text-gray-500 mb-2 uppercase tracking-wider">
            Fix Turnaround Trend (hours)
          </h4>
          <ResponsiveContainer width="100%" height={100}>
            <AreaChart data={sparkData} margin={{ top: 5, right: 10, left: 10, bottom: 5 }}>
              <defs>
                <linearGradient id="gradTurnaround" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
              <YAxis hide />
              <Tooltip
                contentStyle={{ borderRadius: '8px', border: '1px solid #e5e7eb', fontSize: '12px' }}
                formatter={(value) => [`${value}h`, 'Avg Turnaround']}
              />
              <Area
                type="monotone"
                dataKey="avgHours"
                stroke="#3b82f6"
                strokeWidth={2}
                fill="url(#gradTurnaround)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="text-center py-4 text-gray-400 text-xs">
          Turnaround trend will appear after corrections are processed
        </div>
      )}
    </div>
  );
}

/* =========================================================================
   Client Record Table (shared for drill-down modals)
   ========================================================================= */

function ClientRecordTable({
  records,
  showViewLink,
}: {
  records: ClientRecord[];
  showViewLink?: boolean;
}) {
  if (records.length === 0) {
    return (
      <div className="text-center py-6 text-gray-400 text-sm">
        No records found.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead className="bg-gray-100 text-gray-500 uppercase">
          <tr>
            <th className="px-3 py-2 text-left">Client ID</th>
            <th className="px-3 py-2 text-left">Name</th>
            <th className="px-3 py-2 text-left">Treatment Type</th>
            <th className="px-3 py-2 text-left">Status</th>
            <th className="px-3 py-2 text-left">Last Updated</th>
            {showViewLink && <th className="px-3 py-2 text-left w-16"></th>}
          </tr>
        </thead>
        <tbody>
          {records.slice(0, 50).map((r, i) => (
            <tr key={r.id || i} className="border-t border-gray-100 hover:bg-gray-50">
              <td className="px-3 py-2 font-mono text-gray-700">{r.client_id}</td>
              <td className="px-3 py-2 text-gray-800">{r.last_name}, {r.first_name}</td>
              <td className="px-3 py-2">
                <span
                  className="inline-block px-2 py-0.5 rounded text-xs font-medium"
                  style={{
                    backgroundColor: `${TREATMENT_TYPE_COLORS[r.treatment_type] || '#94a3b8'}20`,
                    color: TREATMENT_TYPE_COLORS[r.treatment_type] || '#64748b',
                  }}
                >
                  {TREATMENT_TYPE_LABELS[r.treatment_type] || r.treatment_type}
                </span>
              </td>
              <td className="px-3 py-2">
                <StatusBadge status={r.submission_status} />
              </td>
              <td className="px-3 py-2 text-gray-500">
                {r.updated_at ? new Date(r.updated_at).toLocaleDateString() : '-'}
              </td>
              {showViewLink && (
                <td className="px-3 py-2">
                  <Link
                    href={`/clients/${r.id}`}
                    className="text-green-600 hover:text-green-800"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Eye className="w-3.5 h-3.5" />
                  </Link>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {records.length > 50 && (
        <div className="text-center py-2 text-xs text-gray-400">
          Showing 50 of {records.length} records
        </div>
      )}
    </div>
  );
}

/* =========================================================================
   Pass Rate Bar
   ========================================================================= */

function PassRateBar({ rate }: { rate: number }) {
  const color = rate >= 90 ? 'bg-green-500' : rate >= 70 ? 'bg-amber-500' : 'bg-red-500';
  const textColor = rate >= 90 ? 'text-green-700' : rate >= 70 ? 'text-amber-700' : 'text-red-700';

  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-2 bg-gray-200 rounded-full overflow-hidden max-w-[80px]">
        <div
          className={`h-full rounded-full ${color} transition-all duration-300`}
          style={{ width: `${rate}%` }}
        />
      </div>
      <span className={`text-xs font-bold ${textColor}`}>{rate}%</span>
    </div>
  );
}

/* =========================================================================
   Loading Skeletons
   ========================================================================= */

function SkeletonBar() {
  return (
    <div className="space-y-3 animate-pulse">
      {[100, 80, 60, 40].map((w, i) => (
        <div key={i} className="flex items-center gap-4">
          <div className="w-40 h-4 bg-gray-200 rounded ml-auto" />
          <div className="flex-1">
            <div className="h-10 bg-gray-200 rounded-lg" style={{ width: `${w}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

function SkeletonDonut() {
  return (
    <div className="flex flex-col items-center animate-pulse">
      <div className="w-44 h-44 rounded-full border-[16px] border-gray-200 mb-4" />
      <div className="space-y-2 w-full">
        {[1, 2, 3].map(i => (
          <div key={i} className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-gray-200" />
            <div className="h-3 bg-gray-200 rounded flex-1" />
          </div>
        ))}
      </div>
    </div>
  );
}

function SkeletonBars() {
  return (
    <div className="space-y-3 animate-pulse">
      {[90, 70, 55, 40, 25].map((w, i) => (
        <div key={i} className="flex items-center gap-3">
          <div className="w-40 h-3 bg-gray-200 rounded" />
          <div className="flex-1">
            <div className="h-7 bg-gray-200 rounded" style={{ width: `${w}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

/* =========================================================================
   Shared Components
   ========================================================================= */

function StatsCard({
  title,
  value,
  subtitle,
  icon: Icon,
  color,
}: {
  title: string;
  value: string;
  subtitle?: string;
  icon: React.ComponentType<{ className?: string }>;
  color: 'green' | 'blue' | 'indigo' | 'red' | 'yellow';
}) {
  const styles: Record<string, string> = {
    green: 'bg-green-50 border-green-200',
    blue: 'bg-blue-50 border-blue-200',
    indigo: 'bg-indigo-50 border-indigo-200',
    red: 'bg-red-50 border-red-200',
    yellow: 'bg-yellow-50 border-yellow-200',
  };
  const iconStyles: Record<string, string> = {
    green: 'text-green-600',
    blue: 'text-blue-600',
    indigo: 'text-indigo-600',
    red: 'text-red-600',
    yellow: 'text-yellow-600',
  };

  return (
    <div className={`rounded-xl border p-4 ${styles[color]} shadow-sm`}>
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm font-medium text-gray-600">{title}</span>
        <Icon className={`w-5 h-5 ${iconStyles[color]}`} />
      </div>
      <div className="text-2xl font-bold text-gray-900">{value}</div>
      {subtitle && <div className="text-xs text-gray-500 mt-1">{subtitle}</div>}
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    pending: 'bg-yellow-100 text-yellow-800',
    generated: 'bg-blue-100 text-blue-800',
    submitted: 'bg-indigo-100 text-indigo-800',
    accepted: 'bg-green-100 text-green-800',
    rejected: 'bg-red-100 text-red-800',
    fixed: 'bg-amber-100 text-amber-800',
  };
  return (
    <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${styles[status] || 'bg-gray-100 text-gray-800'}`}>
      {status}
    </span>
  );
}
