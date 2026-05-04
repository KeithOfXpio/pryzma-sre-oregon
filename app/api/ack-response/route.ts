// Pryzma SRE - ACK Response Webhook
// Receives ACK/NAK messages from Mirth Connect after DBHDS submission
// Parses responses and updates rejection queue with state-reported errors

import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne, execute } from '@/lib/db';
import {
  parseAckMessage,
  parseAckBatch,
  categorizeError,
  mapSegmentFieldToName,
  getFieldLabel,
  ParsedAck,
  AckError,
} from '@/lib/agencies/dbhds/ack-parser';

interface HL7Message {
  id: number;
  batch_id: string;
  message_control_id: string;
  patient_id: number;
  visit_id: number;
  message_type: string;
  status: string;
}

interface AckProcessingResult {
  messageControlId: string;
  ackType: 'accept' | 'error' | 'reject';
  ackCode: string;
  errorsProcessed: number;
  recordsUpdated: number;
}

// POST /api/ack-response - Receive ACK from Mirth
export async function POST(request: NextRequest) {
  try {
    const contentType = request.headers.get('content-type') || '';

    let ackContent: string;
    let isBatch = false;

    // Handle different content types
    if (contentType.includes('application/json')) {
      const data = await request.json();
      ackContent = data.ackContent || data.message || data.hl7;
      isBatch = data.isBatch || false;
    } else if (contentType.includes('text/plain') || contentType.includes('application/hl7')) {
      ackContent = await request.text();
      // Auto-detect batch (multiple MSH segments)
      isBatch = (ackContent.match(/MSH\|/g) || []).length > 1;
    } else if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      const file = formData.get('file') as File | null;
      if (file) {
        ackContent = await file.text();
        isBatch = (ackContent.match(/MSH\|/g) || []).length > 1;
      } else {
        return NextResponse.json(
          { error: 'No ACK file provided' },
          { status: 400 }
        );
      }
    } else {
      return NextResponse.json(
        { error: 'Unsupported content type. Use application/json, text/plain, or multipart/form-data' },
        { status: 415 }
      );
    }

    if (!ackContent || !ackContent.trim()) {
      return NextResponse.json(
        { error: 'Empty ACK content' },
        { status: 400 }
      );
    }

    // Parse ACK message(s)
    const parsedAcks: ParsedAck[] = isBatch
      ? parseAckBatch(ackContent)
      : [parseAckMessage(ackContent)];

    const results: AckProcessingResult[] = [];
    let totalAccepted = 0;
    let totalErrors = 0;
    let totalRejected = 0;

    // Process each ACK
    for (const ack of parsedAcks) {
      const result = await processAck(ack);
      results.push(result);

      if (ack.ackType === 'accept') totalAccepted++;
      else if (ack.ackType === 'error') totalErrors++;
      else if (ack.ackType === 'reject') totalRejected++;
    }

    // Log the ACK processing
    await execute(`
      INSERT INTO ack_processing_log (
        received_at, message_count, accepted_count, error_count, rejected_count,
        raw_content_hash
      ) VALUES (NOW(), $1, $2, $3, $4, MD5($5))
    `, [parsedAcks.length, totalAccepted, totalErrors, totalRejected, ackContent]);

    return NextResponse.json({
      success: true,
      processed: parsedAcks.length,
      summary: {
        accepted: totalAccepted,
        errors: totalErrors,
        rejected: totalRejected,
      },
      results,
    });
  } catch (error) {
    console.error('Error processing ACK:', error);
    return NextResponse.json(
      { error: 'Failed to process ACK', details: String(error) },
      { status: 500 }
    );
  }
}

/**
 * Process a single ACK message
 */
async function processAck(ack: ParsedAck): Promise<AckProcessingResult> {
  const { messageControlId, ackCode, ackType, errors } = ack;

  let recordsUpdated = 0;

  // Find the original HL7 message by control ID
  const originalMessage = await queryOne<HL7Message>(`
    SELECT * FROM hl7_messages WHERE message_control_id = $1
  `, [messageControlId]);

  if (!originalMessage) {
    console.warn(`No matching HL7 message found for control ID: ${messageControlId}`);
    return {
      messageControlId,
      ackType,
      ackCode,
      errorsProcessed: errors.length,
      recordsUpdated: 0,
    };
  }

  // Update the HL7 message status
  const newStatus = ackType === 'accept' ? 'accepted' : ackType === 'error' ? 'error' : 'rejected';
  await execute(`
    UPDATE hl7_messages
    SET status = $1, ack_received_at = NOW(), ack_code = $2, ack_text = $3
    WHERE id = $4
  `, [newStatus, ackCode, ack.textMessage, originalMessage.id]);
  recordsUpdated++;

  // If accepted, update the patient visit status
  if (ackType === 'accept') {
    await execute(`
      UPDATE patient_visits
      SET submission_status = 'accepted', last_submitted_at = NOW()
      WHERE id = $1
    `, [originalMessage.visit_id]);
  }

  // If errors/rejected, create rejection queue entries
  if (errors.length > 0) {
    for (const error of errors) {
      await createRejectionFromAck(originalMessage, error, ack);
    }
  }

  // Store full ACK response for audit
  await execute(`
    INSERT INTO hl7_ack_responses (
      hl7_message_id, ack_code, ack_type, text_message, error_count, raw_ack
    ) VALUES ($1, $2, $3, $4, $5, $6)
  `, [
    originalMessage.id,
    ackCode,
    ackType,
    ack.textMessage,
    errors.length,
    ack.raw,
  ]);

  return {
    messageControlId,
    ackType,
    ackCode,
    errorsProcessed: errors.length,
    recordsUpdated,
  };
}

