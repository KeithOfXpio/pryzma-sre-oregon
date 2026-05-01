'use client';

/**
 * Dashboard — SRE Command Center
 *
 * Shows all active submission paths simultaneously (ADT HL7, VIDES Assessment,
 * future ISP). Each path has its own section with stat cards, recent batches,
 * and quick actions. Quick action links carry the path segment (/adt, /vides)
 * so SubmissionTypeContext auto-updates on navigation — no explicit mode switch needed.
 *
 * Data: both ADT and VIDES fetched in parallel on mount; toggling the NavBar
 * type selector does NOT re-fetch or re-render the path sections.
 *
 * Path section visibility is driven by availableTypes from SubmissionTypeContext
 * (database-backed via customer_submission_types table). Falls back to showing
 * both ADT and VIDES if types have not yet loaded.
 */

import { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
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
  HelpCircle,
  X,
  Bot,
  Shield,
  Send,
  Search,
} from 'lucide-react';
import { useRole } from '@/lib/role-context';
import { useSubmissionType } from '@/lib/submission-type-context';

// ── AI Explainer content ───────────────────────────────────────────────────────

const EXPLAINERS: Record<string, { title: string; explanation: string; details?: string[] }> = {
  'NextGen EHR': {
    title: 'NextGen EHR - Source System',
    explanation: 'NextGen is the Electronic Health Record system used by Fairfax-Falls Church CSB. This is where all patient data originates - demographics, visits, diagnoses, substance use assessments, and insurance information.',
    details: [
      'All data corrections must be made in NextGen first',
      'Changes trigger automatic detection for next batch',
      'Pryzma extracts data via NextGen API or database views',
    ],
  },
  'Validate': {
    title: 'Validation Engine - 70+ DBHDS Rules',
    explanation: 'Before data is sent to the state, it must pass 70+ validation rules defined by Virginia DBHDS. Rules check for required fields, valid code values, date logic, and cross-field consistency.',
    details: [
      'FATAL errors block the record from submission',
      'Warnings are logged but allow submission',
      'Each rule references specific DBHDS spec section',
    ],
  },
  'Transform': {
    title: 'Code Transformation & Mapping',
    explanation: 'NextGen stores data in its own format. DBHDS requires specific coded values (like "01A" for Male instead of "M"). This stage maps source values to state-required codes.',
    details: [
      'Gender: M → 01A, F → 02A',
      'Race codes mapped to DBHDS table',
      'Drug types converted to TEDS codes',
    ],
  },
  'Build HL7': {
    title: 'HL7 v2.8 Message Generation',
    explanation: 'Health Level 7 (HL7) is the healthcare data exchange standard. We generate ADT (Admit/Discharge/Transfer) messages in HL7 v2.8 format with segments: MSH, EVN, PID, PV1, ZAA, DG1, IN1.',
    details: [
      'Each patient/visit becomes one HL7 message',
      'Messages are batched together for transmission',
      'Unique Message Control ID for tracking ACK/NAK',
    ],
  },
  'Mirth': {
    title: 'Mirth Connect - Integration Engine',
    explanation: 'Mirth Connect is the middleware that handles secure transmission to DBHDS. It manages SFTP connections, message queuing, retry logic, and ACK/NAK response processing.',
    details: [
      'Secure SFTP transmission to state',
      'Automatic retry on connection failure',
      'ACK responses processed back to Pryzma',
    ],
  },
  'DBHDS': {
    title: 'Virginia DBHDS - State Agency',
    explanation: 'Department of Behavioral Health and Developmental Services. They receive and process all behavioral health data from Virginia Community Services Boards for state reporting and federal TEDS compliance.',
    details: [
      'Processes submissions within 24-48 hours',
      'Returns ACK (accepted) or NAK (rejected)',
      'Maintains EDW (Enterprise Data Warehouse)',
    ],
  },
  'A01': {
    title: 'A01 - Admission Message',
    explanation: 'Sent when a new patient is admitted to services. This is the primary message type - it creates the initial record in the state system and includes all demographic, clinical, and insurance data.',
    details: [
      'Required: PID, PV1, ZAA segments',
      'Optional: Multiple DG1, IN1 segments',
      'Must be sent before any A08 updates',
    ],
  },
  'A03': {
    title: 'A03 - Discharge Message',
    explanation: 'Sent when a patient is discharged from services. Includes discharge date, discharge status (completed, dropped out, transferred, etc.), and final clinical data.',
    details: [
      'Required: Discharge date (PV1-45)',
      'Required: Discharge status code (PV1-36)',
      'Closes the episode in state system',
    ],
  },
  'A05': {
    title: 'A05 - Pre-Admit Message',
    explanation: 'Optional message for pre-registration before formal admission. Used when scheduling a patient for future admission to reserve a slot in the state system.',
    details: [
      'Not commonly used by CSBs',
      'Can be converted to A01 on actual admit',
      'Useful for planned admissions',
    ],
  },
  'A08': {
    title: 'A08 - Update Message',
    explanation: 'Sent when patient information changes after initial admission. Used to update demographics, add diagnoses, change insurance, or modify clinical assessments.',
    details: [
      'Requires existing A01 in state system',
      'Only changed fields need values',
      'Can be sent multiple times per episode',
    ],
  },
  'MSH': {
    title: 'MSH - Message Header Segment',
    explanation: 'The first segment in every HL7 message. Contains message metadata: sending/receiving applications, message type, control ID, processing ID, and HL7 version.',
    details: [
      'MSH-4: Sending Facility = "23A" (our CSB code)',
      'MSH-9: Message Type (ADT^A01, etc.)',
      'MSH-10: Unique Message Control ID',
    ],
  },
  'EVN': {
    title: 'EVN - Event Segment',
    explanation: 'Contains event-specific information: event type code, recorded datetime, planned datetime, and reason code.',
    details: [
      'EVN-1: Event Type (A01, A03, etc.)',
      'EVN-2: Recorded Date/Time',
      'EVN-6: Event Occurred timestamp',
    ],
  },
  'PID': {
    title: 'PID - Patient Identification Segment',
    explanation: 'Core patient demographics: consumer ID, name, DOB, gender, race, SSN, address, phone.',
    details: [
      'PID-3: Consumer ID (our unique patient ID)',
      'PID-5: Patient Name (Last^First^Middle)',
      'PID-8: Gender Code (01A, 02A, etc.)',
    ],
  },
  'PV1': {
    title: 'PV1 - Patient Visit Segment',
    explanation: 'Visit-level information: visit number, patient class, admission/discharge dates, referral source, attending provider, and discharge status.',
    details: [
      'PV1-19: Visit Number (episode identifier)',
      'PV1-44: Admit Date/Time',
      'PV1-45: Discharge Date/Time',
    ],
  },
  'ZAA': {
    title: 'ZAA - Behavioral Health Custom Segment',
    explanation: 'Virginia-specific segment with 52 fields for behavioral health data: residence type, education, employment, substance use details, pregnancy status, gender identity, SMI/SED status, and clinical assessments.',
    details: [
      'ZAA-1 to ZAA-5: Demographics/Social',
      'ZAA-6 to ZAA-17: Substance Use (Primary/Secondary/Tertiary)',
      'ZAA-20 to ZAA-52: Clinical Assessments',
    ],
  },
  'DG1': {
    title: 'DG1 - Diagnosis Segment',
    explanation: 'ICD-10 diagnosis codes for the patient. Can repeat for multiple diagnoses. V2.1 UPDATE: DG1-6 Diagnosis Type is now REQUIRED.',
    details: [
      'DG1-3: ICD-10 Diagnosis Code',
      'DG1-4: Diagnosis Description',
      'DG1-6: Diagnosis Type - NOW REQUIRED (A/F/W/D)',
    ],
  },
  'ZBB': {
    title: 'ZBB - Preadmission Screening Segment (V2.1 NEW)',
    explanation: 'NEW in V2.1: A 16-field segment for preadmission screening data. Required for A01 and A05 messages.',
    details: [
      'ZBB-1: Screening Status (P=Pending, C=Complete)',
      'ZBB-16: Disposition (D=Discharged, A=Admitted, R=Referred)',
      'BREAKING CHANGE: Requires NextGen EHR updates',
    ],
  },
  'IN1': {
    title: 'IN1 - Insurance Segment',
    explanation: 'Insurance/payer information. Can repeat for multiple insurance plans.',
    details: [
      'IN1-2: Insurance Plan ID',
      'IN1-3: Insurance Company ID',
      'IN1-15: Insurance Type Code',
    ],
  },
  'Total Patients': {
    title: 'Total Patients in System',
    explanation: 'Count of all unique patients currently in the Pryzma database. Each patient has a unique Consumer ID.',
    details: [
      'Includes active and discharged patients',
      'Consumer ID format: CSB-XXXXX',
      'Synced from NextGen EHR',
    ],
  },
  'Admissions (A01)': {
    title: 'Admission Records (A01 Messages)',
    explanation: 'Count of A01 admission messages generated. Each represents a new service episode.',
    details: [
      'One A01 per patient per episode',
      'Required before any updates (A08)',
      'Creates record in state EDW',
    ],
  },
  'Updates (A08)': {
    title: 'Updates (A08) - Record Modifications',
    explanation: 'A08 messages are sent when a patient\'s demographics, diagnosis, insurance, or visit details change during an active episode.',
    details: [
      'Triggered by any change in NextGen during an open episode',
      'Multiple A08s per patient are common and expected',
    ],
  },
  'Discharges (A03)': {
    title: 'Discharge Records (A03 Messages)',
    explanation: 'Count of A03 discharge messages generated. Each represents a completed or terminated service episode.',
    details: [
      'Closes episode in state system',
      'Requires discharge date and status',
    ],
  },
  'Pending Records': {
    title: 'Pending Records for Processing',
    explanation: 'Records that have been created or modified in NextGen but not yet processed into HL7 messages.',
    details: [
      'Processed at next batch run',
      'Can force immediate processing',
    ],
  },
  'Pending Rejections': {
    title: 'Pending Rejection Queue',
    explanation: 'Records that failed validation or were rejected by DBHDS and need correction.',
    details: [
      'Must be fixed in NextGen EHR',
      'Will be resubmitted in next batch',
    ],
  },
  '70+ DBHDS Business Rules': {
    title: 'DBHDS Business Rule Validation',
    explanation: 'Virginia DBHDS defines over 70 specific business rules that all submitted data must pass.',
    details: [
      'Rules numbered BV-001 through BV-070+',
      'FATAL rules block submission, WARNING rules are logged',
    ],
  },
  'Required field validation': {
    title: 'Required Field Validation',
    explanation: 'Certain fields must always have values for DBHDS to accept the record.',
    details: [
      'Consumer ID, DOB, Gender always required',
      'Primary diagnosis required for all submissions',
    ],
  },
  'Code table lookups': {
    title: 'Code Table Validation',
    explanation: 'DBHDS uses specific coded values for categorical data. Values must exactly match the published code tables.',
    details: [
      'Gender codes: 01A (Male), 02A (Female), 03A (Non-binary)',
      'Drug codes: 01A-21A',
    ],
  },
  'Cross-field logic checks': {
    title: 'Cross-Field Logic Validation',
    explanation: 'Some validation rules check relationships between multiple fields.',
    details: [
      'Pregnancy status vs Gender check',
      'Discharge date must be after admission date',
    ],
  },
  'Date range validation': {
    title: 'Date Range Validation',
    explanation: 'Dates must fall within acceptable ranges. Future dates are rejected.',
    details: [
      'No future admission or discharge dates',
      'Discharge date >= Admission date',
    ],
  },
  'AA': {
    title: 'AA - Application Accept',
    explanation: 'DBHDS has accepted the HL7 message. The record has been successfully processed and added to the state EDW.',
    details: ['Record now in state system', 'No errors or warnings'],
  },
  'AE': {
    title: 'AE - Application Error (Warning)',
    explanation: 'DBHDS accepted the message but with warnings. The record was processed but there are non-critical issues.',
    details: ['Record accepted with warnings', 'Should review and correct if possible'],
  },
  'AR': {
    title: 'AR - Application Reject (Fatal)',
    explanation: 'DBHDS rejected the HL7 message due to fatal errors. The record was NOT processed and must be corrected and resubmitted.',
    details: ['Record NOT in state system', 'Must fix in NextGen EHR', 'Check rejection queue for details'],
  },
  'Pre-flight validation': {
    title: 'Pre-flight Validation Errors',
    explanation: 'Errors caught by Pryzma BEFORE data is sent to DBHDS. Fixing these prevents state rejections.',
    details: ['Caught before submission to state', 'Fix in NextGen before submission'],
  },
  'State NAK rejections': {
    title: 'State NAK Rejections',
    explanation: 'Errors returned by DBHDS AFTER submission. Higher priority than pre-flight errors.',
    details: ['Rejected by state after submission', 'Must fix in NextGen and resubmit'],
  },
};

