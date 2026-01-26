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
 * ERR segment format (HL7 2.8):
 * ERR|Error Code and Location|Error Location|HL7 Error Code|Severity|Application Error Code|Application Error Parameter|Diagnostic Information|...
 */
function parseErrorSegment(segment: AckSegment): AckError {
  const fields = segment.fields;

  // ERR-2: Error Location (Segment^Sequence^Field^Component)
  const errorLocation = fields[2] || '';
  const locationParts = errorLocation.split('^');

  const errorSegment = locationParts[0] || null;
  const errorField = locationParts[2] || null;
  const errorComponent = locationParts[3] || null;

  // ERR-3: HL7 Error Code
  const errorCodeField = fields[3] || '';
  const errorCode = errorCodeField.split('^')[0] || null;

  // ERR-4: Severity (W=Warning, E=Error, F=Fatal, I=Information)
  const severityCode = fields[4] || 'E';
  const severityMap: Record<string, AckError['severity']> = {
    'F': 'fatal',
    'E': 'error',
    'W': 'warning',
    'I': 'info',
  };
  const severity = severityMap[severityCode] || 'error';

  // ERR-5: Application Error Code
  const appErrorCode = fields[5] || '';

  // ERR-7: Diagnostic Information (free text description)
  const diagnosticInfo = fields[7] || '';

  // Build error message
  let errorMessage = diagnosticInfo;
  if (!errorMessage && appErrorCode) {
    errorMessage = `Application Error: ${appErrorCode}`;
  }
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
 * Map ERR segment field location to our field names
 */
export function mapSegmentFieldToName(segment: string | null, field: string | null): string | null {
  if (!segment || !field) return null;

  const fieldMap: Record<string, Record<string, string>> = {
    'PID': {
      '2': 'consumer_id',
      '3': 'patient_identifier',
      '5': 'name',
      '5.1': 'last_name',
      '5.2': 'first_name',
      '7': 'dob',
      '8': 'gender',
      '10': 'race',
      '11': 'address',
      '13': 'phone',
      '19': 'ssn',
      '22': 'hispanic_origin',
      '27': 'military_status',
    },
    'PV1': {
      '2': 'patient_class',
      '16': 'referral_source',
      '36': 'discharge_status',
      '44': 'admission_date',
      '45': 'discharge_date',
    },
    'ZAA': {
      '1': 'type_of_residence',
      '2': 'school_attendance',
      '3': 'education',
      '4': 'employment',
      '5': 'prior_episodes',
      '6': 'primary_drug',
      '7': 'primary_drug_method',
      '8': 'primary_drug_frequency',
      '9': 'primary_drug_age_first_use',
      '10': 'secondary_drug',
      '22': 'iv_drug_use',
      '28': 'pregnant',
      '33': 'gender_identity',
      '34': 'smi_sed',
    },
    'IN1': {
      '15': 'insurance_type',
    },
  };

  return fieldMap[segment]?.[field] || `${segment}-${field}`;
}
