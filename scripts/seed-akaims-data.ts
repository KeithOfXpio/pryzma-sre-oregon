// Seed AKAIMS (Alaska Automated Information Management System) code tables and validation rules
// Based on the AKAIMS Minimal Data Set Guide (2018) and Clinical File Upload Vendor Submission Guide
// Scoped to the AKAIMS agency
// Idempotent: uses ON CONFLICT DO UPDATE / DO NOTHING
import { Pool } from 'pg';

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error('DATABASE_URL environment variable is required');
  process.exit(1);
}

const pool = new Pool({
  connectionString: DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
});

// ============================================
// AKAIMS Code Tables
// These map the AKAIMS field picklists from the Minimal Data Set Guide
// ============================================
interface CodeTableDef {
  table_name: string;
  description: string;
  values: { code: string; description: string }[];
}

const codeTables: CodeTableDef[] = [
  // ---- Client Profile Fields ----
  {
    table_name: 'gender',
    description: 'Gender (Client Profile)',
    values: [
      { code: '1', description: 'Male' },
      { code: '2', description: 'Female' },
      { code: '3', description: 'Transgender Male to Female' },
      { code: '4', description: 'Transgender Female to Male' },
      { code: '5', description: 'Other' },
      { code: '-9', description: 'Unknown/Not Reported' },
    ],
  },
  {
    table_name: 'race',
    description: 'Race (Client Profile)',
    values: [
      { code: '1', description: 'Alaska Native/American Indian' },
      { code: '2', description: 'Asian' },
      { code: '3', description: 'Black or African American' },
      { code: '4', description: 'Native Hawaiian or Other Pacific Islander' },
      { code: '5', description: 'White' },
      { code: '13', description: 'Two or More Races' },
      { code: '-9', description: 'Unknown/Not Reported' },
    ],
  },
  {
    table_name: 'ethnicity',
    description: 'Hispanic/Latino Origin (Client Profile)',
    values: [
      { code: '1', description: 'Puerto Rican' },
      { code: '2', description: 'Mexican' },
      { code: '3', description: 'Cuban' },
      { code: '4', description: 'Other Specific Hispanic/Latino' },
      { code: '5', description: 'Not of Hispanic/Latino Origin' },
      { code: '-9', description: 'Unknown/Not Reported' },
    ],
  },
  {
    table_name: 'marital_status',
    description: 'Marital Status (Client Profile)',
    values: [
      { code: '1', description: 'Never Married' },
      { code: '2', description: 'Now Married' },
      { code: '3', description: 'Separated' },
      { code: '4', description: 'Divorced' },
      { code: '5', description: 'Widowed' },
      { code: '-9', description: 'Unknown/Not Reported' },
    ],
  },
  {
    table_name: 'education',
    description: 'Education Level (Client Profile)',
    values: [
      { code: '0', description: 'Less than one year of school/No school' },
      { code: '1', description: 'Grade 1' },
      { code: '2', description: 'Grade 2' },
      { code: '3', description: 'Grade 3' },
      { code: '4', description: 'Grade 4' },
      { code: '5', description: 'Grade 5' },
      { code: '6', description: 'Grade 6' },
      { code: '7', description: 'Grade 7' },
      { code: '8', description: 'Grade 8' },
      { code: '9', description: 'Grade 9' },
      { code: '10', description: 'Grade 10' },
      { code: '11', description: 'Grade 11' },
      { code: '12', description: 'Grade 12 / High School Diploma / GED' },
      { code: '13', description: '1 Year College' },
      { code: '14', description: '2 Years College / Associates Degree' },
      { code: '15', description: '3 Years College' },
      { code: '16', description: '4 Years College / Bachelors Degree' },
      { code: '17', description: 'Some Graduate School' },
      { code: '18', description: 'Masters Degree or above' },
      { code: '-9', description: 'Unknown/Not Reported' },
    ],
  },
  {
    table_name: 'employment',
    description: 'Employment Status (Client Profile)',
    values: [
      { code: '1', description: 'Full-time (35+ hrs/week)' },
      { code: '2', description: 'Part-time (less than 35 hrs/week)' },
      { code: '3', description: 'Unemployed - Looking for Work' },
      { code: '4', description: 'Unemployed - Not Looking for Work' },
      { code: '5', description: 'Not in Labor Force - Retired' },
      { code: '6', description: 'Not in Labor Force - Disabled' },
      { code: '7', description: 'Not in Labor Force - Student' },
      { code: '8', description: 'Not in Labor Force - Homemaker' },
      { code: '9', description: 'Not in Labor Force - Inmate' },
      { code: '-9', description: 'Unknown/Not Reported' },
    ],
  },
  {
    table_name: 'living_arrangement',
    description: 'Living Arrangement (Client Profile)',
    values: [
      { code: '1', description: 'Homeless' },
      { code: '2', description: 'Dependent Living' },
      { code: '3', description: 'Independent Living' },
      { code: '-9', description: 'Unknown/Not Reported' },
    ],
  },
  {
    table_name: 'veteran_status',
    description: 'Veteran Status (Client Profile)',
    values: [
      { code: '1', description: 'Yes' },
      { code: '2', description: 'No' },
      { code: '-9', description: 'Unknown/Not Reported' },
    ],
  },
  {
    table_name: 'pregnant',
    description: 'Pregnant at Admission (Client Profile)',
    values: [
      { code: '1', description: 'Yes' },
      { code: '2', description: 'No' },
      { code: '-9', description: 'Unknown/Not Reported' },
    ],
  },

  // ---- Admission / Intake Fields ----
  {
    table_name: 'referral_source',
    description: 'Referral Source (Admission)',
    values: [
      { code: '1', description: 'Individual (Self)' },
      { code: '2', description: 'Alcohol/Drug Abuse Provider' },
      { code: '3', description: 'Other Health Care Provider' },
      { code: '4', description: 'School (Education)' },
      { code: '5', description: 'Employer/EAP' },
      { code: '6', description: 'Other Community Referral' },
      { code: '7', description: 'Court/Criminal Justice' },
      { code: '-9', description: 'Unknown/Not Reported' },
    ],
  },
  {
    table_name: 'payment_source_primary',
    description: 'Primary Payment Source (Admission)',
    values: [
      { code: '1', description: 'Self-Pay' },
      { code: '2', description: 'Private Insurance' },
      { code: '3', description: 'Medicare' },
      { code: '4', description: 'Medicaid' },
      { code: '5', description: 'Other Government Payments' },
      { code: '6', description: 'No Charge' },
      { code: '7', description: 'Other' },
      { code: '-9', description: 'Unknown/Not Reported' },
    ],
  },
  {
    table_name: 'service_type',
    description: 'Type of Service Setting (Admission)',
    values: [
      { code: '1', description: 'Detox - Hospital Inpatient' },
      { code: '2', description: 'Detox - Free Standing Residential' },
      { code: '3', description: 'Rehab/Residential - Hospital' },
      { code: '4', description: 'Rehab/Residential - Short Term (30 days or less)' },
      { code: '5', description: 'Rehab/Residential - Long Term (more than 30 days)' },
      { code: '6', description: 'Ambulatory - Intensive Outpatient' },
      { code: '7', description: 'Ambulatory - Non-Intensive Outpatient' },
      { code: '8', description: 'Ambulatory - Detoxification' },
      { code: '-9', description: 'Unknown/Not Reported' },
    ],
  },
  {
    table_name: 'service_category',
    description: 'Service Category (Program Enrollment)',
    values: [
      { code: 'MH', description: 'Mental Health' },
      { code: 'SA', description: 'Substance Abuse' },
      { code: 'MHSA', description: 'Co-Occurring Mental Health and Substance Abuse' },
      { code: 'DD', description: 'Developmental Disabilities' },
      { code: 'ES', description: 'Emergency Services' },
      { code: 'OTH', description: 'Other' },
    ],
  },

  // ---- Substance Use Fields ----
  {
    table_name: 'substance',
    description: 'Substance Type (Primary/Secondary/Tertiary)',
    values: [
      { code: '1', description: 'None' },
      { code: '2', description: 'Alcohol' },
      { code: '3', description: 'Cocaine/Crack' },
      { code: '4', description: 'Marijuana/Hashish' },
      { code: '5', description: 'Heroin' },
      { code: '6', description: 'Non-Prescription Methadone' },
      { code: '7', description: 'Other Opiates and Synthetics' },
      { code: '8', description: 'PCP' },
      { code: '9', description: 'Hallucinogens' },
      { code: '10', description: 'Methamphetamine/Speed' },
      { code: '11', description: 'Other Amphetamines' },
      { code: '12', description: 'Other Stimulants' },
      { code: '13', description: 'Benzodiazepines' },
      { code: '14', description: 'Other Tranquilizers' },
      { code: '15', description: 'Barbiturates' },
      { code: '16', description: 'Other Sedatives or Hypnotics' },
      { code: '17', description: 'Inhalants' },
      { code: '18', description: 'Over-the-Counter Medications' },
      { code: '19', description: 'Other' },
      { code: '-9', description: 'Unknown/Not Reported' },
    ],
  },
  {
    table_name: 'route_of_administration',
    description: 'Route of Administration (Substance)',
    values: [
      { code: '1', description: 'Oral' },
      { code: '2', description: 'Smoking' },
      { code: '3', description: 'Inhalation' },
      { code: '4', description: 'Injection (IV)' },
      { code: '5', description: 'Injection (Intramuscular)' },
      { code: '6', description: 'Injection (Subcutaneous)' },
      { code: '20', description: 'Other' },
      { code: '-9', description: 'Unknown/Not Reported' },
    ],
  },
  {
    table_name: 'frequency_of_use',
    description: 'Frequency of Use (Substance)',
    values: [
      { code: '1', description: 'No Use in Past Month' },
      { code: '2', description: 'Some Use (1-3 times in past month)' },
      { code: '3', description: '1-2 Times per Week' },
      { code: '4', description: '3-6 Times per Week' },
      { code: '5', description: 'Daily' },
      { code: '-9', description: 'Unknown/Not Reported' },
    ],
  },
  {
    table_name: 'age_at_first_use',
    description: 'Age at First Use (Substance)',
    values: [
      { code: '1', description: '11 and under' },
      { code: '2', description: '12 to 14' },
      { code: '3', description: '15 to 17' },
      { code: '4', description: '18 to 20' },
      { code: '5', description: '21 to 24' },
      { code: '6', description: '25 to 29' },
      { code: '7', description: '30 to 34' },
      { code: '8', description: '35 to 39' },
      { code: '9', description: '40 to 44' },
      { code: '10', description: '45 to 49' },
      { code: '11', description: '50 to 54' },
      { code: '12', description: '55 to 64' },
      { code: '13', description: '65 and older' },
      { code: '-9', description: 'Unknown/Not Reported' },
    ],
  },

  // ---- Discharge Fields ----
  {
    table_name: 'discharge_reason',
    description: 'Reason for Discharge (Discharge)',
    values: [
      { code: '1', description: 'Treatment Completed' },
      { code: '2', description: 'Dropped Out / Left Against Staff Advice' },
      { code: '3', description: 'Terminated by Facility' },
      { code: '4', description: 'Transferred to Another Treatment Program' },
      { code: '5', description: 'Incarcerated' },
      { code: '6', description: 'Death' },
      { code: '7', description: 'Other' },
      { code: '-9', description: 'Unknown/Not Reported' },
    ],
  },

  // ---- Diagnosis ----
  {
    table_name: 'diagnosis_type',
    description: 'Diagnosis Type (DSM-5 / ICD-10)',
    values: [
      { code: 'P', description: 'Primary Diagnosis' },
      { code: 'S', description: 'Secondary Diagnosis' },
      { code: 'T', description: 'Tertiary Diagnosis' },
    ],
  },

  // ---- Criminal Justice ----
  {
    table_name: 'criminal_justice_referral',
    description: 'Criminal Justice Referral (Admission)',
    values: [
      { code: '1', description: 'State/Federal Court' },
      { code: '2', description: 'Formal Adjudication Process' },
      { code: '3', description: 'Probation/Parole' },
      { code: '4', description: 'Other Recognized Legal Entity' },
      { code: '5', description: 'Diversionary Program' },
      { code: '6', description: 'Prison' },
      { code: '7', description: 'DUI/DWI' },
      { code: '8', description: 'Other' },
      { code: '-9', description: 'Not Applicable / No Criminal Justice Referral' },
    ],
  },

  // ---- Encounter-level ----
  {
    table_name: 'encounter_type',
    description: 'Encounter/Service Type',
    values: [
      { code: 'ASSES', description: 'Assessment' },
      { code: 'IND', description: 'Individual Therapy' },
      { code: 'GRP', description: 'Group Therapy' },
      { code: 'FAM', description: 'Family Therapy' },
      { code: 'CM', description: 'Case Management' },
      { code: 'MED', description: 'Medication Management' },
      { code: 'CRISIS', description: 'Crisis Intervention' },
      { code: 'PEER', description: 'Peer Support' },
      { code: 'RES', description: 'Residential Service' },
      { code: 'OTH', description: 'Other' },
    ],
  },

  // ---- Mental Health (SMI/SED equivalent) ----
  {
    table_name: 'mental_health_designation',
    description: 'Mental Health Designation',
    values: [
      { code: 'SMI', description: 'Serious Mental Illness (Adult 18+)' },
      { code: 'SED', description: 'Serious Emotional Disturbance (Youth under 18)' },
      { code: 'NONE', description: 'No SMI/SED Designation' },
      { code: '-9', description: 'Unknown/Not Reported' },
    ],
  },

  // ---- Yes/No universal ----
  {
    table_name: 'yes_no',
    description: 'Yes/No Fields',
    values: [
      { code: '1', description: 'Yes' },
      { code: '2', description: 'No' },
      { code: '-9', description: 'Unknown/Not Reported' },
    ],
  },

  // ---- Alaska-specific: Region/Borough ----
  {
    table_name: 'alaska_region',
    description: 'Alaska Regions/Boroughs',
    values: [
      { code: 'ANC', description: 'Anchorage Municipality' },
      { code: 'FBX', description: 'Fairbanks North Star Borough' },
      { code: 'JNU', description: 'City and Borough of Juneau' },
      { code: 'MAT', description: 'Matanuska-Susitna Borough' },
      { code: 'KPB', description: 'Kenai Peninsula Borough' },
      { code: 'KTN', description: 'Ketchikan Gateway Borough' },
      { code: 'KOD', description: 'Kodiak Island Borough' },
      { code: 'SIT', description: 'City and Borough of Sitka' },
      { code: 'BET', description: 'Bethel Census Area' },
      { code: 'NOM', description: 'Nome Census Area' },
      { code: 'BAR', description: 'North Slope Borough' },
      { code: 'DIL', description: 'Dillingham Census Area' },
      { code: 'VAL', description: 'Valdez-Cordova Census Area' },
      { code: 'OTH', description: 'Other / Rural' },
    ],
  },
];

