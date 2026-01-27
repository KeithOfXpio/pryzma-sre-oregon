// HL7 ACK/NAK Parser
// Parses acknowledgment messages from DBHDS

export interface AckSegment {
  segment: string;
  fields: string[];
}

export interface ParsedAck {
  raw: string;
  messageControlId: string;
  ackCode: 'AA' | 'AE' | 'AR' | 'CA' | 'CE' | 'CR';
  ackType: 'accept' | 'error' | 'reject';
  textMessage: string | null;
  errors: AckError[];
  segments: AckSegment[];
}

export interface AckError {
  errorCode: string | null;
  errorSegment: string | null;
  errorField: string | null;
  errorComponent: string | null;
  errorMessage: string;
  severity: 'fatal' | 'error' | 'warning' | 'info';
}

// ACK code meanings
const ACK_CODES: Record<string, { type: 'accept' | 'error' | 'reject'; description: string }> = {
  'AA': { type: 'accept', description: 'Application Accept' },
  'AE': { type: 'error', description: 'Application Error' },
  'AR': { type: 'reject', description: 'Application Reject' },
  'CA': { type: 'accept', description: 'Commit Accept' },
  'CE': { type: 'error', description: 'Commit Error' },
  'CR': { type: 'reject', description: 'Commit Reject' },
};

/**
 * Parse an HL7 ACK message
 */
export function parseAckMessage(ackContent: string): ParsedAck {
  const segments = parseHL7Segments(ackContent);

  // Find MSA segment (Message Acknowledgment)
  const msaSegment = segments.find(s => s.segment === 'MSA');
  const errSegments = segments.filter(s => s.segment === 'ERR');

  // Extract ACK code and message control ID from MSA
  const ackCode = msaSegment?.fields[1] || 'AE';
  const messageControlId = msaSegment?.fields[2] || '';
  const textMessage = msaSegment?.fields[3] || null;

  // Parse errors from ERR segments
  const errors = errSegments.map(parseErrorSegment);

  // If no ERR segments but we have an error ACK code, create a generic error
  if (errors.length === 0 && ['AE', 'AR', 'CE', 'CR'].includes(ackCode)) {
    errors.push({
      errorCode: null,
      errorSegment: null,
      errorField: null,
      errorComponent: null,
      errorMessage: textMessage || 'Unknown error - no ERR segment provided',
      severity: ackCode.endsWith('R') ? 'fatal' : 'error',
    });
  }

  const ackInfo = ACK_CODES[ackCode] || { type: 'error', description: 'Unknown' };

  return {
    raw: ackContent,
    messageControlId,
    ackCode: ackCode as ParsedAck['ackCode'],
    ackType: ackInfo.type,
    textMessage,
    errors,
    segments,
  };
}

/**
 * Parse HL7 message into segments
 */
function parseHL7Segments(hl7Content: string): AckSegment[] {
  // Normalize line endings
  const content = hl7Content.replace(/\r\n/g, '\r').replace(/\n/g, '\r');
  const lines = content.split('\r').filter(line => line.trim());

  return lines.map(line => {
    const fields = line.split('|');
    return {
      segment: fields[0],
      fields: fields,
    };
  });
}

/**
 * Parse ERR segment into structured error
 * DBHDS ERR segment format (per Interface Design V1.8):
 * ERR|PID^1^2^1^1^||103|F|Short description|||Detailed message|StaffID
 *
 * ERR.1 = Error Location (Segment^Sequence^Field^Repetition^Component)
 * ERR.2 = (empty)
 * ERR.3 = HL7 Error Code (101=required missing, 103=invalid value, 207=app error)
 * ERR.4 = Severity (F=Fatal, W=Warning, I=Info)
 * ERR.5 = Application Error Code (short description)
 * ERR.6-7 = (empty)
 * ERR.8 = User Message (detailed description with rule code)
 * ERR.9 = Inform Person Indicator (Staff ID)
 */
