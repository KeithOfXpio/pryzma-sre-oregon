// Seed DBHDS validation rules into the validation_rules table
// Decomposes the hardcoded validation-engine.ts logic into DB-driven rules
// Scoped to the DBHDS agency
// Idempotent: uses ON CONFLICT (agency_id, rule_code) DO UPDATE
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

interface ValidationRuleDef {
  rule_code: string;
  rule_number: number | null;
  rule_type: 'required_field' | 'code_table' | 'format' | 'cross_field' | 'date' | 'custom';
  severity: 'FATAL' | 'WARNING' | 'INFO';
  field_name: string;
  segment: string;
  field_number: string;
  applies_to_message_types: string[] | null; // null = all
  description: string;
  error_message_template: string;
  // Type-specific:
  required?: boolean;
  code_table_name?: string;
  validation_regex?: string;
  min_length?: number;
  max_length?: number;
  condition_json?: object;
  custom_validator_key?: string;
}

// ============================================
// Required Field Rules (from REQUIRED_FIELDS)
// ============================================
const requiredFieldRules: ValidationRuleDef[] = [
  // A01 required fields
  {
    rule_code: 'PID-0201',
    rule_number: 17,
    rule_type: 'required_field',
    severity: 'FATAL',
    field_name: 'consumer_id',
    segment: 'PID',
    field_number: '2',
    applies_to_message_types: ['A01', 'A03', 'A05', 'A08'],
    description: 'Consumer ID is required for all message types',
    error_message_template: 'Consumer ID is required for {message_type} messages',
    required: true,
  },
  {
    rule_code: 'PID-0501',
    rule_number: 2,
    rule_type: 'required_field',
    severity: 'FATAL',
    field_name: 'first_name',
    segment: 'PID',
    field_number: '5.2',
    applies_to_message_types: ['A01', 'A03', 'A05', 'A08'],
    description: 'First Name is required for all message types',
    error_message_template: 'First Name is required for {message_type} messages',
    required: true,
  },
  {
    rule_code: 'PID-0502',
    rule_number: 3,
    rule_type: 'required_field',
    severity: 'FATAL',
    field_name: 'last_name',
    segment: 'PID',
    field_number: '5.1',
    applies_to_message_types: ['A01', 'A03', 'A05', 'A08'],
    description: 'Last Name is required for all message types',
    error_message_template: 'Last Name is required for {message_type} messages',
    required: true,
  },
  {
    rule_code: 'PID-0701',
    rule_number: 5,
    rule_type: 'required_field',
    severity: 'FATAL',
    field_name: 'dob',
    segment: 'PID',
    field_number: '7',
    applies_to_message_types: ['A01', 'A03'],
    description: 'Date of Birth is required for A01 and A03 messages',
    error_message_template: 'Date of Birth is required for {message_type} messages',
    required: true,
  },
  {
    rule_code: 'PID-0801',
    rule_number: 13,
    rule_type: 'required_field',
    severity: 'FATAL',
    field_name: 'gender',
    segment: 'PID',
    field_number: '8',
    applies_to_message_types: ['A01', 'A03'],
    description: 'Gender is required for A01 and A03 messages',
    error_message_template: 'Gender is required for {message_type} messages',
    required: true,
  },
  {
    rule_code: 'PV1-4401',
    rule_number: 46,
    rule_type: 'required_field',
    severity: 'FATAL',
    field_name: 'admission_date',
    segment: 'PV1',
    field_number: '44',
    applies_to_message_types: ['A01', 'A03'],
    description: 'Admission Date is required for A01 and A03 messages',
    error_message_template: 'Admission Date is required for {message_type} messages',
    required: true,
  },
  {
    rule_code: 'PV1-4501',
    rule_number: 47,
    rule_type: 'required_field',
    severity: 'FATAL',
    field_name: 'discharge_date',
    segment: 'PV1',
    field_number: '45',
    applies_to_message_types: ['A03'],
    description: 'Discharge Date is required for A03 (discharge) messages',
    error_message_template: 'Discharge Date is required for {message_type} messages',
    required: true,
  },
  {
    rule_code: 'PV1-3601',
    rule_number: 48,
    rule_type: 'required_field',
    severity: 'FATAL',
    field_name: 'discharge_status',
    segment: 'PV1',
    field_number: '36',
    applies_to_message_types: ['A03'],
    description: 'Discharge Status is required for A03 (discharge) messages',
    error_message_template: 'Discharge Status is required for {message_type} messages',
    required: true,
  },
];