// ============================================
// AKAIMS Validation Rules
// Based on AKAIMS Clinical File Upload and Minimal Data Set requirements
// ============================================
interface ValidationRuleDef {
  rule_code: string;
  rule_number: number | null;
  rule_type: 'required_field' | 'code_table' | 'format' | 'cross_field' | 'date' | 'custom';
  severity: 'FATAL' | 'WARNING' | 'INFO';
  field_name: string;
  description: string;
  error_message_template: string;
  required?: boolean;
  code_table_name?: string;
  validation_regex?: string;
  min_length?: number;
  max_length?: number;
  condition_json?: object;
  custom_validator_key?: string;
}

// Required fields for AKAIMS clinical file upload
const requiredFieldRules: ValidationRuleDef[] = [
  // Client Profile required fields
  {
    rule_code: 'AK-REQ-CLIENT-ID',
    rule_number: 1,
    rule_type: 'required_field',
    severity: 'FATAL',
    field_name: 'client_id',
    description: 'Client ID is required for all records',
    error_message_template: 'Client ID is required',
    required: true,
  },
  {
    rule_code: 'AK-REQ-FIRST-NAME',
    rule_number: 2,
    rule_type: 'required_field',
    severity: 'FATAL',
    field_name: 'first_name',
    description: 'First Name is required',
    error_message_template: 'Client First Name is required',
    required: true,
  },
  {
    rule_code: 'AK-REQ-LAST-NAME',
    rule_number: 3,
    rule_type: 'required_field',
    severity: 'FATAL',
    field_name: 'last_name',
    description: 'Last Name is required',
    error_message_template: 'Client Last Name is required',
    required: true,
  },
  {
    rule_code: 'AK-REQ-DOB',
    rule_number: 4,
    rule_type: 'required_field',
    severity: 'FATAL',
    field_name: 'date_of_birth',
    description: 'Date of Birth is required',
    error_message_template: 'Client Date of Birth is required',
    required: true,
  },
  {
    rule_code: 'AK-REQ-GENDER',
    rule_number: 5,
    rule_type: 'required_field',
    severity: 'FATAL',
    field_name: 'gender',
    description: 'Gender is required',
    error_message_template: 'Client Gender is required',
    required: true,
  },
  {
    rule_code: 'AK-REQ-SSN',
    rule_number: 6,
    rule_type: 'required_field',
    severity: 'WARNING',
    field_name: 'ssn',
    description: 'SSN is strongly encouraged but not fatal if missing',
    error_message_template: 'Client SSN is missing - strongly recommended',
    required: true,
  },
  // Admission required fields
  {
    rule_code: 'AK-REQ-ADMISSION-DATE',
    rule_number: 10,
    rule_type: 'required_field',
    severity: 'FATAL',
    field_name: 'admission_date',
    description: 'Admission Date is required for admission records',
    error_message_template: 'Admission Date is required',
    required: true,
  },
  {
    rule_code: 'AK-REQ-SERVICE-TYPE',
    rule_number: 11,
    rule_type: 'required_field',
    severity: 'FATAL',
    field_name: 'service_type',
    description: 'Type of service setting is required at admission',
    error_message_template: 'Type of Service Setting is required at admission',
    required: true,
  },
  {
    rule_code: 'AK-REQ-PRIMARY-SUBSTANCE',
    rule_number: 12,
    rule_type: 'required_field',
    severity: 'FATAL',
    field_name: 'substance_primary',
    description: 'Primary substance is required for SA admissions',
    error_message_template: 'Primary Substance is required for substance abuse admissions',
    required: true,
  },
  {
    rule_code: 'AK-REQ-REFERRAL-SOURCE',
    rule_number: 13,
    rule_type: 'required_field',
    severity: 'FATAL',
    field_name: 'referral_source',
    description: 'Referral Source is required at admission',
    error_message_template: 'Referral Source is required at admission',
    required: true,
  },
  // Discharge required fields
  {
    rule_code: 'AK-REQ-DISCHARGE-DATE',
    rule_number: 20,
    rule_type: 'required_field',
    severity: 'FATAL',
    field_name: 'discharge_date',
    description: 'Discharge Date is required for discharge records',
    error_message_template: 'Discharge Date is required',
    required: true,
  },
  {
    rule_code: 'AK-REQ-DISCHARGE-REASON',
    rule_number: 21,
    rule_type: 'required_field',
    severity: 'FATAL',
    field_name: 'discharge_reason',
    description: 'Reason for Discharge is required',
    error_message_template: 'Reason for Discharge is required',
    required: true,
  },
];