function parseErrorSegment(segment: AckSegment): AckError {
  const fields = segment.fields;

  // ERR.1: Error Location (Segment^Sequence^Field^Repetition^Component)
  // DBHDS uses ERR.1 for location, not ERR.2
  const errorLocation = fields[1] || '';
  const locationParts = errorLocation.split('^');

  const errorSegment = locationParts[0] || null;
  const segmentSequence = locationParts[1] || null;
  const errorField = locationParts[2] || null;
  const fieldRepetition = locationParts[3] || null;
  const errorComponent = locationParts[4] || null;

  // ERR.3: HL7 Error Code
  const errorCodeField = fields[3] || '';
  const errorCode = errorCodeField.split('^')[0] || null;

  // ERR.4: Severity (F=Fatal, W=Warning, I=Info)
  const severityCode = (fields[4] || 'F').toUpperCase();
  const severityMap: Record<string, AckError['severity']> = {
    'F': 'fatal',
    'E': 'error',
    'W': 'warning',
    'I': 'info',
  };
  const severity = severityMap[severityCode] || 'error';

  // ERR.5: Application Error Code (short description)
  const appErrorCode = fields[5] || '';

  // ERR.8: User Message (detailed description) - DBHDS puts detailed message here
  const userMessage = fields[8] || '';

  // ERR.9: Inform Person Indicator (Staff ID)
  const staffId = fields[9] || '';

  // Build error message - prefer ERR.8 (detailed), fall back to ERR.5 (short)
  let errorMessage = userMessage || appErrorCode;
  if (!errorMessage && errorCode) {
    errorMessage = `HL7 Error Code: ${errorCode}`;
  }
  if (!errorMessage) {
    errorMessage = 'Unknown error';
  }

  return {
    errorCode,
    errorSegment,
    errorField,
    errorComponent,
    errorMessage,
    severity,
  };
}

/**
 * Parse a batch ACK file containing multiple ACK messages
 */
export function parseAckBatch(fileContent: string): ParsedAck[] {
  // Split by MSH segments
  const messages: string[] = [];
  let currentMessage = '';

  const lines = fileContent.replace(/\r\n/g, '\r').replace(/\n/g, '\r').split('\r');

  for (const line of lines) {
    if (line.startsWith('MSH|')) {
      if (currentMessage) {
        messages.push(currentMessage);
      }
      currentMessage = line;
    } else if (currentMessage && line.trim()) {
      currentMessage += '\r' + line;
    }
  }

  if (currentMessage) {
    messages.push(currentMessage);
  }

  return messages.map(parseAckMessage);
}

/**
 * Categorize error for rejection queue
 */
export function categorizeError(error: AckError): {
  category: string;
  priority: number;
  fixType: string | null;
} {
  const message = error.errorMessage.toLowerCase();

  // Invalid code value
  if (message.includes('invalid') && (message.includes('code') || message.includes('value'))) {
    return {
      category: 'invalid_code',
      priority: 2,
      fixType: 'select_valid_code',
    };
  }

  // Missing required field
  if (message.includes('required') || message.includes('missing')) {
    return {
      category: 'missing_field',
      priority: 2,
      fixType: 'enter_value',
    };
  }

  // Format error
  if (message.includes('format') || message.includes('length') || message.includes('pattern')) {
    return {
      category: 'format_error',
      priority: 1,
      fixType: 'reformat',
    };
  }

  // Date errors
  if (message.includes('date')) {
    return {
      category: 'date_error',
      priority: 1,
      fixType: 'fix_date',
    };
  }

  // Duplicate
  if (message.includes('duplicate')) {
    return {
      category: 'duplicate',
      priority: 0,
      fixType: 'review',
    };
  }

  // Default
  return {
    category: error.severity === 'fatal' ? 'fatal' : 'other',
    priority: error.severity === 'fatal' ? 2 : 0,
    fixType: null,
  };
}

/**
 * Generate fix suggestion based on error
 */
export function generateFixSuggestion(error: AckError, validValues?: string[]): string {
  const { category } = categorizeError(error);

  switch (category) {
    case 'invalid_code':
      if (validValues && validValues.length > 0) {
        return `Select a valid code: ${validValues.slice(0, 5).join(', ')}${validValues.length > 5 ? '...' : ''}`;
      }
      return 'Select a valid code from the DBHDS code table';

    case 'missing_field':
      return `Enter a value for ${error.errorSegment || 'the'} ${error.errorField || 'field'}`;

    case 'format_error':
      if (error.errorField?.includes('date') || error.errorMessage.toLowerCase().includes('date')) {
        return 'Enter date in YYYYMMDD format (e.g., 20260126)';
      }
      return 'Correct the format of this field';

    case 'date_error':
      return 'Enter date in YYYYMMDD format (e.g., 20260126)';

    case 'duplicate':
      return 'Review for duplicate submission - may need to be dismissed';

    default:
      return 'Review and correct this error';
  }
}

/**
 * Map ERR segment field location to our database field names
 * Per DBHDS Interface Design V1.8
 */
