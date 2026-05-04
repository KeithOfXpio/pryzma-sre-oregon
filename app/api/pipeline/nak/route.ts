// Pryzma SRE - NAK (State Rejection) Ingestion API
// Receives and processes HL7 ACK/NAK responses from Virginia DBHDS
import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne, execute, runTransaction } from '@/lib/db';
import {
  parseNakResponse,
  parseNakBatch,
  isNak,
  hasWarnings,
  enrichErrorsWithHints,
  ParsedNakResponse,
  ParsedNakError,
  DBHDS_ERROR_CODES,
  getFixHint,
} from '@/lib/agencies/dbhds/nak-parser';

// Response type for NAK processing
interface NakProcessingResult {
  success: boolean;
  message_control_id: string;
  ack_code: string;
  errors_count: number;
  rejections_created: number;
  warnings_created: number;
}

/**
 * Look up the original HL7 message by control ID
 */
async function findOriginalMessage(messageControlId: string) {
  return queryOne<{
    id: number;
    patient_id: number;
    visit_id: number;
    batch_id: number;
    message_type: string;
  }>(
    `SELECT id, patient_id, visit_id, batch_id, message_type
     FROM hl7_messages WHERE message_control_id = $1`,
    [messageControlId]
  );
}

/**
 * Store ACK response in database
 */
