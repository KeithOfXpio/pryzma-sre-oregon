/**
 * GET /api/test/clinician-queue?clinician=CLIN-001
 *
 * Returns rejections assigned to a specific clinician from nextgen_staging_inbound.
 * Includes error details, consumer_id, field, message.
 * Shows counts of pending fixes vs acknowledged.
 */

import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';

interface InboundRow {
  id: number;
  consumer_id: string;
  visit_number: string;
  message_type: string;
  submission_status: string;
  error_field: string | null;
  error_segment: string | null;
  error_code: string | null;
  error_message: string | null;
  severity: string | null;
  current_value: string | null;
  valid_values: string | null;
  clinician_id: string | null;
  acknowledged: boolean;
  acknowledged_at: string | null;
  created_at: string;
}

export async function GET(request: NextRequest) {
  const clinician = request.nextUrl.searchParams.get('clinician');

  if (!clinician) {
    return NextResponse.json(
      { error: 'clinician parameter is required (e.g., ?clinician=CLIN-001)' },
      { status: 400 },
    );
  }

  try {
    // Get all inbound records for this clinician
    const results = await query<InboundRow>(
      `SELECT * FROM nextgen_staging_inbound
       WHERE clinician_id = $1
       ORDER BY
         CASE WHEN submission_status = 'rejected' AND acknowledged = false THEN 0
              WHEN submission_status = 'rejected' AND acknowledged = true THEN 1
              ELSE 2 END,
         created_at DESC`,
      [clinician],
    );

    // Counts
    const pendingFixes = results.filter(r => r.submission_status === 'rejected' && !r.acknowledged).length;
    const acknowledgedFixes = results.filter(r => r.submission_status === 'rejected' && r.acknowledged).length;
    const acceptedCount = results.filter(r => r.submission_status === 'accepted').length;
    const totalRejected = results.filter(r => r.submission_status === 'rejected').length;

    // Get current outbound status for each rejected record
    const rejections = results
      .filter(r => r.submission_status === 'rejected')
      .map(r => ({
        id: r.id,
        consumer_id: r.consumer_id,
        visit_number: r.visit_number,
        message_type: r.message_type,
        error_field: r.error_field,
        error_code: r.error_code,
        error_message: r.error_message,
        severity: r.severity,
        current_value: r.current_value,
        valid_values: r.valid_values,
        acknowledged: r.acknowledged,
        created_at: r.created_at,
      }));

    return NextResponse.json({
      clinician_id: clinician,
      summary: {
        total_records: results.length,
        accepted: acceptedCount,
        total_rejected: totalRejected,
        pending_fixes: pendingFixes,
        acknowledged: acknowledgedFixes,
      },
      rejections,
    });
  } catch (error) {
    return NextResponse.json(
      { error: `Query failed: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 },
    );
  }
}
