// DBHDS Pre-Validation Engine
// Validates records BEFORE submission to catch errors early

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
  insuranceTypeOptions,
  LookupOption,
} from './lookups';

// Validation result types
export type ValidationSeverity = 'FATAL' | 'WARNING' | 'INFO';

export interface ValidationError {
  field: string;
  segment: string;
  code: string;
  message: string;
  severity: ValidationSeverity;
  currentValue: string | null;
  validValues?: string[];
  suggestedFix?: string;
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
  patient_class?: string;
  referral_source?: string;
  admission_date?: string;
  discharge_date?: string;
  discharge_status?: string;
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
  iv_drug_use?: string;
  pregnant?: string;
  gender_identity?: string;
  smi_sed?: string;
  insurance_type?: string;
  [key: string]: string | undefined;
}

// Code table mappings for validation
const CODE_TABLES: Record<string, { options: LookupOption[]; segment: string; fieldNum: string }> = {
  gender: { options: genderOptions, segment: 'PID', fieldNum: '8' },
  race: { options: raceOptions, segment: 'PID', fieldNum: '10' },
  hispanic_origin: { options: hispanicOptions, segment: 'PID', fieldNum: '22' },
  military_status: { options: militaryStatusOptions, segment: 'PID', fieldNum: '27' },
  patient_class: { options: patientClassOptions, segment: 'PV1', fieldNum: '2' },
  referral_source: { options: referralSourceOptions, segment: 'PV1', fieldNum: '16' },
  discharge_status: { options: dischargeStatusOptions, segment: 'PV1', fieldNum: '36' },
  type_of_residence: { options: typeOfResidenceOptions, segment: 'ZAA', fieldNum: '1' },
  school_attendance: { options: schoolAttendanceOptions, segment: 'ZAA', fieldNum: '2' },
  education: { options: educationOptions, segment: 'ZAA', fieldNum: '3' },
  employment: { options: employmentOptions, segment: 'ZAA', fieldNum: '4' },
  prior_episodes: { options: priorEpisodesOptions, segment: 'ZAA', fieldNum: '5' },
  primary_drug: { options: drugTypeOptions, segment: 'ZAA', fieldNum: '6' },
  primary_drug_method: { options: methodOfUseOptions, segment: 'ZAA', fieldNum: '7' },
  primary_drug_frequency: { options: frequencyOfUseOptions, segment: 'ZAA', fieldNum: '8' },
  primary_drug_age_first_use: { options: ageFirstUseOptions, segment: 'ZAA', fieldNum: '9' },
  secondary_drug: { options: drugTypeOptions, segment: 'ZAA', fieldNum: '10' },
  secondary_drug_method: { options: methodOfUseOptions, segment: 'ZAA', fieldNum: '11' },
  secondary_drug_frequency: { options: frequencyOfUseOptions, segment: 'ZAA', fieldNum: '12' },
  secondary_drug_age_first_use: { options: ageFirstUseOptions, segment: 'ZAA', fieldNum: '13' },
  tertiary_drug: { options: drugTypeOptions, segment: 'ZAA', fieldNum: '14' },
  tertiary_drug_method: { options: methodOfUseOptions, segment: 'ZAA', fieldNum: '15' },
  tertiary_drug_frequency: { options: frequencyOfUseOptions, segment: 'ZAA', fieldNum: '16' },
  tertiary_drug_age_first_use: { options: ageFirstUseOptions, segment: 'ZAA', fieldNum: '17' },
  iv_drug_use: { options: yesNoOptions, segment: 'ZAA', fieldNum: '22' },
  pregnant: { options: yesNoOptions, segment: 'ZAA', fieldNum: '28' },
  gender_identity: { options: genderIdentityOptions, segment: 'ZAA', fieldNum: '33' },
  smi_sed: { options: smiSedOptions, segment: 'ZAA', fieldNum: '34' },
  insurance_type: { options: insuranceTypeOptions, segment: 'IN1', fieldNum: '15' },
};

