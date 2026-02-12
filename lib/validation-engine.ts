// DBHDS Pre-Validation Engine
// Validates records BEFORE submission to catch errors early
// Implements rules from: CSB Data Business Rules V2.1.xlsx
// Reference: /docs/DBHDS_BUSINESS_RULES_V2.1.txt
//
// V2.1 Changes (January 2026):
//   - Added ZBB Segment (Preadmission Screening) - 16 fields
//   - Added Rule #70: Patient Class validation (WARNING)
//   - Added Rule #71: Diagnosis Type validation (FATAL)
//   - Removed Rule #54: Modifier validation (no longer required)

import {
  genderOptions,
  raceOptions,
  hispanicOptions,
  militaryStatusOptions,
  patientClassOptions,
  referralSourceOptions,
  dischargeStatusOptions,
  typeOfResidenceOptions,
  schoolAttendanceOptions,
  educationOptions,
  employmentOptions,
  priorEpisodesOptions,
  drugTypeOptions,
  methodOfUseOptions,
  frequencyOfUseOptions,
  ageFirstUseOptions,
  yesNoOptions,
  genderIdentityOptions,
  smiSedOptions,
  socialConnectednessOptions,
  clientTransactionTypeOptions,
  dischargeClientTransactionTypeOptions,
  insuranceTypeOptions,
  transactionTypeOptions,
  diagnosisTypeOptions,
  stateOptions,
  agencyOptions,
  serviceModalityOptions,
  assessmentActionOptions,
  // V2.1: ZBB Segment lookups
  screeningStatusOptions,
  dispositionOptions,
  LookupOption,
} from './lookups-seed-data';

// Validation result types
export type ValidationSeverity = 'FATAL' | 'WARNING' | 'INFO';

export interface ValidationError {
  field: string;
  segment: string;
  code: string;           // DBHDS error code (e.g., "PID 0501")
  message: string;
  severity: ValidationSeverity;
  currentValue: string | null;
  validValues?: string[];
  suggestedFix?: string;
  ruleNumber?: number;    // Reference to business rule number
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
  warnings: ValidationError[];
  fatalCount: number;
  warningCount: number;
}

export interface RecordToValidate {
  message_type: string;
  agency_code?: string;
  consumer_id?: string;
  first_name?: string;
  last_name?: string;
  dob?: string;
  ssn?: string;
  gender?: string;
  race?: string;
  hispanic_origin?: string;
  military_status?: string;
  address_line1?: string;
  city?: string;
  state?: string;
  zip?: string;
  phone?: string;
  email?: string;
  patient_class?: string;
  referral_source?: string;
  admission_date?: string;
  discharge_date?: string;
  discharge_status?: string;
  recorded_date?: string;         // EVN.2.1 - for date comparisons
  type_of_residence?: string;
  school_attendance?: string;
  education?: string;
  employment?: string;
  prior_episodes?: string;
  primary_drug?: string;
  primary_drug_method?: string;
  primary_drug_frequency?: string;
  primary_drug_age_first_use?: string;
  secondary_drug?: string;
  secondary_drug_method?: string;
  secondary_drug_frequency?: string;
  secondary_drug_age_first_use?: string;
  tertiary_drug?: string;
  tertiary_drug_method?: string;
  tertiary_drug_frequency?: string;
  tertiary_drug_age_first_use?: string;
  arrests_prior_30_days?: string;
  social_connectedness?: string;
  smi_sed?: string;
  system_transaction_type?: string;
  client_transaction_type?: string;
  discharge_client_transaction_type?: string;
  pregnant?: string;
  gender_identity?: string;
  insurance_type?: string;
  medicaid_number?: string;
  // Procedure fields (PR1)
  service_date?: string;
  service_modality?: string;
  modifiers?: string;
  // Diagnosis fields (DG1)
  diagnosis_code?: string;
  diagnosis_type?: string;            // DG1.6 - Rule #71 (V2.1)
  diagnosis_start_date?: string;
  diagnosis_end_date?: string;
  // ZBB Segment - Preadmission Screening (V2.1 - 16 fields)
  zbb_screening_status?: string;      // ZBB.1 - P=Pending, C=Complete
  zbb_screening_date?: string;        // ZBB.2 - Date of screening
  zbb_screening_location?: string;    // ZBB.3 - Facility/Location
  zbb_screener_name?: string;         // ZBB.4 - Screener name
  zbb_screener_credentials?: string;  // ZBB.5 - Screener credentials
  zbb_presenting_problem?: string;    // ZBB.6 - Chief complaint
  zbb_mental_health_history?: string; // ZBB.7 - Prior MH treatment
  zbb_substance_use_history?: string; // ZBB.8 - Prior SA treatment
  zbb_medical_conditions?: string;    // ZBB.9 - Relevant medical conditions
  zbb_current_medications?: string;   // ZBB.10 - Current medications
  zbb_risk_assessment?: string;       // ZBB.11 - Risk level assessment
  zbb_risk_factors?: string;          // ZBB.12 - Identified risk factors
  zbb_protective_factors?: string;    // ZBB.13 - Protective factors
  zbb_recommended_level?: string;     // ZBB.14 - Recommended LOC
  zbb_recommended_services?: string;  // ZBB.15 - Recommended services
  zbb_disposition?: string;           // ZBB.16 - D=Discharged, A=Admitted, R=Referred
  // Assessment fields (ZAA.24+)
  first_available_appointment?: string;
  assessment_date?: string;
  // Assessment dates (12 fields per spec)
  assessment_date_1?: string;
  assessment_date_2?: string;
  assessment_date_3?: string;
  assessment_date_4?: string;
  assessment_date_5?: string;
  assessment_date_6?: string;
  assessment_date_7?: string;
  assessment_date_8?: string;
  assessment_date_9?: string;
  assessment_date_10?: string;
  assessment_date_11?: string;
  assessment_date_12?: string;
  // Assessment values (12 fields)
  assessment_value_1?: string;
  assessment_value_2?: string;
  assessment_value_3?: string;
  assessment_value_4?: string;
  assessment_value_5?: string;
  assessment_value_6?: string;
  assessment_value_7?: string;
  assessment_value_8?: string;
  assessment_value_9?: string;
  assessment_value_10?: string;
  assessment_value_11?: string;
  assessment_value_12?: string;
  // Assessment actions (12 fields)
  assessment_action_1?: string;
  assessment_action_2?: string;
  assessment_action_3?: string;
  assessment_action_4?: string;
  assessment_action_5?: string;
  assessment_action_6?: string;
  assessment_action_7?: string;
  assessment_action_8?: string;
  assessment_action_9?: string;
  assessment_action_10?: string;
  assessment_action_11?: string;
  assessment_action_12?: string;
  [key: string]: string | undefined;
}

