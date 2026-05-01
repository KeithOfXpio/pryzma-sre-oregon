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
import { query, isDatabaseAvailable } from '@/lib/db';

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
// Sample data
// =============================================================================

function generateSampleBatches(): VidesBatch[] {
  const now = new Date();

  return [
    {
      id: 1,
      batch_id: 'VIDES-B-20260406-001',
      status: 'completed',
      total_assessments: 5,
      adult_count: 3, child_count: 1, infant_count: 1,
      accepted_count: 4, rejected_count: 1,
      sftp_file_path: '/outbound/vides/VIDES-B-20260406-001/',
      started_at: new Date(now.getTime() - 4 * 60 * 60 * 1000).toISOString(),
      completed_at: new Date(now.getTime() - 3.5 * 60 * 60 * 1000).toISOString(),
      created_at: new Date(now.getTime() - 4 * 60 * 60 * 1000).toISOString(),
      response_status: 'partial_reject',
    },
    {
      id: 2,
      batch_id: 'VIDES-B-20260405-001',
      status: 'completed',
      total_assessments: 3,
      adult_count: 2, child_count: 1, infant_count: 0,
      accepted_count: 3, rejected_count: 0,
      sftp_file_path: '/outbound/vides/VIDES-B-20260405-001/',
      started_at: new Date(now.getTime() - 28 * 60 * 60 * 1000).toISOString(),
      completed_at: new Date(now.getTime() - 27.5 * 60 * 60 * 1000).toISOString(),
      created_at: new Date(now.getTime() - 28 * 60 * 60 * 1000).toISOString(),
      response_status: 'accepted',
    },
    {
      id: 3,
      batch_id: 'VIDES-B-20260404-001',
      status: 'completed',
      total_assessments: 4,
      adult_count: 2, child_count: 1, infant_count: 1,
      accepted_count: 4, rejected_count: 0,
      sftp_file_path: '/outbound/vides/VIDES-B-20260404-001/',
      started_at: new Date(now.getTime() - 52 * 60 * 60 * 1000).toISOString(),
      completed_at: new Date(now.getTime() - 51.5 * 60 * 60 * 1000).toISOString(),
      created_at: new Date(now.getTime() - 52 * 60 * 60 * 1000).toISOString(),
      response_status: 'accepted',
    },
    {
      id: 4,
      batch_id: 'VIDES-B-20260403-001',
      status: 'processing',
      total_assessments: 2,
      adult_count: 1, child_count: 0, infant_count: 1,
      accepted_count: 0, rejected_count: 0,
      sftp_file_path: '/outbound/vides/VIDES-B-20260403-001/',
      started_at: new Date(now.getTime() - 76 * 60 * 60 * 1000).toISOString(),
      completed_at: null,
      created_at: new Date(now.getTime() - 76 * 60 * 60 * 1000).toISOString(),
      response_status: 'pending_response',
    },
  ];
}