// Code table validation rules
const codeTableRules: ValidationRuleDef[] = [
  { rule_code: 'AK-CT-GENDER', rule_number: null, rule_type: 'code_table', severity: 'FATAL', field_name: 'gender', description: 'Gender must be a valid AKAIMS code', error_message_template: 'Invalid gender code: "{value}"', code_table_name: 'gender' },
  { rule_code: 'AK-CT-RACE', rule_number: null, rule_type: 'code_table', severity: 'FATAL', field_name: 'race', description: 'Race must be a valid AKAIMS code', error_message_template: 'Invalid race code: "{value}"', code_table_name: 'race' },
  { rule_code: 'AK-CT-ETHNICITY', rule_number: null, rule_type: 'code_table', severity: 'FATAL', field_name: 'ethnicity', description: 'Ethnicity must be a valid AKAIMS code', error_message_template: 'Invalid ethnicity code: "{value}"', code_table_name: 'ethnicity' },
  { rule_code: 'AK-CT-MARITAL', rule_number: null, rule_type: 'code_table', severity: 'FATAL', field_name: 'marital_status', description: 'Marital Status must be a valid AKAIMS code', error_message_template: 'Invalid marital status code: "{value}"', code_table_name: 'marital_status' },
  { rule_code: 'AK-CT-EDUCATION', rule_number: null, rule_type: 'code_table', severity: 'FATAL', field_name: 'education', description: 'Education must be a valid AKAIMS code', error_message_template: 'Invalid education code: "{value}"', code_table_name: 'education' },
  { rule_code: 'AK-CT-EMPLOYMENT', rule_number: null, rule_type: 'code_table', severity: 'FATAL', field_name: 'employment', description: 'Employment must be a valid AKAIMS code', error_message_template: 'Invalid employment code: "{value}"', code_table_name: 'employment' },
  { rule_code: 'AK-CT-LIVING', rule_number: null, rule_type: 'code_table', severity: 'FATAL', field_name: 'living_arrangement', description: 'Living Arrangement must be a valid AKAIMS code', error_message_template: 'Invalid living arrangement code: "{value}"', code_table_name: 'living_arrangement' },
  { rule_code: 'AK-CT-VETERAN', rule_number: null, rule_type: 'code_table', severity: 'FATAL', field_name: 'veteran_status', description: 'Veteran Status must be a valid AKAIMS code', error_message_template: 'Invalid veteran status code: "{value}"', code_table_name: 'veteran_status' },
  { rule_code: 'AK-CT-PREGNANT', rule_number: null, rule_type: 'code_table', severity: 'FATAL', field_name: 'pregnant', description: 'Pregnant must be a valid AKAIMS code', error_message_template: 'Invalid pregnant code: "{value}"', code_table_name: 'pregnant' },
  { rule_code: 'AK-CT-REFERRAL', rule_number: null, rule_type: 'code_table', severity: 'FATAL', field_name: 'referral_source', description: 'Referral Source must be a valid AKAIMS code', error_message_template: 'Invalid referral source code: "{value}"', code_table_name: 'referral_source' },
  { rule_code: 'AK-CT-PAYMENT', rule_number: null, rule_type: 'code_table', severity: 'FATAL', field_name: 'payment_source_primary', description: 'Primary Payment Source must be a valid AKAIMS code', error_message_template: 'Invalid payment source code: "{value}"', code_table_name: 'payment_source_primary' },
  { rule_code: 'AK-CT-SERVICE-TYPE', rule_number: null, rule_type: 'code_table', severity: 'FATAL', field_name: 'service_type', description: 'Service Type must be a valid AKAIMS code', error_message_template: 'Invalid service type code: "{value}"', code_table_name: 'service_type' },
  { rule_code: 'AK-CT-SUBST-PRIMARY', rule_number: null, rule_type: 'code_table', severity: 'FATAL', field_name: 'substance_primary', description: 'Primary Substance must be a valid AKAIMS code', error_message_template: 'Invalid primary substance code: "{value}"', code_table_name: 'substance' },
  { rule_code: 'AK-CT-SUBST-SECONDARY', rule_number: null, rule_type: 'code_table', severity: 'WARNING', field_name: 'substance_secondary', description: 'Secondary Substance must be a valid AKAIMS code', error_message_template: 'Invalid secondary substance code: "{value}"', code_table_name: 'substance' },
  { rule_code: 'AK-CT-SUBST-TERTIARY', rule_number: null, rule_type: 'code_table', severity: 'WARNING', field_name: 'substance_tertiary', description: 'Tertiary Substance must be a valid AKAIMS code', error_message_template: 'Invalid tertiary substance code: "{value}"', code_table_name: 'substance' },
  { rule_code: 'AK-CT-ROUTE-PRIMARY', rule_number: null, rule_type: 'code_table', severity: 'FATAL', field_name: 'route_primary', description: 'Primary Route of Administration must be a valid code', error_message_template: 'Invalid primary route code: "{value}"', code_table_name: 'route_of_administration' },
  { rule_code: 'AK-CT-FREQ-PRIMARY', rule_number: null, rule_type: 'code_table', severity: 'FATAL', field_name: 'frequency_primary', description: 'Primary Frequency of Use must be a valid code', error_message_template: 'Invalid primary frequency code: "{value}"', code_table_name: 'frequency_of_use' },
  { rule_code: 'AK-CT-AGE-PRIMARY', rule_number: null, rule_type: 'code_table', severity: 'FATAL', field_name: 'age_first_use_primary', description: 'Primary Age at First Use must be a valid code', error_message_template: 'Invalid primary age at first use code: "{value}"', code_table_name: 'age_at_first_use' },
  { rule_code: 'AK-CT-DISCHARGE', rule_number: null, rule_type: 'code_table', severity: 'FATAL', field_name: 'discharge_reason', description: 'Discharge Reason must be a valid AKAIMS code', error_message_template: 'Invalid discharge reason code: "{value}"', code_table_name: 'discharge_reason' },
  { rule_code: 'AK-CT-CJ-REFERRAL', rule_number: null, rule_type: 'code_table', severity: 'WARNING', field_name: 'criminal_justice_referral', description: 'Criminal Justice Referral must be a valid AKAIMS code', error_message_template: 'Invalid criminal justice referral code: "{value}"', code_table_name: 'criminal_justice_referral' },
  { rule_code: 'AK-CT-MH-DESIGNATION', rule_number: null, rule_type: 'code_table', severity: 'WARNING', field_name: 'mental_health_designation', description: 'Mental Health Designation must be a valid AKAIMS code', error_message_template: 'Invalid mental health designation code: "{value}"', code_table_name: 'mental_health_designation' },
];

