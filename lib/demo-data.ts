// Demo data for Pryzma SRE Demo Page
// Contains sample patient with intentional errors to showcase validation

export interface DemoPatient {
  consumer_id: string;
  first_name: string;
  last_name: string;
  middle_name: string;
  date_of_birth: string;
  gender_code: string;
  race_code: string;
  hispanic_origin_code: string;
  military_status: string;
  ssn: string;
  street_address: string;
  city: string;
  state: string;
  zip_code: string;
  county_fips: string;
  phone: string;
  visit_number: string;
  patient_class: string;
  referral_source_code: string;
  admission_date: string;
  discharge_date: string | null;
  discharge_status: string | null;
  message_type: string;
  // ZAA fields
  type_of_residence: string;
  school_attendance: string;
  education_level: string;
  employment_status: string;
  prior_episodes: string;
  drug_type_primary: string;
  method_primary: string;
  frequency_primary: string;
  age_first_use_primary: string;
  smi_sed_status: string;
  system_transaction_type: string;
}

export interface DemoError {
  field: string;
  displayName: string;
  segment: string;
  ruleId: string;
  currentValue: string;
  error: string;
  severity: 'FATAL' | 'WARNING';
  aiSuggestion: string;
  fixedValue: string;
  validValues?: string[];
}

// Sample patient with 3 intentional errors for demo
export const demoPatient: DemoPatient = {
  consumer_id: 'DEMO-001',
  first_name: 'Jane',
  last_name: 'Smith',
  middle_name: 'Marie',
  date_of_birth: '1985-03-15',
  gender_code: 'X',           // ERROR: Invalid - should be M/F/U
  race_code: '05',            // Valid: White
  hispanic_origin_code: '2',  // Valid: Not Hispanic
  military_status: '1',       // Valid: Never served
  ssn: '12345',               // ERROR: Only 5 digits, needs 9
  street_address: '123 Main Street',
  city: 'Fairfax',
  state: 'VA',
  zip_code: '22030',
  county_fips: '51059',       // Fairfax County
  phone: '703-555-1234',
  visit_number: 'V2025-0001',
  patient_class: 'O',         // Outpatient
  referral_source_code: '1',  // Self-referral
  admission_date: '2025-01-15',
  discharge_date: null,
  discharge_status: null,
  message_type: 'A01',        // Admission
  // ZAA fields
  type_of_residence: '01',    // Private residence
  school_attendance: '01',    // Not enrolled
  education_level: '12',      // High school graduate
  employment_status: '99',    // ERROR: Invalid code
  prior_episodes: '00',       // No prior episodes
  drug_type_primary: '01',    // None
  method_primary: '01',       // Oral
  frequency_primary: '01',    // No use
  age_first_use_primary: '00',
  smi_sed_status: '1',        // SMI
  system_transaction_type: 'A',
};

// The 3 errors that will be caught
export const demoErrors: DemoError[] = [
  {
    field: 'gender_code',
    displayName: 'Gender',
    segment: 'PID',
    ruleId: 'PID-0801',
    currentValue: 'X',
    error: 'Invalid gender code "X"',
    severity: 'FATAL',
    aiSuggestion: 'Use M (Male), F (Female), or U (Unknown). Based on the name "Jane", suggesting F.',
    fixedValue: 'F',
    validValues: ['M', 'F', 'U'],
  },
  {
    field: 'ssn',
    displayName: 'SSN',
    segment: 'PID',
    ruleId: 'PID-1901',
    currentValue: '12345',
    error: 'SSN must be exactly 9 digits',
    severity: 'WARNING',
    aiSuggestion: 'Complete the full 9-digit SSN, or leave blank if not available.',
    fixedValue: '',
    validValues: [],
  },
  {
    field: 'employment_status',
    displayName: 'Employment Status',
    segment: 'ZAA',
    ruleId: 'ZAA-0401',
    currentValue: '99',
    error: 'Invalid employment status code "99"',
    severity: 'FATAL',
    aiSuggestion: 'Use valid DBHDS code: 01=Full-time, 02=Part-time, 03=Unemployed, 04=Not in labor force, 05=Student',
    fixedValue: '04',
    validValues: ['01', '02', '03', '04', '05', '06', '07'],
  },
];

// The fixed patient data (after applying corrections)
export const demoPatientFixed: DemoPatient = {
  ...demoPatient,
  gender_code: 'F',
  ssn: '',
  employment_status: '04',
};

// Sample HL7 message (what gets generated after fixes)
export const sampleHL7Message = `MSH|^~\\&|NEXTGEN|FAIRFAX-CSB|DBHDS|VADBHDS|20250115120000||ADT^A01^ADT_A01|MSG20250115001|P|2.8|||AL|NE||ASCII
EVN|A01|20250115120000|||PRYZMA^SRE^AUTOMATED
PID|1||DEMO-001^^^FAIRFAX-CSB^MR||Smith^Jane^Marie||19850315|F||05|123 Main Street^^Fairfax^VA^22030^USA^H||^PRN^PH^^1^703^5551234||||||||2
PV1|1|O|^^^FAIRFAX-CSB||||||||||||||||V2025-0001|||||||||||||||||||||||||20250115
ZAA|1|01|01|12|04|00|01|01|01|00||||||||||||1|A|`;

// Stats for the automation section
export const demoStats = {
  last30Days: {
    totalRecords: 1247,
    validRecords: 1238,
    rejectedRecords: 9,
    firstPassRate: 99.2,
  },
  rulesActive: 73,
  scheduledRuns: ['07:00', '10:00', '13:00', '16:00', '19:00'],
  avgProcessingTime: '2.3 seconds',
};

// Pipeline step descriptions for animation
export const pipelineSteps = [
  {
    id: 'extract',
    name: 'EXTRACT',
    description: 'Pull from NextGen EHR',
    details: [
      'Connecting to database...',
      'Querying patients table...',
      'Joining visit data...',
      'Joining ZAA behavioral health data...',
      'Extracted 1 record',
    ],
    duration: 800,
  },
  {
    id: 'validate',
    name: 'VALIDATE',
    description: 'Apply DBHDS Rules',
    details: [
      'Loading 73 validation rules...',
      'Checking required fields...',
      'Validating PID segment...',
      'Validating PV1 segment...',
      'Validating ZAA segment...',
      '3 ERRORS FOUND',
    ],
    duration: 1200,
  },
  {
    id: 'transform',
    name: 'TRANSFORM',
    description: 'Map to HL7 v2.8',
    details: [
      'Building MSH header...',
      'Mapping PID fields...',
      'Mapping PV1 fields...',
      'Mapping ZAA fields...',
      'Transform complete',
    ],
    duration: 600,
  },
  {
    id: 'load',
    name: 'LOAD',
    description: 'Generate Output',
    details: [
      'Generating HL7 message...',
      'Writing to batch file...',
      'Ready for submission',
    ],
    duration: 400,
  },
];