// Code table mappings for validation
const CODE_TABLES: Record<string, { options: LookupOption[]; segment: string; fieldNum: string; ruleNum: number }> = {
  agency_code: { options: agencyOptions, segment: 'MSH', fieldNum: '4', ruleNum: 1 },
  gender: { options: genderOptions, segment: 'PID', fieldNum: '8', ruleNum: 13 },
  race: { options: raceOptions, segment: 'PID', fieldNum: '10', ruleNum: 15 },
  hispanic_origin: { options: hispanicOptions, segment: 'PID', fieldNum: '22', ruleNum: 16 },
  military_status: { options: militaryStatusOptions, segment: 'PID', fieldNum: '27', ruleNum: 19 },
  patient_class: { options: patientClassOptions, segment: 'PV1', fieldNum: '2', ruleNum: 70 },
  referral_source: { options: referralSourceOptions, segment: 'PV1', fieldNum: '18', ruleNum: 22 },
  discharge_status: { options: dischargeStatusOptions, segment: 'PV1', fieldNum: '36', ruleNum: 48 },
  type_of_residence: { options: typeOfResidenceOptions, segment: 'ZAA', fieldNum: '1', ruleNum: 20 },
  school_attendance: { options: schoolAttendanceOptions, segment: 'ZAA', fieldNum: '2', ruleNum: 24 },
  education: { options: educationOptions, segment: 'ZAA', fieldNum: '3', ruleNum: 23 },
  employment: { options: employmentOptions, segment: 'ZAA', fieldNum: '4', ruleNum: 25 },
  prior_episodes: { options: priorEpisodesOptions, segment: 'ZAA', fieldNum: '5', ruleNum: 26 },
  primary_drug: { options: drugTypeOptions, segment: 'ZAA', fieldNum: '6', ruleNum: 27 },
  primary_drug_method: { options: methodOfUseOptions, segment: 'ZAA', fieldNum: '7', ruleNum: 28 },
  primary_drug_frequency: { options: frequencyOfUseOptions, segment: 'ZAA', fieldNum: '8', ruleNum: 29 },
  primary_drug_age_first_use: { options: ageFirstUseOptions, segment: 'ZAA', fieldNum: '9', ruleNum: 30 },
  secondary_drug: { options: drugTypeOptions, segment: 'ZAA', fieldNum: '10', ruleNum: 31 },
  secondary_drug_method: { options: methodOfUseOptions, segment: 'ZAA', fieldNum: '11', ruleNum: 32 },
  secondary_drug_frequency: { options: frequencyOfUseOptions, segment: 'ZAA', fieldNum: '12', ruleNum: 33 },
  secondary_drug_age_first_use: { options: ageFirstUseOptions, segment: 'ZAA', fieldNum: '13', ruleNum: 34 },
  tertiary_drug: { options: drugTypeOptions, segment: 'ZAA', fieldNum: '14', ruleNum: 35 },
  tertiary_drug_method: { options: methodOfUseOptions, segment: 'ZAA', fieldNum: '15', ruleNum: 36 },
  tertiary_drug_frequency: { options: frequencyOfUseOptions, segment: 'ZAA', fieldNum: '16', ruleNum: 37 },
  tertiary_drug_age_first_use: { options: ageFirstUseOptions, segment: 'ZAA', fieldNum: '17', ruleNum: 38 },
  social_connectedness: { options: socialConnectednessOptions, segment: 'ZAA', fieldNum: '19', ruleNum: 40 },
  smi_sed: { options: smiSedOptions, segment: 'ZAA', fieldNum: '20', ruleNum: 41 },
  system_transaction_type: { options: transactionTypeOptions, segment: 'ZAA', fieldNum: '21', ruleNum: 42 },
  client_transaction_type: { options: clientTransactionTypeOptions, segment: 'ZAA', fieldNum: '22', ruleNum: 43 },
  discharge_client_transaction_type: { options: dischargeClientTransactionTypeOptions, segment: 'ZAA', fieldNum: '23', ruleNum: 44 },
  pregnant: { options: yesNoOptions, segment: 'ZAA', fieldNum: '27', ruleNum: 18 },
  gender_identity: { options: genderIdentityOptions, segment: 'ZAA', fieldNum: '28', ruleNum: 14 },
  insurance_type: { options: insuranceTypeOptions, segment: 'IN1', fieldNum: '15', ruleNum: 21 },
  state: { options: stateOptions, segment: 'PID', fieldNum: '11.4', ruleNum: 11 },
  // PR1 segment code tables
  service_modality: { options: serviceModalityOptions, segment: 'PR1', fieldNum: '6', ruleNum: 55 },
  // Note: Rule #54 (modifiers) REMOVED in V2.1 - no longer validated
  // DG1 segment (V2.1)
  diagnosis_type: { options: diagnosisTypeOptions, segment: 'DG1', fieldNum: '6', ruleNum: 71 },
  // ZBB Segment - Preadmission Screening (V2.1)
  zbb_screening_status: { options: screeningStatusOptions, segment: 'ZBB', fieldNum: '1', ruleNum: 72 },
  zbb_disposition: { options: dispositionOptions, segment: 'ZBB', fieldNum: '16', ruleNum: 73 },
};

// Required fields by message type
const REQUIRED_FIELDS: Record<string, { field: string; segment: string; fieldNum: string; label: string; ruleNum: number }[]> = {
  A01: [
    { field: 'consumer_id', segment: 'PID', fieldNum: '2', label: 'Consumer ID', ruleNum: 17 },
    { field: 'first_name', segment: 'PID', fieldNum: '5.2', label: 'First Name', ruleNum: 2 },
    { field: 'last_name', segment: 'PID', fieldNum: '5.1', label: 'Last Name', ruleNum: 3 },
    { field: 'dob', segment: 'PID', fieldNum: '7', label: 'Date of Birth', ruleNum: 5 },
    { field: 'gender', segment: 'PID', fieldNum: '8', label: 'Gender', ruleNum: 13 },
    { field: 'admission_date', segment: 'PV1', fieldNum: '44', label: 'Admission Date', ruleNum: 46 },
  ],
  A03: [
    { field: 'consumer_id', segment: 'PID', fieldNum: '2', label: 'Consumer ID', ruleNum: 17 },
    { field: 'first_name', segment: 'PID', fieldNum: '5.2', label: 'First Name', ruleNum: 2 },
    { field: 'last_name', segment: 'PID', fieldNum: '5.1', label: 'Last Name', ruleNum: 3 },
    { field: 'dob', segment: 'PID', fieldNum: '7', label: 'Date of Birth', ruleNum: 5 },
    { field: 'gender', segment: 'PID', fieldNum: '8', label: 'Gender', ruleNum: 13 },
    { field: 'admission_date', segment: 'PV1', fieldNum: '44', label: 'Admission Date', ruleNum: 46 },
    { field: 'discharge_date', segment: 'PV1', fieldNum: '45', label: 'Discharge Date', ruleNum: 47 },
    { field: 'discharge_status', segment: 'PV1', fieldNum: '36', label: 'Discharge Status', ruleNum: 48 },
  ],
  A05: [
    { field: 'consumer_id', segment: 'PID', fieldNum: '2', label: 'Consumer ID', ruleNum: 17 },
    { field: 'first_name', segment: 'PID', fieldNum: '5.2', label: 'First Name', ruleNum: 2 },
    { field: 'last_name', segment: 'PID', fieldNum: '5.1', label: 'Last Name', ruleNum: 3 },
  ],
  A08: [
    { field: 'consumer_id', segment: 'PID', fieldNum: '2', label: 'Consumer ID', ruleNum: 17 },
    { field: 'first_name', segment: 'PID', fieldNum: '5.2', label: 'First Name', ruleNum: 2 },
    { field: 'last_name', segment: 'PID', fieldNum: '5.1', label: 'Last Name', ruleNum: 3 },
  ],
};

