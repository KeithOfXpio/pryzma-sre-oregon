'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Send,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Database,
  ArrowRight,
  RefreshCw,
  FileText,
  Activity,
  Clock,
  ChevronDown,
  ChevronUp,
  Loader2,
  Stethoscope,
  ArrowUpRight,
  Zap,
  Shield,
  Play,
  Inbox,
  ServerCog,
  Save,
  Trash2,
  Users,
  BarChart3,
  Wrench,
} from 'lucide-react';

// ============================================
// DBHDS Code Tables (static — matches seed data)
// ============================================

const GENDER_CODE = [
  { code: '01A', label: 'Male' },
  { code: '02A', label: 'Female' },
  { code: '97A', label: 'Unknown' },
  { code: '98A', label: 'Not Collected' },
];

const RACE_CODE = [
  { code: '01A', label: 'Alaskan Native' },
  { code: '02A', label: 'American Indian' },
  { code: '03A', label: 'Asian or Pacific Islander' },
  { code: '04A', label: 'Black' },
  { code: '05A', label: 'White' },
  { code: '06A', label: 'Vietnamese' },
  { code: '07A', label: 'Chinese' },
  { code: '08A', label: 'Japanese' },
  { code: '09A', label: 'Asian Indian' },
  { code: '10A', label: 'Korean' },
  { code: '11A', label: 'Hawaiian' },
  { code: '12A', label: 'Samoan' },
  { code: '13A', label: 'Filipino' },
  { code: '14A', label: 'Guamanian' },
  { code: '15A', label: 'Other Asian/Pacific Islander' },
  { code: '97A', label: 'Unknown' },
  { code: '98A', label: 'Not Collected' },
];

const HISPANIC_ORIGIN = [
  { code: '01A', label: 'Not of Hispanic Origin' },
  { code: '02A', label: 'Mexican' },
  { code: '03A', label: 'Puerto Rican' },
  { code: '04A', label: 'Cuban / Other' },
  { code: '97A', label: 'Unknown' },
  { code: '98A', label: 'Not Collected' },
];

const MILITARY_STATUS = [
  { code: '01A', label: 'Active Duty' },
  { code: '02A', label: 'Veteran' },
  { code: '03A', label: 'None' },
  { code: '97A', label: 'Unknown' },
  { code: '98A', label: 'Not Collected' },
];

const PATIENT_CLASS = [
  { code: 'O', label: 'Outpatient' },
  { code: 'I', label: 'Inpatient' },
  { code: 'E', label: 'Emergency' },
  { code: 'R', label: 'Recurring' },
];

const REFERRAL_SOURCE = [
  { code: '01A', label: 'Individual / Self' },
  { code: '02A', label: 'Alcohol/Drug Abuse Provider' },
  { code: '03A', label: 'Other Health Care Provider' },
  { code: '04A', label: 'School / Education' },
  { code: '05A', label: 'Employer / EAP' },
  { code: '06A', label: 'Other Community Referral' },
  { code: '07A', label: 'Court / Criminal Justice' },
  { code: '97A', label: 'Unknown' },
  { code: '98A', label: 'Not Collected' },
];

const DISCHARGE_STATUS = [
  { code: '01A', label: 'Treatment Completed' },
  { code: '02A', label: 'Dropped Out / Left AMA' },
  { code: '03A', label: 'Terminated by Facility' },
  { code: '04A', label: 'Transferred' },
  { code: '05A', label: 'Incarcerated' },
  { code: '06A', label: 'Death' },
  { code: '07A', label: 'Other' },
  { code: '97A', label: 'Unknown' },
];

const TYPE_OF_RESIDENCE = [
  { code: '01A', label: 'Private Residence' },
  { code: '02A', label: 'Halfway House / Transitional' },
  { code: '03A', label: 'Residential Care' },
  { code: '04A', label: 'Correctional Facility' },
  { code: '05A', label: 'Homeless (shelter)' },
  { code: '06A', label: 'Homeless (street)' },
  { code: '07A', label: 'Dependent / Foster' },
  { code: '97A', label: 'Unknown' },
  { code: '98A', label: 'Not Collected' },
];

const EDUCATION_LEVEL = [
  { code: '01A', label: 'Less than High School' },
  { code: '02A', label: 'High School / GED' },
  { code: '03A', label: 'Some College' },
  { code: '04A', label: 'College Graduate' },
  { code: '05A', label: 'Graduate / Professional' },
  { code: '97A', label: 'Unknown' },
  { code: '98A', label: 'Not Collected' },
];

const EMPLOYMENT_STATUS = [
  { code: '01A', label: 'Full-time' },
  { code: '02A', label: 'Part-time' },
  { code: '03A', label: 'Unemployed - Looking' },
  { code: '04A', label: 'Unemployed - Not Looking' },
  { code: '05A', label: 'Not in Labor Force' },
  { code: '06A', label: 'Homemaker' },
  { code: '07A', label: 'Student' },
  { code: '08A', label: 'Retired' },
  { code: '09A', label: 'Disabled' },
  { code: '96A', label: 'N/A' },
  { code: '97A', label: 'Unknown' },
  { code: '98A', label: 'Not Collected' },
];

const DRUG_TYPE = [
  { code: '01A', label: 'Alcohol' },
  { code: '02A', label: 'Cocaine/Crack' },
  { code: '03A', label: 'Marijuana/Hashish' },
  { code: '04A', label: 'Heroin' },
  { code: '05A', label: 'Non-Rx Methadone' },
  { code: '06A', label: 'Other Opiates/Synthetics' },
  { code: '07A', label: 'PCP' },
  { code: '08A', label: 'Other Hallucinogens' },
  { code: '09A', label: 'Methamphetamine' },
  { code: '10A', label: 'Other Amphetamines' },
  { code: '11A', label: 'Other Stimulants' },
  { code: '12A', label: 'Benzodiazepines' },
  { code: '13A', label: 'Other Tranquilizers' },
  { code: '14A', label: 'Barbiturates' },
  { code: '15A', label: 'Other Sedatives/Hypnotics' },
  { code: '16A', label: 'Inhalants' },
  { code: '17A', label: 'Over-the-Counter' },
  { code: '18A', label: 'Fentanyl (Illicit)' },
  { code: '19A', label: 'Nicotine/Tobacco' },
  { code: '96A', label: 'N/A' },
  { code: '97A', label: 'Unknown' },
  { code: '99A', label: 'None Reported' },
];

const DRUG_METHOD = [
  { code: '01A', label: 'Oral' },
  { code: '02A', label: 'Smoking' },
  { code: '03A', label: 'Inhalation' },
  { code: '04A', label: 'Injection (IV)' },
  { code: '05A', label: 'Injection (IM)' },
  { code: '06A', label: 'Other' },
  { code: '96A', label: 'N/A' },
  { code: '97A', label: 'Unknown' },
];

const DRUG_FREQUENCY = [
  { code: '01A', label: 'No Past Month Use' },
  { code: '02A', label: '1-3 Times in Past Month' },
  { code: '03A', label: '1-2 Times Per Week' },
  { code: '04A', label: '3-6 Times Per Week' },
  { code: '05A', label: 'Daily' },
  { code: '96A', label: 'N/A' },
  { code: '97A', label: 'Unknown' },
];

const SMI_SED_STATUS = [
  { code: '01A', label: 'SMI' },
  { code: '02A', label: 'SED' },
  { code: '03A', label: 'Neither SMI nor SED' },
  { code: '97A', label: 'Unknown' },
  { code: '98A', label: 'Not Collected' },
];

const SYSTEM_TRANSACTION_TYPE = [
  { code: 'A', label: 'Add' },
  { code: 'C', label: 'Change' },
  { code: 'D', label: 'Delete' },
];

const CLIENT_TRANSACTION_TYPE = [
  { code: 'MOT', label: 'MOT - Mental Health Outpatient' },
  { code: 'DAP', label: 'DAP - Day Activity Program' },
  { code: 'MHI', label: 'MHI - Mental Health Inpatient' },
];

const DISCHARGE_CLIENT_TRAN_TYPE = [
  { code: 'D', label: 'Discharge' },
  { code: 'E', label: 'End of Fiscal Year' },
  { code: 'U', label: 'Update' },
];

const PREGNANT_STATUS = [
  { code: '01A', label: 'Yes' },
  { code: '02A', label: 'No' },
  { code: '96A', label: 'N/A (Male)' },
  { code: '97A', label: 'Unknown' },
  { code: '98A', label: 'Not Collected' },
];

const GENDER_IDENTITY = [
  { code: '01A', label: 'Male' },
  { code: '02A', label: 'Female' },
  { code: '03A', label: 'Transgender Male-to-Female' },
  { code: '04A', label: 'Transgender Female-to-Male' },
  { code: '05A', label: 'Non-Binary' },
  { code: '06A', label: 'Other' },
  { code: '97A', label: 'Unknown' },
  { code: '98A', label: 'Not Collected' },
];

const SOCIAL_CONNECTEDNESS = [
  { code: '01A', label: 'Has Social Support' },
  { code: '02A', label: 'No Social Support' },
  { code: '97A', label: 'Unknown' },
  { code: '98A', label: 'Not Collected' },
];

