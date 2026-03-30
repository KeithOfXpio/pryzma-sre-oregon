/**
 * POST /api/webhook/dbhds
 *
 * Webhook endpoint for DBHDS to notify us when ACK/NAK results are available.
 * DBHDS calls this endpoint after processing our HL7 submission.
 * We then hit their API to pull the actual ACK/NAK payload.
 *
 * Expected payload from DBHDS (TBD — confirm format with Vikas):
 * {
 *   "event": "submission_processed",
 *   "batch_id": "...",
 *   "message_control_id": "...",
 *   "status": "complete",
 *   "results_url": "https://..." (optional — URL to fetch results)
 * }
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';

// Simple auth — verify the webhook is from DBHDS
function verifyWebhook(request: NextRequest): boolean {
  const secret = process.env.DBHDS_WEBHOOK_SECRET;
  if (!secret) return true; // No secret configured = accept all (dev mode)

  const provided = request.headers.get('X-Webhook-Secret')
    || request.headers.get('Authorization')?.replace('Bearer ', '');
  return provided === secret;
}

export async function POST(request: NextRequest) {
  try {
    // 1. Verify webhook authenticity
    if (!verifyWebhook(request)) {
      console.error('DBHDS webhook: invalid secret');
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // 2. Parse the notification payload
    const body = await request.json();
    const {
      event,
      batch_id,
      message_control_id,
      status,
      results_url,
      ack_code,
      ack_text,
      errors,
    } = body;

    console.log(`DBHDS webhook received: event=${event} batch=${batch_id} status=${status}`);

    // 3. Log the webhook
    await query(`
      INSERT INTO webhook_log (source, event, payload, received_at)
      VALUES ('dbhds', $1, $2, NOW())
    `, [event || 'unknown', JSON.stringify(body)]).catch(() => {
      // webhook_log table might not exist yet — non-blocking
    });

    // 4. Process based on event type
    if (event === 'submission_processed' || event === 'ack_available') {
      // If individual message result
      if (message_control_id && ack_code) {
        await query(`
          UPDATE hl7_messages
          SET status = CASE WHEN $1 = 'AA' THEN 'accepted' WHEN $1 = 'AE' THEN 'warning' ELSE 'rejected' END,
              validation_errors_json = $2,
              ack_received_at = NOW(),
              updated_at = NOW()
          WHERE message_control_id = $3
        `, [
          ack_code,
          errors ? JSON.stringify(errors) : null,
          message_control_id,
        ]);

        // If rejected, add to rejection queue
        if (ack_code === 'AR' || ack_code === 'AE') {
          const msgResult = await query(
            'SELECT id, batch_id, patient_id, visit_id FROM hl7_messages WHERE message_control_id = $1',
            [message_control_id]
          );
          const hl7Msg = (msgResult as any).rows?.[0];

          if (hl7Msg && errors) {
            const errorList: any[] = Array.isArray(errors) ? errors : [errors];
            for (const err of errorList) {
              await query(`
                INSERT INTO rejection_queue (
                  message_id, batch_id, patient_id, visit_id,
                  error_source, error_category, error_code,
                  error_field, error_segment, error_message,
                  severity, original_value
                ) VALUES ($1, $2, $3, $4, 'dbhds_webhook', $5, $6, $7, $8, $9, $10, $11)
              `, [
                hl7Msg.id, hl7Msg.batch_id, hl7Msg.patient_id, hl7Msg.visit_id,
                err.category || 'validation',
                err.code || 'WEBHOOK',
                err.field || null,
                err.segment || null,
                err.message || JSON.stringify(err),
                err.severity || (ack_code === 'AR' ? 'fatal' : 'warning'),
                err.value || null,
              ]);
            }
          }
        }

        return NextResponse.json({
          received: true,
          message_control_id,
          processed: true,
        });
      }

      // If batch-level result with a URL to fetch
      if (results_url) {
        // TODO: Fetch the full results from the URL
        // For now, log it and return
        return NextResponse.json({
          received: true,
          batch_id,
          results_url,
          message: 'Results URL received — will fetch and process',
        });
      }

      // If batch-level result with inline data
      if (batch_id) {
        await query(`
          UPDATE batches
          SET status = CASE WHEN $1 = 'complete' THEN 'completed' ELSE $1 END,
              completed_at = NOW(),
              updated_at = NOW()
          WHERE batch_id = $2
        `, [status || 'unknown', batch_id]);

        return NextResponse.json({
          received: true,
          batch_id,
          processed: true,
        });
      }
    }

    // Unknown event — still acknowledge receipt
    return NextResponse.json({
      received: true,
      event: event || 'unknown',
      message: 'Webhook received and logged',
    });

  } catch (error) {
    console.error('DBHDS webhook error:', error);
    // Always return 200 to prevent DBHDS from retrying
    return NextResponse.json({
      received: true,
      error: 'Processing error — logged for review',
    });
  }
}

// GET — health check for webhook endpoint
export async function GET() {
  return NextResponse.json({
    status: 'active',
    endpoint: '/api/webhook/dbhds',
    accepts: ['submission_processed', 'ack_available'],
  });
}