// Required fields by message type
const REQUIRED_FIELDS: Record<string, { field: string; segment: string; fieldNum: string; label: string }[]> = {
  A01: [
    { field: 'consumer_id', segment: 'PID', fieldNum: '2', label: 'Consumer ID' },
    { field: 'first_name', segment: 'PID', fieldNum: '5.2', label: 'First Name' },
    { field: 'last_name', segment: 'PID', fieldNum: '5.1', label: 'Last Name' },
    { field: 'dob', segment: 'PID', fieldNum: '7', label: 'Date of Birth' },
    { field: 'gender', segment: 'PID', fieldNum: '8', label: 'Gender' },
    { field: 'admission_date', segment: 'PV1', fieldNum: '44', label: 'Admission Date' },
  ],
  A03: [
    { field: 'consumer_id', segment: 'PID', fieldNum: '2', label: 'Consumer ID' },
    { field: 'first_name', segment: 'PID', fieldNum: '5.2', label: 'First Name' },
    { field: 'last_name', segment: 'PID', fieldNum: '5.1', label: 'Last Name' },
    { field: 'dob', segment: 'PID', fieldNum: '7', label: 'Date of Birth' },
    { field: 'gender', segment: 'PID', fieldNum: '8', label: 'Gender' },
    { field: 'admission_date', segment: 'PV1', fieldNum: '44', label: 'Admission Date' },
    { field: 'discharge_date', segment: 'PV1', fieldNum: '45', label: 'Discharge Date' },
    { field: 'discharge_status', segment: 'PV1', fieldNum: '36', label: 'Discharge Status' },
  ],
  A08: [
    { field: 'consumer_id', segment: 'PID', fieldNum: '2', label: 'Consumer ID' },
    { field: 'first_name', segment: 'PID', fieldNum: '5.2', label: 'First Name' },
    { field: 'last_name', segment: 'PID', fieldNum: '5.1', label: 'Last Name' },
  ],
};

// Format validation patterns
const FORMAT_PATTERNS = {
  ssn: /^\d{9}$/,
  date: /^\d{8}$/, // YYYYMMDD
  phone: /^(\(\d{3}\)\d{3}-\d{4}|\d{10})$/,
  zip: /^(\d{5}|\d{9})$/,
};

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

  // 3. Validate formats
  validateFormats(record, errors, warnings);

  // 4. Cross-field validations
  validateCrossFieldRules(record, errors, warnings);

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
        code: `DBHDS_REQ_${req.segment}_${req.fieldNum}`,
        message: `${req.label} is required for ${messageType} messages`,
        severity: 'FATAL',
        currentValue: value || null,
        suggestedFix: `Enter a valid ${req.label}`,
      });
    }
  }
}

/**
 * Validate code table values
 */
function validateCodeTables(
  record: RecordToValidate,
  errors: ValidationError[],
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _warnings: ValidationError[]
): void {
  for (const [fieldName, tableInfo] of Object.entries(CODE_TABLES)) {
    const value = record[fieldName];

    // Skip if empty (required field check handles missing values)
    if (!value || value.trim() === '') continue;

    const validCodes = tableInfo.options.map(o => o.code);

    if (!validCodes.includes(value)) {
      // Generate suggested fix based on common mistakes
      const suggestedFix = getSuggestedCode(value, tableInfo.options);

      errors.push({
        field: fieldName,
        segment: tableInfo.segment,
        code: `DBHDS_CODE_${tableInfo.segment}_${tableInfo.fieldNum}`,
        message: `Invalid ${fieldName.replace(/_/g, ' ')} code: "${value}"`,
        severity: 'FATAL',
        currentValue: value,
        validValues: validCodes,
        suggestedFix: suggestedFix
          ? `Did you mean "${suggestedFix.code}" (${suggestedFix.description})?`
          : `Must be one of: ${validCodes.slice(0, 5).join(', ')}${validCodes.length > 5 ? '...' : ''}`,
      });
    }
  }
}

/**
 * Validate field formats (SSN, dates, phone, etc.)
 */