// ============================================
// Code Table Rules (from CODE_TABLES)
// ============================================
const codeTableRules: ValidationRuleDef[] = [
  { rule_code: 'CT-MSH-04', rule_number: 1, rule_type: 'code_table', severity: 'FATAL', field_name: 'agency_code', segment: 'MSH', field_number: '4', applies_to_message_types: null, description: 'Agency Code must match DBHDS agency code table', error_message_template: 'Must match a value in lookup table. Invalid: "{value}"', code_table_name: 'agency' },
  { rule_code: 'CT-PID-08', rule_number: 13, rule_type: 'code_table', severity: 'FATAL', field_name: 'gender', segment: 'PID', field_number: '8', applies_to_message_types: null, description: 'Gender code must be in DBHDS gender table', error_message_template: 'Must match a value in lookup table. Invalid: "{value}"', code_table_name: 'gender' },
  { rule_code: 'CT-PID-10', rule_number: 15, rule_type: 'code_table', severity: 'FATAL', field_name: 'race', segment: 'PID', field_number: '10', applies_to_message_types: null, description: 'Race code must be in DBHDS race table', error_message_template: 'Must match a value in lookup table. Invalid: "{value}"', code_table_name: 'race' },
  { rule_code: 'CT-PID-22', rule_number: 16, rule_type: 'code_table', severity: 'FATAL', field_name: 'hispanic_origin', segment: 'PID', field_number: '22', applies_to_message_types: null, description: 'Hispanic Origin code must be in DBHDS hispanic table', error_message_template: 'Must match a value in lookup table. Invalid: "{value}"', code_table_name: 'hispanic' },
  { rule_code: 'CT-PID-27', rule_number: 19, rule_type: 'code_table', severity: 'FATAL', field_name: 'military_status', segment: 'PID', field_number: '27', applies_to_message_types: null, description: 'Military Status code must be in DBHDS military_status table', error_message_template: 'Must match a value in lookup table. Invalid: "{value}"', code_table_name: 'military_status' },
  { rule_code: 'CT-PV1-02', rule_number: 0, rule_type: 'code_table', severity: 'FATAL', field_name: 'patient_class', segment: 'PV1', field_number: '2', applies_to_message_types: null, description: 'Patient Class code must be in DBHDS patient_class table', error_message_template: 'Must match a value in lookup table. Invalid: "{value}"', code_table_name: 'patient_class' },
  { rule_code: 'CT-PV1-18', rule_number: 22, rule_type: 'code_table', severity: 'FATAL', field_name: 'referral_source', segment: 'PV1', field_number: '18', applies_to_message_types: null, description: 'Referral Source code must be in DBHDS referral_source table', error_message_template: 'Must match a value in lookup table. Invalid: "{value}"', code_table_name: 'referral_source' },
  { rule_code: 'CT-PV1-36', rule_number: 48, rule_type: 'code_table', severity: 'FATAL', field_name: 'discharge_status', segment: 'PV1', field_number: '36', applies_to_message_types: null, description: 'Discharge Status code must be in DBHDS discharge_status table', error_message_template: 'Must match a value in lookup table. Invalid: "{value}"', code_table_name: 'discharge_status' },
  { rule_code: 'CT-ZAA-01', rule_number: 20, rule_type: 'code_table', severity: 'FATAL', field_name: 'type_of_residence', segment: 'ZAA', field_number: '1', applies_to_message_types: null, description: 'Type of Residence code must be in DBHDS type_of_residence table', error_message_template: 'Must match a value in lookup table. Invalid: "{value}"', code_table_name: 'type_of_residence' },
  { rule_code: 'CT-ZAA-02', rule_number: 24, rule_type: 'code_table', severity: 'FATAL', field_name: 'school_attendance', segment: 'ZAA', field_number: '2', applies_to_message_types: null, description: 'School Attendance code must be in DBHDS school_attendance table', error_message_template: 'Must match a value in lookup table. Invalid: "{value}"', code_table_name: 'school_attendance' },
  { rule_code: 'CT-ZAA-03', rule_number: 23, rule_type: 'code_table', severity: 'FATAL', field_name: 'education', segment: 'ZAA', field_number: '3', applies_to_message_types: null, description: 'Education Level code must be in DBHDS education table', error_message_template: 'Must match a value in lookup table. Invalid: "{value}"', code_table_name: 'education' },
  { rule_code: 'CT-ZAA-04', rule_number: 25, rule_type: 'code_table', severity: 'FATAL', field_name: 'employment', segment: 'ZAA', field_number: '4', applies_to_message_types: null, description: 'Employment Status code must be in DBHDS employment table', error_message_template: 'Must match a value in lookup table. Invalid: "{value}"', code_table_name: 'employment' },
  { rule_code: 'CT-ZAA-05', rule_number: 26, rule_type: 'code_table', severity: 'FATAL', field_name: 'prior_episodes', segment: 'ZAA', field_number: '5', applies_to_message_types: null, description: 'Prior Episodes code must be in DBHDS prior_episodes table', error_message_template: 'Must match a value in lookup table. Invalid: "{value}"', code_table_name: 'prior_episodes' },
  { rule_code: 'CT-ZAA-06', rule_number: 27, rule_type: 'code_table', severity: 'FATAL', field_name: 'primary_drug', segment: 'ZAA', field_number: '6', applies_to_message_types: null, description: 'Primary Drug Type code must be in DBHDS drug_type table', error_message_template: 'Must match a value in lookup table. Invalid: "{value}"', code_table_name: 'drug_type' },
  { rule_code: 'CT-ZAA-07', rule_number: 28, rule_type: 'code_table', severity: 'FATAL', field_name: 'primary_drug_method', segment: 'ZAA', field_number: '7', applies_to_message_types: null, description: 'Primary Drug Method of Use code must be in DBHDS method_of_use table', error_message_template: 'Must match a value in lookup table. Invalid: "{value}"', code_table_name: 'method_of_use' },
  { rule_code: 'CT-ZAA-08', rule_number: 29, rule_type: 'code_table', severity: 'FATAL', field_name: 'primary_drug_frequency', segment: 'ZAA', field_number: '8', applies_to_message_types: null, description: 'Primary Drug Frequency of Use code must be in DBHDS frequency_of_use table', error_message_template: 'Must match a value in lookup table. Invalid: "{value}"', code_table_name: 'frequency_of_use' },
  { rule_code: 'CT-ZAA-09', rule_number: 30, rule_type: 'code_table', severity: 'FATAL', field_name: 'primary_drug_age_first_use', segment: 'ZAA', field_number: '9', applies_to_message_types: null, description: 'Primary Drug Age at First Use code must be in DBHDS age_first_use table', error_message_template: 'Must match a value in lookup table. Invalid: "{value}"', code_table_name: 'age_first_use' },
  { rule_code: 'CT-ZAA-10', rule_number: 31, rule_type: 'code_table', severity: 'FATAL', field_name: 'secondary_drug', segment: 'ZAA', field_number: '10', applies_to_message_types: null, description: 'Secondary Drug Type code must be in DBHDS drug_type table', error_message_template: 'Must match a value in lookup table. Invalid: "{value}"', code_table_name: 'drug_type' },
  { rule_code: 'CT-ZAA-11', rule_number: 32, rule_type: 'code_table', severity: 'FATAL', field_name: 'secondary_drug_method', segment: 'ZAA', field_number: '11', applies_to_message_types: null, description: 'Secondary Drug Method of Use code must be in DBHDS method_of_use table', error_message_template: 'Must match a value in lookup table. Invalid: "{value}"', code_table_name: 'method_of_use' },
  { rule_code: 'CT-ZAA-12', rule_number: 33, rule_type: 'code_table', severity: 'FATAL', field_name: 'secondary_drug_frequency', segment: 'ZAA', field_number: '12', applies_to_message_types: null, description: 'Secondary Drug Frequency of Use code must be in DBHDS frequency_of_use table', error_message_template: 'Must match a value in lookup table. Invalid: "{value}"', code_table_name: 'frequency_of_use' },
  { rule_code: 'CT-ZAA-13', rule_number: 34, rule_type: 'code_table', severity: 'FATAL', field_name: 'secondary_drug_age_first_use', segment: 'ZAA', field_number: '13', applies_to_message_types: null, description: 'Secondary Drug Age at First Use code must be in DBHDS age_first_use table', error_message_template: 'Must match a value in lookup table. Invalid: "{value}"', code_table_name: 'age_first_use' },
  { rule_code: 'CT-ZAA-14', rule_number: 35, rule_type: 'code_table', severity: 'FATAL', field_name: 'tertiary_drug', segment: 'ZAA', field_number: '14', applies_to_message_types: null, description: 'Tertiary Drug Type code must be in DBHDS drug_type table', error_message_template: 'Must match a value in lookup table. Invalid: "{value}"', code_table_name: 'drug_type' },
  { rule_code: 'CT-ZAA-15', rule_number: 36, rule_type: 'code_table', severity: 'FATAL', field_name: 'tertiary_drug_method', segment: 'ZAA', field_number: '15', applies_to_message_types: null, description: 'Tertiary Drug Method of Use code must be in DBHDS method_of_use table', error_message_template: 'Must match a value in lookup table. Invalid: "{value}"', code_table_name: 'method_of_use' },
  { rule_code: 'CT-ZAA-16', rule_number: 37, rule_type: 'code_table', severity: 'FATAL', field_name: 'tertiary_drug_frequency', segment: 'ZAA', field_number: '16', applies_to_message_types: null, description: 'Tertiary Drug Frequency of Use code must be in DBHDS frequency_of_use table', error_message_template: 'Must match a value in lookup table. Invalid: "{value}"', code_table_name: 'frequency_of_use' },
  { rule_code: 'CT-ZAA-17', rule_number: 38, rule_type: 'code_table', severity: 'FATAL', field_name: 'tertiary_drug_age_first_use', segment: 'ZAA', field_number: '17', applies_to_message_types: null, description: 'Tertiary Drug Age at First Use code must be in DBHDS age_first_use table', error_message_template: 'Must match a value in lookup table. Invalid: "{value}"', code_table_name: 'age_first_use' },
  { rule_code: 'CT-ZAA-19', rule_number: 40, rule_type: 'code_table', severity: 'FATAL', field_name: 'social_connectedness', segment: 'ZAA', field_number: '19', applies_to_message_types: null, description: 'Social Connectedness code must be in DBHDS social_connectedness table', error_message_template: 'Must match a value in lookup table. Invalid: "{value}"', code_table_name: 'social_connectedness' },
  { rule_code: 'CT-ZAA-20', rule_number: 41, rule_type: 'code_table', severity: 'FATAL', field_name: 'smi_sed', segment: 'ZAA', field_number: '20', applies_to_message_types: null, description: 'SMI/SED code must be in DBHDS smi_sed table', error_message_template: 'Must match a value in lookup table. Invalid: "{value}"', code_table_name: 'smi_sed' },
  { rule_code: 'CT-ZAA-21', rule_number: 42, rule_type: 'code_table', severity: 'FATAL', field_name: 'system_transaction_type', segment: 'ZAA', field_number: '21', applies_to_message_types: null, description: 'System Transaction Type code must be in DBHDS transaction_type table', error_message_template: 'Must match a value in lookup table. Invalid: "{value}"', code_table_name: 'transaction_type' },
  { rule_code: 'CT-ZAA-22', rule_number: 43, rule_type: 'code_table', severity: 'FATAL', field_name: 'client_transaction_type', segment: 'ZAA', field_number: '22', applies_to_message_types: null, description: 'Client Transaction Type code must be in DBHDS client_transaction_type table', error_message_template: 'Must match a value in lookup table. Invalid: "{value}"', code_table_name: 'client_transaction_type' },
  { rule_code: 'CT-ZAA-23', rule_number: 44, rule_type: 'code_table', severity: 'FATAL', field_name: 'discharge_client_transaction_type', segment: 'ZAA', field_number: '23', applies_to_message_types: null, description: 'Discharge Client Transaction Type code must be in DBHDS discharge_client_transaction_type table', error_message_template: 'Must match a value in lookup table. Invalid: "{value}"', code_table_name: 'discharge_client_transaction_type' },
  { rule_code: 'CT-ZAA-27', rule_number: 18, rule_type: 'code_table', severity: 'FATAL', field_name: 'pregnant', segment: 'ZAA', field_number: '27', applies_to_message_types: null, description: 'Pregnant Status code must be in DBHDS yes_no table', error_message_template: 'Must match a value in lookup table. Invalid: "{value}"', code_table_name: 'yes_no' },
  { rule_code: 'CT-ZAA-28', rule_number: 14, rule_type: 'code_table', severity: 'FATAL', field_name: 'gender_identity', segment: 'ZAA', field_number: '28', applies_to_message_types: null, description: 'Gender Identity code must be in DBHDS gender_identity table', error_message_template: 'Must match a value in lookup table. Invalid: "{value}"', code_table_name: 'gender_identity' },
  { rule_code: 'CT-IN1-15', rule_number: 21, rule_type: 'code_table', severity: 'FATAL', field_name: 'insurance_type', segment: 'IN1', field_number: '15', applies_to_message_types: null, description: 'Insurance Type code must be in DBHDS insurance_type table', error_message_template: 'Must match a value in lookup table. Invalid: "{value}"', code_table_name: 'insurance_type' },
  { rule_code: 'CT-PID-114', rule_number: 11, rule_type: 'code_table', severity: 'FATAL', field_name: 'state', segment: 'PID', field_number: '11.4', applies_to_message_types: null, description: 'State code must be a valid US state abbreviation', error_message_template: 'Must match a value in lookup table. Invalid: "{value}"', code_table_name: 'state' },
  { rule_code: 'CT-PR1-06', rule_number: 55, rule_type: 'code_table', severity: 'FATAL', field_name: 'service_modality', segment: 'PR1', field_number: '6', applies_to_message_types: null, description: 'Service Modality code must be in DBHDS service_modality table', error_message_template: 'Must match a value in lookup table. Invalid: "{value}"', code_table_name: 'service_modality' },
  { rule_code: 'CT-PR1-16', rule_number: 54, rule_type: 'code_table', severity: 'FATAL', field_name: 'modifiers', segment: 'PR1', field_number: '16', applies_to_message_types: null, description: 'Procedure Modifier code must be in DBHDS modifier table', error_message_template: 'Must match a value in lookup table. Invalid: "{value}"', code_table_name: 'modifier' },
];

