'use client';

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
  Building2,
} from 'lucide-react';
import { useRole } from '@/lib/role-context';
import { useSubmissionType } from '@/lib/submission-type-context';

// AI Explainer content - instant explanations for demo
const EXPLAINERS: Record<string, { title: string; explanation: string; details?: string[] }> = {
  // Pipeline Stages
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
  // Message Types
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
  // HL7 Segments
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
    explanation: 'Contains event-specific information: event type code, recorded datetime, planned datetime, and reason code. Tells DBHDS what action triggered this message.',
    details: [
      'EVN-1: Event Type (A01, A03, etc.)',
      'EVN-2: Recorded Date/Time',
      'EVN-6: Event Occurred timestamp',
    ],
  },
  'PID': {
    title: 'PID - Patient Identification Segment',
    explanation: 'Core patient demographics: consumer ID, name, DOB, gender, race, SSN, address, phone. This identifies the patient in the state system.',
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
    explanation: 'ICD-10 diagnosis codes for the patient. Can repeat for multiple diagnoses. Includes diagnosis code, description, type (admitting, working, final), and dates. V2.1 UPDATE: DG1-6 Diagnosis Type is now REQUIRED for A01/A03 messages.',
    details: [
      'DG1-3: ICD-10 Diagnosis Code',
      'DG1-4: Diagnosis Description',
      'DG1-6: Diagnosis Type - NOW REQUIRED (A=Admitting, F=Final, W=Working, D=Discharge)',
      '⚠️ V2.1 BREAKING CHANGE: DG1-6 must be populated',
    ],
  },
  'ZBB': {
    title: 'ZBB - Preadmission Screening Segment (V2.1 NEW)',
    explanation: 'NEW in V2.1: A 16-field segment for preadmission screening data. Required for A01 and A05 messages. Captures screening status, risk assessment, presenting problems, and disposition.',
    details: [
      'ZBB-1: Screening Status (P=Pending, C=Complete)',
      'ZBB-2: Screening Date',
      'ZBB-6: Presenting Problem',
      'ZBB-11: Risk Assessment',
      'ZBB-12: Risk Factors',
      'ZBB-14: Recommended Level of Care',
      'ZBB-16: Disposition (D=Discharged, A=Admitted, R=Referred)',
      '⚠️ BREAKING CHANGE: Requires NextGen EHR updates',
    ],
  },
  'IN1': {
    title: 'IN1 - Insurance Segment',
    explanation: 'Insurance/payer information. Can repeat for multiple insurance plans. Includes plan ID, company, insurance type, and Medicaid number if applicable.',
    details: [
      'IN1-2: Insurance Plan ID',
      'IN1-3: Insurance Company ID',
      'IN1-15: Insurance Type Code',
    ],
  },
  // Stats
  'Total Patients': {
    title: 'Total Patients in System',
    explanation: 'Count of all unique patients currently in the Pryzma database. Each patient has a unique Consumer ID that identifies them across all visits and episodes.',
    details: [
      'Includes active and discharged patients',
      'Consumer ID format: CSB-XXXXX',
      'Synced from NextGen EHR',
    ],
  },
  'Updates (A08)': {
    title: 'Updates (A08) - Record Modifications',
    explanation: 'A08 messages are sent when a patient\'s demographics, diagnosis, insurance, or visit details change during an active episode. These are typically the highest-volume message type.',
    details: [
      'Triggered by any change in NextGen during an open episode',
      'Demographics, address, insurance, diagnosis updates',
      'Multiple A08s per patient are common and expected',
    ],
  },
  'Admissions (A01)': {
    title: 'Admission Records (A01 Messages)',
    explanation: 'Count of A01 admission messages generated. Each represents a new service episode. This is the primary message type for state reporting.',
    details: [
      'One A01 per patient per episode',
      'Required before any updates (A08)',
      'Creates record in state EDW',
    ],
  },
  'Discharges (A03)': {
    title: 'Discharge Records (A03 Messages)',
    explanation: 'Count of A03 discharge messages generated. Each represents a completed or terminated service episode with discharge date and status.',
    details: [
      'Closes episode in state system',
      'Requires discharge date and status',
      'Triggers federal TEDS reporting',
    ],
  },
  'Pending Records': {
    title: 'Pending Records for Processing',
    explanation: 'Records that have been created or modified in NextGen but not yet processed into HL7 messages. These will be included in the next scheduled batch.',
    details: [
      'Detected via change tracking triggers',
      'Processed at next batch run',
      'Can force immediate processing',
    ],
  },
  'Pending Rejections': {
    title: 'Pending Rejection Queue',
    explanation: 'Records that failed validation or were rejected by DBHDS and need correction. Each rejection includes the error details and instructions for fixing in NextGen.',
    details: [
      'Must be fixed in NextGen EHR',
      'Will be resubmitted in next batch',
      'AI can generate fix instructions',
    ],
  },
  // Validation Rules
  '70+ DBHDS Business Rules': {
    title: 'DBHDS Business Rule Validation',
    explanation: 'Virginia DBHDS defines over 70 specific business rules that all submitted data must pass. These rules are documented in the DBHDS HL7 Implementation Guide and cover everything from required fields to complex cross-field logic. V2.1 introduced several breaking changes.',
    details: [
      'Rules numbered BV-001 through BV-070+',
      'Each rule maps to specific HL7 segment/field',
      'FATAL rules block submission, WARNING rules are logged',
      'V2.1 CHANGES: PV1-2 validation → WARNING, PID-19 SSN → OPTIONAL',
      '⚠️ V2.1 BREAKING: ZBB segment required, DG1-6 required, ZAA-24 required',
    ],
  },
  'Required field validation': {
    title: 'Required Field Validation',
    explanation: 'Certain fields must always have values for DBHDS to accept the record. Missing required fields result in FATAL errors that block submission until corrected in NextGen.',
    details: [
      'Consumer ID, DOB, Gender always required',
      'Admission date required for A01 messages',
      'Discharge date/status required for A03',
      'Primary diagnosis required for all submissions',
    ],
  },
  'Code table lookups': {
    title: 'Code Table Validation',
    explanation: 'DBHDS uses specific coded values for categorical data. Values must exactly match the published code tables - no free text allowed. Invalid codes cause FATAL errors. V2.1 added new codes for gender and drug types.',
    details: [
      'Gender codes: 01A (Male), 02A (Female), 03A (Non-binary - V2.1 NEW), 04A (Other - V2.1 NEW)',
      'Race codes: 01A-08A plus 97A (Other), 98A (Unknown)',
      'Drug codes: 01A-20A including 20A (Kratom - V2.1 NEW), 21A (Synthetic Cannabinoids - V2.1 NEW)',
      'Discharge Status: 99A deprecated → use 97A (Unknown)',
      '⚠️ V2.1: ZAA-24 Sexual Orientation now REQUIRED for A01/A03',
    ],
  },
  'Cross-field logic checks': {
    title: 'Cross-Field Logic Validation',
    explanation: 'Some validation rules check relationships between multiple fields. For example, if a patient is pregnant, they cannot be male. These rules catch data inconsistencies.',
    details: [
      'Pregnancy status vs Gender check',
      'Discharge date must be after admission date',
      'Secondary drug requires primary drug',
      'Age at admission calculated from DOB',
    ],
  },
  'Date range validation': {
    title: 'Date Range Validation',
    explanation: 'Dates must fall within acceptable ranges. Future dates are rejected, and dates too far in the past may trigger warnings. This prevents data entry errors.',
    details: [
      'No future admission or discharge dates',
      'DOB cannot be future date',
      'Admission date within reporting period',
      'Discharge date >= Admission date',
    ],
  },
  // ACK/NAK Response Codes
  'AA': {
    title: 'AA - Application Accept',
    explanation: 'DBHDS has accepted the HL7 message. The record has been successfully processed and added to the state Enterprise Data Warehouse (EDW). No action required.',
    details: [
      'Message processed successfully',
      'Record now in state system',
      'No errors or warnings',
      'Linked via Message Control ID',
    ],
  },
  'AE': {
    title: 'AE - Application Error (Warning)',
    explanation: 'DBHDS accepted the message but with warnings. The record was processed but there are non-critical issues that should be reviewed. These do not block submission but indicate data quality concerns.',
    details: [
      'Record accepted with warnings',
      'Non-fatal validation issues found',
      'Should review and correct if possible',
      'Does not require immediate action',
    ],
  },
  'AR': {
    title: 'AR - Application Reject (Fatal)',
    explanation: 'DBHDS rejected the HL7 message due to fatal errors. The record was NOT processed and must be corrected in NextGen and resubmitted. Check the ERR segments for specific error codes and fix instructions.',
    details: [
      'Record NOT in state system',
      'Fatal validation errors found',
      'Must fix in NextGen EHR',
      'Check rejection queue for details',
      'AI can generate fix instructions',
    ],
  },
  // Error Sources
  'Pre-flight validation': {
    title: 'Pre-flight Validation Errors',
    explanation: 'Errors caught by Pryzma during the 11am validation run, BEFORE data is sent to DBHDS. These are internal validation checks using the same 70+ DBHDS business rules. Fixing these prevents state rejections.',
    details: [
      'Caught before submission to state',
      'Same rules as DBHDS validation',
      'Fix in NextGen before 3pm submission',
      'Prevents state NAK rejections',
      'Displayed in Fix File spreadsheet',
    ],
  },
  'State NAK rejections': {
    title: 'State NAK Rejections',
    explanation: 'Errors returned by DBHDS AFTER submission. These records were sent to the state but rejected. They appear as NAK (Negative Acknowledgement) responses with DBHDS error codes. Higher priority than pre-flight errors.',
    details: [
      'Rejected by state after submission',
      'Contains DBHDS-specific error codes',
      'Must fix in NextGen and resubmit',
      'Higher priority than pre-flight',
      'AI analysis available for fix guidance',
    ],
  },
};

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