function validateFormats(
  record: RecordToValidate,
  errors: ValidationError[],
  warnings: ValidationError[]
): void {
  // SSN format (9 digits, no dashes)
  if (record.ssn && record.ssn.trim() !== '') {
    const cleanSSN = record.ssn.replace(/[-\s]/g, '');
    if (!FORMAT_PATTERNS.ssn.test(cleanSSN)) {
      errors.push({
        field: 'ssn',
        segment: 'PID',
        code: 'DBHDS_FMT_SSN',
        message: `SSN must be exactly 9 digits with no dashes. Got: "${record.ssn}"`,
        severity: 'FATAL',
        currentValue: record.ssn,
        suggestedFix: cleanSSN.length === 9 ? cleanSSN : 'Enter 9-digit SSN without dashes (e.g., 123456789)',
      });
    }
  }

  // Date of Birth format (YYYYMMDD)
  if (record.dob && record.dob.trim() !== '') {
    if (!FORMAT_PATTERNS.date.test(record.dob)) {
      const suggestedDate = formatDateToYYYYMMDD(record.dob);
      errors.push({
        field: 'dob',
        segment: 'PID',
        code: 'DBHDS_FMT_DOB',
        message: `Date of Birth must be in YYYYMMDD format. Got: "${record.dob}"`,
        severity: 'FATAL',
        currentValue: record.dob,
        suggestedFix: suggestedDate || 'Enter date as YYYYMMDD (e.g., 19850315 for March 15, 1985)',
      });
    } else {
      // Validate date is reasonable
      const dateWarning = validateDateReasonable(record.dob, 'Date of Birth');
      if (dateWarning) warnings.push(dateWarning);
    }
  }

  // Admission Date format
  if (record.admission_date && record.admission_date.trim() !== '') {
    if (!FORMAT_PATTERNS.date.test(record.admission_date)) {
      const suggestedDate = formatDateToYYYYMMDD(record.admission_date);
      errors.push({
        field: 'admission_date',
        segment: 'PV1',
        code: 'DBHDS_FMT_ADMIT_DATE',
        message: `Admission Date must be in YYYYMMDD format. Got: "${record.admission_date}"`,
        severity: 'FATAL',
        currentValue: record.admission_date,
        suggestedFix: suggestedDate || 'Enter date as YYYYMMDD (e.g., 20260115)',
      });
    }
  }

  // Discharge Date format
  if (record.discharge_date && record.discharge_date.trim() !== '') {
    if (!FORMAT_PATTERNS.date.test(record.discharge_date)) {
      const suggestedDate = formatDateToYYYYMMDD(record.discharge_date);
      errors.push({
        field: 'discharge_date',
        segment: 'PV1',
        code: 'DBHDS_FMT_DISCH_DATE',
        message: `Discharge Date must be in YYYYMMDD format. Got: "${record.discharge_date}"`,
        severity: 'FATAL',
        currentValue: record.discharge_date,
        suggestedFix: suggestedDate || 'Enter date as YYYYMMDD (e.g., 20260125)',
      });
    }
  }

  // Phone format
  if (record.phone && record.phone.trim() !== '') {
    const cleanPhone = record.phone.replace(/[\s-]/g, '');
    if (!FORMAT_PATTERNS.phone.test(cleanPhone) && !FORMAT_PATTERNS.phone.test(record.phone)) {
      warnings.push({
        field: 'phone',
        segment: 'PID',
        code: 'DBHDS_FMT_PHONE',
        message: `Phone format should be (XXX)XXX-XXXX or 10 digits. Got: "${record.phone}"`,
        severity: 'WARNING',
        currentValue: record.phone,
        suggestedFix: cleanPhone.length === 10
          ? `(${cleanPhone.slice(0,3)})${cleanPhone.slice(3,6)}-${cleanPhone.slice(6)}`
          : 'Enter phone as (703)555-1234 or 7035551234',
      });
    }
  }

  // ZIP code format
  if (record.zip && record.zip.trim() !== '') {
    const cleanZip = record.zip.replace(/[-\s]/g, '');
    if (!FORMAT_PATTERNS.zip.test(cleanZip)) {
      warnings.push({
        field: 'zip',
        segment: 'PID',
        code: 'DBHDS_FMT_ZIP',
        message: `ZIP code must be 5 or 9 digits. Got: "${record.zip}"`,
        severity: 'WARNING',
        currentValue: record.zip,
        suggestedFix: 'Enter ZIP as 5 digits (22030) or 9 digits (220301234)',
      });
    }
  }
}

