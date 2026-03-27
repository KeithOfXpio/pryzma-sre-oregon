/**
 * POST /api/sp/feedback — Write pipeline results to nextgen_staging_inbound
 * GET  /api/sp/feedback — Read unacknowledged results (what NextGen SP would poll)
 *
 * POST: Called after pipeline runs. Reads from rejection_queue and hl7_messages,
 *       writes results to nextgen_staging_inbound.
 * GET:  Returns unacknowledged inbound rows for the NextGen clinician worklist.
 */

import { NextResponse } from 'next/server';
import { query, stagingQueries } from '@/lib/db';

export async function POST() {
  try {
    // Get recent HL7 messages with their patient/visit info to create accepted results
    const acceptedMessages = await query<{
      consumer_id: string;
      visit_number: string;
      message_type: string;
      batch_id: number;
    }>(`
      SELECT DISTINCT p.consumer_id, pv.visit_number, hm.message_type, hm.batch_id
      FROM hl7_messages hm
      JOIN patients p ON p.id = hm.patient_id
      LEFT JOIN patient_visits pv ON pv.id = hm.visit_id
      WHERE hm.status IN ('generated', 'submitted', 'accepted')
        AND NOT EXISTS (
          SELECT 1 FROM nextgen_staging_inbound nsi
          WHERE nsi.consumer_id = p.consumer_id
            AND nsi.visit_number = pv.visit_number
            AND nsi.submission_status = 'accepted'
        )
      ORDER BY hm.batch_id DESC
      LIMIT 100
    `);

    let acceptedCount = 0;
    for (const msg of acceptedMessages) {
      await stagingQueries.insertInbound({
        consumer_id: msg.consumer_id,
        visit_number: msg.visit_number,
        message_type: msg.message_type,
        submission_status: 'accepted',
        batch_id: msg.batch_id,
      });
      acceptedCount++;
    }

    // Get rejections and write them as rejected results
    const rejections = await query<{
      consumer_id: string;
      visit_number: string;
      error_field: string;
      error_segment: string;
      error_code: string;
      error_description: string;
      current_value: string;
      valid_values_json: string;
      batch_id: number;
    }>(`
      SELECT p.consumer_id, pv.visit_number,
             rq.error_field, rq.error_segment, rq.error_code,
             rq.error_description, rq.current_value, rq.valid_values_json,
             rq.batch_id
      FROM rejection_queue rq
      LEFT JOIN patients p ON p.id = rq.patient_id
      LEFT JOIN patient_visits pv ON pv.id = rq.visit_id
      WHERE rq.status IN ('open', 'pending')
        AND p.consumer_id IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM nextgen_staging_inbound nsi
          WHERE nsi.consumer_id = p.consumer_id
            AND nsi.error_code = rq.error_code
            AND nsi.submission_status = 'rejected'
        )
      ORDER BY rq.created_at DESC
      LIMIT 100
    `);

    let rejectedCount = 0;
    for (const rej of rejections) {
      await stagingQueries.insertInbound({
        consumer_id: rej.consumer_id,
        visit_number: rej.visit_number,
        submission_status: 'rejected',
        error_field: rej.error_field,
        error_segment: rej.error_segment,
        error_code: rej.error_code,
        error_message: rej.error_description,
        severity: 'FATAL',
        current_value: rej.current_value,
        valid_values: rej.valid_values_json,
        batch_id: rej.batch_id,
      });
      rejectedCount++;
    }

    return NextResponse.json({
      success: true,
      accepted_written: acceptedCount,
      rejected_written: rejectedCount,
      message: `Wrote ${acceptedCount} accepted + ${rejectedCount} rejected results to staging inbound`,
    });
  } catch (error) {
    console.error('SP feedback write error:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Failed to write feedback' },
      { status: 500 },
    );
  }
}

export async function GET() {
  try {
    const results = await stagingQueries.getUnacknowledgedInbound();

    return NextResponse.json({
      success: true,
      count: results.length,
      results,
    });
  } catch (error) {
    console.error('SP feedback read error:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Failed to read feedback' },
      { status: 500 },
    );
  }
}