// Format validation rules
const formatRules: ValidationRuleDef[] = [
  {
    rule_code: 'AK-FMT-SSN',
    rule_number: null,
    rule_type: 'format',
    severity: 'WARNING',
    field_name: 'ssn',
    description: 'SSN must be 9 digits if provided',
    error_message_template: 'SSN must be exactly 9 digits',
    validation_regex: '^\\d{9}$',
  },
  {
    rule_code: 'AK-FMT-CLIENT-ID',
    rule_number: null,
    rule_type: 'format',
    severity: 'FATAL',
    field_name: 'client_id',
    description: 'Client ID must be alphanumeric, max 20 characters',
    error_message_template: 'Client ID must be alphanumeric, max 20 characters',
    validation_regex: '^[a-zA-Z0-9\\-]+$',
    max_length: 20,
  },
  {
    rule_code: 'AK-FMT-FIRST-NAME-LEN',
    rule_number: null,
    rule_type: 'format',
    severity: 'FATAL',
    field_name: 'first_name',
    description: 'First Name must be 1-50 characters',
    error_message_template: 'First Name must be between 1 and 50 characters',
    min_length: 1,
    max_length: 50,
  },
  {
    rule_code: 'AK-FMT-LAST-NAME-LEN',
    rule_number: null,
    rule_type: 'format',
    severity: 'FATAL',
    field_name: 'last_name',
    description: 'Last Name must be 1-50 characters',
    error_message_template: 'Last Name must be between 1 and 50 characters',
    min_length: 1,
    max_length: 50,
  },
  {
    rule_code: 'AK-FMT-PHONE',
    rule_number: null,
    rule_type: 'format',
    severity: 'WARNING',
    field_name: 'phone',
    description: 'Phone number must be 10 digits if provided',
    error_message_template: 'Phone number must be 10 digits',
    validation_regex: '^\\d{10}$',
  },
  {
    rule_code: 'AK-FMT-ZIP',
    rule_number: null,
    rule_type: 'format',
    severity: 'WARNING',
    field_name: 'zip',
    description: 'ZIP code must be 5 or 9 digits if provided',
    error_message_template: 'ZIP code must be 5 or 9 digits',
    validation_regex: '^\\d{5}(\\d{4})?$',
  },
  {
    rule_code: 'AK-FMT-MEDICAID',
    rule_number: null,
    rule_type: 'format',
    severity: 'WARNING',
    field_name: 'medicaid_id',
    description: 'Medicaid ID must be alphanumeric if provided',
    error_message_template: 'Medicaid ID must be alphanumeric',
    validation_regex: '^[a-zA-Z0-9]+$',
  },
];

