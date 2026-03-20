/**
 * DBHDS Pre-Ingestion Validator
 *
 * Client-side enforcement of DBHDS's 10 pre-ingestion structural rules.
 * Per DBHDS Connectivity Doc V3 (Section 3): if ANY message in a batch fails,
 * the ENTIRE batch is rejected. Run this before submission to catch problems early.
 */

export interface PreIngestionError {
  rule: number;
  ruleName: string;
  messageControlId: string;
  lineNumber: number;
  segment: string;
  message: string;
  severity: 'FATAL' | 'WARNING';
}

export interface PreIngestionResult {
  valid: boolean;
  totalMessages: number;
  errors: PreIngestionError[];
  warnings: PreIngestionError[];
}

// Required segments by ADT trigger event
const REQUIRED_SEGMENTS: Record<string, string[]> = {
  'A01': ['MSH', 'EVN', 'PID', 'PV1', 'ZAA'],
  'A03': ['MSH', 'EVN', 'PID', 'PV1', 'ZAA'],
  'A05': ['MSH', 'EVN', 'PID', 'PV1'],
  'A08': ['MSH', 'EVN', 'PID', 'PV1'],
};

// Segments that may only appear once per message
const NON_REPEATABLE = new Set(['MSH', 'EVN', 'PID', 'PV1', 'ZAA']);

// Supported ADT message types
const SUPPORTED_TYPES = new Set(['A01', 'A03', 'A05', 'A08']);

/**
 * Validate an array of HL7 messages against DBHDS pre-ingestion rules.
 * @param hl7Messages Array of HL7 message strings (segments separated by \r)
 * @param validCSBIds Valid CSB IDs from customers.agency_reporting_code — loaded by caller from DB
 */
export function validatePreIngestion(
  hl7Messages: string[],
  validCSBIds: string[]
): PreIngestionResult {
  const errors: PreIngestionError[] = [];
  const warnings: PreIngestionError[] = [];

  for (const msg of hl7Messages) {
    const controlId = extractControlId(msg);
    const lines = splitSegments(msg);

    checkUnescapedBackslashes(lines, controlId, errors);
    checkApostrophesInDG1IN1(lines, controlId, errors);
    checkHtmlXmlTags(lines, controlId, errors);
    checkEmptyLines(msg, controlId, errors);
    checkRequiredSegments(lines, controlId, errors);
    checkDuplicateSegments(lines, controlId, errors);
    checkEmbeddedCarriageReturns(lines, controlId, errors);
    checkMalformedMSH(lines, controlId, errors);
    checkValidCSBId(lines, controlId, validCSBIds, errors);
    checkMessageType(lines, controlId, warnings);
  }

  return {
    valid: errors.length === 0,
    totalMessages: hl7Messages.length,
    errors,
    warnings,
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function splitSegments(msg: string): string[] {
  return msg.replace(/\r\n/g, '\r').replace(/\n/g, '\r').split('\r');
}

function extractControlId(msg: string): string {
  const lines = splitSegments(msg);
  const msh = lines.find(l => l.startsWith('MSH|'));
  if (!msh) return 'UNKNOWN';
  const fields = msh.split('|');
  return fields[9] || 'UNKNOWN';
}

function getSegmentName(line: string): string {
  return line.split('|')[0] || '';
}

function getMessageType(lines: string[]): string | null {
  const msh = lines.find(l => l.startsWith('MSH|'));
  if (!msh) return null;
  const fields = msh.split('|');
  // MSH-9 is field index 8, format ADT^A01
  const msgType = fields[8] || '';
  const parts = msgType.split('^');
  return parts[1] || null;
}

// ---------------------------------------------------------------------------
// Rule 1: Unescaped Backslash Detection
// Single backslash in non-MSH segments must be escaped as \\
// ---------------------------------------------------------------------------
function checkUnescapedBackslashes(lines: string[], controlId: string, errors: PreIngestionError[]): void {
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim() || line.startsWith('MSH|')) continue;

    // Strip valid escape sequences: \\, \F\, \S\, \T\, \R\, \E\, \H\, \N\
    const stripped = line.replace(/\\\\|\\[FSTRHEN]\\/g, '');
    if (stripped.includes('\\')) {
      errors.push({
        rule: 1,
        ruleName: 'UNESCAPED_BACKSLASH',
        messageControlId: controlId,
        lineNumber: i + 1,
        segment: getSegmentName(line),
        message: `Contains unescaped backslash character in segment ${getSegmentName(line)}`,
        severity: 'FATAL',
      });
    }
  }
}