export default function Dashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [recentBatches, setRecentBatches] = useState<RecentBatch[]>([]);
  const [videsRecentBatches, setVidesRecentBatches] = useState<VidesBatch[]>([]);
  const [videsStatus, setVidesStatus] = useState<{
    uniquePatientCount: number;
    adultCount: number;
    childCount: number;
    infantCount: number;
    pendingAssessments: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeExplainer, setActiveExplainer] = useState<string | null>(null);
  const [explainerMode, setExplainerMode] = useState(false);

  const { isAdmin, currentAgency, currentCustomer, brandColor } = useRole();
  const { isADT, isVIDES, typeCode, currentType } = useSubmissionType();

  // Derive display values from the current customer + submission type
  const agencyName = currentCustomer?.agency_name || 'DBHDS';
  const customerName = currentCustomer?.name || 'Fairfax-Falls Church CSB';
  // Use WaMS CSB code for VIDES, agency_reporting_code for ADT
  const agencyCode = isVIDES
    ? ((currentCustomer as unknown as Record<string, unknown>)?.wams_csb_code as string || '023')
    : (currentCustomer?.agency_reporting_code || currentAgency.code);
  const ehrSystem = currentCustomer?.ehr_system || 'NextGen';
  const submissionFormat = currentCustomer?.submission_format || 'hl7_v28';
  const formatLabel = isVIDES ? 'JSON v1.1' : (submissionFormat === 'hl7_v28' ? 'HL7 v2.8' : submissionFormat);

  // Submission-type-aware labels
  const submissionLabel = isVIDES
    ? `${agencyName} WaMS Submission`
    : `${agencyName} Submission`;
  const transportLabel = isVIDES ? 'SFTP Upload' : (currentType?.transport_type === 'direct_api' ? 'Direct API' : 'Mirth');

  // Show explainer for a term (only if explainer mode is on)
  function showExplainer(term: string, e?: React.MouseEvent) {
    if (!explainerMode) return;
    e?.preventDefault();
    e?.stopPropagation();
    setActiveExplainer(term);
  }

  useEffect(() => {
    fetchDashboardData();
  }, []);

  async function fetchDashboardData() {
    try {
      // Fetch ADT stats, VIDES batches, and VIDES status in parallel —
      // all fetched on mount so toggling the type selector is instant.
      const [statsRes, videsRes, videsStatusRes] = await Promise.all([
        fetch('/api/stats'),
        fetch('/api/batches/vides'),
        fetch('/api/etl/status/vides'),
      ]);

      if (statsRes.ok) {
        const data = await statsRes.json();
        setStats({
          totalPatients: data.totalPatients || 0,
          totalAdmissions: data.totalAdmissions || 0,
          totalUpdates: data.totalUpdates || 0,
          totalDischarges: data.totalDischarges || 0,
          pendingRecords: data.pendingRecords || 0,
          lastBatchTime: data.lastBatchTime || null,
          nextBatchTime: data.nextBatchTime || null,
          recentErrors: data.recentErrors || 0,
          totalPendingRejections: data.totalPendingRejections || 0,
        });
        setRecentBatches(data.recentBatches || []);
      }

      if (videsRes.ok) {
        const videsData = await videsRes.json();
        // API returns { batches: [...] } — take the 5 most recent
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

  // ADT stat cards
  const adtStatCards: Array<{ title: string; value: number; icon: any; color: string; link: string; subtitle?: string }> = [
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
      color: 'bg-adt-admit',
      link: '/batches',
    },
    {
      title: 'Updates (A08)',
      value: stats?.totalUpdates || 0,
      icon: FileText,
      color: 'bg-adt-update',
      link: '/batches',
    },
    {
      title: 'Discharges (A03)',
      value: stats?.totalDischarges || 0,
      icon: FileText,
      color: 'bg-adt-discharge',
      link: '/batches',
    },
    {
      title: 'Pending Records',
      value: stats?.pendingRecords || 0,
      icon: Clock,
      color: 'bg-warning',
      link: '/pending',
    },
    {
      title: 'Rejections',
      value: stats?.totalPendingRejections || 0,
      icon: AlertTriangle,
      color: stats?.totalPendingRejections ? 'bg-danger' : 'bg-gray-400',
      link: '/rejections',
      subtitle: `New (24h): ${stats?.recentErrors || 0}`,
    },
  ];

  // VIDES stat cards — driven by real counts from /api/etl/status/vides
  const videsStatCards: Array<{ title: string; value: number; icon: any; color: string; link: string; subtitle?: string }> = [
    {
      title: 'Total Individuals',
      value: videsStatus?.uniquePatientCount || 0,
      icon: Users,
      color: 'bg-teal-500',
      link: '/pending/vides',
    },
    {
      title: 'Adult Assessments',
      value: videsStatus?.adultCount || 0,
      icon: FileText,
      color: 'bg-teal-600',
      link: '/batches/vides',
    },
    {
      title: 'Child Assessments',
      value: videsStatus?.childCount || 0,
      icon: FileText,
      color: 'bg-teal-500',
      link: '/batches/vides',
    },
    {
      title: 'Infant Assessments',
      value: videsStatus?.infantCount || 0,
      icon: FileText,
      color: 'bg-teal-400',
      link: '/batches/vides',
    },
    {
      title: 'Pending Submission',
      value: videsStatus?.pendingAssessments || 0,
      icon: Clock,
      color: videsStatus?.pendingAssessments ? 'bg-warning' : 'bg-gray-400',
      link: '/pending/vides',
    },
    {
      title: 'Rejections',
      value: 0,
      icon: AlertTriangle,
      color: 'bg-gray-400',
      link: '/rejections',
    },
  ];

  const statCards: Array<{ title: string; value: number; icon: any; color: string; link: string; subtitle?: string }> = isVIDES ? videsStatCards : adtStatCards;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Hero Section */}
      <div
        className="rounded-xl shadow-lg p-8 mb-8 text-white"
        style={{
          background: `linear-gradient(to right, color-mix(in srgb, ${brandColor} 75%, white), ${brandColor})`,
        }}
      >
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center">
          <div>
            {/* Logo - NextGen for Admin, CSB for User */}
            <div className="mb-4">
              {isAdmin ? (
                <div className="bg-white rounded-lg px-4 py-2 inline-block">
                  <Image
                    src="/NG_Logo_Final_RGB.svg"
                    alt="NextGen Healthcare"
                    width={180}
                    height={40}
                    className="h-10 w-auto"
                  />
                </div>
              ) : (
                <div className="bg-white rounded-lg px-3 py-2 inline-block">
                  <Image
                    src="/CSB-logo.png"
                    alt="Fairfax-Falls Church CSB"
                    width={200}
                    height={60}
                    className="h-14 w-auto"
                  />
                </div>
              )}
            </div>
            {!isAdmin && (
              <div className="flex items-center gap-2 mb-3">
                <Building2 className="w-6 h-6" />
                <span className="bg-white/20 px-4 py-1.5 rounded-full text-sm font-bold border border-white/30">
                  {currentAgency.code} {currentAgency.name}
                </span>
              </div>
            )}
            <h1 className="text-3xl font-bold mb-2">
              {isAdmin ? 'Pryzma State Reporting Engine' : 'Your Agency Dashboard'}
            </h1>
            <p className="text-lg mb-4 text-white/80">
              {isAdmin
                ? `${submissionLabel} — ${customerName} (${agencyCode})`
                : `${agencyName} State Reporting — Daily Operations`}
            </p>
            <div className="flex flex-wrap gap-2">
              <span className="px-3 py-1 rounded-full text-sm bg-black/20">
                {formatLabel}
              </span>
              {isADT && (
                <span className="px-3 py-1 rounded-full text-sm bg-black/20">
                  ADT: A01, A03, A05, A08
                </span>
              )}
              {isVIDES && (
                <span className="px-3 py-1 rounded-full text-sm bg-black/20">
                  VIDES: Adult, Child, Infant
                </span>
              )}
              <span className="px-3 py-1 rounded-full text-sm bg-black/20">
                {isVIDES ? 'WaMS Validation' : '70+ Validation Rules'}
              </span>
              {isVIDES && (
                <span className="px-3 py-1 rounded-full text-sm bg-black/20">
                  {transportLabel}
                </span>
              )}
            </div>
          </div>
          <div className="mt-4 md:mt-0 flex flex-col gap-2">
            <button
              onClick={() => setExplainerMode(!explainerMode)}
              className={`flex items-center gap-2 px-6 py-3 rounded-lg font-semibold transition-colors ${
                explainerMode
                  ? 'bg-yellow-400 text-yellow-900 hover:bg-yellow-300'
                  : isAdmin
                    ? 'bg-black/20 text-white hover:bg-black/30'
                    : 'bg-black/20 text-white hover:bg-black/30'
              }`}
            >
              <Bot className="w-5 h-5" />
              {explainerMode ? 'AI Guide: ON' : 'AI Guide: OFF'}
            </button>
            {!isAdmin && stats?.totalPendingRejections && stats.totalPendingRejections > 0 ? (
              <Link
                href="/rejections"
                className="flex items-center gap-2 bg-red-500 text-white px-6 py-3 rounded-lg font-semibold hover:bg-red-600 transition-colors animate-pulse"
              >
                <AlertTriangle className="w-5 h-5" />
                {stats.totalPendingRejections.toLocaleString()} Rejections Need Fixes
              </Link>
            ) : null}
            {isADT && (
              <Link
                href="/admission"
                className="flex items-center gap-2 bg-white text-gray-800 px-6 py-3 rounded-lg font-semibold transition-colors hover:bg-white/90"
              >
                <FileText className="w-5 h-5" />
                New Admission
              </Link>
            )}
            <Link
              href="/pipeline"
              className={`flex items-center gap-2 text-white px-6 py-3 rounded-lg font-semibold transition-colors ${
'bg-black/20 hover:bg-black/30'
              }`}
            >
              <PlayCircle className="w-5 h-5" />
              Run Pipeline
            </Link>
          </div>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-8">
        {statCards.map((card, index) => (
          <div
            key={index}
            onClick={(e) => explainerMode ? showExplainer(card.title, e) : null}
            className={`bg-white rounded-lg shadow-md p-4 hover:shadow-lg transition-all ${
              explainerMode ? 'cursor-help ring-2 ring-yellow-400 ring-offset-2' : ''
            }`}
          >
            <Link href={explainerMode ? '#' : card.link} onClick={(e) => explainerMode && e.preventDefault()}>
              <div className="flex items-center justify-between mb-2">
                <div
                  className={`${card.color} p-2 rounded-lg`}
                >
                  <card.icon className="w-6 h-6 text-white" />
                </div>
                {explainerMode ? (
                  <HelpCircle className="w-4 h-4 text-yellow-500" />
                ) : (
                  <ArrowRight className="w-4 h-4 text-gray-600" />
                )}
              </div>
              <div className="text-2xl font-bold text-gray-900">
                {loading ? '...' : card.value.toLocaleString()}
              </div>
              <div className="text-sm font-medium text-gray-900">{card.title}</div>
              {(card as { subtitle?: string }).subtitle && (
                <div className="text-xs text-gray-500 mt-0.5">{(card as { subtitle?: string }).subtitle}</div>
              )}
            </Link>
          </div>
        ))}
      </div>

      {/* Pipeline Flow Diagram */}
      <div className="bg-white rounded-xl shadow-lg p-6 mb-8">
        <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
          State Reporting Pipeline
          {explainerMode && <span className="text-xs text-yellow-600 font-normal">(Click any stage for details)</span>}
        </h2>
        <div className="flex flex-wrap items-center justify-center gap-2 md:gap-4">
          {(isVIDES ? [
            { name: 'NextGen EHR', desc: 'Source', color: 'bg-blue-500' },
            { name: 'Validate', desc: 'WaMS Rules', color: 'bg-yellow-500' },
            { name: 'Build JSON', desc: 'VIDES v1.1', color: 'bg-teal-500' },
            { name: 'SFTP Upload', desc: 'DBHDS Server', color: 'bg-orange-500' },
            { name: 'WaMS', desc: 'Response', color: 'bg-purple-500' },
            { name: 'DBHDS', desc: 'State', color: 'bg-red-500' },
          ] : [
            { name: 'NextGen EHR', desc: 'Extract', color: 'bg-blue-500' },
            { name: 'Validate', desc: '70+ Rules', color: 'bg-yellow-500' },
            { name: 'Transform', desc: 'Code Mapping', color: 'bg-purple-500' },
            { name: 'Build HL7', desc: 'v2.8 ADT', color: 'bg-green-500' },
            { name: 'Mirth', desc: 'Integration', color: 'bg-orange-500' },
            { name: 'DBHDS', desc: 'State', color: 'bg-red-500' },
          ]).map((stage, index, arr) => (
            <div key={stage.name} className="flex items-center">
              <div className="flex flex-col items-center">
                <div
                  onClick={(e) => showExplainer(stage.name, e)}
                  className={`${stage.color} text-white px-4 py-2 rounded-lg text-center min-w-[100px] transition-all ${
                    explainerMode ? 'cursor-help ring-2 ring-yellow-400 ring-offset-2 hover:scale-105' : ''
                  }`}
                >
                  <div className="font-semibold text-sm">{stage.name}</div>
                  <div className="text-xs opacity-80">{stage.desc}</div>
                </div>
              </div>
              {index < arr.length - 1 && (
                <ArrowRight className="w-6 h-6 text-gray-600 mx-1" />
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

      {/* User Mode: Prominent Rejections Alert */}
      {!isAdmin && stats?.totalPendingRejections && stats.totalPendingRejections > 0 && (
        <div className="bg-red-50 border-2 border-red-200 rounded-xl shadow-lg p-6 mb-8">
          <div className="flex items-start gap-4">
            <div className="bg-red-500 p-3 rounded-lg">
              <AlertTriangle className="w-8 h-8 text-white" />
            </div>
            <div className="flex-1">
              <h2 className="text-xl font-bold text-red-800 mb-1">
                Rejections Needing Your Attention
              </h2>
              <p className="text-red-700 mb-4">
                You have <span className="font-bold">{stats.totalPendingRejections.toLocaleString()} records</span> that were rejected by DBHDS and need corrections in NextGen.
              </p>
              <div className="flex flex-wrap gap-3">
                <Link
                  href="/rejections"
                  className="flex items-center gap-2 bg-red-600 text-white px-5 py-2.5 rounded-lg font-semibold hover:bg-red-700 transition-colors"
                >
                  <AlertTriangle className="w-4 h-4" />
                  View Rejections
                </Link>
                <Link
                  href="/ai-monitor"
                  className="flex items-center gap-2 bg-purple-600 text-white px-5 py-2.5 rounded-lg font-semibold hover:bg-purple-700 transition-colors"
                >
                  <Bot className="w-4 h-4" />
                  Get AI Fix Instructions
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Recent Batches and Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Recent Batches — context-aware: ADT HL7 batches vs VIDES SFTP batches */}
        <div className="bg-white rounded-xl shadow-lg p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-bold text-gray-900">
              {isVIDES
                ? (isAdmin ? 'Recent VIDES Batches' : 'Your Recent VIDES Batches')
                : (isAdmin ? 'Recent Batches' : 'Your Recent Batches')}
            </h2>
            <Link
              href={isVIDES ? '/batches/vides' : '/batches'}
              className="text-blue-600 hover:text-blue-800 text-sm font-medium"
            >
              View All
            </Link>
          </div>

          {isVIDES ? (
            /* ── VIDES: SFTP JSON upload batches ── */
            videsRecentBatches.length === 0 ? (
              <div className="text-center py-8 text-gray-900">
                <Clock className="w-12 h-12 mx-auto mb-2 text-gray-700" />
                <p className="font-medium">No VIDES batches yet</p>
                <p className="text-sm mt-1 text-gray-700">
                  Run the VIDES pipeline to submit your first batch
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {videsRecentBatches.map((batch) => (
                  <div
                    key={batch.id}
                    className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
                  >
                    <div className="flex items-center gap-3">
                      {batch.status === 'completed' ? (
                        <CheckCircle className="w-5 h-5 text-green-500" />
                      ) : batch.status === 'failed' ? (
                        <XCircle className="w-5 h-5 text-red-500" />
                      ) : batch.status === 'partial' ? (
                        <AlertTriangle className="w-5 h-5 text-yellow-500" />
                      ) : (
                        <RefreshCw className="w-5 h-5 text-teal-500 animate-spin" />
                      )}
                      <div>
                        <div className="font-bold text-sm text-gray-900">{batch.batch_id}</div>
                        <div className="text-xs text-gray-700 font-medium">
                          {batch.accepted_count}/{batch.total_assessments} accepted
                          {' · '}
                          {[
                            batch.adult_count  > 0 && `${batch.adult_count}A`,
                            batch.child_count  > 0 && `${batch.child_count}C`,
                            batch.infant_count > 0 && `${batch.infant_count}I`,
                          ].filter(Boolean).join(' ')}
                        </div>
                        {batch.sftp_file_path && (
                          <div className="text-xs text-teal-700 font-mono truncate max-w-[180px]" title={batch.sftp_file_path}>
                            {batch.sftp_file_path.split('/').pop()}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="text-xs text-gray-700 font-medium text-right">
                      {batch.completed_at
                        ? new Date(batch.completed_at).toLocaleString()
                        : 'In progress'}
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : (
            /* ── ADT: HL7 batches ── */
            recentBatches.length === 0 ? (
              <div className="text-center py-8 text-gray-900">
                <Clock className="w-12 h-12 mx-auto mb-2 text-gray-700" />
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
                        <div className="font-bold text-sm text-gray-900">{batch.batch_id}</div>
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
            )
          )}
        </div>

        {/* Quick Actions — context-aware: ADT vs VIDES */}
        <div className="bg-white rounded-xl shadow-lg p-6">
          <h2 className="text-xl font-bold text-gray-900 mb-4">
            {isAdmin ? 'Quick Actions' : 'Your Daily Tasks'}
          </h2>
          <div className="space-y-3">
            {isVIDES ? (
              /* ── VIDES Quick Actions ── */
              <>
                <Link
                  href="/pending/vides"
                  className="flex items-center justify-between p-4 bg-teal-50 rounded-lg hover:bg-teal-100 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <Clock className="w-6 h-6 text-teal-600" />
                    <div>
                      <div className="font-semibold text-teal-900">
                        Pending Assessments
                      </div>
                      <div className="text-sm text-teal-700">
                        View assessments queued for WaMS submission
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="w-5 h-5 text-teal-600" />
                </Link>

                <Link
                  href="/pipeline"
                  className="flex items-center justify-between p-4 bg-green-50 rounded-lg hover:bg-green-100 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <PlayCircle className="w-6 h-6 text-green-600" />
                    <div>
                      <div className="font-semibold text-green-900">
                        Run VIDES Pipeline
                      </div>
                      <div className="text-sm text-green-700">
                        Build JSON &amp; upload to WaMS SFTP
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="w-5 h-5 text-green-600" />
                </Link>

                <Link
                  href="/batches/vides"
                  className="flex items-center justify-between p-4 bg-purple-50 rounded-lg hover:bg-purple-100 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <FileText className="w-6 h-6 text-purple-600" />
                    <div>
                      <div className="font-semibold text-purple-900">
                        VIDES Batch History
                      </div>
                      <div className="text-sm text-purple-700">
                        Review past SFTP submissions to WaMS
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="w-5 h-5 text-purple-600" />
                </Link>

                <Link
                  href="/field-lineage"
                  className="flex items-center justify-between p-4 bg-amber-50 rounded-lg hover:bg-amber-100 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <ArrowRight className="w-6 h-6 text-amber-600 rotate-[-30deg]" />
                    <div>
                      <div className="font-semibold text-amber-900">
                        Field Lineage
                      </div>
                      <div className="text-sm text-amber-700">
                        Trace data from NextGen form to WaMS q_* key
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="w-5 h-5 text-amber-600" />
                </Link>
              </>
            ) : (
              /* ── ADT Quick Actions ── */
              <>
                {isADT && (
                  <Link
                    href="/admission"
                    className="flex items-center justify-between p-4 bg-blue-50 rounded-lg hover:bg-blue-100 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <FileText className="w-6 h-6 text-blue-600" />
                      <div>
                        <div className="font-semibold text-blue-900">
                          New Admission Form
                        </div>
                        <div className="text-sm text-blue-700">
                          Create A01 admission record
                        </div>
                      </div>
                    </div>
                    <ArrowRight className="w-5 h-5 text-blue-600" />
                  </Link>
                )}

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
              </>
            )}
          </div>

          {/* Scheduler Status — copy varies by submission type */}
          <div className="mt-6 p-4 bg-gray-50 rounded-lg">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <RefreshCw className="w-5 h-5 text-gray-900" />
                <span className="font-bold text-gray-900">
                  Scheduler Status
                </span>
              </div>
              <span className="px-2 py-1 bg-green-100 text-green-800 rounded-full text-xs font-bold">
                Active
              </span>
            </div>
            <div className="mt-2 text-sm text-gray-900 font-medium">
              {isVIDES
                ? '2x Daily (10am, 3pm) | Submits pending VIDES assessments to WaMS'
                : '5x Daily (7am, 10am, 1pm, 4pm, 7pm) | Processes new/changed records'}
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
      <div className={`mt-8 rounded-xl shadow-lg p-6 ${
        !isAdmin ? 'bg-blue-50 border-2 border-blue-200' : 'bg-white'
      }`}>
        <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
          {isAdmin
            ? (isVIDES ? 'WaMS VIDES Reporting Requirements' : `${agencyName} Reporting Requirements`)
            : 'Understanding State Reporting'}
          {explainerMode && <span className="text-xs text-yellow-600 font-normal">(Click any item for details)</span>}
          {!isAdmin && !explainerMode && (
            <span className="text-xs bg-blue-600 text-white px-2 py-1 rounded-full font-normal">Training Reference</span>
          )}
        </h2>

        {isVIDES ? (
          /* ── VIDES Requirements Summary ── */
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-6">
            <div>
              <h3 className="font-bold text-gray-900 mb-2">Assessment Types</h3>
              <ul className="text-sm text-gray-900 space-y-1">
                <li>Adult (age &ge; 18)</li>
                <li>Child (age 3-17)</li>
                <li>Infant (age &lt; 3)</li>
              </ul>
            </div>
            <div>
              <h3 className="font-bold text-gray-900 mb-2">VIDES Sections</h3>
              <ul className="text-sm text-gray-900 space-y-1">
                <li>1. Health Status</li>
                <li>2. Communication</li>
                <li>3. Task Learning Skills</li>
                <li>4. Personal/Self-Care</li>
                <li>5. Motor Skills</li>
                <li>6. Behavior / Social-Emotional</li>
                <li>7. Community Living Skills</li>
                <li>8. Self Direction Skills</li>
              </ul>
            </div>
            <div>
              <h3 className="font-bold text-gray-900 mb-2">Validation</h3>
              <ul className="text-sm text-gray-900 space-y-1">
                <li>Individual matching (Medicaid/SSN/PersonID)</li>
                <li>Age vs. assessment type check</li>
                <li>Age-conditional field requirements</li>
                <li>Required field validation</li>
                <li>Value range validation</li>
              </ul>
            </div>
            <div>
              <h3 className="font-bold text-gray-900 mb-2">WaMS Responses</h3>
              <ul className="text-sm text-gray-900 space-y-1">
                <li>1001 - Record Created</li>
                <li>1002 - Record Updated</li>
                <li>2xxx - Validation Errors</li>
                <li>3xxx - Assessment Errors</li>
                <li>4xxx - System Errors</li>
              </ul>
            </div>
            <div>
              <h3 className="font-bold text-gray-900 mb-2">Transport</h3>
              <ul className="text-sm text-gray-900 space-y-1">
                <li>SFTP to DBHDS server</li>
                <li>JSON format (one per record)</li>
                <li>Twice daily processing</li>
                <li>Response file polling</li>
              </ul>
            </div>
          </div>
        ) : (
          /* ── ADT Requirements Summary ── */
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-6">
            <div>
              <h3 className="font-bold text-gray-900 mb-2">Message Types</h3>
              <ul className="text-sm space-y-1">
                {[
                  { code: 'A01', desc: 'Admit/Visit Notification' },
                  { code: 'A03', desc: 'Discharge/End Visit' },
                  { code: 'A05', desc: 'Pre-Admit' },
                  { code: 'A08', desc: 'Update Patient Information' },
                ].map((msg) => (
                  <li
                    key={msg.code}
                    onClick={(e) => showExplainer(msg.code, e)}
                    className={`text-gray-900 ${
                      explainerMode ? 'cursor-help bg-yellow-50 px-2 py-1 rounded hover:bg-yellow-100 -mx-2' : ''
                    }`}
                  >
                    {msg.code} - {msg.desc}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="font-bold text-gray-900 mb-2">HL7 Segments</h3>
              <ul className="text-sm space-y-1">
                {[
                  { code: 'MSH', desc: 'Message Header' },
                  { code: 'EVN', desc: 'Event Type' },
                  { code: 'PID', desc: 'Patient Identification' },
                  { code: 'PV1', desc: 'Patient Visit' },
                  { code: 'ZAA', desc: 'Behavioral Health (52 fields)' },
                  { code: 'ZBB', desc: 'Preadmission Screening (V2.1 NEW)' },
                  { code: 'DG1', desc: 'Diagnosis' },
                  { code: 'IN1', desc: 'Insurance' },
                ].map((seg) => (
                  <li
                    key={seg.code}
                    onClick={(e) => showExplainer(seg.code, e)}
                    className={`text-gray-900 ${
                      explainerMode ? 'cursor-help bg-yellow-50 px-2 py-1 rounded hover:bg-yellow-100 -mx-2' : ''
                    }`}
                  >
                    {seg.code} - {seg.desc}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="font-bold text-gray-900 mb-2">Validation</h3>
              <ul className="text-sm text-gray-900 space-y-1">
                {[
                  '70+ DBHDS Business Rules',
                  'Required field validation',
                  'Code table lookups',
                  'Cross-field logic checks',
                  'Date range validation',
                ].map((item) => (
                  <li
                    key={item}
                    onClick={(e) => showExplainer(item, e)}
                    className={explainerMode ? 'cursor-help bg-yellow-50 px-2 py-1 rounded hover:bg-yellow-100 -mx-2' : ''}
                  >
                    {item}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="font-bold text-gray-900 mb-2">ACK/NAK Responses</h3>
              <ul className="text-sm space-y-1">
                {[
                  { code: 'AA', desc: 'Application Accept' },
                  { code: 'AE', desc: 'Application Error (Warning)' },
                  { code: 'AR', desc: 'Application Reject (Fatal)' },
                ].map((ack) => (
                  <li
                    key={ack.code}
                    onClick={(e) => showExplainer(ack.code, e)}
                    className={`text-gray-900 ${
                      explainerMode ? 'cursor-help bg-yellow-50 px-2 py-1 rounded hover:bg-yellow-100 -mx-2' : ''
                    }`}
                  >
                    {ack.code} - {ack.desc}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="font-bold text-gray-900 mb-2">Error Sources</h3>
              <ul className="text-sm text-gray-900 space-y-1">
                {[
                  'Pre-flight validation',
                  'State NAK rejections',
                ].map((item) => (
                  <li
                    key={item}
                    onClick={(e) => showExplainer(item, e)}
                    className={explainerMode ? 'cursor-help bg-yellow-50 px-2 py-1 rounded hover:bg-yellow-100 -mx-2' : ''}
                  >
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>

      {/* AI Explainer Mode Indicator */}
      {explainerMode && (
        <div className="fixed bottom-4 left-4 bg-yellow-400 text-yellow-900 px-4 py-2 rounded-lg shadow-lg flex items-center gap-2 z-40">
          <Bot className="w-5 h-5 animate-pulse" />
          <span className="font-medium">AI Guide Mode: Click any highlighted element for explanation</span>
        </div>
      )}

      {/* AI Explainer Modal */}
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
                    <h2 className="text-xl font-bold text-gray-900">
                      {EXPLAINERS[activeExplainer].title}
                    </h2>
                    <p className="text-sm text-gray-700">AI Explanation</p>
                  </div>
                </div>
                <button
                  onClick={() => setActiveExplainer(null)}
                  className="text-gray-400 hover:text-gray-600 p-1"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>

              <div className="prose prose-sm max-w-none">
                <p className="text-gray-700 leading-relaxed">
                  {EXPLAINERS[activeExplainer].explanation}
                </p>

                {EXPLAINERS[activeExplainer].details && (
                  <div className="mt-4 bg-gray-50 rounded-lg p-4">
                    <h3 className="font-semibold text-gray-900 mb-2 flex items-center gap-2">
                      <HelpCircle className="w-4 h-4" />
                      Key Points
                    </h3>
                    <ul className="space-y-2">
                      {EXPLAINERS[activeExplainer].details!.map((detail, index) => (
                        <li key={index} className="text-sm text-gray-600 flex items-start gap-2">
                          <span className="text-blue-500 mt-1">•</span>
                          {detail}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              <div className="mt-6 pt-4 border-t border-gray-200 flex items-center justify-between">
                <span className="text-xs text-gray-400">Powered by Delphi AI</span>
                <button
                  onClick={() => setActiveExplainer(null)}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium"
                >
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
