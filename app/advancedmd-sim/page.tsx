'use client';

import { useState, useEffect, useCallback, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Image from 'next/image';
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
  ChevronLeft,
  ChevronRight,
  Loader2,
  Zap,
  ArrowUpRight,
  User,
  Heart,
  Shield,
  Phone,
  Building,
  LayoutGrid,
  LayoutList,
  Plus,
  Minus,
  Key,
} from 'lucide-react';

// ============================================
// AMD Brand Colors
// ============================================
const AMD = {
  orange: '#fc6719',
  blue: '#00a9e0',
  charcoal: '#2d2d2d',
  grey: '#f3f3f3',
  lightGrey: '#e8e8e8',
};

// ============================================
// Code Tables (static)
// ============================================

const GENDER_IDENTITY = [
  { code: '01', label: 'Man' },
  { code: '02', label: 'Woman' },
  { code: '03', label: 'Non-Binary' },
  { code: '04', label: 'Transgender Man' },
  { code: '05', label: 'Transgender Woman' },
  { code: '06', label: 'Two-Spirit' },
  { code: '07', label: 'Another Gender Identity' },
  { code: '97', label: 'Unknown' },
  { code: '98', label: 'Choose Not to Answer' },
];

const CLIENT_TX_STATUS = [
  { code: '01', label: 'Active/Received Tx in Past 90 Days' },
  { code: '02', label: 'Missing/No Shows 30 Days or More' },
  { code: '03', label: 'Tx Completed' },
  { code: '04', label: 'Admitted/Initial' },
  { code: '05', label: 'Left Against Professional Advice' },
  { code: '06', label: 'Involuntarily Discharged (Non-Compliance)' },
  { code: '07', label: 'Transferred' },
  { code: '08', label: 'Incarcerated' },
  { code: '09', label: 'Deceased' },
  { code: '10', label: 'Administratively Closed' },
  { code: '11', label: 'Other' },
];

const COUNTIES = [
  { code: '01', label: 'Baker' }, { code: '03', label: 'Benton' },
  { code: '05', label: 'Clackamas' }, { code: '07', label: 'Clatsop' },
  { code: '09', label: 'Columbia' }, { code: '11', label: 'Coos' },
  { code: '13', label: 'Crook' }, { code: '15', label: 'Curry' },
  { code: '17', label: 'Deschutes' }, { code: '19', label: 'Douglas' },
  { code: '21', label: 'Gilliam' }, { code: '23', label: 'Grant' },
  { code: '25', label: 'Harney' }, { code: '27', label: 'Hood River' },
  { code: '29', label: 'Jackson' }, { code: '31', label: 'Jefferson' },
  { code: '33', label: 'Josephine' }, { code: '35', label: 'Klamath' },
  { code: '37', label: 'Lake' }, { code: '39', label: 'Lane' },
  { code: '41', label: 'Lincoln' }, { code: '43', label: 'Linn' },
  { code: '45', label: 'Malheur' }, { code: '47', label: 'Marion' },
  { code: '49', label: 'Morrow' }, { code: '51', label: 'Multnomah' },
  { code: '53', label: 'Polk' }, { code: '55', label: 'Sherman' },
  { code: '57', label: 'Tillamook' }, { code: '59', label: 'Umatilla' },
  { code: '61', label: 'Union' }, { code: '63', label: 'Wallowa' },
  { code: '65', label: 'Wasco' }, { code: '67', label: 'Washington' },
  { code: '69', label: 'Wheeler' }, { code: '71', label: 'Yamhill' },
];

const COMPETITIVE_EMPLOYMENT = [
  { code: '01', label: 'Full-time' },
  { code: '02', label: 'Part-time' },
  { code: '03', label: 'Unemployed, looking for work' },
  { code: '04', label: 'Unemployed, not looking for work' },
  { code: '05', label: 'Retired/Disabled' },
  { code: '06', label: 'Not in labor force (student, homemaker, etc.)' },
  { code: '97', label: 'Unknown' },
];

const LIVING_ARRANGEMENT = [
  { code: '01', label: 'Private Residence' },
  { code: '02', label: 'Halfway House/Transitional Housing' },
  { code: '03', label: 'Residential Care Home/Adult Foster Care' },
  { code: '04', label: 'Correctional Facility' },
  { code: '05', label: 'Homeless (shelter)' },
  { code: '06', label: 'Homeless (street/park/car/other)' },
  { code: '07', label: 'Dependent (living with caregiver)' },
  { code: '08', label: 'Psychiatric Facility' },
  { code: '09', label: 'Residential Treatment Center' },
  { code: '10', label: 'Assisted Living' },
  { code: '11', label: 'Nursing Home' },
  { code: '12', label: 'Hospital' },
  { code: '13', label: 'Other/Unknown' },
];

const MARITAL_STATUS = [
  { code: 'Never Married', label: 'Never Married' },
  { code: 'Now Married', label: 'Now Married' },
  { code: 'Separated', label: 'Separated' },
  { code: 'Divorced', label: 'Divorced' },
  { code: 'Widowed', label: 'Widowed' },
  { code: 'Unknown', label: 'Unknown' },
];

const PRIMARY_RACE_ETHNICITY = [
  { code: '04', label: 'Black or African American' },
  { code: '05', label: 'American Indian or Alaska Native' },
  { code: '06', label: 'Asian' },
  { code: '11', label: 'Hispanic or Latino/a/x' },
  { code: '31', label: 'Middle Eastern or North African' },
  { code: '38', label: 'Native Hawaiian' },
  { code: '39', label: 'Pacific Islander' },
  { code: '47', label: 'White' },
  { code: '96', label: 'Another Race or Ethnicity' },
  { code: '97', label: 'Unknown' },
  { code: '98', label: 'Choose Not to Answer' },
];

const PRIMARY_HEALTH_INSURANCE = [
  { code: '1', label: 'Private Health Insurance/Managed Care Org' },
  { code: '2', label: 'Medicaid/OHP' },
  { code: '3', label: 'Medicare' },
  { code: '4', label: 'No Insurance' },
  { code: '5', label: 'Unknown' },
];

const TREATMENT_SERVICE_SETTINGS = [
  { code: '01', label: 'Outpatient' },
  { code: '02', label: 'Intensive Outpatient' },
  { code: '03', label: 'Partial Hospitalization' },
  { code: '04', label: 'Residential' },
  { code: '05', label: 'Inpatient' },
  { code: '06', label: 'Detox (non-hospital)' },
  { code: '07', label: 'Detox (hospital)' },
  { code: '08', label: 'Supported Employment/Housing' },
  { code: '09', label: 'Peer Support' },
];

const SUBSTANCES = [
  { code: '0201', label: 'Alcohol' },
  { code: '0202', label: 'Barbiturates' },
  { code: '0204', label: 'Cocaine/Crack' },
  { code: '0205', label: 'Marijuana/Hashish' },
  { code: '0206', label: 'Heroin' },
  { code: '0207', label: 'Non-prescription Methadone' },
  { code: '0208', label: 'Other Opiates/Synthetics' },
  { code: '0209', label: 'PCP' },
  { code: '0210', label: 'Other Hallucinogens' },
  { code: '0211', label: 'Methamphetamine' },
  { code: '0212', label: 'Other Amphetamines' },
  { code: '0213', label: 'Other Stimulants' },
  { code: '0214', label: 'Benzodiazepines' },
  { code: '0215', label: 'Other Tranquilizers' },
  { code: '0216', label: 'Other Sedatives/Hypnotics' },
  { code: '0217', label: 'Inhalants' },
  { code: '0218', label: 'Over-the-Counter' },
  { code: '0219', label: 'Fentanyl (Illicit)' },
  { code: '0220', label: 'Nicotine/Tobacco' },
  { code: '0901', label: 'LSD' },
  { code: '96', label: 'Other' },
  { code: '97', label: 'Unknown' },
  { code: '99', label: 'None' },
];

const FREQUENCY_OPTIONS = [
  { code: '1', label: 'No past-month use' },
  { code: '2', label: 'Some use' },
  { code: '3', label: 'Daily or almost daily' },
];

const ROUTE_OPTIONS = [
  { code: '1', label: 'Oral' },
  { code: '2', label: 'Smoking' },
  { code: '3', label: 'Inhalation' },
  { code: '4', label: 'Injection (IV)' },
  { code: '5', label: 'Injection (IM)' },
  { code: '6', label: 'Other' },
];

// New code tables
const LEGAL_STATUS = [
  { code: '01', label: 'Voluntary' },
  { code: '02', label: 'Involuntary' },
  { code: '03', label: 'Not Applicable' },
  { code: '97', label: 'Unknown' },
];

const REFERRAL_SOURCE = [
  { code: '01', label: 'Self' },
  { code: '02', label: 'A/D Provider' },
  { code: '03', label: 'Other HC' },
  { code: '04', label: 'School' },
  { code: '05', label: 'Employer/EAP' },
  { code: '06', label: 'Community' },
  { code: '07', label: 'Court' },
  { code: '08', label: 'DHS CW' },
  { code: '09', label: 'DHS Other' },
  { code: '10', label: 'OYA' },
  { code: '11', label: 'SOSCF' },
  { code: '12', label: 'Transfer' },
  { code: '13', label: 'Tribal' },
  { code: '14', label: 'VA' },
  { code: '97', label: 'Unknown' },
];

const EXPECTED_SOURCE_OF_PAYMENT = [
  { code: '01', label: 'Self' },
  { code: '02', label: 'Private' },
  { code: '03', label: 'Medicaid/OHP' },
  { code: '04', label: 'Medicare' },
  { code: '05', label: 'Military' },
  { code: '06', label: 'State' },
  { code: '07', label: 'County' },
  { code: '08', label: 'Other Gov' },
  { code: '09', label: 'Free' },
  { code: '97', label: 'Unknown' },
];

const SOURCE_OF_INCOME = [
  { code: '01', label: 'Wages' },
  { code: '02', label: 'Public Assist' },
  { code: '03', label: 'Retirement' },
  { code: '04', label: 'Disability' },
  { code: '05', label: 'Other' },
  { code: '06', label: 'None' },
  { code: '97', label: 'Unknown' },
];

const LOC_LEVELS = [
  { code: '01', label: '0.5 Early Intervention' },
  { code: '02', label: '1.0 Outpatient' },
  { code: '03', label: '2.1 Intensive Outpatient' },
  { code: '04', label: '2.5 Partial Hospitalization' },
  { code: '05', label: '3.1 Clinically Managed Low-Intensity Residential' },
  { code: '06', label: '3.3 Clinically Managed Population-Specific High-Intensity' },
  { code: '07', label: '3.5 Clinically Managed High-Intensity Residential' },
  { code: '08', label: '3.7 Medically Monitored Intensive Inpatient' },
  { code: '09', label: '4.0 Medically Managed Intensive Inpatient' },
  { code: 'OTP', label: 'OTP (Opioid Treatment Program)' },
];

const SELF_HELP_FREQUENCY = [
  { code: '1', label: 'None' },
  { code: '2', label: '1-3/month' },
  { code: '3', label: '1-2/week' },
  { code: '4', label: '3-6/week' },
  { code: '5', label: 'Daily' },
  { code: '97', label: 'Unknown' },
];

const PLACE_OF_SERVICE = [
  { code: '03', label: 'School' },
  { code: '11', label: 'Office' },
  { code: '12', label: 'Home' },
  { code: '21', label: 'Inpatient Hospital' },
  { code: '23', label: 'Emergency Room' },
  { code: '49', label: 'Independent Clinic' },
  { code: '53', label: 'Community MH Center' },
  { code: '57', label: 'Non-Residential SUD' },
  { code: '58', label: 'Residential SUD' },
  { code: '99', label: 'Other' },
];

const DANGER_LEVELS = [
  { code: '1', label: 'Yes' },
  { code: '2', label: 'No' },
  { code: '97', label: 'Unknown' },
];

const YES_NO = [
  { code: '1', label: 'Yes' },
  { code: '2', label: 'No' },
];

const CALLER_TYPE = [
  { code: '01', label: 'Individual in crisis' },
  { code: '02', label: 'Family member' },
  { code: '03', label: 'Friend/acquaintance' },
  { code: '04', label: 'Law enforcement' },
  { code: '05', label: 'Healthcare provider' },
  { code: '06', label: 'School personnel' },
  { code: '07', label: '988 Lifeline' },
  { code: '08', label: 'Other hotline/warmline' },
  { code: '97', label: 'Unknown' },
];

const DISPATCH_LOCATION = [
  { code: '01', label: 'Private residence' },
  { code: '02', label: 'Public space' },
  { code: '03', label: 'School' },
  { code: '04', label: 'Workplace' },
  { code: '05', label: 'Healthcare facility' },
  { code: '06', label: 'Shelter/transitional housing' },
  { code: '07', label: 'Correctional facility' },
  { code: '97', label: 'Unknown' },
];

const MOB_DISPOSITION = [
  { code: '01', label: 'Resolved on scene' },
  { code: '02', label: 'Transported to ED' },
  { code: '03', label: 'Transported to crisis facility' },
  { code: '04', label: 'Referred to outpatient' },
  { code: '05', label: 'Referred to peer support' },
  { code: '06', label: 'Law enforcement custody' },
  { code: '07', label: 'Left against advice' },
  { code: '08', label: 'Unable to locate' },
  { code: '97', label: 'Unknown' },
];

const PETITION_TYPE = [
  { code: '01', label: 'Mental illness' },
  { code: '02', label: 'Substance use disorder' },
  { code: '03', label: 'Both MI and SUD' },
  { code: '04', label: 'Intellectual disability' },
  { code: '97', label: 'Unknown' },
];

const HEARING_REASON = [
  { code: '01', label: 'Danger to self' },
  { code: '02', label: 'Danger to others' },
  { code: '03', label: 'Unable to provide for basic needs' },
  { code: '04', label: 'Danger to self and others' },
  { code: '97', label: 'Unknown' },
];

const BASIS_FOR_INVOLUNTARY = [
  { code: '01', label: 'Danger to self' },
  { code: '02', label: 'Danger to others' },
  { code: '03', label: 'Unable to provide for basic needs' },
  { code: '04', label: 'Chronic mental illness requiring treatment' },
  { code: '97', label: 'Unknown' },
];

const COMMITMENT_LENGTH = [
  { code: '01', label: 'Up to 180 days' },
  { code: '02', label: '180 days to 1 year' },
  { code: '03', label: '1 to 2 years' },
  { code: '04', label: 'Indeterminate' },
  { code: '97', label: 'Unknown' },
];

const PLACEMENT_TYPES = [
  { code: '01', label: 'State hospital' },
  { code: '02', label: 'Community hospital' },
  { code: '03', label: 'Residential treatment' },
  { code: '04', label: 'Secure residential' },
  { code: '05', label: 'Adult foster care' },
  { code: '06', label: 'Community placement' },
  { code: '97', label: 'Unknown' },
];

// ============================================
// Types
// ============================================

type TreatmentType = 'assessment' | 'behavioral_health' | 'sud' | 'co_occurring' | 'mh_crisis' | 'mobile_crisis' | 'involuntary';

type SegmentId = 'CPD' | 'BHD' | 'ADD' | 'MCD' | 'MOB' | 'INS';

const TREATMENT_SEGMENTS: Record<TreatmentType, SegmentId[]> = {
  assessment:        ['CPD'],
  behavioral_health: ['CPD', 'BHD'],
  sud:               ['CPD', 'BHD', 'ADD'],
  co_occurring:      ['CPD', 'BHD', 'ADD'],
  mh_crisis:         ['CPD', 'MCD'],
  mobile_crisis:     ['CPD', 'MCD', 'MOB'],
  involuntary:       ['CPD', 'INS'],
};

interface ValidationError {
  segment: string;
  field_number: number;
  field_name: string;
  severity: 'error' | 'warning';
  rule_code?: string;
  message: string;
  value?: string;
}

interface FlowStep {
  id: string;
  label: string;
  icon: React.ReactNode;
  status: 'pending' | 'active' | 'success' | 'error';
  detail?: string;
}

