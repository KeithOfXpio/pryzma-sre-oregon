// Resubmit fixed rejections to DBHDS
import { NextRequest, NextResponse } from 'next/server';
import { rejectionQueueQueries, hl7MessageQueries, patientQueries, visitQueries } from '@/lib/db';

interface Rejection {
  id: number;
  patient_id: number | null;
  visit_id: number | null;
  batch_id: number;
  status: string;
  fixed_value: string | null;
  error_field: string | null;
  error_segment: string | null;
  retry_count: number;
}

// POST /api/rejections/resubmit - Resubmit fixed rejections
export async function POST(request: NextRequest) {
  try {
    const data = await request.json();
    const { rejection_ids } = data;

    if (!rejection_ids || !Array.isArray(rejection_ids) || rejection_ids.length === 0) {
      return NextResponse.json(
        { success: false, error: 'rejection_ids array is required' },
        { status: 400 }
      );
    }

    const results = {
      submitted: 0,
      failed: 0,
      errors: [] as string[],
    };

    for (const id of rejection_ids) {
      try {
        // Get the rejection record
        const rejection = rejectionQueueQueries.getById.get(id) as Rejection | undefined;

        if (!rejection) {
          results.errors.push(`Rejection ${id} not found`);
          results.failed++;
          continue;
        }

        if (rejection.status !== 'fixed') {
          results.errors.push(`Rejection ${id} is not in 'fixed' status (current: ${rejection.status})`);
          results.failed++;
          continue;
        }

        if (!rejection.patient_id || !rejection.visit_id) {
          results.errors.push(`Rejection ${id} missing patient_id or visit_id`);
          results.failed++;
          continue;
        }

        // Generate a new message control ID
        const timestamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 14);
        const messageControlId = `RESUB-${id}-${timestamp}`;

        // Create a new HL7 message entry for resubmission
        const messageResult = hl7MessageQueries.insert.run({
          batch_id: rejection.batch_id,
          patient_id: rejection.patient_id,
          visit_id: rejection.visit_id,
          message_control_id: messageControlId,
          message_type: 'A08', // Update message for resubmission
          hl7_content: `[Pending HL7 generation for resubmission]`,
          status: 'pending_revalidation',
          validation_status: 'pending',
          validation_errors_json: null,
        });

        // Update the rejection to track the retry
        rejectionQueueQueries.incrementRetry.run({
          id: rejection.id,
          retry_message_id: messageResult.lastInsertRowid,
        });

        // Update rejection status to indicate resubmission is queued
        rejectionQueueQueries.updateStatus.run({
          id: rejection.id,
          status: 'resubmitted',
        });

        results.submitted++;
      } catch (err) {
        results.errors.push(`Error processing rejection ${id}: ${String(err)}`);
        results.failed++;
      }
    }

    return NextResponse.json({
      success: true,
      message: `Resubmission queued for ${results.submitted} rejection(s)`,
      data: results,
    });
  } catch (error) {
    console.error('Resubmit error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to resubmit rejections', details: String(error) },
      { status: 500 }
    );
  }
}

// GET /api/rejections/resubmit - Get fixed rejections ready for resubmission
export async function GET() {
  try {
    // Get rejections that are fixed but not yet resubmitted
    const fixedRejections = rejectionQueueQueries.getByStatus.all('fixed');

    return NextResponse.json({
      success: true,
      data: fixedRejections,
      count: Array.isArray(fixedRejections) ? fixedRejections.length : 0,
    });
  } catch (error) {
    console.error('Error fetching fixed rejections:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch fixed rejections' },
      { status: 500 }
    );
  }
}
