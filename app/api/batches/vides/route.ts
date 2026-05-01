/**
 * VIDES Batch History API
 *
 * PIPELINE ROLE: HISTORY — view past VIDES assessment submission batches.
 *
 * Supports:
 *  GET — List VIDES batches with pagination, or fetch a single batch's
 *        assessment details via ?id=<batchId>
 *
 * Tables: vides_batches (migration 024), vides_adult/child/infant_assessments
 */
import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';

// =============================================================================
// Types
// =============================================================================

interface VidesBatch {
  id: number;
  batch_id: string;
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'partial';
  total_assessments: number;
  adult_count: number;
  child_count: number;
  infant_count: number;
  accepted_count: number;
  rejected_count: number;
  sftp_file_path: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
  response_status: string | null; // 'accepted' | 'partial_reject' | 'pending_response' | null
}

interface VidesBatchAssessment {
  id: number;
  record_id: string;
  patient_name: string;
  consumer_id: string;
  assessment_type: 'adult' | 'child' | 'infant';
  question_count: number;
  status: string; // 'accepted' | 'rejected' | 'pending_response' | 'sent'
  json_file_name: string;
  sent_at: string | null;
  response_received_at: string | null;
  response_code: string | null; // WaMS response code
  response_message: string | null;
  medicaid: string | null;
  ssn: string | null;
  wams_person_id: string | null;
}

// =============================================================================
// GET — List VIDES batches or fetch batch detail
// =============================================================================

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const batchId = searchParams.get('id');
    const limit = Math.min(Number(searchParams.get('limit') || 50), 200);
    const offset = Number(searchParams.get('offset') || 0);

    // ── Single batch detail ────────────────────────────────────────────────────
    if (batchId) {
      const batchRows = await query<VidesBatch>(
        `SELECT id, batch_id, status, total_assessments,
                adult_count, child_count, infant_count,
                accepted_count, rejected_count,
                sftp_file_path, response_status,
                started_at, completed_at, created_at
         FROM vides_batches
         WHERE batch_id = $1`,
        [batchId]
      );

      if (batchRows.length === 0) {
        return NextResponse.json({ error: 'Batch not found' }, { status: 404 });
      }

      const batch = batchRows[0];

      // Pull assessment-level details from the three assessment tables
      // using the batch_id that was stamped on each assessment when submitted.
      const assessmentRows = await query<VidesBatchAssessment>(
        `SELECT
           va.id,
           va.record_id,
           p.first_name || ', ' || p.last_name AS patient_name,
           p.consumer_id,
           'adult'                              AS assessment_type,
           0                                   AS question_count,
           va.status,
           ''                                  AS json_file_name,
           va.submitted_at                     AS sent_at,
           va.response_at                      AS response_received_at,
           va.response_code,
           va.response_message,
           va.medicaid,
           p.ssn,
           va.wams_person_id
         FROM vides_adult_assessments va
         JOIN patients p ON p.id = va.patient_id
         WHERE va.batch_id = $1
         UNION ALL
         SELECT
           vc.id,
           vc.record_id,
           p.first_name || ', ' || p.last_name AS patient_name,
           p.consumer_id,
           'child'                              AS assessment_type,
           0                                   AS question_count,
           vc.status,
           ''                                  AS json_file_name,
           vc.submitted_at                     AS sent_at,
           vc.response_at                      AS response_received_at,
           vc.response_code,
           vc.response_message,
           vc.medicaid,
           p.ssn,
           vc.wams_person_id
         FROM vides_child_assessments vc
         JOIN patients p ON p.id = vc.patient_id
         WHERE vc.batch_id = $1
         UNION ALL
         SELECT
           vi.id,
           vi.record_id,
           p.first_name || ', ' || p.last_name AS patient_name,
           p.consumer_id,
           'infant'                             AS assessment_type,
           0                                   AS question_count,
           vi.status,
           ''                                  AS json_file_name,
           vi.submitted_at                     AS sent_at,
           vi.response_at                      AS response_received_at,
           vi.response_code,
           vi.response_message,
           vi.medicaid,
           p.ssn,
           vi.wams_person_id
         FROM vides_infant_assessments vi
         JOIN patients p ON p.id = vi.patient_id
         WHERE vi.batch_id = $1
         ORDER BY sent_at ASC`,
        [batch.batch_id]
      );

      const summary = {
        total:    assessmentRows.length,
        accepted: assessmentRows.filter(a => a.status === 'submitted' || a.status === 'accepted').length,
        rejected: assessmentRows.filter(a => a.status === 'rejected').length,
        pending:  assessmentRows.filter(a => a.status === 'pending_response' || a.status === 'sent').length,
      };

      return NextResponse.json({ batch, assessments: assessmentRows, summary });
    }

    // ── List batches (paginated) ───────────────────────────────────────────────
    const customerId = searchParams.get('customer_id');

    const [batchRows, countRows] = await Promise.all([
      query<VidesBatch>(
        `SELECT id, batch_id, status, total_assessments,
                adult_count, child_count, infant_count,
                accepted_count, rejected_count,
                sftp_file_path, response_status,
                started_at, completed_at, created_at
         FROM vides_batches
         ${customerId ? 'WHERE customer_id = $3' : ''}
         ORDER BY created_at DESC
         LIMIT $1 OFFSET $2`,
        customerId ? [limit, offset, Number(customerId)] : [limit, offset]
      ),
      query<{ count: string }>(
        `SELECT COUNT(*) AS count FROM vides_batches ${customerId ? 'WHERE customer_id = $1' : ''}`,
        customerId ? [Number(customerId)] : []
      ),
    ]);

    return NextResponse.json({
      batches: batchRows,
      total: parseInt(countRows[0]?.count || '0', 10),
    });
  } catch (error) {
    const msg = String(error);
    console.error('VIDES batches GET error:', error);

    /* vides_batches table hasn't been migrated yet — return empty list
     * rather than a 500 so the page renders a clean empty state. */
    if (msg.includes('relation "vides_batches" does not exist') ||
        msg.includes('vides_batches')) {
      return NextResponse.json({ batches: [], total: 0 });
    }

    return NextResponse.json(
      { error: 'Failed to fetch VIDES batch data', details: msg },
      { status: 500 }
    );
  }
}