// Allowed special characters for names (per Rule #2, #3)
const NAME_ALLOWED_CHARS = /^[a-zA-Z\s\-'`ïÏñÑéÉâÂ]+$/;

/**
 * Main validation function - validates a record against DBHDS rules
 */
export function validateRecord(record: RecordToValidate): ValidationResult {
  const errors: ValidationError[] = [];
  const warnings: ValidationError[] = [];

  const messageType = record.message_type || 'A01';

  // 1. Validate required fields
  validateRequiredFields(record, messageType, errors);

  // 2. Validate code table values
  validateCodeTables(record, errors, warnings);

  // 3. Validate formats (SSN, dates, etc.)
  validateFormats(record, errors, warnings);

  // 4. Cross-field validations
  validateCrossFieldRules(record, messageType, errors, warnings);

  // 5. Name validations (Rule #2, #3)
  validateNames(record, errors);

  // 6. Drug cross-rules (Rules #27-38)
  validateDrugRules(record, errors, warnings);

  // 7. Date validations (Rules #46, #47)
  validateDates(record, messageType, errors, warnings);

  // 8. Education age rules (Rule #23)
  validateEducationAgeRules(record, errors, warnings);

  // 9. Procedure/Diagnosis date validations (Rules #50, #52, #53)
  validateProcedureDiagnosisDates(record, errors, warnings);

  // 10. Assessment validations (Rules #45, #56, #58)
  validateAssessmentRules(record, errors, warnings);

  // 11. ZBB Segment - Preadmission Screening validations (V2.1)
  validateZBBRules(record, errors, warnings);

  const fatalCount = errors.filter(e => e.severity === 'FATAL').length;
  const warningCount = warnings.length;

  return {
    valid: fatalCount === 0,
    errors,
    warnings,
    fatalCount,
    warningCount,
  };
}

/**
 * Validate required fields based on message type
 */
function validateRequiredFields(
  record: RecordToValidate,
  messageType: string,
  errors: ValidationError[]
): void {
  const requiredFields = REQUIRED_FIELDS[messageType] || REQUIRED_FIELDS.A01;

  for (const req of requiredFields) {
    const value = record[req.field];
    if (!value || value.trim() === '') {
      errors.push({
        field: req.field,
        segment: req.segment,
        code: `${req.segment} ${req.fieldNum.replace('.', '')}01`,
        message: `${req.label} is required for ${messageType} messages`,
        severity: 'FATAL',
        currentValue: value || null,
        suggestedFix: `Enter a valid ${req.label}`,
        ruleNumber: req.ruleNum,
      });
    }
  }
}

/**
 * Validate code table values
 * V2.1: Rule #70 (patient_class) is WARNING severity, not FATAL
 */
function validateCodeTables(
  record: RecordToValidate,
  errors: ValidationError[],
  warnings: ValidationError[]
): void {
  // Rules that should be WARNING instead of FATAL (V2.1)
  const WARNING_RULES = [70]; // Rule #70: Patient Class

  for (const [fieldName, tableInfo] of Object.entries(CODE_TABLES)) {
    const value = record[fieldName];

    // Skip if empty (required field check handles missing values)
    if (!value || value.trim() === '') continue;

    const validCodes = tableInfo.options.map(o => o.code);

    if (!validCodes.includes(value)) {
      const suggestedFix = getSuggestedCode(value, tableInfo.options);
      const errorCode = `${tableInfo.segment} ${tableInfo.fieldNum.replace('.', '')}01`;

      // V2.1: Some rules are WARNING instead of FATAL
      const severity: ValidationSeverity = WARNING_RULES.includes(tableInfo.ruleNum) ? 'WARNING' : 'FATAL';
      const targetArray = severity === 'FATAL' ? errors : warnings;

      targetArray.push({
        field: fieldName,
        segment: tableInfo.segment,
        code: errorCode,
        message: `Must match a value in lookup table. Invalid: "${value}"`,
        severity,
        currentValue: value,
        validValues: validCodes,
        suggestedFix: suggestedFix
          ? `Did you mean "${suggestedFix.code}" (${suggestedFix.description})?`
          : `Must be one of: ${validCodes.slice(0, 5).join(', ')}${validCodes.length > 5 ? '...' : ''}`,
        ruleNumber: tableInfo.ruleNum,
      });
    }
  }
}

/**
 * Validate name fields (Rules #2, #3)
 */
function validateNames(record: RecordToValidate, errors: ValidationError[]): void {
  // Rule #2: First Name
  if (record.first_name) {
    const firstName = record.first_name.trim();

    // Length check: 1-50 characters
    if (firstName.length < 1 || firstName.length > 50) {
      errors.push({
        field: 'first_name',
        segment: 'PID',
        code: 'PID 0501',
        message: 'Consumer First Name length is not between 1 and 50 characters',
        severity: 'FATAL',
        currentValue: record.first_name,
        suggestedFix: 'First name must be 1-50 characters',
        ruleNumber: 2,
      });
    }

    // Character validation
    if (!NAME_ALLOWED_CHARS.test(firstName)) {
      errors.push({
        field: 'first_name',
        segment: 'PID',
        code: 'PID 0501',
        message: 'Consumer First Name contains invalid characters',
        severity: 'FATAL',
        currentValue: record.first_name,
        suggestedFix: 'Only letters, spaces, hyphens, and apostrophes are allowed',
        ruleNumber: 2,
      });
    }
  }

  // Rule #3: Last Name
  if (record.last_name) {
    const lastName = record.last_name.trim();

    // Length check: 1-50 characters
    if (lastName.length < 1 || lastName.length > 50) {
      errors.push({
        field: 'last_name',
        segment: 'PID',
        code: 'PID 0502',
        message: 'Consumer Last Name length is not between 1 and 50 characters',
        severity: 'FATAL',
        currentValue: record.last_name,
        suggestedFix: 'Last name must be 1-50 characters',
        ruleNumber: 3,
      });
    }

    // Character validation
    if (!NAME_ALLOWED_CHARS.test(lastName)) {
      errors.push({
        field: 'last_name',
        segment: 'PID',
        code: 'PID 0502',
        message: 'Consumer Last Name contains invalid characters',
        severity: 'FATAL',
        currentValue: record.last_name,
        suggestedFix: 'Only letters, spaces, hyphens, and apostrophes are allowed',
        ruleNumber: 3,
      });
    }
  }

  // Rule #17: Consumer ID - max 10 alphanumeric characters
  if (record.consumer_id) {
    const consumerId = record.consumer_id.trim();

    if (consumerId.length > 10) {
      errors.push({
        field: 'consumer_id',
        segment: 'PID',
        code: 'PID 0202',
        message: 'Consumer ID must be 10 or less alphanumeric characters',
        severity: 'FATAL',
        currentValue: record.consumer_id,
        suggestedFix: 'Shorten Consumer ID to 10 characters or less',
        ruleNumber: 17,
      });
    }

    if (!/^[a-zA-Z0-9\-]+$/.test(consumerId)) {
      errors.push({
        field: 'consumer_id',
        segment: 'PID',
        code: 'PID 0202',
        message: 'Consumer ID must contain only alphanumeric characters',
        severity: 'FATAL',
        currentValue: record.consumer_id,
        suggestedFix: 'Use only letters, numbers, and hyphens',
        ruleNumber: 17,
      });
    }
  }
}

/**
 * Validate field formats (SSN, dates, phone, etc.)
 * Implements Rules #4-12
 */
function validateFormats(
  record: RecordToValidate,
  errors: ValidationError[],
  warnings: ValidationError[]
): void {
  // Rule #4: SSN format and pattern rules
  if (record.ssn && record.ssn.trim() !== '') {
    const cleanSSN = record.ssn.replace(/[-\s]/g, '');

    // Rule 4.1: Must be exactly 9 digits
    if (!/^\d{9}$/.test(cleanSSN)) {
      errors.push({
        field: 'ssn',
        segment: 'PID',
        code: 'PID 1901',
        message: 'SSN must contain exactly 9 digits',
        severity: 'FATAL',
        currentValue: record.ssn,
        suggestedFix: 'Enter 9-digit SSN without dashes (e.g., 123456789)',
        ruleNumber: 4,
      });
    } else {
      // Rule 4.3: Cannot start with 000, 666, or 900-999
      const prefix = cleanSSN.substring(0, 3);
      // Use Number() instead of parseInt() to avoid octal interpretation issues
      if (prefix === '000' || prefix === '666' || Number(prefix) >= 900) {
        errors.push({
          field: 'ssn',
          segment: 'PID',
          code: 'PID 1903',
          message: "SSN cannot start with '000', '666', or '900'-'999'",
          severity: 'FATAL',
          currentValue: record.ssn,
          suggestedFix: 'Enter a valid SSN with a different prefix',
          ruleNumber: 4,
        });
      }

      // Rule 4.4: Cannot have 00s in positions 4-5 or 6-9
      const middle = cleanSSN.substring(3, 5);
      const last = cleanSSN.substring(5, 9);
      if (middle === '00' || last === '0000') {
        errors.push({
          field: 'ssn',
          segment: 'PID',
          code: 'PID 1904',
          message: "SSN cannot have '00' in 4th-5th positions or '0000' in last 4 positions",
          severity: 'FATAL',
          currentValue: record.ssn,
          suggestedFix: 'Enter a valid SSN',
          ruleNumber: 4,
        });
      }

      // Rule 4.5: Cannot be known invalid SSNs
      if (['000000000', '999999999', '123456789'].includes(cleanSSN)) {
        errors.push({
          field: 'ssn',
          segment: 'PID',
          code: 'PID 1905',
          message: "SSN cannot be '000000000', '999999999', or '123456789'",
          severity: 'FATAL',
          currentValue: record.ssn,
          suggestedFix: 'Enter a valid SSN',
          ruleNumber: 4,
        });
      }
    }
  }

  // Rule #6: Medicaid Number
  if (record.medicaid_number && record.medicaid_number.trim() !== '') {
    const medicaid = record.medicaid_number.trim();

    // Must be numeric only
    if (!/^\d+$/.test(medicaid)) {
      errors.push({
        field: 'medicaid_number',
        segment: 'IN1',
        code: 'IN1 3601',
        message: 'Medicaid Number value must contain numbers only',
        severity: 'FATAL',
        currentValue: record.medicaid_number,
        suggestedFix: 'Enter only numeric digits',
        ruleNumber: 6,
      });
    }

    // Must be length of 12
    if (medicaid.length !== 12) {
      errors.push({
        field: 'medicaid_number',
        segment: 'IN1',
        code: 'IN1 3602',
        message: 'Medicaid number must be length of 12',
        severity: 'FATAL',
        currentValue: record.medicaid_number,
        suggestedFix: 'Enter 12-digit Medicaid number',
        ruleNumber: 6,
      });
    }
  }

  // Rule #7: Phone Number
  if (record.phone && record.phone.trim() !== '') {
    const cleanPhone = record.phone.replace(/[\s\-\(\)]/g, '');

    // Cannot be all 0s, all 9s, or 1234567890
    if (/^0+$/.test(cleanPhone) || /^9+$/.test(cleanPhone) || cleanPhone === '1234567890') {
      warnings.push({
        field: 'phone',
        segment: 'PID',
        code: 'PID 1301',
        message: "Phone number cannot be all 0's, 9's, or 1234567890",
        severity: 'WARNING',
        currentValue: record.phone,
        suggestedFix: 'Enter a valid phone number',
        ruleNumber: 7,
      });
    }

    // Must be 10 digits
    if (!/^\d{10}$/.test(cleanPhone)) {
      warnings.push({
        field: 'phone',
        segment: 'PID',
        code: 'PID 1304',
        message: 'Phone number should be a valid 10 digit number',
        severity: 'WARNING',
        currentValue: record.phone,
        suggestedFix: 'Enter phone as (703)555-1234 or 7035551234',
        ruleNumber: 7,
      });
    }
  }

  // Rule #8: Email Address
  if (record.email && record.email.trim() !== '') {
    const atCount = (record.email.match(/@/g) || []).length;
    if (atCount !== 1) {
      warnings.push({
        field: 'email',
        segment: 'PID',
        code: 'PID 1305',
        message: 'Require a single @ symbol to separate local and domain part',
        severity: 'WARNING',
        currentValue: record.email,
        suggestedFix: 'Enter valid email format: user@domain.com',
        ruleNumber: 8,
      });
    }
  }

  // Rule #10: City (text only if provided)
  if (record.city && record.city.trim() !== '') {
    if (/\d/.test(record.city)) {
      warnings.push({
        field: 'city',
        segment: 'PID',
        code: 'PID 1101',
        message: 'City field needs to be text',
        severity: 'WARNING',
        currentValue: record.city,
        suggestedFix: 'Enter city name without numbers',
        ruleNumber: 10,
      });
    }
  }

  // Rule #11: State validation
  if (record.state && record.state.trim() !== '' && record.state.toUpperCase() !== 'NON-US') {
    const validStates = stateOptions.map(s => s.code);
    if (!validStates.includes(record.state.toUpperCase())) {
      warnings.push({
        field: 'state',
        segment: 'PID',
        code: 'PID 1102',
        message: 'State must be one of the 59 state values or Non-US',
        severity: 'WARNING',
        currentValue: record.state,
        validValues: validStates,
        suggestedFix: 'Enter valid 2-letter state code (e.g., VA)',
        ruleNumber: 11,
      });
    }
  }

  // Rule #12: ZIP Code format
  if (record.zip && record.zip.trim() !== '') {
    const cleanZip = record.zip.replace(/[-\s]/g, '');
    if (!/^\d{5}$/.test(cleanZip) && !/^\d{9}$/.test(cleanZip)) {
      warnings.push({
        field: 'zip',
        segment: 'PID',
        code: 'PID 1103',
        message: 'ZIP is optional field, if entered should be 5 or 9 digits',
        severity: 'WARNING',
        currentValue: record.zip,
        suggestedFix: 'Enter ZIP as 5 digits (22030) or 9 digits (220301234)',
        ruleNumber: 12,
      });
    }
  }
}

/**
 * Drug cross-field validation rules (Rules #27-38)
 */
function validateDrugRules(
  record: RecordToValidate,
  errors: ValidationError[],
  warnings: ValidationError[]
): void {
  const noDrugCodes = ['01A', '97A', '98A'];
  const naMethodFreqAgeCodes = ['96A', '97A', '98A'];

  // Primary Drug Rules
  if (record.primary_drug && noDrugCodes.includes(record.primary_drug)) {
    // Rule #28: If primary drug is None/Unknown/Not Collected, method must be N/A or Unknown
    if (record.primary_drug_method && !naMethodFreqAgeCodes.includes(record.primary_drug_method)) {
      warnings.push({
        field: 'primary_drug_method',
        segment: 'ZAA',
        code: 'ZAA 0702',
        message: "If SA Primary Drug Type code = '01A', '97A' or '98A', SA Primary Drug Method of Use code must = '96A', '97A' or '98A'",
        severity: 'WARNING',
        currentValue: record.primary_drug_method,
        validValues: naMethodFreqAgeCodes,
        ruleNumber: 28,
      });
    }

    // Rule #29: If primary drug is None/Unknown/Not Collected, frequency must be N/A or Unknown
    if (record.primary_drug_frequency && !naMethodFreqAgeCodes.includes(record.primary_drug_frequency)) {
      warnings.push({
        field: 'primary_drug_frequency',
        segment: 'ZAA',
        code: 'ZAA 0802',
        message: "If SA Primary Drug Type code = '01A', '97A' or '98A', SA Primary Drug Frequency of Use code must = '96A', '97A' or '98A'",
        severity: 'WARNING',
        currentValue: record.primary_drug_frequency,
        validValues: naMethodFreqAgeCodes,
        ruleNumber: 29,
      });
    }

    // Rule #30: If primary drug is None/Unknown/Not Collected, age first use must be N/A or Unknown
    if (record.primary_drug_age_first_use && !naMethodFreqAgeCodes.includes(record.primary_drug_age_first_use)) {
      warnings.push({
        field: 'primary_drug_age_first_use',
        segment: 'ZAA',
        code: 'ZAA 0903',
        message: "If SA Primary Drug Type code = '01A', '97A' or '98A', SA Primary Age at First Use code must = '96A', '97A', or '98A'",
        severity: 'WARNING',
        currentValue: record.primary_drug_age_first_use,
        validValues: naMethodFreqAgeCodes,
        ruleNumber: 30,
      });
    }

    // Rule #31: If primary drug is None/Unknown/Not Collected, secondary must also be
    if (record.secondary_drug && !noDrugCodes.includes(record.secondary_drug)) {
      warnings.push({
        field: 'secondary_drug',
        segment: 'ZAA',
        code: 'ZAA 1003',
        message: "If SA Primary Drug Type code = '01A', '97A' or '98A', SA Secondary Drug Type code must = '01A', '97A' or '98A'",
        severity: 'WARNING',
        currentValue: record.secondary_drug,
        validValues: noDrugCodes,
        ruleNumber: 31,
      });
    }
  }

  // Secondary Drug Rules
  if (record.secondary_drug && noDrugCodes.includes(record.secondary_drug)) {
    // Rule #32
    if (record.secondary_drug_method && !naMethodFreqAgeCodes.includes(record.secondary_drug_method)) {
      warnings.push({
        field: 'secondary_drug_method',
        segment: 'ZAA',
        code: 'ZAA 1102',
        message: "If SA Secondary Drug Type code = '01A', '97A' or '98A', SA Secondary Drug Method of Use code must = '96A', '97A' or '98A'",
        severity: 'WARNING',
        currentValue: record.secondary_drug_method,
        validValues: naMethodFreqAgeCodes,
        ruleNumber: 32,
      });
    }

    // Rule #33
    if (record.secondary_drug_frequency && !naMethodFreqAgeCodes.includes(record.secondary_drug_frequency)) {
      warnings.push({
        field: 'secondary_drug_frequency',
        segment: 'ZAA',
        code: 'ZAA 1202',
        message: "If SA Secondary Drug Type code = '01A', '97A' or '98A', SA Secondary Drug Frequency of Use code must = '96A', '97A' or '98A'",
        severity: 'WARNING',
        currentValue: record.secondary_drug_frequency,
        validValues: naMethodFreqAgeCodes,
        ruleNumber: 33,
      });
    }

    // Rule #34
    if (record.secondary_drug_age_first_use && !naMethodFreqAgeCodes.includes(record.secondary_drug_age_first_use)) {
      warnings.push({
        field: 'secondary_drug_age_first_use',
        segment: 'ZAA',
        code: 'ZAA 1303',
        message: "If SA Secondary Drug Type code = '01A', '97A' or '98A', SA Secondary Age at First Use code must = '96A', '97A', or '98A'",
        severity: 'WARNING',
        currentValue: record.secondary_drug_age_first_use,
        validValues: naMethodFreqAgeCodes,
        ruleNumber: 34,
      });
    }

    // Rule #35: If secondary is None, tertiary must be too
    if (record.tertiary_drug && !noDrugCodes.includes(record.tertiary_drug)) {
      warnings.push({
        field: 'tertiary_drug',
        segment: 'ZAA',
        code: 'ZAA 1403',
        message: "If SA Secondary Drug Type code = '01A', '97A' or '98A', SA Tertiary Drug Type code must = '01A', '97A' or '98A'",
        severity: 'WARNING',
        currentValue: record.tertiary_drug,
        validValues: noDrugCodes,
        ruleNumber: 35,
      });
    }
  }

  // Tertiary Drug Rules
  if (record.tertiary_drug && noDrugCodes.includes(record.tertiary_drug)) {
    // Rule #36
    if (record.tertiary_drug_method && !naMethodFreqAgeCodes.includes(record.tertiary_drug_method)) {
      warnings.push({
        field: 'tertiary_drug_method',
        segment: 'ZAA',
        code: 'ZAA 1502',
        message: "If SA Tertiary Drug Type code = '01A', '97A' or '98A', SA Tertiary Drug Method of Use code must = '96A', '97A' or '98A'",
        severity: 'WARNING',
        currentValue: record.tertiary_drug_method,
        validValues: naMethodFreqAgeCodes,
        ruleNumber: 36,
      });
    }

    // Rule #37
    if (record.tertiary_drug_frequency && !naMethodFreqAgeCodes.includes(record.tertiary_drug_frequency)) {
      warnings.push({
        field: 'tertiary_drug_frequency',
        segment: 'ZAA',
        code: 'ZAA 1602',
        message: "If SA Tertiary Drug Type code = '01A', '97A' or '98A', SA Tertiary Drug Frequency of Use code must = '96A', '97A' or '98A'",
        severity: 'WARNING',
        currentValue: record.tertiary_drug_frequency,
        validValues: naMethodFreqAgeCodes,
        ruleNumber: 37,
      });
    }

    // Rule #38
    if (record.tertiary_drug_age_first_use && !naMethodFreqAgeCodes.includes(record.tertiary_drug_age_first_use)) {
      warnings.push({
        field: 'tertiary_drug_age_first_use',
        segment: 'ZAA',
        code: 'ZAA 1703',
        message: "If SA Tertiary Drug Type code = '01A', '97A' or '98A', SA Tertiary Age at First Use code must = '96A', '97A', or '98A'",
        severity: 'WARNING',
        currentValue: record.tertiary_drug_age_first_use,
        validValues: naMethodFreqAgeCodes,
        ruleNumber: 38,
      });
    }
  }

  // Rule #39: Arrests Prior 30 Days
  if (record.arrests_prior_30_days && record.arrests_prior_30_days.trim() !== '') {
    const arrests = record.arrests_prior_30_days.trim();
    const validArrestCodes = ['97A', '98A'];
    const numericArrest = parseInt(arrests, 10);

    if (!validArrestCodes.includes(arrests) && (Number.isNaN(numericArrest) || numericArrest < 0 || numericArrest > 31)) {
      warnings.push({
        field: 'arrests_prior_30_days',
        segment: 'ZAA',
        code: 'ZAA 1801',
        message: 'Number of Arrests value must be between 00 and 31 inclusive or 97A, 98A',
        severity: 'WARNING',
        currentValue: record.arrests_prior_30_days,
        suggestedFix: 'Enter a number 0-31, or 97A (Unknown) or 98A (Not Collected)',
        ruleNumber: 39,
      });
    }
  }
}

/**
 * Date validation rules (Rules #5, #46, #47)
 */
function validateDates(
  record: RecordToValidate,
  messageType: string,
  errors: ValidationError[],
  warnings: ValidationError[]
): void {
  const today = new Date();
  today.setHours(23, 59, 59, 999); // End of today

  // Get recorded date, default to today if not provided or invalid
  const parsedRecordedDate = record.recorded_date ? parseDate(record.recorded_date) : null;
  const recordedDate = parsedRecordedDate ?? today;

  // Rule #5: Date of Birth
  if (record.dob && record.dob.trim() !== '') {
    const dob = parseDate(record.dob);

    if (!dob) {
      errors.push({
        field: 'dob',
        segment: 'PID',
        code: 'PID 0701',
        message: 'Date of Birth must be a valid date',
        severity: 'FATAL',
        currentValue: record.dob,
        suggestedFix: 'Enter date as YYYYMMDD (e.g., 19850315)',
        ruleNumber: 5,
      });
    } else if (dob > recordedDate) {
      errors.push({
        field: 'dob',
        segment: 'PID',
        code: 'PID 0702',
        message: 'Date of Birth must be less than submission date',
        severity: 'FATAL',
        currentValue: record.dob,
        ruleNumber: 5,
      });
    }
  }

  // Rule #46: Admission Date
  if (record.admission_date && record.admission_date.trim() !== '') {
    const admissionDate = parseDate(record.admission_date);
    const dob = record.dob ? parseDate(record.dob) : null;

    if (!admissionDate) {
      errors.push({
        field: 'admission_date',
        segment: 'PV1',
        code: 'PV1 4402',
        message: 'Admission Date must be a valid date',
        severity: 'FATAL',
        currentValue: record.admission_date,
        suggestedFix: 'Enter date as YYYYMMDD (e.g., 20260115)',
        ruleNumber: 46,
      });
    } else {
      // Rule 46.1: Must be <= recorded date
      if (admissionDate > recordedDate) {
        errors.push({
          field: 'admission_date',
          segment: 'PV1',
          code: 'PV1 4401',
          message: 'Admission Date must be <= Recorded Date (cannot be a future date)',
          severity: 'FATAL',
          currentValue: record.admission_date,
          ruleNumber: 46,
        });
      }

      // Rule 46.3: Must be >= DOB
      if (dob && admissionDate < dob) {
        errors.push({
          field: 'admission_date',
          segment: 'PV1',
          code: 'PV1 4403',
          message: 'Admission Date must be greater than or equal to Date of Birth',
          severity: 'FATAL',
          currentValue: record.admission_date,
          ruleNumber: 46,
        });
      }
    }
  }

  // Rule #47: Discharge Date
  if (record.discharge_date && record.discharge_date.trim() !== '') {
    const dischargeDate = parseDate(record.discharge_date);
    const admissionDate = record.admission_date ? parseDate(record.admission_date) : null;

    if (!dischargeDate) {
      errors.push({
        field: 'discharge_date',
        segment: 'PV1',
        code: 'PV1 4502',
        message: 'Discharge Date must be a valid date',
        severity: 'FATAL',
        currentValue: record.discharge_date,
        suggestedFix: 'Enter date as YYYYMMDD (e.g., 20260125)',
        ruleNumber: 47,
      });
    } else {
      // Rule 47.1: Must be <= recorded date
      if (dischargeDate > recordedDate) {
        errors.push({
          field: 'discharge_date',
          segment: 'PV1',
          code: 'PV1 4501',
          message: 'Discharge Date must be <= Recorded Date (cannot be a future date)',
          severity: 'FATAL',
          currentValue: record.discharge_date,
          ruleNumber: 47,
        });
      }

      // Rule 47.3: Must be >= admission date
      if (admissionDate && dischargeDate < admissionDate) {
        errors.push({
          field: 'discharge_date',
          segment: 'PV1',
          code: 'PV1 4503',
          message: 'Discharge Date must be >= Admission Date',
          severity: 'FATAL',
          currentValue: record.discharge_date,
          ruleNumber: 47,
        });
      }
    }
  }
}

/**
 * Cross-field validation rules
 */
function validateCrossFieldRules(
  record: RecordToValidate,
  messageType: string,
  errors: ValidationError[],
  warnings: ValidationError[]
): void {
  // Discharge date required if discharge status is present
  if (record.discharge_status && record.discharge_status.trim() !== '' &&
      (!record.discharge_date || record.discharge_date.trim() === '')) {
    errors.push({
      field: 'discharge_date',
      segment: 'PV1',
      code: 'PV1 4502',
      message: 'Discharge Date is required when Discharge Status is provided',
      severity: 'FATAL',
      currentValue: null,
      suggestedFix: 'Enter the discharge date in YYYYMMDD format',
      ruleNumber: 47,
    });
  }

  // Discharge status required if discharge date is present
  if (record.discharge_date && record.discharge_date.trim() !== '' &&
      (!record.discharge_status || record.discharge_status.trim() === '')) {
    errors.push({
      field: 'discharge_status',
      segment: 'PV1',
      code: 'PV1 3601',
      message: 'Discharge Status is required when Discharge Date is provided',
      severity: 'FATAL',
      currentValue: null,
      validValues: dischargeStatusOptions.map(o => o.code),
      suggestedFix: 'Select a valid discharge status (e.g., 01A - Treatment Completed)',
      ruleNumber: 48,
    });
  }

  // Rule #18: Pregnant status cross-validation
  if (record.pregnant) {
    // 18.2: Gender must be 02A (Female) if pregnant is 01A (Yes)
    if (record.pregnant === '01A' && record.gender !== '02A') {
      errors.push({
        field: 'pregnant',
        segment: 'ZAA',
        code: 'ZAA 2702',
        message: "Gender code must = '02A' if Pregnant Status = '01A'",
        severity: 'FATAL',
        currentValue: record.pregnant,
        ruleNumber: 18,
      });
    }

    // 18.3: If gender is male (01A), pregnant must be 96A (Not Applicable)
    if (record.gender === '01A' && record.pregnant !== '96A') {
      errors.push({
        field: 'pregnant',
        segment: 'ZAA',
        code: 'ZAA 2703',
        message: 'If gender code is male then the valid value is 96A Not Applicable',
        severity: 'FATAL',
        currentValue: record.pregnant,
        suggestedFix: '96A',
        ruleNumber: 18,
      });
    }
  }

  // Rule #41: SMI/SED age cross-validation
  if (record.smi_sed && record.dob) {
    const dob = parseDate(record.dob);
    if (dob) {
      const age = calculateAge(dob);

      // 41.2: If SED (02A) or At Risk for SED (03A), must be < 18
      if ((record.smi_sed === '02A' || record.smi_sed === '03A') && age >= 18) {
        warnings.push({
          field: 'smi_sed',
          segment: 'ZAA',
          code: 'ZAA 2002',
          message: 'If SMISEDAtRisk code is 02A or 03A, consumer must be less than 18 years old',
          severity: 'WARNING',
          currentValue: record.smi_sed,
          ruleNumber: 41,
        });
      }

      // 41.3: If SMI (01A), must be >= 18
      if (record.smi_sed === '01A' && age < 18) {
        warnings.push({
          field: 'smi_sed',
          segment: 'ZAA',
          code: 'ZAA 2003',
          message: 'If SMISEDAtRisk code is 01A, consumer must be 18 years old or older',
          severity: 'WARNING',
          currentValue: record.smi_sed,
          ruleNumber: 41,
        });
      }

      // 41.4: If At Risk for SED (03A), must be < 8
      if (record.smi_sed === '03A' && age >= 8) {
        warnings.push({
          field: 'smi_sed',
          segment: 'ZAA',
          code: 'ZAA 2004',
          message: 'If SMISEDAtRisk code is 03A, the consumer must be less than 8 years old',
          severity: 'WARNING',
          currentValue: record.smi_sed,
          ruleNumber: 41,
        });
      }
    }
  }

  // Rule #43: Client Transaction Type - MHI requires age < 19
  if (record.client_transaction_type === 'MHI' && record.dob) {
    const dob = parseDate(record.dob);
    if (dob) {
      const age = calculateAge(dob);
      if (age >= 19) {
        warnings.push({
          field: 'client_transaction_type',
          segment: 'ZAA',
          code: 'ZAA 2202',
          message: "If ClientTranType = 'MHI' consumer's age must be less than 19",
          severity: 'WARNING',
          currentValue: record.client_transaction_type,
          ruleNumber: 43,
        });
      }
    }
  }
}

/**
 * Rule #23: Education age validation
 * If education code is 12D-19A (high school diploma through doctorate), consumer must be >= 17
 */
function validateEducationAgeRules(
  record: RecordToValidate,
  errors: ValidationError[],
  warnings: ValidationError[]
): void {
  if (!record.education || !record.dob) return;

  const dob = parseDate(record.dob);
  if (!dob) return;

  const age = calculateAge(dob);

  // Higher education codes that require age >= 17
  const higherEdCodes = ['12D', '13A', '14A', '15A', '16A', '17A', '18A', '19A'];

  if (higherEdCodes.includes(record.education) && age < 17) {
    warnings.push({
      field: 'education',
      segment: 'ZAA',
      code: 'ZAA 0302',
      message: `Education Level ${record.education} requires consumer to be at least 17 years old`,
      severity: 'WARNING',
      currentValue: record.education,
      ruleNumber: 23,
    });
  }
}

/**
 * Rules #50, #52, #53: Procedure and Diagnosis date validations
 */
function validateProcedureDiagnosisDates(
  record: RecordToValidate,
  errors: ValidationError[],
  warnings: ValidationError[]
): void {
  const today = new Date();
  today.setHours(23, 59, 59, 999);
  const dob = record.dob ? parseDate(record.dob) : null;

  // Rule #50: Service Date (PR1.5)
  if (record.service_date && record.service_date.trim() !== '') {
    const serviceDate = parseDate(record.service_date);

    if (!serviceDate) {
      errors.push({
        field: 'service_date',
        segment: 'PR1',
        code: 'PR1 0501',
        message: 'Service Date must be a valid date in YYYYMMDD format',
        severity: 'FATAL',
        currentValue: record.service_date,
        suggestedFix: 'Enter date as YYYYMMDD (e.g., 20260115)',
        ruleNumber: 50,
      });
    } else {
      // Must be <= today
      if (serviceDate > today) {
        errors.push({
          field: 'service_date',
          segment: 'PR1',
          code: 'PR1 0502',
          message: 'Service Date cannot be a future date',
          severity: 'FATAL',
          currentValue: record.service_date,
          ruleNumber: 50,
        });
      }
      // Must be >= DOB
      if (dob && serviceDate < dob) {
        errors.push({
          field: 'service_date',
          segment: 'PR1',
          code: 'PR1 0503',
          message: 'Service Date must be >= Date of Birth',
          severity: 'FATAL',
          currentValue: record.service_date,
          ruleNumber: 50,
        });
      }
    }
  }

  // Rule #52: Diagnosis Start Date (DG1.5.1)
  if (record.diagnosis_start_date && record.diagnosis_start_date.trim() !== '') {
    const dxStartDate = parseDate(record.diagnosis_start_date);

    if (!dxStartDate) {
      errors.push({
        field: 'diagnosis_start_date',
        segment: 'DG1',
        code: 'DG1 0501',
        message: 'Diagnosis Start Date must be a valid date in YYYYMMDD format',
        severity: 'FATAL',
        currentValue: record.diagnosis_start_date,
        suggestedFix: 'Enter date as YYYYMMDD (e.g., 20260115)',
        ruleNumber: 52,
      });
    } else {
      // Must be <= today
      if (dxStartDate > today) {
        errors.push({
          field: 'diagnosis_start_date',
          segment: 'DG1',
          code: 'DG1 0502',
          message: 'Diagnosis Start Date cannot be a future date',
          severity: 'FATAL',
          currentValue: record.diagnosis_start_date,
          ruleNumber: 52,
        });
      }
      // Must be >= DOB
      if (dob && dxStartDate < dob) {
        errors.push({
          field: 'diagnosis_start_date',
          segment: 'DG1',
          code: 'DG1 0503',
          message: 'Diagnosis Start Date must be >= Date of Birth',
          severity: 'FATAL',
          currentValue: record.diagnosis_start_date,
          ruleNumber: 52,
        });
      }
    }
  }

  // Rule #53: Diagnosis End Date (DG1.5.2)
  if (record.diagnosis_end_date && record.diagnosis_end_date.trim() !== '') {
    const dxEndDate = parseDate(record.diagnosis_end_date);
    const dxStartDate = record.diagnosis_start_date ? parseDate(record.diagnosis_start_date) : null;

    if (!dxEndDate) {
      errors.push({
        field: 'diagnosis_end_date',
        segment: 'DG1',
        code: 'DG1 0504',
        message: 'Diagnosis End Date must be a valid date in YYYYMMDD format',
        severity: 'FATAL',
        currentValue: record.diagnosis_end_date,
        suggestedFix: 'Enter date as YYYYMMDD (e.g., 20260115)',
        ruleNumber: 53,
      });
    } else {
      // Must be <= today
      if (dxEndDate > today) {
        errors.push({
          field: 'diagnosis_end_date',
          segment: 'DG1',
          code: 'DG1 0505',
          message: 'Diagnosis End Date cannot be a future date',
          severity: 'FATAL',
          currentValue: record.diagnosis_end_date,
          ruleNumber: 53,
        });
      }
      // Must be >= Start Date
      if (dxStartDate && dxEndDate < dxStartDate) {
        errors.push({
          field: 'diagnosis_end_date',
          segment: 'DG1',
          code: 'DG1 0506',
          message: 'Diagnosis End Date must be >= Diagnosis Start Date',
          severity: 'FATAL',
          currentValue: record.diagnosis_end_date,
          ruleNumber: 53,
        });
      }
    }
  }
}

/**
 * Rules #45, #56, #58: Assessment validations
 */
function validateAssessmentRules(
  record: RecordToValidate,
  errors: ValidationError[],
  warnings: ValidationError[]
): void {
  const today = new Date();
  today.setHours(23, 59, 59, 999);

  // Rule #45: First Available Appointment must be >= Assessment Date
  if (record.first_available_appointment && record.assessment_date) {
    const firstAppt = parseDate(record.first_available_appointment);
    const assessmentDate = parseDate(record.assessment_date);

    if (firstAppt && assessmentDate && firstAppt < assessmentDate) {
      errors.push({
        field: 'first_available_appointment',
        segment: 'ZAA',
        code: 'ZAA 2401',
        message: 'First Available Appointment Date must be >= Assessment Date',
        severity: 'FATAL',
        currentValue: record.first_available_appointment,
        ruleNumber: 45,
      });
    }
  }

  // Rule #56: Assessment Date validation (12 fields)
  // Assessment dates must be valid dates, <= today
  for (let i = 1; i <= 12; i++) {
    const dateField = `assessment_date_${i}`;
    const actionField = `assessment_action_${i}`;
    const valueField = `assessment_value_${i}`;

    const dateKey = dateField as keyof RecordToValidate;
    const actionKey = actionField as keyof RecordToValidate;
    const valueKey = valueField as keyof RecordToValidate;

    const dateValue = record[dateKey];
    const actionValue = record[actionKey];
    const assessmentValue = record[valueKey];

    if (dateValue && dateValue.trim() !== '') {
      const assessDate = parseDate(dateValue);

      if (!assessDate) {
        errors.push({
          field: dateField,
          segment: 'ZAA',
          code: `ZAA ${28 + i}01`,
          message: `Assessment Date ${i} must be a valid date in YYYYMMDD format`,
          severity: 'FATAL',
          currentValue: dateValue,
          suggestedFix: 'Enter date as YYYYMMDD (e.g., 20260115)',
          ruleNumber: 56,
        });
      } else if (assessDate > today) {
        errors.push({
          field: dateField,
          segment: 'ZAA',
          code: `ZAA ${28 + i}02`,
          message: `Assessment Date ${i} cannot be a future date`,
          severity: 'FATAL',
          currentValue: dateValue,
          ruleNumber: 56,
        });
      }
    }

    // Rule #58: Assessment Value validation
    // When action is A (Add) or C (Change), value is required
    // When action is D (Delete), value should be empty
    if (actionValue && actionValue.trim() !== '') {
      const validActions = ['A', 'C', 'D'];

      if (!validActions.includes(actionValue)) {
        errors.push({
          field: actionField,
          segment: 'ZAA',
          code: `ZAA ${28 + i}03`,
          message: `Assessment Action ${i} must be A (Add), C (Change), or D (Delete)`,
          severity: 'FATAL',
          currentValue: actionValue,
          validValues: validActions,
          ruleNumber: 58,
        });
      } else {
        // If action is A or C, value is required
        if ((actionValue === 'A' || actionValue === 'C') && (!assessmentValue || assessmentValue.trim() === '')) {
          warnings.push({
            field: valueField,
            segment: 'ZAA',
            code: `ZAA ${28 + i}04`,
            message: `Assessment Value ${i} is required when Assessment Action is Add or Change`,
            severity: 'WARNING',
            currentValue: assessmentValue || null,
            ruleNumber: 58,
          });
        }

        // If action is D, value should be empty (warning only)
        if (actionValue === 'D' && assessmentValue && assessmentValue.trim() !== '') {
          warnings.push({
            field: valueField,
            segment: 'ZAA',
            code: `ZAA ${28 + i}05`,
            message: `Assessment Value ${i} should be empty when Assessment Action is Delete`,
            severity: 'WARNING',
            currentValue: assessmentValue,
            ruleNumber: 58,
          });
        }
      }
    }
  }
}

/**
 * V2.1: ZBB Segment - Preadmission Screening validations
 * New segment added in V2.1 for tracking preadmission screening data
 */
function validateZBBRules(
  record: RecordToValidate,
  errors: ValidationError[],
  warnings: ValidationError[]
): void {
  const today = new Date();
  today.setHours(23, 59, 59, 999);

  // ZBB.2: Screening Date validation
  if (record.zbb_screening_date && record.zbb_screening_date.trim() !== '') {
    const screeningDate = parseDate(record.zbb_screening_date);

    if (!screeningDate) {
      errors.push({
        field: 'zbb_screening_date',
        segment: 'ZBB',
        code: 'ZBB 0201',
        message: 'Screening Date must be a valid date in YYYYMMDD format',
        severity: 'FATAL',
        currentValue: record.zbb_screening_date,
        suggestedFix: 'Enter date as YYYYMMDD (e.g., 20260115)',
        ruleNumber: 74,
      });
    } else if (screeningDate > today) {
      errors.push({
        field: 'zbb_screening_date',
        segment: 'ZBB',
        code: 'ZBB 0202',
        message: 'Screening Date cannot be a future date',
        severity: 'FATAL',
        currentValue: record.zbb_screening_date,
        ruleNumber: 74,
      });
    }
  }

  // Cross-field validation: If screening_status is Complete, must have screening_date
  if (record.zbb_screening_status === 'C') {
    if (!record.zbb_screening_date || record.zbb_screening_date.trim() === '') {
      warnings.push({
        field: 'zbb_screening_date',
        segment: 'ZBB',
        code: 'ZBB 0203',
        message: 'Screening Date is recommended when Screening Status is Complete',
        severity: 'WARNING',
        currentValue: null,
        ruleNumber: 75,
      });
    }
  }

  // Cross-field validation: If disposition is present, screening_status should be Complete
  if (record.zbb_disposition && record.zbb_disposition.trim() !== '') {
    if (record.zbb_screening_status !== 'C') {
      warnings.push({
        field: 'zbb_screening_status',
        segment: 'ZBB',
        code: 'ZBB 0103',
        message: 'Screening Status should be Complete (C) when Disposition is provided',
        severity: 'WARNING',
        currentValue: record.zbb_screening_status || null,
        suggestedFix: 'C',
        ruleNumber: 76,
      });
    }
  }

  // If patient_class is P (Preadmit), ZBB segment should be present
  if (record.patient_class === 'P') {
    if (!record.zbb_screening_status || record.zbb_screening_status.trim() === '') {
      warnings.push({
        field: 'zbb_screening_status',
        segment: 'ZBB',
        code: 'ZBB 0104',
        message: 'ZBB Screening Status is recommended for Preadmit (P) patient class',
        severity: 'WARNING',
        currentValue: null,
        ruleNumber: 77,
      });
    }
  }
}

// ============================================
// Helper Functions
// ============================================

/**
 * Parse a date string in YYYYMMDD format
 */
function parseDate(dateStr: string): Date | null {
  if (!dateStr) return null;

  // Handle YYYYMMDD format
  if (/^\d{8}$/.test(dateStr)) {
    const year = parseInt(dateStr.substring(0, 4), 10);
    const month = parseInt(dateStr.substring(4, 6), 10) - 1;
    const day = parseInt(dateStr.substring(6, 8), 10);
    const date = new Date(year, month, day);

    // Validate the date is real
    if (date.getFullYear() === year && date.getMonth() === month && date.getDate() === day) {
      return date;
    }
  }

  // Try ISO format
  const parsed = new Date(dateStr);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed;
  }

  return null;
}