// ============================================
// Format Rules
// ============================================
const formatRules: ValidationRuleDef[] = [
  // Rule #4: SSN (complex - uses custom validator)
  {
    rule_code: 'FMT-SSN',
    rule_number: 4,
    rule_type: 'custom',
    severity: 'FATAL',
    field_name: 'ssn',
    segment: 'PID',
    field_number: '19',
    applies_to_message_types: null,
    description: 'SSN must be exactly 9 digits, cannot start with 000/666/900+, cannot have 00 in positions 4-5 or 0000 in last 4, cannot be known invalid patterns',
    error_message_template: 'SSN validation failed: {detail}',
    custom_validator_key: 'ssn_complex',
  },
  // Rule #6: Medicaid Number
  {
    rule_code: 'FMT-MEDICAID-01',
    rule_number: 6,
    rule_type: 'format',
    severity: 'FATAL',
    field_name: 'medicaid_number',
    segment: 'IN1',
    field_number: '36',
    applies_to_message_types: null,
    description: 'Medicaid Number must contain only digits',
    error_message_template: 'Medicaid Number value must contain numbers only',
    validation_regex: '^\\d+$',
  },
  {
    rule_code: 'FMT-MEDICAID-02',
    rule_number: 6,
    rule_type: 'format',
    severity: 'FATAL',
    field_name: 'medicaid_number',
    segment: 'IN1',
    field_number: '36',
    applies_to_message_types: null,
    description: 'Medicaid Number must be exactly 12 digits',
    error_message_template: 'Medicaid number must be length of 12',
    min_length: 12,
    max_length: 12,
  },
  // Rule #7: Phone Number
  {
    rule_code: 'FMT-PHONE-01',
    rule_number: 7,
    rule_type: 'custom',
    severity: 'WARNING',
    field_name: 'phone',
    segment: 'PID',
    field_number: '13',
    applies_to_message_types: null,
    description: 'Phone number cannot be all 0s, all 9s, or 1234567890; must be 10 digits',
    error_message_template: 'Phone number validation failed: {detail}',
    custom_validator_key: 'phone_pattern',
  },
  // Rule #8: Email
  {
    rule_code: 'FMT-EMAIL',
    rule_number: 8,
    rule_type: 'format',
    severity: 'WARNING',
    field_name: 'email',
    segment: 'PID',
    field_number: '13.5',
    applies_to_message_types: null,
    description: 'Email must contain exactly one @ symbol',
    error_message_template: 'Require a single @ symbol to separate local and domain part',
    validation_regex: '^[^@]+@[^@]+$',
  },
  // Rule #10: City
  {
    rule_code: 'FMT-CITY',
    rule_number: 10,
    rule_type: 'format',
    severity: 'WARNING',
    field_name: 'city',
    segment: 'PID',
    field_number: '11.3',
    applies_to_message_types: null,
    description: 'City field must be text only (no digits)',
    error_message_template: 'City field needs to be text',
    validation_regex: '^[^\\d]+$',
  },
  // Rule #12: ZIP Code
  {
    rule_code: 'FMT-ZIP',
    rule_number: 12,
    rule_type: 'format',
    severity: 'WARNING',
    field_name: 'zip',
    segment: 'PID',
    field_number: '11.5',
    applies_to_message_types: null,
    description: 'ZIP code must be 5 or 9 digits',
    error_message_template: 'ZIP is optional field, if entered should be 5 or 9 digits',
    validation_regex: '^\\d{5}(\\d{4})?$',
  },
  // Rule #2: First Name format
  {
    rule_code: 'FMT-FIRSTNAME-LEN',
    rule_number: 2,
    rule_type: 'format',
    severity: 'FATAL',
    field_name: 'first_name',
    segment: 'PID',
    field_number: '5.2',
    applies_to_message_types: null,
    description: 'First Name must be 1-50 characters',
    error_message_template: 'Consumer First Name length is not between 1 and 50 characters',
    min_length: 1,
    max_length: 50,
  },
  {
    rule_code: 'FMT-FIRSTNAME-CHARS',
    rule_number: 2,
    rule_type: 'format',
    severity: 'FATAL',
    field_name: 'first_name',
    segment: 'PID',
    field_number: '5.2',
    applies_to_message_types: null,
    description: 'First Name must contain only letters, spaces, hyphens, apostrophes, and select special characters',
    error_message_template: 'Consumer First Name contains invalid characters',
    validation_regex: "^[a-zA-Z\\s\\-'`\u00ef\u00cf\u00f1\u00d1\u00e9\u00c9\u00e2\u00c2]+$",
  },
  // Rule #3: Last Name format
  {
    rule_code: 'FMT-LASTNAME-LEN',
    rule_number: 3,
    rule_type: 'format',
    severity: 'FATAL',
    field_name: 'last_name',
    segment: 'PID',
    field_number: '5.1',
    applies_to_message_types: null,
    description: 'Last Name must be 1-50 characters',
    error_message_template: 'Consumer Last Name length is not between 1 and 50 characters',
    min_length: 1,
    max_length: 50,
  },
  {
    rule_code: 'FMT-LASTNAME-CHARS',
    rule_number: 3,
    rule_type: 'format',
    severity: 'FATAL',
    field_name: 'last_name',
    segment: 'PID',
    field_number: '5.1',
    applies_to_message_types: null,
    description: 'Last Name must contain only letters, spaces, hyphens, apostrophes, and select special characters',
    error_message_template: 'Consumer Last Name contains invalid characters',
    validation_regex: "^[a-zA-Z\\s\\-'`\u00ef\u00cf\u00f1\u00d1\u00e9\u00c9\u00e2\u00c2]+$",
  },
  // Rule #17: Consumer ID format
  {
    rule_code: 'FMT-CONSUMERID-LEN',
    rule_number: 17,
    rule_type: 'format',
    severity: 'FATAL',
    field_name: 'consumer_id',
    segment: 'PID',
    field_number: '2',
    applies_to_message_types: null,
    description: 'Consumer ID must be 10 or fewer alphanumeric characters',
    error_message_template: 'Consumer ID must be 10 or less alphanumeric characters',
    max_length: 10,
  },
  {
    rule_code: 'FMT-CONSUMERID-CHARS',
    rule_number: 17,
    rule_type: 'format',
    severity: 'FATAL',
    field_name: 'consumer_id',
    segment: 'PID',
    field_number: '2',
    applies_to_message_types: null,
    description: 'Consumer ID must contain only alphanumeric characters and hyphens',
    error_message_template: 'Consumer ID must contain only alphanumeric characters',
    validation_regex: '^[a-zA-Z0-9\\-]+$',
  },
];