export function mapSegmentFieldToName(segment: string | null, field: string | null): string | null {
  if (!segment || !field) return null;

  const fieldMap: Record<string, Record<string, string>> = {
    'MSH': {
      '4': 'agency_code',
      '7': 'message_datetime',
      '9': 'message_type',
      '10': 'message_control_id',
    },
    'EVN': {
      '2': 'recorded_datetime',
      '5': 'operator_id',
      '6': 'event_occurred',
      '7': 'event_facility',
    },
    'PID': {
      '2': 'consumer_id',
      '3': 'patient_identifier',
      '5': 'name',
      '5.1': 'last_name',
      '5.2': 'first_name',
      '7': 'date_of_birth',
      '8': 'gender_code',
      '10': 'race_code',
      '11': 'address',
      '11.1': 'street_address',
      '11.3': 'city',
      '11.4': 'state',
      '11.5': 'zip_code',
      '11.9': 'county_code',
      '13': 'phone',
      '13.4': 'email',
      '19': 'ssn',
      '22': 'hispanic_origin_code',
      '27': 'military_status',
    },
    'PV1': {
      '2': 'patient_class',
      '18': 'referral_source_code',
      '19': 'visit_number',
      '36': 'discharge_status',
      '44': 'admission_date',
      '45': 'discharge_date',
    },
    'ZAA': {
      '1': 'type_of_residence',
      '2': 'school_attendance',
      '3': 'education_level',
      '4': 'employment_status',
      '5': 'prior_episodes',
      '6': 'drug_type_primary',
      '7': 'method_primary',
      '8': 'frequency_primary',
      '9': 'age_first_use_primary',
      '10': 'drug_type_secondary',
      '11': 'method_secondary',
      '12': 'frequency_secondary',
      '13': 'age_first_use_secondary',
      '14': 'drug_type_tertiary',
      '15': 'method_tertiary',
      '16': 'frequency_tertiary',
      '17': 'age_first_use_tertiary',
      '18': 'arrests_prior_30_days',
      '19': 'social_connectedness',
      '20': 'smi_sed_status',
      '21': 'system_transaction_type',
      '22': 'client_transaction_type',
      '23': 'discharge_client_transaction_type',
      '24': 'first_available_appointment',
      '25': 'female_with_dependent_children',
      '26': 'independent_living_status',
      '27': 'pregnant_status',
      '28': 'gender_identity',
    },
    'DG1': {
      '1': 'diagnosis_set_id',
      '3': 'diagnosis_code',
      '5': 'diagnosis_date',
      '5.1': 'diagnosis_start_date',
      '5.2': 'diagnosis_end_date',
      '6': 'diagnosis_type',
    },
    'PR1': {
      '1': 'procedure_set_id',
      '3': 'procedure_code',
      '3.3': 'coding_system',
      '5': 'service_date',
      '6': 'service_modality',
      '16': 'modifiers',
      '19': 'procedure_identifier',
      '20': 'procedure_action_code',
      '23': 'service_location',
    },
    'IN1': {
      '1': 'insurance_set_id',
      '2': 'insurance_plan_id',
      '3': 'insurance_company_id',
      '15': 'insurance_type',
      '36': 'medicaid_number',
    },
  };

  return fieldMap[segment]?.[field] || `${segment.toLowerCase()}_${field}`;
}

/**
 * Get human-readable field label for UI display
 */
export function getFieldLabel(segment: string | null, field: string | null): string {
  if (!segment || !field) return 'Unknown Field';

  const labelMap: Record<string, Record<string, string>> = {
    'PID': {
      '2': 'Consumer ID',
      '5': 'Patient Name',
      '5.1': 'Last Name',
      '5.2': 'First Name',
      '7': 'Date of Birth',
      '8': 'Gender',
      '10': 'Race',
      '11': 'Address',
      '13': 'Phone/Email',
      '19': 'SSN',
      '22': 'Hispanic Origin',
      '27': 'Military Status',
    },
    'PV1': {
      '2': 'Patient Class',
      '18': 'Referral Source',
      '19': 'Visit Number',
      '36': 'Discharge Status',
      '44': 'Admission Date',
      '45': 'Discharge Date',
    },
    'ZAA': {
      '1': 'Type of Residence',
      '2': 'School Attendance',
      '3': 'Education Level',
      '4': 'Employment Status',
      '5': 'Prior Episodes',
      '6': 'Primary Drug Type',
      '7': 'Primary Drug Method',
      '8': 'Primary Drug Frequency',
      '9': 'Primary Drug Age First Use',
      '10': 'Secondary Drug Type',
      '18': 'Arrests Prior 30 Days',
      '19': 'Social Connectedness',
      '20': 'SMI/SED Status',
      '21': 'System Transaction Type',
      '22': 'Client Transaction Type',
      '23': 'Discharge Client Trans Type',
      '27': 'Pregnant Status',
      '28': 'Gender Identity',
    },
    'IN1': {
      '15': 'Insurance Type',
      '36': 'Medicaid Number',
    },
  };

  return labelMap[segment]?.[field] || `${segment}.${field}`;
}