/**
 * Calculate age from DOB
 */
function calculateAge(dob: Date): number {
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const monthDiff = today.getMonth() - dob.getMonth();

  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
    age--;
  }

  return age;
}

/**
 * Suggest a code based on common mistakes
 */
function getSuggestedCode(value: string, options: LookupOption[]): LookupOption | null {
  const lowerValue = value.toLowerCase().trim();

  // Check for exact description match
  for (const opt of options) {
    if (opt.description.toLowerCase() === lowerValue) {
      return opt;
    }
  }

  // Check for partial match
  for (const opt of options) {
    if (opt.description.toLowerCase().includes(lowerValue) ||
        lowerValue.includes(opt.description.toLowerCase())) {
      return opt;
    }
  }

  // Common mappings
  const commonMappings: Record<string, string> = {
    'm': '01A', 'male': '01A',
    'f': '02A', 'female': '02A',
    'unknown': '97A', 'unk': '97A',
    'yes': '01A', 'y': '01A',
    'no': '02A', 'n': '02A',
    'white': '13A', 'caucasian': '13A',
    'black': '05A', 'african american': '05A',
    'hispanic': '06A', 'latino': '06A',
    'completed': '01A', 'treatment completed': '01A',
    'ama': '02A', 'left against advice': '02A',
    'transferred': '04A',
    'deceased': '06A', 'death': '06A',
    'add': 'A', 'change': 'C', 'delete': 'D',
  };

  const mappedCode = commonMappings[lowerValue];
  if (mappedCode) {
    return options.find(o => o.code === mappedCode) || null;
  }

  return null;
}