// ── Types ─────────────────────────────────────────────────────────────────────

interface DashboardStats {
  totalPatients: number;
  totalAdmissions: number;
  totalUpdates: number;
  totalDischarges: number;
  pendingRecords: number;
  lastBatchTime: string | null;
  nextBatchTime: string | null;
  recentErrors: number;
  totalPendingRejections: number;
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

interface VidesBatch {
  id: number;
  batch_id: string;
  status: string;
  total_assessments: number;
  adult_count: number;
  child_count: number;
  infant_count: number;
  accepted_count: number;
  rejected_count: number;
  sftp_file_path: string | null;
  completed_at: string | null;
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function Dashboard() {
  const [stats, setStats]                       = useState<DashboardStats | null>(null);
  const [recentBatches, setRecentBatches]       = useState<RecentBatch[]>([]);
  const [videsRecentBatches, setVidesRecentBatches] = useState<VidesBatch[]>([]);
  const [videsStatus, setVidesStatus]           = useState<{
    uniquePatientCount: number;
    adultCount: number;
    childCount: number;
    infantCount: number;
    pendingAssessments: number;
  } | null>(null);
  const [loading, setLoading]                   = useState(true);
  const [activeExplainer, setActiveExplainer]   = useState<string | null>(null);
  const [explainerMode, setExplainerMode]       = useState(false);

  const { isAdmin, currentAgency, currentCustomer, brandColor } = useRole();
  const { availableTypes, loading: typesLoading } = useSubmissionType();

  const agencyName   = currentCustomer?.agency_name            || 'DBHDS';
  const customerName = currentCustomer?.name                   || 'Fairfax-Falls Church CSB';

  // Which sections to show — database-driven; fall back to both while loading
  const hasAdt   = typesLoading || availableTypes.length === 0
    || availableTypes.some(t => t.submission_type === 'adt');
  const hasVides = typesLoading || availableTypes.length === 0
    || availableTypes.some(t => t.submission_type === 'vides');

  function showExplainer(term: string, e?: React.MouseEvent) {
    if (!explainerMode) return;
    e?.preventDefault();
    e?.stopPropagation();
    setActiveExplainer(term);
  }

  useEffect(() => { fetchDashboardData(); }, []);

  async function fetchDashboardData() {
    try {
      const [statsRes, videsRes, videsStatusRes] = await Promise.all([
        fetch('/api/stats'),
        fetch('/api/batches/vides'),
        fetch('/api/etl/status/vides'),
      ]);

      if (statsRes.ok) {
        const data = await statsRes.json();
        setStats({
          totalPatients:         data.totalPatients         || 0,
          totalAdmissions:       data.totalAdmissions       || 0,
          totalUpdates:          data.totalUpdates          || 0,
          totalDischarges:       data.totalDischarges       || 0,
          pendingRecords:        data.pendingRecords        || 0,
          lastBatchTime:         data.lastBatchTime         || null,
          nextBatchTime:         data.nextBatchTime         || null,
          recentErrors:          data.recentErrors          || 0,
          totalPendingRejections: data.totalPendingRejections || 0,
        });
        setRecentBatches(data.recentBatches || []);
      }

      if (videsRes.ok) {
        const videsData = await videsRes.json();
        setVidesRecentBatches((videsData.batches || []).slice(0, 5));
      }

      if (videsStatusRes.ok) {
        const vs = await videsStatusRes.json();
        setVidesStatus({
          uniquePatientCount: vs.uniquePatientCount || 0,
          adultCount:         vs.adultCount         || 0,
          childCount:         vs.childCount         || 0,
          infantCount:        vs.infantCount        || 0,
          pendingAssessments: vs.pendingAssessments || 0,
        });
      }
    } catch (error) {
      console.error('Failed to fetch dashboard data:', error);
    } finally {
      setLoading(false);
    }
  }

  // ── Stat card definitions ──────────────────────────────────────────────────

  const adtStatCards = [
    { title: 'Total Patients',    value: stats?.totalPatients          || 0, icon: Users,         color: 'bg-blue-500',  link: '/admission' },
    { title: 'Admissions (A01)', value: stats?.totalAdmissions        || 0, icon: FileText,      color: 'bg-indigo-500',link: '/batches/adt' },
    { title: 'Updates (A08)',    value: stats?.totalUpdates           || 0, icon: FileText,      color: 'bg-violet-500',link: '/batches/adt' },
    { title: 'Discharges (A03)', value: stats?.totalDischarges        || 0, icon: FileText,      color: 'bg-indigo-400',link: '/batches/adt' },
    { title: 'Pending Records',  value: stats?.pendingRecords         || 0, icon: Clock,         color: stats?.pendingRecords ? 'bg-amber-500' : 'bg-gray-400', link: '/pending/adt' },
    { title: 'Rejections',       value: stats?.totalPendingRejections || 0, icon: AlertTriangle, color: stats?.totalPendingRejections ? 'bg-red-500' : 'bg-gray-400', link: '/rejections',
      subtitle: `New (24h): ${stats?.recentErrors || 0}` },
  ];

  const videsStatCards = [
    { title: 'Individuals',         value: videsStatus?.uniquePatientCount || 0, icon: Users,         color: 'bg-teal-600',  link: '/pending/vides' },
    { title: 'Adult Assessments',  value: videsStatus?.adultCount         || 0, icon: FileText,      color: 'bg-teal-600',  link: '/batches/vides' },
    { title: 'Child Assessments',  value: videsStatus?.childCount         || 0, icon: FileText,      color: 'bg-teal-500',  link: '/batches/vides' },
    { title: 'Infant Assessments', value: videsStatus?.infantCount        || 0, icon: FileText,      color: 'bg-teal-400',  link: '/batches/vides' },
    { title: 'Unprocessed',        value: videsStatus?.pendingAssessments || 0, icon: Clock,         color: videsStatus?.pendingAssessments ? 'bg-amber-500' : 'bg-gray-400', link: '/pending/vides' },
    { title: 'Rejections',         value: 0,                                     icon: AlertTriangle, color: 'bg-gray-400',  link: '/rejections' },
  ];

  // ── Shared stat card renderer ──────────────────────────────────────────────

  function StatCard({ card }: { card: typeof adtStatCards[0] }) {
    return (
      <div
        onClick={(e) => explainerMode ? showExplainer(card.title, e) : null}
        className={`bg-white rounded-lg border border-gray-100 shadow-sm p-4 hover:shadow-md transition-all ${
          explainerMode ? 'cursor-help ring-2 ring-yellow-400 ring-offset-2' : ''
        }`}
      >
        <Link href={explainerMode ? '#' : card.link} onClick={(e) => explainerMode && e.preventDefault()}>
          <div className="flex items-center justify-between mb-2">
            <div className={`${card.color} p-2 rounded-lg`}>
              <card.icon className="w-5 h-5 text-white" />
            </div>
            {explainerMode
              ? <HelpCircle className="w-4 h-4 text-yellow-500" />
              : <ArrowRight className="w-3 h-3 text-gray-400" />
            }
          </div>
          <div className="text-2xl font-bold text-gray-900">
            {loading ? '—' : card.value.toLocaleString()}
          </div>
          <div className="text-xs font-semibold text-gray-600 mt-0.5">{card.title}</div>
          {'subtitle' in card && card.subtitle && (
            <div className="text-xs text-gray-400 mt-0.5">{card.subtitle}</div>
          )}
        </Link>
      </div>
    );
  }

  // ── Batch status icon ──────────────────────────────────────────────────────

  function BatchIcon({ status }: { status: string }) {
    if (status === 'completed') return <CheckCircle className="w-4 h-4 text-green-500 shrink-0" />;
    if (status === 'failed')    return <XCircle     className="w-4 h-4 text-red-500 shrink-0" />;
    if (status === 'partial')   return <AlertTriangle className="w-4 h-4 text-yellow-500 shrink-0" />;
    return <RefreshCw className="w-4 h-4 text-blue-500 animate-spin shrink-0" />;
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">

      {/* ── Hero ── */}
      <div
        className="rounded-xl shadow-lg p-8 mb-8 text-white"
        style={{
          background: `linear-gradient(to right, color-mix(in srgb, ${brandColor} 75%, white), ${brandColor})`,
        }}
      >
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <div className="mb-4">
              {isAdmin ? (
                <div className="bg-white rounded-lg px-4 py-2 inline-block">
                  <Image src="/NG_Logo_Final_RGB.svg" alt="NextGen Healthcare" width={180} height={40} className="h-10 w-auto" />
                </div>
              ) : (
                <div className="bg-white rounded-lg px-3 py-2 inline-block">
                  <Image src="/CSB-logo.png" alt="Fairfax-Falls Church CSB" width={200} height={60} className="h-14 w-auto" />
                </div>
              )}
            </div>
            <h1 className="text-3xl font-bold mb-1">
              {isAdmin ? 'Pryzma State Reporting Engine' : 'Your Agency Dashboard'}
            </h1>
            <p className="text-lg text-white/80 mb-4">
              {customerName} · {agencyName} · All Submission Paths
            </p>
            <div className="flex flex-wrap gap-2">
              {hasAdt && (
                <span className="px-3 py-1 rounded-full text-sm bg-black/20 font-medium">
                  ADT HL7 v2.8
                </span>
              )}
              {hasVides && (
                <span className="px-3 py-1 rounded-full text-sm bg-black/20 font-medium">
                  VIDES JSON v1.1
                </span>
              )}
              <span className="px-3 py-1 rounded-full text-sm bg-black/20">
                {currentAgency.code || 'DBHDS'} · Virginia
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-2 shrink-0">
            <button
              onClick={() => setExplainerMode(!explainerMode)}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-lg font-semibold transition-colors ${
                explainerMode
                  ? 'bg-yellow-400 text-yellow-900 hover:bg-yellow-300'
                  : 'bg-black/20 text-white hover:bg-black/30'
              }`}
            >
              <Bot className="w-5 h-5" />
              {explainerMode ? 'AI Guide: ON' : 'AI Guide: OFF'}
            </button>
            {!isAdmin && (stats?.totalPendingRejections ?? 0) > 0 && (
              <Link
                href="/rejections"
                className="flex items-center gap-2 bg-red-500 text-white px-5 py-2.5 rounded-lg font-semibold hover:bg-red-600 transition-colors animate-pulse"
              >
                <AlertTriangle className="w-5 h-5" />
                {stats!.totalPendingRejections.toLocaleString()} Rejections Need Fixes
              </Link>
            )}
            {isAdmin && (
              <Link
                href="/admission"
                className="flex items-center gap-2 bg-white text-gray-800 px-5 py-2.5 rounded-lg font-semibold hover:bg-white/90 transition-colors"
              >
                <FileText className="w-5 h-5" />
                New Admission
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* ── Rejections alert (non-admin) ── */}
      {!isAdmin && (stats?.totalPendingRejections ?? 0) > 0 && (
        <div className="bg-red-50 border-2 border-red-200 rounded-xl shadow-lg p-6 mb-8">
          <div className="flex items-start gap-4">
            <div className="bg-red-500 p-3 rounded-lg shrink-0">
              <AlertTriangle className="w-8 h-8 text-white" />
            </div>
            <div className="flex-1">
              <h2 className="text-xl font-bold text-red-800 mb-1">Rejections Needing Your Attention</h2>
              <p className="text-red-700 mb-4">
                You have <span className="font-bold">{stats!.totalPendingRejections.toLocaleString()} records</span> rejected
                by DBHDS that need corrections in NextGen.
              </p>
              <div className="flex flex-wrap gap-3">
                <Link href="/rejections" className="flex items-center gap-2 bg-red-600 text-white px-5 py-2.5 rounded-lg font-semibold hover:bg-red-700 transition-colors">
                  <AlertTriangle className="w-4 h-4" /> View Rejections
                </Link>
                <Link href="/ai-monitor" className="flex items-center gap-2 bg-purple-600 text-white px-5 py-2.5 rounded-lg font-semibold hover:bg-purple-700 transition-colors">
                  <Bot className="w-4 h-4" /> Get AI Fix Instructions
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Path sections ── */}
      <div className="space-y-8">

        {/* ── ADT HL7 section ── */}
        {hasAdt && (
          <div className="bg-white rounded-xl shadow-lg overflow-hidden">

            {/* Section header */}
            <div className="bg-indigo-600 px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-3 text-white min-w-0">
                <FileText className="w-5 h-5 shrink-0" />
                <span className="font-bold text-lg">ADT HL7 Reporting</span>
                <span className="hidden sm:inline text-xs px-2 py-0.5 bg-white/20 rounded-full font-medium">HL7 v2.8</span>
                <span className="hidden sm:inline text-xs px-2 py-0.5 bg-white/20 rounded-full font-medium">Mirth Connect</span>
                <span className="hidden md:inline text-xs px-2 py-0.5 bg-white/20 rounded-full font-medium">A01 · A03 · A05 · A08</span>
              </div>
              <Link
                href="/pipeline/adt"
                className="flex items-center gap-1 text-white/80 hover:text-white text-sm font-medium shrink-0 ml-4"
              >
                Pipeline <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="p-6">

              {/* ADT stat cards */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
                {adtStatCards.map((card) => (
                  <StatCard key={card.title} card={card} />
                ))}
              </div>

              {/* ADT recent batches + quick actions */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

                {/* Recent ADT batches */}
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-bold text-gray-900">Recent Batches</h3>
                    <Link href="/batches/adt" className="text-indigo-600 hover:text-indigo-800 text-sm font-medium">View all</Link>
                  </div>
                  {recentBatches.length === 0 ? (
                    <div className="text-center py-6 text-gray-500 bg-gray-50 rounded-lg">
                      <Clock className="w-8 h-8 mx-auto mb-2 text-gray-300" />
                      <p className="text-sm font-medium">No batches yet</p>
                      <p className="text-xs mt-1">Submit an admission to start</p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {recentBatches.slice(0, 5).map((batch) => (
                        <div key={batch.id} className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                          <BatchIcon status={batch.status} />
                          <div className="flex-1 min-w-0">
                            <div className="font-semibold text-sm text-gray-900 truncate">{batch.batch_id}</div>
                            <div className="text-xs text-gray-500">{batch.valid_records}/{batch.total_records} valid</div>
                          </div>
                          <div className="text-xs text-gray-400 text-right shrink-0">
                            {new Date(batch.completed_at).toLocaleDateString()}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* ADT quick actions */}
                <div>
                  <h3 className="font-bold text-gray-900 mb-3">Quick Actions</h3>
                  <div className="space-y-2">
                    <Link href="/pipeline/adt" className="flex items-center gap-3 p-3 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors">
                      <PlayCircle className="w-5 h-5 text-indigo-600 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-sm text-indigo-900">Run ADT Pipeline</div>
                        <div className="text-xs text-indigo-700">Build HL7 messages and submit to DBHDS</div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-indigo-400 shrink-0" />
                    </Link>
                    <Link href="/preflight/adt" className="flex items-center gap-3 p-3 bg-orange-50 hover:bg-orange-100 rounded-lg transition-colors">
                      <Shield className="w-5 h-5 text-orange-600 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-sm text-orange-900">Pre-flight Validation</div>
                        <div className="text-xs text-orange-700">Validate records before submission</div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-orange-400 shrink-0" />
                    </Link>
                    <Link href="/pending/adt" className="flex items-center gap-3 p-3 bg-amber-50 hover:bg-amber-100 rounded-lg transition-colors">
                      <Clock className="w-5 h-5 text-amber-600 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-sm text-amber-900">
                          Pending Messages
                          {(stats?.pendingRecords ?? 0) > 0 && (
                            <span className="ml-2 text-xs bg-amber-500 text-white px-1.5 py-0.5 rounded-full">{stats!.pendingRecords}</span>
                          )}
                        </div>
                        <div className="text-xs text-amber-700">Review records in the hold queue</div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-amber-400 shrink-0" />
                    </Link>
                    <Link href="/batches/adt" className="flex items-center gap-3 p-3 bg-gray-50 hover:bg-gray-100 rounded-lg transition-colors">
                      <FileText className="w-5 h-5 text-gray-600 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-sm text-gray-900">Batch History</div>
                        <div className="text-xs text-gray-500">Review past HL7 submissions</div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-gray-400 shrink-0" />
                    </Link>
                    <Link href="/rejections" className="flex items-center gap-3 p-3 bg-red-50 hover:bg-red-100 rounded-lg transition-colors">
                      <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-sm text-red-900">
                          Manage Rejections
                          {(stats?.totalPendingRejections ?? 0) > 0 && (
                            <span className="ml-2 text-xs bg-red-500 text-white px-1.5 py-0.5 rounded-full">{stats!.totalPendingRejections}</span>
                          )}
                        </div>
                        <div className="text-xs text-red-700">Fix and resubmit rejected records</div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-red-400 shrink-0" />
                    </Link>
                  </div>
                </div>
              </div>

              {/* ADT scheduler strip */}
              <div className="mt-4 p-3 bg-gray-50 rounded-lg flex items-center justify-between gap-4">
                <div className="flex items-center gap-2 text-sm text-gray-700">
                  <RefreshCw className="w-4 h-4 text-gray-400" />
                  <span className="font-medium">Scheduler:</span>
                  <span>5× Daily (7am, 10am, 1pm, 4pm, 7pm) · Processes new/changed records</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="px-2 py-0.5 bg-green-100 text-green-800 rounded-full text-xs font-bold">Active</span>
                  <Link href="/scheduler" className="text-xs text-indigo-600 hover:text-indigo-800 font-medium">Manage</Link>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── VIDES Assessment section ── */}
        {hasVides && (
          <div className="bg-white rounded-xl shadow-lg overflow-hidden">

            {/* Section header */}
            <div className="bg-teal-600 px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-3 text-white min-w-0">
                <Search className="w-5 h-5 shrink-0" />
                <span className="font-bold text-lg">VIDES Assessment Reporting</span>
                <span className="hidden sm:inline text-xs px-2 py-0.5 bg-white/20 rounded-full font-medium">JSON v1.1</span>
                <span className="hidden sm:inline text-xs px-2 py-0.5 bg-white/20 rounded-full font-medium">SFTP → WaMS</span>
                <span className="hidden md:inline text-xs px-2 py-0.5 bg-white/20 rounded-full font-medium">Adult · Child · Infant</span>
              </div>
              <Link
                href="/pipeline/vides"
                className="flex items-center gap-1 text-white/80 hover:text-white text-sm font-medium shrink-0 ml-4"
              >
                Pipeline <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="p-6">

              {/* VIDES stat cards */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
                {videsStatCards.map((card) => (
                  <StatCard key={card.title} card={card} />
                ))}
              </div>

              {/* VIDES recent batches + quick actions */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

                {/* Recent VIDES batches */}
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-bold text-gray-900">Recent Batches</h3>
                    <Link href="/batches/vides" className="text-teal-600 hover:text-teal-800 text-sm font-medium">View all</Link>
                  </div>
                  {videsRecentBatches.length === 0 ? (
                    <div className="text-center py-6 text-gray-500 bg-gray-50 rounded-lg">
                      <Clock className="w-8 h-8 mx-auto mb-2 text-gray-300" />
                      <p className="text-sm font-medium">No VIDES batches yet</p>
                      <p className="text-xs mt-1">Run the VIDES pipeline to submit your first batch</p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {videsRecentBatches.map((batch) => (
                        <div key={batch.id} className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                          <BatchIcon status={batch.status} />
                          <div className="flex-1 min-w-0">
                            <div className="font-semibold text-sm text-gray-900 truncate">{batch.batch_id}</div>
                            <div className="text-xs text-gray-500">
                              {batch.accepted_count}/{batch.total_assessments} accepted
                              {' · '}
                              {[
                                batch.adult_count  > 0 && `${batch.adult_count}A`,
                                batch.child_count  > 0 && `${batch.child_count}C`,
                                batch.infant_count > 0 && `${batch.infant_count}I`,
                              ].filter(Boolean).join(' ')}
                            </div>
                          </div>
                          <div className="text-xs text-gray-400 text-right shrink-0">
                            {batch.completed_at
                              ? new Date(batch.completed_at).toLocaleDateString()
                              : 'In progress'}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* VIDES quick actions */}
                <div>
                  <h3 className="font-bold text-gray-900 mb-3">Quick Actions</h3>
                  <div className="space-y-2">
                    <Link href="/pipeline/vides" className="flex items-center gap-3 p-3 bg-teal-50 hover:bg-teal-100 rounded-lg transition-colors">
                      <PlayCircle className="w-5 h-5 text-teal-600 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-sm text-teal-900">Run VIDES Pipeline</div>
                        <div className="text-xs text-teal-700">Build JSON and upload to WaMS SFTP</div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-teal-400 shrink-0" />
                    </Link>
                    <Link href="/preflight/vides" className="flex items-center gap-3 p-3 bg-orange-50 hover:bg-orange-100 rounded-lg transition-colors">
                      <Shield className="w-5 h-5 text-orange-600 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-sm text-orange-900">Pre-flight Validation</div>
                        <div className="text-xs text-orange-700">Validate assessments before submission</div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-orange-400 shrink-0" />
                    </Link>
                    <Link href="/pending/vides" className="flex items-center gap-3 p-3 bg-amber-50 hover:bg-amber-100 rounded-lg transition-colors">
                      <Clock className="w-5 h-5 text-amber-600 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-sm text-amber-900">
                          Pending Assessments
                          {(videsStatus?.pendingAssessments ?? 0) > 0 && (
                            <span className="ml-2 text-xs bg-amber-500 text-white px-1.5 py-0.5 rounded-full">{videsStatus!.pendingAssessments}</span>
                          )}
                        </div>
                        <div className="text-xs text-amber-700">Review assessments queued for WaMS</div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-amber-400 shrink-0" />
                    </Link>
                    <Link href="/batches/vides" className="flex items-center gap-3 p-3 bg-gray-50 hover:bg-gray-100 rounded-lg transition-colors">
                      <FileText className="w-5 h-5 text-gray-600 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-sm text-gray-900">Batch History</div>
                        <div className="text-xs text-gray-500">Review past SFTP submissions to WaMS</div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-gray-400 shrink-0" />
                    </Link>
                    <Link href="/field-lineage" className="flex items-center gap-3 p-3 bg-purple-50 hover:bg-purple-100 rounded-lg transition-colors">
                      <Send className="w-5 h-5 text-purple-600 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-sm text-purple-900">Field Lineage</div>
                        <div className="text-xs text-purple-700">Trace data from NextGen to WaMS q_* key</div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-purple-400 shrink-0" />
                    </Link>
                  </div>
                </div>
              </div>

              {/* VIDES scheduler strip */}
              <div className="mt-4 p-3 bg-gray-50 rounded-lg flex items-center justify-between gap-4">
                <div className="flex items-center gap-2 text-sm text-gray-700">
                  <RefreshCw className="w-4 h-4 text-gray-400" />
                  <span className="font-medium">Scheduler:</span>
                  <span>2× Daily (10am, 3pm) · Submits unprocessed assessments to WaMS</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="px-2 py-0.5 bg-green-100 text-green-800 rounded-full text-xs font-bold">Active</span>
                  <Link href="/scheduler" className="text-xs text-teal-600 hover:text-teal-800 font-medium">Manage</Link>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── DBHDS Reporting Requirements reference ── */}
      <div className="mt-8 bg-white rounded-xl shadow-lg p-6">
        <h2 className="text-xl font-bold text-gray-900 mb-1 flex items-center gap-2">
          DBHDS Reporting Requirements
          {explainerMode && <span className="text-xs text-yellow-600 font-normal">(Click any item for details)</span>}
        </h2>
        <p className="text-sm text-gray-500 mb-6">Reference for all active submission paths</p>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">

          {/* ADT reference */}
          {hasAdt && (
            <div>
              <div className="flex items-center gap-2 mb-4">
                <div className="w-3 h-3 rounded-full bg-indigo-600" />
                <h3 className="font-bold text-gray-900">ADT HL7 v2.8</h3>
              </div>
              <div className="grid grid-cols-2 gap-6">
                <div>
                  <h4 className="text-sm font-bold text-gray-700 mb-2">Message Types</h4>
                  <ul className="text-sm space-y-1">
                    {[
                      { code: 'A01', desc: 'Admit / New Episode' },
                      { code: 'A03', desc: 'Discharge / End Episode' },
                      { code: 'A05', desc: 'Pre-Admit' },
                      { code: 'A08', desc: 'Update Patient Info' },
                    ].map((msg) => (
                      <li
                        key={msg.code}
                        onClick={(e) => showExplainer(msg.code, e)}
                        className={`text-gray-700 ${explainerMode ? 'cursor-help bg-yellow-50 px-2 py-1 rounded hover:bg-yellow-100 -mx-2' : ''}`}
                      >
                        <span className="font-mono font-semibold text-indigo-700">{msg.code}</span> {msg.desc}
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h4 className="text-sm font-bold text-gray-700 mb-2">Key Segments</h4>
                  <ul className="text-sm space-y-1">
                    {[
                      { code: 'PID', desc: 'Patient ID' },
                      { code: 'PV1', desc: 'Visit Info' },
                      { code: 'ZAA', desc: 'Behavioral Health (52f)' },
                      { code: 'ZBB', desc: 'Preadmission (v2.1)' },
                      { code: 'DG1', desc: 'Diagnosis' },
                      { code: 'IN1', desc: 'Insurance' },
                    ].map((seg) => (
                      <li
                        key={seg.code}
                        onClick={(e) => showExplainer(seg.code, e)}
                        className={`text-gray-700 ${explainerMode ? 'cursor-help bg-yellow-50 px-2 py-1 rounded hover:bg-yellow-100 -mx-2' : ''}`}
                      >
                        <span className="font-mono font-semibold text-indigo-700">{seg.code}</span> {seg.desc}
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h4 className="text-sm font-bold text-gray-700 mb-2">Validation</h4>
                  <ul className="text-sm space-y-1 text-gray-700">
                    {['70+ DBHDS Business Rules', 'Required field validation', 'Code table lookups', 'Cross-field logic checks', 'Date range validation'].map((item) => (
                      <li key={item} onClick={(e) => showExplainer(item, e)} className={explainerMode ? 'cursor-help bg-yellow-50 px-2 py-1 rounded hover:bg-yellow-100 -mx-2' : ''}>{item}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h4 className="text-sm font-bold text-gray-700 mb-2">ACK / NAK Responses</h4>
                  <ul className="text-sm space-y-1">
                    {[
                      { code: 'AA', desc: 'Accept' },
                      { code: 'AE', desc: 'Error / Warning' },
                      { code: 'AR', desc: 'Reject (Fatal)' },
                    ].map((ack) => (
                      <li key={ack.code} onClick={(e) => showExplainer(ack.code, e)} className={`text-gray-700 ${explainerMode ? 'cursor-help bg-yellow-50 px-2 py-1 rounded hover:bg-yellow-100 -mx-2' : ''}`}>
                        <span className="font-mono font-semibold text-indigo-700">{ack.code}</span> {ack.desc}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* VIDES reference */}
          {hasVides && (
            <div>
              <div className="flex items-center gap-2 mb-4">
                <div className="w-3 h-3 rounded-full bg-teal-600" />
                <h3 className="font-bold text-gray-900">VIDES JSON v1.1</h3>
              </div>
              <div className="grid grid-cols-2 gap-6">
                <div>
                  <h4 className="text-sm font-bold text-gray-700 mb-2">Assessment Types</h4>
                  <ul className="text-sm space-y-1 text-gray-700">
                    <li>Adult (age ≥ 18)</li>
                    <li>Child (age 3–17)</li>
                    <li>Infant (age &lt; 3)</li>
                  </ul>
                </div>
                <div>
                  <h4 className="text-sm font-bold text-gray-700 mb-2">Sections</h4>
                  <ul className="text-sm space-y-1 text-gray-700">
                    <li>1. Health Status</li>
                    <li>2. Communication</li>
                    <li>3. Task Learning Skills</li>
                    <li>4. Personal / Self-Care</li>
                    <li>5. Motor Skills</li>
                    <li>6. Behavior / Social</li>
                    <li>7. Community Living</li>
                    <li>8. Self Direction</li>
                  </ul>
                </div>
                <div>
                  <h4 className="text-sm font-bold text-gray-700 mb-2">Validation</h4>
                  <ul className="text-sm space-y-1 text-gray-700">
                    <li>Individual matching (Medicaid / SSN / PersonID)</li>
                    <li>Age vs. assessment type</li>
                    <li>Age-conditional field requirements</li>
                    <li>Value range validation</li>
                  </ul>
                </div>
                <div>
                  <h4 className="text-sm font-bold text-gray-700 mb-2">WaMS Responses</h4>
                  <ul className="text-sm space-y-1 text-gray-700">
                    <li><span className="font-mono font-semibold text-teal-700">1001</span> Record Created</li>
                    <li><span className="font-mono font-semibold text-teal-700">1002</span> Record Updated</li>
                    <li><span className="font-mono font-semibold text-teal-700">2xxx</span> Validation Errors</li>
                    <li><span className="font-mono font-semibold text-teal-700">3xxx</span> Assessment Errors</li>
                    <li><span className="font-mono font-semibold text-teal-700">4xxx</span> System Errors</li>
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── AI Guide mode indicator ── */}
      {explainerMode && (
        <div className="fixed bottom-4 left-4 bg-yellow-400 text-yellow-900 px-4 py-2 rounded-lg shadow-lg flex items-center gap-2 z-40">
          <Bot className="w-5 h-5 animate-pulse" />
          <span className="font-medium">AI Guide Mode: Click any highlighted element for explanation</span>
        </div>
      )}

      {/* ── AI Explainer modal ── */}
      {activeExplainer && EXPLAINERS[activeExplainer] && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setActiveExplainer(null)}>
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full max-h-[80vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="p-6">
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="bg-blue-100 p-2 rounded-lg">
                    <Bot className="w-6 h-6 text-blue-600" />
                  </div>
                  <div>
                    <h2 className="text-xl font-bold text-gray-900">{EXPLAINERS[activeExplainer].title}</h2>
                    <p className="text-sm text-gray-500">AI Explanation</p>
                  </div>
                </div>
                <button onClick={() => setActiveExplainer(null)} className="text-gray-400 hover:text-gray-600 p-1">
                  <X className="w-6 h-6" />
                </button>
              </div>

              <p className="text-gray-700 leading-relaxed">{EXPLAINERS[activeExplainer].explanation}</p>

              {EXPLAINERS[activeExplainer].details && (
                <div className="mt-4 bg-gray-50 rounded-lg p-4">
                  <h3 className="font-semibold text-gray-900 mb-2 flex items-center gap-2">
                    <HelpCircle className="w-4 h-4" /> Key Points
                  </h3>
                  <ul className="space-y-2">
                    {EXPLAINERS[activeExplainer].details!.map((detail, i) => (
                      <li key={i} className="text-sm text-gray-600 flex items-start gap-2">
                        <span className="text-blue-500 mt-1">•</span>{detail}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="mt-6 pt-4 border-t border-gray-200 flex items-center justify-between">
                <span className="text-xs text-gray-400">Powered by Delphi AI</span>
                <button onClick={() => setActiveExplainer(null)} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium">
                  Got it
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
