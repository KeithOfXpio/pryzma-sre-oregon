// POST /api/results/feedback - Write rejections to NextGen feedback table
// GET  /api/results/feedback - Read pending feedback records
//
// Reads unprocessed rejections from rejection_queue and writes them to the
// nextgen_feedback table for the NextGen SP to pick up and display to clinicians.

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const batchId = body.batch_id; // Optional: limit to specific batch

    // 1. Find unfixed rejections that don't already have feedback records
    let rejectionSql = `
      SELECT rq.*, cp.client_id, cp.facility_id
      FROM rejection_queue rq
      JOIN client_profiles cp ON rq.client_profile_id = cp.id
      WHERE rq.fixed = false
        AND NOT EXISTS (
          SELECT 1 FROM nextgen_feedback nf
          WHERE nf.rejection_id = rq.id
        )
    `;
    const params: unknown[] = [];

    if (batchId) {
      rejectionSql += ' AND rq.batch_id = $1';
      params.push(batchId);
    }

    rejectionSql += ' ORDER BY rq.created_at';

    const rejections = await query(rejectionSql, params);

    if (rejections.rows.length === 0) {
      return NextResponse.json({
        status: 'no_new_rejections',
        message: 'No unprocessed rejections to write as feedback',
        feedback_created: 0,
      });
    }

    // 2. Write feedback records
    let feedbackCount = 0;
    for (const rej of rejections.rows) {
      await query(
        `INSERT INTO nextgen_feedback (
          client_profile_id, client_id, facility_id, batch_id, rejection_id,
          segment, field_name, error_message, severity
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          rej.client_profile_id,
          rej.client_id,
          rej.facility_id,
          rej.batch_id,
          rej.id,
          rej.segment,
          rej.field_name,
          rej.error_message,
          rej.severity || 'error',
        ]
      );
      feedbackCount++;
    }

    return NextResponse.json({
      status: 'success',
      feedback_created: feedbackCount,
      message: `Created ${feedbackCount} feedback record(s) for NextGen SP`,
    });

  } catch (error) {
    console.error('Feedback write error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function GET() {
  try {
    const result = await query(`
      SELECT nf.*, cp.last_name, cp.first_name
      FROM nextgen_feedback nf
      LEFT JOIN client_profiles cp ON nf.client_profile_id = cp.id
      ORDER BY nf.created_at DESC
      LIMIT 200
    `);

    // Summary by status
    const summary = await query(`
      SELECT status, COUNT(*) as count
      FROM nextgen_feedback
      GROUP BY status
    `);

    return NextResponse.json({
      feedback: result.rows,
      summary: summary.rows,
    });

  } catch (error) {
    console.error('Feedback read error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