// ============================================
// Date Rules
// ============================================
const dateRules: ValidationRuleDef[] = [
  // Rule #5: DOB date validation
  {
    rule_code: 'DATE-DOB-VALID',
    rule_number: 5,
    rule_type: 'date',
    severity: 'FATAL',
    field_name: 'dob',
    segment: 'PID',
    field_number: '7',
    applies_to_message_types: null,
    description: 'Date of Birth must be a valid date in YYYYMMDD format',
    error_message_template: 'Date of Birth must be a valid date',
    condition_json: { check: 'valid_date', format: 'YYYYMMDD' },
  },
  {
    rule_code: 'DATE-DOB-PAST',
    rule_number: 5,
    rule_type: 'date',
    severity: 'FATAL',
    field_name: 'dob',
    segment: 'PID',
    field_number: '7',
    applies_to_message_types: null,
    description: 'Date of Birth must be less than submission date (cannot be future)',
    error_message_template: 'Date of Birth must be less than submission date',
    condition_json: { check: 'not_future', compare_to: 'recorded_date' },
  },
  // Rule #46: Admission Date
  {
    rule_code: 'DATE-ADMIT-VALID',
    rule_number: 46,
    rule_type: 'date',
    severity: 'FATAL',
    field_name: 'admission_date',
    segment: 'PV1',
    field_number: '44',
    applies_to_message_types: null,
    description: 'Admission Date must be a valid date',
    error_message_template: 'Admission Date must be a valid date',
    condition_json: { check: 'valid_date', format: 'YYYYMMDD' },
  },
  {
    rule_code: 'DATE-ADMIT-NOTFUTURE',
    rule_number: 46,
    rule_type: 'date',
    severity: 'FATAL',
    field_name: 'admission_date',
    segment: 'PV1',
    field_number: '44',
    applies_to_message_types: null,
    description: 'Admission Date must be <= Recorded Date (not future)',
    error_message_template: 'Admission Date must be <= Recorded Date (cannot be a future date)',
    condition_json: { check: 'not_future', compare_to: 'recorded_date' },
  },
  {
    rule_code: 'DATE-ADMIT-AFTERDOB',
    rule_number: 46,
    rule_type: 'date',
    severity: 'FATAL',
    field_name: 'admission_date',
    segment: 'PV1',
    field_number: '44',
    applies_to_message_types: null,
    description: 'Admission Date must be >= Date of Birth',
    error_message_template: 'Admission Date must be greater than or equal to Date of Birth',
    condition_json: { check: 'gte_field', compare_to: 'dob' },
  },
  // Rule #47: Discharge Date
  {
    rule_code: 'DATE-DISCH-VALID',
    rule_number: 47,
    rule_type: 'date',
    severity: 'FATAL',
    field_name: 'discharge_date',
    segment: 'PV1',
    field_number: '45',
    applies_to_message_types: null,
    description: 'Discharge Date must be a valid date',
    error_message_template: 'Discharge Date must be a valid date',
    condition_json: { check: 'valid_date', format: 'YYYYMMDD' },
  },
  {
    rule_code: 'DATE-DISCH-NOTFUTURE',
    rule_number: 47,
    rule_type: 'date',
    severity: 'FATAL',
    field_name: 'discharge_date',
    segment: 'PV1',
    field_number: '45',
    applies_to_message_types: null,
    description: 'Discharge Date must be <= Recorded Date (not future)',
    error_message_template: 'Discharge Date must be <= Recorded Date (cannot be a future date)',
    condition_json: { check: 'not_future', compare_to: 'recorded_date' },
  },
  {
    rule_code: 'DATE-DISCH-AFTERADMIT',
    rule_number: 47,
    rule_type: 'date',
    severity: 'FATAL',
    field_name: 'discharge_date',
    segment: 'PV1',
    field_number: '45',
    applies_to_message_types: null,
    description: 'Discharge Date must be >= Admission Date',
    error_message_template: 'Discharge Date must be >= Admission Date',
    condition_json: { check: 'gte_field', compare_to: 'admission_date' },
  },
  // Rule #50: Service Date (PR1.5)
  {
    rule_code: 'DATE-SERVICE-VALID',
    rule_number: 50,
    rule_type: 'date',
    severity: 'FATAL',
    field_name: 'service_date',
    segment: 'PR1',
    field_number: '5',
    applies_to_message_types: null,
    description: 'Service Date must be a valid date in YYYYMMDD format',
    error_message_template: 'Service Date must be a valid date in YYYYMMDD format',
    condition_json: { check: 'valid_date', format: 'YYYYMMDD' },
  },
  {
    rule_code: 'DATE-SERVICE-NOTFUTURE',
    rule_number: 50,
    rule_type: 'date',
    severity: 'FATAL',
    field_name: 'service_date',
    segment: 'PR1',
    field_number: '5',
    applies_to_message_types: null,
    description: 'Service Date cannot be a future date',
    error_message_template: 'Service Date cannot be a future date',
    condition_json: { check: 'not_future' },
  },
  {
    rule_code: 'DATE-SERVICE-AFTERDOB',
    rule_number: 50,
    rule_type: 'date',
    severity: 'FATAL',
    field_name: 'service_date',
    segment: 'PR1',
    field_number: '5',
    applies_to_message_types: null,
    description: 'Service Date must be >= Date of Birth',
    error_message_template: 'Service Date must be >= Date of Birth',
    condition_json: { check: 'gte_field', compare_to: 'dob' },
  },
  // Rule #52: Diagnosis Start Date
  {
    rule_code: 'DATE-DXSTART-VALID',
    rule_number: 52,
    rule_type: 'date',
    severity: 'FATAL',
    field_name: 'diagnosis_start_date',
    segment: 'DG1',
    field_number: '5.1',
    applies_to_message_types: null,
    description: 'Diagnosis Start Date must be a valid date in YYYYMMDD format',
    error_message_template: 'Diagnosis Start Date must be a valid date in YYYYMMDD format',
    condition_json: { check: 'valid_date', format: 'YYYYMMDD' },
  },
  {
    rule_code: 'DATE-DXSTART-NOTFUTURE',
    rule_number: 52,
    rule_type: 'date',
    severity: 'FATAL',
    field_name: 'diagnosis_start_date',
    segment: 'DG1',
    field_number: '5.1',
    applies_to_message_types: null,
    description: 'Diagnosis Start Date cannot be a future date',
    error_message_template: 'Diagnosis Start Date cannot be a future date',
    condition_json: { check: 'not_future' },
  },
  {
    rule_code: 'DATE-DXSTART-AFTERDOB',
    rule_number: 52,
    rule_type: 'date',
    severity: 'FATAL',
    field_name: 'diagnosis_start_date',
    segment: 'DG1',
    field_number: '5.1',
    applies_to_message_types: null,
    description: 'Diagnosis Start Date must be >= Date of Birth',
    error_message_template: 'Diagnosis Start Date must be >= Date of Birth',
    condition_json: { check: 'gte_field', compare_to: 'dob' },
  },
  // Rule #53: Diagnosis End Date
  {
    rule_code: 'DATE-DXEND-VALID',
    rule_number: 53,
    rule_type: 'date',
    severity: 'FATAL',
    field_name: 'diagnosis_end_date',
    segment: 'DG1',
    field_number: '5.2',
    applies_to_message_types: null,
    description: 'Diagnosis End Date must be a valid date in YYYYMMDD format',
    error_message_template: 'Diagnosis End Date must be a valid date in YYYYMMDD format',
    condition_json: { check: 'valid_date', format: 'YYYYMMDD' },
  },
  {
    rule_code: 'DATE-DXEND-NOTFUTURE',
    rule_number: 53,
    rule_type: 'date',
    severity: 'FATAL',
    field_name: 'diagnosis_end_date',
    segment: 'DG1',
    field_number: '5.2',
    applies_to_message_types: null,
    description: 'Diagnosis End Date cannot be a future date',
    error_message_template: 'Diagnosis End Date cannot be a future date',
    condition_json: { check: 'not_future' },
  },
  {
    rule_code: 'DATE-DXEND-AFTERSTART',
    rule_number: 53,
    rule_type: 'date',
    severity: 'FATAL',
    field_name: 'diagnosis_end_date',
    segment: 'DG1',
    field_number: '5.2',
    applies_to_message_types: null,
    description: 'Diagnosis End Date must be >= Diagnosis Start Date',
    error_message_template: 'Diagnosis End Date must be >= Diagnosis Start Date',
    condition_json: { check: 'gte_field', compare_to: 'diagnosis_start_date' },
  },
];