// ============================================
// Helpers
// ============================================
function todayCCYYMMDD(): string {
  const d = new Date();
  return `${d.getFullYear()}${(d.getMonth() + 1).toString().padStart(2, '0')}${d.getDate().toString().padStart(2, '0')}`;
}

function generateTransactionId(): string {
  return 'TX-' + Math.random().toString(36).substring(2, 10).toUpperCase();
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function updateStep(steps: FlowStep[], id: string, status: FlowStep['status'], detail?: string): FlowStep[] {
  return steps.map((s) => (s.id === id ? { ...s, status, detail } : s));
}

// ============================================
// AMD Select component
// ============================================
function AmdSelect({
  id, label, value, onChange, options, required, hasError, rejectedBadge,
}: {
  id: string; label: string; value: string; onChange: (v: string) => void;
  options: { code: string; label: string }[]; required?: boolean; hasError?: boolean; rejectedBadge?: boolean;
}) {
  const isRejected = rejectedBadge && hasError;
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium mb-1" style={{ color: '#555' }}>
        {label} {required && <span className="text-red-500">*</span>}
        {isRejected && <span className="ml-1 px-1.5 py-0.5 bg-red-600 text-white rounded text-[9px] font-bold uppercase">ROADS Rejected</span>}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-2 py-1.5 text-sm border focus:outline-none transition-colors"
        style={{
          borderRadius: 4,
          borderColor: hasError ? '#ef4444' : '#d1d5db',
          backgroundColor: hasError ? '#fef2f2' : '#fff',
          boxShadow: isRejected ? '0 0 0 2px #ef4444' : undefined,
          fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif",
        }}
      >
        <option value="">-- Select --</option>
        {options.map((o) => (
          <option key={o.code} value={o.code}>{o.code} - {o.label}</option>
        ))}
      </select>
    </div>
  );
}

// ============================================
// AMD TextInput component
// ============================================
function AmdInput({
  id, label, value, onChange, placeholder, required, maxLength, hasError, disabled, rejectedBadge,
}: {
  id: string; label: string; value: string; onChange: (v: string) => void;
  placeholder?: string; required?: boolean; maxLength?: number; hasError?: boolean; disabled?: boolean; rejectedBadge?: boolean;
}) {
  const isRejected = rejectedBadge && hasError;
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium mb-1" style={{ color: '#555' }}>
        {label} {required && <span className="text-red-500">*</span>}
        {isRejected && <span className="ml-1 px-1.5 py-0.5 bg-red-600 text-white rounded text-[9px] font-bold uppercase">ROADS Rejected</span>}
      </label>
      <input
        id={id}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={maxLength}
        disabled={disabled}
        className="w-full px-2 py-1.5 text-sm border focus:outline-none transition-colors"
        style={{
          borderRadius: 4,
          borderColor: hasError ? '#ef4444' : '#d1d5db',
          backgroundColor: hasError ? '#fef2f2' : disabled ? '#f3f3f3' : '#fff',
          boxShadow: isRejected ? '0 0 0 2px #ef4444' : undefined,
          color: disabled ? '#888' : '#2d2d2d',
          fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif",
        }}
      />
    </div>
  );
}

