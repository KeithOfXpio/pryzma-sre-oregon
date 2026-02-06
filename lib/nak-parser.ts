// Pryzma SRE - NAK (Negative Acknowledgment) Parser
// Parses HL7 ACK/NAK responses from Virginia DBHDS
// ERR segment format: ERR|{Location}||{ErrorCode}|{Severity}|{ShortDesc}|||{DetailedMsg}|{StaffID}

/**
 * Parsed error from NAK ERR segment
 */
export interface ParsedNakError {
  segment: string;           // e.g., "PID"
  sequence: string;          // Segment sequence number
  field: string;             // e.g., "PID-2" or "2"
  repetition?: string;       // Field repetition
  component?: string;        // Component within field
  error_code: string;        // DBHDS error code (e.g., "101")
  severity: 'FATAL' | 'WARNING';
  short_description: string;
  detailed_message: string;
  staff_id?: string;
  raw_location: string;      // Original ERR.1 value
}

/**
 * Parsed NAK response containing all errors
 */
export interface ParsedNakResponse {
  message_control_id: string;
  ack_code: 'AA' | 'AE' | 'AR';
  ack_message: string;
  message_type?: string;     // Original message type (A01, A03, etc.)
  sending_facility?: string;
  receiving_facility?: string;
  timestamp?: string;
  errors: ParsedNakError[];
  raw_message: string;
}

/**
 * ACK code meanings
 */
export const ACK_CODES = {
  'AA': 'Acknowledged Accepted - Message processed successfully',
  'AE': 'Acknowledged Error - Message processed with warnings',
  'AR': 'Acknowledged Rejected - Message NOT processed (fatal errors)',
} as const;

/**
 * Common DBHDS error codes with descriptions
 * Based on DBHDS Business Rules document
 */
export const DBHDS_ERROR_CODES: Record<string, { description: string; fix_hint: string }> = {
  '101': {
    description: 'Consumer ID/Patient ID is missing',
    fix_hint: 'Add Consumer ID in NextGen Patient Demographics (PID-2)',
  },
  '102': {
    description: 'Consumer ID format invalid',
    fix_hint: 'Consumer ID must be alphanumeric, no special characters',
  },
  '103': {
    description: 'Patient name is missing',
    fix_hint: 'Add First and Last name in NextGen Patient Demographics',
  },
  '104': {
    description: 'Date of Birth is missing or invalid',
    fix_hint: 'Enter valid DOB in NextGen (format: YYYYMMDD)',
  },
  '105': {
    description: 'Gender code is missing or invalid',
    fix_hint: 'Select valid gender in NextGen: 01A=Male, 02A=Female, 03A=Non-binary, 04A=Other',
  },
  '106': {
    description: 'Race code is invalid',
    fix_hint: 'Select valid race code from DBHDS table in NextGen',
  },
  '107': {
    description: 'Hispanic origin code is invalid',
    fix_hint: 'Select valid Hispanic origin code: 01A=Yes, 02A=No, 98A=Unknown',
  },
  '108': {
    description: 'SSN format invalid',
    fix_hint: 'SSN must be 9 digits, no dashes (or leave blank)',
  },
  '201': {
    description: 'Visit number is missing',
    fix_hint: 'Ensure visit has a unique visit number in NextGen',
  },
  '202': {
    description: 'Admission date is missing or invalid',
    fix_hint: 'Enter valid admission date in NextGen Visit',
  },
  '203': {
    description: 'Discharge date is missing for A03 message',
    fix_hint: 'Enter discharge date in NextGen for discharge records',
  },
  '204': {
    description: 'Discharge status is missing or invalid',
    fix_hint: 'Select valid discharge status code in NextGen',
  },
  '205': {
    description: 'Discharge date before admission date',
    fix_hint: 'Correct dates - discharge must be on or after admission',
  },
  '301': {
    description: 'Type of residence code is invalid',
    fix_hint: 'Select valid residence code in NextGen BH Assessment',
  },
  '302': {
    description: 'Education level code is invalid',
    fix_hint: 'Select valid education code in NextGen BH Assessment',
  },
  '303': {
    description: 'Employment status code is invalid',
    fix_hint: 'Select valid employment code in NextGen BH Assessment',
  },
  '304': {
    description: 'Primary drug type is missing or invalid',
    fix_hint: 'Select valid drug type code in NextGen Substance Use section',
  },
  '305': {
    description: 'Drug use method code is invalid',
    fix_hint: 'Select valid method code: 01A=Oral, 02A=Smoking, 03A=Inhalation, 04A=Injection',
  },
  '306': {
    description: 'Drug use frequency code is invalid',
    fix_hint: 'Select valid frequency code in NextGen',
  },
  '307': {
    description: 'Age at first use is invalid',
    fix_hint: 'Enter valid age (1-99) or 00=Unknown in NextGen',
  },
  '308': {
    description: 'Secondary drug requires primary drug',
    fix_hint: 'Add primary drug before secondary drug in NextGen',
  },
  '309': {
    description: 'Tertiary drug requires secondary drug',
    fix_hint: 'Add secondary drug before tertiary drug in NextGen',
  },
  '310': {
    description: 'Pregnancy status invalid for male patient',
    fix_hint: 'Set pregnancy status to N/A (96A) for male patients',
  },
  '311': {
    description: 'SMI/SED status code is invalid',
    fix_hint: 'Select valid SMI/SED code in NextGen BH Assessment',
  },
  '312': {
    description: 'System transaction type is missing',
    fix_hint: 'Set transaction type: A=Add, C=Change, D=Delete',
  },
  '401': {
    description: 'Diagnosis code is missing',
    fix_hint: 'Add at least one ICD-10 diagnosis in NextGen',
  },
  '402': {
    description: 'Diagnosis code format invalid',
    fix_hint: 'Use valid ICD-10 format (e.g., F10.20)',
  },
  '403': {
    description: 'Diagnosis type is missing (V2.1 requirement)',
    fix_hint: 'Set DG1-6 Diagnosis Type: A=Admitting, F=Final, W=Working, D=Discharge',
  },
  '501': {
    description: 'Insurance plan ID is invalid',
    fix_hint: 'Select valid insurance plan in NextGen Insurance section',
  },
  '601': {
    description: 'Preadmission screening data missing (V2.1 requirement)',
    fix_hint: 'Complete ZBB preadmission screening in NextGen',
  },
  '602': {
    description: 'Sexual orientation is missing (V2.1 requirement)',
    fix_hint: 'Set ZAA-24 Sexual Orientation in NextGen BH Assessment',
  },
};

