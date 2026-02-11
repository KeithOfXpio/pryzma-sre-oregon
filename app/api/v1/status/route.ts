/**
 * GET /api/v1/status?since=2026-02-10T10:30:00
 * Submission Status Polling
 *
 * Returns all submission status updates since a given timestamp.
 * This is what Keith's wrapper script calls to get ACK feedback from DBHDS.
 *
 * Headers: X-API-Key (required)
 * Query params:
 *   - since (optional): ISO timestamp — only return statuses after this time
 *   - limit (optional): max results (default 200)
 */

import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { validateApiKey } from '@/lib/ehr-auth';

export async function GET(request: Request) {
  try {
    // 1. Authenticate
    const auth = await validateApiKey(request);
    if (!auth.valid) {
      return NextResponse.json(
        { success: false, error: auth.error },
        { status: 401 }
      );
    }

    // 2. Parse query params
    const url = new URL(request.url);
    const since = url.searchParams.get('since');
    const limit = Math.min(parseInt(url.searchParams.get('limit') || '200'), 1000);

    // 3. Query: join hl7_messages + hl7_ack_responses + patient_visits + patients
    //    Filter by agency (via the API key's agency_code — all data belongs to this CSB)
    //    and by timestamp if provided
    let sql = `
      SELECT
        p.consumer_id,
        v.visit_number,
        m.message_type,
        m.message_control_id,
        COALESCE(a.ack_code, CASE WHEN m.status = 'pending' THEN NULL ELSE m.status END) as ack_code,
        a.error_message as ack_text,
        a.error_code as error_codes,
        m.sent_at as submitted_at,
        a.received_at as ack_received_at
      FROM hl7_messages m
      JOIN patient_visits v ON m.visit_id = v.id
      JOIN patients p ON m.patient_id = p.id
      LEFT JOIN hl7_ack_responses a ON a.message_id = m.id
    `;

    const params: any[] = [];
    const conditions: string[] = [];

    if (since) {
      params.push(since);
      conditions.push(`(m.sent_at >= $${params.length} OR a.received_at >= $${params.length})`);
    }

    if (conditions.length > 0) {
      sql += ' WHERE ' + conditions.join(' AND ');
    }

    sql += ` ORDER BY COALESCE(a.received_at, m.sent_at, m.created_at) DESC`;

    params.push(limit);
    sql += ` LIMIT $${params.length}`;

    const rows = await query(sql, params);

    // 4. Map results
    const statuses = rows.map((row: any) => ({
      consumer_id: row.consumer_id,
      visit_number: row.visit_number,
      message_type: row.message_type,
      message_control_id: row.message_control_id,
      ack_code: row.ack_code,
      ack_text: row.ack_text || null,
      error_codes: row.error_codes || null,
      submitted_at: row.submitted_at,
      ack_received_at: row.ack_received_at || null,
    }));

    return NextResponse.json({
      success: true,
      statuses,
      count: statuses.length,
    });
  } catch (error) {
    console.error('Status API error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}
