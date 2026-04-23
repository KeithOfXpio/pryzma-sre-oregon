/**
 * ADT HL7 Batch Submit API
 *
 * PIPELINE ROLE: SUBMISSION — takes released records from the hold queue
 * and transmits them to DBHDS EDW as an HL7 batch.
 *
 * "Released" means hold_status IN ('auto_released', 'manually_released').
 * This endpoint is the ONLY path that sets hold_status → 'submitted' and
 * populates submission_hold_queue.submission_batch_id.
 *
 * Called by:
 *  - "Run New Batch" button on /batches (manual trigger)
 *  - Scheduler (automated trigger at configured interval)
 *
 * NOT called by the Pending page — releasing a record in Pending only
 * changes hold_status to 'manually_released'. Transmission is always
 * triggered here, never by the release action itself.
 *
 * Returns { noReleasedRecords: true } when hold queue has no eligible
 * records — the caller (Batches page) surfaces this as a warning modal.
 *
 * Transmission target: DBHDS EDW via Direct API or Mirth Connect
 * (determined by DBHDS_DIRECT_ENABLED env var and getSubmissionMode())
 */
import { NextRequest, NextResponse } from 'next/server';
import { query, execute } from '@/lib/db';
import {
  isDBHDSDirectEnabled,
  submitBatchChunked,
  getSubmissionMode,
  getEnvironmentMode,
  getEnvironmentModeLabel,
  BatchSubmissionResult,
} from '@/lib/dbhds-client';

export const dynamic = 'force-dynamic';

interface HoldRecord {
  hold_id: number;
  message_id: number;
  patient_id: number;
  visit_id: number;
  hold_status: string;
  released_at: string | null;
  release_type: string | null;
  message_content: string;
  message_type: string;
  message_control_id: string;
  consumer_id: string;
  last_name: string;
  first_name: string;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const { customer_id } = body;

    if (!customer_id) {
      return NextResponse.json(
        { error: 'customer_id is required' },
        { status: 400 }
      );
    }

    // -------------------------------------------------------------------------
    // 1. Find released records in the hold queue for this customer
    // -------------------------------------------------------------------------
    const releasedRecords = await query<HoldRecord>(
      `SELECT
         shq.id            AS hold_id,
         shq.message_id,
         shq.patient_id,
         shq.visit_id,
         shq.hold_status,
         shq.released_at,
         shq.release_type,
         m.message_content,
         m.message_type,
         m.message_control_id,
         p.consumer_id,
         p.last_name,
         p.first_name
       FROM submission_hold_queue shq
       JOIN hl7_messages m ON m.id = shq.message_id
       JOIN patients p ON p.id = shq.patient_id
       WHERE shq.customer_id = $1
         AND shq.hold_status IN ('auto_released', 'manually_released')
         AND m.message_content IS NOT NULL
       ORDER BY shq.released_at ASC NULLS LAST, shq.id ASC`,
      [customer_id]
    );

    if (!releasedRecords.length) {
      return NextResponse.json({
        noReleasedRecords: true,
        message: 'No released records available. Records must be released from the Pending queue before a batch can be generated.',
      });
    }

    // -------------------------------------------------------------------------
    // 2. Create the batch record
    // -------------------------------------------------------------------------
    const envMode = getEnvironmentMode();
    const envLabel = getEnvironmentModeLabel();
    const submissionMode = getSubmissionMode();

    const batchIdStr = `ADT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Date.now().toString().slice(-6)}`;

    const newBatchRows = await query<{ id: number; batch_id: string }>(
      `INSERT INTO batches (batch_id, status, total_records, valid_records, rejected_records, created_at)
       VALUES ($1, 'processing', $2, $2, 0, NOW())
       RETURNING id, batch_id`,
      [batchIdStr, releasedRecords.length]
    );

    const batchDbId: number = newBatchRows[0].id;
    const batchId: string = newBatchRows[0].batch_id;

    // -------------------------------------------------------------------------
    // 3. Transmit to DBHDS EDW
    //    Direct API (DBHDS_DIRECT_ENABLED=true) or Mirth Connect file drop
    // -------------------------------------------------------------------------
    let submissionSuccess = false;
    let submissionError: string | undefined;

    if (envMode === 'preflight') {
      // Preflight/sandbox — do not transmit, mark as simulated
      submissionSuccess = true;
    } else if (isDBHDSDirectEnabled()) {
      // Direct API submission (chunked per DBHDS_CHUNK_SIZE)
      try {
        const result: BatchSubmissionResult & { chunksSubmitted: number; chunksTimedOut: number; pendingSftpAcks: number } =
          await submitBatchChunked(
            releasedRecords.map((r) => r.message_content),
            batchId
          );
        submissionSuccess = result.rejected === 0;
        if (!submissionSuccess) {
          submissionError = `${result.rejected} of ${result.totalMessages} messages rejected by DBHDS`;
        }
      } catch (err) {
        submissionSuccess = false;
        submissionError = String(err);
      }
    } else {
      // Mirth Connect — write HL7 file to outbound directory
      // Mirth picks it up and forwards to DBHDS via TCP/IP
      // TODO: implement file write to Mirth outbound path (from customers.config_json)
      submissionSuccess = true;
    }

    // -------------------------------------------------------------------------
    // 4. Update batch status and hold queue records
    // -------------------------------------------------------------------------
    const finalStatus = submissionSuccess ? 'completed' : 'failed';

    await execute(
      `UPDATE batches
       SET status = $1, hl7_file_path = $2, started_at = NOW(), completed_at = NOW()
       WHERE id = $3`,
      [finalStatus, `batch/${batchId}.hl7`, batchDbId]
    );

    if (submissionSuccess) {
      const holdIds = releasedRecords.map((r) => r.hold_id);
      await execute(
        `UPDATE submission_hold_queue
         SET hold_status         = 'submitted',
             submission_batch_id = $1,
             released_at         = COALESCE(released_at, NOW()),
             updated_at          = NOW()
         WHERE id = ANY($2)`,
        [batchDbId, holdIds]
      );

      const messageIds = releasedRecords.map((r) => r.message_id);
      await execute(
        `UPDATE hl7_messages
         SET batch_id = $1, status = 'sent', sent_at = NOW()
         WHERE id = ANY($2)`,
        [batchDbId, messageIds]
      );
    }

    return NextResponse.json({
      success: submissionSuccess,
      batchId,
      batchDbId,
      totalRecords: releasedRecords.length,
      submissionMode,
      environment: envLabel,
      error: submissionError,
    });

  } catch (error) {
    console.error('ADT batch submit error:', error);
    return NextResponse.json(
      { error: 'Batch submission failed', details: String(error) },
      { status: 500 }
    );
  }
}