// ============================================
// Cross-Field Rules
// ============================================
const crossFieldRules: ValidationRuleDef[] = [
  // Discharge date/status pairing
  {
    rule_code: 'CROSS-DISCH-DATE-STATUS',
    rule_number: 47,
    rule_type: 'cross_field',
    severity: 'FATAL',
    field_name: 'discharge_date',
    segment: 'PV1',
    field_number: '45',
    applies_to_message_types: null,
    description: 'Discharge Date is required when Discharge Status is provided',
    error_message_template: 'Discharge Date is required when Discharge Status is provided',
    condition_json: { when: { field: 'discharge_status', is: 'not_empty' }, then: { field: 'discharge_date', must_be: 'not_empty' } },
  },
  {
    rule_code: 'CROSS-DISCH-STATUS-DATE',
    rule_number: 48,
    rule_type: 'cross_field',
    severity: 'FATAL',
    field_name: 'discharge_status',
    segment: 'PV1',
    field_number: '36',
    applies_to_message_types: null,
    description: 'Discharge Status is required when Discharge Date is provided',
    error_message_template: 'Discharge Status is required when Discharge Date is provided',
    condition_json: { when: { field: 'discharge_date', is: 'not_empty' }, then: { field: 'discharge_status', must_be: 'not_empty' } },
  },
  // Rule #18: Pregnant / Gender cross-validation (complex - uses custom)
  {
    rule_code: 'CROSS-PREGNANT-GENDER',
    rule_number: 18,
    rule_type: 'custom',
    severity: 'FATAL',
    field_name: 'pregnant',
    segment: 'ZAA',
    field_number: '27',
    applies_to_message_types: null,
    description: 'If pregnant=01A, gender must=02A. If gender=01A, pregnant must=96A.',
    error_message_template: 'Pregnant/Gender cross-validation failed',
    custom_validator_key: 'pregnant_gender',
  },
  // Rule #41: SMI/SED age cross-validation (complex - uses custom)
  {
    rule_code: 'CROSS-SMISED-AGE',
    rule_number: 41,
    rule_type: 'custom',
    severity: 'WARNING',
    field_name: 'smi_sed',
    segment: 'ZAA',
    field_number: '20',
    applies_to_message_types: null,
    description: 'SED/At Risk (02A/03A) requires age<18, SMI (01A) requires age>=18, At Risk (03A) requires age<8',
    error_message_template: 'SMI/SED age cross-validation failed',
    custom_validator_key: 'smi_sed_age',
  },
  // Rule #43: Client Transaction Type MHI age
  {
    rule_code: 'CROSS-MHI-AGE',
    rule_number: 43,
    rule_type: 'cross_field',
    severity: 'WARNING',
    field_name: 'client_transaction_type',
    segment: 'ZAA',
    field_number: '22',
    applies_to_message_types: null,
    description: 'If Client Transaction Type = MHI, consumer age must be < 19',
    error_message_template: "If ClientTranType = 'MHI' consumer's age must be less than 19",
    condition_json: { when: { field: 'client_transaction_type', equals: 'MHI' }, then: { check: 'age_lt', age: 19, dob_field: 'dob' } },
  },
  // Rule #23: Education age cross-validation
  {
    rule_code: 'CROSS-EDUCATION-AGE',
    rule_number: 23,
    rule_type: 'cross_field',
    severity: 'WARNING',
    field_name: 'education',
    segment: 'ZAA',
    field_number: '3',
    applies_to_message_types: null,
    description: 'Higher education codes (12D-19A) require consumer age >= 17',
    error_message_template: 'Education Level {value} requires consumer to be at least 17 years old',
    condition_json: { when: { field: 'education', in: ['12D', '13A', '14A', '15A', '16A', '17A', '18A', '19A'] }, then: { check: 'age_gte', age: 17, dob_field: 'dob' } },
  },
];

