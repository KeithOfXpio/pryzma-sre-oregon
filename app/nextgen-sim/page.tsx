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

  useEffect(() => {
    fetchPipeline();
  }, [fetchPipeline]);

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

  // Submit flow
  const handleSubmit = async () => {
    setIsSubmitting(true);
    setErrors([]);
    setWarnings([]);
    setSubmissionResult(null);
    setErrorFields(new Set());

    const initialSteps: FlowStep[] = [
      { id: 'sp', label: 'SP Extraction', icon: <Database className="w-4 h-4" />, status: 'pending' },
      { id: 'mirth', label: 'Mirth Channel', icon: <Send className="w-4 h-4" />, status: 'pending' },
      { id: 'validate', label: 'Pryzma Validation', icon: <Activity className="w-4 h-4" />, status: 'pending' },
      { id: 'pipeline', label: 'HL7 Pipeline', icon: <FileText className="w-4 h-4" />, status: 'pending' },
    ];
    setFlowSteps(initialSteps);

    // Step 1: SP Extraction
    await delay(800);
    setFlowSteps(prev => updateStep(prev, 'sp', 'active', 'Executing sp_ExtractStateReporting...'));
    await delay(1200);
    const payload = buildPayload();
    const fieldCount = Object.keys(payload.records[0]).filter(k => (payload.records[0] as Record<string, unknown>)[k] !== undefined).length;
    setFlowSteps(prev => updateStep(prev, 'sp', 'success', `Extracted ${fieldCount} fields for ${messageType}`));

    // Step 2: Mirth Channel
    await delay(400);
    setFlowSteps(prev => updateStep(prev, 'mirth', 'active', 'POST /api/v1/extract...'));

    try {
      const res = await fetch('/api/v1/extract', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': 'pryzma-fairfax-demo-key-2025',
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      setFlowSteps(prev => updateStep(prev, 'mirth', 'success', `HTTP ${res.status}`));

      // Step 3: Validation result
      await delay(600);
      const firstResult = data.results?.[0];
      if (res.ok && firstResult?.status === 'accepted') {
        const errorCount = firstResult.preflight_errors?.length || 0;
        setFlowSteps(prev => updateStep(prev, 'validate', 'success', errorCount > 0 ? `Accepted with ${errorCount} warning(s)` : 'All validations passed'));
        setSubmissionResult('accepted');
        if (firstResult.preflight_errors?.length > 0) {
          setWarnings(firstResult.preflight_errors.filter((e: ValidationError) => e.severity === 'WARNING'));
        }

        // Step 4: Pipeline queue
        await delay(500);
        setFlowSteps(prev => updateStep(prev, 'pipeline', 'success', 'Record queued for next HL7 v2.8 batch'));

        // Refresh visit number for next submission
        setVisitNumber(generateVisitNumber());
      } else {
        // Rejected
        const allErrors = firstResult?.preflight_errors || data.errors || [];
        const fatalErrors = allErrors.filter((e: ValidationError) => e.severity === 'FATAL' || e.severity === 'error');
        const warnErrors = allErrors.filter((e: ValidationError) => e.severity === 'WARNING' || e.severity === 'warning');
        setFlowSteps(prev => updateStep(prev, 'validate', 'error', data.message || `${fatalErrors.length} error(s)`));
        setErrors(fatalErrors);
        setWarnings(warnErrors);
        setSubmissionResult('rejected');

        // Mark error fields
        const fieldSet = new Set<string>();
        allErrors.forEach((e: ValidationError) => {
          if (e.field) fieldSet.add(e.field);
        });
        setErrorFields(fieldSet);

        setFlowSteps(prev => updateStep(prev, 'pipeline', 'error', 'Blocked by validation errors'));
      }
    } catch (err) {
      setFlowSteps(prev => updateStep(prev, 'mirth', 'error', 'Network error'));
      setFlowSteps(prev => updateStep(prev, 'validate', 'error', 'Unreachable'));
      setFlowSteps(prev => updateStep(prev, 'pipeline', 'error', 'Failed'));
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
                  <><Loader2 className="w-4 h-4 animate-spin" /> Submitting...</>
                ) : (
                  <><Send className="w-4 h-4" /> Submit to State Reporting</>
                )}
              </button>
              {submissionResult === 'accepted' && (
                <span className="flex items-center gap-1 text-green-700 text-sm font-semibold">
                  <CheckCircle2 className="w-4 h-4" /> Record Accepted
                </span>
              )}
              {submissionResult === 'rejected' && (
                <span className="flex items-center gap-1 text-red-700 text-sm font-semibold">
                  <XCircle className="w-4 h-4" /> Record Rejected
                </span>
              )}
            </div>
          </div>

          {/* ======= RIGHT SIDEBAR: Pipeline + Worklist ======= */}
          <div className="space-y-4">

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

            {/* Clinician Worklist */}
            <div className="bg-white rounded-lg shadow-sm border">
              <button
                onClick={() => setWorklistExpanded(!worklistExpanded)}
                className="w-full flex items-center justify-between px-4 py-3 bg-gray-50 rounded-t-lg hover:bg-gray-100 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-600" />
                  <span className="text-sm font-bold text-gray-800">Clinician Worklist</span>
                  {errors.length > 0 && (
                    <span className="bg-red-500 text-white text-[10px] px-1.5 py-0.5 rounded-full font-bold">
                      {errors.length}
                    </span>
                  )}
                </div>
                {worklistExpanded ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
              </button>
              {worklistExpanded && (
                <div className="p-4">
                  {errors.length === 0 && warnings.length === 0 ? (
                    <div className="text-xs text-gray-500 text-center py-6">
                      {submissionResult === 'accepted' ? (
                        <div className="flex flex-col items-center gap-2">
                          <CheckCircle2 className="w-8 h-8 text-green-400" />
                          <span className="text-green-600 font-semibold">All clear! Record accepted.</span>
                        </div>
                      ) : (
                        'Submit a record to see validation results here.'
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-[400px] overflow-y-auto">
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
                      {warnings.map((w, i) => (
                        <div key={`warn-${i}`} className="border border-yellow-200 bg-yellow-50 rounded p-2 text-xs">
                          <div className="flex items-start justify-between">
                            <div>
                              <span className="font-bold text-yellow-800">{w.code || 'WARNING'}: {w.field}</span>
                              {w.value && <span className="text-yellow-600 ml-2">= &quot;{w.value}&quot;</span>}
                            </div>
                            <span className="bg-yellow-200 text-yellow-800 px-1.5 py-0.5 rounded text-[10px] font-bold">{w.severity}</span>
                          </div>
                          <p className="text-yellow-700 mt-1">{w.message}</p>
                        </div>
                      ))}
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
