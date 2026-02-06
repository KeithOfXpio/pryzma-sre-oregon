# NAK Error Analysis Guide

## Overview

The NAK Error Analysis system provides AI-powered assistance for understanding and fixing state rejection errors from Virginia DBHDS. This guide explains how to use the NAK analysis prompts and API endpoints.

## What are NAK Errors?

**NAK (Negative Acknowledgment)** errors are rejection messages received from DBHDS after submitting HL7 ADT messages. These errors indicate that the state system rejected the message and it must be corrected in NextGen EHR before resubmission.

### NAK vs Local Validation

- **State NAK errors**: Rejections from DBHDS (ACK code `AR` or `AE`)
  - Contain ERR segments with DBHDS error codes (101-602+)
  - Must be fixed in NextGen EHR
  - Cannot be fixed in Pryzma (read-only system)

- **Local validation errors**: Caught by Pryzma before submission
  - Can be fixed through the Pryzma workflow
  - Prevent submission to DBHDS

## DBHDS Error Code Categories

### Patient Demographics (101-108)
- 101: Consumer ID missing
- 102: Consumer ID format invalid
- 103: Patient name missing
- 104: Date of Birth missing/invalid
- 105: Gender code missing/invalid
- 106: Race code invalid
- 107: Hispanic origin code invalid
- 108: SSN format invalid

### Visit/Encounter (201-205)
- 201: Visit number missing
- 202: Admission date missing/invalid
- 203: Discharge date missing (A03)
- 204: Discharge status missing/invalid
- 205: Discharge date before admission

### Behavioral Health (301-312)
- 301: Type of residence code invalid
- 302: Education level code invalid
- 303: Employment status code invalid
- 304: Primary drug type missing/invalid
- 305: Drug use method code invalid
- 306: Drug use frequency code invalid
- 307: Age at first use invalid
- 308: Secondary drug requires primary
- 309: Tertiary drug requires secondary
- 310: Pregnancy status invalid for male
- 311: SMI/SED status code invalid
- 312: System transaction type missing

### Diagnosis (401-403)
- 401: Diagnosis code missing
- 402: Diagnosis code format invalid
- 403: Diagnosis type missing (V2.1)

### Insurance (501)
- 501: Insurance plan ID invalid

### V2.1 Requirements (601-602)
- 601: Preadmission screening data missing
- 602: Sexual orientation missing

## Using the NAK Analysis API

### Endpoint: `POST /api/ai/analyze-nak`

Analyze a state NAK response and get AI-powered fix instructions.

**Request Body (Option 1 - Raw HL7):**
```json
{
  "raw_hl7": "MSH|^~\\&|CSBDX|DBHDS|CREDIBLE|01A|20240212140822||ACK^A01|1817457|P|2.8\nMSA|AR|1817457|This message was rejected with one or more fatal errors.\nERR|PID^1^2^1^1^||101|F|ConsumerID missing|||PID 0201 - ConsumerID required|1131",
  "patientName": "John Doe",
  "consumerId": "12345",
  "visitNumber": "V-67890"
}
```

**Request Body (Option 2 - Pre-parsed):**
```json
{
  "parsed": {
    "message_control_id": "1817457",
    "ack_code": "AR",
    "ack_message": "This message was rejected",
    "errors": [
      {
        "error_code": "101",
        "segment": "PID",
        "field": "PID-2",
        "severity": "FATAL",
        "detailed_message": "ConsumerID missing"
      }
    ]
  },
  "patientName": "John Doe",
  "consumerId": "12345"
}
```

**Response:**
```json
{
  "success": true,
  "analysis": {
    "summary": "DBHDS rejected this A01 admission message due to missing Consumer ID...",
    "ackCode": "AR",
    "ackCodeMeaning": "Acknowledged Rejected - Message NOT processed",
    "severity": "rejected",
    "fatalErrorCount": 1,
    "warningErrorCount": 0,
    "errors": [
      {
        "errorCode": "101",
        "dbhdsDescription": "Consumer ID/Patient ID is missing",
        "severity": "FATAL",
        "segment": "PID",
        "field": "PID-2",
        "fixHint": "Add Consumer ID in NextGen Patient Demographics (PID-2)",
        "nextgenScreen": "Patient Demographics",
        "nextgenField": "Consumer ID",
        "validValues": ["Alphanumeric, no special characters"],
        "estimatedFixMinutes": 2
      }
    ],
    "groupedByScreen": {
      "Patient Demographics": {
        "errors": ["Consumer ID missing"],
        "totalFields": 1,
        "estimatedMinutes": 2
      }
    },
    "totalEstimatedMinutes": 2,
    "preventionTips": [
      "Ensure Consumer ID is entered during patient registration",
      "Use NextGen required fields feature to prevent blank Consumer IDs"
    ],
    "criticalReminder": "All corrections must be made in NextGen EHR. Pryzma is read-only."
  },
  "nakResponse": {
    "messageControlId": "1817457",
    "ackCode": "AR",
    "ackCodeDescription": "Acknowledged Rejected - Message NOT processed",
    "errorCount": 1
  },
  "tokensUsed": {
    "input": 1250,
    "output": 450
  }
}
```