/**
 * Parse a single ERR segment location field (ERR.1)
 * Format: Segment^Sequence^Field^Repetition^Component
 * Example: PID^1^2^1^1 means PID segment, sequence 1, field 2, rep 1, component 1
 */
function parseErrorLocation(location: string): {
  segment: string;
  sequence: string;
  field: string;
  repetition?: string;
  component?: string;
} {
  const parts = location.split('^');
  return {
    segment: parts[0] || 'UNK',
    sequence: parts[1] || '1',
    field: parts[2] || '0',
    repetition: parts[3] || undefined,
    component: parts[4] || undefined,
  };
}

/**
 * Parse a single ERR segment
 * Format: ERR|{Location}||{ErrorCode}|{Severity}|{ShortDesc}|||{DetailedMsg}|{StaffID}
 */
function parseErrSegment(errLine: string): ParsedNakError | null {
  // Split by | but be careful with empty fields
  const fields = errLine.split('|');

  if (fields[0] !== 'ERR') {
    return null;
  }

  // ERR.1 = Location (index 1)
  const rawLocation = fields[1] || '';
  const location = parseErrorLocation(rawLocation);

  // ERR.3 = Error Code (index 3)
  const errorCode = fields[3] || 'UNK';

  // ERR.4 = Severity (index 4)
  const severityCode = fields[4] || 'F';
  const severity: 'FATAL' | 'WARNING' = severityCode === 'W' ? 'WARNING' : 'FATAL';

  // ERR.5 = Short Description (index 5)
  const shortDesc = fields[5] || '';

  // ERR.8 = Detailed Message (index 8)
  const detailedMsg = fields[8] || shortDesc;

  // ERR.9 = Staff ID (index 9)
  const staffId = fields[9] || undefined;

  return {
    segment: location.segment,
    sequence: location.sequence,
    field: `${location.segment}-${location.field}`,
    repetition: location.repetition,
    component: location.component,
    error_code: errorCode,
    severity,
    short_description: shortDesc,
    detailed_message: detailedMsg,
    staff_id: staffId,
    raw_location: rawLocation,
  };
}

/**
 * Parse MSH segment to extract message metadata
 */
function parseMshSegment(mshLine: string): {
  sendingFacility?: string;
  receivingFacility?: string;
  messageType?: string;
  messageControlId?: string;
  timestamp?: string;
} {
  const fields = mshLine.split('|');

  return {
    sendingFacility: fields[3] || undefined,
    receivingFacility: fields[5] || undefined,
    messageType: fields[8] || undefined, // e.g., ACK^A01
    messageControlId: fields[9] || undefined,
    timestamp: fields[6] || undefined,
  };
}

/**
 * Parse MSA segment to extract ACK code and message
 * Format: MSA|{AckCode}|{MessageControlId}|{TextMessage}
 */