const DIAGNOSIS_TYPE = [
  { code: 'A', label: 'Admitting' },
  { code: 'D', label: 'Delete' },
  { code: 'F', label: 'Final' },
  { code: 'W', label: 'Working' },
];

// ============================================
// Types
// ============================================

type MessageType = 'A01' | 'A03' | 'A05' | 'A08';

interface FlowStep {
  id: string;
  label: string;
  icon: React.ReactNode;
  status: 'pending' | 'active' | 'success' | 'error';
  detail?: string;
}

interface ValidationError {
  field: string;
  code: string;
  message: string;
  severity: string;
  value?: string;
}

interface PipelineBatch {
  id: number;
  batch_number: string;
  status: string;
  total_records: number;
  created_at: string;
  file_name?: string;
}

interface SpStatus {
  pending_outbound: number;
  sent_outbound: number;
  error_outbound: number;
  unacknowledged_inbound: number;
  last_sp_run: string | null;
}

interface VolumeTestResult {
  total_processed?: number;
  accepted?: number;
  rejected_ae?: number;
  rejected_ar?: number;
  rejected_extract?: number;
  feedback_written?: number;
  duration_ms?: number;
  by_clinician?: Record<string, { total: number; accepted: number; rejected: number }>;
  // Seed result fields
  inserted?: number;
  valid?: number;
  intentional_errors?: number;
  // Stage results
  stage?: string;
  total?: number;
  rejected?: number;
  // Purge results
  total_deleted?: number;
  by_table?: Record<string, number>;
}

interface ClinicianQueueItem {
  id: number;
  consumer_id: string;
  visit_number: string;
  message_type: string;
  error_field: string | null;
  error_code: string | null;
  error_message: string | null;
  severity: string | null;
  acknowledged: boolean;
  created_at: string;
}

interface ClinicianQueueData {
  clinician_id: string;
  summary: {
    total_records: number;
    accepted: number;
    total_rejected: number;
    pending_fixes: number;
    acknowledged: number;
  };
  rejections: ClinicianQueueItem[];
}

interface FeedbackResult {
  id: number;
  consumer_id: string;
  visit_number: string;
  message_type: string;
  submission_status: string;
  error_field?: string;
  error_code?: string;
  error_message?: string;
  severity?: string;
  current_value?: string;
  valid_values?: string;
  created_at: string;
}

// ============================================
// Helper: today in YYYYMMDD
// ============================================
function todayYYYYMMDD(): string {
  const d = new Date();
  const y = d.getFullYear().toString();
  const m = (d.getMonth() + 1).toString().padStart(2, '0');
  const day = d.getDate().toString().padStart(2, '0');
  return `${y}${m}${day}`;
}

function generateVisitNumber(): string {
  return 'V-' + Math.random().toString(36).substring(2, 10).toUpperCase();
}

