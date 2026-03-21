/**
 * GET /api/feedback
 * NextGen Feedback Endpoint
 *
 * Returns validation errors, DBHDS rejections (NAKs), and submission status
 * in a flat JSON format designed for Mirth to write directly into a NextGen
 * SQL Server feedback table.
 *
 * Query params:
 *   since     - ISO timestamp, only return records created after this time
 *   status    - Filter by status: 'pending', 'fixed', 'dismissed', 'all' (default: 'pending')
 *   limit     - Max records to return (default: 500)
 *   batch_id  - Filter by specific batch
 *
 * Response: flat array of feedback records with no nesting, ready for SQL INSERT.
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';

interface FeedbackRecord {
  feedback_id: number;
  consumer_id: string;
  visit_number: string;
  patient_first_name: string;
  patient_last_name: string;
  message_type: string;
  batch_id: string;
  error_source: string;       // 'prevalidation' | 'dbhds_ack' | 'pre_ingestion'
  error_category: string;
  error_code: string;
  error_field: string | null;
  error_segment: string | null;
  error_description: string;
  current_value: string | null;
  suggested_fix: string | null;
  severity: string;           // 'FATAL' | 'WARNING'
  status: string;             // 'pending' | 'fixed' | 'dismissed'
  priority: number;
  submission_status: string;  // 'accepted' | 'rejected' | 'pending'
  dbhds_ack_code: string | null; // 'AA' | 'AE' | 'AR' | null
  created_at: string;
  updated_at: string;
}

export async function GET(request: NextRequest) {
  try {
    const params = request.nextUrl.searchParams;
    const since = params.get('since');
    const status = params.get('status') || 'pending';
    const limit = Math.min(parseInt(params.get('limit') || '500', 10), 2000);
    const batchId = params.get('batch_id');

    let sql = `
      SELECT
        rq.id as feedback_id,
        p.consumer_id,
        v.visit_number,
        p.first_name as patient_first_name,
        p.last_name as patient_last_name,
        v.message_type,
        b.batch_id,
        rq.error_source,
        rq.error_category,
        rq.error_code,
        rq.error_field,
        rq.error_segment,
        rq.error_description,
        rq.current_value,
        rq.suggested_fix,
        CASE WHEN rq.priority <= 1 THEN 'FATAL' ELSE 'WARNING' END as severity,
        rq.status,
        rq.priority,
        COALESCE(hm.status, 'pending') as submission_status,
        hm.validation_errors_json::text as dbhds_ack_detail,
        rq.created_at,
        rq.updated_at
      FROM rejection_queue rq
      JOIN patients p ON rq.patient_id = p.id
      JOIN patient_visits v ON rq.visit_id = v.id
      LEFT JOIN batches b ON rq.batch_id = b.id
      LEFT JOIN hl7_messages hm ON rq.message_id = hm.id
      WHERE 1=1
    `;

    const params_arr: any[] = [];
    let paramIdx = 1;

    if (since) {
      sql += ` AND rq.created_at > $${paramIdx}`;
      params_arr.push(since);
      paramIdx++;
    }

    if (status !== 'all') {
      sql += ` AND rq.status = $${paramIdx}`;
      params_arr.push(status);
      paramIdx++;
    }

    if (batchId) {
      sql += ` AND b.batch_id = $${paramIdx}`;
      params_arr.push(batchId);
      paramIdx++;
    }

    sql += ` ORDER BY rq.created_at DESC LIMIT $${paramIdx}`;
    params_arr.push(limit);

    const rows = await query<FeedbackRecord>(sql, params_arr);

    return NextResponse.json({
      success: true,
      count: rows.length,
      since: since || null,
      status_filter: status,
      feedback: rows,
    });
  } catch (error) {
    console.error('Error fetching feedback:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch feedback', detail: String(error) },
      { status: 500 }
    );
  }
}