// Date validation rules
const dateRules: ValidationRuleDef[] = [
  {
    rule_code: 'AK-DATE-DOB-VALID',
    rule_number: null,
    rule_type: 'date',
    severity: 'FATAL',
    field_name: 'date_of_birth',
    description: 'Date of Birth must be a valid date',
    error_message_template: 'Date of Birth must be a valid date',
    condition_json: { check: 'valid_date', format: 'MM/DD/YYYY' },
  },
  {
    rule_code: 'AK-DATE-DOB-PAST',
    rule_number: null,
    rule_type: 'date',
    severity: 'FATAL',
    field_name: 'date_of_birth',
    description: 'Date of Birth cannot be in the future',
    error_message_template: 'Date of Birth cannot be a future date',
    condition_json: { check: 'not_future' },
  },
  {
    rule_code: 'AK-DATE-ADMIT-VALID',
    rule_number: null,
    rule_type: 'date',
    severity: 'FATAL',
    field_name: 'admission_date',
    description: 'Admission Date must be a valid date',
    error_message_template: 'Admission Date must be a valid date',
    condition_json: { check: 'valid_date', format: 'MM/DD/YYYY' },
  },
  {
    rule_code: 'AK-DATE-ADMIT-NOTFUTURE',
    rule_number: null,
    rule_type: 'date',
    severity: 'FATAL',
    field_name: 'admission_date',
    description: 'Admission Date cannot be in the future',
    error_message_template: 'Admission Date cannot be a future date',
    condition_json: { check: 'not_future' },
  },
  {
    rule_code: 'AK-DATE-ADMIT-AFTERDOB',
    rule_number: null,
    rule_type: 'date',
    severity: 'FATAL',
    field_name: 'admission_date',
    description: 'Admission Date must be after Date of Birth',
    error_message_template: 'Admission Date must be after Date of Birth',
    condition_json: { check: 'gte_field', compare_to: 'date_of_birth' },
  },
  {
    rule_code: 'AK-DATE-DISCH-VALID',
    rule_number: null,
    rule_type: 'date',
    severity: 'FATAL',
    field_name: 'discharge_date',
    description: 'Discharge Date must be a valid date',
    error_message_template: 'Discharge Date must be a valid date',
    condition_json: { check: 'valid_date', format: 'MM/DD/YYYY' },
  },
  {
    rule_code: 'AK-DATE-DISCH-NOTFUTURE',
    rule_number: null,
    rule_type: 'date',
    severity: 'FATAL',
    field_name: 'discharge_date',
    description: 'Discharge Date cannot be in the future',
    error_message_template: 'Discharge Date cannot be a future date',
    condition_json: { check: 'not_future' },
  },
  {
    rule_code: 'AK-DATE-DISCH-AFTERADMIT',
    rule_number: null,
    rule_type: 'date',
    severity: 'FATAL',
    field_name: 'discharge_date',
    description: 'Discharge Date must be on or after Admission Date',
    error_message_template: 'Discharge Date must be on or after Admission Date',
    condition_json: { check: 'gte_field', compare_to: 'admission_date' },
  },
  {
    rule_code: 'AK-DATE-SERVICE-VALID',
    rule_number: null,
    rule_type: 'date',
    severity: 'FATAL',
    field_name: 'service_date',
    description: 'Service/Encounter Date must be a valid date',
    error_message_template: 'Service Date must be a valid date',
    condition_json: { check: 'valid_date', format: 'MM/DD/YYYY' },
  },
  {
    rule_code: 'AK-DATE-SERVICE-NOTFUTURE',
    rule_number: null,
    rule_type: 'date',
    severity: 'FATAL',
    field_name: 'service_date',
    description: 'Service/Encounter Date cannot be in the future',
    error_message_template: 'Service Date cannot be a future date',
    condition_json: { check: 'not_future' },
  },
];

