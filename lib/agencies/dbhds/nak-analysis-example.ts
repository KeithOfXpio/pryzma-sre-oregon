/**
 * NAK Analysis Example
 * Demonstrates how to use the NAK analysis prompts with Claude AI
 */

import {
  NAK_ERROR_ANALYSIS_SYSTEM_PROMPT,
  NAK_ERROR_ANALYSIS_USER_PROMPT,
  NAK_BATCH_ANALYSIS_PROMPT,
  fillPromptTemplate,
} from '../../ai/prompts';

import {
  parseNakResponse,
  enrichErrorsWithHints,
  DBHDS_ERROR_CODES,
  ACK_CODES,
} from './nak-parser';

/**
 * Example 1: Analyze a single NAK response
 */
export function exampleSingleNakAnalysis() {
  // Example raw HL7 NAK response from DBHDS
  const rawHl7 = `MSH|^~\\&|CSBDX|DBHDS|CREDIBLE|01A|20240212140822||ACK^A01|1817457|P|2.8
MSA|AR|1817457|This message was rejected with one or more fatal errors.
ERR|PID^1^2^1^1^||101|F|ConsumerID missing|||PID 0201 - ConsumerID required|1131
ERR|PID^1^8^1^1^||105|F|Gender code invalid|||PID 0208 - Gender must be 01A, 02A, 03A, 04A, 97A, or 98A|1131`;

  // Parse the NAK response
  const parsed = parseNakResponse(rawHl7);

  // Enrich errors with fix hints
  const enrichedErrors = enrichErrorsWithHints(parsed.errors);

  // Format ERR segments for the prompt
  const errSegments = enrichedErrors
    .map((err, idx) => {
      const errorInfo = DBHDS_ERROR_CODES[err.error_code];
      return `
Error ${idx + 1}:
  - Error Code: ${err.error_code}
  - DBHDS Description: ${errorInfo?.description || 'Unknown'}
  - Severity: ${err.severity}
  - Segment: ${err.segment}
  - Field: ${err.field}
  - Detailed Message: ${err.detailed_message}
  - Fix Hint: ${err.fix_hint}
      `.trim();
    })
    .join('\n\n');

  // Fill in the user prompt template
  const userPrompt = fillPromptTemplate(NAK_ERROR_ANALYSIS_USER_PROMPT, {
    messageControlId: parsed.message_control_id,
    ackCode: parsed.ack_code,
    ackCodeDescription: ACK_CODES[parsed.ack_code],
    ackMessage: parsed.ack_message,
    messageType: parsed.message_type || 'A01',
    timestamp: parsed.timestamp || new Date().toISOString(),
    errorCount: parsed.errors.length.toString(),
    patientName: 'John Doe',
    consumerId: '12345',
    visitNumber: 'V-67890',
    errSegments,
  });

  return {
    systemPrompt: NAK_ERROR_ANALYSIS_SYSTEM_PROMPT,
    userPrompt,
    parsed,
  };
}

/**
 * Example 2: Analyze a batch of NAK responses
 */
export function exampleBatchNakAnalysis() {
  // Example batch statistics
  const batchStats = {
    batchId: 'B-20240205-001',
    submittedAt: '2024-02-05 14:30:00',
    totalMessages: 50,
    acceptedCount: 45,
    warningCount: 3,
    rejectedCount: 2,
  };

  // Example error summary
  const errorSummary = `
Total Rejections: 2
Total Warnings: 3

Rejection Breakdown:
- Error 101 (Consumer ID missing): 1 patient
- Error 105 (Gender code invalid): 1 patient

Warning Breakdown:
- Error 108 (SSN format invalid): 3 patients
  `;

  const topErrorCodes = `
1. Error 108 (SSN format invalid): 3 occurrences
2. Error 101 (Consumer ID missing): 1 occurrence
3. Error 105 (Gender code invalid): 1 occurrence
  `;

  // Fill in the batch analysis prompt
  const batchPrompt = fillPromptTemplate(NAK_BATCH_ANALYSIS_PROMPT, {
    batchId: batchStats.batchId,
    submittedAt: batchStats.submittedAt,
    totalMessages: batchStats.totalMessages.toString(),
    acceptedCount: batchStats.acceptedCount.toString(),
    warningCount: batchStats.warningCount.toString(),
    rejectedCount: batchStats.rejectedCount.toString(),
    nakErrorSummary: errorSummary,
    topErrorCodes,
  });

  return {
    systemPrompt: NAK_ERROR_ANALYSIS_SYSTEM_PROMPT,
    userPrompt: batchPrompt,
    batchStats,
  };
}