// ============================================
// Custom (Complex) Rules - logic stays in TypeScript
// ============================================
const customRules: ValidationRuleDef[] = [
  // Drug cascade rules (Rules #27-38)
  {
    rule_code: 'CUSTOM-DRUG-PRIMARY-CASCADE',
    rule_number: 28,
    rule_type: 'custom',
    severity: 'WARNING',
    field_name: 'primary_drug',
    segment: 'ZAA',
    field_number: '6-9',
    applies_to_message_types: null,
    description: 'If primary drug is None/Unknown/Not Collected (01A/97A/98A), method/frequency/age must be N/A/Unknown/Not Collected (96A/97A/98A), and secondary must also be None/Unknown/Not Collected',
    error_message_template: 'Primary drug cascade validation failed',
    custom_validator_key: 'drug_cascade_primary',
  },
  {
    rule_code: 'CUSTOM-DRUG-SECONDARY-CASCADE',
    rule_number: 32,
    rule_type: 'custom',
    severity: 'WARNING',
    field_name: 'secondary_drug',
    segment: 'ZAA',
    field_number: '10-13',
    applies_to_message_types: null,
    description: 'If secondary drug is None/Unknown/Not Collected, method/frequency/age must be N/A, and tertiary must also be None/Unknown/Not Collected',
    error_message_template: 'Secondary drug cascade validation failed',
    custom_validator_key: 'drug_cascade_secondary',
  },
  {
    rule_code: 'CUSTOM-DRUG-TERTIARY-CASCADE',
    rule_number: 36,
    rule_type: 'custom',
    severity: 'WARNING',
    field_name: 'tertiary_drug',
    segment: 'ZAA',
    field_number: '14-17',
    applies_to_message_types: null,
    description: 'If tertiary drug is None/Unknown/Not Collected, method/frequency/age must be N/A',
    error_message_template: 'Tertiary drug cascade validation failed',
    custom_validator_key: 'drug_cascade_tertiary',
  },
  // Rule #39: Arrests
  {
    rule_code: 'CUSTOM-ARRESTS',
    rule_number: 39,
    rule_type: 'custom',
    severity: 'WARNING',
    field_name: 'arrests_prior_30_days',
    segment: 'ZAA',
    field_number: '18',
    applies_to_message_types: null,
    description: 'Arrests value must be 0-31 inclusive, or 97A, 98A',
    error_message_template: 'Number of Arrests value must be between 00 and 31 inclusive or 97A, 98A',
    custom_validator_key: 'arrests_range',
  },
  // Rule #45: First Available Appointment
  {
    rule_code: 'CUSTOM-FIRSTAPPT',
    rule_number: 45,
    rule_type: 'custom',
    severity: 'FATAL',
    field_name: 'first_available_appointment',
    segment: 'ZAA',
    field_number: '24',
    applies_to_message_types: null,
    description: 'First Available Appointment Date must be >= Assessment Date',
    error_message_template: 'First Available Appointment Date must be >= Assessment Date',
    custom_validator_key: 'first_appt_after_assessment',
  },
  // Rule #56: Assessment Date validation (12 fields)
  {
    rule_code: 'CUSTOM-ASSESSMENT-DATES',
    rule_number: 56,
    rule_type: 'custom',
    severity: 'FATAL',
    field_name: 'assessment_date_*',
    segment: 'ZAA',
    field_number: '29-40',
    applies_to_message_types: null,
    description: 'Assessment dates (12 fields) must be valid dates in YYYYMMDD format and not future dates',
    error_message_template: 'Assessment Date {index} validation failed',
    custom_validator_key: 'assessment_dates',
  },
  // Rule #58: Assessment Action/Value validation (12 fields)
  {
    rule_code: 'CUSTOM-ASSESSMENT-ACTIONS',
    rule_number: 58,
    rule_type: 'custom',
    severity: 'FATAL',
    field_name: 'assessment_action_*',
    segment: 'ZAA',
    field_number: '29-40',
    applies_to_message_types: null,
    description: 'Assessment Actions must be A/C/D; value required for A/C; value empty for D',
    error_message_template: 'Assessment Action {index} validation failed',
    custom_validator_key: 'assessment_actions',
  },
];