// ============================================
// Flow step visualization (AMD styled)
// ============================================
function AmdFlowStep({ step, isLast }: { step: FlowStep; isLast: boolean }) {
  const bgMap = {
    pending: 'bg-gray-100 border-gray-300',
    active: 'border-blue-400 animate-pulse',
    success: 'bg-green-50 border-green-400',
    error: 'bg-red-50 border-red-400',
  };
  const iconMap = {
    pending: 'text-gray-400',
    active: 'text-blue-600',
    success: 'text-green-600',
    error: 'text-red-600',
  };
  return (
    <div className="flex items-center">
      <div className={`flex items-center gap-2 px-3 py-2 rounded-lg border ${bgMap[step.status]} transition-all duration-500`}
        style={step.status === 'active' ? { backgroundColor: '#e6f7ff' } : {}}
      >
        <span className={iconMap[step.status]}>{step.icon}</span>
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
function AdvancedMDSimulatorPage() {
  // Nav state
  const [navCollapsed, setNavCollapsed] = useState(false);
  const [horizontalLayout, setHorizontalLayout] = useState(false);

  // Treatment type
  const [treatmentType, setTreatmentType] = useState<TreatmentType>('sud');

  // Card expansion state
  const [expandedCards, setExpandedCards] = useState<Set<SegmentId>>(new Set<SegmentId>(['CPD', 'BHD', 'ADD']));
  const [bhdDetailsOpen, setBhdDetailsOpen] = useState(false);

  // Active nav segment
  const [activeNav, setActiveNav] = useState<SegmentId>('CPD');

  // API key
  const [apiKey, setApiKey] = useState('or-roads-amd-key-001');

  // CPD fields
  const [facilityId] = useState('500703921');
  const [transactionId, setTransactionId] = useState(generateTransactionId());
  const [clientId, setClientId] = useState('');
  const [ssn, setSsn] = useState('');
  const [lastName, setLastName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [middleName, setMiddleName] = useState('');
  const [dob, setDob] = useState('');
  const [countyResidence, setCountyResidence] = useState('');
  const [countyResponsibility, setCountyResponsibility] = useState('');
  const [zipCode, setZipCode] = useState('');
  const [assessmentDate, setAssessmentDate] = useState(todayCCYYMMDD());
  const [genderIdentity, setGenderIdentity] = useState('');
  const [maritalStatus, setMaritalStatus] = useState('');
  const [raceEthnicity, setRaceEthnicity] = useState('');
  const [veteran, setVeteran] = useState('');
  const [clientTxStatus, setClientTxStatus] = useState('04');
  const [competitiveEmployment, setCompetitiveEmployment] = useState('');
  const [livingArrangement, setLivingArrangement] = useState('');

  // BHD fields
  const [diagnosis, setDiagnosis] = useState('');
  const [gafScore, setGafScore] = useState('');
  const [treatmentServiceSetting, setTreatmentServiceSetting] = useState('');
  const [renderingProviderId, setRenderingProviderId] = useState('');
  const [bhAdmissionDate, setBhAdmissionDate] = useState('');
  const [bhDischargeDate, setBhDischargeDate] = useState('');
  const [lastSeenDate, setLastSeenDate] = useState('');
  const [legalStatus, setLegalStatus] = useState('');
  const [referredFrom, setReferredFrom] = useState('');
  const [referredTo, setReferredTo] = useState('');
  const [expectedPayment, setExpectedPayment] = useState('');
  const [primaryInsurance, setPrimaryInsurance] = useState('');
  const [tribalAffiliation, setTribalAffiliation] = useState('');
  const [tobaccoUse, setTobaccoUse] = useState('');
  const [pregnant, setPregnant] = useState('');
  const [sourceOfIncome, setSourceOfIncome] = useState('');
  const [estimatedMonthlyIncome, setEstimatedMonthlyIncome] = useState('');
  // BHD Additional Details
  const [odlOiNumber, setOdlOiNumber] = useState('');
  const [totalDependents, setTotalDependents] = useState('');
  const [childDependents, setChildDependents] = useState('');
  const [arrestsPastMonth, setArrestsPastMonth] = useState('');
  const [totalArrests, setTotalArrests] = useState('');
  const [totalDuiiArrests, setTotalDuiiArrests] = useState('');
  const [peerDeliveredServices, setPeerDeliveredServices] = useState('');
  const [yearsOfEducation, setYearsOfEducation] = useState('');
  const [substanceUseReported, setSubstanceUseReported] = useState('');
  const [lastDateSubstanceUse, setLastDateSubstanceUse] = useState('');
  const [serviceElements, setServiceElements] = useState('');
  const [communityRestorationStart, setCommunityRestorationStart] = useState('');
  const [communityRestorationEnd, setCommunityRestorationEnd] = useState('');
  const [duiiServiceType, setDuiiServiceType] = useState('');
  const [treatmentTypeCode, setTreatmentTypeCode] = useState('');

  // ADD fields — dynamic substance rows
  const [substanceRows, setSubstanceRows] = useState<Array<{
    substance: string; ageFirstUse: string; frequency: string; route: string; medAssisted: string;
  }>>([
    { substance: '', ageFirstUse: '', frequency: '', route: '', medAssisted: '' },
    { substance: '', ageFirstUse: '', frequency: '', route: '', medAssisted: '' },
  ]);
  const [addictionAssessedLoc, setAddictionAssessedLoc] = useState('');
  const [addictionCurrentLoc, setAddictionCurrentLoc] = useState('');
  const [frequencySelfHelp, setFrequencySelfHelp] = useState('');
  const [positiveTests, setPositiveTests] = useState('');
  const [sudAdmissionDate, setSudAdmissionDate] = useState('');
  const [sudDischargeDate, setSudDischargeDate] = useState('');
  const [clientLastContactSud, setClientLastContactSud] = useState('');
  const [duiiCompletionDate, setDuiiCompletionDate] = useState('');
  const [sudTreatmentStatus, setSudTreatmentStatus] = useState('');

  // MCD fields
  const [mcdDateOfService, setMcdDateOfService] = useState('');
  const [mcdTimeOfService, setMcdTimeOfService] = useState('');
  const [mcdPlaceOfService, setMcdPlaceOfService] = useState('');
  const [mcdDiagnosis, setMcdDiagnosis] = useState('');
  const [mcdLegalStatus, setMcdLegalStatus] = useState('');
  const [mcdReferredFrom, setMcdReferredFrom] = useState('');
  const [mcdReferredTo, setMcdReferredTo] = useState('');
  const [mcdPrimaryInsurance, setMcdPrimaryInsurance] = useState('');
  const [dangerSuicide, setDangerSuicide] = useState('');
  const [dangerSelfHarm, setDangerSelfHarm] = useState('');
  const [dangerOthers, setDangerOthers] = useState('');
  const [dangerProperty, setDangerProperty] = useState('');

  // MOB fields
  const [knownIdd, setKnownIdd] = useState('');
  const [callerRequestingDispatch, setCallerRequestingDispatch] = useState('');
  const [callerSpecified, setCallerSpecified] = useState('');
  const [dispatchLocation, setDispatchLocation] = useState('');
  const [responseLocationZip, setResponseLocationZip] = useState('');
  const [responder, setResponder] = useState('');
  const [reasonForDispatch, setReasonForDispatch] = useState('');
  const [dateReceivedCall, setDateReceivedCall] = useState('');
  const [timeReceivedCall, setTimeReceivedCall] = useState('');
  const [dispatchDate, setDispatchDate] = useState('');
  const [dispatchTime, setDispatchTime] = useState('');
  const [dateArrived, setDateArrived] = useState('');
  const [timeArrived, setTimeArrived] = useState('');
  const [dateDeparture, setDateDeparture] = useState('');
  const [timeDeparture, setTimeDeparture] = useState('');
  const [ertCheckinCompleted, setErtCheckinCompleted] = useState('');
  const [ertNotCompletedReason, setErtNotCompletedReason] = useState('');
  const [maxResponseExceededReason, setMaxResponseExceededReason] = useState('');
  const [languageNeedMet, setLanguageNeedMet] = useState('');
  const [emsOnScene, setEmsOnScene] = useState('');
  const [lawEnforcementOnScene, setLawEnforcementOnScene] = useState('');
  const [mobDisposition, setMobDisposition] = useState('');
  const [custodyRequired, setCustodyRequired] = useState('');
  const [enrolledInStabilization, setEnrolledInStabilization] = useState('');
  const [followup72hr, setFollowup72hr] = useState('');
  const [abuseReported, setAbuseReported] = useState('');

  // INS fields
  const [insServiceStatus, setInsServiceStatus] = useState('');
  const [typeOfPetition, setTypeOfPetition] = useState('');
  const [dateOfPetition, setDateOfPetition] = useState('');
  const [hearingRecommended, setHearingRecommended] = useState('');
  const [reasonForHearing, setReasonForHearing] = useState('');
  const [dateOfCommitment, setDateOfCommitment] = useState('');
  const [basisForInvoluntary, setBasisForInvoluntary] = useState('');
  const [dispositionByJudge, setDispositionByJudge] = useState('');
  const [lengthOfCommitment, setLengthOfCommitment] = useState('');
  const [serviceSettingCommitted, setServiceSettingCommitted] = useState('');
  const [finalDayOfDiversion, setFinalDayOfDiversion] = useState('');
  const [civilCommitmentCaseNumber, setCivilCommitmentCaseNumber] = useState('');
  const [countyCaseNumber, setCountyCaseNumber] = useState('');
  const [placementTypes, setPlacementTypes] = useState('');
  const [isPlacementAtOsh, setIsPlacementAtOsh] = useState('');
  const [receivingFacilityName, setReceivingFacilityName] = useState('');
  const [receivingFacilityStreet, setReceivingFacilityStreet] = useState('');
  const [receivingFacilityCity, setReceivingFacilityCity] = useState('');
  const [receivingFacilityState, setReceivingFacilityState] = useState('');
  const [receivingFacilityPostalCode, setReceivingFacilityPostalCode] = useState('');
  const [transferAuthorizedBy, setTransferAuthorizedBy] = useState('');
  const [dateOfAuthorization, setDateOfAuthorization] = useState('');

  // Submission state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isPreflighting, setIsPreflighting] = useState(false);
  const [preflightStatus, setPreflightStatus] = useState<'clean' | 'errors' | null>(null);
  const [flowSteps, setFlowSteps] = useState<FlowStep[]>([]);
  const [errors, setErrors] = useState<ValidationError[]>([]);
  const [warnings, setWarnings] = useState<ValidationError[]>([]);
  const [submissionResult, setSubmissionResult] = useState<'accepted' | 'rejected' | null>(null);
  const [errorFields, setErrorFields] = useState<Set<string>>(new Set());
  const [responseOpen, setResponseOpen] = useState(false);

  // Fix mode state (from rejection queue deep link)
  const searchParams = useSearchParams();
  const [fixMode, setFixMode] = useState(false);
  const [fixErrorFields, setFixErrorFields] = useState<Set<string>>(new Set());
  const [fixLoading, setFixLoading] = useState(false);

  // Load client data when fix param is present
  useEffect(() => {
    const fixId = searchParams.get('fix');
    const errorsParam = searchParams.get('errors');
    if (!fixId) return;

    setFixMode(true);
    if (errorsParam) {
      // Normalize error field names: ROADS sim uses tags like "Last_Name", "Gender_Identity"
      // but form field IDs use "last_name", "gender_identity"
      const normalized = errorsParam.split(',').filter(Boolean).map(f => {
        // Convert to lowercase and replace spaces
        let key = f.toLowerCase().replace(/\s+/g, '_');
        // Map common ROADS XML tag names to form field IDs
        const fieldMap: Record<string, string> = {
          'transaction_id': 'transaction_id',
          'last_name': 'last_name', 'first_name': 'first_name',
          'date_of_birth': 'date_of_birth', 'client_id': 'client_id',
          'county_of_residence': 'county_of_residence',
          'county_of_responsibility': 'county_of_responsibility',
          'gender_identity': 'gender_identity',
          'primary_race/ethnicity': 'primary_race_ethnicity',
          'primary_race_ethnicity': 'primary_race_ethnicity',
          'client_treatment_status': 'client_tx_status',
          'competitive_employment': 'competitive_employment',
          'living_arrangement': 'living_arrangement',
          'diagnosis': 'diagnosis', 'bh_admission_date': 'bh_date_of_admission',
          'bh_date_of_admission': 'bh_date_of_admission',
          'primary_health_insurance': 'primary_insurance',
          'tobacco_use': 'tobacco_use', 'pregnant': 'pregnant',
          'treatment_service_setting': 'treatment_service_setting',
          'rendering_provider_id': 'rendering_provider_id',
          'gaf_score': 'gaf_score',
          'date_of_service': 'mcd_date_of_service',
          'time_of_service': 'mcd_time_of_service',
          'place_of_service': 'mcd_place_of_service',
          'danger_of_suicide': 'danger_suicide', 'danger_suicide': 'danger_suicide',
          'danger_of_self-harm': 'danger_self_harm', 'danger_self_harm': 'danger_self_harm',
          'danger_to_others': 'danger_others', 'danger_others': 'danger_others',
          'danger_to_property': 'danger_property', 'danger_property': 'danger_property',
        };
        return fieldMap[key] || key;
      });
      setFixErrorFields(new Set(normalized));
    }

    const loadFixData = async () => {
      setFixLoading(true);
      try {
        const res = await fetch('/api/v1/extract');
        const data = await res.json();
        const clients = data.clients || [];
        const client = clients.find((c: Record<string, unknown>) => String(c.id) === fixId);
        if (!client) {
          setFixLoading(false);
          return;
        }

        // Populate CPD fields from client record
        if (client.client_id) setClientId(String(client.client_id));
        if (client.last_name) setLastName(String(client.last_name));
        if (client.first_name) setFirstName(String(client.first_name));
        if (client.middle_name) setMiddleName(String(client.middle_name));
        if (client.date_of_birth) setDob(String(client.date_of_birth));
        if (client.ssn) setSsn(String(client.ssn));
        if (client.county_of_residence) setCountyResidence(String(client.county_of_residence));
        if (client.county_of_responsibility) setCountyResponsibility(String(client.county_of_responsibility));
        if (client.zip_code_of_residence) setZipCode(String(client.zip_code_of_residence));
        if (client.assessment_screening_date) setAssessmentDate(String(client.assessment_screening_date));
        if (client.gender_identity) setGenderIdentity(String(client.gender_identity));
        if (client.marital_status) setMaritalStatus(String(client.marital_status));
        if (client.primary_race_ethnicity) setRaceEthnicity(String(client.primary_race_ethnicity));
        if (client.veteran) setVeteran(String(client.veteran));
        if (client.client_tx_status) setClientTxStatus(String(client.client_tx_status));
        if (client.competitive_employment) setCompetitiveEmployment(String(client.competitive_employment));
        if (client.living_arrangement) setLivingArrangement(String(client.living_arrangement));
        if (client.treatment_type) setTreatmentType(client.treatment_type as TreatmentType);

        // Generate a new transaction ID for the fix
        setTransactionId(generateTransactionId());
      } catch {
        // silently handle fetch errors
      } finally {
        setFixLoading(false);
      }
    };

    loadFixData();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Combined error check: validation errors OR fix-mode highlighted fields
  const isFixErrorField = (fieldName: string) => fixMode && (fixErrorFields.has(fieldName) || fixErrorFields.has(fieldName.charAt(0).toUpperCase() + fieldName.slice(1).replace(/_([a-z])/g, (_, c) => '_' + c.toUpperCase())) || Array.from(fixErrorFields).some(f => f.toLowerCase() === fieldName.toLowerCase()));

  // Auto-fix: populate a rejected field with a valid default value and clear the error
  const FIX_DEFAULTS: Record<string, { setter: (v: string) => void; value: string }> = {
    last_name: { setter: setLastName, value: 'SMITH' },
    first_name: { setter: setFirstName, value: 'JANE' },
    date_of_birth: { setter: setDob, value: '19850315' },
    client_id: { setter: setClientId, value: `AMD-FIX-${Date.now().toString(36)}` },
    county_of_residence: { setter: setCountyResidence, value: '51' },
    county_of_responsibility: { setter: setCountyResponsibility, value: '51' },
    gender_identity: { setter: setGenderIdentity, value: '02' },
    primary_race_ethnicity: { setter: setRaceEthnicity, value: '04' },
    client_tx_status: { setter: setClientTxStatus, value: '04' },
    competitive_employment: { setter: setCompetitiveEmployment, value: '01' },
    living_arrangement: { setter: setLivingArrangement, value: '01' },
    marital_status: { setter: setMaritalStatus, value: 'Never Married' },
    veteran: { setter: setVeteran, value: 'No' },
    ssn: { setter: setSsn, value: '567891234' },
    zip_code_of_residence: { setter: setZipCode, value: '97035' },
    diagnosis: { setter: setDiagnosis, value: 'F32.1' },
    bh_date_of_admission: { setter: setBhAdmissionDate, value: '20260401' },
    primary_insurance: { setter: setPrimaryInsurance, value: '3' },
    tobacco_use: { setter: setTobaccoUse, value: 'No' },
    pregnant: { setter: setPregnant, value: 'No' },
    treatment_service_setting: { setter: setTreatmentServiceSetting, value: '72' },
    rendering_provider_id: { setter: setRenderingProviderId, value: '987654321' },
    gaf_score: { setter: setGafScore, value: '65' },
    mcd_date_of_service: { setter: setMcdDateOfService, value: '20260407' },
    mcd_time_of_service: { setter: setMcdTimeOfService, value: '1430' },
    mcd_place_of_service: { setter: setMcdPlaceOfService, value: '53' },
    mcd_diagnosis: { setter: setMcdDiagnosis, value: 'F43.0' },
    danger_suicide: { setter: setDangerSuicide, value: '2' },
    danger_self_harm: { setter: setDangerSelfHarm, value: '2' },
    danger_others: { setter: setDangerOthers, value: '2' },
    danger_property: { setter: setDangerProperty, value: '2' },
  };

  const autoFixField = (fieldName: string) => {
    const key = fieldName.toLowerCase();
    const fix = FIX_DEFAULTS[key] || FIX_DEFAULTS[fieldName];
    if (fix) {
      fix.setter(fix.value);
    }
    // Remove from error set (try both original and lowercase)
    setFixErrorFields(prev => {
      const next = new Set(prev);
      next.delete(fieldName);
      next.delete(key);
      return next;
    });
    // Scroll to and flash the field green
    const el = document.getElementById(key) || document.getElementById(fieldName);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.style.borderColor = '#16a34a';
      el.style.boxShadow = '0 0 0 2px rgba(22,163,74,0.3)';
      setTimeout(() => { el.style.borderColor = '#d1d5db'; el.style.boxShadow = 'none'; }, 2000);
    }
  };

  const autoFixAll = () => {
    // Fix ALL required fields — not just the ones ROADS flagged
    // This ensures the record passes both Pryzma and ROADS validation
    Object.entries(FIX_DEFAULTS).forEach(([key, fix]) => {
      // Check if the field is currently empty by reading the DOM
      const el = document.getElementById(key) as HTMLInputElement | HTMLSelectElement | null;
      if (el && (!el.value || el.value.trim() === '' || el.value === '— Select —')) {
        fix.setter(fix.value);
      }
    });
    // Also fix any specifically flagged error fields
    Array.from(fixErrorFields).forEach(f => {
      const key = f.toLowerCase();
      const fix = FIX_DEFAULTS[key] || FIX_DEFAULTS[f];
      if (fix) fix.setter(fix.value);
    });
    // Clear all error badges
    setFixErrorFields(new Set());
  };

  // Which segments are required for this treatment type
  const requiredSegments = TREATMENT_SEGMENTS[treatmentType];
  const isSegmentRequired = (seg: SegmentId) => requiredSegments.includes(seg);

  // Auto-expand required cards when treatment type changes
  useEffect(() => {
    setExpandedCards(new Set<SegmentId>(requiredSegments));
    setActiveNav(requiredSegments[requiredSegments.length - 1]);
  }, [treatmentType]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleCard = (seg: SegmentId) => {
    setExpandedCards(prev => {
      const next = new Set(prev);
      if (next.has(seg)) next.delete(seg);
      else next.add(seg);
      return next;
    });
  };

  const hasError = (fieldName: string) => errorFields.has(fieldName) || isFixErrorField(fieldName);

  const scrollToField = (fieldName: string) => {
    const el = document.getElementById(fieldName);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.focus();
      el.classList.add('ring-2', 'ring-red-500');
      setTimeout(() => el.classList.remove('ring-2', 'ring-red-500'), 3000);
    }
  };

  // Substance row helpers
  const addSubstanceRow = () => {
    if (substanceRows.length < 7) {
      setSubstanceRows(prev => [...prev, { substance: '', ageFirstUse: '', frequency: '', route: '', medAssisted: '' }]);
    }
  };
  const removeSubstanceRow = (idx: number) => {
    if (substanceRows.length > 1) {
      setSubstanceRows(prev => prev.filter((_, i) => i !== idx));
    }
  };
  const updateSubstanceRow = (idx: number, field: string, value: string) => {
    setSubstanceRows(prev => prev.map((row, i) => i === idx ? { ...row, [field]: value } : row));
  };

  // Build payload — matches NextGen sim structure for /api/v1/extract
  const buildPayload = useCallback(() => {
    const cpd: Record<string, unknown> = {
      facility_id: facilityId,
      transaction_id: transactionId,
      client_id: clientId,
      last_name: lastName,
      first_name: firstName,
      middle_name: middleName || undefined,
      date_of_birth: dob,
      ssn: ssn || undefined,
      county_of_residence: countyResidence,
      county_of_responsibility: countyResponsibility,
      gender_identity: genderIdentity,
      marital_status: maritalStatus,
      primary_race_ethnicity: raceEthnicity,
      veteran: veteran,
      client_tx_status: clientTxStatus,
      competitive_employment: competitiveEmployment,
      living_arrangement: livingArrangement,
      zip_code_of_residence: zipCode || undefined,
      assessment_screening_date: assessmentDate || undefined,
    };

    const payload: Record<string, unknown> = {
      treatment_type: treatmentType,
      cpd,
    };

    if (isSegmentRequired('BHD')) {
      const diagArray = diagnosis.split('|').map(d => d.trim()).filter(Boolean);
      payload.bhd = {
        bh_date_of_admission: bhAdmissionDate,
        bh_discharge_date: bhDischargeDate || undefined,
        last_seen_date: lastSeenDate || undefined,
        diagnosis: diagArray.length > 0 ? diagArray : undefined,
        gaf_score: gafScore ? parseInt(gafScore) : undefined,
        primary_health_insurance: primaryInsurance || undefined,
        expected_source_of_payment: expectedPayment ? [expectedPayment] : undefined,
        tobacco_use: tobaccoUse || undefined,
        pregnant: pregnant || undefined,
        treatment_service_setting: treatmentServiceSetting || undefined,
        rendering_provider_id: renderingProviderId || undefined,
        legal_status: legalStatus ? [legalStatus] : undefined,
        referred_from: referredFrom ? [referredFrom] : undefined,
        referred_to: referredTo ? [referredTo] : undefined,
        tribal_affiliation: tribalAffiliation ? [tribalAffiliation] : undefined,
        source_of_income: sourceOfIncome || undefined,
        estimated_gross_monthly_income: estimatedMonthlyIncome ? parseInt(estimatedMonthlyIncome) : undefined,
        odl_oi_number: odlOiNumber || undefined,
        total_dependents: totalDependents ? parseInt(totalDependents) : undefined,
        child_dependents: childDependents ? parseInt(childDependents) : undefined,
        arrests_past_month: arrestsPastMonth ? parseInt(arrestsPastMonth) : undefined,
        total_arrests: totalArrests ? parseInt(totalArrests) : undefined,
        total_duii_arrests: totalDuiiArrests ? parseInt(totalDuiiArrests) : undefined,
        peer_delivered_services: peerDeliveredServices || undefined,
        years_of_education: yearsOfEducation || undefined,
        substance_use_reported: substanceUseReported || undefined,
        last_date_substance_use: lastDateSubstanceUse || undefined,
        service_elements: serviceElements || undefined,
        community_restoration_start: communityRestorationStart || undefined,
        community_restoration_end: communityRestorationEnd || undefined,
        duii_service_type: duiiServiceType || undefined,
        treatment_type_code: treatmentTypeCode || undefined,
      };
    }

    if (isSegmentRequired('ADD')) {
      const substances = substanceRows
        .filter(r => r.substance)
        .map(r => ({
          substance: r.substance,
          age_first_use: r.ageFirstUse || undefined,
          frequency: r.frequency || undefined,
          route: r.route || undefined,
          medication_assisted: r.medAssisted || undefined,
        }));
      payload.add = {
        substance_problems: substances,
        addiction_assessed_loc: addictionAssessedLoc || undefined,
        addiction_current_loc: addictionCurrentLoc || undefined,
        frequency_self_help: frequencySelfHelp || undefined,
        positive_tests: positiveTests ? parseInt(positiveTests) : undefined,
        sud_admission_date: sudAdmissionDate || undefined,
        sud_discharge_date: sudDischargeDate || undefined,
        client_last_contact_sud: clientLastContactSud || undefined,
        duii_completion_date: duiiCompletionDate || undefined,
        sud_treatment_status: sudTreatmentStatus || undefined,
      };
    }

    if (isSegmentRequired('MCD')) {
      const mcdDiagArray = mcdDiagnosis.split('|').map(d => d.trim()).filter(Boolean);
      payload.mcd = {
        date_of_service: mcdDateOfService,
        time_of_service: mcdTimeOfService,
        place_of_service: mcdPlaceOfService,
        diagnosis: mcdDiagArray.length > 0 ? mcdDiagArray : undefined,
        legal_status: mcdLegalStatus ? [mcdLegalStatus] : undefined,
        referred_from: mcdReferredFrom ? [mcdReferredFrom] : undefined,
        referred_to: mcdReferredTo ? [mcdReferredTo] : undefined,
        primary_health_insurance: mcdPrimaryInsurance || undefined,
        danger_suicide: dangerSuicide,
        danger_self_harm: dangerSelfHarm,
        danger_others: dangerOthers,
        danger_property: dangerProperty,
      };
    }

    if (isSegmentRequired('MOB')) {
      payload.mob = {
        known_idd: knownIdd || undefined,
        caller_requesting_dispatch: callerRequestingDispatch || undefined,
        caller_specified: callerSpecified || undefined,
        dispatch_location: dispatchLocation || undefined,
        response_location_zip: responseLocationZip || undefined,
        responder: responder || undefined,
        reason_for_dispatch: reasonForDispatch || undefined,
        date_received_call: dateReceivedCall || undefined,
        time_received_call: timeReceivedCall || undefined,
        dispatch_date: dispatchDate || undefined,
        dispatch_time: dispatchTime || undefined,
        date_arrived: dateArrived || undefined,
        time_arrived: timeArrived || undefined,
        date_departure: dateDeparture || undefined,
        time_departure: timeDeparture || undefined,
        ert_checkin_completed: ertCheckinCompleted || undefined,
        ert_checkin_not_completed_reason: ertNotCompletedReason || undefined,
        max_response_time_exceeded_reason: maxResponseExceededReason || undefined,
        was_language_need_met: languageNeedMet || undefined,
        ems_on_scene: emsOnScene || undefined,
        law_enforcement_on_scene: lawEnforcementOnScene || undefined,
        disposition: mobDisposition || undefined,
        custody_required: custodyRequired || undefined,
        enrolled_in_stabilization: enrolledInStabilization || undefined,
        followup_72hr: followup72hr ? [followup72hr] : undefined,
        abuse_reported: abuseReported || undefined,
      };
    }

    if (isSegmentRequired('INS')) {
      payload.ins = {
        service_status: insServiceStatus,
        type_of_petition: typeOfPetition,
        date_of_petition: dateOfPetition,
        hearing_recommended: hearingRecommended,
        reason_for_hearing: reasonForHearing ? [reasonForHearing] : undefined,
        date_of_commitment: dateOfCommitment || undefined,
        basis_for_involuntary: basisForInvoluntary ? [basisForInvoluntary] : undefined,
        disposition_by_judge: dispositionByJudge || undefined,
        length_of_commitment: lengthOfCommitment || undefined,
        service_setting_committed: serviceSettingCommitted || undefined,
        final_day_of_diversion: finalDayOfDiversion || undefined,
        civil_commitment_case_number: civilCommitmentCaseNumber || undefined,
        county_case_number: countyCaseNumber || undefined,
        placement_types: placementTypes ? [placementTypes] : undefined,
        is_placement_at_osh: isPlacementAtOsh || undefined,
        receiving_facility_name: receivingFacilityName || undefined,
        receiving_facility_street: receivingFacilityStreet || undefined,
        receiving_facility_city: receivingFacilityCity || undefined,
        receiving_facility_state: receivingFacilityState || undefined,
        receiving_facility_postal_code: receivingFacilityPostalCode || undefined,
        transfer_authorized_by: transferAuthorizedBy || undefined,
        date_of_authorization: dateOfAuthorization || undefined,
      };
    }

    return payload;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [treatmentType, facilityId, transactionId, clientId, lastName, firstName, middleName, dob, ssn, countyResidence, countyResponsibility, genderIdentity, maritalStatus, raceEthnicity, veteran, clientTxStatus, competitiveEmployment, livingArrangement, zipCode, assessmentDate, diagnosis, gafScore, treatmentServiceSetting, renderingProviderId, bhAdmissionDate, bhDischargeDate, lastSeenDate, legalStatus, referredFrom, referredTo, expectedPayment, primaryInsurance, tribalAffiliation, tobaccoUse, pregnant, sourceOfIncome, estimatedMonthlyIncome, odlOiNumber, totalDependents, childDependents, arrestsPastMonth, totalArrests, totalDuiiArrests, peerDeliveredServices, yearsOfEducation, substanceUseReported, lastDateSubstanceUse, serviceElements, communityRestorationStart, communityRestorationEnd, duiiServiceType, treatmentTypeCode, substanceRows, addictionAssessedLoc, addictionCurrentLoc, frequencySelfHelp, positiveTests, sudAdmissionDate, sudDischargeDate, clientLastContactSud, duiiCompletionDate, sudTreatmentStatus, mcdDateOfService, mcdTimeOfService, mcdPlaceOfService, mcdDiagnosis, mcdLegalStatus, mcdReferredFrom, mcdReferredTo, mcdPrimaryInsurance, dangerSuicide, dangerSelfHarm, dangerOthers, dangerProperty, knownIdd, callerRequestingDispatch, callerSpecified, dispatchLocation, responseLocationZip, responder, reasonForDispatch, dateReceivedCall, timeReceivedCall, dispatchDate, dispatchTime, dateArrived, timeArrived, dateDeparture, timeDeparture, ertCheckinCompleted, ertNotCompletedReason, maxResponseExceededReason, languageNeedMet, emsOnScene, lawEnforcementOnScene, mobDisposition, custodyRequired, enrolledInStabilization, followup72hr, abuseReported, insServiceStatus, typeOfPetition, dateOfPetition, hearingRecommended, reasonForHearing, dateOfCommitment, basisForInvoluntary, dispositionByJudge, lengthOfCommitment, serviceSettingCommitted, finalDayOfDiversion, civilCommitmentCaseNumber, countyCaseNumber, placementTypes, isPlacementAtOsh, receivingFacilityName, receivingFacilityStreet, receivingFacilityCity, receivingFacilityState, receivingFacilityPostalCode, transferAuthorizedBy, dateOfAuthorization]);

  // Preflight: hits POST /api/validation with the same payload — checks rules
  // without committing. Lets the clinician see field-level errors in the form
  // before risking a real Submit. Pure read of Pryzma's persistent rules.
  const handlePreflight = async () => {
    setIsPreflighting(true);
    setErrors([]);
    setWarnings([]);
    setErrorFields(new Set());
    setPreflightStatus(null);
    try {
      const payload = buildPayload();
      const provided: string[] = ['CPD'];
      if (payload.bhd) provided.push('BHD');
      if (payload.add) provided.push('ADD');
      if (payload.mcd) provided.push('MCD');
      if (payload.mob) provided.push('MOB');
      if (payload.ins) provided.push('INS');

      const allErrors: ValidationError[] = [];
      const allWarnings: ValidationError[] = [];

      // Validate each segment present
      for (const seg of provided) {
        const segKey = seg.toLowerCase() as 'cpd' | 'bhd' | 'add' | 'mcd' | 'mob' | 'ins';
        const record = seg === 'CPD' ? payload.cpd : payload[segKey];
        if (!record) continue;
        const res = await fetch('/api/validation', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            segment: seg,
            record,
            treatment_type: payload.treatment_type,
            provided_segments: provided,
          }),
        });
        const data = await res.json();
        if (Array.isArray(data.errors)) allErrors.push(...data.errors);
        if (Array.isArray(data.warnings)) allWarnings.push(...data.warnings);
      }

      setErrors(allErrors);
      setWarnings(allWarnings);
      const fieldSet = new Set<string>();
      allErrors.forEach((e: ValidationError) => fieldSet.add(e.field_name));
      setErrorFields(fieldSet);
      setPreflightStatus(allErrors.length === 0 ? 'clean' : 'errors');
      setResponseOpen(true);
    } catch (err) {
      setErrors([{
        segment: 'SYS', field_number: 0, field_name: 'network', severity: 'error',
        message: `Preflight failed: ${err instanceof Error ? err.message : 'Unknown error'}`,
      }]);
      setPreflightStatus('errors');
    } finally {
      setIsPreflighting(false);
    }
  };

  // Submit flow
  const handleSubmit = async () => {
    setIsSubmitting(true);
    setErrors([]);
    setWarnings([]);
    setSubmissionResult(null);
    setErrorFields(new Set());
    setPreflightStatus(null);
    setResponseOpen(true);

    const initialSteps: FlowStep[] = [
      { id: 'ehr', label: 'AMD Extract', icon: <Database className="w-4 h-4" />, status: 'pending' },
      { id: 'api', label: 'Submit to Pryzma', icon: <Send className="w-4 h-4" />, status: 'pending' },
      { id: 'validate', label: 'Preflight Validation', icon: <Activity className="w-4 h-4" />, status: 'pending' },
      { id: 'pipeline', label: 'Queued for ROADS', icon: <FileText className="w-4 h-4" />, status: 'pending' },
    ];
    setFlowSteps(initialSteps);

    // Step 1: EHR Extraction
    await delay(800);
    setFlowSteps(prev => updateStep(prev, 'ehr', 'active', 'Extracting from AdvancedMD chart...'));
    await delay(1200);
    const payload = buildPayload();
    setFlowSteps(prev => updateStep(prev, 'ehr', 'success', `Extracted ${Object.keys(payload.cpd as object).length} CPD fields`));

    // Step 2: API POST
    await delay(400);
    setFlowSteps(prev => updateStep(prev, 'api', 'active', 'POST /api/v1/extract...'));

    try {
      const res = await fetch('/api/v1/extract', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': apiKey,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      setFlowSteps(prev => updateStep(prev, 'api', 'success', `HTTP ${res.status}`));

      // Step 3: Validation result
      await delay(600);
      if (res.ok && data.status === 'accepted') {
        setFlowSteps(prev => updateStep(prev, 'validate', 'success', data.message));
        setSubmissionResult('accepted');
        if (data.warnings) setWarnings(data.warnings);
        await delay(500);
        setFlowSteps(prev => updateStep(prev, 'pipeline', 'success',
          fixMode ? 'Corrected record queued — status changed to fixed' : 'Record queued for next STATUS file generation'));
        setTransactionId(generateTransactionId());
        if (fixMode) {
          setFixMode(false);
          setFixErrorFields(new Set());
        }
      } else {
        // Two rejection shapes from /api/v1/extract:
        //  - validation: data.errors[] with field-level details
        //  - storage: data.segment_errors[] with {segment, message} (Pryzma intake)
        const validationErrors: ValidationError[] = data.errors || [];
        const allWarnings = data.warnings || [];
        const segmentErrors: Array<{ segment: string; message: string }> = data.segment_errors || [];
        const storageAsValidation: ValidationError[] = segmentErrors.map(se => ({
          segment: se.segment,
          field_number: 0,
          field_name: se.segment.toLowerCase(),
          severity: 'error',
          message: `Storage error: ${se.message}`,
        }));
        const allErrors = [...validationErrors, ...storageAsValidation];
        const stepMsg = data.reason === 'segment_storage_failed'
          ? `Storage rejected: ${segmentErrors.map(s => s.segment).join(', ')}`
          : data.message || `${allErrors.length} error(s)`;
        setFlowSteps(prev => updateStep(prev, 'validate', 'error', stepMsg));
        setErrors(allErrors);
        setWarnings(allWarnings);
        setSubmissionResult('rejected');
        const fieldSet = new Set<string>();
        allErrors.forEach((e: ValidationError) => fieldSet.add(e.field_name));
        setErrorFields(fieldSet);
        setFlowSteps(prev => updateStep(prev, 'pipeline', 'error', 'Blocked by Pryzma intake'));
      }
    } catch (err) {
      setFlowSteps(prev => updateStep(prev, 'api', 'error', 'Network error'));
      setFlowSteps(prev => updateStep(prev, 'validate', 'error', 'Unreachable'));
      setFlowSteps(prev => updateStep(prev, 'pipeline', 'error', 'Failed'));
      setSubmissionResult('rejected');
      setErrors([{
        segment: 'SYS', field_number: 0, field_name: 'network', severity: 'error',
        message: `Connection failed: ${err instanceof Error ? err.message : 'Unknown error'}. Is Pryzma SRE running?`,
      }]);
    }

    setIsSubmitting(false);
  };

  // ============================================
  // Demo Data Presets
  // ============================================
  const resetAllFields = () => {
    setErrors([]); setWarnings([]); setSubmissionResult(null); setFlowSteps([]); setErrorFields(new Set());
    setResponseOpen(false);
    setTransactionId(generateTransactionId());
    setClientId(''); setSsn(''); setLastName(''); setFirstName(''); setMiddleName('');
    setDob(''); setCountyResidence(''); setCountyResponsibility('');
    setZipCode(''); setAssessmentDate(todayCCYYMMDD());
    setGenderIdentity(''); setMaritalStatus(''); setRaceEthnicity('');
    setVeteran(''); setClientTxStatus('04'); setCompetitiveEmployment(''); setLivingArrangement('');
    setDiagnosis(''); setGafScore(''); setTreatmentServiceSetting(''); setRenderingProviderId('');
    setBhAdmissionDate(''); setBhDischargeDate(''); setLastSeenDate('');
    setLegalStatus(''); setReferredFrom(''); setReferredTo('');
    setExpectedPayment(''); setPrimaryInsurance(''); setTribalAffiliation('');
    setTobaccoUse(''); setPregnant(''); setSourceOfIncome(''); setEstimatedMonthlyIncome('');
    setOdlOiNumber(''); setTotalDependents(''); setChildDependents('');
    setArrestsPastMonth(''); setTotalArrests(''); setTotalDuiiArrests('');
    setPeerDeliveredServices(''); setYearsOfEducation('');
    setSubstanceUseReported(''); setLastDateSubstanceUse('');
    setServiceElements(''); setCommunityRestorationStart(''); setCommunityRestorationEnd('');
    setDuiiServiceType(''); setTreatmentTypeCode('');
    setSubstanceRows([
      { substance: '', ageFirstUse: '', frequency: '', route: '', medAssisted: '' },
      { substance: '', ageFirstUse: '', frequency: '', route: '', medAssisted: '' },
    ]);
    setAddictionAssessedLoc(''); setAddictionCurrentLoc('');
    setFrequencySelfHelp(''); setPositiveTests('');
    setSudAdmissionDate(''); setSudDischargeDate(''); setClientLastContactSud(''); setDuiiCompletionDate('');
    setSudTreatmentStatus('');
    setMcdDateOfService(''); setMcdTimeOfService(''); setMcdPlaceOfService(''); setMcdDiagnosis('');
    setMcdLegalStatus(''); setMcdReferredFrom(''); setMcdReferredTo(''); setMcdPrimaryInsurance('');
    setDangerSuicide(''); setDangerSelfHarm(''); setDangerOthers(''); setDangerProperty('');
    setKnownIdd(''); setCallerRequestingDispatch(''); setCallerSpecified('');
    setDispatchLocation(''); setResponseLocationZip(''); setResponder(''); setReasonForDispatch('');
    setDateReceivedCall(''); setTimeReceivedCall(''); setDispatchDate(''); setDispatchTime('');
    setDateArrived(''); setTimeArrived(''); setDateDeparture(''); setTimeDeparture('');
    setErtCheckinCompleted(''); setErtNotCompletedReason(''); setMaxResponseExceededReason('');
    setLanguageNeedMet(''); setEmsOnScene(''); setLawEnforcementOnScene('');
    setMobDisposition(''); setCustodyRequired(''); setEnrolledInStabilization('');
    setFollowup72hr(''); setAbuseReported('');
    setInsServiceStatus(''); setTypeOfPetition(''); setDateOfPetition('');
    setHearingRecommended(''); setReasonForHearing(''); setDateOfCommitment('');
    setBasisForInvoluntary(''); setDispositionByJudge(''); setLengthOfCommitment('');
    setServiceSettingCommitted(''); setFinalDayOfDiversion('');
    setCivilCommitmentCaseNumber(''); setCountyCaseNumber('');
    setPlacementTypes(''); setIsPlacementAtOsh('');
    setReceivingFacilityName(''); setReceivingFacilityStreet('');
    setReceivingFacilityCity(''); setReceivingFacilityState(''); setReceivingFacilityPostalCode('');
    setTransferAuthorizedBy(''); setDateOfAuthorization('');
  };

  const loadDemoData = (preset: string) => {
    resetAllFields();

    const demos: Record<string, () => void> = {
      'bh_clean': () => {
        setTreatmentType('behavioral_health');
        setClientId('AMD-BH-01'); setLastName('Johnson'); setFirstName('Sarah'); setMiddleName('K');
        setDob('19920315'); setSsn('567891234');
        setCountyResidence('51'); setCountyResponsibility('51');
        setGenderIdentity('02'); setMaritalStatus('Never Married'); setRaceEthnicity('04');
        setVeteran('No'); setClientTxStatus('04');
        setCompetitiveEmployment('01'); setLivingArrangement('01'); setZipCode('97035');
        setBhAdmissionDate('20260330'); setDiagnosis('F41.1'); setGafScore('62');
        setPrimaryInsurance('1'); setTobaccoUse('No'); setPregnant('No');
        setTreatmentServiceSetting('01'); setRenderingProviderId('987654321');
        setLegalStatus('01'); setReferredFrom('01'); setExpectedPayment('02');
      },
      'bh_errors': () => {
        setTreatmentType('behavioral_health');
        setClientId('AMD-BH-02'); setLastName(''); setFirstName(''); setMiddleName('');
        setDob('19900101'); setSsn('');
        setCountyResidence(''); setCountyResponsibility('');
        setGenderIdentity('99'); setMaritalStatus(''); setRaceEthnicity('');
        setVeteran(''); setClientTxStatus('04');
        setCompetitiveEmployment(''); setLivingArrangement(''); setZipCode('');
        setBhAdmissionDate('20260330'); setDiagnosis(''); setGafScore('');
        setPrimaryInsurance(''); setTobaccoUse(''); setPregnant('');
        setTreatmentServiceSetting(''); setRenderingProviderId('');
      },
      'sud_clean': () => {
        setTreatmentType('sud');
        setClientId('AMD-SUD-01'); setLastName('Martinez'); setFirstName('David'); setMiddleName('R');
        setDob('19780614'); setSsn('456789123');
        setCountyResidence('39'); setCountyResponsibility('39');
        setGenderIdentity('01'); setMaritalStatus('Divorced'); setRaceEthnicity('47');
        setVeteran('No'); setClientTxStatus('04');
        setCompetitiveEmployment('03'); setLivingArrangement('02'); setZipCode('97401');
        setBhAdmissionDate('20260330'); setDiagnosis('F10.20|F33.1'); setGafScore('55');
        setPrimaryInsurance('2'); setTobaccoUse('Yes'); setPregnant('No');
        setTreatmentServiceSetting('01'); setRenderingProviderId('123456789');
        setLegalStatus('01'); setReferredFrom('07'); setExpectedPayment('03');
        setSubstanceRows([
          { substance: '0201', ageFirstUse: '16', frequency: '3', route: '1', medAssisted: '' },
          { substance: '0205', ageFirstUse: '20', frequency: '2', route: '2', medAssisted: '' },
        ]);
        setAddictionAssessedLoc('02'); setAddictionCurrentLoc('02');
        setSudAdmissionDate('20260330'); setSudTreatmentStatus('01');
        setFrequencySelfHelp('2');
      },
      'sud_errors': () => {
        setTreatmentType('sud');
        setClientId('AMD-SUD-02'); setLastName('BadData'); setFirstName('Sally');
        setDob('19950815'); setSsn('345678901');
        setCountyResidence('99'); setCountyResponsibility('99');
        setGenderIdentity('01'); setMaritalStatus('Never Married'); setRaceEthnicity('47');
        setVeteran('No'); setClientTxStatus('04');
        setCompetitiveEmployment('03'); setLivingArrangement('01'); setZipCode('97000');
        setBhAdmissionDate('20260330'); setDiagnosis('Z99.99'); setGafScore('50');
        setPrimaryInsurance('2'); setTobaccoUse('No'); setPregnant('No');
        setTreatmentServiceSetting('01'); setRenderingProviderId('000000000');
        setSubstanceRows([
          { substance: '0201', ageFirstUse: '14', frequency: '3', route: '1', medAssisted: '' },
          { substance: '', ageFirstUse: '', frequency: '', route: '', medAssisted: '' },
        ]);
        setAddictionAssessedLoc('02'); setAddictionCurrentLoc('02');
        setSudAdmissionDate('20260330'); setSudTreatmentStatus('01');
      },
      'co_clean': () => {
        setTreatmentType('co_occurring');
        setClientId('AMD-CO-01'); setLastName('Williams'); setFirstName('James');
        setDob('20000501'); setSsn('678912345');
        setCountyResidence('05'); setCountyResponsibility('05');
        setGenderIdentity('01'); setMaritalStatus('Never Married'); setRaceEthnicity('06');
        setVeteran('No'); setClientTxStatus('04');
        setCompetitiveEmployment('04'); setLivingArrangement('02'); setZipCode('97015');
        setBhAdmissionDate('20260330'); setDiagnosis('F10.20|F33.1|F41.1'); setGafScore('45');
        setPrimaryInsurance('2'); setTobaccoUse('Yes'); setPregnant('No');
        setTreatmentServiceSetting('01'); setRenderingProviderId('111222333');
        setLegalStatus('01'); setReferredFrom('02'); setExpectedPayment('03');
        setSubstanceRows([
          { substance: '0211', ageFirstUse: '19', frequency: '1', route: '2', medAssisted: '' },
          { substance: '0201', ageFirstUse: '15', frequency: '3', route: '1', medAssisted: '' },
        ]);
        setAddictionAssessedLoc('03'); setAddictionCurrentLoc('03');
        setSudAdmissionDate('20260330'); setSudTreatmentStatus('01');
      },
      'co_errors': () => {
        setTreatmentType('co_occurring');
        setClientId('AMD-CO-02'); setLastName('DualDx'); setFirstName('Bad');
        setDob('19900101'); setSsn('');
        setCountyResidence('39'); setCountyResponsibility('39');
        setGenderIdentity('01'); setMaritalStatus(''); setRaceEthnicity('');
        setVeteran(''); setClientTxStatus('04');
        setCompetitiveEmployment(''); setLivingArrangement(''); setZipCode('');
        setBhAdmissionDate(''); setDiagnosis(''); setGafScore('');
        setPrimaryInsurance(''); setTobaccoUse(''); setPregnant('');
        setTreatmentServiceSetting(''); setRenderingProviderId('');
        setSubstanceRows([{ substance: '', ageFirstUse: '', frequency: '', route: '', medAssisted: '' }]);
        setAddictionAssessedLoc(''); setAddictionCurrentLoc('');
        setSudAdmissionDate(''); setSudTreatmentStatus('');
      },
      'assessment_clean': () => {
        setTreatmentType('assessment');
        setClientId('AMD-AS-01'); setLastName('Chen'); setFirstName('Lisa'); setMiddleName('M');
        setDob('19851220'); setSsn('789123456');
        setCountyResidence('67'); setCountyResponsibility('67');
        setGenderIdentity('02'); setMaritalStatus('Now Married'); setRaceEthnicity('06');
        setVeteran('No'); setClientTxStatus('04');
        setCompetitiveEmployment('01'); setLivingArrangement('01'); setZipCode('97007');
        setAssessmentDate('20260330');
      },
      'assessment_errors': () => {
        setTreatmentType('assessment');
        setClientId(''); setLastName('NoID'); setFirstName('Test');
        setDob('19900101'); setSsn('');
        setCountyResidence('39'); setCountyResponsibility('39');
        setGenderIdentity('01'); setMaritalStatus(''); setRaceEthnicity('');
        setVeteran(''); setClientTxStatus('');
        setCompetitiveEmployment(''); setLivingArrangement(''); setZipCode('');
      },
      'mh_crisis_clean': () => {
        setTreatmentType('mh_crisis');
        setClientId('AMD-MHC-01'); setLastName('Thompson'); setFirstName('Angela'); setMiddleName('R');
        setDob('19870923'); setSsn('234567890');
        setCountyResidence('51'); setCountyResponsibility('51');
        setGenderIdentity('02'); setMaritalStatus('Now Married'); setRaceEthnicity('47');
        setVeteran('No'); setClientTxStatus('04');
        setCompetitiveEmployment('02'); setLivingArrangement('01'); setZipCode('97230');
        setMcdDateOfService('20260405'); setMcdTimeOfService('1430');
        setMcdPlaceOfService('23'); setMcdDiagnosis('F43.0');
        setMcdLegalStatus('01'); setMcdReferredFrom('01'); setMcdPrimaryInsurance('2');
        setDangerSuicide('2'); setDangerSelfHarm('1'); setDangerOthers('2'); setDangerProperty('2');
      },
      'mh_crisis_errors': () => {
        setTreatmentType('mh_crisis');
        setClientId('AMD-MHC-02'); setLastName('Crisis'); setFirstName('Test');
        setDob('19950101'); setSsn('');
        setCountyResidence('39'); setCountyResponsibility('39');
        setGenderIdentity('01'); setMaritalStatus(''); setRaceEthnicity('');
        setVeteran(''); setClientTxStatus('04');
        setCompetitiveEmployment(''); setLivingArrangement(''); setZipCode('');
        setMcdDateOfService(''); setMcdTimeOfService(''); setMcdPlaceOfService('');
        setMcdDiagnosis(''); setDangerSuicide(''); setDangerSelfHarm('');
        setDangerOthers(''); setDangerProperty('');
      },
      'mobile_crisis_clean': () => {
        setTreatmentType('mobile_crisis');
        setClientId('AMD-MOB-01'); setLastName('Rivera'); setFirstName('Carlos');
        setDob('19910412'); setSsn('345678901');
        setCountyResidence('47'); setCountyResponsibility('47');
        setGenderIdentity('01'); setMaritalStatus('Never Married'); setRaceEthnicity('11');
        setVeteran('No'); setClientTxStatus('04');
        setCompetitiveEmployment('03'); setLivingArrangement('05'); setZipCode('97301');
        setMcdDateOfService('20260405'); setMcdTimeOfService('0215');
        setMcdPlaceOfService('99'); setMcdDiagnosis('F10.239');
        setDangerSuicide('2'); setDangerSelfHarm('2'); setDangerOthers('1'); setDangerProperty('1');
        setKnownIdd('2'); setCallerRequestingDispatch('04');
        setDispatchLocation('02'); setResponseLocationZip('97301');
        setResponder('Crisis team A'); setReasonForDispatch('Aggressive behavior in public');
        setDateReceivedCall('20260405'); setTimeReceivedCall('0200');
        setDispatchDate('20260405'); setDispatchTime('0205');
        setDateArrived('20260405'); setTimeArrived('0215');
        setDateDeparture('20260405'); setTimeDeparture('0310');
        setErtCheckinCompleted('1'); setLanguageNeedMet('1');
        setEmsOnScene('2'); setLawEnforcementOnScene('1');
        setMobDisposition('02'); setCustodyRequired('2');
        setEnrolledInStabilization('2'); setAbuseReported('2');
      },
      'mobile_crisis_errors': () => {
        setTreatmentType('mobile_crisis');
        setClientId('AMD-MOB-02'); setLastName('Mobile'); setFirstName('Error');
        setDob('19880101'); setSsn('');
        setCountyResidence('51'); setCountyResponsibility('51');
        setGenderIdentity('01'); setMaritalStatus(''); setRaceEthnicity('');
        setVeteran(''); setClientTxStatus('04');
        setCompetitiveEmployment(''); setLivingArrangement(''); setZipCode('');
        setMcdDateOfService(''); setMcdTimeOfService(''); setMcdPlaceOfService('');
        setDangerSuicide(''); setDangerSelfHarm(''); setDangerOthers(''); setDangerProperty('');
      },
      'involuntary_clean': () => {
        setTreatmentType('involuntary');
        setClientId('AMD-INS-01'); setLastName('Baker'); setFirstName('Robert'); setMiddleName('J');
        setDob('19750818'); setSsn('567890123');
        setCountyResidence('29'); setCountyResponsibility('29');
        setGenderIdentity('01'); setMaritalStatus('Divorced'); setRaceEthnicity('47');
        setVeteran('Yes'); setClientTxStatus('04');
        setCompetitiveEmployment('05'); setLivingArrangement('08'); setZipCode('97504');
        setInsServiceStatus('01'); setTypeOfPetition('01');
        setDateOfPetition('20260401'); setHearingRecommended('1');
        setReasonForHearing('01'); setDateOfCommitment('20260405');
        setBasisForInvoluntary('01'); setDispositionByJudge('Committed');
        setLengthOfCommitment('01'); setServiceSettingCommitted('01');
        setCivilCommitmentCaseNumber('CC-2026-0405');
        setCountyCaseNumber('JA-2026-1234');
        setPlacementTypes('01'); setIsPlacementAtOsh('2');
        setReceivingFacilityName('Rogue Valley Medical Center');
        setReceivingFacilityStreet('2825 E Barnett Rd');
        setReceivingFacilityCity('Medford'); setReceivingFacilityState('OR');
        setReceivingFacilityPostalCode('97504');
      },
      'involuntary_errors': () => {
        setTreatmentType('involuntary');
        setClientId('AMD-INS-02'); setLastName('Invol'); setFirstName('Error');
        setDob('19800101'); setSsn('');
        setCountyResidence('29'); setCountyResponsibility('29');
        setGenderIdentity('01'); setMaritalStatus(''); setRaceEthnicity('');
        setVeteran(''); setClientTxStatus('04');
        setCompetitiveEmployment(''); setLivingArrangement(''); setZipCode('');
        setInsServiceStatus(''); setTypeOfPetition(''); setDateOfPetition('');
        setHearingRecommended('');
      },
    };

    const fn = demos[preset];
    if (fn) fn();
  };

  // ============================================
  // Nav items config
  // ============================================
  const navItems: { seg: SegmentId; label: string; shortLabel: string; icon: React.ReactNode }[] = [
    { seg: 'CPD', label: 'Demographics', shortLabel: 'CPD', icon: <User className="w-4 h-4" /> },
    { seg: 'BHD', label: 'Behavioral Health', shortLabel: 'BHD', icon: <Heart className="w-4 h-4" /> },
    { seg: 'ADD', label: 'Substance Use', shortLabel: 'ADD', icon: <Zap className="w-4 h-4" /> },
    { seg: 'MCD', label: 'Crisis', shortLabel: 'MCD', icon: <AlertTriangle className="w-4 h-4" /> },
    { seg: 'MOB', label: 'Mobile Crisis', shortLabel: 'MOB', icon: <Phone className="w-4 h-4" /> },
    { seg: 'INS', label: 'Involuntary', shortLabel: 'INS', icon: <Shield className="w-4 h-4" /> },
  ];

  // ============================================
  // Card header component
  // ============================================
  const CardHeader = ({ seg, label, color }: { seg: SegmentId; label: string; color: string }) => {
    const isOpen = expandedCards.has(seg);
    const required = isSegmentRequired(seg);
    return (
      <button
        onClick={() => { toggleCard(seg); setActiveNav(seg); }}
        className="w-full flex items-center justify-between px-4 py-3 text-white transition-colors"
        style={{
          backgroundColor: required ? color : '#9ca3af',
          borderRadius: isOpen ? '8px 8px 0 0' : 8,
          opacity: required ? 1 : 0.6,
        }}
      >
        <div className="flex items-center gap-2">
          <span className="text-sm font-bold uppercase tracking-wide">{seg}</span>
          <span className="text-sm font-medium">{label}</span>
          {!required && <span className="text-[10px] bg-white/20 px-2 py-0.5 rounded-full">Not Required</span>}
        </div>
        {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
      </button>
    );
  };

  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: AMD.grey, fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif" }}>

      {/* ======= Patient Header Bar ======= */}
      <header className="flex items-center justify-between px-4 h-14 shadow-sm z-20" style={{ backgroundColor: AMD.lightGrey, borderBottom: '1px solid #d1d5db' }}>
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full flex items-center justify-center" style={{ backgroundColor: AMD.orange }}>
            <User className="w-5 h-5 text-white" />
          </div>
          <div className="flex items-center gap-2">
            <input
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder="First"
              className="text-sm font-semibold bg-transparent border-b border-transparent hover:border-gray-400 focus:border-orange-500 focus:outline-none px-1 py-0.5 w-24"
              style={{ color: AMD.charcoal }}
            />
            <input
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              placeholder="Last"
              className="text-sm font-semibold bg-transparent border-b border-transparent hover:border-gray-400 focus:border-orange-500 focus:outline-none px-1 py-0.5 w-24"
              style={{ color: AMD.charcoal }}
            />
            <span className="text-xs text-gray-500 ml-2">Chart #</span>
            <input
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              placeholder="Client ID"
              className="text-xs bg-white border border-gray-300 rounded px-2 py-1 w-28 focus:outline-none focus:border-orange-400"
            />
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1">
            <Key className="w-3.5 h-3.5 text-gray-400" />
            <input
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              className="text-[11px] bg-white border border-gray-300 rounded px-2 py-1 w-44 focus:outline-none focus:border-orange-400"
            />
          </div>
          <button
            onClick={handlePreflight}
            disabled={isPreflighting || isSubmitting}
            className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide px-4 py-2 transition-all disabled:opacity-50 bg-white border border-gray-300 text-gray-700 hover:bg-gray-50"
            style={{ borderRadius: 50 }}
            title="Validate against Pryzma rules without committing"
          >
            {isPreflighting ? (
              <><Loader2 className="w-3.5 h-3.5 animate-spin" /> CHECKING...</>
            ) : (
              <><Activity className="w-3.5 h-3.5" /> PREFLIGHT</>
            )}
          </button>
          <button
            onClick={handleSubmit}
            disabled={isSubmitting || isPreflighting}
            className="flex items-center gap-2 text-white text-xs font-bold uppercase tracking-wide px-5 py-2 transition-all disabled:opacity-50"
            style={{ backgroundColor: AMD.orange, borderRadius: 50, boxShadow: '0 2px 6px rgba(252,103,25,0.3)' }}
          >
            {isSubmitting ? (
              <><Loader2 className="w-3.5 h-3.5 animate-spin" /> SUBMITTING...</>
            ) : (
              <><Send className="w-3.5 h-3.5" /> SUBMIT TO PRYZMA</>
            )}
          </button>
          {preflightStatus === 'clean' && !submissionResult && (
            <span className="flex items-center gap-1 text-emerald-600 text-xs font-bold">
              <CheckCircle2 className="w-4 h-4" /> PREFLIGHT CLEAN
            </span>
          )}
          {preflightStatus === 'errors' && !submissionResult && (
            <span className="flex items-center gap-1 text-amber-600 text-xs font-bold">
              <XCircle className="w-4 h-4" /> {errors.length} PREFLIGHT ERROR{errors.length !== 1 ? 'S' : ''}
            </span>
          )}
          {submissionResult === 'accepted' && (
            <span className="flex items-center gap-1 text-green-600 text-xs font-bold">
              <CheckCircle2 className="w-4 h-4" /> ACCEPTED
            </span>
          )}
          {submissionResult === 'rejected' && (
            <span className="flex items-center gap-1 text-red-600 text-xs font-bold">
              <XCircle className="w-4 h-4" /> REJECTED
            </span>
          )}
        </div>
      </header>

      {/* ======= Fix Mode Banner ======= */}
      {fixMode && (
        <div className="px-4 py-3 flex items-center gap-3" style={{ backgroundColor: '#fef2f2', borderBottom: '2px solid #ef4444' }}>
          <div className="flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center bg-red-100">
            <AlertTriangle className="w-5 h-5 text-red-600" />
          </div>
          <div className="flex-1">
            <div className="text-sm font-bold text-red-800">Fixing rejected record — correct the highlighted fields and resubmit</div>
            <div className="text-xs text-red-600 mt-0.5">
              {fixErrorFields.size} field{fixErrorFields.size !== 1 ? 's' : ''} rejected by ROADS:
              {' '}{Array.from(fixErrorFields).join(', ')}
            </div>
          </div>
          {fixErrorFields.size > 0 && (
            <div className="flex gap-1 flex-wrap">
              {Array.from(fixErrorFields).map(f => (
                <button key={f} onClick={() => autoFixField(f)}
                  className="px-2 py-0.5 bg-red-200 text-red-800 rounded text-[10px] font-bold uppercase hover:bg-green-200 hover:text-green-800 transition-colors cursor-pointer"
                  title={`Click to auto-fix ${f}`}>
                  {f} ✕
                </button>
              ))}
              <button onClick={autoFixAll}
                className="px-2 py-0.5 bg-red-600 text-white rounded text-[10px] font-bold uppercase hover:bg-green-600 transition-colors">
                Fix All
              </button>
            </div>
          )}
        </div>
      )}

      {fixLoading && (
        <div className="px-4 py-3 bg-yellow-50 border-b border-yellow-200 flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-yellow-600" />
          <span className="text-sm text-yellow-700">Loading client record for correction...</span>
        </div>
      )}

      {/* ======= Tab Bar ======= */}
      <div className="bg-white border-b shadow-sm">
        <div className="flex items-center gap-1 h-10 px-4">
          <button className="px-4 py-2 text-xs font-bold uppercase tracking-wide border-b-2 rounded-t"
            style={{ borderColor: AMD.orange, color: AMD.orange, backgroundColor: '#fff5f0' }}>
            <span className="flex items-center gap-1.5">
              <Building className="w-3.5 h-3.5" /> AdvancedMD EHR
            </span>
          </button>
          <a href="/" target="_blank" rel="noopener noreferrer"
            className="px-4 py-2 text-xs font-medium text-gray-500 hover:text-green-700 hover:bg-green-50 rounded-t border-b-2 border-transparent hover:border-green-400 transition-all">
            <span className="flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5" /> Pryzma Dashboard <ArrowUpRight className="w-3 h-3 opacity-50" />
            </span>
          </a>
          <a href="/pipeline" target="_blank" rel="noopener noreferrer"
            className="px-4 py-2 text-xs font-medium text-gray-500 hover:text-green-700 hover:bg-green-50 rounded-t border-b-2 border-transparent hover:border-green-400 transition-all">
            <span className="flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5" /> Pipeline <ArrowUpRight className="w-3 h-3 opacity-50" />
            </span>
          </a>
          <a href="/clients" target="_blank" rel="noopener noreferrer"
            className="px-4 py-2 text-xs font-medium text-gray-500 hover:text-green-700 hover:bg-green-50 rounded-t border-b-2 border-transparent hover:border-green-400 transition-all">
            <span className="flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5" /> Clients <ArrowUpRight className="w-3 h-3 opacity-50" />
            </span>
          </a>
          <a href="/rejections" target="_blank" rel="noopener noreferrer"
            className="px-4 py-2 text-xs font-medium text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-t border-b-2 border-transparent hover:border-red-400 transition-all">
            <span className="flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" /> Rejections <ArrowUpRight className="w-3 h-3 opacity-50" />
            </span>
          </a>
        </div>
      </div>

      {/* ======= Flow Visualization ======= */}
      {flowSteps.length > 0 && (
        <div className="bg-white border-b shadow-sm">
          <div className="px-4 py-3">
            <div className="flex items-center gap-1 overflow-x-auto">
              <span className="text-xs font-semibold text-gray-500 mr-2 uppercase">Data Flow:</span>
              {flowSteps.map((step, i) => (
                <AmdFlowStep key={step.id} step={step} isLast={i === flowSteps.length - 1} />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ======= Main Layout: Left Nav + Card Workspace + Response Panel ======= */}
      <div className="flex flex-1 overflow-hidden">

        {/* ======= Left Nav Pane ======= */}
        <aside
          className="flex-shrink-0 flex flex-col transition-all duration-300 overflow-hidden"
          style={{
            width: navCollapsed ? 48 : 220,
            backgroundColor: AMD.charcoal,
            color: '#fff',
          }}
        >
          {/* AMD Logo */}
          <div className="flex items-center justify-center py-3 border-b border-gray-700" style={{ minHeight: 56 }}>
            {!navCollapsed ? (
              <Image src="/advancedmd-logo.png" alt="AdvancedMD" width={140} height={28} style={{ filter: 'brightness(0) invert(1)' }} />
            ) : (
              <Building className="w-5 h-5 text-gray-400" />
            )}
          </div>

          {/* Treatment Type Dropdown */}
          {!navCollapsed && (
            <div className="px-3 py-3 border-b border-gray-700">
              <label className="block text-[10px] uppercase tracking-wider text-gray-400 mb-1">Treatment Type</label>
              <select
                value={treatmentType}
                onChange={(e) => setTreatmentType(e.target.value as TreatmentType)}
                className="w-full text-xs py-1.5 px-2 rounded bg-gray-800 text-white border border-gray-600 focus:outline-none focus:border-orange-400"
              >
                <option value="assessment">Assessment (CPD)</option>
                <option value="behavioral_health">Behavioral Health (CPD+BHD)</option>
                <option value="sud">SUD (CPD+BHD+ADD)</option>
                <option value="co_occurring">Co-Occurring (CPD+BHD+ADD)</option>
                <option value="mh_crisis">MH Crisis (CPD+MCD)</option>
                <option value="mobile_crisis">Mobile Crisis (CPD+MCD+MOB)</option>
                <option value="involuntary">Involuntary (CPD+INS)</option>
              </select>
            </div>
          )}

          {/* Nav Links */}
          <nav className="flex-1 py-2 overflow-y-auto">
            {navItems.map((item) => {
              const required = isSegmentRequired(item.seg);
              const active = activeNav === item.seg;
              return (
                <button
                  key={item.seg}
                  onClick={() => {
                    setActiveNav(item.seg);
                    if (!expandedCards.has(item.seg)) toggleCard(item.seg);
                    const el = document.getElementById(`card-${item.seg}`);
                    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2.5 text-left transition-colors"
                  style={{
                    borderLeft: active ? `3px solid ${AMD.orange}` : '3px solid transparent',
                    backgroundColor: active ? 'rgba(252,103,25,0.1)' : 'transparent',
                    opacity: required ? 1 : 0.4,
                    color: active ? AMD.orange : required ? '#e5e7eb' : '#6b7280',
                  }}
                >
                  {item.icon}
                  {!navCollapsed && (
                    <div>
                      <div className="text-xs font-medium">{item.label}</div>
                      <div className="text-[10px]" style={{ color: '#9ca3af' }}>{item.shortLabel}</div>
                    </div>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Demo Presets */}
          {!navCollapsed && (
            <div className="px-3 py-3 border-t border-gray-700">
              <label className="block text-[10px] uppercase tracking-wider text-gray-400 mb-1">Demo Presets</label>
              <select
                onChange={(e) => { if (e.target.value) loadDemoData(e.target.value); e.target.value = ''; }}
                className="w-full text-xs py-1.5 px-2 rounded bg-gray-800 text-white border border-gray-600 focus:outline-none focus:border-orange-400"
                defaultValue=""
              >
                <option value="" disabled>Load preset...</option>
                <optgroup label="Behavioral Health">
                  <option value="bh_clean">BH - Clean</option>
                  <option value="bh_errors">BH - With Errors</option>
                </optgroup>
                <optgroup label="SUD">
                  <option value="sud_clean">SUD - Clean</option>
                  <option value="sud_errors">SUD - With Errors</option>
                </optgroup>
                <optgroup label="Co-Occurring">
                  <option value="co_clean">Co-Occurring - Clean</option>
                  <option value="co_errors">Co-Occurring - Errors</option>
                </optgroup>
                <optgroup label="Assessment">
                  <option value="assessment_clean">Assessment - Clean</option>
                  <option value="assessment_errors">Assessment - Errors</option>
                </optgroup>
                <optgroup label="MH Crisis">
                  <option value="mh_crisis_clean">MH Crisis - Clean</option>
                  <option value="mh_crisis_errors">MH Crisis - Errors</option>
                </optgroup>
                <optgroup label="Mobile Crisis">
                  <option value="mobile_crisis_clean">Mobile Crisis - Clean</option>
                  <option value="mobile_crisis_errors">Mobile Crisis - Errors</option>
                </optgroup>
                <optgroup label="Involuntary">
                  <option value="involuntary_clean">Involuntary - Clean</option>
                  <option value="involuntary_errors">Involuntary - Errors</option>
                </optgroup>
              </select>
            </div>
          )}

          {/* Collapse/Expand Toggle */}
          <button
            onClick={() => setNavCollapsed(!navCollapsed)}
            className="flex items-center justify-center py-3 border-t border-gray-700 hover:bg-gray-700 transition-colors"
          >
            {navCollapsed ? <ChevronRight className="w-4 h-4 text-gray-400" /> : <ChevronLeft className="w-4 h-4 text-gray-400" />}
          </button>
        </aside>

        {/* ======= Card Workspace ======= */}
        <main className="flex-1 overflow-y-auto p-4">
          {/* Layout toggle */}
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <div className="flex gap-1 text-[10px]">
                {requiredSegments.map(seg => (
                  <span key={seg} className="px-2 py-0.5 rounded-full font-bold text-white" style={{ backgroundColor: AMD.orange }}>
                    {seg}
                  </span>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setHorizontalLayout(false)}
                className={`p-1.5 rounded ${!horizontalLayout ? 'bg-gray-300' : 'bg-gray-100 hover:bg-gray-200'}`}
                title="Vertical layout"
              >
                <LayoutList className="w-4 h-4 text-gray-600" />
              </button>
              <button
                onClick={() => setHorizontalLayout(true)}
                className={`p-1.5 rounded ${horizontalLayout ? 'bg-gray-300' : 'bg-gray-100 hover:bg-gray-200'}`}
                title="Horizontal layout"
              >
                <LayoutGrid className="w-4 h-4 text-gray-600" />
              </button>
            </div>
          </div>

          <div className={horizontalLayout ? 'flex gap-4 overflow-x-auto pb-4' : 'space-y-4'}>
            {/* ======= CPD Card ======= */}
            <div id="card-CPD" className={horizontalLayout ? 'min-w-[500px] flex-shrink-0' : ''} style={{ boxShadow: '0 1px 4px rgba(0,0,0,0.08)', borderRadius: 8, overflow: 'hidden' }}>
              <CardHeader seg="CPD" label="Patient Demographics" color="#2563eb" />
              <div
                className="bg-white overflow-hidden transition-all duration-300"
                style={{ maxHeight: expandedCards.has('CPD') ? 2000 : 0, opacity: expandedCards.has('CPD') ? 1 : 0 }}
              >
                <div className="p-4">
                  <fieldset className="mb-4">
                    <legend className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Identifiers</legend>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      <AmdInput id="facility_id" label="Facility ID" value={facilityId} onChange={() => {}} disabled />
                      <AmdInput id="transaction_id" label="Transaction ID" value={transactionId} onChange={setTransactionId} required hasError={hasError('transaction_id')} rejectedBadge={fixMode} />
                      <AmdInput id="client_id" label="Client ID" value={clientId} onChange={setClientId} required placeholder="Unique per facility" hasError={hasError('client_id')} rejectedBadge={fixMode} />
                      <AmdInput id="ssn" label="SSN" value={ssn} onChange={setSsn} placeholder="9 digits" maxLength={9} hasError={hasError('ssn')} rejectedBadge={fixMode} />
                    </div>
                  </fieldset>
                  <fieldset className="mb-4">
                    <legend className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Demographics</legend>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      <AmdInput id="last_name" label="Last Name" value={lastName} onChange={setLastName} required hasError={hasError('last_name')} rejectedBadge={fixMode} />
                      <AmdInput id="first_name" label="First Name" value={firstName} onChange={setFirstName} required hasError={hasError('first_name')} rejectedBadge={fixMode} />
                      <AmdInput id="middle_name" label="Middle Name" value={middleName} onChange={setMiddleName} />
                      <AmdInput id="date_of_birth" label="Date of Birth" value={dob} onChange={setDob} required placeholder="CCYYMMDD" maxLength={8} hasError={hasError('date_of_birth')} rejectedBadge={fixMode} />
                    </div>
                  </fieldset>
                  <fieldset className="mb-4">
                    <legend className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Location</legend>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      <AmdSelect id="county_of_residence" label="County of Residence" value={countyResidence} onChange={setCountyResidence} options={COUNTIES} required hasError={hasError('county_of_residence')} rejectedBadge={fixMode} />
                      <AmdSelect id="county_of_responsibility" label="County of Responsibility" value={countyResponsibility} onChange={setCountyResponsibility} options={COUNTIES} required hasError={hasError('county_of_responsibility')} rejectedBadge={fixMode} />
                      <AmdInput id="zip_code_of_residence" label="Zip Code" value={zipCode} onChange={setZipCode} placeholder="NNNNN" maxLength={5} hasError={hasError('zip_code_of_residence')} rejectedBadge={fixMode} />
                      <AmdInput id="assessment_screening_date" label="Assessment Date" value={assessmentDate} onChange={setAssessmentDate} placeholder="CCYYMMDD" maxLength={8} />
                    </div>
                  </fieldset>
                  <fieldset>
                    <legend className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Identity &amp; Status</legend>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      <AmdSelect id="gender_identity" label="Gender Identity" value={genderIdentity} onChange={setGenderIdentity} options={GENDER_IDENTITY} required hasError={hasError('gender_identity')} rejectedBadge={fixMode} />
                      <AmdSelect id="marital_status" label="Marital Status" value={maritalStatus} onChange={setMaritalStatus} options={MARITAL_STATUS} required />
                      <AmdSelect id="primary_race_ethnicity" label="Primary Race/Ethnicity" value={raceEthnicity} onChange={setRaceEthnicity} options={PRIMARY_RACE_ETHNICITY} required />
                      <AmdSelect id="veteran" label="Veteran" value={veteran} onChange={setVeteran} options={[{ code: 'Yes', label: 'Yes' }, { code: 'No', label: 'No' }]} required />
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mt-3">
                      <AmdSelect id="client_tx_status" label="Client Tx Status" value={clientTxStatus} onChange={setClientTxStatus} options={CLIENT_TX_STATUS} required hasError={hasError('client_tx_status')} rejectedBadge={fixMode} />
                      <AmdSelect id="competitive_employment" label="Competitive Employment" value={competitiveEmployment} onChange={setCompetitiveEmployment} options={COMPETITIVE_EMPLOYMENT} required />
                      <AmdSelect id="living_arrangement" label="Living Arrangement" value={livingArrangement} onChange={setLivingArrangement} options={LIVING_ARRANGEMENT} required />
                    </div>
                  </fieldset>
                </div>
              </div>
            </div>

            {/* ======= BHD Card ======= */}
            <div id="card-BHD" className={horizontalLayout ? 'min-w-[500px] flex-shrink-0' : ''} style={{ boxShadow: '0 1px 4px rgba(0,0,0,0.08)', borderRadius: 8, overflow: 'hidden' }}>
              <CardHeader seg="BHD" label="Behavioral Health Assessment" color="#7c3aed" />
              <div
                className="bg-white overflow-hidden transition-all duration-300"
                style={{ maxHeight: expandedCards.has('BHD') ? 4000 : 0, opacity: expandedCards.has('BHD') ? 1 : 0 }}
              >
                <div className="p-4">
                  <fieldset className="mb-4">
                    <legend className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Clinical</legend>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      <div className="col-span-2">
                        <AmdInput id="diagnosis" label="Diagnosis (ICD-10, pipe-delimited)" value={diagnosis} onChange={setDiagnosis} required placeholder="F10.20|F32.1" hasError={hasError('diagnosis')} rejectedBadge={fixMode} />
                      </div>
                      <AmdInput id="gaf_score" label="GAF Score" value={gafScore} onChange={setGafScore} placeholder="1-100" maxLength={3} />
                      <AmdSelect id="treatment_service_setting" label="Treatment Service Setting" value={treatmentServiceSetting} onChange={setTreatmentServiceSetting} options={TREATMENT_SERVICE_SETTINGS} />
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-3">
                      <AmdInput id="rendering_provider_id" label="Rendering Provider ID" value={renderingProviderId} onChange={setRenderingProviderId} placeholder="9 digits" maxLength={9} />
                    </div>
                  </fieldset>
                  <fieldset className="mb-4">
                    <legend className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Dates</legend>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                      <AmdInput id="bh_date_of_admission" label="BH Admission Date" value={bhAdmissionDate} onChange={setBhAdmissionDate} required placeholder="CCYYMMDD" maxLength={8} hasError={hasError('bh_date_of_admission')} rejectedBadge={fixMode} />
                      <AmdInput id="bh_discharge_date" label="BH Discharge Date" value={bhDischargeDate} onChange={setBhDischargeDate} placeholder="CCYYMMDD" maxLength={8} />
                      <AmdInput id="last_seen_date" label="Last Seen Date" value={lastSeenDate} onChange={setLastSeenDate} placeholder="CCYYMMDD" maxLength={8} />
                    </div>
                  </fieldset>
                  <fieldset className="mb-4">
                    <legend className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Status</legend>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      <AmdSelect id="legal_status" label="Legal Status" value={legalStatus} onChange={setLegalStatus} options={LEGAL_STATUS} />
                      <AmdSelect id="referred_from" label="Referred From" value={referredFrom} onChange={setReferredFrom} options={REFERRAL_SOURCE} />
                      <AmdSelect id="referred_to" label="Referred To" value={referredTo} onChange={setReferredTo} options={REFERRAL_SOURCE} />
                      <AmdSelect id="expected_source_of_payment" label="Expected Payment" value={expectedPayment} onChange={setExpectedPayment} options={EXPECTED_SOURCE_OF_PAYMENT} />
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-3">
                      <AmdSelect id="primary_health_insurance" label="Primary Insurance" value={primaryInsurance} onChange={setPrimaryInsurance} options={PRIMARY_HEALTH_INSURANCE} />
                      <AmdInput id="tribal_affiliation" label="Tribal Affiliation" value={tribalAffiliation} onChange={setTribalAffiliation} placeholder="Tribe name" />
                    </div>
                  </fieldset>
                  <fieldset className="mb-4">
                    <legend className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Demographics</legend>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      <AmdSelect id="tobacco_use" label="Tobacco Use" value={tobaccoUse} onChange={setTobaccoUse} options={[{ code: 'Yes', label: 'Yes' }, { code: 'No', label: 'No' }, { code: 'Some', label: 'Some' }]} />
                      <AmdSelect id="pregnant" label="Pregnant" value={pregnant} onChange={setPregnant} options={[{ code: 'Yes', label: 'Yes' }, { code: 'No', label: 'No' }, { code: 'N/A', label: 'N/A' }]} />
                      <AmdSelect id="source_of_income" label="Source of Income" value={sourceOfIncome} onChange={setSourceOfIncome} options={SOURCE_OF_INCOME} />
                      <AmdInput id="estimated_monthly_income" label="Est. Monthly Income" value={estimatedMonthlyIncome} onChange={setEstimatedMonthlyIncome} placeholder="$" />
                    </div>
                  </fieldset>

                  {/* Additional Details (collapsible) */}
                  <div className="border rounded" style={{ borderColor: '#e5e7eb' }}>
                    <button
                      onClick={() => setBhdDetailsOpen(!bhdDetailsOpen)}
                      className="w-full flex items-center justify-between px-3 py-2 bg-gray-50 hover:bg-gray-100 transition-colors text-xs font-bold text-gray-600 uppercase tracking-wide"
                    >
                      Additional Details
                      {bhdDetailsOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                    <div className="overflow-hidden transition-all duration-300" style={{ maxHeight: bhdDetailsOpen ? 2000 : 0, opacity: bhdDetailsOpen ? 1 : 0 }}>
                      <div className="p-3 space-y-3">
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                          <AmdInput id="odl_oi_number" label="ODL/OI Number" value={odlOiNumber} onChange={setOdlOiNumber} />
                          <AmdInput id="total_dependents" label="Total Dependents" value={totalDependents} onChange={setTotalDependents} maxLength={3} />
                          <AmdInput id="child_dependents" label="Child Dependents" value={childDependents} onChange={setChildDependents} maxLength={3} />
                          <AmdInput id="arrests_past_month" label="Arrests Past Month" value={arrestsPastMonth} onChange={setArrestsPastMonth} maxLength={3} />
                        </div>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                          <AmdInput id="total_arrests" label="Total Arrests" value={totalArrests} onChange={setTotalArrests} maxLength={4} />
                          <AmdInput id="total_duii_arrests" label="Total DUII Arrests" value={totalDuiiArrests} onChange={setTotalDuiiArrests} maxLength={4} />
                          <AmdSelect id="peer_delivered_services" label="Peer Delivered Services" value={peerDeliveredServices} onChange={setPeerDeliveredServices} options={YES_NO} />
                          <AmdInput id="years_of_education" label="Years of Education" value={yearsOfEducation} onChange={setYearsOfEducation} maxLength={2} />
                        </div>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                          <AmdSelect id="substance_use_reported" label="Substance Use Reported" value={substanceUseReported} onChange={setSubstanceUseReported} options={YES_NO} />
                          <AmdInput id="last_date_substance_use" label="Last Substance Use Date" value={lastDateSubstanceUse} onChange={setLastDateSubstanceUse} placeholder="CCYYMMDD" maxLength={8} />
                          <AmdInput id="service_elements" label="Service Elements" value={serviceElements} onChange={setServiceElements} placeholder="Program codes" />
                          <AmdInput id="duii_service_type" label="DUII Service Type" value={duiiServiceType} onChange={setDuiiServiceType} />
                        </div>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                          <AmdInput id="community_restoration_start" label="Community Restoration Start" value={communityRestorationStart} onChange={setCommunityRestorationStart} placeholder="CCYYMMDD" maxLength={8} />
                          <AmdInput id="community_restoration_end" label="Community Restoration End" value={communityRestorationEnd} onChange={setCommunityRestorationEnd} placeholder="CCYYMMDD" maxLength={8} />
                          <AmdInput id="treatment_type_code" label="Treatment Type Code" value={treatmentTypeCode} onChange={setTreatmentTypeCode} />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* ======= ADD Card ======= */}
            <div id="card-ADD" className={horizontalLayout ? 'min-w-[500px] flex-shrink-0' : ''} style={{ boxShadow: '0 1px 4px rgba(0,0,0,0.08)', borderRadius: 8, overflow: 'hidden' }}>
              <CardHeader seg="ADD" label="Addiction Detail" color="#ea580c" />
              <div
                className="bg-white overflow-hidden transition-all duration-300"
                style={{ maxHeight: expandedCards.has('ADD') ? 4000 : 0, opacity: expandedCards.has('ADD') ? 1 : 0 }}
              >
                <div className="p-4">
                  <fieldset className="mb-4">
                    <legend className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">
                      Substance Problems ({substanceRows.length}/7)
                    </legend>
                    {substanceRows.map((row, idx) => (
                      <div key={idx} className="grid grid-cols-2 md:grid-cols-6 gap-2 mb-2 items-end">
                        <AmdSelect id={`substance_${idx}`} label={idx === 0 ? 'Substance' : ''} value={row.substance} onChange={(v) => updateSubstanceRow(idx, 'substance', v)} options={SUBSTANCES} required={idx === 0} />
                        <AmdInput id={`age_first_use_${idx}`} label={idx === 0 ? 'Age 1st Use' : ''} value={row.ageFirstUse} onChange={(v) => updateSubstanceRow(idx, 'ageFirstUse', v)} maxLength={2} />
                        <AmdSelect id={`frequency_${idx}`} label={idx === 0 ? 'Frequency' : ''} value={row.frequency} onChange={(v) => updateSubstanceRow(idx, 'frequency', v)} options={FREQUENCY_OPTIONS} />
                        <AmdSelect id={`route_${idx}`} label={idx === 0 ? 'Route' : ''} value={row.route} onChange={(v) => updateSubstanceRow(idx, 'route', v)} options={ROUTE_OPTIONS} />
                        <AmdSelect id={`med_assisted_${idx}`} label={idx === 0 ? 'Med Assisted' : ''} value={row.medAssisted} onChange={(v) => updateSubstanceRow(idx, 'medAssisted', v)} options={YES_NO} />
                        <div>
                          {substanceRows.length > 1 && (
                            <button onClick={() => removeSubstanceRow(idx)} className="p-1.5 text-red-500 hover:bg-red-50 rounded" title="Remove">
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                    {substanceRows.length < 7 && (
                      <button
                        onClick={addSubstanceRow}
                        className="flex items-center gap-1 text-xs font-medium mt-1 px-3 py-1.5 rounded-full transition-colors"
                        style={{ color: AMD.orange, border: `1px solid ${AMD.orange}` }}
                      >
                        <Plus className="w-3 h-3" /> ADD MORE
                      </button>
                    )}
                  </fieldset>
                  <fieldset className="mb-4">
                    <legend className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Assessment</legend>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      <AmdSelect id="addiction_assessed_loc" label="Assessed LOC" value={addictionAssessedLoc} onChange={setAddictionAssessedLoc} options={LOC_LEVELS} />
                      <AmdSelect id="addiction_current_loc" label="Current LOC" value={addictionCurrentLoc} onChange={setAddictionCurrentLoc} options={LOC_LEVELS} />
                      <AmdSelect id="frequency_self_help" label="Self-Help Frequency" value={frequencySelfHelp} onChange={setFrequencySelfHelp} options={SELF_HELP_FREQUENCY} />
                      <AmdInput id="positive_tests" label="Positive Tests" value={positiveTests} onChange={setPositiveTests} maxLength={3} />
                    </div>
                  </fieldset>
                  <fieldset className="mb-4">
                    <legend className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Dates</legend>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      <AmdInput id="sud_admission_date" label="SUD Admission Date" value={sudAdmissionDate} onChange={setSudAdmissionDate} placeholder="CCYYMMDD" maxLength={8} />
                      <AmdInput id="sud_discharge_date" label="SUD Discharge Date" value={sudDischargeDate} onChange={setSudDischargeDate} placeholder="CCYYMMDD" maxLength={8} />
                      <AmdInput id="client_last_contact_sud" label="Last Contact SUD" value={clientLastContactSud} onChange={setClientLastContactSud} placeholder="CCYYMMDD" maxLength={8} />
                      <AmdInput id="duii_completion_date" label="DUII Completion Date" value={duiiCompletionDate} onChange={setDuiiCompletionDate} placeholder="CCYYMMDD" maxLength={8} />
                    </div>
                  </fieldset>
                  <fieldset>
                    <legend className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Status</legend>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      <AmdInput id="sud_treatment_status" label="SUD Treatment Status" value={sudTreatmentStatus} onChange={setSudTreatmentStatus} />
                    </div>
                  </fieldset>
                </div>
              </div>
            </div>

            {/* ======= MCD Card ======= */}
            <div id="card-MCD" className={horizontalLayout ? 'min-w-[500px] flex-shrink-0' : ''} style={{ boxShadow: '0 1px 4px rgba(0,0,0,0.08)', borderRadius: 8, overflow: 'hidden' }}>
              <CardHeader seg="MCD" label="MH Crisis Detail" color="#dc2626" />
              <div
                className="bg-white overflow-hidden transition-all duration-300"
                style={{ maxHeight: expandedCards.has('MCD') ? 2000 : 0, opacity: expandedCards.has('MCD') ? 1 : 0 }}
              >
                <div className="p-4">
                  <fieldset className="mb-4">
                    <legend className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Service</legend>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      <AmdInput id="mcd_date_of_service" label="Date of Service" value={mcdDateOfService} onChange={setMcdDateOfService} required placeholder="CCYYMMDD" maxLength={8} hasError={hasError('date_of_service')} rejectedBadge={fixMode} />
                      <AmdInput id="mcd_time_of_service" label="Time of Service" value={mcdTimeOfService} onChange={setMcdTimeOfService} required placeholder="HHMM" maxLength={4} hasError={hasError('time_of_service')} rejectedBadge={fixMode} />
                      <AmdSelect id="mcd_place_of_service" label="Place of Service" value={mcdPlaceOfService} onChange={setMcdPlaceOfService} options={PLACE_OF_SERVICE} required hasError={hasError('place_of_service')} rejectedBadge={fixMode} />
                      <AmdInput id="mcd_diagnosis" label="Diagnosis (ICD-10)" value={mcdDiagnosis} onChange={setMcdDiagnosis} placeholder="F43.0|F32.1" />
                    </div>
                  </fieldset>
                  <fieldset className="mb-4">
                    <legend className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Status</legend>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      <AmdSelect id="mcd_legal_status" label="Legal Status" value={mcdLegalStatus} onChange={setMcdLegalStatus} options={LEGAL_STATUS} />
                      <AmdSelect id="mcd_referred_from" label="Referred From" value={mcdReferredFrom} onChange={setMcdReferredFrom} options={REFERRAL_SOURCE} />
                      <AmdSelect id="mcd_referred_to" label="Referred To" value={mcdReferredTo} onChange={setMcdReferredTo} options={REFERRAL_SOURCE} />
                      <AmdSelect id="mcd_primary_insurance" label="Primary Insurance" value={mcdPrimaryInsurance} onChange={setMcdPrimaryInsurance} options={PRIMARY_HEALTH_INSURANCE} />
                    </div>
                  </fieldset>
                  <fieldset>
                    <legend className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Danger Assessment</legend>
                    <div className="grid grid-cols-2 gap-3">
                      <AmdSelect id="danger_suicide" label="Danger - Suicide" value={dangerSuicide} onChange={setDangerSuicide} options={DANGER_LEVELS} required hasError={hasError('danger_suicide')} rejectedBadge={fixMode} />
                      <AmdSelect id="danger_self_harm" label="Danger - Self Harm" value={dangerSelfHarm} onChange={setDangerSelfHarm} options={DANGER_LEVELS} required hasError={hasError('danger_self_harm')} rejectedBadge={fixMode} />
                      <AmdSelect id="danger_others" label="Danger - Others" value={dangerOthers} onChange={setDangerOthers} options={DANGER_LEVELS} required hasError={hasError('danger_others')} rejectedBadge={fixMode} />
                      <AmdSelect id="danger_property" label="Danger - Property" value={dangerProperty} onChange={setDangerProperty} options={DANGER_LEVELS} required hasError={hasError('danger_property')} rejectedBadge={fixMode} />
                    </div>
                  </fieldset>
                </div>
              </div>
            </div>

            {/* ======= MOB Card ======= */}
            <div id="card-MOB" className={horizontalLayout ? 'min-w-[500px] flex-shrink-0' : ''} style={{ boxShadow: '0 1px 4px rgba(0,0,0,0.08)', borderRadius: 8, overflow: 'hidden' }}>
              <CardHeader seg="MOB" label="Mobile Crisis" color="#0891b2" />
              <div
                className="bg-white overflow-hidden transition-all duration-300"
                style={{ maxHeight: expandedCards.has('MOB') ? 4000 : 0, opacity: expandedCards.has('MOB') ? 1 : 0 }}
              >
                <div className="p-4">
                  <fieldset className="mb-4">
                    <legend className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Caller</legend>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                      <AmdSelect id="known_idd" label="Known IDD" value={knownIdd} onChange={setKnownIdd} options={YES_NO} />
                      <AmdSelect id="caller_requesting_dispatch" label="Caller Requesting Dispatch" value={callerRequestingDispatch} onChange={setCallerRequestingDispatch} options={CALLER_TYPE} />
                      <AmdInput id="caller_specified" label="Caller Specified" value={callerSpecified} onChange={setCallerSpecified} />
                    </div>
                  </fieldset>
                  <fieldset className="mb-4">
                    <legend className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Dispatch</legend>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      <AmdSelect id="dispatch_location" label="Dispatch Location" value={dispatchLocation} onChange={setDispatchLocation} options={DISPATCH_LOCATION} />
                      <AmdInput id="response_location_zip" label="Response Location ZIP" value={responseLocationZip} onChange={setResponseLocationZip} placeholder="NNNNN" maxLength={5} />
                      <AmdInput id="responder" label="Responder" value={responder} onChange={setResponder} />
                      <AmdInput id="reason_for_dispatch" label="Reason for Dispatch" value={reasonForDispatch} onChange={setReasonForDispatch} />
                    </div>
                  </fieldset>
                  <fieldset className="mb-4">
                    <legend className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Timestamps</legend>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      <AmdInput id="date_received_call" label="Date Received Call" value={dateReceivedCall} onChange={setDateReceivedCall} placeholder="CCYYMMDD" maxLength={8} />
                      <AmdInput id="time_received_call" label="Time Received Call" value={timeReceivedCall} onChange={setTimeReceivedCall} placeholder="HHMM" maxLength={4} />
                      <AmdInput id="dispatch_date" label="Dispatch Date" value={dispatchDate} onChange={setDispatchDate} placeholder="CCYYMMDD" maxLength={8} />
                      <AmdInput id="dispatch_time" label="Dispatch Time" value={dispatchTime} onChange={setDispatchTime} placeholder="HHMM" maxLength={4} />
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-3">
                      <AmdInput id="date_arrived" label="Date Arrived" value={dateArrived} onChange={setDateArrived} placeholder="CCYYMMDD" maxLength={8} />
                      <AmdInput id="time_arrived" label="Time Arrived" value={timeArrived} onChange={setTimeArrived} placeholder="HHMM" maxLength={4} />
                      <AmdInput id="date_departure" label="Date Departure" value={dateDeparture} onChange={setDateDeparture} placeholder="CCYYMMDD" maxLength={8} />
                      <AmdInput id="time_departure" label="Time Departure" value={timeDeparture} onChange={setTimeDeparture} placeholder="HHMM" maxLength={4} />
                    </div>
                  </fieldset>
                  <fieldset className="mb-4">
                    <legend className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Assessment</legend>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                      <AmdSelect id="ert_checkin_completed" label="ERT Check-in Completed" value={ertCheckinCompleted} onChange={setErtCheckinCompleted} options={YES_NO} />
                      <AmdInput id="ert_not_completed_reason" label="ERT Not Completed Reason" value={ertNotCompletedReason} onChange={setErtNotCompletedReason} />
                      <AmdInput id="max_response_exceeded_reason" label="Max Response Exceeded Reason" value={maxResponseExceededReason} onChange={setMaxResponseExceededReason} />
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mt-3">
                      <AmdSelect id="language_need_met" label="Language Need Met" value={languageNeedMet} onChange={setLanguageNeedMet} options={YES_NO} />
                      <AmdSelect id="ems_on_scene" label="EMS on Scene" value={emsOnScene} onChange={setEmsOnScene} options={YES_NO} />
                      <AmdSelect id="law_enforcement_on_scene" label="Law Enforcement on Scene" value={lawEnforcementOnScene} onChange={setLawEnforcementOnScene} options={YES_NO} />
                    </div>
                  </fieldset>
                  <fieldset>
                    <legend className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Outcome</legend>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                      <AmdSelect id="mob_disposition" label="Disposition" value={mobDisposition} onChange={setMobDisposition} options={MOB_DISPOSITION} />
                      <AmdSelect id="custody_required" label="Custody Required" value={custodyRequired} onChange={setCustodyRequired} options={YES_NO} />
                      <AmdSelect id="enrolled_in_stabilization" label="Enrolled in Stabilization" value={enrolledInStabilization} onChange={setEnrolledInStabilization} options={YES_NO} />
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mt-3">
                      <AmdInput id="followup_72hr" label="72hr Follow-up" value={followup72hr} onChange={setFollowup72hr} />
                      <AmdSelect id="abuse_reported" label="Abuse Reported" value={abuseReported} onChange={setAbuseReported} options={YES_NO} />
                    </div>
                  </fieldset>
                </div>
              </div>
            </div>

            {/* ======= INS Card ======= */}
            <div id="card-INS" className={horizontalLayout ? 'min-w-[500px] flex-shrink-0' : ''} style={{ boxShadow: '0 1px 4px rgba(0,0,0,0.08)', borderRadius: 8, overflow: 'hidden' }}>
              <CardHeader seg="INS" label="Involuntary Service" color="#7c2d12" />
              <div
                className="bg-white overflow-hidden transition-all duration-300"
                style={{ maxHeight: expandedCards.has('INS') ? 4000 : 0, opacity: expandedCards.has('INS') ? 1 : 0 }}
              >
                <div className="p-4">
                  <fieldset className="mb-4">
                    <legend className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Petition</legend>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                      <AmdInput id="ins_service_status" label="Service Status" value={insServiceStatus} onChange={setInsServiceStatus} required hasError={hasError('service_status')} rejectedBadge={fixMode} />
                      <AmdSelect id="type_of_petition" label="Type of Petition" value={typeOfPetition} onChange={setTypeOfPetition} options={PETITION_TYPE} required hasError={hasError('type_of_petition')} rejectedBadge={fixMode} />
                      <AmdInput id="date_of_petition" label="Date of Petition" value={dateOfPetition} onChange={setDateOfPetition} required placeholder="CCYYMMDD" maxLength={8} hasError={hasError('date_of_petition')} rejectedBadge={fixMode} />
                    </div>
                  </fieldset>
                  <fieldset className="mb-4">
                    <legend className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Hearing</legend>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                      <AmdSelect id="hearing_recommended" label="Hearing Recommended" value={hearingRecommended} onChange={setHearingRecommended} options={YES_NO} required hasError={hasError('hearing_recommended')} rejectedBadge={fixMode} />
                      <AmdSelect id="reason_for_hearing" label="Reason for Hearing" value={reasonForHearing} onChange={setReasonForHearing} options={HEARING_REASON} />
                      <AmdInput id="date_of_commitment" label="Date of Commitment" value={dateOfCommitment} onChange={setDateOfCommitment} placeholder="CCYYMMDD" maxLength={8} />
                    </div>
                  </fieldset>
                  <fieldset className="mb-4">
                    <legend className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Commitment</legend>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      <AmdSelect id="basis_for_involuntary" label="Basis for Involuntary" value={basisForInvoluntary} onChange={setBasisForInvoluntary} options={BASIS_FOR_INVOLUNTARY} />
                      <AmdInput id="disposition_by_judge" label="Disposition by Judge" value={dispositionByJudge} onChange={setDispositionByJudge} />
                      <AmdSelect id="length_of_commitment" label="Length of Commitment" value={lengthOfCommitment} onChange={setLengthOfCommitment} options={COMMITMENT_LENGTH} />
                      <AmdInput id="service_setting_committed" label="Service Setting Committed" value={serviceSettingCommitted} onChange={setServiceSettingCommitted} />
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mt-3">
                      <AmdInput id="final_day_of_diversion" label="Final Day of Diversion" value={finalDayOfDiversion} onChange={setFinalDayOfDiversion} placeholder="CCYYMMDD" maxLength={8} />
                    </div>
                  </fieldset>
                  <fieldset className="mb-4">
                    <legend className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Case</legend>
                    <div className="grid grid-cols-2 gap-3">
                      <AmdInput id="civil_commitment_case_number" label="Civil Commitment Case #" value={civilCommitmentCaseNumber} onChange={setCivilCommitmentCaseNumber} />
                      <AmdInput id="county_case_number" label="County Case #" value={countyCaseNumber} onChange={setCountyCaseNumber} />
                    </div>
                  </fieldset>
                  <fieldset className="mb-4">
                    <legend className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Placement</legend>
                    <div className="grid grid-cols-2 gap-3">
                      <AmdSelect id="placement_types" label="Placement Type" value={placementTypes} onChange={setPlacementTypes} options={PLACEMENT_TYPES} />
                      <AmdSelect id="is_placement_at_osh" label="Placement at OSH" value={isPlacementAtOsh} onChange={setIsPlacementAtOsh} options={YES_NO} />
                    </div>
                  </fieldset>
                  <fieldset className="mb-4">
                    <legend className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Receiving Facility</legend>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                      <AmdInput id="receiving_facility_name" label="Name" value={receivingFacilityName} onChange={setReceivingFacilityName} />
                      <AmdInput id="receiving_facility_street" label="Street" value={receivingFacilityStreet} onChange={setReceivingFacilityStreet} />
                      <AmdInput id="receiving_facility_city" label="City" value={receivingFacilityCity} onChange={setReceivingFacilityCity} />
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mt-3">
                      <AmdInput id="receiving_facility_state" label="State" value={receivingFacilityState} onChange={setReceivingFacilityState} maxLength={2} placeholder="OR" />
                      <AmdInput id="receiving_facility_postal_code" label="Postal Code" value={receivingFacilityPostalCode} onChange={setReceivingFacilityPostalCode} maxLength={5} placeholder="NNNNN" />
                    </div>
                  </fieldset>
                  <fieldset>
                    <legend className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Transfer</legend>
                    <div className="grid grid-cols-2 gap-3">
                      <AmdInput id="transfer_authorized_by" label="Transfer Authorized By" value={transferAuthorizedBy} onChange={setTransferAuthorizedBy} />
                      <AmdInput id="date_of_authorization" label="Date of Authorization" value={dateOfAuthorization} onChange={setDateOfAuthorization} placeholder="CCYYMMDD" maxLength={8} />
                    </div>
                  </fieldset>
                </div>
              </div>
            </div>
          </div>
        </main>

        {/* ======= Response Panel (slides from right) ======= */}
        <aside
          className="flex-shrink-0 bg-white border-l shadow-lg overflow-y-auto transition-all duration-300"
          style={{
            width: responseOpen ? 380 : 0,
            opacity: responseOpen ? 1 : 0,
          }}
        >
          <div className="p-4" style={{ minWidth: 380 }}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold" style={{ color: AMD.charcoal }}>Validation Results</h3>
              <button onClick={() => setResponseOpen(false)} className="text-gray-400 hover:text-gray-600">
                <XCircle className="w-4 h-4" />
              </button>
            </div>

            {submissionResult === 'accepted' && (
              <div className="flex flex-col items-center gap-3 py-8">
                <CheckCircle2 className="w-12 h-12 text-green-400" />
                <span className="text-green-700 font-bold text-sm">Record Accepted</span>
                <span className="text-xs text-gray-500">Queued for next STATUS file generation.</span>
              </div>
            )}

            {errors.length === 0 && warnings.length === 0 && !submissionResult && (
              <div className="text-xs text-gray-500 text-center py-8">
                Submit a record to see validation results.
              </div>
            )}

            {/* Errors */}
            {errors.length > 0 && (
              <div className="space-y-2 mb-4">
                <div className="text-xs font-bold text-red-700 uppercase tracking-wide">
                  Errors ({errors.length})
                </div>
                {errors.map((e, i) => (
                  <div key={`err-${i}`} className="border border-red-200 bg-red-50 rounded p-2 text-xs">
                    <div className="flex items-start justify-between">
                      <div>
                        <span className="font-bold text-red-800">{e.segment}.{e.field_name}</span>
                        {e.value && <span className="text-red-500 ml-2">= &quot;{e.value}&quot;</span>}
                      </div>
                      <span className="bg-red-200 text-red-800 px-1.5 py-0.5 rounded text-[10px] font-bold">ERROR</span>
                    </div>
                    <p className="text-red-700 mt-1">{e.message}</p>
                    <button
                      onClick={() => scrollToField(e.field_name)}
                      className="mt-1 text-[10px] font-semibold flex items-center gap-0.5"
                      style={{ color: AMD.orange }}
                    >
                      <ArrowRight className="w-3 h-3" /> Fix this field
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Warnings */}
            {warnings.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-yellow-700 uppercase tracking-wide">
                  Warnings ({warnings.length})
                </div>
                {warnings.map((w, i) => (
                  <div key={`warn-${i}`} className="border border-yellow-200 bg-yellow-50 rounded p-2 text-xs">
                    <div className="flex items-start justify-between">
                      <div>
                        <span className="font-bold text-yellow-800">{w.segment}.{w.field_name}</span>
                        {w.value && <span className="text-yellow-600 ml-2">= &quot;{w.value}&quot;</span>}
                      </div>
                      <span className="bg-yellow-200 text-yellow-800 px-1.5 py-0.5 rounded text-[10px] font-bold">WARNING</span>
                    </div>
                    <p className="text-yellow-700 mt-1">{w.message}</p>
                  </div>
                ))}
              </div>
            )}

            {/* Force Submit */}
            {submissionResult === 'rejected' && (
              <div className="mt-4 pt-4 border-t">
                <button
                  onClick={async () => {
                    const payload = buildPayload();
                    try {
                      const res = await fetch('/api/v1/extract?skip_validation=true', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', 'X-API-Key': apiKey },
                        body: JSON.stringify(payload),
                      });
                      const data = await res.json();
                      if (data.client_profile_id) {
                        setSubmissionResult('accepted');
                        setErrors([]);
                        setFlowSteps(prev => prev.map(s => ({ ...s, status: 'success' as const, detail: 'Forced' })));
                      }
                    } catch { /* ignore */ }
                  }}
                  className="w-full py-2 text-xs font-bold uppercase tracking-wide text-white rounded-full transition-colors"
                  style={{ backgroundColor: '#d97706' }}
                >
                  OVERRIDE -- FORCE SUBMIT
                </button>
              </div>
            )}

            {/* Quick Links */}
            <div className="mt-6 pt-4 border-t">
              <h4 className="text-[10px] font-bold text-gray-500 uppercase tracking-wide mb-2">Pryzma SRE</h4>
              <div className="space-y-1">
                <a href="/" target="_blank" className="text-xs flex items-center gap-1 hover:underline" style={{ color: AMD.blue }}>
                  <ArrowUpRight className="w-3 h-3" /> Dashboard
                </a>
                <a href="/pipeline" target="_blank" className="text-xs flex items-center gap-1 hover:underline" style={{ color: AMD.blue }}>
                  <ArrowUpRight className="w-3 h-3" /> Pipeline
                </a>
                <a href="/clients" target="_blank" className="text-xs flex items-center gap-1 hover:underline" style={{ color: AMD.blue }}>
                  <ArrowUpRight className="w-3 h-3" /> Clients
                </a>
                <a href="/rejections" target="_blank" className="text-xs flex items-center gap-1 hover:underline" style={{ color: AMD.blue }}>
                  <ArrowUpRight className="w-3 h-3" /> Rejections
                </a>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

export default function AdvancedMDSimulatorPageWrapper() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-gray-500">Loading AdvancedMD Simulator...</div>}>
      <AdvancedMDSimulatorPage />
    </Suspense>
  );
}