// ---------------------------------------------------------------------------
// Rule 2: Apostrophe Restriction in DG1/IN1 Segments
// ---------------------------------------------------------------------------
function checkApostrophesInDG1IN1(lines: string[], controlId: string, errors: PreIngestionError[]): void {
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const seg = getSegmentName(line);
    if (seg !== 'DG1' && seg !== 'IN1') continue;
    if (line.includes("'")) {
      errors.push({
        rule: 2,
        ruleName: 'APOSTROPHE_IN_DG1_IN1',
        messageControlId: controlId,
        lineNumber: i + 1,
        segment: seg,
        message: `Apostrophe/single quote not allowed in ${seg} segment`,
        severity: 'FATAL',
      });
    }
  }
}

// ---------------------------------------------------------------------------
// Rule 3: HTML/XML Tag Detection
// ---------------------------------------------------------------------------
function checkHtmlXmlTags(lines: string[], controlId: string, errors: PreIngestionError[]): void {
  const tagPattern = /<[a-zA-Z][^>]*>/;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    if (tagPattern.test(line)) {
      errors.push({
        rule: 3,
        ruleName: 'HTML_XML_TAGS',
        messageControlId: controlId,
        lineNumber: i + 1,
        segment: getSegmentName(line),
        message: 'Contains HTML/XML tags which are not permitted in HL7 field values',
        severity: 'FATAL',
      });
    }
  }
}