/**
 * Cross-field validation rules
 */
function validateCrossFieldRules(
  record: RecordToValidate,
  errors: ValidationError[],
  warnings: ValidationError[]
): void {
  const messageType = record.message_type || 'A01';

  // Discharge date required if discharge status is present
  if (record.discharge_status && record.discharge_status.trim() !== '' &&
      (!record.discharge_date || record.discharge_date.trim() === '')) {
    errors.push({
      field: 'discharge_date',
      segment: 'PV1',
      code: 'DBHDS_CROSS_DISCH_DATE',
      message: 'Discharge Date is required when Discharge Status is provided',
      severity: 'FATAL',
      currentValue: null,
      suggestedFix: 'Enter the discharge date in YYYYMMDD format',
    });
  }

  // Discharge status required if discharge date is present
  if (record.discharge_date && record.discharge_date.trim() !== '' &&
      (!record.discharge_status || record.discharge_status.trim() === '')) {
    errors.push({
      field: 'discharge_status',
      segment: 'PV1',
      code: 'DBHDS_CROSS_DISCH_STATUS',
      message: 'Discharge Status is required when Discharge Date is provided',
      severity: 'FATAL',
      currentValue: null,
      validValues: dischargeStatusOptions.map(o => o.code),
      suggestedFix: 'Select a valid discharge status (e.g., 01A - Treatment Completed)',
    });
  }

  // Discharge date must be >= admission date
  if (record.admission_date && record.discharge_date) {
    const admitDate = parseInt(record.admission_date, 10);
    const dischDate = parseInt(record.discharge_date, 10);
    if (dischDate < admitDate) {
      errors.push({
        field: 'discharge_date',
        segment: 'PV1',
        code: 'DBHDS_CROSS_DATE_ORDER',
        message: `Discharge Date (${record.discharge_date}) cannot be before Admission Date (${record.admission_date})`,
        severity: 'FATAL',
        currentValue: record.discharge_date,
        suggestedFix: `Discharge date must be on or after ${record.admission_date}`,
      });
    }
  }

  // A03 (Discharge) requires discharge info
  if (messageType === 'A03') {
    if (!record.discharge_date || record.discharge_date.trim() === '') {
      // Already handled in required fields, but add context
    }
    if (!record.discharge_status || record.discharge_status.trim() === '') {
      // Already handled in required fields
    }
  }

  // Primary drug method required if primary drug is not "None" or "N/A"
  if (record.primary_drug && !['01A', '96A'].includes(record.primary_drug)) {
    if (!record.primary_drug_method || record.primary_drug_method.trim() === '') {
      warnings.push({
        field: 'primary_drug_method',
        segment: 'ZAA',
        code: 'DBHDS_CROSS_DRUG_METHOD',
        message: 'Method of use is recommended when a primary drug is specified',
        severity: 'WARNING',
        currentValue: null,
        suggestedFix: 'Select a method of use (e.g., 01A - Oral, 02A - Smoking)',
      });
    }
  }

  // Pregnant only valid for female
  if (record.pregnant && record.pregnant !== '96A' && record.gender === '01A') {
    warnings.push({
      field: 'pregnant',
      segment: 'ZAA',
      code: 'DBHDS_CROSS_PREGNANT',
      message: 'Pregnant field should be "Not Applicable" (96A) for male patients',
      severity: 'WARNING',
      currentValue: record.pregnant,
      suggestedFix: '96A',
    });
  }
}

/**
 * Helper: Suggest a code based on common mistakes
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
  };

  const mappedCode = commonMappings[lowerValue];
  if (mappedCode) {
    return options.find(o => o.code === mappedCode) || null;
  }

  return null;
}

/**
 * Helper: Try to format various date formats to YYYYMMDD
 */