### Endpoint: `GET /api/ai/analyze-nak?messageControlId=12345`

Retrieve and analyze a NAK response by message control ID from the database.

**Response:** Same as POST endpoint above.

## Using NAK Analysis in Code

### Import the Prompts

```typescript
import {
  NAK_ERROR_ANALYSIS_SYSTEM_PROMPT,
  NAK_ERROR_ANALYSIS_USER_PROMPT,
  NAK_BATCH_ANALYSIS_PROMPT,
  fillPromptTemplate,
  getSystemPrompt,
} from '@/lib/ai/prompts';

import {
  parseNakResponse,
  enrichErrorsWithHints,
  DBHDS_ERROR_CODES,
  ACK_CODES,
} from '@/lib/nak-parser';
```

### Parse and Analyze a NAK

```typescript
// Parse the raw HL7 NAK response
const parsed = parseNakResponse(rawHl7);

// Enrich errors with fix hints from DBHDS_ERROR_CODES
const enrichedErrors = enrichErrorsWithHints(parsed.errors);

// Format for AI analysis
const errSegments = enrichedErrors
  .map((err, idx) => {
    const errorInfo = DBHDS_ERROR_CODES[err.error_code];
    return `Error ${idx + 1}: ${err.error_code} - ${errorInfo?.description}`;
  })
  .join('\\n');

// Fill the prompt template
const userPrompt = fillPromptTemplate(NAK_ERROR_ANALYSIS_USER_PROMPT, {
  messageControlId: parsed.message_control_id,
  ackCode: parsed.ack_code,
  ackCodeDescription: ACK_CODES[parsed.ack_code],
  errorCount: parsed.errors.length.toString(),
  patientName: 'John Doe',
  consumerId: '12345',
  visitNumber: 'V-67890',
  errSegments,
  // ... other fields
});

// Send to Claude AI
const client = getClaudeClient();
const response = await client.sendMessage({
  system: NAK_ERROR_ANALYSIS_SYSTEM_PROMPT,
  messages: [{ role: 'user', content: userPrompt }],
  max_tokens: 4096,
});
```

### Batch NAK Analysis

For analyzing multiple NAK responses in a batch:

```typescript
import { NAK_BATCH_ANALYSIS_PROMPT, fillPromptTemplate } from '@/lib/ai/prompts';

const batchPrompt = fillPromptTemplate(NAK_BATCH_ANALYSIS_PROMPT, {
  batchId: 'B-12345',
  submittedAt: '2024-02-05 14:30:00',
  totalMessages: '50',
  acceptedCount: '45',
  warningCount: '3',
  rejectedCount: '2',
  nakErrorSummary: '2 rejections due to errors 101, 105',
  topErrorCodes: '101 (2x), 105 (1x)',
});
```

## Integration with UI Components

### Display NAK Analysis in Rejection Queue

```typescript
// In your rejection queue component
const analyzeNak = async (messageControlId: string) => {
  const response = await fetch(`/api/ai/analyze-nak?messageControlId=${messageControlId}`);
  const data = await response.json();

  if (data.success) {
    // Display analysis to user
    setAnalysis(data.analysis);
  }
};
```

### Show Fix Instructions

```typescript
{analysis.errors.map((error) => (
  <div key={error.errorCode} className="error-card">
    <h4>Error {error.errorCode}: {error.dbhdsDescription}</h4>
    <p><strong>Severity:</strong> {error.severity}</p>
    <p><strong>NextGen Fix:</strong> {error.fixHint}</p>
    <p><strong>Screen:</strong> {error.nextgenScreen}</p>
    <p><strong>Field:</strong> {error.nextgenField}</p>
    <p><strong>Estimated Time:</strong> {error.estimatedFixMinutes} minutes</p>
  </div>
))}
```

## Best Practices

1. **Always use the NAK-specific prompts** when analyzing state rejections
   - Don't use generic error analysis prompts for NAKs
   - NAK prompts include DBHDS error codes and NextGen context

2. **Reference DBHDS_ERROR_CODES** for accurate fix hints
   - The `nak-parser.ts` file contains authoritative error code definitions
   - Use `enrichErrorsWithHints()` to automatically add fix hints

3. **Emphasize NextGen corrections** in UI
   - Make it clear that all NAK fixes must be done in NextGen EHR
   - Pryzma is read-only and cannot modify source data

4. **Group errors by NextGen screen** for efficiency
   - Help clinicians fix multiple fields in one screen at once
   - Use the `groupedByScreen` field in analysis results

5. **Track remediation time** for reporting
   - Use `estimatedFixMinutes` to set expectations
   - Aggregate across batches for capacity planning

6. **Log all AI requests** for compliance
   - NAK analysis is advisory only (no data changes)
   - Audit logs help with governance and debugging

## Error Code Reference

See `lib/nak-parser.ts` for the complete `DBHDS_ERROR_CODES` constant with all error codes, descriptions, and fix hints.

## Support

For questions or issues with NAK analysis:
1. Check the DBHDS Business Rules documentation
2. Review `lib/nak-parser.ts` for error code definitions
3. Test prompts using the `/api/ai/analyze-nak` endpoint
4. Check AI audit logs for troubleshooting