/**
 * Batch validation - validate multiple records at once
 */
export function validateBatch(records: RecordToValidate[]): {
  results: { index: number; record: RecordToValidate; result: ValidationResult }[];
  summary: {
    total: number;
    valid: number;
    invalid: number;
    warnings: number;
    errorsByField: Record<string, number>;
    errorsByCode: Record<string, number>;
    errorsByRule: Record<number, number>;
  };
} {
  const results = records.map((record, index) => ({
    index,
    record,
    result: validateRecord(record),
  }));

  const errorsByField: Record<string, number> = {};
  const errorsByCode: Record<string, number> = {};
  const errorsByRule: Record<number, number> = {};

  for (const r of results) {
    for (const err of r.result.errors) {
      errorsByField[err.field] = (errorsByField[err.field] || 0) + 1;
      errorsByCode[err.code] = (errorsByCode[err.code] || 0) + 1;
      if (err.ruleNumber) {
        errorsByRule[err.ruleNumber] = (errorsByRule[err.ruleNumber] || 0) + 1;
      }
    }
  }

  return {
    results,
    summary: {
      total: records.length,
      valid: results.filter(r => r.result.valid).length,
      invalid: results.filter(r => !r.result.valid).length,
      warnings: results.filter(r => r.result.warningCount > 0).length,
      errorsByField,
      errorsByCode,
      errorsByRule,
    },
  };
}