/**
 * Example 3: API call to analyze NAK
 */
export async function exampleApiCall() {
  const rawHl7 = `MSH|^~\\&|CSBDX|DBHDS|CREDIBLE|01A|20240212140822||ACK^A01|1817457|P|2.8
MSA|AR|1817457|This message was rejected with one or more fatal errors.
ERR|PID^1^2^1^1^||101|F|ConsumerID missing|||PID 0201 - ConsumerID required|1131`;

  try {
    const response = await fetch('/api/ai/analyze-nak', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        raw_hl7: rawHl7,
        patientName: 'John Doe',
        consumerId: '12345',
        visitNumber: 'V-67890',
      }),
    });

    const data = await response.json();

    if (data.success) {
      console.log('NAK Analysis Result:');
      console.log('Summary:', data.analysis.summary);
      console.log('Errors:', data.analysis.errors);
      console.log('Grouped by Screen:', data.analysis.groupedByScreen);
      console.log('Total Fix Time:', data.analysis.totalEstimatedMinutes, 'minutes');
    }

    return data;
  } catch (error) {
    console.error('Failed to analyze NAK:', error);
    throw error;
  }
}

/**
 * Example 4: Format error for display
 */
export function formatNakErrorForDisplay(
  errorCode: string,
  segment: string,
  field: string,
  message: string
) {
  const errorInfo = DBHDS_ERROR_CODES[errorCode];

  if (!errorInfo) {
    return {
      code: errorCode,
      description: message,
      fixHint: 'Unknown error code - contact DBHDS support',
      nextgenScreen: 'Unknown',
    };
  }

  // Map segment to NextGen screen
  const screenMap: Record<string, string> = {
    PID: 'Patient Demographics',
    PV1: 'Visit/Encounter',
    ZAA: 'Behavioral Health Assessment',
    ZBB: 'Preadmission Screening',
    DG1: 'Diagnoses',
    IN1: 'Insurance',
  };

  return {
    code: errorCode,
    description: errorInfo.description,
    fixHint: errorInfo.fix_hint,
    segment,
    field,
    message,
    nextgenScreen: screenMap[segment] || 'Unknown',
    severity: message.includes('FATAL') ? 'FATAL' : 'WARNING',
  };
}

/**
 * Example 5: Group errors by NextGen screen for efficient remediation
 */
export function groupErrorsByScreen(errors: Array<{ segment: string; errorCode: string }>) {
  const screenMap: Record<string, string> = {
    PID: 'Patient Demographics',
    PV1: 'Visit/Encounter',
    ZAA: 'Behavioral Health Assessment',
    ZBB: 'Preadmission Screening',
    DG1: 'Diagnoses',
    IN1: 'Insurance',
  };

  const grouped: Record<string, Array<{ code: string; description: string; hint: string }>> = {};

  for (const error of errors) {
    const screen = screenMap[error.segment] || 'Unknown';
    const errorInfo = DBHDS_ERROR_CODES[error.errorCode];

    if (!grouped[screen]) {
      grouped[screen] = [];
    }

    grouped[screen].push({
      code: error.errorCode,
      description: errorInfo?.description || 'Unknown error',
      hint: errorInfo?.fix_hint || 'Contact support',
    });
  }

  return grouped;
}

// Example usage in comments
/*

// Single NAK analysis
const singleExample = exampleSingleNakAnalysis();
console.log('System Prompt:', singleExample.systemPrompt);
console.log('User Prompt:', singleExample.userPrompt);

// Batch analysis
const batchExample = exampleBatchNakAnalysis();
console.log('Batch Prompt:', batchExample.userPrompt);

// API call
const apiResult = await exampleApiCall();
console.log('API Result:', apiResult);

// Format error
const formattedError = formatNakErrorForDisplay('101', 'PID', 'PID-2', 'ConsumerID missing');
console.log('Formatted Error:', formattedError);

// Group errors
const grouped = groupErrorsByScreen([
  { segment: 'PID', errorCode: '101' },
  { segment: 'PID', errorCode: '105' },
  { segment: 'ZAA', errorCode: '304' },
]);
console.log('Grouped Errors:', grouped);

*/