// ============================================
// Main seeding function
// ============================================
async function seedDbhdsValidationRules() {
  // Look up DBHDS agency ID
  const agencyResult = await pool.query(
    'SELECT id FROM state_agencies WHERE code = $1',
    ['DBHDS']
  );
  const agencyId = agencyResult.rows[0]?.id;

  if (!agencyId) {
    console.error('DBHDS agency not found. Run seed-agencies.ts first.');
    process.exit(1);
  }

  const allRules = [
    ...requiredFieldRules,
    ...codeTableRules,
    ...formatRules,
    ...dateRules,
    ...crossFieldRules,
    ...customRules,
  ];

  let upserted = 0;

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
        $6, $7, $8, $9,
        $10, $11,
        $12, $13, $14, $15, $16,
        $17, $18,
        TRUE, '1.8', 'CSB Data Business Rules V1.7.xlsx'
      )
      ON CONFLICT (agency_id, rule_code) DO UPDATE SET
        rule_number = EXCLUDED.rule_number,
        rule_type = EXCLUDED.rule_type,
        severity = EXCLUDED.severity,
        field_name = EXCLUDED.field_name,
        segment = EXCLUDED.segment,
        field_number = EXCLUDED.field_number,
        applies_to_message_types = EXCLUDED.applies_to_message_types,
        description = EXCLUDED.description,
        error_message_template = EXCLUDED.error_message_template,
        required = EXCLUDED.required,
        code_table_name = EXCLUDED.code_table_name,
        validation_regex = EXCLUDED.validation_regex,
        min_length = EXCLUDED.min_length,
        max_length = EXCLUDED.max_length,
        condition_json = EXCLUDED.condition_json,
        custom_validator_key = EXCLUDED.custom_validator_key,
        version = '1.8',
        active = TRUE,
        updated_at = NOW()
    `, [
      agencyId,
      rule.rule_code,
      rule.rule_number,
      rule.rule_type,
      rule.severity,
      rule.field_name,
      rule.segment,
      rule.field_number,
      rule.applies_to_message_types,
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

    upserted++;
  }

  // Print summary by type
  const byType: Record<string, number> = {};
  for (const rule of allRules) {
    byType[rule.rule_type] = (byType[rule.rule_type] || 0) + 1;
  }

  console.log('\nDBHDS Validation Rules seeded:');
  for (const [type, count] of Object.entries(byType)) {
    console.log(`  ${type}: ${count} rules`);
  }
  console.log(`  TOTAL: ${upserted} rules`);

  await pool.end();
}

seedDbhdsValidationRules().catch(err => {
  console.error('Error seeding DBHDS validation rules:', err);
  process.exit(1);
});