function parseMsaSegment(msaLine: string): {
  ackCode: 'AA' | 'AE' | 'AR';
  messageControlId: string;
  textMessage: string;
} {
  const fields = msaLine.split('|');

  const ackCodeRaw = fields[1] || 'AR';
  const ackCode = (['AA', 'AE', 'AR'].includes(ackCodeRaw) ? ackCodeRaw : 'AR') as 'AA' | 'AE' | 'AR';

  return {
    ackCode,
    messageControlId: fields[2] || '',
    textMessage: fields[3] || '',
  };
}

/**
 * Parse a complete HL7 ACK/NAK response from DBHDS
 *
 * @param rawHl7 - Raw HL7 message string (segments separated by \r, \n, or \r\n)
 * @returns Parsed NAK response with all errors extracted
 *
 * @example
 * const nak = parseNakResponse(`
 * MSH|^~\\&|CSBDX|DBHDS|CREDIBLE|01A|20240212140822||ACK^A01|1817457|P|2.8
 * MSA|AR|1817457|This message was rejected with one or more fatal errors.
 * ERR|PID^1^2^1^1^||101|F|ConsumerID missing|||PID 0201 - ConsumerID required|1131
 * `);
 */
export function parseNakResponse(rawHl7: string): ParsedNakResponse {
  // Normalize line endings and split into segments
  const lines = rawHl7
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map(line => line.trim())
    .filter(line => line.length > 0);

  let messageControlId = '';
  let ackCode: 'AA' | 'AE' | 'AR' = 'AR';
  let ackMessage = '';
  let messageType: string | undefined;
  let sendingFacility: string | undefined;
  let receivingFacility: string | undefined;
  let timestamp: string | undefined;
  const errors: ParsedNakError[] = [];

  for (const line of lines) {
    const segmentType = line.substring(0, 3);

    switch (segmentType) {
      case 'MSH': {
        const msh = parseMshSegment(line);
        messageControlId = msh.messageControlId || messageControlId;
        messageType = msh.messageType;
        sendingFacility = msh.sendingFacility;
        receivingFacility = msh.receivingFacility;
        timestamp = msh.timestamp;
        break;
      }
      case 'MSA': {
        const msa = parseMsaSegment(line);
        ackCode = msa.ackCode;
        messageControlId = msa.messageControlId || messageControlId;
        ackMessage = msa.textMessage;
        break;
      }
      case 'ERR': {
        const err = parseErrSegment(line);
        if (err) {
          errors.push(err);
        }
        break;
      }
    }
  }

  return {
    message_control_id: messageControlId,
    ack_code: ackCode,
    ack_message: ackMessage,
    message_type: messageType,
    sending_facility: sendingFacility,
    receiving_facility: receivingFacility,
    timestamp,
    errors,
    raw_message: rawHl7,
  };
}

/**
 * Check if an ACK response is a NAK (rejection)
 */
export function isNak(response: ParsedNakResponse): boolean {
  return response.ack_code === 'AR';
}

/**
 * Check if an ACK response has warnings (AE)
 */
export function hasWarnings(response: ParsedNakResponse): boolean {
  return response.ack_code === 'AE';
}

/**
 * Check if an ACK response is fully successful (AA)
 */
export function isSuccess(response: ParsedNakResponse): boolean {
  return response.ack_code === 'AA';
}

/**
 * Get fix hint for a DBHDS error code
 */
export function getFixHint(errorCode: string): string {
  const errorInfo = DBHDS_ERROR_CODES[errorCode];
  return errorInfo?.fix_hint || `Contact DBHDS support for error code ${errorCode}`;
}

/**
 * Get description for a DBHDS error code
 */
export function getErrorDescription(errorCode: string): string {
  const errorInfo = DBHDS_ERROR_CODES[errorCode];
  return errorInfo?.description || `Unknown DBHDS error code: ${errorCode}`;
}

/**
 * Enrich parsed errors with fix hints from our error code database
 */
export function enrichErrorsWithHints(errors: ParsedNakError[]): Array<ParsedNakError & { fix_hint: string }> {
  return errors.map(error => ({
    ...error,
    fix_hint: getFixHint(error.error_code),
  }));
}

/**
 * Parse multiple NAK responses from a batch file
 * Assumes each message is separated by a blank line or file separator
 */
export function parseNakBatch(rawBatch: string): ParsedNakResponse[] {
  // Split by double newlines or MSH segments
  const messages = rawBatch
    .split(/(?=MSH\|)/)
    .map(msg => msg.trim())
    .filter(msg => msg.startsWith('MSH|'));

  return messages.map(parseNakResponse);
}

/**
 * Format a NAK error for display in the UI or fix file
 */
export function formatNakErrorForDisplay(error: ParsedNakError): string {
  const errorInfo = DBHDS_ERROR_CODES[error.error_code];
  const severity = error.severity === 'FATAL' ? '[FATAL]' : '[WARNING]';

  let display = `${severity} ${error.field}: ${error.detailed_message}`;

  if (errorInfo) {
    display += `\n  Fix: ${errorInfo.fix_hint}`;
  }

  return display;
}