// Cross-field validation rules
const crossFieldRules: ValidationRuleDef[] = [
  {
    rule_code: 'AK-CROSS-DISCH-DATE-REASON',
    rule_number: null,
    rule_type: 'cross_field',
    severity: 'FATAL',
    field_name: 'discharge_date',
    description: 'Discharge Date required when Discharge Reason is provided',
    error_message_template: 'Discharge Date is required when Discharge Reason is provided',
    condition_json: { when: { field: 'discharge_reason', is: 'not_empty' }, then: { field: 'discharge_date', must_be: 'not_empty' } },
  },
  {
    rule_code: 'AK-CROSS-DISCH-REASON-DATE',
    rule_number: null,
    rule_type: 'cross_field',
    severity: 'FATAL',
    field_name: 'discharge_reason',
    description: 'Discharge Reason required when Discharge Date is provided',
    error_message_template: 'Discharge Reason is required when Discharge Date is provided',
    condition_json: { when: { field: 'discharge_date', is: 'not_empty' }, then: { field: 'discharge_reason', must_be: 'not_empty' } },
  },
  {
    rule_code: 'AK-CROSS-PREGNANT-GENDER',
    rule_number: null,
    rule_type: 'cross_field',
    severity: 'FATAL',
    field_name: 'pregnant',
    description: 'Pregnant=Yes requires gender to be Female',
    error_message_template: 'Pregnant cannot be Yes unless gender is Female',
    condition_json: { when: { field: 'pregnant', equals: '1' }, then: { field: 'gender', must_equal: '2' } },
  },
  {
    rule_code: 'AK-CROSS-SUBSTANCE-CASCADE',
    rule_number: null,
    rule_type: 'custom',
    severity: 'WARNING',
    field_name: 'substance_secondary',
    description: 'Secondary substance requires primary; tertiary requires secondary',
    error_message_template: 'Substance hierarchy validation failed',
    custom_validator_key: 'akaims_substance_cascade',
  },
  {
    rule_code: 'AK-CROSS-ROUTE-SUBSTANCE',
    rule_number: null,
    rule_type: 'cross_field',
    severity: 'WARNING',
    field_name: 'route_primary',
    description: 'Route of Administration required when substance is not None',
    error_message_template: 'Route of Administration is required when a substance is reported',
    condition_json: { when: { field: 'substance_primary', not_in: ['1', '-9'] }, then: { field: 'route_primary', must_be: 'not_empty' } },
  },
  {
    rule_code: 'AK-CROSS-FREQ-SUBSTANCE',
    rule_number: null,
    rule_type: 'cross_field',
    severity: 'WARNING',
    field_name: 'frequency_primary',
    description: 'Frequency of Use required when substance is not None',
    error_message_template: 'Frequency of Use is required when a substance is reported',
    condition_json: { when: { field: 'substance_primary', not_in: ['1', '-9'] }, then: { field: 'frequency_primary', must_be: 'not_empty' } },
  },
  {
    rule_code: 'AK-CROSS-MH-AGE',
    rule_number: null,
    rule_type: 'cross_field',
    severity: 'WARNING',
    field_name: 'mental_health_designation',
    description: 'SED requires age under 18; SMI requires age 18+',
    error_message_template: 'Mental health designation does not match client age',
    condition_json: {
      rules: [
        { when: { field: 'mental_health_designation', equals: 'SED' }, then: { check: 'age_lt', age: 18, dob_field: 'date_of_birth' } },
        { when: { field: 'mental_health_designation', equals: 'SMI' }, then: { check: 'age_gte', age: 18, dob_field: 'date_of_birth' } },
      ],
    },
  },
];

