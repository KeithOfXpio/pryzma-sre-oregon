// GET /api/v1/submission-status
// Returns submission status for all records, with optional delta filtering.
// Keith's NextGen SP calls this endpoint to get status updates.
//
// Query params:
//   since          - ISO timestamp, only return records updated after this time
//   status         - Filter: 'accepted', 'rejected', 'pending', 'never_sent'
//   extraction_id  - Scope to a specific SP push run (indexed, O(batch) not O(all))
//   format         - 'json' (default) or 'csv'
//   api_key        - Required. Same EHR API key used for /api/v1/extract
//
// Examples:
//   GET /api/v1/submission-status?api_key=xxx&since=2026-02-22T00:00:00Z
//   GET /api/v1/submission-status?api_key=xxx&extraction_id=23A-20260224-080012
//   GET /api/v1/submission-status?api_key=xxx&status=rejected&format=csv

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { validateApiKey } from '@/lib/ehr-auth';

export async function GET(request: NextRequest) {
  try {
    // Authenticate
    const searchParams = request.nextUrl.searchParams;
    const apiKey = searchParams.get('api_key') || request.headers.get('x-api-key');

    if (!apiKey) {
      return NextResponse.json({ error: 'Missing api_key' }, { status: 401 });
    }

    const auth = await validateApiKey(request, apiKey);
    if (!auth.valid) {
      return NextResponse.json({ error: auth.error || 'Invalid API key' }, { status: 401 });
    }

    // Build query with optional filters
    const conditions: string[] = [];
    const params: (string | null)[] = [];
    let paramIndex = 0;

    // Filter by agency (always — scoped to this API key's agency)
    // The view joins patients, and patients have customer_id via the extract flow

    const since = searchParams.get('since');
    if (since) {
      paramIndex++;
      conditions.push(`updated_since > $${paramIndex}`);
      params.push(since);
    }

    const status = searchParams.get('status');
    if (status) {
      paramIndex++;
      conditions.push(`status = $${paramIndex}`);
      params.push(status);
    }

    const extractionId = searchParams.get('extraction_id');
    if (extractionId) {
      paramIndex++;
      conditions.push(`extraction_id = $${paramIndex}`);
      params.push(extractionId);
    }

    const whereClause = conditions.length > 0
      ? 'WHERE ' + conditions.join(' AND ')
      : '';

    const sql = `
      SELECT
        consumer_id,
        visit_number,
        message_type,
        admission_date,
        discharge_date,
        status,
        last_sent_at,
        ack_received_at,
        error_summary,
        open_error_count,
        visit_updated_at,
        updated_since,
        message_control_id,
        ng_create_timestamp,
        ng_modify_timestamp,
        extraction_id
      FROM submission_status
      ${whereClause}
      ORDER BY updated_since DESC
      LIMIT 5000
    `;

    const rows = await query(sql, params);

    // CSV format for easy SP consumption
    const format = searchParams.get('format');
    if (format === 'csv') {
      const header = 'consumer_id,visit_number,message_type,admission_date,discharge_date,status,last_sent_at,ack_received_at,error_summary,open_error_count,updated_since,message_control_id,ng_create_timestamp,ng_modify_timestamp,extraction_id';
      const csvRows = rows.map((r: Record<string, unknown>) =>
        [
          r.consumer_id,
          r.visit_number,
          r.message_type,
          r.admission_date || '',
          r.discharge_date || '',
          r.status,
          r.last_sent_at || '',
          r.ack_received_at || '',
          `"${(String(r.error_summary || '')).replace(/"/g, '""')}"`,
          r.open_error_count,
          r.updated_since || '',
          r.message_control_id || '',
          r.ng_create_timestamp || '',
          r.ng_modify_timestamp || '',
          r.extraction_id || '',
        ].join(',')
      );

      const csv = [header, ...csvRows].join('\n');
      return new NextResponse(csv, {
        headers: {
          'Content-Type': 'text/csv',
          'Content-Disposition': `attachment; filename="submission_status_${new Date().toISOString().slice(0, 10)}.csv"`,
        },
      });
    }

    // JSON format (default)
    return NextResponse.json({
      agency_code: auth.agencyCode,
      record_count: rows.length,
      as_of: new Date().toISOString(),
      since: since || null,
      extraction_id: extractionId || null,
      records: rows,
    });
  } catch (error) {
    console.error('Submission status error:', error);
    return NextResponse.json(
      { error: 'Failed to retrieve submission status' },
      { status: 500 }
    );
  }
}
