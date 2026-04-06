/**
 * VIDES Batch History API
 *
 * PIPELINE ROLE: HISTORY — view past VIDES assessment submission batches.
 *
 * Supports:
 *  GET — List VIDES batches with pagination, or fetch a single batch's
 *        assessment details via ?id=<batchId>
 *
 * Tables: vides_batches, vides_batch_assessments (pending migration — sample data)
 */
import { NextRequest, NextResponse } from 'next/server';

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
    const limit = Number(searchParams.get('limit') || 50);
    const offset = Number(searchParams.get('offset') || 0);

    // Single batch detail with assessments
    if (batchId) {
      const batches = generateSampleBatches();
      const batch = batches.find(b => b.id === Number(batchId));
      if (!batch) {
        return NextResponse.json({ error: 'Batch not found' }, { status: 404 });
      }
      const assessments = generateSampleAssessments(batch.id);
      const summary = {
        total: assessments.length,
        accepted: assessments.filter(a => a.status === 'accepted').length,
        rejected: assessments.filter(a => a.status === 'rejected').length,
        pending: assessments.filter(a => a.status === 'pending_response' || a.status === 'sent').length,
      };
      return NextResponse.json({ batch, assessments, summary });
    }

    // List batches
    const allBatches = generateSampleBatches();
    const paginated = allBatches.slice(offset, offset + limit);

    return NextResponse.json({
      batches: paginated,
      total: allBatches.length,
    });
  } catch (error) {
    console.error('VIDES batches GET error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch VIDES batch data', details: String(error) },
      { status: 500 }
    );
  }
}