// ============================================
// Main seeding function
// ============================================
async function seedAkaimsData() {
  // Look up AKAIMS agency ID
  const agencyResult = await pool.query(
    'SELECT id FROM state_agencies WHERE code = $1',
    ['AKAIMS']
  );
  const agencyId = agencyResult.rows[0]?.id;

  if (!agencyId) {
    console.error('AKAIMS agency not found. Run seed-agencies.ts first.');
    process.exit(1);
  }

  console.log(`AKAIMS agency found (id=${agencyId}). Seeding code tables and validation rules...\n`);

  // ---- Seed Code Tables ----
  let tablesUpserted = 0;
  let valuesUpserted = 0;

  for (const table of codeTables) {
    // Upsert the code table record
    const tableResult = await pool.query(`
      INSERT INTO agency_code_tables (agency_id, table_name, hl7_segment, hl7_field, description, version, status)
      VALUES ($1, $2, NULL, NULL, $3, '2018', 'active')
      ON CONFLICT ON CONSTRAINT agency_code_tables_pkey DO NOTHING
      RETURNING id
    `, [agencyId, table.table_name, table.description]);

    let codeTableId: number;
    if (tableResult.rows.length > 0) {
      codeTableId = tableResult.rows[0].id;
    } else {
      // Already exists — find it
      const existingTable = await pool.query(
        'SELECT id FROM agency_code_tables WHERE agency_id = $1 AND table_name = $2',
        [agencyId, table.table_name]
      );
      if (existingTable.rows.length > 0) {
        codeTableId = existingTable.rows[0].id;
        // Update metadata
        await pool.query(`
          UPDATE agency_code_tables SET
            description = $1, version = '2018', status = 'active', updated_at = NOW()
          WHERE id = $2
        `, [table.description, codeTableId]);
      } else {
        console.error(`  Failed to find or create code table: ${table.table_name}`);
        continue;
      }
    }
    tablesUpserted++;

    // Upsert each code value
    for (let i = 0; i < table.values.length; i++) {
      const val = table.values[i];
      await pool.query(`
        INSERT INTO agency_code_values (code_table_id, code, description, display_text, sort_order, active)
        VALUES ($1, $2, $3, $4, $5, TRUE)
        ON CONFLICT (code_table_id, code) DO UPDATE SET
          description = EXCLUDED.description,
          display_text = EXCLUDED.display_text,
          sort_order = EXCLUDED.sort_order,
          active = TRUE
      `, [codeTableId, val.code, val.description, val.description, i + 1]);
      valuesUpserted++;
    }

    console.log(`  ${table.table_name}: ${table.values.length} values`);
  }

  console.log(`\nAKAIMS Code Tables: ${tablesUpserted} tables, ${valuesUpserted} values\n`);

  // ---- Seed Validation Rules ----
  const allRules = [
    ...requiredFieldRules,
    ...codeTableRules,
    ...formatRules,
    ...dateRules,
    ...crossFieldRules,
  ];

  let rulesUpserted = 0;

  for (const rule of allRules) {
    await pool.query(`
      INSERT INTO validation_rules (
        agency_id, rule_code, rule_number, rule_type, severity,
        field_name, segment, field_number, applies_to_message_types,
        description, error_message_template,
        required, code_table_name, validation_regex, min_length, max_length,
        condition_json, custom_validator_key,
        active, version, source_document
      ) VALUES (
        $1, $2, $3, $4, $5,
        $6, NULL, NULL, NULL,
        $7, $8,
        $9, $10, $11, $12, $13,
        $14, $15,
        TRUE, '2018', 'AKAIMS Minimal Data Set Guide 2018'
      )
      ON CONFLICT (agency_id, rule_code) DO UPDATE SET
        rule_number = EXCLUDED.rule_number,
        rule_type = EXCLUDED.rule_type,
        severity = EXCLUDED.severity,
        field_name = EXCLUDED.field_name,
        description = EXCLUDED.description,
        error_message_template = EXCLUDED.error_message_template,
        required = EXCLUDED.required,
        code_table_name = EXCLUDED.code_table_name,
        validation_regex = EXCLUDED.validation_regex,
        min_length = EXCLUDED.min_length,
        max_length = EXCLUDED.max_length,
        condition_json = EXCLUDED.condition_json,
        custom_validator_key = EXCLUDED.custom_validator_key,
        version = '2018',
        active = TRUE,
        updated_at = NOW()
    `, [
      agencyId,
      rule.rule_code,
      rule.rule_number,
      rule.rule_type,
      rule.severity,
      rule.field_name,
      rule.description,
      rule.error_message_template,
      rule.required ?? null,
      rule.code_table_name ?? null,
      rule.validation_regex ?? null,
      rule.min_length ?? null,
      rule.max_length ?? null,
      rule.condition_json ? JSON.stringify(rule.condition_json) : null,
      rule.custom_validator_key ?? null,
    ]);

    rulesUpserted++;
  }

  // Print summary by type
  const byType: Record<string, number> = {};
  for (const rule of allRules) {
    byType[rule.rule_type] = (byType[rule.rule_type] || 0) + 1;
  }

  console.log('AKAIMS Validation Rules seeded:');
  for (const [type, count] of Object.entries(byType)) {
    console.log(`  ${type}: ${count} rules`);
  }
  console.log(`  TOTAL: ${rulesUpserted} rules`);

  await pool.end();
}

seedAkaimsData().catch(err => {
  console.error('Error seeding AKAIMS data:', err);
  process.exit(1);
});