function generateSampleAssessments(batchId: number): VidesBatchAssessment[] {
  const now = new Date();

  const allAssessments: Record<number, VidesBatchAssessment[]> = {
    1: [
      {
        id: 1, record_id: 'VOL-1280-VIDES-001', patient_name: 'Allen, Amanda',
        consumer_id: 'VOL-1280', assessment_type: 'adult', question_count: 52,
        status: 'accepted', json_file_name: 'VOL-1280_adult_20260404.json',
        sent_at: new Date(now.getTime() - 4 * 60 * 60 * 1000).toISOString(),
        response_received_at: new Date(now.getTime() - 3.5 * 60 * 60 * 1000).toISOString(),
        response_code: '200', response_message: 'Assessment accepted',
        medicaid: '856485643120', ssn: '123456789', wams_person_id: null,
      },
      {
        id: 2, record_id: 'VOL-1281-VIDES-002', patient_name: 'Brooks, James',
        consumer_id: 'VOL-1281', assessment_type: 'adult', question_count: 52,
        status: 'accepted', json_file_name: 'VOL-1281_adult_20260405.json',
        sent_at: new Date(now.getTime() - 4 * 60 * 60 * 1000).toISOString(),
        response_received_at: new Date(now.getTime() - 3.5 * 60 * 60 * 1000).toISOString(),
        response_code: '200', response_message: 'Assessment accepted',
        medicaid: '856485643121', ssn: '234567890', wams_person_id: 'WP-90001',
      },
      {
        id: 3, record_id: 'VOL-1282-VIDES-003', patient_name: 'Chen, Sarah',
        consumer_id: 'VOL-1282', assessment_type: 'child', question_count: 45,
        status: 'rejected', json_file_name: 'VOL-1282_child_20260404.json',
        sent_at: new Date(now.getTime() - 4 * 60 * 60 * 1000).toISOString(),
        response_received_at: new Date(now.getTime() - 3.5 * 60 * 60 * 1000).toISOString(),
        response_code: '422', response_message: 'Missing required matching identifier — no Medicaid, SSN, or WaMS PersonID found',
        medicaid: null, ssn: null, wams_person_id: null,
      },
      {
        id: 4, record_id: 'VOL-1283-VIDES-004', patient_name: 'Davis, Marcus',
        consumer_id: 'VOL-1283', assessment_type: 'adult', question_count: 52,
        status: 'accepted', json_file_name: 'VOL-1283_adult_20260405.json',
        sent_at: new Date(now.getTime() - 4 * 60 * 60 * 1000).toISOString(),
        response_received_at: new Date(now.getTime() - 3.5 * 60 * 60 * 1000).toISOString(),
        response_code: '200', response_message: 'Assessment accepted',
        medicaid: null, ssn: '345678901', wams_person_id: null,
      },
      {
        id: 5, record_id: 'VOL-1284-VIDES-005', patient_name: 'Foster, Emma',
        consumer_id: 'VOL-1284', assessment_type: 'infant', question_count: 18,
        status: 'accepted', json_file_name: 'VOL-1284_infant_20260403.json',
        sent_at: new Date(now.getTime() - 4 * 60 * 60 * 1000).toISOString(),
        response_received_at: new Date(now.getTime() - 3.5 * 60 * 60 * 1000).toISOString(),
        response_code: '200', response_message: 'Assessment accepted',
        medicaid: null, ssn: null, wams_person_id: 'WP-90005',
      },
    ],
    2: [
      {
        id: 6, record_id: 'VOL-1290-VIDES-006', patient_name: 'Garcia, Maria',
        consumer_id: 'VOL-1290', assessment_type: 'adult', question_count: 52,
        status: 'accepted', json_file_name: 'VOL-1290_adult_20260405.json',
        sent_at: new Date(now.getTime() - 28 * 60 * 60 * 1000).toISOString(),
        response_received_at: new Date(now.getTime() - 27.5 * 60 * 60 * 1000).toISOString(),
        response_code: '200', response_message: 'Assessment accepted',
        medicaid: '856485643130', ssn: '456789012', wams_person_id: null,
      },
      {
        id: 7, record_id: 'VOL-1291-VIDES-007', patient_name: 'Hughes, Robert',
        consumer_id: 'VOL-1291', assessment_type: 'adult', question_count: 52,
        status: 'accepted', json_file_name: 'VOL-1291_adult_20260405.json',
        sent_at: new Date(now.getTime() - 28 * 60 * 60 * 1000).toISOString(),
        response_received_at: new Date(now.getTime() - 27.5 * 60 * 60 * 1000).toISOString(),
        response_code: '200', response_message: 'Assessment accepted',
        medicaid: '856485643131', ssn: null, wams_person_id: 'WP-90010',
      },
      {
        id: 8, record_id: 'VOL-1292-VIDES-008', patient_name: 'Ito, Kenji',
        consumer_id: 'VOL-1292', assessment_type: 'child', question_count: 45,
        status: 'accepted', json_file_name: 'VOL-1292_child_20260404.json',
        sent_at: new Date(now.getTime() - 28 * 60 * 60 * 1000).toISOString(),
        response_received_at: new Date(now.getTime() - 27.5 * 60 * 60 * 1000).toISOString(),
        response_code: '200', response_message: 'Assessment accepted',
        medicaid: null, ssn: '567890123', wams_person_id: null,
      },
    ],
  };

  return allAssessments[batchId] || [];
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

    const dbAvailable = await isDatabaseAvailable();

    if (!dbAvailable) {
      // DB unavailable — return empty state (no fictional batches)
      if (batchId) {
        return NextResponse.json({ error: 'Batch not found' }, { status: 404 });
      }
      return NextResponse.json({
        batches: [],
        total: 0,
        demoMode: true,
      });
    }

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
      return NextResponse.json({ batches: [], total: 0, demoMode: true });
    }

    return NextResponse.json(
      { error: 'Failed to fetch VIDES batch data', details: msg },
      { status: 500 }
    );
  }
}