/**
 * Create a rejection queue entry from an ACK error
 */
async function createRejectionFromAck(
  message: HL7Message,
  error: AckError,
  ack: ParsedAck
): Promise<void> {
  const { category, priority, fixType } = categorizeError(error);
  const fieldName = mapSegmentFieldToName(error.errorSegment, error.errorField);
  const fieldLabel = getFieldLabel(error.errorSegment, error.errorField);

  // Check if this rejection already exists
  const existing = await queryOne(`
    SELECT id FROM rejection_queue
    WHERE patient_id = $1 AND visit_id = $2 AND error_code = $3 AND source = 'dbhds_ack'
  `, [message.patient_id, message.visit_id, error.errorCode]);

  if (existing) {
    // Update existing rejection
    await execute(`
      UPDATE rejection_queue
      SET error_message = $1, retry_count = retry_count + 1, updated_at = NOW()
      WHERE id = $2
    `, [error.errorMessage, (existing as { id: number }).id]);
    return;
  }

  // Create new rejection
  await execute(`
    INSERT INTO rejection_queue (
      batch_id, patient_id, visit_id, error_code, error_message,
      error_field, error_segment, field_label, error_category,
      priority, suggested_fix, source, hl7_message_id, ack_code
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
  `, [
    message.batch_id,
    message.patient_id,
    message.visit_id,
    error.errorCode,
    error.errorMessage,
    fieldName,
    error.errorSegment,
    fieldLabel,
    category,
    priority,
    fixType,
    'dbhds_ack',
    message.id,
    ack.ackCode,
  ]);
}

// GET /api/ack-response - Get ACK processing history
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const batchId = searchParams.get('batch');
    const messageControlId = searchParams.get('controlId');
    const limit = parseInt(searchParams.get('limit') || '50', 10);

    if (messageControlId) {
      // Get specific ACK by control ID
      const ack = await queryOne(`
        SELECT ar.*, hm.batch_id, hm.patient_id, hm.visit_id, hm.message_type
        FROM hl7_ack_responses ar
        JOIN hl7_messages hm ON ar.hl7_message_id = hm.id
        WHERE hm.message_control_id = $1
      `, [messageControlId]);

      if (!ack) {
        return NextResponse.json(
          { error: 'ACK not found' },
          { status: 404 }
        );
      }

      return NextResponse.json({ ack });
    }

    // Build query for ACK history
    let sql = `
      SELECT
        ar.id,
        ar.ack_code,
        ar.ack_type,
        ar.text_message,
        ar.error_count,
        ar.created_at,
        hm.message_control_id,
        hm.batch_id,
        hm.message_type,
        p.consumer_id,
        p.first_name,
        p.last_name
      FROM hl7_ack_responses ar
      JOIN hl7_messages hm ON ar.hl7_message_id = hm.id
      LEFT JOIN patients p ON hm.patient_id = p.id
    `;

    const params: unknown[] = [];
    let paramIndex = 1;

    if (batchId) {
      sql += ` WHERE hm.batch_id = $${paramIndex++}`;
      params.push(batchId);
    }

    sql += ` ORDER BY ar.created_at DESC LIMIT $${paramIndex}`;
    params.push(limit);

    const acks = await query(sql, params);

    // Get summary stats
    const stats = await queryOne(`
      SELECT
        COUNT(*) as total,
        SUM(CASE WHEN ack_type = 'accept' THEN 1 ELSE 0 END) as accepted,
        SUM(CASE WHEN ack_type = 'error' THEN 1 ELSE 0 END) as errors,
        SUM(CASE WHEN ack_type = 'reject' THEN 1 ELSE 0 END) as rejected
      FROM hl7_ack_responses
      WHERE created_at >= NOW() - INTERVAL '24 hours'
    `);

    return NextResponse.json({
      acks,
      stats,
      count: acks.length,
    });
  } catch (error) {
    console.error('Error fetching ACK history:', error);
    return NextResponse.json(
      { error: 'Failed to fetch ACK history', details: String(error) },
      { status: 500 }
    );
  }
}