function formatDateToYYYYMMDD(dateStr: string): string | null {
  // Already correct format
  if (/^\d{8}$/.test(dateStr)) return dateStr;

  // Try common formats
  const cleanDate = dateStr.replace(/[\/\-\.]/g, '');

  // MMDDYYYY
  if (/^\d{8}$/.test(cleanDate) && parseInt(cleanDate.slice(0, 2), 10) <= 12) {
    const mm = cleanDate.slice(0, 2);
    const dd = cleanDate.slice(2, 4);
    const yyyy = cleanDate.slice(4, 8);
    return `${yyyy}${mm}${dd}`;
  }

  // Try parsing ISO format or other standard formats
  try {
    const parsed = new Date(dateStr);
    if (!isNaN(parsed.getTime())) {
      const yyyy = parsed.getFullYear().toString();
      const mm = (parsed.getMonth() + 1).toString().padStart(2, '0');
      const dd = parsed.getDate().toString().padStart(2, '0');
      return `${yyyy}${mm}${dd}`;
    }
  } catch {
    // Ignore parsing errors
  }

  return null;
}

/**
 * Helper: Check if date is reasonable (not in future, not too old)
 */
function validateDateReasonable(dateStr: string, fieldLabel: string): ValidationError | null {
  const year = parseInt(dateStr.slice(0, 4), 10);
  const month = parseInt(dateStr.slice(4, 6), 10);
  const day = parseInt(dateStr.slice(6, 8), 10);

  const date = new Date(year, month - 1, day);
  const now = new Date();

  // Future date
  if (date > now) {
    return {
      field: fieldLabel.toLowerCase().replace(/ /g, '_'),
      segment: 'PID',
      code: 'DBHDS_DATE_FUTURE',
      message: `${fieldLabel} is in the future: ${dateStr}`,
      severity: 'WARNING',
      currentValue: dateStr,
      suggestedFix: 'Verify the date is correct',
    };
  }

  // DOB too old (over 120 years)
  if (fieldLabel === 'Date of Birth' && year < now.getFullYear() - 120) {
    return {
      field: 'dob',
      segment: 'PID',
      code: 'DBHDS_DATE_OLD',
      message: `${fieldLabel} appears unreasonably old: ${dateStr}`,
      severity: 'WARNING',
      currentValue: dateStr,
      suggestedFix: 'Verify the date is correct',
    };
  }

  // Invalid month/day
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return {
      field: fieldLabel.toLowerCase().replace(/ /g, '_'),
      segment: 'PID',
      code: 'DBHDS_DATE_INVALID',
      message: `${fieldLabel} has invalid month or day: ${dateStr}`,
      severity: 'WARNING',
      currentValue: dateStr,
      suggestedFix: 'Enter valid YYYYMMDD date',
    };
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
  };
} {
  const results = records.map((record, index) => ({
    index,
    record,
    result: validateRecord(record),
  }));

  const errorsByField: Record<string, number> = {};
  const errorsByCode: Record<string, number> = {};

  for (const r of results) {
    for (const err of r.result.errors) {
      errorsByField[err.field] = (errorsByField[err.field] || 0) + 1;
      errorsByCode[err.code] = (errorsByCode[err.code] || 0) + 1;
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
    },
  };
}

/**
 * Get validation rules for display/documentation
 */
export function getValidationRules(): {
  requiredFields: typeof REQUIRED_FIELDS;
  codeTables: { field: string; segment: string; fieldNum: string; validCodes: string[] }[];
  formatRules: { field: string; pattern: string; example: string }[];
} {
  return {
    requiredFields: REQUIRED_FIELDS,
    codeTables: Object.entries(CODE_TABLES).map(([field, info]) => ({
      field,
      segment: info.segment,
      fieldNum: info.fieldNum,
      validCodes: info.options.map(o => o.code),
    })),
    formatRules: [
      { field: 'ssn', pattern: '9 digits, no dashes', example: '123456789' },
      { field: 'dob', pattern: 'YYYYMMDD', example: '19850315' },
      { field: 'admission_date', pattern: 'YYYYMMDD', example: '20260115' },
      { field: 'discharge_date', pattern: 'YYYYMMDD', example: '20260125' },
      { field: 'phone', pattern: '(XXX)XXX-XXXX or 10 digits', example: '(703)555-1234' },
      { field: 'zip', pattern: '5 or 9 digits', example: '22030' },
    ],
  };
}
