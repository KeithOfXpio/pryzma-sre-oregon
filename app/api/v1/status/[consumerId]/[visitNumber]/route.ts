/**
 * GET /api/v1/status/:consumerId/:visitNumber
 * Per-Enrollment Submission History
 *
 * Returns the full submission history for a specific enrollment
 * identified by consumer_id + visit_number (the DBHDS compound key).
 *
 * Headers: X-API-Key (required)
 */

import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { validateApiKey } from '@/lib/ehr-auth';

export async function GET(
  request: Request,
  { params }: { params: { consumerId: string; visitNumber: string } }
) {
  try {
    // 1. Authenticate
    const auth = await validateApiKey(request);
    if (!auth.valid) {
      return NextResponse.json(
        { success: false, error: auth.error },
        { status: 401 }
      );
    }

    const { consumerId, visitNumber } = params;

    if (!consumerId || !visitNumber) {
      return NextResponse.json(
        { success: false, error: 'consumerId and visitNumber are required' },
        { status: 400 }
      );
    }

    // 2. Query full history for this enrollment
    const rows = await query(
      `SELECT
        p.consumer_id,
        v.visit_number,
        m.message_type,
        m.message_control_id,
        m.status as message_status,
        m.hl7_content,
        COALESCE(a.ack_code, CASE WHEN m.status = 'pending' THEN NULL ELSE m.status END) as ack_code,
        a.ack_type,
        a.error_message as ack_text,
        a.error_code as error_codes,
        a.error_segment,
        a.error_field,
        m.sent_at as submitted_at,
        a.received_at as ack_received_at,
        m.created_at
      FROM hl7_messages m
      JOIN patient_visits v ON m.visit_id = v.id
      JOIN patients p ON m.patient_id = p.id
      LEFT JOIN hl7_ack_responses a ON a.message_id = m.id
      WHERE p.consumer_id = $1 AND v.visit_number = $2
      ORDER BY m.created_at ASC`,
      [consumerId, visitNumber]
    );

    if (rows.length === 0) {
      return NextResponse.json({
        success: true,
        consumer_id: consumerId,
        visit_number: visitNumber,
        current_status: 'no_submissions',
        history: [],
        count: 0,
      });
    }

    // 3. Determine current status from latest submission
    const latest = rows[rows.length - 1];
    let currentStatus = 'unknown';
    if (!latest.ack_code) currentStatus = 'pending';
    else if (latest.ack_code === 'AA') currentStatus = 'accepted';
    else if (latest.ack_code === 'AE') currentStatus = 'accepted_with_warnings';
    else if (latest.ack_code === 'AR') currentStatus = 'rejected';

    // 4. Map history
    const history = rows.map((row: any) => ({
      message_type: row.message_type,
      message_control_id: row.message_control_id,
      ack_code: row.ack_code,
      ack_text: row.ack_text || null,
      error_codes: row.error_codes || null,
      error_segment: row.error_segment || null,
      error_field: row.error_field || null,
      submitted_at: row.submitted_at,
      ack_received_at: row.ack_received_at || null,
      created_at: row.created_at,
    }));

    return NextResponse.json({
      success: true,
      consumer_id: consumerId,
      visit_number: visitNumber,
      current_status: currentStatus,
      latest_message_type: latest.message_type,
      history,
      count: history.length,
    });
  } catch (error) {
    console.error('Status detail API error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}