// ---------------------------------------------------------------------------
// Rule 4: Empty Lines Between Segments
// ---------------------------------------------------------------------------
function checkEmptyLines(rawMsg: string, controlId: string, errors: PreIngestionError[]): void {
  const rawLines = rawMsg.replace(/\r\n/g, '\r').replace(/\n/g, '\r').split('\r');
  let inMessage = false;
  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i];
    if (line.startsWith('MSH|')) {
      inMessage = true;
      continue;
    }
    if (inMessage && line.trim() === '') {
      const hasMoreContent = rawLines.slice(i + 1).some(l => l.trim() !== '');
      if (hasMoreContent) {
        errors.push({
          rule: 4,
          ruleName: 'EMPTY_LINE',
          messageControlId: controlId,
          lineNumber: i + 1,
          segment: '',
          message: 'Empty line detected between segments',
          severity: 'FATAL',
        });
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Rule 5: Required Segment Validation
// ---------------------------------------------------------------------------
function checkRequiredSegments(lines: string[], controlId: string, errors: PreIngestionError[]): void {
  const msgType = getMessageType(lines);
  if (!msgType) return;

  const required = REQUIRED_SEGMENTS[msgType];
  if (!required) return;

  const presentSegments = new Set(lines.filter(l => l.trim()).map(l => getSegmentName(l)));
  const missing = required.filter(seg => !presentSegments.has(seg));

  if (missing.length > 0) {
    errors.push({
      rule: 5,
      ruleName: 'MISSING_REQUIRED_SEGMENT',
      messageControlId: controlId,
      lineNumber: 0,
      segment: 'MSH',
      message: `Control ID ${controlId} (ADT^${msgType}): Missing required segments: ${missing.join(', ')}`,
      severity: 'FATAL',
    });
  }
}

// ---------------------------------------------------------------------------
// Rule 6: Non-Repeatable Segment Duplication
// ---------------------------------------------------------------------------
function checkDuplicateSegments(lines: string[], controlId: string, errors: PreIngestionError[]): void {
  const counts = new Map<string, number>();
  for (const line of lines) {
    if (!line.trim()) continue;
    const seg = getSegmentName(line);
    counts.set(seg, (counts.get(seg) || 0) + 1);
  }

  counts.forEach((count, seg) => {
    if (NON_REPEATABLE.has(seg) && count > 1) {
      errors.push({
        rule: 6,
        ruleName: 'DUPLICATE_SEGMENT',
        messageControlId: controlId,
        lineNumber: 0,
        segment: seg,
        message: `Control ID ${controlId}: Non-repeatable segment ${seg} appears ${count} times`,
        severity: 'FATAL',
      });
    }
  });
}

// ---------------------------------------------------------------------------
// Rule 7: Embedded Carriage Return Detection
// ---------------------------------------------------------------------------
function checkEmbeddedCarriageReturns(lines: string[], controlId: string, errors: PreIngestionError[]): void {
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    // Valid segments start with 2-3 uppercase letters followed by | or digit
    if (!/^[A-Z]{2,3}[|0-9]/.test(line) && i > 0) {
      errors.push({
        rule: 7,
        ruleName: 'EMBEDDED_CARRIAGE_RETURN',
        messageControlId: controlId,
        lineNumber: i + 1,
        segment: getSegmentName(lines[i - 1] || ''),
        message: 'Contains embedded carriage return character within segment content',
        severity: 'FATAL',
      });
    }
  }
}

// ---------------------------------------------------------------------------
// Rule 8: Malformed MSH Segment
// ---------------------------------------------------------------------------
function checkMalformedMSH(lines: string[], controlId: string, errors: PreIngestionError[]): void {
  const msh = lines.find(l => l.startsWith('MSH|'));
  if (!msh) {
    errors.push({
      rule: 8,
      ruleName: 'MALFORMED_MSH',
      messageControlId: controlId,
      lineNumber: 1,
      segment: 'MSH',
      message: 'No MSH segment found',
      severity: 'FATAL',
    });
    return;
  }

  const fields = msh.split('|');
  if (fields.length < 10) {
    errors.push({
      rule: 8,
      ruleName: 'MALFORMED_MSH',
      messageControlId: controlId,
      lineNumber: lines.indexOf(msh) + 1,
      segment: 'MSH',
      message: `Malformed MSH segment - insufficient fields (found ${fields.length - 1}, need at least 9)`,
      severity: 'FATAL',
    });
  }
}

// ---------------------------------------------------------------------------
// Rule 9: Valid CSB ID Verification
// ---------------------------------------------------------------------------
function checkValidCSBId(lines: string[], controlId: string, validIds: string[], errors: PreIngestionError[]): void {
  const msh = lines.find(l => l.startsWith('MSH|'));
  if (!msh) return; // Already caught by Rule 8

  const fields = msh.split('|');
  const csbId = fields[3] || ''; // MSH-4 (Sending Facility)

  if (!csbId) {
    errors.push({
      rule: 9,
      ruleName: 'INVALID_CSB_ID',
      messageControlId: controlId,
      lineNumber: lines.indexOf(msh) + 1,
      segment: 'MSH',
      message: 'MSH-4 (Sending Facility / CSB ID) is empty',
      severity: 'FATAL',
    });
    return;
  }

  if (validIds.length > 0 && !validIds.includes(csbId)) {
    errors.push({
      rule: 9,
      ruleName: 'INVALID_CSB_ID',
      messageControlId: controlId,
      lineNumber: lines.indexOf(msh) + 1,
      segment: 'MSH',
      message: `Unknown CSB ID: ${csbId}`,
      severity: 'FATAL',
    });
  }
}

// ---------------------------------------------------------------------------
// Rule 10: Unsupported Message Type Warning (Non-Blocking)
// ---------------------------------------------------------------------------
function checkMessageType(lines: string[], controlId: string, warnings: PreIngestionError[]): void {
  const msgType = getMessageType(lines);
  if (!msgType) return;

  if (!SUPPORTED_TYPES.has(msgType)) {
    warnings.push({
      rule: 10,
      ruleName: 'UNSUPPORTED_MESSAGE_TYPE',
      messageControlId: controlId,
      lineNumber: 1,
      segment: 'MSH',
      message: `Message type(s) [${msgType}] are not officially supported by DBHDS. Supported types are: A01, A03, A05, and A08.`,
      severity: 'WARNING',
    });
  }
}