async function storeAckResponse(
  messageId: number,
  parsed: ParsedNakResponse,
  error?: ParsedNakError
) {
  return execute(
    `INSERT INTO hl7_ack_responses (
      message_id, ack_code, ack_type, error_code, error_segment,
      error_field, error_message, raw_ack, processed
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
    [
      messageId,
      parsed.ack_code,
      parsed.message_type || 'ACK',
      error?.error_code || null,
      error?.segment || null,
      error?.field || null,
      error?.detailed_message || parsed.ack_message,
      parsed.raw_message,
      false,
    ]
  );
}

/**
 * Create rejection queue entry from NAK error
 */
async function createRejectionFromNak(
  messageId: number,
  batchId: number,
  patientId: number | null,
  visitId: number | null,
  error: ParsedNakError & { fix_hint: string },
  messageControlId: string
) {
  // Determine priority based on severity
  const priority = error.severity === 'FATAL' ? 2 : 1;

  // Get valid values for this field if available
  const errorInfo = DBHDS_ERROR_CODES[error.error_code];

  return execute(
    `INSERT INTO rejection_queue (
      message_id, batch_id, patient_id, visit_id,
      error_source, error_category, error_code, error_field, error_segment,
      error_description, current_value, suggested_fix, fix_type,
      status, priority
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15) RETURNING id`,
    [
      messageId,
      batchId,
      patientId,
      visitId,
      'state_nak',  // error_source distinguishes from preflight
      error.severity === 'FATAL' ? 'fatal' : 'warning',
      error.error_code,
      error.field,
      error.segment,
      error.detailed_message || errorInfo?.description || 'DBHDS rejection',
      null,  // current_value not available from NAK
      error.fix_hint,
      'nextgen_update',  // All state rejections require NextGen fix
      'pending',
      priority,
    ]
  );
}

/**
 * Update original HL7 message with ACK status
 */
async function updateMessageStatus(messageId: number, ackCode: string) {
  const status = ackCode === 'AA' ? 'accepted' : ackCode === 'AE' ? 'accepted_with_warnings' : 'rejected';

  return execute(
    `UPDATE hl7_messages SET status = $1, ack_code = $2, ack_received_at = NOW(), updated_at = NOW()
     WHERE id = $3`,
    [status, ackCode, messageId]
  );
}

/**
 * Process a single NAK response
 */
async function processNakResponse(parsed: ParsedNakResponse): Promise<NakProcessingResult> {
  const result: NakProcessingResult = {
    success: false,
    message_control_id: parsed.message_control_id,
    ack_code: parsed.ack_code,
    errors_count: parsed.errors.length,
    rejections_created: 0,
    warnings_created: 0,
  };

  // Find the original message
  const originalMessage = await findOriginalMessage(parsed.message_control_id);

  if (!originalMessage) {
    // Store the ACK response even if we can't find the original message
    // This helps with debugging and audit trails
    console.warn(`Original message not found for control ID: ${parsed.message_control_id}`);

    await storeAckResponse(0, parsed);

    result.success = false;
    return result;
  }

  // Enrich errors with fix hints
  const enrichedErrors = enrichErrorsWithHints(parsed.errors);

  // Process within a transaction
  await runTransaction(async () => {
    // Update the original message status
    await updateMessageStatus(originalMessage.id, parsed.ack_code);

    // Store ACK response for each error (or just one if no errors)
    if (enrichedErrors.length === 0) {
      await storeAckResponse(originalMessage.id, parsed);
    } else {
      for (const error of enrichedErrors) {
        await storeAckResponse(originalMessage.id, parsed, error);

        // Create rejection queue entry for each error
        const rejectionResult = await createRejectionFromNak(
          originalMessage.id,
          originalMessage.batch_id,
          originalMessage.patient_id,
          originalMessage.visit_id,
          error,
          parsed.message_control_id
        );

        if (error.severity === 'FATAL') {
          result.rejections_created++;
        } else {
          result.warnings_created++;
        }
      }
    }
  });

  result.success = true;
  return result;
}

// POST /api/pipeline/nak - Ingest NAK response(s)
export async function POST(request: NextRequest) {
  try {
    const contentType = request.headers.get('content-type') || '';

    let rawContent: string;

    // Handle different content types
    if (contentType.includes('application/json')) {
      const data = await request.json();
      rawContent = data.raw_hl7 || data.content || '';

      if (!rawContent) {
        return NextResponse.json(
          { error: 'raw_hl7 or content field is required' },
          { status: 400 }
        );
      }
    } else if (contentType.includes('text/plain') || contentType.includes('application/x-hl7')) {
      rawContent = await request.text();
    } else {
      // Try to read as text
      rawContent = await request.text();
    }

    if (!rawContent || !rawContent.includes('MSH|')) {
      return NextResponse.json(
        { error: 'Invalid HL7 content - must contain MSH segment' },
        { status: 400 }
      );
    }

    // Check if this is a batch (multiple messages) or single message
    const isBatch = (rawContent.match(/MSH\|/g) || []).length > 1;

    let results: NakProcessingResult[];

    if (isBatch) {
      const parsedMessages = parseNakBatch(rawContent);
      results = await Promise.all(parsedMessages.map(processNakResponse));
    } else {
      const parsed = parseNakResponse(rawContent);
      const result = await processNakResponse(parsed);
      results = [result];
    }

    // Summarize results
    const summary = {
      total_messages: results.length,
      successful: results.filter(r => r.success).length,
      failed: results.filter(r => !r.success).length,
      total_rejections_created: results.reduce((sum, r) => sum + r.rejections_created, 0),
      total_warnings_created: results.reduce((sum, r) => sum + r.warnings_created, 0),
      details: results,
    };

    return NextResponse.json({
      success: summary.failed === 0,
      message: `Processed ${summary.total_messages} NAK response(s)`,
      ...summary,
    });
  } catch (error) {
    console.error('Error processing NAK:', error);
    return NextResponse.json(
      { error: 'Failed to process NAK response', details: String(error) },
      { status: 500 }
    );
  }
}

// GET /api/pipeline/nak - List recent NAK responses
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status'); // processed, unprocessed, all

    // Validate and sanitize numeric parameters to prevent SQL injection
    const limitParam = searchParams.get('limit');
    const daysParam = searchParams.get('days');

    const limit = Math.min(Math.max(1, parseInt(limitParam || '50', 10) || 50), 1000);
    const days = Math.min(Math.max(1, parseInt(daysParam || '7', 10) || 7), 365);

    // Build query with parameterized days value - using $2 for days parameter
    let nakQuery = `
      SELECT
        ar.id,
        ar.message_id,
        ar.ack_code,
        ar.ack_type,
        ar.error_code,
        ar.error_segment,
        ar.error_field,
        ar.error_message,
        ar.processed,
        ar.received_at,
        ar.processed_at,
        m.message_control_id,
        m.message_type as original_message_type,
        p.consumer_id,
        p.first_name,
        p.last_name,
        b.batch_id,
        EXTRACT(DAY FROM (NOW() - ar.received_at))::integer as days_old
      FROM hl7_ack_responses ar
      LEFT JOIN hl7_messages m ON ar.message_id = m.id
      LEFT JOIN patients p ON m.patient_id = p.id
      LEFT JOIN batches b ON m.batch_id = b.id
      WHERE ar.received_at > NOW() - INTERVAL '1 day' * $2
    `;

    if (status === 'processed') {
      nakQuery += ` AND ar.processed = TRUE`;
    } else if (status === 'unprocessed') {
      nakQuery += ` AND ar.processed = FALSE`;
    }

    nakQuery += ` ORDER BY ar.received_at DESC LIMIT $1`;

    const naks = await query(nakQuery, [limit, days]);

    // Get summary stats with parameterized query
    const stats = await queryOne(`
      SELECT
        COUNT(*) as total,
        SUM(CASE WHEN ack_code = 'AR' THEN 1 ELSE 0 END) as rejected,
        SUM(CASE WHEN ack_code = 'AE' THEN 1 ELSE 0 END) as warnings,
        SUM(CASE WHEN ack_code = 'AA' THEN 1 ELSE 0 END) as accepted,
        SUM(CASE WHEN processed = FALSE THEN 1 ELSE 0 END) as unprocessed
      FROM hl7_ack_responses
      WHERE received_at > NOW() - INTERVAL '1 day' * $1
    `, [days]);

    return NextResponse.json({
      success: true,
      data: naks,
      stats: stats || { total: 0, rejected: 0, warnings: 0, accepted: 0, unprocessed: 0 },
      total: naks.length,
    });
  } catch (error) {
    console.error('Error fetching NAK responses:', error);
    return NextResponse.json(
      { error: 'Failed to fetch NAK responses', details: String(error) },
      { status: 500 }
    );
  }
}

// PATCH /api/pipeline/nak - Mark NAK responses as processed
export async function PATCH(request: NextRequest) {
  try {
    const data = await request.json();
    const { ids, action } = data;

    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return NextResponse.json(
        { error: 'ids array is required' },
        { status: 400 }
      );
    }

    if (action === 'mark_processed') {
      const placeholders = ids.map((_: number, i: number) => `$${i + 1}`).join(',');
      await execute(
        `UPDATE hl7_ack_responses SET processed = TRUE, processed_at = NOW()
         WHERE id IN (${placeholders})`,
        ids
      );

      return NextResponse.json({
        success: true,
        message: `Marked ${ids.length} NAK response(s) as processed`,
      });
    }

    return NextResponse.json(
      { error: 'Unknown action. Valid actions: mark_processed' },
      { status: 400 }
    );
  } catch (error) {
    console.error('Error updating NAK responses:', error);
    return NextResponse.json(
      { error: 'Failed to update NAK responses', details: String(error) },
      { status: 500 }
    );
  }
}