// ============================================
// Dropdown component
// ============================================
function Select({
  id,
  label,
  value,
  onChange,
  options,
  required,
  hasError,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { code: string; label: string }[];
  required?: boolean;
  hasError?: boolean;
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-gray-600 mb-1">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full px-2 py-1.5 text-sm border rounded ${
          hasError ? 'border-red-500 bg-red-50' : 'border-gray-300'
        } focus:outline-none focus:ring-1 focus:ring-blue-500`}
      >
        <option value="">-- Select --</option>
        {options.map((o) => (
          <option key={o.code} value={o.code}>
            {o.code} - {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

// ============================================
// Text input component
// ============================================
function TextInput({
  id,
  label,
  value,
  onChange,
  placeholder,
  required,
  maxLength,
  hasError,
  disabled,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  required?: boolean;
  maxLength?: number;
  hasError?: boolean;
  disabled?: boolean;
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-gray-600 mb-1">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      <input
        id={id}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={maxLength}
        disabled={disabled}
        className={`w-full px-2 py-1.5 text-sm border rounded ${
          hasError ? 'border-red-500 bg-red-50' : 'border-gray-300'
        } ${disabled ? 'bg-gray-100 text-gray-500' : ''} focus:outline-none focus:ring-1 focus:ring-blue-500`}
      />
    </div>
  );
}

// ============================================
// Flow step visualization
// ============================================
function FlowStepCard({ step, isLast }: { step: FlowStep; isLast: boolean }) {
  const bgColors = {
    pending: 'bg-gray-100 border-gray-300',
    active: 'bg-blue-50 border-blue-400 animate-pulse',
    success: 'bg-green-50 border-green-400',
    error: 'bg-red-50 border-red-400',
  };
  const iconColors = {
    pending: 'text-gray-400',
    active: 'text-blue-600',
    success: 'text-green-600',
    error: 'text-red-600',
  };

  return (
    <div className="flex items-center">
      <div className={`flex items-center gap-2 px-3 py-2 rounded-lg border ${bgColors[step.status]} transition-all duration-500`}>
        <span className={iconColors[step.status]}>{step.icon}</span>
        <div>
          <div className="text-xs font-semibold">{step.label}</div>
          {step.detail && <div className="text-[10px] text-gray-500 mt-0.5">{step.detail}</div>}
        </div>
        {step.status === 'active' && <Loader2 className="w-3 h-3 animate-spin text-blue-500" />}
        {step.status === 'success' && <CheckCircle2 className="w-3 h-3 text-green-500" />}
        {step.status === 'error' && <XCircle className="w-3 h-3 text-red-500" />}
      </div>
      {!isLast && <ArrowRight className="w-4 h-4 text-gray-400 mx-1 flex-shrink-0" />}
    </div>
  );
}

// ============================================
// Main Component
// ============================================
export default function NextGenSimulatorPage() {
  // Message type
  const [messageType, setMessageType] = useState<MessageType>('A01');

  // PID fields
  const [consumerId, setConsumerId] = useState('');
  const [lastName, setLastName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [middleName, setMiddleName] = useState('');
  const [dob, setDob] = useState('');
  const [genderCode, setGenderCode] = useState('');
  const [raceCode, setRaceCode] = useState('');
  const [hispanicOrigin, setHispanicOrigin] = useState('');
  const [ssn, setSsn] = useState('');
  const [streetAddress, setStreetAddress] = useState('');
  const [city, setCity] = useState('');
  const [statePID] = useState('VA');
  const [zipCode, setZipCode] = useState('');
  const [countyFips, setCountyFips] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [militaryStatus, setMilitaryStatus] = useState('');

  // PV1 fields
  const [visitNumber, setVisitNumber] = useState(generateVisitNumber());
  const [patientClass, setPatientClass] = useState('O');
  const [referralSource, setReferralSource] = useState('');
  const [admissionDate, setAdmissionDate] = useState(todayYYYYMMDD());
  const [dischargeDate, setDischargeDate] = useState('');
  const [dischargeStatus, setDischargeStatus] = useState('');

  // ZAA fields
  const [typeOfResidence, setTypeOfResidence] = useState('');
  const [educationLevel, setEducationLevel] = useState('');
  const [employmentStatus, setEmploymentStatus] = useState('');
  const [priorEpisodes, setPriorEpisodes] = useState('');
  const [drugTypePrimary, setDrugTypePrimary] = useState('');
  const [methodPrimary, setMethodPrimary] = useState('');
  const [frequencyPrimary, setFrequencyPrimary] = useState('');
  const [ageFirstUsePrimary, setAgeFirstUsePrimary] = useState('');
  const [drugTypeSecondary, setDrugTypeSecondary] = useState('');
  const [methodSecondary, setMethodSecondary] = useState('');
  const [frequencySecondary, setFrequencySecondary] = useState('');
  const [ageFirstUseSecondary, setAgeFirstUseSecondary] = useState('');
  const [drugTypeTertiary, setDrugTypeTertiary] = useState('');
  const [methodTertiary, setMethodTertiary] = useState('');
  const [frequencyTertiary, setFrequencyTertiary] = useState('');
  const [ageFirstUseTertiary, setAgeFirstUseTertiary] = useState('');
  const [arrestsPrior30, setArrestsPrior30] = useState('');
  const [socialConnectedness, setSocialConnectedness] = useState('');
  const [smiSedStatus, setSmiSedStatus] = useState('');
  const [systemTransactionType, setSystemTransactionType] = useState('A');
  const [clientTransactionType, setClientTransactionType] = useState('');
  const [dischargeClientTranType, setDischargeClientTranType] = useState('');
  const [pregnantStatus, setPregnantStatus] = useState('');
  const [genderIdentity, setGenderIdentity] = useState('');

  // DG1 fields
  const [diagCode, setDiagCode] = useState('');
  const [diagStartDate, setDiagStartDate] = useState('');
  const [diagType, setDiagType] = useState('A');

  // Submission state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [flowSteps, setFlowSteps] = useState<FlowStep[]>([]);
  const [errors, setErrors] = useState<ValidationError[]>([]);
  const [warnings, setWarnings] = useState<ValidationError[]>([]);
  const [submissionResult, setSubmissionResult] = useState<'accepted' | 'rejected' | null>(null);
  const [errorFields, setErrorFields] = useState<Set<string>>(new Set());

  // Pipeline state
  const [batches, setBatches] = useState<PipelineBatch[]>([]);
  const [pipelineLoading, setPipelineLoading] = useState(false);
  const [pipelineMessage, setPipelineMessage] = useState('');
  const [worklistExpanded, setWorklistExpanded] = useState(true);
  const [pipelineExpanded, setPipelineExpanded] = useState(true);

  // SP simulation state
  const [spStatus, setSpStatus] = useState<SpStatus | null>(null);
  const [spRunning, setSpRunning] = useState(false);
  const [spMessage, setSpMessage] = useState('');
  const [spSeeding, setSpSeeding] = useState(false);
  const [feedbackResults, setFeedbackResults] = useState<FeedbackResult[]>([]);
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const [spExpanded, setSpExpanded] = useState(true);

  // Volume test state
  const [volExpanded, setVolExpanded] = useState(false);
  const [volSeeding, setVolSeeding] = useState(false);
  const [volRunning, setVolRunning] = useState(false);
  const [volPurging, setVolPurging] = useState(false);
  const [volMessage, setVolMessage] = useState('');
  const [volResult, setVolResult] = useState<VolumeTestResult | null>(null);
  const [volStage, setVolStage] = useState<string>('');
  const [selectedClinician, setSelectedClinician] = useState('CLIN-001');
  const [clinicianQueue, setClinicianQueue] = useState<ClinicianQueueData | null>(null);
  const [clinicianLoading, setClinicianLoading] = useState(false);
  const [fixingId, setFixingId] = useState<number | null>(null);

  const formRef = useRef<HTMLDivElement>(null);

  const isDischarge = messageType === 'A03';

  // Load pipeline status
  const fetchPipeline = useCallback(async () => {
    try {
      const res = await fetch('/api/batches');
      if (res.ok) {
        const data = await res.json();
        setBatches(data.batches || []);
      }
    } catch {
      // ignore
    }
  }, []);

  // Load SP status
  const fetchSpStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/sp/status');
      if (res.ok) {
        const data = await res.json();
        setSpStatus(data);
      }
    } catch {
      // ignore
    }
  }, []);

  // Load feedback results
  const fetchFeedback = useCallback(async () => {
    try {
      const res = await fetch('/api/sp/feedback');
      if (res.ok) {
        const data = await res.json();
        setFeedbackResults(data.results || []);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    fetchPipeline();
    fetchSpStatus();
    fetchFeedback();
  }, [fetchPipeline, fetchSpStatus, fetchFeedback]);

  // Seed SP test data
  const handleSpSeed = async () => {
    setSpSeeding(true);
    setSpMessage('');
    try {
      const res = await fetch('/api/sp/seed', { method: 'POST' });
      const data = await res.json();
      setSpMessage(data.message || `Seeded ${data.inserted} records`);
      fetchSpStatus();
    } catch {
      setSpMessage('Failed to seed test data');
    }
    setSpSeeding(false);
  };

  // Run SP (process staging -> extract API)
  const handleSpRun = async () => {
    setSpRunning(true);
    setSpMessage('');
    try {
      const res = await fetch('/api/sp/run', { method: 'POST' });
      const data = await res.json();
      setSpMessage(data.message || `Processed ${data.processed} records`);
      fetchSpStatus();
      fetchPipeline();
    } catch {
      setSpMessage('SP execution failed');
    }
    setSpRunning(false);
  };

  // Write feedback from pipeline results
  const handleWriteFeedback = async () => {
    setFeedbackLoading(true);
    try {
      const res = await fetch('/api/sp/feedback', { method: 'POST' });
      const data = await res.json();
      setSpMessage(`Feedback: ${data.accepted_written} accepted, ${data.rejected_written} rejected written to inbound`);
      fetchFeedback();
      fetchSpStatus();
    } catch {
      setSpMessage('Failed to write feedback');
    }
    setFeedbackLoading(false);
  };

  // Acknowledge all feedback
  const handleAckAll = async () => {
    try {
      await fetch('/api/sp/feedback/ack', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ all: true }),
      });
      fetchFeedback();
      fetchSpStatus();
    } catch {
      // ignore
    }
  };

  // Scroll to field on fix click
  const scrollToField = (fieldName: string) => {
    const el = document.getElementById(fieldName);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.focus();
      el.classList.add('ring-2', 'ring-red-500');
      setTimeout(() => el.classList.remove('ring-2', 'ring-red-500'), 3000);
    }
  };

  // ── Volume Test Handlers ──

  const handleVolSeed = async () => {
    setVolSeeding(true);
    setVolMessage('Seeding 2000 records...');
    setVolResult(null);
    try {
      const res = await fetch('/api/test/seed-volume', { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        setVolMessage(`Seeded ${data.inserted} records (${data.valid} valid, ${data.intentional_errors} with errors) in ${data.duration_ms}ms`);
        setVolResult(data);
      } else {
        setVolMessage(`Seed failed: ${data.error}`);
      }
    } catch {
      setVolMessage('Seed request failed');
    }
    setVolSeeding(false);
    fetchSpStatus();
  };

  const handleVolRun = async (stage?: string) => {
    setVolRunning(true);
    const stageLabel = stage || 'all stages';
    setVolMessage(`Running volume test (${stageLabel})...`);
    setVolStage(stage || '');
    setVolResult(null);
    try {
      const url = stage ? `/api/test/run-volume?stage=${stage}` : '/api/test/run-volume';
      const res = await fetch(url, { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        setVolResult(data);
        if (stage === 'extract') {
          setVolMessage(`Extract: ${data.accepted} accepted, ${data.rejected} rejected in ${data.duration_ms}ms`);
        } else if (stage === 'pipeline') {
          setVolMessage(`Pipeline: ${data.accepted} accepted, ${data.rejected_ae} AE, ${data.rejected_ar} AR in ${data.duration_ms}ms`);
        } else if (stage === 'feedback') {
          setVolMessage(`Feedback: ${data.accepted_written} accepted, ${data.rejected_written} rejected written in ${data.duration_ms}ms`);
        } else {
          setVolMessage(`Volume test complete: ${data.accepted} accepted, ${data.rejected_extract} rejected in ${data.duration_ms}ms`);
        }
      } else {
        setVolMessage(`Volume test failed: ${data.error}`);
      }
    } catch {
      setVolMessage('Volume test request failed');
    }
    setVolRunning(false);
    fetchSpStatus();
  };

  const handleVolPurge = async () => {
    if (!confirm('Delete all test records (VOL-, T101A, NGTEST, 101A-TEST)?')) return;
    setVolPurging(true);
    setVolMessage('Purging test data...');
    setVolResult(null);
    try {
      const res = await fetch('/api/test/purge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (res.ok) {
        setVolMessage(`Purged ${data.total_deleted} records across ${Object.keys(data.by_table).length} tables`);
        setVolResult(data);
      } else {
        setVolMessage(`Purge failed: ${data.error}`);
      }
    } catch {
      setVolMessage('Purge request failed');
    }
    setVolPurging(false);
    fetchSpStatus();
  };

  const fetchClinicianQueue = useCallback(async (clinician?: string) => {
    const clin = clinician || selectedClinician;
    setClinicianLoading(true);
    try {
      const res = await fetch(`/api/test/clinician-queue?clinician=${clin}`);
      if (res.ok) {
        const data = await res.json();
        setClinicianQueue(data);
      }
    } catch {
      // ignore
    }
    setClinicianLoading(false);
  }, [selectedClinician]);

  const handleClinicianChange = (clin: string) => {
    setSelectedClinician(clin);
    fetchClinicianQueue(clin);
  };

  const handleFixRecord = async (item: ClinicianQueueItem) => {
    if (!item.error_field) return;
    setFixingId(item.id);

    // Determine a valid fix value based on the error field
    let newValue = '04A'; // default good value
    if (item.error_field === 'race_code') newValue = '04A';
    else if (item.error_field === 'education_level') newValue = '14A';
    else if (item.error_field === 'type_of_residence') newValue = '01A';
    else if (item.error_field === 'drug_type_primary') newValue = '02A';
    else if (item.error_field === 'employment_status') newValue = '01A';
    else if (item.error_field === 'consumer_id') {
      // Truncate to 10 chars
      newValue = item.consumer_id.substring(0, 9);
    }

    try {
      const res = await fetch('/api/test/fix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          consumer_id: item.consumer_id,
          field_name: item.error_field,
          new_value: newValue,
          clinician_id: selectedClinician,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setVolMessage(`Fixed ${item.consumer_id}.${item.error_field} = "${newValue}"`);
        fetchClinicianQueue();
      } else {
        setVolMessage(`Fix failed: ${data.error}`);
      }
    } catch {
      setVolMessage('Fix request failed');
    }
    setFixingId(null);
  };

  // Build payload matching ExtractRequest format
  const buildPayload = () => {
    const record: Record<string, unknown> = {
      determined_msg_type: messageType,
      consumer_id: consumerId,
      visit_number: visitNumber,
      // PID
      first_name: firstName,
      last_name: lastName,
      middle_name: middleName || undefined,
      date_of_birth: dob,
      gender_code: genderCode,
      race_code: raceCode,
      hispanic_origin_code: hispanicOrigin,
      military_status: militaryStatus || undefined,
      ssn: ssn || undefined,
      street_address: streetAddress || undefined,
      city: city || undefined,
      state: statePID,
      zip_code: zipCode || undefined,
      county_fips: countyFips || undefined,
      phone: phone || undefined,
      email: email || undefined,
      // PV1
      patient_class: patientClass,
      referral_source_code: referralSource || undefined,
      admission_date: admissionDate,
      discharge_date: dischargeDate || undefined,
      discharge_status: dischargeStatus || undefined,
      // ZAA
      zaa_type_of_residence: typeOfResidence || undefined,
      zaa_education_level: educationLevel || undefined,
      zaa_employment_status: employmentStatus || undefined,
      zaa_prior_episodes: priorEpisodes || undefined,
      zaa_drug_type_primary: drugTypePrimary || undefined,
      zaa_method_primary: methodPrimary || undefined,
      zaa_frequency_primary: frequencyPrimary || undefined,
      zaa_age_first_use_primary: ageFirstUsePrimary || undefined,
      zaa_drug_type_secondary: drugTypeSecondary || undefined,
      zaa_method_secondary: methodSecondary || undefined,
      zaa_frequency_secondary: frequencySecondary || undefined,
      zaa_age_first_use_secondary: ageFirstUseSecondary || undefined,
      zaa_drug_type_tertiary: drugTypeTertiary || undefined,
      zaa_method_tertiary: methodTertiary || undefined,
      zaa_frequency_tertiary: frequencyTertiary || undefined,
      zaa_age_first_use_tertiary: ageFirstUseTertiary || undefined,
      zaa_arrests_prior_30: arrestsPrior30 || undefined,
      zaa_social_connectedness: socialConnectedness || undefined,
      zaa_smi_sed_status: smiSedStatus || undefined,
      zaa_system_transaction_type: systemTransactionType,
      zaa_client_transaction_type: clientTransactionType || undefined,
      zaa_discharge_client_tran_type: dischargeClientTranType || undefined,
      zaa_pregnant_status: pregnantStatus || undefined,
      zaa_gender_identity: genderIdentity || undefined,
    };

    // DG1
    if (diagCode) {
      record.diagnoses = [{
        set_id: 1,
        code: diagCode,
        start_date: diagStartDate || undefined,
        type: diagType,
      }];
    }

    return {
      agency_code: '101A',
      records: [record],
    };
  };

  // Submit flow — saves to NextGen staging table (SP simulation)
  const handleSubmit = async () => {
    setIsSubmitting(true);
    setErrors([]);
    setWarnings([]);
    setSubmissionResult(null);
    setErrorFields(new Set());

    const initialSteps: FlowStep[] = [
      { id: 'save', label: 'NextGen Save', icon: <Save className="w-4 h-4" />, status: 'pending' },
      { id: 'staging', label: 'Staging Table', icon: <Database className="w-4 h-4" />, status: 'pending' },
      { id: 'sp', label: 'SP Ready', icon: <ServerCog className="w-4 h-4" />, status: 'pending' },
    ];
    setFlowSteps(initialSteps);

    // Step 1: Clinician saves in NextGen
    await delay(600);
    setFlowSteps(prev => updateStep(prev, 'save', 'active', 'Saving to NextGen EHR...'));
    await delay(800);
    const payload = buildPayload();
    setFlowSteps(prev => updateStep(prev, 'save', 'success', `${messageType} record saved`));

    // Step 2: Write to staging table
    await delay(400);
    setFlowSteps(prev => updateStep(prev, 'staging', 'active', 'INSERT INTO nextgen_staging_outbound...'));

    try {
      const res = await fetch('/api/sp/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (res.ok && data.success) {
        setFlowSteps(prev => updateStep(prev, 'staging', 'success', `staging_id = ${data.staging_id}`));
        await delay(400);
        setFlowSteps(prev => updateStep(prev, 'sp', 'success', 'Pending SP execution. Click "Run SP" to process.'));
        setSubmissionResult('accepted');
        setVisitNumber(generateVisitNumber());
        fetchSpStatus();
      } else {
        setFlowSteps(prev => updateStep(prev, 'staging', 'error', data.error || 'Save failed'));
        setFlowSteps(prev => updateStep(prev, 'sp', 'error', 'Blocked'));
        setSubmissionResult('rejected');
        setErrors([{
          field: 'staging',
          code: 'SP-001',
          severity: 'FATAL',
          message: data.error || 'Failed to write to staging table',
        }]);
      }
    } catch (err) {
      setFlowSteps(prev => updateStep(prev, 'staging', 'error', 'Network error'));
      setFlowSteps(prev => updateStep(prev, 'sp', 'error', 'Failed'));
      setSubmissionResult('rejected');
      setErrors([{
        field: 'network',
        code: 'SYS-001',
        severity: 'FATAL',
        message: `Connection failed: ${err instanceof Error ? err.message : 'Unknown error'}. Is Pryzma SRE running?`,
      }]);
    }

    setIsSubmitting(false);
  };

  // Run pipeline
  const handleRunPipeline = async () => {
    setPipelineLoading(true);
    setPipelineMessage('');
    try {
      const res = await fetch('/api/pipeline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (res.ok) {
        setPipelineMessage(`HL7 batch generated: ${data.batch_number || data.file_name || 'Success'} (${data.total_records || 0} records)`);
        fetchPipeline();
      } else {
        setPipelineMessage(`Error: ${data.error || data.message}`);
      }
    } catch {
      setPipelineMessage('Pipeline request failed');
    }
    setPipelineLoading(false);
  };

  // Run preflight
  const handleRunPreflight = async () => {
    setPipelineLoading(true);
    setPipelineMessage('');
    try {
      const res = await fetch('/api/pipeline/preflight', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (res.ok) {
        setPipelineMessage(`Preflight complete: ${data.total_records || 0} records, ${data.errors_found || 0} errors`);
      } else {
        setPipelineMessage(`Error: ${data.error || data.message}`);
      }
    } catch {
      setPipelineMessage('Preflight request failed');
    }
    setPipelineLoading(false);
  };

  const hasError = (fieldName: string) => errorFields.has(fieldName);

  return (
    <div className="min-h-screen bg-slate-100">
      {/* ======= NextGen Header (Blue) ======= */}
      <header className="bg-gradient-to-r from-blue-900 to-blue-700 text-white shadow-lg">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-14">
            <div className="flex items-center gap-3">
              {/* NextGen Logo */}
              <img
                src="/nextgen-logo.svg"
                alt="NextGen Healthcare"
                className="h-7"
                style={{ filter: 'brightness(0) invert(1)' }}
              />
              <span className="text-blue-200 text-xs ml-1 border-l border-blue-500 pl-3">State Reporting Module</span>
            </div>
            <div className="flex items-center gap-4">
              <div className="text-xs bg-blue-800 border border-blue-600 px-3 py-1 rounded-full hidden sm:flex items-center gap-1.5">
                <Shield className="w-3 h-3" />
                Agency: 101A (Fairfax CSB)
              </div>
              <div className="text-[10px] text-blue-300 hidden sm:block">
                Powered by Pryzma SRE
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* ======= Tab Bar ======= */}
      <div className="bg-white border-b shadow-sm">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-1 h-10">
            <button
              className="px-4 py-2 text-sm font-medium border-b-2 border-blue-600 text-blue-700 bg-blue-50 rounded-t"
            >
              <span className="flex items-center gap-1.5">
                <Stethoscope className="w-3.5 h-3.5" />
                NextGen EHR
              </span>
            </button>
            <a
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2 text-sm font-medium text-gray-500 hover:text-green-700 hover:bg-green-50 rounded-t border-b-2 border-transparent hover:border-green-400 transition-all"
            >
              <span className="flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5" />
                Pryzma Dashboard
                <ArrowUpRight className="w-3 h-3 opacity-50" />
              </span>
            </a>
            <a
              href="/pipeline"
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2 text-sm font-medium text-gray-500 hover:text-green-700 hover:bg-green-50 rounded-t border-b-2 border-transparent hover:border-green-400 transition-all"
            >
              <span className="flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5" />
                Pipeline
                <ArrowUpRight className="w-3 h-3 opacity-50" />
              </span>
            </a>
            <a
              href="/batches"
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2 text-sm font-medium text-gray-500 hover:text-green-700 hover:bg-green-50 rounded-t border-b-2 border-transparent hover:border-green-400 transition-all"
            >
              <span className="flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5" />
                Batches
                <ArrowUpRight className="w-3 h-3 opacity-50" />
              </span>
            </a>
            <a
              href="/rejections"
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2 text-sm font-medium text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-t border-b-2 border-transparent hover:border-red-400 transition-all"
            >
              <span className="flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" />
                Rejections
                <ArrowUpRight className="w-3 h-3 opacity-50" />
              </span>
            </a>
          </div>
        </div>
      </div>

      {/* ======= Flow Visualization ======= */}
      {flowSteps.length > 0 && (
        <div className="bg-white border-b shadow-sm">
          <div className="max-w-[1600px] mx-auto px-4 py-3">
            <div className="flex items-center gap-1 overflow-x-auto">
              <span className="text-xs font-semibold text-gray-500 mr-2">DATA FLOW:</span>
              {flowSteps.map((step, i) => (
                <FlowStepCard key={step.id} step={step} isLast={i === flowSteps.length - 1} />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ======= Main Content ======= */}
      <div className="max-w-[1600px] mx-auto px-4 py-4">
        <div className="grid grid-cols-1 xl:grid-cols-[1fr_380px] gap-4">

          {/* ======= LEFT: The Form ======= */}
          <div ref={formRef}>
            {/* Message Type Selector */}
            <div className="bg-white rounded-lg shadow-sm border p-4 mb-4">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-bold text-gray-800">VA State Reporting Template</h2>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-gray-500">HL7 Message Type:</span>
                  <select
                    value={messageType}
                    onChange={(e) => setMessageType(e.target.value as MessageType)}
                    className="text-sm border border-blue-300 rounded px-2 py-1 bg-blue-50 text-blue-800 font-medium focus:ring-1 focus:ring-blue-500 focus:outline-none"
                  >
                    <option value="A01">A01 - Admission</option>
                    <option value="A03">A03 - Discharge</option>
                    <option value="A05">A05 - Pre-Admit</option>
                    <option value="A08">A08 - Update</option>
                  </select>
                </div>
              </div>
              <div className="flex gap-2 text-[10px]">
                <span className="bg-blue-100 text-blue-700 px-2 py-0.5 rounded font-semibold">PID</span>
                <span className="bg-purple-100 text-purple-700 px-2 py-0.5 rounded font-semibold">PV1</span>
                <span className="bg-green-100 text-green-700 px-2 py-0.5 rounded font-semibold">ZAA (60 fields)</span>
                <span className="bg-orange-100 text-orange-700 px-2 py-0.5 rounded font-semibold">DG1</span>
                <span className="bg-gray-200 text-gray-600 px-2 py-0.5 rounded font-semibold">HL7 v2.8</span>
              </div>
            </div>

            {/* PID Section */}
            <div className="bg-white rounded-lg shadow-sm border mb-4">
              <div className="bg-blue-600 text-white px-4 py-2 rounded-t-lg flex items-center gap-2">
                <Database className="w-4 h-4" />
                <span className="text-sm font-semibold">PID - Patient Identification</span>
              </div>
              <div className="p-4">
                <fieldset className="mb-4">
                  <legend className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Identifiers</legend>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <TextInput id="consumer_id" label="Consumer ID" value={consumerId} onChange={setConsumerId} required placeholder="DBHDS Patient ID" hasError={hasError('consumer_id')} />
                    <TextInput id="ssn" label="SSN" value={ssn} onChange={setSsn} placeholder="9 digits" maxLength={9} hasError={hasError('ssn')} />
                    <TextInput id="visit_number" label="Visit Number" value={visitNumber} onChange={setVisitNumber} required hasError={hasError('visit_number')} />
                    <Select id="military_status" label="Military Status" value={militaryStatus} onChange={setMilitaryStatus} options={MILITARY_STATUS} />
                  </div>
                </fieldset>
                <fieldset className="mb-4">
                  <legend className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Demographics</legend>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <TextInput id="last_name" label="Last Name" value={lastName} onChange={setLastName} required hasError={hasError('last_name')} />
                    <TextInput id="first_name" label="First Name" value={firstName} onChange={setFirstName} required hasError={hasError('first_name')} />
                    <TextInput id="middle_name" label="Middle Name" value={middleName} onChange={setMiddleName} />
                    <TextInput id="date_of_birth" label="Date of Birth" value={dob} onChange={setDob} required placeholder="YYYYMMDD" maxLength={8} hasError={hasError('dob')} />
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-3">
                    <Select id="gender_code" label="Gender Code" value={genderCode} onChange={setGenderCode} options={GENDER_CODE} required hasError={hasError('gender')} />
                    <Select id="race_code" label="Race Code" value={raceCode} onChange={setRaceCode} options={RACE_CODE} required hasError={hasError('race')} />
                    <Select id="hispanic_origin_code" label="Hispanic Origin" value={hispanicOrigin} onChange={setHispanicOrigin} options={HISPANIC_ORIGIN} required hasError={hasError('hispanic_origin')} />
                    <TextInput id="phone" label="Phone" value={phone} onChange={setPhone} placeholder="(540) 555-0100" />
                  </div>
                </fieldset>
                <fieldset>
                  <legend className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Address</legend>
                  <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                    <div className="col-span-2">
                      <TextInput id="street_address" label="Street Address" value={streetAddress} onChange={setStreetAddress} hasError={hasError('street_address')} />
                    </div>
                    <TextInput id="city" label="City" value={city} onChange={setCity} hasError={hasError('city')} />
                    <TextInput id="state" label="State" value={statePID} onChange={() => {}} disabled />
                    <TextInput id="zip_code" label="ZIP Code" value={zipCode} onChange={setZipCode} placeholder="22030" maxLength={10} hasError={hasError('zip')} />
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-3">
                    <TextInput id="county_fips" label="County FIPS" value={countyFips} onChange={setCountyFips} placeholder="51059" maxLength={5} hasError={hasError('county_fips')} />
                    <TextInput id="email" label="Email" value={email} onChange={setEmail} placeholder="patient@example.com" />
                  </div>
                </fieldset>
              </div>
            </div>

            {/* PV1 Section */}
            <div className="bg-white rounded-lg shadow-sm border mb-4">
              <div className="bg-purple-600 text-white px-4 py-2 rounded-t-lg flex items-center gap-2">
                <Activity className="w-4 h-4" />
                <span className="text-sm font-semibold">PV1 - Patient Visit</span>
              </div>
              <div className="p-4">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <Select id="patient_class" label="Patient Class" value={patientClass} onChange={setPatientClass} options={PATIENT_CLASS} required />
                  <Select id="referral_source_code" label="Referral Source" value={referralSource} onChange={setReferralSource} options={REFERRAL_SOURCE} hasError={hasError('referral_source')} />
                  <TextInput id="admission_date" label="Admission Date" value={admissionDate} onChange={setAdmissionDate} required={messageType === 'A01'} placeholder="YYYYMMDD" maxLength={8} hasError={hasError('admission_date')} />
                  <TextInput id="discharge_date" label="Discharge Date" value={dischargeDate} onChange={setDischargeDate} required={isDischarge} placeholder="YYYYMMDD" maxLength={8} hasError={hasError('discharge_date')} />
                </div>
                {isDischarge && (
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-3">
                    <Select id="discharge_status" label="Discharge Status" value={dischargeStatus} onChange={setDischargeStatus} options={DISCHARGE_STATUS} required hasError={hasError('discharge_status')} />
                  </div>
                )}
              </div>
            </div>

            {/* ZAA Section */}
            <div className="bg-white rounded-lg shadow-sm border mb-4">
              <div className="bg-green-700 text-white px-4 py-2 rounded-t-lg flex items-center gap-2">
                <Zap className="w-4 h-4" />
                <span className="text-sm font-semibold">ZAA - Behavioral Health (DBHDS Custom Segment)</span>
              </div>
              <div className="p-4">
                <fieldset className="mb-4">
                  <legend className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Status &amp; Demographics</legend>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <Select id="zaa_type_of_residence" label="Type of Residence" value={typeOfResidence} onChange={setTypeOfResidence} options={TYPE_OF_RESIDENCE} hasError={hasError('type_of_residence')} />
                    <Select id="zaa_education_level" label="Education Level" value={educationLevel} onChange={setEducationLevel} options={EDUCATION_LEVEL} hasError={hasError('education_level')} />
                    <Select id="zaa_employment_status" label="Employment Status" value={employmentStatus} onChange={setEmploymentStatus} options={EMPLOYMENT_STATUS} hasError={hasError('employment')} />
                    <TextInput id="zaa_prior_episodes" label="Prior Episodes" value={priorEpisodes} onChange={setPriorEpisodes} placeholder="0-99" maxLength={2} />
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-3">
                    <Select id="zaa_smi_sed_status" label="SMI/SED Status" value={smiSedStatus} onChange={setSmiSedStatus} options={SMI_SED_STATUS} hasError={hasError('smi_sed')} />
                    <Select id="zaa_social_connectedness" label="Social Connectedness" value={socialConnectedness} onChange={setSocialConnectedness} options={SOCIAL_CONNECTEDNESS} />
                    <TextInput id="zaa_arrests_prior_30" label="Arrests Prior 30 Days" value={arrestsPrior30} onChange={setArrestsPrior30} placeholder="0-99" maxLength={2} />
                    <Select id="zaa_pregnant_status" label="Pregnant Status" value={pregnantStatus} onChange={setPregnantStatus} options={PREGNANT_STATUS} hasError={hasError('pregnant')} />
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-3">
                    <Select id="zaa_gender_identity" label="Gender Identity" value={genderIdentity} onChange={setGenderIdentity} options={GENDER_IDENTITY} />
                  </div>
                </fieldset>

                <fieldset className="mb-4">
                  <legend className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Primary Substance</legend>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <Select id="zaa_drug_type_primary" label="Drug Type" value={drugTypePrimary} onChange={setDrugTypePrimary} options={DRUG_TYPE} hasError={hasError('primary_drug')} />
                    <Select id="zaa_method_primary" label="Method" value={methodPrimary} onChange={setMethodPrimary} options={DRUG_METHOD} />
                    <Select id="zaa_frequency_primary" label="Frequency" value={frequencyPrimary} onChange={setFrequencyPrimary} options={DRUG_FREQUENCY} />
                    <TextInput id="zaa_age_first_use_primary" label="Age First Use" value={ageFirstUsePrimary} onChange={setAgeFirstUsePrimary} placeholder="e.g., 16" maxLength={2} />
                  </div>
                </fieldset>

                <fieldset className="mb-4">
                  <legend className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Secondary Substance (Optional)</legend>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <Select id="zaa_drug_type_secondary" label="Drug Type" value={drugTypeSecondary} onChange={setDrugTypeSecondary} options={DRUG_TYPE} />
                    <Select id="zaa_method_secondary" label="Method" value={methodSecondary} onChange={setMethodSecondary} options={DRUG_METHOD} />
                    <Select id="zaa_frequency_secondary" label="Frequency" value={frequencySecondary} onChange={setFrequencySecondary} options={DRUG_FREQUENCY} />
                    <TextInput id="zaa_age_first_use_secondary" label="Age First Use" value={ageFirstUseSecondary} onChange={setAgeFirstUseSecondary} placeholder="e.g., 18" maxLength={2} />
                  </div>
                </fieldset>

                <fieldset className="mb-4">
                  <legend className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Tertiary Substance (Optional)</legend>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <Select id="zaa_drug_type_tertiary" label="Drug Type" value={drugTypeTertiary} onChange={setDrugTypeTertiary} options={DRUG_TYPE} />
                    <Select id="zaa_method_tertiary" label="Method" value={methodTertiary} onChange={setMethodTertiary} options={DRUG_METHOD} />
                    <Select id="zaa_frequency_tertiary" label="Frequency" value={frequencyTertiary} onChange={setFrequencyTertiary} options={DRUG_FREQUENCY} />
                    <TextInput id="zaa_age_first_use_tertiary" label="Age First Use" value={ageFirstUseTertiary} onChange={setAgeFirstUseTertiary} placeholder="e.g., 20" maxLength={2} />
                  </div>
                </fieldset>

                <fieldset>
                  <legend className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Transaction Control</legend>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <Select id="zaa_system_transaction_type" label="System Transaction Type" value={systemTransactionType} onChange={setSystemTransactionType} options={SYSTEM_TRANSACTION_TYPE} required />
                    <Select id="zaa_client_transaction_type" label="Client Transaction Type (ZAA.22)" value={clientTransactionType} onChange={setClientTransactionType} options={CLIENT_TRANSACTION_TYPE} hasError={hasError('client_transaction_type')} />
                    <Select id="zaa_discharge_client_tran_type" label="Discharge Client Tran (ZAA.23)" value={dischargeClientTranType} onChange={setDischargeClientTranType} options={DISCHARGE_CLIENT_TRAN_TYPE} />
                  </div>
                </fieldset>
              </div>
            </div>

            {/* DG1 Section */}
            <div className="bg-white rounded-lg shadow-sm border mb-4">
              <div className="bg-orange-600 text-white px-4 py-2 rounded-t-lg flex items-center gap-2">
                <FileText className="w-4 h-4" />
                <span className="text-sm font-semibold">DG1 - Diagnosis</span>
              </div>
              <div className="p-4">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <TextInput id="diag_code" label="ICD-10 Code" value={diagCode} onChange={setDiagCode} placeholder="F32.1" hasError={hasError('diagnosis')} />
                  <TextInput id="diag_start_date" label="Diagnosis Start Date" value={diagStartDate} onChange={setDiagStartDate} placeholder="YYYYMMDD" maxLength={8} />
                  <Select id="diag_type" label="Diagnosis Type" value={diagType} onChange={setDiagType} options={DIAGNOSIS_TYPE} />
                </div>
              </div>
            </div>

            {/* Submit Button */}
            <div className="flex items-center gap-3">
              <button
                onClick={handleSubmit}
                disabled={isSubmitting}
                className="bg-blue-700 hover:bg-blue-800 text-white font-semibold text-sm px-6 py-2.5 rounded-lg shadow-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {isSubmitting ? (
                  <><Loader2 className="w-4 h-4 animate-spin" /> Saving...</>
                ) : (
                  <><Save className="w-4 h-4" /> Save to NextGen (Staging)</>
                )}
              </button>
              {submissionResult === 'accepted' && (
                <span className="flex items-center gap-1 text-green-700 text-sm font-semibold">
                  <CheckCircle2 className="w-4 h-4" /> Saved to Staging
                </span>
              )}
              {submissionResult === 'rejected' && (
                <span className="flex items-center gap-1 text-red-700 text-sm font-semibold">
                  <XCircle className="w-4 h-4" /> Save Failed
                </span>
              )}
            </div>
          </div>

          {/* ======= RIGHT SIDEBAR: SP + Pipeline + Worklist ======= */}
          <div className="space-y-4">

            {/* SP Simulation Panel */}
            <div className="bg-white rounded-lg shadow-sm border">
              <button
                onClick={() => setSpExpanded(!spExpanded)}
                className="w-full flex items-center justify-between px-4 py-3 bg-indigo-50 rounded-t-lg hover:bg-indigo-100 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <ServerCog className="w-4 h-4 text-indigo-600" />
                  <span className="text-sm font-bold text-gray-800">SP Simulation</span>
                  {spStatus && spStatus.pending_outbound > 0 && (
                    <span className="bg-indigo-500 text-white text-[10px] px-1.5 py-0.5 rounded-full font-bold">
                      {spStatus.pending_outbound} pending
                    </span>
                  )}
                </div>
                {spExpanded ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
              </button>
              {spExpanded && (
                <div className="p-4">
                  {/* Status counters */}
                  {spStatus && (
                    <div className="grid grid-cols-2 gap-2 mb-3">
                      <div className="bg-yellow-50 border border-yellow-200 rounded p-2 text-center">
                        <div className="text-lg font-bold text-yellow-700">{spStatus.pending_outbound}</div>
                        <div className="text-[10px] text-yellow-600">Pending</div>
                      </div>
                      <div className="bg-green-50 border border-green-200 rounded p-2 text-center">
                        <div className="text-lg font-bold text-green-700">{spStatus.sent_outbound}</div>
                        <div className="text-[10px] text-green-600">Sent</div>
                      </div>
                      <div className="bg-red-50 border border-red-200 rounded p-2 text-center">
                        <div className="text-lg font-bold text-red-700">{spStatus.error_outbound}</div>
                        <div className="text-[10px] text-red-600">Errors</div>
                      </div>
                      <div className="bg-blue-50 border border-blue-200 rounded p-2 text-center">
                        <div className="text-lg font-bold text-blue-700">{spStatus.unacknowledged_inbound}</div>
                        <div className="text-[10px] text-blue-600">Feedback</div>
                      </div>
                    </div>
                  )}
                  {spStatus?.last_sp_run && (
                    <div className="text-[10px] text-gray-500 mb-3 flex items-center gap-1">
                      <Clock className="w-3 h-3" /> Last SP run: {new Date(spStatus.last_sp_run).toLocaleString()}
                    </div>
                  )}

                  {/* Action buttons */}
                  <div className="space-y-2">
                    <div className="flex gap-2">
                      <button
                        onClick={handleSpSeed}
                        disabled={spSeeding}
                        className="flex-1 bg-gray-600 hover:bg-gray-700 text-white text-xs font-semibold py-2 px-3 rounded transition-colors disabled:opacity-50 flex items-center justify-center gap-1"
                      >
                        {spSeeding ? <Loader2 className="w-3 h-3 animate-spin" /> : <Database className="w-3 h-3" />}
                        Seed Test Data
                      </button>
                      <button
                        onClick={handleSpRun}
                        disabled={spRunning}
                        className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold py-2 px-3 rounded transition-colors disabled:opacity-50 flex items-center justify-center gap-1"
                      >
                        {spRunning ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
                        Run SP
                      </button>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={handleWriteFeedback}
                        disabled={feedbackLoading}
                        className="flex-1 bg-blue-500 hover:bg-blue-600 text-white text-xs font-semibold py-2 px-3 rounded transition-colors disabled:opacity-50 flex items-center justify-center gap-1"
                      >
                        {feedbackLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Inbox className="w-3 h-3" />}
                        Write Feedback
                      </button>
                      <button
                        onClick={() => { fetchSpStatus(); fetchFeedback(); }}
                        className="flex-1 bg-gray-200 hover:bg-gray-300 text-gray-700 text-xs py-2 px-3 rounded transition-colors flex items-center justify-center gap-1"
                      >
                        <RefreshCw className="w-3 h-3" /> Refresh
                      </button>
                    </div>
                  </div>

                  {spMessage && (
                    <div className="text-xs bg-indigo-50 border border-indigo-200 rounded p-2 mt-3 text-indigo-800">
                      {spMessage}
                    </div>
                  )}

                  {/* Flow explanation */}
                  <div className="mt-3 pt-3 border-t text-[10px] text-gray-500 space-y-1">
                    <div><strong>1.</strong> Save form or Seed Test Data writes to staging table</div>
                    <div><strong>2.</strong> Run SP reads staging, POSTs to /api/v1/extract</div>
                    <div><strong>3.</strong> Run Pipeline generates HL7 messages</div>
                    <div><strong>4.</strong> Write Feedback pushes results back to staging inbound</div>
                  </div>
                </div>
              )}
            </div>

            {/* Volume Test Panel */}
            <div className="bg-white rounded-lg shadow-sm border">
              <button
                onClick={() => setVolExpanded(!volExpanded)}
                className="w-full flex items-center justify-between px-4 py-3 bg-purple-50 rounded-t-lg hover:bg-purple-100 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-purple-600" />
                  <span className="text-sm font-bold text-gray-800">Volume Test</span>
                  <span className="text-[10px] bg-purple-100 text-purple-700 px-1.5 py-0.5 rounded font-semibold">2000 records</span>
                </div>
                {volExpanded ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
              </button>
              {volExpanded && (
                <div className="p-4 space-y-3">
                  {/* Action buttons */}
                  <div className="space-y-2">
                    <button
                      onClick={handleVolSeed}
                      disabled={volSeeding}
                      className="w-full bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold py-2 px-3 rounded transition-colors disabled:opacity-50 flex items-center justify-center gap-1"
                    >
                      {volSeeding ? <Loader2 className="w-3 h-3 animate-spin" /> : <Database className="w-3 h-3" />}
                      Seed 2000 Records
                    </button>
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleVolRun()}
                        disabled={volRunning}
                        className="flex-1 bg-green-600 hover:bg-green-700 text-white text-xs font-semibold py-2 px-3 rounded transition-colors disabled:opacity-50 flex items-center justify-center gap-1"
                      >
                        {volRunning && !volStage ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
                        Run All
                      </button>
                      <button
                        onClick={handleVolPurge}
                        disabled={volPurging}
                        className="flex-1 bg-red-500 hover:bg-red-600 text-white text-xs font-semibold py-2 px-3 rounded transition-colors disabled:opacity-50 flex items-center justify-center gap-1"
                      >
                        {volPurging ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                        Purge Test Data
                      </button>
                    </div>
                    {/* Stage buttons */}
                    <div className="flex gap-1">
                      <button
                        onClick={() => handleVolRun('extract')}
                        disabled={volRunning}
                        className="flex-1 bg-indigo-500 hover:bg-indigo-600 text-white text-[10px] font-semibold py-1.5 px-2 rounded transition-colors disabled:opacity-50"
                      >
                        {volRunning && volStage === 'extract' ? '...' : 'Extract'}
                      </button>
                      <button
                        onClick={() => handleVolRun('pipeline')}
                        disabled={volRunning}
                        className="flex-1 bg-indigo-500 hover:bg-indigo-600 text-white text-[10px] font-semibold py-1.5 px-2 rounded transition-colors disabled:opacity-50"
                      >
                        {volRunning && volStage === 'pipeline' ? '...' : 'Pipeline'}
                      </button>
                      <button
                        onClick={() => handleVolRun('feedback')}
                        disabled={volRunning}
                        className="flex-1 bg-indigo-500 hover:bg-indigo-600 text-white text-[10px] font-semibold py-1.5 px-2 rounded transition-colors disabled:opacity-50"
                      >
                        {volRunning && volStage === 'feedback' ? '...' : 'Feedback'}
                      </button>
                    </div>
                  </div>

                  {/* Status message */}
                  {volMessage && (
                    <div className="text-xs bg-purple-50 border border-purple-200 rounded p-2 text-purple-800">
                      {volMessage}
                    </div>
                  )}

                  {/* Results summary */}
                  {volResult && volResult.by_clinician && (
                    <div className="border rounded p-2 bg-gray-50">
                      <div className="text-[10px] font-bold text-gray-500 uppercase mb-1">Results by Clinician</div>
                      <div className="space-y-1">
                        {Object.entries(volResult.by_clinician).map(([clin, stats]) => (
                          <div key={clin} className="flex items-center justify-between text-[10px]">
                            <span className="font-semibold text-gray-700">{clin}</span>
                            <div className="flex gap-2">
                              <span className="text-green-600">{stats.accepted} OK</span>
                              <span className="text-red-600">{stats.rejected} ERR</span>
                              <span className="text-gray-500">{stats.total} total</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {volResult && volResult.by_table && (
                    <div className="border rounded p-2 bg-gray-50">
                      <div className="text-[10px] font-bold text-gray-500 uppercase mb-1">Purge Results</div>
                      <div className="space-y-0.5">
                        {Object.entries(volResult.by_table).filter(([, c]) => c > 0).map(([table, count]) => (
                          <div key={table} className="flex items-center justify-between text-[10px]">
                            <span className="text-gray-600">{table}</span>
                            <span className="font-semibold text-red-600">{count}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Clinician Queue */}
                  <div className="border-t pt-3">
                    <div className="flex items-center gap-2 mb-2">
                      <Users className="w-3.5 h-3.5 text-purple-600" />
                      <span className="text-xs font-bold text-gray-700">Clinician Queue</span>
                    </div>
                    <div className="flex gap-2 mb-2">
                      <select
                        value={selectedClinician}
                        onChange={(e) => handleClinicianChange(e.target.value)}
                        className="flex-1 text-xs border border-gray-300 rounded px-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-purple-500"
                      >
                        {['CLIN-001', 'CLIN-002', 'CLIN-003', 'CLIN-004', 'CLIN-005'].map(c => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                      <button
                        onClick={() => fetchClinicianQueue()}
                        disabled={clinicianLoading}
                        className="bg-purple-100 hover:bg-purple-200 text-purple-700 text-xs py-1.5 px-3 rounded transition-colors disabled:opacity-50 flex items-center gap-1"
                      >
                        {clinicianLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
                        Load
                      </button>
                    </div>

                    {clinicianQueue && (
                      <>
                        <div className="grid grid-cols-3 gap-1 mb-2">
                          <div className="bg-green-50 border border-green-200 rounded p-1.5 text-center">
                            <div className="text-sm font-bold text-green-700">{clinicianQueue.summary.accepted}</div>
                            <div className="text-[9px] text-green-600">Accepted</div>
                          </div>
                          <div className="bg-red-50 border border-red-200 rounded p-1.5 text-center">
                            <div className="text-sm font-bold text-red-700">{clinicianQueue.summary.pending_fixes}</div>
                            <div className="text-[9px] text-red-600">Pending Fix</div>
                          </div>
                          <div className="bg-gray-50 border border-gray-200 rounded p-1.5 text-center">
                            <div className="text-sm font-bold text-gray-700">{clinicianQueue.summary.acknowledged}</div>
                            <div className="text-[9px] text-gray-600">Fixed</div>
                          </div>
                        </div>

                        {clinicianQueue.rejections.length > 0 && (
                          <div className="max-h-[250px] overflow-y-auto space-y-1.5">
                            {clinicianQueue.rejections.slice(0, 20).map((item) => (
                              <div
                                key={item.id}
                                className={`border rounded p-2 text-[10px] ${
                                  item.acknowledged
                                    ? 'border-gray-200 bg-gray-50 opacity-60'
                                    : 'border-red-200 bg-red-50'
                                }`}
                              >
                                <div className="flex items-center justify-between">
                                  <span className="font-bold text-gray-800">{item.consumer_id}</span>
                                  <span className={`px-1 py-0.5 rounded text-[9px] font-bold ${
                                    item.acknowledged ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                                  }`}>
                                    {item.acknowledged ? 'FIXED' : item.severity || 'ERROR'}
                                  </span>
                                </div>
                                {item.error_field && (
                                  <div className="text-gray-600 mt-0.5">
                                    Field: <span className="font-semibold">{item.error_field}</span>
                                  </div>
                                )}
                                {item.error_message && (
                                  <div className="text-red-600 mt-0.5 truncate" title={item.error_message}>
                                    {item.error_message.substring(0, 80)}{item.error_message.length > 80 ? '...' : ''}
                                  </div>
                                )}
                                {!item.acknowledged && item.error_field && (
                                  <button
                                    onClick={() => handleFixRecord(item)}
                                    disabled={fixingId === item.id}
                                    className="mt-1 bg-green-500 hover:bg-green-600 text-white text-[9px] font-semibold py-0.5 px-2 rounded transition-colors disabled:opacity-50 flex items-center gap-0.5"
                                  >
                                    {fixingId === item.id ? <Loader2 className="w-2.5 h-2.5 animate-spin" /> : <Wrench className="w-2.5 h-2.5" />}
                                    Auto-Fix
                                  </button>
                                )}
                              </div>
                            ))}
                            {clinicianQueue.rejections.length > 20 && (
                              <div className="text-[10px] text-gray-500 text-center py-1">
                                + {clinicianQueue.rejections.length - 20} more...
                              </div>
                            )}
                          </div>
                        )}

                        {clinicianQueue.rejections.length === 0 && (
                          <div className="text-[10px] text-gray-500 text-center py-2">No rejections for this clinician</div>
                        )}
                      </>
                    )}

                    {!clinicianQueue && (
                      <div className="text-[10px] text-gray-500 text-center py-2">
                        Click &quot;Load&quot; to view clinician queue
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Pipeline Status Panel */}
            <div className="bg-white rounded-lg shadow-sm border">
              <button
                onClick={() => setPipelineExpanded(!pipelineExpanded)}
                className="w-full flex items-center justify-between px-4 py-3 bg-gray-50 rounded-t-lg hover:bg-gray-100 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-blue-600" />
                  <span className="text-sm font-bold text-gray-800">Pipeline Status</span>
                  <span className="text-[10px] bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded font-semibold">101A</span>
                </div>
                {pipelineExpanded ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
              </button>
              {pipelineExpanded && (
                <div className="p-4">
                  <div className="flex gap-2 mb-3">
                    <button
                      onClick={handleRunPipeline}
                      disabled={pipelineLoading}
                      className="flex-1 bg-green-600 hover:bg-green-700 text-white text-xs font-semibold py-2 px-3 rounded transition-colors disabled:opacity-50 flex items-center justify-center gap-1"
                    >
                      {pipelineLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Zap className="w-3 h-3" />}
                      Run Pipeline
                    </button>
                    <button
                      onClick={handleRunPreflight}
                      disabled={pipelineLoading}
                      className="flex-1 bg-yellow-500 hover:bg-yellow-600 text-white text-xs font-semibold py-2 px-3 rounded transition-colors disabled:opacity-50 flex items-center justify-center gap-1"
                    >
                      {pipelineLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Shield className="w-3 h-3" />}
                      Run Preflight
                    </button>
                  </div>
                  <button
                    onClick={fetchPipeline}
                    className="w-full bg-gray-200 hover:bg-gray-300 text-gray-700 text-xs py-1.5 px-3 rounded transition-colors flex items-center justify-center gap-1 mb-3"
                  >
                    <RefreshCw className="w-3 h-3" /> Refresh
                  </button>
                  {pipelineMessage && (
                    <div className="text-xs bg-blue-50 border border-blue-200 rounded p-2 mb-3 text-blue-800">
                      {pipelineMessage}
                    </div>
                  )}
                  {batches.length === 0 ? (
                    <div className="text-xs text-gray-500 text-center py-3">No batches yet. Submit records first.</div>
                  ) : (
                    <div className="space-y-2 max-h-64 overflow-y-auto">
                      {batches.slice(0, 5).map((b) => (
                        <div key={b.id} className="border rounded p-2 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-gray-700">{b.file_name || `Batch #${b.batch_number}`}</span>
                            <span className={`px-2 py-0.5 rounded-full font-semibold ${
                              b.status === 'submitted' || b.status === 'accepted' ? 'bg-green-100 text-green-700' :
                              b.status === 'rejected' ? 'bg-red-100 text-red-700' :
                              'bg-yellow-100 text-yellow-700'
                            }`}>
                              {b.status}
                            </span>
                          </div>
                          <div className="text-gray-500 mt-1 flex gap-3">
                            <span>{b.total_records} records</span>
                            <span><Clock className="w-3 h-3 inline" /> {new Date(b.created_at).toLocaleString()}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="mt-3 pt-3 border-t">
                    <a
                      href="/pipeline"
                      target="_blank"
                      className="text-xs text-blue-600 hover:text-blue-800 flex items-center gap-1"
                    >
                      Open Pryzma Pipeline <ArrowUpRight className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              )}
            </div>

            {/* Clinician Worklist — shows both inline errors and SP feedback */}
            <div className="bg-white rounded-lg shadow-sm border">
              <button
                onClick={() => setWorklistExpanded(!worklistExpanded)}
                className="w-full flex items-center justify-between px-4 py-3 bg-gray-50 rounded-t-lg hover:bg-gray-100 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-600" />
                  <span className="text-sm font-bold text-gray-800">Clinician Worklist</span>
                  {(errors.length + feedbackResults.filter(f => f.submission_status === 'rejected').length) > 0 && (
                    <span className="bg-red-500 text-white text-[10px] px-1.5 py-0.5 rounded-full font-bold">
                      {errors.length + feedbackResults.filter(f => f.submission_status === 'rejected').length}
                    </span>
                  )}
                  {feedbackResults.filter(f => f.submission_status === 'accepted').length > 0 && (
                    <span className="bg-green-500 text-white text-[10px] px-1.5 py-0.5 rounded-full font-bold">
                      {feedbackResults.filter(f => f.submission_status === 'accepted').length} OK
                    </span>
                  )}
                </div>
                {worklistExpanded ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
              </button>
              {worklistExpanded && (
                <div className="p-4">
                  {/* Inline form errors */}
                  {errors.length > 0 && (
                    <div className="space-y-2 mb-3">
                      <div className="text-[10px] font-bold text-gray-500 uppercase">Form Validation</div>
                      {errors.map((e, i) => (
                        <div key={`err-${i}`} className="border border-red-200 bg-red-50 rounded p-2 text-xs">
                          <div className="flex items-start justify-between">
                            <div>
                              <span className="font-bold text-red-800">{e.code || 'FATAL'}: {e.field}</span>
                              {e.value && <span className="text-red-500 ml-2">= &quot;{e.value}&quot;</span>}
                            </div>
                            <span className="bg-red-200 text-red-800 px-1.5 py-0.5 rounded text-[10px] font-bold">{e.severity}</span>
                          </div>
                          <p className="text-red-700 mt-1">{e.message}</p>
                          <button
                            onClick={() => scrollToField(e.field)}
                            className="mt-1 text-[10px] text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-0.5"
                          >
                            <ArrowRight className="w-3 h-3" /> Fix this field
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  {warnings.length > 0 && (
                    <div className="space-y-2 mb-3">
                      {warnings.map((w, i) => (
                        <div key={`warn-${i}`} className="border border-yellow-200 bg-yellow-50 rounded p-2 text-xs">
                          <div className="flex items-start justify-between">
                            <div>
                              <span className="font-bold text-yellow-800">{w.code || 'WARNING'}: {w.field}</span>
                            </div>
                            <span className="bg-yellow-200 text-yellow-800 px-1.5 py-0.5 rounded text-[10px] font-bold">{w.severity}</span>
                          </div>
                          <p className="text-yellow-700 mt-1">{w.message}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* SP Feedback Results */}
                  {feedbackResults.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="text-[10px] font-bold text-gray-500 uppercase">State Feedback (SP Inbound)</div>
                        <button
                          onClick={handleAckAll}
                          className="text-[10px] text-blue-600 hover:text-blue-800 font-semibold"
                        >
                          Ack All
                        </button>
                      </div>
                      <div className="max-h-[300px] overflow-y-auto space-y-2">
                        {feedbackResults.map((f) => (
                          <div
                            key={f.id}
                            className={`border rounded p-2 text-xs ${
                              f.submission_status === 'accepted'
                                ? 'border-green-200 bg-green-50'
                                : 'border-red-200 bg-red-50'
                            }`}
                          >
                            <div className="flex items-start justify-between">
                              <div>
                                <span className={`font-bold ${f.submission_status === 'accepted' ? 'text-green-800' : 'text-red-800'}`}>
                                  {f.consumer_id}
                                </span>
                                <span className="text-gray-500 ml-2">{f.message_type}</span>
                              </div>
                              <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                f.submission_status === 'accepted'
                                  ? 'bg-green-200 text-green-800'
                                  : 'bg-red-200 text-red-800'
                              }`}>
                                {f.submission_status}
                              </span>
                            </div>
                            {f.error_message && (
                              <p className="text-red-700 mt-1">{f.error_code}: {f.error_message}</p>
                            )}
                            {f.error_field && (
                              <p className="text-gray-500 mt-0.5">Field: {f.error_field}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Empty state */}
                  {errors.length === 0 && warnings.length === 0 && feedbackResults.length === 0 && (
                    <div className="text-xs text-gray-500 text-center py-6">
                      {submissionResult === 'accepted' ? (
                        <div className="flex flex-col items-center gap-2">
                          <CheckCircle2 className="w-8 h-8 text-green-400" />
                          <span className="text-green-600 font-semibold">Record saved to staging. Run SP to process.</span>
                        </div>
                      ) : (
                        'Save a record or seed test data, then run the SP to see results.'
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Quick Links */}
            <div className="bg-white rounded-lg shadow-sm border p-4">
              <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Pryzma SRE (open in separate tab)</h3>
              <div className="space-y-1">
                <a href="/" target="_blank" className="text-xs text-blue-600 hover:text-blue-800 flex items-center gap-1">
                  <ArrowUpRight className="w-3 h-3" /> Dashboard
                </a>
                <a href="/pipeline" target="_blank" className="text-xs text-blue-600 hover:text-blue-800 flex items-center gap-1">
                  <ArrowUpRight className="w-3 h-3" /> Pipeline
                </a>
                <a href="/batches" target="_blank" className="text-xs text-blue-600 hover:text-blue-800 flex items-center gap-1">
                  <ArrowUpRight className="w-3 h-3" /> Batches
                </a>
                <a href="/rejections" target="_blank" className="text-xs text-blue-600 hover:text-blue-800 flex items-center gap-1">
                  <ArrowUpRight className="w-3 h-3" /> Rejections
                </a>
                <a href="/preflight" target="_blank" className="text-xs text-blue-600 hover:text-blue-800 flex items-center gap-1">
                  <ArrowUpRight className="w-3 h-3" /> Preflight
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================
// Helpers
// ============================================

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function updateStep(steps: FlowStep[], id: string, status: FlowStep['status'], detail?: string): FlowStep[] {
  return steps.map((s) => (s.id === id ? { ...s, status, detail } : s));
}
