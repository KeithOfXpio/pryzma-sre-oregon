// ACK/NAK Processing API
// Processes acknowledgment files from DBHDS and creates rejection queue entries

import { NextRequest, NextResponse } from 'next/server';
import {
  hl7MessageQueries,
  hl7AckQueries,
  rejectionQueueQueries,
  runTransaction,
} from '@/lib/db';
import {
  parseAckMessage,
  parseAckBatch,
  categorizeError,
  generateFixSuggestion,
  mapSegmentFieldToName,
  ParsedAck,
} from '@/lib/agencies/dbhds/ack-parser';

interface HL7Message {
  id: number;
  batch_id: number;
  patient_id: number | null;
  visit_id: number | null;
  message_control_id: string;
  message_type: string;
  status: string;
}

// POST /api/ack/process - Process an ACK file or single ACK message
export async function POST(request: NextRequest) {
  try {
    const contentType = request.headers.get('content-type') || '';

    let ackContent: string;
    let isBatch = false;

    if (contentType.includes('multipart/form-data')) {
      // File upload
      const formData = await request.formData();
      const file = formData.get('file') as File;

      if (!file) {
        return NextResponse.json(
          { success: false, error: 'No file provided' },
          { status: 400 }
        );
      }

      ackContent = await file.text();
      isBatch = true;
    } else {
      // JSON body with ACK content
      const body = await request.json();
      ackContent = body.ack_content;
      isBatch = body.is_batch === true;

      if (!ackContent) {
        return NextResponse.json(
          { success: false, error: 'ack_content is required' },
          { status: 400 }
        );
      }
    }

    // Parse the ACK content
    const parsedAcks: ParsedAck[] = isBatch
      ? parseAckBatch(ackContent)
      : [parseAckMessage(ackContent)];

    const results = {
      total: parsedAcks.length,
      accepted: 0,
      rejected: 0,
      notFound: 0,
      rejectionsCreated: 0,
      details: [] as {
        messageControlId: string;
        status: string;
        errors: number;
      }[],
    };

    // Process each ACK message
    for (const ack of parsedAcks) {
      const result = await processAck(ack);

      results.details.push({
        messageControlId: ack.messageControlId,
        status: ack.ackType,
        errors: ack.errors.length,
      });

      if (result.notFound) {
        results.notFound++;
      } else if (ack.ackType === 'accept') {
        results.accepted++;
      } else {
        results.rejected++;
        results.rejectionsCreated += result.rejectionsCreated;
      }
    }

    return NextResponse.json({
      success: true,
      data: results,
      message: `Processed ${results.total} ACK messages: ${results.accepted} accepted, ${results.rejected} rejected, ${results.notFound} not found`,
    });
  } catch (error) {
    console.error('Error processing ACK:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to process ACK' },
      { status: 500 }
    );
  }
}

/**
 * Process a single parsed ACK message
 */
async function processAck(ack: ParsedAck): Promise<{ notFound: boolean; rejectionsCreated: number }> {
  // Find the original message by control ID
  const message = await hl7MessageQueries.getByControlId(ack.messageControlId) as HL7Message | null;

  if (!message) {
    console.warn(`Message not found for control ID: ${ack.messageControlId}`);
    return { notFound: true, rejectionsCreated: 0 };
  }

  // Store the ACK response
  const newStatus = ack.ackType === 'accept' ? 'accepted' : 'rejected';

  return runTransaction(async () => {
    // Update message status
    await hl7MessageQueries.markAckReceived({
      id: message.id,
      status: newStatus,
      ack_code: ack.ackCode,
    });

    let rejectionsCreated = 0;

    if (ack.ackType !== 'accept') {
      // Store each error as an ACK response and create rejection queue entries
      for (const error of ack.errors) {
        // Store ACK response
        await hl7AckQueries.insert({
          message_id: message.id,
          ack_code: ack.ackCode,
          ack_type: ack.ackType,
          error_code: error.errorCode,
          error_segment: error.errorSegment,
          error_field: error.errorField,
          error_message: error.errorMessage,
          raw_ack: ack.raw,
        });

        // Categorize error and create rejection queue entry
        const { category, priority, fixType } = categorizeError(error);
        const fieldName = mapSegmentFieldToName(error.errorSegment, error.errorField);
        const suggestedFix = generateFixSuggestion(error);

        await rejectionQueueQueries.insert({
          message_id: message.id,
          batch_id: message.batch_id,
          patient_id: message.patient_id,
          visit_id: message.visit_id,
          error_source: 'ack',
          error_category: category,
          error_code: error.errorCode ?? 'UNKNOWN',
          error_field: fieldName,
          error_segment: error.errorSegment,
          error_description: error.errorMessage,
          current_value: null, // Would need to look up from original message
          valid_values_json: null,
          suggested_fix: suggestedFix,
          fix_type: fixType,
          status: 'pending',
          priority: priority,
        });

        rejectionsCreated++;
      }
    } else {
      // Store successful ACK
      await hl7AckQueries.insert({
        message_id: message.id,
        ack_code: ack.ackCode,
        ack_type: 'accept',
        error_code: null,
        error_segment: null,
        error_field: null,
        error_message: null,
        raw_ack: ack.raw,
      });
    }

    return { notFound: false, rejectionsCreated };
  });
}

// GET /api/ack/process - Get unprocessed ACK responses
export async function GET() {
  try {
    const unprocessed = await hl7AckQueries.getUnprocessed();

    return NextResponse.json({
      success: true,
      data: unprocessed,
      total: unprocessed.length,
    });
  } catch (error) {
    console.error('Error fetching unprocessed ACKs:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch unprocessed ACKs' },
      { status: 500 }
    );
  }
}