/**
 * Get validation rules for display/documentation
 */
export function getValidationRules(): {
  requiredFields: typeof REQUIRED_FIELDS;
  codeTables: { field: string; segment: string; fieldNum: string; validCodes: string[]; ruleNum: number }[];
  formatRules: { field: string; pattern: string; example: string; ruleNum: number }[];
} {
  return {
    requiredFields: REQUIRED_FIELDS,
    codeTables: Object.entries(CODE_TABLES).map(([field, info]) => ({
      field,
      segment: info.segment,
      fieldNum: info.fieldNum,
      validCodes: info.options.map(o => o.code),
      ruleNum: info.ruleNum,
    })),
    formatRules: [
      { field: 'ssn', pattern: '9 digits, no dashes', example: '123456789', ruleNum: 4 },
      { field: 'dob', pattern: 'YYYYMMDD', example: '19850315', ruleNum: 5 },
      { field: 'medicaid_number', pattern: '12 digits', example: '123456789012', ruleNum: 6 },
      { field: 'phone', pattern: '10 digits', example: '7035551234', ruleNum: 7 },
      { field: 'email', pattern: 'user@domain.com', example: 'patient@email.com', ruleNum: 8 },
      { field: 'zip', pattern: '5 or 9 digits', example: '22030', ruleNum: 12 },
      { field: 'admission_date', pattern: 'YYYYMMDD', example: '20260115', ruleNum: 46 },
      { field: 'discharge_date', pattern: 'YYYYMMDD', example: '20260125', ruleNum: 47 },
      { field: 'consumer_id', pattern: 'Max 10 alphanumeric', example: 'CSB-12345', ruleNum: 17 },
      { field: 'first_name', pattern: '1-50 chars, letters only', example: 'John', ruleNum: 2 },
      { field: 'last_name', pattern: '1-50 chars, letters only', example: 'Smith', ruleNum: 3 },
    ],
  };
}
